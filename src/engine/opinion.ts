/** CK3 character opinion: deterministic -100..+100 with itemized reasons. */
import type { GameState } from './types';
import { hasFeud, relationshipBetween } from './relationships';

export interface OpinionReason { key: string; value: number }
export interface OpinionBreakdown { total: number; reasons: OpinionReason[] }

const clampOpinion = (n: number) => Math.max(-100, Math.min(100, Math.round(n)));

/** Itemized opinion of observer toward target. */
export function getOpinionBreakdown(
  state: GameState, observerId: string, targetId: string,
): OpinionBreakdown {
  const observer = state.characters[observerId];
  const target = state.characters[targetId];
  if (!observer || !target || observerId === targetId) return { total: 0, reasons: [] };
  const reasons: OpinionReason[] = [];
  const add = (key: string, value: number) => { if (value) reasons.push({ key, value }); };
  // Base loyalty anchor for same-realm characters.
  if (observer.factionId === target.factionId) add('opinion.sameRealm', 10);
  // Shared / opposing traits.
  for (const trait of observer.traits) {
    if (target.traits.includes(trait)) add('opinion.sharedTrait', 8);
  }
  if (observer.traits.includes('pious') && target.traits.includes('greedy')) add('opinion.piousVsGreedy', -15);
  if (observer.traits.includes('pious') && target.role === 'scholar') add('opinion.piousScholar', 12);
  if (observer.traits.includes('scholarly') && (target.role === 'scholar' || target.traits.includes('scholarly'))) {
    add('opinion.patronOfArts', 15);
  }
  if (observer.traits.includes('just') && target.traits.includes('cruel')) add('opinion.justVsCruel', -18);
  if (observer.traits.includes('warlike') && target.traits.includes('diplomatic')) add('opinion.warriorVsDiplomat', -8);
  // Family & marriage.
  if (observer.spouseIds.includes(targetId)) add('opinion.spouse', 40);
  if (observer.fatherId === targetId || observer.motherId === targetId ||
      target.fatherId === observerId || target.motherId === observerId) add('opinion.family', 25);
  if (observer.dynastyId && observer.dynastyId === target.dynastyId) add('opinion.sameDynasty', 10);
  // Diplomatic ties between realms.
  const married = state.marriages.some((m) =>
    (m.a === observer.factionId && m.b === target.factionId) ||
    (m.b === observer.factionId && m.a === target.factionId));
  if (married && observer.factionId !== target.factionId) add('opinion.royalMarriage', 25);
  const allied = state.leagues.some((l) =>
    (l.a === observer.factionId && l.b === target.factionId) ||
    (l.b === observer.factionId && l.a === target.factionId));
  if (allied) add('opinion.alliance', 20);
  const atWar = state.armies.some((a) => a.besieging &&
    ((a.faction === observer.factionId && state.provinces[a.besieging]?.owner === target.factionId) ||
     (a.faction === target.factionId && state.provinces[a.besieging]?.owner === observer.factionId)));
  if (atWar) add('opinion.atWar', -60);
  const payingParias = state.tributes.some((t) =>
    t.payer === target.factionId && t.untilTick > state.tick);
  if (payingParias && (observer.role === 'scholar' || observer.factionId === target.factionId)) {
    add('opinion.payingParias', -15);
  }
  // Court office, gifts (timed decay), rivalry/murder discovery.
  if (target.courtOffice && observer.factionId === target.factionId) add('opinion.courtOffice', 20);
  for (const gift of state.opinionModifiers) {
    if (gift.observerId === observerId && gift.targetId === targetId && gift.untilTick > state.tick) {
      const decay = Math.max(0, 1 - (state.tick - gift.sinceTick) / 60);
      add(gift.key, Math.round(gift.value * decay));
    }
  }
  if (state.rivalries.some((r) =>
    (r.a === observerId && r.b === targetId) || (r.b === observerId && r.a === targetId))) {
    add('opinion.rivalry', -80);
  }
  const rel = relationshipBetween(state, observerId, targetId);
  if (rel === 'friend') add('opinion.friend', 35);
  if (rel === 'rival') add('opinion.rival', -50);
  if (rel === 'nemesis') add('opinion.nemesis', -80);
  if (hasFeud(state, observer.dynastyId, target.dynastyId)) add('opinion.feud', -40);
  if ((state.tyranny ?? 0) > 0 && target.factionId === state.playerFaction &&
      observer.factionId === state.playerFaction) {
    add('opinion.tyranny', -Math.round(state.tyranny ?? 0));
  }
  // Pretender friction.
  if (target.isClaimant && observer.factionId === target.factionId && observer.role === 'ruler') {
    add('opinion.claimant', -35);
  }
  return { total: clampOpinion(reasons.reduce((sum, r) => sum + r.value, 0)), reasons };
}

export const getOpinion = (state: GameState, observerId: string, targetId: string): number =>
  getOpinionBreakdown(state, observerId, targetId).total;
