import { describe, expect, it } from 'vitest';
import {
  createGame, applyCommand, warDesire, pariasAmount, pariasSolvent,
  grossMonthlyIncome, resolvePeace,
} from '../simulation';
import { declareWar, recordCapture, warscoreFor, maxTransfer } from '../war';
import { stepMonths } from '../tick';

describe('balance overhaul: AI war, warscore, parias solvency', () => {
  it('AI declares wars and provinces change hands within 5 years (422ah)', () => {
    let s = createGame('fall-of-caliphate', 'seville', 42);
    const owners0 = Object.fromEntries(
      Object.values(s.provinces).map((p) => [p.id, p.owner]));
    s = stepMonths(s, 60);
    const changed = Object.values(s.provinces)
      .filter((p) => owners0[p.id] !== p.owner).length;
    expect(changed + (s.wars?.length ?? 0)).toBeGreaterThan(0);
    expect(s.log.some((e) => e.key === 'ev.warDeclared') ||
      changed > 0 || (s.wars?.length ?? 0) > 0).toBe(true);
  }, 30000);

  it('war desire favors stronger aggressive neighbours, truces block', () => {
    const s = createGame('eve-of-zallaqa', 'seville', 42);
    expect(warDesire(s, 'leon', 'badajoz')).toBeGreaterThan(
      warDesire(s, 'denia', 'leon'));
    s.truces.push({ a: 'leon', b: 'badajoz', untilTick: 999 });
    expect(warDesire(s, 'leon', 'badajoz')).toBeLessThan(0);
  });

  it('warscore from occupation and peace transfer cap', () => {
    const s = createGame('fall-of-caliphate', 'seville', 42);
    declareWar(s, 'seville', 'granada');
    s.provinces['jaen']!.owner = 'seville';
    recordCapture(s, 'seville', 'granada', 'jaen');
    expect(warscoreFor(s, 'seville', 'granada')).toBeGreaterThan(0);
    expect(maxTransfer(95)).toBe(3);
    expect(maxTransfer(60)).toBe(1);
    resolvePeace(s, 'seville', 'granada', 'enforce', 'seville');
    expect(s.wars).toHaveLength(0);
    expect(s.truces.some((t) =>
      (t.a === 'seville' && t.b === 'granada') ||
      (t.a === 'granada' && t.b === 'seville'))).toBe(true);
    expect(s.provinces['jaen']!.owner).toBe('seville');
  });

  it('parias capped at 30% of income and solvency guard refuses ruin', () => {
    const s = createGame('fall-of-caliphate', 'seville', 42);
    const amount = pariasAmount(s, 'denia', 'leon');
    expect(amount).toBeLessThanOrEqual(
      Math.max(4, Math.floor(grossMonthlyIncome(s, 'denia') * 0.3)));
    s.factions['denia']!.treasury = 5;
    expect(pariasSolvent(s, 'denia', 40)).toBe(false);
  });

  it('AI disbands mercenaries in peacetime', () => {
    let s = createGame('fall-of-caliphate', 'seville', 42);
    s = applyCommand(s, { type: 'hireMercenaries', faction: 'granada' });
    const before = s.mercenaries.filter((m) => m.employer === 'granada').length;
    s = stepMonths(s, 3);
    const after = s.mercenaries.filter((m) => m.employer === 'granada').length;
    expect(before).toBeGreaterThan(0);
    expect(after).toBeLessThan(before);
  });

  it('cadet succession fallback assigns heirs to heirless dynasties', () => {
    let s = createGame('fall-of-caliphate', 'seville', 42);
    for (const d of Object.values(s.dynasties)) d.heir = null;
    s = stepMonths(s, 2);
    const withHeir = Object.values(s.dynasties).filter((d) => d.heir).length;
    expect(withHeir).toBeGreaterThan(3);
  });

  it('province investment gold sink works and caps', () => {
    let s = createGame('fall-of-caliphate', 'seville', 42);
    s.factions['seville']!.treasury = 5000;
    s = applyCommand(s, { type: 'investProvince', province: 'seville', kind: 'irrigation' });
    expect(s.provinceUpgrades?.['seville']?.irrigation).toBe(1);
    expect(s.factions['seville']!.treasury).toBe(4780);
  });
});
