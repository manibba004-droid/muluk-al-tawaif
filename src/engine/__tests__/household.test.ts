import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import {
  dismissConcubine, eligibleForOffice, fertilityMultiplier, householdOf,
  householdStipend, manumitAndMarry, registerBirth, takeConcubine,
} from '../household';
import { evaluateMarriageOffer, proposeMarriage } from '../diplomacy';
import { appointGovernor } from '../governors';
import { computeMonthlyBudget } from '../treasury';
import { spawnCharacter } from '../population';
import { exportSave, importSave } from '../serialization';
import type { GameState } from '../types';

const noop = () => undefined;
const rulerOf = (s: GameState, faction: string) =>
  Object.values(s.characters).find(
    (c) => c.alive && c.factionId === faction && c.role === 'ruler')!;

function addWomen(s: GameState, faction: string, count: number): string[] {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const woman = spawnCharacter(s, faction, 22 + i, {
      gender: 'F', role: 'family', locationProvinceId: 'seville',
    });
    ids.push(woman.id);
  }
  return ids;
}

describe('royal household', () => {
  it('up to 4 equal wives, 5th blocked, alliances granted', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    ruler.spouseIds = [];
    const women = addWomen(s, 'granada', 5);
    let married = 0;
    for (const womanId of women) {
      s.opinionModifiers.push({
        observerId: womanId, targetId: ruler.id, key: 'opinion.friend',
        value: 80, sinceTick: s.tick, untilTick: s.tick + 240,
      });
      if (proposeMarriage(s, ruler.id, womanId, noop)) married += 1;
    }
    expect(married).toBe(4);
    expect(householdOf(s, ruler.id).wifeIds.length).toBe(4);
    const fifth = addWomen(s, 'granada', 1)[0]!;
    expect(evaluateMarriageOffer(s, ruler.id, fifth).accepted).toBe(false);
    expect(s.leagues.some((l) =>
      (l.a === 'seville' && l.b === 'granada') ||
      (l.b === 'seville' && l.a === 'granada'))).toBe(true);
  });

  it('uncapped concubines, umm walad upgrade + tyranny protection', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const women = addWomen(s, 'seville', 7);
    for (const id of women) expect(takeConcubine(s, ruler.id, id, noop)).toBe(true);
    expect(householdOf(s, ruler.id).concubineIds.length).toBe(7);
    registerBirth(s, ruler.id, women[0]!);
    expect(householdOf(s, ruler.id).ummWaladIds).toContain(women[0]);
    const result = dismissConcubine(s, ruler.id, women[0]!);
    expect(result.tyranny).toBe(15);
    // Manumit & marry into equal wife slot.
    ruler.spouseIds = [];
    householdOf(s, ruler.id).wifeIds = [];
    expect(manumitAndMarry(s, ruler.id, women[1]!, noop)).toBe(true);
    expect(householdOf(s, ruler.id).wifeIds).toContain(women[1]);
  });

  it('wives/concubines hard-blocked from office', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const women = addWomen(s, 'seville', 2);
    takeConcubine(s, ruler.id, women[0]!, noop);
    expect(eligibleForOffice(s, women[0]!)).toBe(false);
    expect(eligibleForOffice(s, women[1]!)).toBe(false);
    const provinceId = Object.values(s.provinces).find(
      (p) => p.owner === 'seville' && p.id !== 'seville')!.id;
    expect(appointGovernor(s, provinceId, women[0]!)).toBe(false);
  });

  it('stipend in budget + diminishing fertility', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const women = addWomen(s, 'seville', 5);
    for (const id of women) takeConcubine(s, ruler.id, id, noop);
    expect(householdStipend(s, 'seville')).toBeGreaterThan(1.5);
    const budget = computeMonthlyBudget(s, 'seville');
    expect(budget.courtSalaries).toBeGreaterThan(householdStipend(s, 'seville'));
    for (let i = 0; i < 7; i++) {
      spawnCharacter(s, 'seville', 5, { gender: 'M', fatherId: ruler.id });
    }
    expect(fertilityMultiplier(s, ruler.id)).toBeLessThanOrEqual(0.5);
  });

  it('save/load hash equality with wives + 5 concubines', () => {
    let s = createGame('eve-of-zallaqa', 'seville', '42');
    const ruler = rulerOf(s, 'seville');
    const women = addWomen(s, 'seville', 6);
    for (const id of women.slice(0, 5)) takeConcubine(s, ruler.id, id, noop);
    registerBirth(s, ruler.id, women[0]!);
    s = applyCommand(s, { type: 'tick' });
    if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
      const household = imported.envelope.state.households?.[ruler.id];
      expect(household?.concubineIds.length).toBe(5);
      expect(household?.ummWaladIds.length).toBe(1);
    }
  });
});
