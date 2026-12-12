/** Interactive marriages with acceptance math, alliances, court hostages (rahina). */
import type { GameState } from './types';
import { getOpinion } from './opinion';
import { hasFeud, relationshipBetween } from './relationships';
import { hookBonusPreview, spendHook } from './hooks';
import { getIntimidationState, intimidationBonus } from './dread';

export interface LocalizedReason { key: string; value: number }
export interface MarriageEvaluation {
  accepted: boolean; score: number; reasons: LocalizedReason[];
}

export const hijriYearOf = (s: GameState): number =>
  Math.round((s.yearCE - 622) * 33 / 32);
export const ageOf = (s: GameState, id: string): number => {
  const c = s.characters[id];
  return c ? Math.max(0, hijriYearOf(s) - c.birthYearHijri) : 0;
};

const armyStrength = (s: GameState, faction: string): number =>
  s.armies.filter((a) => a.faction === faction).reduce((sum, a) => sum + a.strength, 0);

export function evaluateMarriageOffer(
  s: GameState, proposerId: string, targetId: string,
): MarriageEvaluation {
  const proposer = s.characters[proposerId];
  const target = s.characters[targetId];
  const reasons: LocalizedReason[] = [];
  const add = (key: string, value: number) => { if (value) reasons.push({ key, value }); };
  if (!proposer?.alive || !target?.alive) {
    return { accepted: false, score: -100, reasons: [{ key: 'marriage.reason.dead', value: -100 }] };
  }
  if (ageOf(s, proposerId) < 16 || ageOf(s, targetId) < 16) add('marriage.reason.tooYoung', -100);
  const proposerWives = proposer.gender === 'M'
    ? proposer.spouseIds.filter((id) => s.characters[id]?.gender === 'F').length
    : proposer.spouseIds.length;
  if (proposerWives >= 4 || target.spouseIds.length) add('marriage.reason.married', -100);
  if (proposer.gender === target.gender) add('marriage.reason.incompatible', -100);
  const atWar = (s.wars ?? []).some((w) =>
    (w.a === proposer.factionId && w.b === target.factionId) ||
    (w.b === proposer.factionId && w.a === target.factionId));
  if (atWar) add('marriage.reason.atWar', -60);
  const rel = relationshipBetween(s, proposerId, targetId);
  if (rel === 'rival') add('marriage.reason.rival', -40);
  if (rel === 'nemesis') add('marriage.reason.nemesis', -70);
  if (rel === 'friend') add('marriage.reason.friend', 20);
  if (hasFeud(s, proposer.dynastyId, target.dynastyId)) add('marriage.reason.feud', -50);
  add('marriage.reason.opinion', Math.round(getOpinion(s, targetId, proposerId) / 2));
  const prestigeDiff = (s.factions[proposer.factionId]?.prestige ?? 0) -
    (s.factions[target.factionId]?.prestige ?? 0);
  add('marriage.reason.prestige', Math.max(-25, Math.min(25, Math.round(prestigeDiff / 3))));
  const powerRatio = armyStrength(s, proposer.factionId) /
    Math.max(1, armyStrength(s, target.factionId));
  add('marriage.reason.power', powerRatio >= 1.3 ? 15 : powerRatio <= 0.6 ? -15 : 5);
  if (proposer.traits.includes('charismatic')) add('marriage.reason.charismatic', 12);
  if (proposer.traits.includes('cruel')) add('marriage.reason.cruel', -12);
  const allied = s.leagues.some((l) =>
    (l.a === proposer.factionId && l.b === target.factionId) ||
    (l.b === proposer.factionId && l.a === target.factionId));
  if (allied) add('marriage.reason.allied', 15);
  add('marriage.reason.hook', hookBonusPreview(s, proposerId, targetId));
  add('marriage.reason.intimidation',
    intimidationBonus(getIntimidationState(s, targetId, proposerId)));
  add('marriage.reason.base', 10);
  const score = reasons.reduce((sum, r) => sum + r.value, 0);
  return { accepted: score > 0, score, reasons };
}

