import { describe, expect, it } from 'vitest';
import { createGame, stateHash } from '../simulation';
import {
  directVassalCap, getAllSubVassals, getDirectVassals, getTopLiege,
  grantHolding, internalWarAllowed, modifyContract, retractVassal,
  setLiege, transferVassal, vassalRecord, vassalStance,
  vassalTributeReceived, wouldCreateVassalCycle,
} from '../vassalage';
import { householdOf } from '../household';
import { computeMonthlyBudget } from '../treasury';
import { exportSave, importSave } from '../serialization';

function grantTwo(s: ReturnType<typeof createGame>): [string, string] {
  const holdings = Object.values(s.holdings ?? {})
    .filter((h) => h.ownerId === 'seville' && h.type === 'hisn');
  const candidates = Object.values(s.characters).filter(
    (c) => c.alive && c.factionId === 'seville' && c.gender === 'M' &&
      c.role === 'commander' && c.birthYearHijri < 400);
  const a = grantHolding(s, holdings[0]!.id, candidates[0]!.id, () => undefined)!;
  const b = grantHolding(s, holdings[1]!.id, candidates[1]!.id, () => undefined)!;
  return [a, b];
}

describe('multi-tier vassals', () => {
  it('3-tier tree, cycle prevention, transfer/retract', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const [a, b] = grantTwo(s);
    expect(getDirectVassals(s, 'seville')).toContain(a);
    expect(transferVassal(s, b, a)).toBe(true);
    expect(vassalRecord(s, b).liegeId).toBe(a);
    expect(getTopLiege(s, b)).toBe('seville');
    expect(getAllSubVassals(s, 'seville')).toEqual(expect.arrayContaining([a, b]));
    expect(wouldCreateVassalCycle(s, 'seville', b)).toBe(true);
    expect(setLiege(s, 'seville', b)).toBe(false);
    expect(retractVassal(s, b)).toBe(true);
    expect(vassalRecord(s, b).liegeId).toBe('seville');
  });

  it('grant rejects wives; tribute trickle-up; contract; cap; stance', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === 'seville' && c.role === 'ruler')!;
    const wifeId = householdOf(s, ruler.id).wifeIds[0]!;
    const holding = Object.values(s.holdings ?? {})
      .find((h) => h.ownerId === 'seville' && h.type === 'hisn')!;
    expect(grantHolding(s, holding.id, wifeId, () => undefined)).toBeNull();
    const [a, b] = grantTwo(s);
    transferVassal(s, b, a);
    const tribute = vassalTributeReceived(s, 'seville', () => 100);
    // a: (100 + b's 100*0.2) * 0.2 = 24
    expect(tribute).toBeCloseTo(24, 5);
    const budget = computeMonthlyBudget(s, 'seville');
    expect(budget.income).toBeGreaterThan(0);
    expect(modifyContract(s, a, 0.3)).toBe(true);
    expect(vassalRecord(s, a).libertyDesire).toBeGreaterThan(0);
    expect(directVassalCap(s, 'seville')).toBeGreaterThanOrEqual(6);
    expect(['glory_hound', 'courtly', 'parochial', 'zealot', 'frontier'])
      .toContain(vassalStance(s, a));
  });

  it('realm authority gates internal wars', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const [a] = grantTwo(s);
    s.realmAuthority = { seville: 2 };
    expect(internalWarAllowed(s, a)).toBe(true);
    s.realmAuthority = { seville: 3 };
    expect(internalWarAllowed(s, a)).toBe(false);
    vassalRecord(s, a).rights.push('war_declaration');
    expect(internalWarAllowed(s, a)).toBe(true);
  });

  it('save/load hash equality with 3-tier hierarchy', () => {
    const s = createGame('eve-of-zallaqa', 'seville', '42');
    const holdings = Object.values(s.holdings ?? {})
      .filter((h) => h.ownerId === 'seville' && h.type === 'hisn');
    const candidates = Object.values(s.characters).filter(
      (c) => c.alive && c.factionId === 'seville' && c.gender === 'M' &&
        c.role === 'commander' && c.birthYearHijri < 460);
    const a = grantHolding(s, holdings[0]!.id, candidates[0]!.id, () => undefined)!;
    const b = grantHolding(s, holdings[1]!.id, candidates[1]!.id, () => undefined)!;
    transferVassal(s, b, a);
    s.realmAuthority = { seville: 3 };
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
      expect(getTopLiege(imported.envelope.state, b)).toBe('seville');
    }
  });
});
