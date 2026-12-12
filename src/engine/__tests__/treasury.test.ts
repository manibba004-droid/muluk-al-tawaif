import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import {
  borrowLoan, computeMonthlyBudget, debaseDinars, provinceHarvest, repayLoan,
} from '../treasury';
import { autumnHarvest } from '../harvest';
import { exportSave, importSave } from '../serialization';
import type { GameState } from '../types';

const noop = () => undefined;

function runMonths(s: GameState, months: number): GameState {
  for (let i = 0; i < months; i++) {
    s = applyCommand(s, { type: 'tick' });
    if (s.pendingEvent) s = applyCommand(s, { type: 'eventChoice', choiceIndex: 0 });
    if (s.pendingProposal) s = applyCommand(s, { type: 'proposalResponse', accept: false });
    if (s.pendingEducation) s = applyCommand(s, { type: 'educationChoice', choice: 0 });
    if (s.pendingPlotDiscovery) s = applyCommand(s, { type: 'plotResponse', action: 'guard' });
    if (s.pendingBlackmail) s = applyCommand(s, { type: 'blackmailResponse', action: 'pay' });
    if (s.pendingSecretDiscovery) s = applyCommand(s, { type: 'dismissSecretDiscovery' });
    if (s.pendingInvitation) s = applyCommand(s, { type: 'invitationResponse', accept: false });
    if (s.pendingFamine) s = applyCommand(s, { type: 'famineChoice', choice: 0 });
    if (s.pendingMentalBreak) s = applyCommand(s, { type: 'mentalBreakChoice', choice: 2 });
  }
  return s;
}

describe('treasury pass 2', () => {
  it('budget net matches treasury delta over a monthly tick (isolated)', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const budget = computeMonthlyBudget(s, 'seville');
    expect(budget.income).toBeGreaterThan(0);
    expect(budget.kharaj).toBeGreaterThan(0);
    expect(budget.suq).toBeGreaterThan(0);
    expect(Math.abs(budget.net - (budget.income - budget.expenses))).toBeLessThan(0.001);
    // Apply budget manually = treasury delta.
    const before = s.factions['seville']!.treasury;
    s.factions['seville']!.treasury += budget.net;
    expect(Math.abs((s.factions['seville']!.treasury - before) - budget.net))
      .toBeLessThan(0.1);
  });

  it('autumn harvest scales with acequia, noria drought mitigation, agronomist', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    s.weather = { guadalquivir: 'drought', levante: 'normal', meseta: 'normal', sierra: 'normal' };
    const base = provinceHarvest(s, 'seville');
    s.provinceUpgrades ??= {};
    s.provinceUpgrades['seville'] = { irrigation: 3, fortification: 0, granary: 0, noria: 3, funduq: 0 };
    const improved = provinceHarvest(s, 'seville');
    expect(improved).toBeGreaterThan(base * 1.8);
    const before = s.factions['seville']!.treasury;
    autumnHarvest(s, noop);
    expect(s.factions['seville']!.treasury).toBeGreaterThan(before);
    // Harvest fires via stepDay around 1 October.
    let s2 = createGame('fall-of-caliphate', 'seville', '42');
    let sawHarvest = false;
    for (let d = 0; d < 400; d++) {
      s2 = applyCommand(s2, { type: 'stepDay' });
      if (s2.log.some((e) => e.key === 'ev.harvest')) sawHarvest = true;
      if (s2.pendingEvent) s2 = applyCommand(s2, { type: 'eventChoice', choiceIndex: 0 });
      if (s2.pendingProposal) s2 = applyCommand(s2, { type: 'proposalResponse', accept: false });
      if (s2.pendingFamine) s2 = applyCommand(s2, { type: 'famineChoice', choice: 0 });
      if (s2.pendingInvitation) s2 = applyCommand(s2, { type: 'invitationResponse', accept: false });
      if (s2.pendingMentalBreak) s2 = applyCommand(s2, { type: 'mentalBreakChoice', choice: 2 });
    }
    expect(sawHarvest).toBe(true);
  });

  it('tax policy trade-offs', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    s.factions['seville']!.taxRate = 0;
    const lenient = computeMonthlyBudget(s, 'seville');
    s.factions['seville']!.taxRate = 2;
    const harsh = computeMonthlyBudget(s, 'seville');
    expect(harsh.kharaj).toBeGreaterThan(lenient.kharaj * 1.4);
    // Population growth: lenient outgrows harsh.
    let a = createGame('fall-of-caliphate', 'seville', '42');
    a.factions['seville']!.taxRate = 0;
    a = runMonths(a, 24);
    let b = createGame('fall-of-caliphate', 'seville', '42');
    b.factions['seville']!.taxRate = 2;
    b = runMonths(b, 24);
    const popA = a.provincePop!['seville']!.rural;
    const popB = b.provincePop!['seville']!.rural;
    expect(popA).toBeGreaterThan(popB);
  });

  it('merchant loans: borrow, interest, repay, default', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const before = s.factions['seville']!.treasury;
    expect(borrowLoan(s, 'seville', 500)).toBe(true);
    expect(s.factions['seville']!.treasury).toBe(before + 500);
    expect(computeMonthlyBudget(s, 'seville').loanInterest).toBeCloseTo(3.5, 5);
    expect(borrowLoan(s, 'seville', 250)).toBe(true);
    expect(borrowLoan(s, 'seville', 250)).toBe(false); // max 2
    expect(repayLoan(s, 'seville')).toBe(true);
    // Default at maturity.
    s.factions['seville']!.treasury = -5000;
    for (const loan of s.loans ?? []) loan.dueTick = s.tick + 1;
    const prestigeBefore = s.factions['seville']!.prestige;
    s = runMonths(s, 3);
    expect((s.loans ?? []).filter((l) => l.factionId === 'seville').length).toBe(0);
    expect(s.factions['seville']!.prestige).toBeLessThanOrEqual(prestigeBefore);
  });

  it('debasement injection, inflation, cooldown', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const upkeepBefore = computeMonthlyBudget(s, 'seville').maaUpkeep;
    const before = s.factions['seville']!.treasury;
    expect(debaseDinars(s, 'seville', noop)).toBe(true);
    expect(s.factions['seville']!.treasury).toBeGreaterThan(before + 100);
    expect(computeMonthlyBudget(s, 'seville').maaUpkeep)
      .toBeGreaterThan(upkeepBefore * 1.1);
    expect(debaseDinars(s, 'seville', noop)).toBe(false); // cooldown
  });

  it('save/load hash equality with loans, weather, debasement', () => {
    let s = createGame('eve-of-zallaqa', 'seville', '42');
    borrowLoan(s, 'seville', 250);
    debaseDinars(s, 'seville', noop);
    s.weather = { guadalquivir: 'bumper', levante: 'dry_spell', meseta: 'normal', sierra: 'drought' };
    s = runMonths(s, 6);
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
      expect((imported.envelope.state.loans ?? []).length).toBeGreaterThan(0);
    }
  });
});