export function proposeMarriage(
  s: GameState, proposerId: string, targetId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const evaluation = evaluateMarriageOffer(s, proposerId, targetId);
  const proposer = s.characters[proposerId]!;
  const target = s.characters[targetId]!;
  if (!evaluation.accepted) {
    log('ev.marriageRefused', { a: target.factionId });
    return false;
  }
  spendHook(s, proposerId, targetId);
  proposer.spouseIds = [...new Set([...proposer.spouseIds, targetId])];
  target.spouseIds = [...new Set([...target.spouseIds, proposerId])];
  if (proposer.factionId !== target.factionId) {
    s.marriages.push({ a: proposer.factionId, b: target.factionId, untilTick: s.tick + 240 });
    if (!s.leagues.some((l) =>
      (l.a === proposer.factionId && l.b === target.factionId) ||
      (l.b === proposer.factionId && l.a === target.factionId))) {
      s.leagues.push({ a: proposer.factionId, b: target.factionId, untilTick: s.tick + 240 });
    }
    s.truces = s.truces.filter((t) =>
      !((t.a === proposer.factionId && t.b === target.factionId) ||
        (t.b === proposer.factionId && t.a === target.factionId)));
    s.truces.push({ a: proposer.factionId, b: target.factionId, untilTick: s.tick + 240 });
  }
  s.opinionModifiers.push({
    observerId: targetId, targetId: proposerId, key: 'opinion.royalMarriage',
    value: 25, sinceTick: s.tick, untilTick: s.tick + 240,
  });
  log('ev.marriageAccepted', { a: target.factionId });
  return true;
}

/** Hostage deterrence: home faction will not declare war on the host. */
export const hostageDeters = (s: GameState, attacker: string, defender: string): boolean =>
  (s.hostages ?? []).some((h) => h.homeFaction === attacker && h.hostFaction === defender);

export function demandHostage(
  s: GameState, fromFaction: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  const weaker = armyStrength(s, fromFaction) < armyStrength(s, s.playerFaction);
  const paying = s.tributes.some((t) =>
    t.payer === fromFaction && t.receiver === s.playerFaction && t.untilTick > s.tick);
  const defeated = (s.wars ?? []).some((w) =>
    (w.a === s.playerFaction && w.b === fromFaction && w.warscoreA >= 40) ||
    (w.b === s.playerFaction && w.a === fromFaction && w.warscoreA <= -40));
  if (!weaker && !paying && !defeated) return false;
  const ward = Object.values(s.characters)
    .filter((c) => c.alive && c.factionId === fromFaction &&
      ageOf(s, c.id) >= 6 && ageOf(s, c.id) <= 15)
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  if (!ward) return false;
  if ((s.hostages ?? []).some((h) => h.characterId === ward.id)) return false;
  s.hostages = [...(s.hostages ?? []), {
    id: `hostage-${ward.id}-${s.tick}`, characterId: ward.id,
    homeFaction: fromFaction, hostFaction: s.playerFaction, sinceTick: s.tick,
  }];
  ward.factionId = s.playerFaction;
  log('ev.hostageTaken', { a: fromFaction });
  return true;
}

export function hostageDecision(
  s: GameState, hostageId: string, action: 'release' | 'execute',
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  const hostage = (s.hostages ?? []).find((h) => h.id === hostageId);
  if (!hostage) return;
  const ward = s.characters[hostage.characterId];
  s.hostages = (s.hostages ?? []).filter((h) => h.id !== hostageId);
  if (action === 'release') {
    if (ward) ward.factionId = hostage.homeFaction;
    const me = s.factions[s.playerFaction];
    if (me) me.prestige = Math.min(100, me.prestige + 5);
    log('ev.hostageReleased', { a: hostage.homeFaction });
  } else {
    if (ward) ward.alive = false;
    const me = s.factions[s.playerFaction];
    if (me) me.prestige = Math.max(0, me.prestige - 15);
    log('ev.hostageExecuted', { a: hostage.homeFaction });
  }
}
