import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import { getOpinion, getOpinionBreakdown } from '../opinion';
import { addStress, resolveMentalBreak, stressForAction, stressLevelFor } from '../stress';
import { bribeAgent, startScheme } from '../schemes';
import { counterMultiplier, maaEffectiveness, resolveBattle, emptyMaa } from '../combat';
import { BOOKMARKS } from '../data/factions';
import { STRINGS } from '../../i18n/strings';

const tick = (s: ReturnType<typeof createGame>, n: number) => {
  let state = s;
  for (let i = 0; i < n; i++) {
    if (state.pendingEvent) state = applyCommand(state, { type: 'eventChoice', choiceIndex: 0 });
    if (state.pendingMentalBreak) state = applyCommand(state, { type: 'mentalBreakChoice', choice: 2 });
    state = applyCommand(state, { type: 'tick' });
  }
  return state;
};
const finiteScan = (value: unknown): boolean => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(finiteScan);
  if (value && typeof value === 'object') return Object.values(value).every(finiteScan);
  return true;
};

describe('CK3 gameplay systems', () => {
  it('opinion breakdown math, bounds, and gift decay', () => {
    let state = createGame('fall-of-caliphate', 'seville', 'opinion');
    const chars = Object.values(state.characters).filter((c) => c.alive);
    for (const a of chars.slice(0, 12)) {
      for (const b of chars.slice(0, 12)) {
        const breakdown = getOpinionBreakdown(state, a.id, b.id);
        expect(breakdown.total).toBeGreaterThanOrEqual(-100);
        expect(breakdown.total).toBeLessThanOrEqual(100);
        const sum = breakdown.reasons.reduce((s, r) => s + r.value, 0);
        expect(breakdown.total).toBe(Math.max(-100, Math.min(100, sum)));
      }
    }
    const ruler = chars.find((c) => c.factionId === 'seville' && c.role === 'ruler')!;
    const courtier = chars.find((c) => c.factionId === 'seville' && c.id !== ruler.id)!;
    const before = getOpinion(state, courtier.id, ruler.id);
    state = applyCommand(state, { type: 'sendGift', targetId: courtier.id });
    expect(getOpinion(state, courtier.id, ruler.id)).toBeGreaterThan(before);
    // Rivalry tanks opinion.
    state.rivalries.push({ a: courtier.id, b: ruler.id });
    expect(getOpinion(state, courtier.id, ruler.id)).toBeLessThan(before);
  });

  it('stress thresholds trigger mental breaks; coping resolves deterministically', () => {
    expect(stressLevelFor(99)).toBe(0);
    expect(stressLevelFor(100)).toBe(1);
    expect(stressLevelFor(200)).toBe(2);
    expect(stressLevelFor(300)).toBe(3);
    expect(stressForAction(['pious'], 'payTribute')).toBeGreaterThan(0);
    expect(stressForAction(['warlike'], 'declareWar')).toBeLessThan(0);
    const run = () => {
      const state = createGame('fall-of-caliphate', 'seville', 'stress');
      expect(addStress(state, 120)).toBe(true);
      expect(state.pendingMentalBreak).toBe(true);
      resolveMentalBreak(state, 2);
      expect(state.pendingMentalBreak).toBe(false);
      expect(state.copingTraits.length).toBe(1);
      return stateHash(state);
    };
    expect(run()).toBe(run());
  });

  it('schemes: one personal + one hostile, agent bribery, deterministic resolution', () => {
    const run = () => {
      let state = createGame('fall-of-caliphate', 'seville', 'schemes');
      const target = Object.values(state.characters).find(
        (c) => c.alive && c.factionId === 'granada' && c.role === 'ruler')!;
      expect(startScheme(state, 'sway', target.id)).toBe(true);
      expect(startScheme(state, 'befriend', target.id)).toBe(false); // personal slot full
      expect(startScheme(state, 'sow_dissent', target.id)).toBe(true);
      expect(startScheme(state, 'assassinate', target.id)).toBe(false); // hostile slot full
      state.factions['seville']!.treasury += 500;
      const agent = Object.values(state.characters).find(
        (c) => c.alive && c.factionId === 'granada' && c.id !== target.id);
      if (agent) bribeAgent(state, 'sow_dissent', agent.id);
      state = tick(state, 14);
      expect(state.schemes.length).toBe(0); // both resolved
      return stateHash(state);
    };
    expect(run()).toBe(run());
  });

  it('lifestyle focus accrues and perks unlock; decisions enact', () => {
    let state = createGame('fall-of-caliphate', 'seville', 'lifestyle');
    state = applyCommand(state, { type: 'setLifestyle', lifestyle: 'scholarship' });
    state.focusPoints = 600;
    state = applyCommand(state, { type: 'unlockPerk' });
    expect(state.perks.scholarship).toBe(1);
    state.factions['seville']!.treasury += 500;
    const ulemaBefore = state.factions['seville']!.court.ulema;
    state = applyCommand(state, { type: 'enactDecision', decisionId: 'grand-library' });
    expect(state.factions['seville']!.court.ulema).toBeGreaterThan(ulemaBefore);
    state = tick(state, 6);
    expect(state.focusPoints).toBeGreaterThan(0);
  });

  it('Men-at-Arms RPS counters, terrain, battle report, capture/ransom', () => {
    expect(counterMultiplier('jinetes', 'crossbowmen')).toBe(1.5);
    expect(counterMultiplier('crossbowmen', 'jinetes')).toBeLessThan(1);
    expect(counterMultiplier('spearmen', 'jinetes')).toBe(1.5);
    expect(counterMultiplier('crossbowmen', 'spearmen')).toBe(1.5);
    const cavalry = { ...emptyMaa(), jinetes: 1000 };
    const archers = { ...emptyMaa(), crossbowmen: 1000 };
    expect(maaEffectiveness(cavalry, archers, 'plains'))
      .toBeGreaterThan(maaEffectiveness(archers, cavalry, 'plains'));
    let state = createGame('fall-of-caliphate', 'seville', 'combat');
    state = applyCommand(state, { type: 'recruitMaa', maa: 'jinetes' });
    const army = state.armies.find((a) => a.faction === 'seville')!;
    expect(army.maa?.jinetes).toBe(400);
    const report = resolveBattle(state, 'granada', 'seville', 'granada',
      5000, 3000, cavalry, archers, 'plains');
    expect(report.attackerCasualties).toBeGreaterThan(0);
    expect(report.counterEfficiency).toBeGreaterThan(0.5);
    // Prisoner ransom transition.
    const prisonerChar = Object.values(state.characters).find(
      (c) => c.alive && c.factionId === 'granada')!;
    state.prisoners.push({ characterId: prisonerChar.id, captorFaction: 'seville', sinceTick: 0 });
    const treasury = state.factions['seville']!.treasury;
    state = applyCommand(state, { type: 'prisonerAction', characterId: prisonerChar.id, action: 'ransom' });
    expect(state.factions['seville']!.treasury).toBe(treasury + 100);
    expect(state.prisoners.some((p) => p.characterId === prisonerChar.id)).toBe(false);
  });

  it('120-tick soak across all 6 bookmarks: zero NaN, deterministic', () => {
    for (const bookmark of BOOKMARKS) {
      const player = bookmark.playable[0]!;
      const run = () => tick(createGame(bookmark.id, player, 'soak-120'), 120);
      const a = run();
      expect(finiteScan(a)).toBe(true);
      expect(stateHash(a)).toBe(stateHash(run()));
    }
  }, 60000);

  it('EN/AR localization parity for gameplay strings', () => {
    expect(Object.keys(STRINGS.en).sort()).toEqual(Object.keys(STRINGS.ar).sort());
  });
});
