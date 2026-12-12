/** Intrigue: 1 personal + 1 hostile scheme, agents, deterministic outcomes. */
import type { GameState, Scheme, SchemeType } from './types';
import { getOpinion } from './opinion';
import { nextRandom } from './rng';
import { igniteFeud, rivalDefeated, setRelationship } from './relationships';
import { createSecret } from './secrets';
import { hookOn, spendHook } from './hooks';

export const PERSONAL_SCHEMES: SchemeType[] = ['sway', 'befriend'];
export const HOSTILE_SCHEMES: SchemeType[] = ['assassinate', 'fabricate_claim', 'sow_dissent'];
export const isHostile = (type: SchemeType) => HOSTILE_SCHEMES.includes(type);

export function startScheme(state: GameState, type: SchemeType, targetId: string): boolean {
  const target = state.characters[targetId];
  if (!target?.alive) return false;
  if (state.schemes.some((s) => isHostile(s.type) === isHostile(type))) return false;
  state.schemes.push({
    type, targetId, progress: 0, agents: [], successChance: 35, secrecy: 70,
  });
  return true;
}

/** Bribe a discontent courtier in the target's realm as an agent (40 gold). */
export function bribeAgent(state: GameState, schemeType: SchemeType, agentId: string): boolean {
  const scheme = state.schemes.find((s) => s.type === schemeType);
  const agent = state.characters[agentId];
  const me = state.factions[state.playerFaction]!;
  if (!scheme || !agent?.alive || scheme.agents.includes(agentId)) return false;
  const target = state.characters[scheme.targetId];
  if (!target || agent.factionId !== target.factionId) return false;
  // Only discontent courtiers (low opinion of their liege) accept.
  const liege = Object.values(state.characters).find(
    (c) => c.alive && c.factionId === agent.factionId && c.role === 'ruler');
  const ruler = Object.values(state.characters).find(
    (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler');
  const coerced = ruler ? !!hookOn(state, ruler.id, agentId) : false;
  if (!coerced && liege && getOpinion(state, agentId, liege.id) > 20) return false;
  if (coerced && ruler) spendHook(state, ruler.id, agentId);
  else me.treasury -= 40;
  scheme.agents.push(agentId);
  scheme.successChance = Math.min(95, scheme.successChance + (coerced ? 35 : 12));
  scheme.secrecy = Math.min(98, scheme.secrecy + 8);
  return true;
}

/** Monthly scheme progress; resolves at 10 ticks deterministically. */
export function schemesTick(state: GameState, log: (key: string, params: Record<string, string | number>) => void): void {
  const ruler = Object.values(state.characters).find(
    (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler');
  const vizierBonus = Object.values(state.characters).some(
    (c) => c.alive && c.factionId === state.playerFaction && c.courtOffice === 'vizier') ? 1 : 0;
  for (const scheme of [...state.schemes]) {
    scheme.progress += 1 + ((ruler?.statecraft ?? 5) >= 8 ? 1 : 0) + vizierBonus;
    if (scheme.progress < 10) continue;
    state.schemes = state.schemes.filter((s) => s !== scheme);
    resolveScheme(state, scheme, log);
  }
}

function resolveScheme(
  state: GameState, scheme: Scheme,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const target = state.characters[scheme.targetId];
  const me = state.factions[state.playerFaction]!;
  const rulerDynasty = state.dynasties[state.playerFaction]!;
  const success = nextRandom(state) * 100 < scheme.successChance;
  const exposed = isHostile(scheme.type) && nextRandom(state) * 100 > scheme.secrecy;
  const params = {
    a: state.playerFaction, scheme: scheme.type,
    rulerEn: target?.name.en ?? scheme.targetId, rulerAr: target?.name.ar ?? scheme.targetId,
  };
  if (exposed) {
    rulerDynasty.ruler.legitimacy = Math.max(0, rulerDynasty.ruler.legitimacy - 15);
    me.prestige = Math.max(0, me.prestige - 10);
    if (rulerDynasty && target) {
      const rulerChar = Object.values(state.characters).find(
        (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler');
      if (rulerChar) state.rivalries.push({ a: rulerChar.id, b: target.id });
    }
    log('ev.schemeExposed', params);
    return;
  }
  if (!success || !target) { log('ev.schemeFailed', params); return; }
  switch (scheme.type) {
    case 'sway':
      state.opinionModifiers.push({
        observerId: target.id,
        targetId: Object.values(state.characters).find(
          (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler')?.id ?? target.id,
        key: 'opinion.swayed', value: 40, sinceTick: state.tick, untilTick: state.tick + 120,
      });
      target.loyalty = Math.min(100, target.loyalty + 20);
      break;
    case 'befriend': {
      target.loyalty = Math.min(100, target.loyalty + 30);
      const ruler = Object.values(state.characters).find(
        (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler');
      if (ruler) setRelationship(state, ruler.id, target.id, 'friend');
    }
      if (target.role === 'scholar' && target.factionId !== state.playerFaction) {
        target.factionId = state.playerFaction;
      }
      break;
    case 'assassinate': {
      target.alive = false;
      const rulerDynasty = Object.values(state.characters).find(
        (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler')?.dynastyId;
      if (rulerDynasty && target.dynastyId) igniteFeud(state, rulerDynasty, target.dynastyId, 'assassination');
      const rulerChar = Object.values(state.characters).find(
        (c) => c.alive && c.factionId === state.playerFaction && c.role === 'ruler');
      if (rulerChar) createSecret(state, rulerChar.id, 'murderer');
      rivalDefeated(state, target.id);
      break;
    }
    case 'fabricate_claim':
      if (!state.claims.includes(target.locationProvinceId)) {
        state.claims.push(target.locationProvinceId);
      }
      me.prestige = Math.min(100, me.prestige + 5);
      break;
    case 'sow_dissent': {
      const rival = state.factions[target.factionId];
      if (rival) for (const court of ['nobles', 'berbers', 'saqaliba', 'ulema'] as const) {
        rival.court[court] = Math.max(0, rival.court[court] - 15);
      }
      break;
    }
  }
  log('ev.schemeSucceeded', params);
}
