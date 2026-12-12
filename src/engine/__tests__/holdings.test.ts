import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import { HOLDING_SEEDS, holdingsOfProvince } from '../data/holdings';
import { PROVINCE_SEEDS } from '../data/provinces';
import { annexHolding, holdingShare, isSplit } from '../holdings';
import { computeMonthlyBudget } from '../treasury';
import { evaluateEndgame } from '../endgame';
import { exportSave, importSave } from '../serialization';

describe('holdings pass 1', () => {
  it('every province has 3-5 named holdings', () => {
    for (const province of PROVINCE_SEEDS) {
      const holdings = holdingsOfProvince(province.id);
      expect(holdings.length).toBeGreaterThanOrEqual(3);
      expect(holdings.length).toBeLessThanOrEqual(5);
      expect(holdings.filter((h) => h.type === 'madina').length).toBe(1);
      for (const holding of holdings) {
        expect(holding.nameEn.length).toBeGreaterThan(1);
        expect(holding.nameAr.length).toBeGreaterThan(1);
        expect(Math.abs(holding.dx)).toBeLessThan(0.5);
        expect(Math.abs(holding.dy)).toBeLessThan(0.5);
      }
    }
    expect(HOLDING_SEEDS.length).toBeGreaterThanOrEqual(159);
  });

  it('single holding annexation splits province and routes income', () => {
    const s = createGame('fall-of-caliphate', 'cordoba', '42');
    const carmona = Object.values(s.holdings ?? {})
      .find((h) => h.provinceId === 'seville' && h.type === 'hisn')!;
    const sevilleBefore = computeMonthlyBudget(s, 'seville').kharaj;
    const cordobaBefore = computeMonthlyBudget(s, 'cordoba').kharaj;
    expect(annexHolding(s, carmona.id, 'cordoba')).toBe(true);
    expect(isSplit(s, 'seville')).toBe(true);
    expect(s.provinces['seville']!.owner).toBe('seville'); // madina unchanged
    expect(holdingShare(s, 'seville', 'cordoba')).toBeGreaterThan(0.1);
    expect(computeMonthlyBudget(s, 'seville').kharaj).toBeLessThan(sevilleBefore);
    expect(computeMonthlyBudget(s, 'cordoba').kharaj).toBeGreaterThan(cordobaBefore);
  });

  it('defeat only at zero holdings', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    // Lose all province capitals but keep one hisn.
    for (const province of Object.values(s.provinces)) {
      if (province.owner === 'seville') province.owner = 'cordoba';
    }
    for (const holding of Object.values(s.holdings ?? {})) {
      if (holding.ownerId === 'seville' && holding.type === 'madina') {
        holding.ownerId = 'cordoba';
      }
    }
    expect(evaluateEndgame(s)?.kind).not.toBe('defeat');
    for (const holding of Object.values(s.holdings ?? {})) {
      if (holding.ownerId === 'seville') holding.ownerId = 'cordoba';
    }
    expect(evaluateEndgame(s)).toEqual({ kind: 'defeat', cause: 'noProvinces' });
  });

  it('split-province save/load hash equality', () => {
    let s = createGame('eve-of-zallaqa', 'seville', '42');
    const target = Object.values(s.holdings ?? {})
      .find((h) => h.provinceId === 'granada' && h.type === 'hisn')!;
    target.occupiedBy = 'seville';
    s = applyCommand(s, { type: 'annexHolding', holdingId: target.id });
    expect(s.holdings?.[target.id]?.ownerId).toBe('seville');
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
      expect(isSplit(imported.envelope.state, 'granada')).toBe(true);
    }
  });
});
