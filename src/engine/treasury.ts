/** Diwan al-Mal: single-source monthly budget + fiscal levers. */
import type { GameState } from './types';
import { PROVINCE_BY_ID } from './data/provinces';
import { remittanceEfficiency } from './governors';
import { populationModifier } from './provincePop';
import { produceOf } from './agriculture';
import { holdingShare } from './holdings';
import { householdStipend } from './household';
import { courtSalaries as positionSalaries, positionBonus } from './courtPositions';
import { vassalTributeReceived, vassalRecord } from './vassalage';

export interface MonthlyBudget {
  kharaj: number; suq: number; customs: number; pariasReceived: number;
  income: number;
  maaUpkeep: number; campaign: number; courtSalaries: number;
  pariasPaid: number; loanInterest: number; expenses: number;
  net: number; projectedAutumnHarvest: number;
}

export const taxMultiplier = (s: GameState, factionId: string): number =>
  [0.8, 1, 1.25][s.factions[factionId]?.taxRate ?? 1]!;

export function computeMonthlyBudget(s: GameState, factionId: string): MonthlyBudget {
  const faction = s.factions[factionId]!;
  const provinces = Object.values(s.provinces)
    .filter((p) => p.owner === factionId ||
      holdingShare(s, p.id, factionId) > 0).map((p) => p.id);
  const tax = taxMultiplier(s, factionId);
  const vizierBonus = Object.values(s.characters).some((c) =>
    c.alive && c.factionId === factionId && c.courtOffice === 'vizier') ? 1.05 : 1;
  let kharaj = 0; let suq = 0; let customs = 0;
  for (const pid of provinces) {
    const province = s.provinces[pid]!;
    const wealth = PROVINCE_BY_ID.get(pid)?.wealth ?? 0;
    const irrigation = s.provinceUpgrades?.[pid]?.irrigation ?? 0;
    const funduq = s.provinceUpgrades?.[pid]?.funduq ?? 0;
    const sulhFactor = province.sulhUntilTick > s.tick ? 0.6 : 1;
    const unrestFactor = 1 - province.unrest / 200;
    const base = wealth * sulhFactor * unrestFactor *
      remittanceEfficiency(s, pid) * populationModifier(s, pid);
    const share = holdingShare(s, pid, factionId);
    kharaj += base * (1 + irrigation * 0.25) * 1.55 * share;
    suq += base * (0.45 + funduq * 0.3) * share;
    if (produceOf(pid) === 'maritime_trade') {
      const besieged = s.armies.some((a) => a.besieging === pid);
      customs += wealth * 0.35 * (besieged ? 0.5 : 1) * share *
        (1 + positionBonus(s, factionId, 'admiral') * 0.25);
    }
  }
  kharaj = kharaj * tax * vizierBonus;
  suq = suq * tax * vizierBonus * (1 + positionBonus(s, factionId, 'muhtasib') * 0.15);
  const pariasReceived = s.tributes
    .filter((t) => t.receiver === factionId && t.untilTick > s.tick)
    .reduce((sum, t) => sum + t.amount, 0);
  const pariasPaid = s.tributes
    .filter((t) => t.payer === factionId && t.untilTick > s.tick)
    .reduce((sum, t) => sum + t.amount, 0);
  const debasement = s.debasement?.[factionId];
  const inflation = debasement && debasement.untilTick > s.tick
    ? 1 + debasement.level : 1;
  const maaUpkeep = s.armies
    .filter((a) => a.faction === factionId && a.mercenaryId === null)
    .reduce((sum, a) => sum + a.strength, 0) * 0.004 * inflation;
  const campaign = s.armies.filter((a) => a.faction === factionId &&
    s.provinces[a.province]?.owner !== factionId).length * 9;
  const officeholders = Object.values(s.characters).filter((c) =>
    c.alive && c.factionId === factionId && c.courtOffice).length;
  const governors = Object.entries(s.governors ?? {})
    .filter(([pid]) => provinces.includes(pid)).length;
  const courtSalaries = 4 + provinces.length * 3 + faction.prestige * 0.1 +
    Math.max(0, faction.treasury - 1500) * 0.025 +
    officeholders * 1.5 + governors * 1 + householdStipend(s, factionId) +
    positionSalaries(s, factionId);
  const loanInterest = (s.loans ?? [])
    .filter((loan) => loan.factionId === factionId)
    .reduce((sum, loan) => sum + loan.principal * 0.007, 0);
  const ownGross = kharaj + suq + customs;
  const vassalTribute = vassalTributeReceived(s, factionId, (id) =>
    Object.values(s.holdings ?? {}).filter((h) => h.ownerId === id).length * 6);
  const liegeId = s.vassals?.[factionId]?.liegeId;
  const tributePaid = liegeId
    ? ownGross * vassalRecord(s, factionId).tributeRate : 0;
  const income = ownGross + pariasReceived + vassalTribute;
  const expenses = maaUpkeep + campaign + courtSalaries + pariasPaid + loanInterest + tributePaid;
  return {
    kharaj, suq, customs, pariasReceived, income,
    maaUpkeep, campaign, courtSalaries, pariasPaid, loanInterest, expenses,
    net: income - expenses,
    projectedAutumnHarvest: projectedHarvest(s, factionId),
  };
}

