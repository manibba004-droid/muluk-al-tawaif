import { describe, expect, it } from 'vitest';
import { createGame, stateHash } from '../simulation';
import {
  COURT_POSITIONS, appointCourtPosition, aptitude, courtSalaries,
} from '../courtPositions';
import {
  activeKnights, assignCommander, eligibleKnights, knightCap,
  recruitCandidates,
} from '../commanders';
import { householdOf, takeConcubine } from '../household';
import { computeMonthlyBudget } from '../treasury';
import { exportSave, importSave } from '../serialization';

const rulerOf = (s: ReturnType<typeof createGame>) =>
  Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler')!;

describe('court and commanders', () => {
  it('aptitude, appointment, salary in budget, muhtasib suq boost', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    expect(COURT_POSITIONS).toHaveLength(8);
    const candidate = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === 'seville' && c.role === 'scholar' &&
        c.gender === 'M')!;
    candidate.learning = 10;
    expect(aptitude(s, 'physician', candidate.id)).toBeGreaterThan(50);
    const before = computeMonthlyBudget(s, 'seville');
    expect(appointCourtPosition(s, 'seville', 'muhtasib', candidate.id)).toBe(true);
    expect(courtSalaries(s, 'seville')).toBeGreaterThan(0);
    const after = computeMonthlyBudget(s, 'seville');
    expect(after.courtSalaries).toBeGreaterThan(before.courtSalaries);
    expect(after.suq).toBeGreaterThan(before.suq);
  });

  it('wives/concubines blocked from positions, command, knights', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s);
    const wifeId = householdOf(s, ruler.id).wifeIds[0]!;
    expect(appointCourtPosition(s, 'seville', 'physician', wifeId)).toBe(false);
    const army = s.armies.find((a) => a.faction === 'seville')!;
    expect(assignCommander(s, army.id, wifeId)).toBe(false);
    expect(eligibleKnights(s, 'seville').map((c) => c.id)).not.toContain(wifeId);
    const concubine = Object.values(s.characters).find(
      (c) => c.alive && c.gender === 'F' && c.factionId === 'seville' &&
        !c.spouseIds.length && c.birthYearHijri < 400)!;
    takeConcubine(s, ruler.id, concubine.id, () => undefined);
    expect(appointCourtPosition(s, 'seville', 'tutor', concubine.id)).toBe(false);
    expect(eligibleKnights(s, 'seville').map((c) => c.id))
      .not.toContain(concubine.id);
  });

  it('recruitment cooldowns + knight cap/flags + commander assignment', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const before = Object.values(s.characters).filter((c) => c.alive).length;
    expect(recruitCandidates(s, 'champions', () => undefined)).toBe(true);
    expect(Object.values(s.characters).filter((c) => c.alive).length)
      .toBeGreaterThan(before);
    expect(recruitCandidates(s, 'champions', () => undefined)).toBe(false);
    expect(recruitCandidates(s, 'learned', () => undefined)).toBe(true);
    const knights = activeKnights(s, 'seville');
    expect(knights.length).toBeLessThanOrEqual(knightCap(s, 'seville'));
    s.knightFlags = { [knights[0]!.id]: 'forbid' };
    expect(activeKnights(s, 'seville').map((c) => c.id))
      .not.toContain(knights[0]!.id);
    const army = s.armies.find((a) => a.faction === 'seville')!;
    expect(assignCommander(s, army.id, knights[1]!.id)).toBe(true);
    expect(army.commanderId).toBe(knights[1]!.id);
  });

  it('save/load hash equality with court + knights', () => {
    const s = createGame('eve-of-zallaqa', 'seville', '42');
    const candidate = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === 'seville' && c.gender === 'M' &&
        c.role !== 'ruler')!;
    appointCourtPosition(s, 'seville', 'physician', candidate.id);
    s.hospitality = { seville: 2 };
    s.knightFlags = { [candidate.id]: 'force' };
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
    }
  });
});
