import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
const stepDay = (s: ReturnType<typeof createGame>) => {
  if (s.pendingEvent) Object.assign(s, applyCommand(s, { type: 'eventChoice', choiceIndex: 0 }));
  if (s.pendingMentalBreak) Object.assign(s, applyCommand(s, { type: 'mentalBreakChoice', choice: 0 }));
  Object.assign(s, applyCommand(s, { type: 'stepDay' }));
};
import { getSkillBreakdown } from '../skills';
import { addCkTrait, ckTraitsOf, rollInheritedTraits } from '../traits';
import { computeFertility, romance, seduce, visitChambers } from '../fertility';
import { nameNewborn } from '../pregnancy';
import { eligibleForOffice, householdOf, takeConcubine } from '../household';
import { exportSave, importSave } from '../serialization';

const rulerOf = (s: ReturnType<typeof createGame>) =>
  Object.values(s.characters).find(
    (c) => c.alive && c.factionId === s.playerFaction && c.role === 'ruler')!;

describe('fertility and traits', () => {
  it('6 skills breakdown + opposing trait exclusion', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s);
    const breakdown = getSkillBreakdown(s, ruler.id);
    expect(breakdown).toHaveLength(6);
    for (const entry of breakdown) {
      expect(entry.total).toBe(Math.max(0, entry.base + entry.traits));
    }
    ruler.ckTraits = ['lustful'];
    expect(addCkTrait(s, ruler.id, 'chaste')).toBe(false);
    expect(ckTraitsOf(s, ruler.id)).toContain('lustful');
    expect(ckTraitsOf(s, ruler.id)).not.toContain('chaste');
  });

  it('inheritance + fertility curve', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s);
    const wife = Object.values(s.characters).find(
      (c) => c.alive && c.gender === 'F' && c.factionId === 'seville' &&
        c.birthYearHijri > 380 && c.birthYearHijri < 405)!;
    ruler.ckTraits = ['genius'];
    wife.ckTraits = ['genius', 'fecund'];
    let inherited = 0;
    for (let i = 0; i < 40; i++) {
      if (rollInheritedTraits(s, ruler.id, wife.id)
        .some((t) => ['quick', 'intelligent', 'genius'].includes(t))) inherited++;
    }
    expect(inherited).toBeGreaterThan(15);
    expect(computeFertility(s, wife.id)).toBeGreaterThan(0);
    wife.birthYearHijri = 300; // far past fertile age
    expect(computeFertility(s, wife.id)).toBe(0);
  });

  it('visit cooldown, seduce secret, romance soulmate', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s);
    const wifeId = householdOf(s, ruler.id).wifeIds[0]!;
    const stressBefore = s.stress;
    expect(visitChambers(s, ruler.id, wifeId, () => undefined)).toBe(true);
    expect(s.stress).toBeLessThanOrEqual(stressBefore);
    expect(visitChambers(s, ruler.id, wifeId, () => undefined)).toBe(false);
    const outsider = Object.values(s.characters).find(
      (c) => c.alive && c.gender === 'F' && c.factionId !== 'seville' &&
        c.birthYearHijri > 390 && c.birthYearHijri < 405)!;
    outsider.ckTraits = ['lustful'];
    ruler.statecraft = 10; ruler.learning = 10;
    let seduced = false;
    for (let i = 0; i < 20 && !seduced; i++) {
      seduced = seduce(s, ruler.id, outsider.id, () => undefined);
    }
    expect(seduced).toBe(true);
    expect((s.secrets ?? []).some((secret) => secret.type === 'illicit_liaison'))
      .toBe(true);
    let soulmate = false;
    for (let i = 0; i < 20 && !soulmate; i++) {
      soulmate = romance(s, ruler.id, wifeId, () => undefined);
    }
    expect(soulmate).toBe(true);
    expect((s.lovers ?? []).some((l) => l.soulmate)).toBe(true);
  });

  it('270-day pregnancy, umm walad, custom naming, office block', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = rulerOf(s);
    const concubine = Object.values(s.characters).find(
      (c) => c.alive && c.gender === 'F' && c.factionId === 'seville' &&
        !c.spouseIds.length && c.birthYearHijri > 390 && c.birthYearHijri < 405)!;
    takeConcubine(s, ruler.id, concubine.id, () => undefined);
    expect(eligibleForOffice(s, concubine.id)).toBe(false);
    s.pregnancies = [{
      id: 'test-preg', motherId: concubine.id,
      biologicalFatherId: ruler.id, presumedFatherId: ruler.id,
      conceivedDay: s.totalDays, dueDay: s.totalDays + 270,
      revealed: false, disputedHeritage: false,
    }];
    for (let day = 0; day < 65; day++) stepDay(s);
    expect(ckTraitsOf(s, concubine.id)).toContain('pregnant');
    for (let day = 0; day < 220 && s.pregnancies?.length; day++) stepDay(s);
    expect(s.pregnancies?.length ?? 0).toBe(0);
    expect(householdOf(s, ruler.id).ummWaladIds).toContain(concubine.id);
    const childId = s.pendingBirth?.childId;
    expect(childId).toBeTruthy();
    expect(nameNewborn(s, childId!, 'Yusuf al-Mansur')).toBe(true);
    expect(s.characters[childId!]!.name.en).toBe('Yusuf al-Mansur');
  });

  it('mid-pregnancy save/load hash equality', () => {
    const s = createGame('eve-of-zallaqa', 'seville', '42');
    const ruler = rulerOf(s);
    const wifeId = householdOf(s, ruler.id).wifeIds[0]!;
    s.pregnancies = [{
      id: 'save-preg', motherId: wifeId, biologicalFatherId: ruler.id,
      presumedFatherId: ruler.id, conceivedDay: s.totalDays - 120,
      dueDay: s.totalDays + 150, revealed: true, disputedHeritage: false,
    }];
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
      expect(imported.envelope.state.pregnancies?.[0]?.dueDay)
        .toBe(s.pregnancies[0]!.dueDay);
    }
  });
});