export function projectedHarvest(s: GameState, factionId: string): number {
  let total = 0;
  for (const province of Object.values(s.provinces)) {
    if (province.owner !== factionId) continue;
    total += provinceHarvest(s, province.id);
  }
  return total;
}

export function provinceHarvest(s: GameState, provinceId: string): number {
  const pop = s.provincePop?.[provinceId];
  const wealth = PROVINCE_BY_ID.get(provinceId)?.wealth ?? 4;
  const upgrades = s.provinceUpgrades?.[provinceId];
  const rural = pop?.rural ?? wealth * 1400;
  const weather = s.weather?.[weatherZone(provinceId)] ?? 'normal';
  const noria = upgrades?.noria ?? 0;
  let weatherMult = weather === 'bumper' ? 1.45
    : weather === 'dry_spell' ? 0.8 : weather === 'drought' ? 0.45 : 1;
  if (weatherMult < 1) weatherMult = 1 - (1 - weatherMult) * Math.pow(0.5, noria);
  const governorId = s.governors?.[provinceId];
  const governor = governorId ? s.characters[governorId] : undefined;
  const governorMult = governor ? 0.9 + governor.statecraft * 0.03 : 0.92;
  return (rural / 1000) * wealth * 0.55 *
    (1 + (upgrades?.irrigation ?? 0) * 0.3 + noria * 0.12) *
    governorMult * weatherMult;
}

const weatherZone = (provinceId: string): string => {
  const produce = produceOf(provinceId);
  if (produce === 'grain_olives') return 'guadalquivir';
  if (produce === 'huerta_silk') return 'levante';
  if (produce === 'terraced_orchards') return 'sierra';
  return 'meseta';
};

/** Fiscal levers. */
export function borrowLoan(s: GameState, factionId: string, amount: 250 | 500): boolean {
  s.loans ??= [];
  if (s.loans.filter((loan) => loan.factionId === factionId).length >= 2) return false;
  s.loans.push({
    factionId, principal: amount, startedTick: s.tick, dueTick: s.tick + 60,
  });
  s.factions[factionId]!.treasury += amount;
  return true;
}

export function repayLoan(s: GameState, factionId: string): boolean {
  const loan = (s.loans ?? []).find((entry) => entry.factionId === factionId);
  if (!loan) return false;
  if (s.factions[factionId]!.treasury < loan.principal) return false;
  s.factions[factionId]!.treasury -= loan.principal;
  s.loans = (s.loans ?? []).filter((entry) => entry !== loan);
  return true;
}

export function loansTick(
  s: GameState,
  log: (key: string, params: Record<string, string | number>) => void,
): void {
  for (const loan of [...(s.loans ?? [])]) {
    if (s.tick < loan.dueTick) continue;
    const faction = s.factions[loan.factionId]!;
    if (faction.treasury >= loan.principal) {
      faction.treasury -= loan.principal;
      log('ev.loanRepaid', { a: loan.factionId });
    } else {
      faction.prestige = Math.max(0, faction.prestige - 12);
      const ruler = s.dynasties[loan.factionId]?.ruler;
      if (ruler) ruler.legitimacy = Math.max(0, ruler.legitimacy - 10);
      log('ev.loanDefault', { a: loan.factionId });
    }
    s.loans = (s.loans ?? []).filter((entry) => entry !== loan);
  }
  // Debasement decay.
  for (const [factionId, state] of Object.entries(s.debasement ?? {})) {
    if (s.tick >= state.untilTick) delete s.debasement![factionId];
    else state.level = Math.max(0, state.level - 0.18 / 60);
  }
}

export function debaseDinars(
  s: GameState, factionId: string,
  log: (key: string, params: Record<string, string | number>) => void,
): boolean {
  s.debaseCooldowns ??= {};
  if (s.tick - (s.debaseCooldowns[factionId] ?? -9999) < 120) return false;
  const provinces = Object.values(s.provinces)
    .filter((p) => p.owner === factionId).length;
  const injection = 150 + provinces * 60;
  s.factions[factionId]!.treasury += injection;
  s.debasement ??= {};
  s.debasement[factionId] = { untilTick: s.tick + 60, level: 0.18 };
  s.debaseCooldowns[factionId] = s.tick;
  const ruler = s.dynasties[factionId]?.ruler;
  if (ruler) ruler.legitimacy = Math.max(0, ruler.legitimacy - 12);
  log('ev.debased', { a: factionId, amount: injection });
  return true;
}
