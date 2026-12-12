import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, stateHash } from '../simulation';
import { enforceSoftCap, generateHistoricalName, SOFT_CAP } from '../population';
import { appointGovernor, dismissGovernor, remittanceEfficiency } from '../governors';
import { hireWanderer } from '../wanderers';
import { createSecret, exposeSecret } from '../secrets';
import { exportSave, importSave } from '../serialization';
import type { GameState } from '../types';

const BOOKMARKS: [string, string][] = [
  ['92ah', 'tariq'], ['138ah', 'umayyad'], ['300ah', 'emirate300'],
  ['366ah', 'caliphate366'], ['fall-of-caliphate', 'seville'],
  ['eve-of-zallaqa', 'seville'],
];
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
    if (s.pendingMentalBreak) s = applyCommand(s, { type: 'mentalBreakChoice', choice: 2 });
  }
  return s;
}

describe('living world pass 1', () => {
  it('extended seeding invariants + soft cap across 6 bookmarks', () => {
    for (const [bookmark, faction] of BOOKMARKS) {
      const s = createGame(bookmark, faction, '42');
      const living = Object.values(s.characters).filter((c) => c.alive);
      expect(living.length).toBeLessThanOrEqual(720);
      expect(living.length).toBeGreaterThan(40);
      for (const c of living) {
        for (const spouseId of c.spouseIds) {
          expect(s.characters[spouseId]?.spouseIds).toContain(c.id);
        }
        if (c.fatherId && s.characters[c.fatherId]) {
          expect(c.birthYearHijri - s.characters[c.fatherId]!.birthYearHijri)
            .toBeGreaterThanOrEqual(13);
        }
      }
      expect((s.wanderers ?? []).length).toBeGreaterThanOrEqual(12);
      expect(Object.keys(s.provincePop ?? {}).length).toBe(53);
    }
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const name = generateHistoricalName(s, 'M', 'andalusi');
    expect(name.en.length).toBeGreaterThan(3);
    expect(name.ar.length).toBeGreaterThan(3);
    // Soft cap pruning.
    for (let i = 0; i < 80; i++) {
      s.characters[`old-${i}`] = {
        id: `old-${i}`, name: { en: `Old ${i}`, ar: 'شيخ' }, gender: 'M',
        birthYearHijri: 350, alive: true, isHistorical: false, spouseIds: [],
        role: 'family', factionId: 'seville', locationProvinceId: 'seville',
        martial: 3, statecraft: 3, learning: 3, loyalty: 50, traits: [],
      };
    }
    enforceSoftCap(s);
    expect(Object.values(s.characters).filter((c) => c.alive).length)
      .toBeLessThanOrEqual(SOFT_CAP);
  });

  it('governor remittance, embezzlement secret, dismissal tyranny', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const provinceId = Object.values(s.provinces).find(
      (p) => p.owner === 'seville' && p.id !== 'seville')!.id;
    expect(remittanceEfficiency(s, provinceId)).toBe(0.82);
    const candidate = Object.values(s.characters)
      .filter((c) => c.alive && c.factionId === 'seville' && c.role !== 'ruler' && c.gender === 'M' && c.birthYearHijri < 400)
      .sort((a, b) => b.statecraft - a.statecraft)[0]!;
    candidate.statecraft = 10;
    expect(appointGovernor(s, provinceId, candidate.id)).toBe(true);
    expect(remittanceEfficiency(s, provinceId)).toBeGreaterThan(0.95);
    // Arbitrary dismissal -> tyranny.
    const gained = dismissGovernor(s, provinceId, noop);
    expect(gained).toBe(12);
    expect(s.tyranny).toBe(12);
    // Just cause dismissal -> 0.
    appointGovernor(s, provinceId, candidate.id);
    const secret = createSecret(s, candidate.id, 'diwan_embezzlement');
    exposeSecret(s, secret.id, noop);
    s.tyranny = 0;
    expect(dismissGovernor(s, provinceId, noop)).toBe(0);
    expect(s.tyranny).toBe(0);
    // Disloyal governor skims -> secret over time.
    candidate.loyalty = 0;
    s.opinionModifiers.push({
      observerId: candidate.id,
      targetId: Object.values(s.characters).find(
        (c) => c.alive && c.factionId === 'seville' && c.role === 'ruler')!.id,
      key: 'opinion.rival', value: -90, sinceTick: s.tick, untilTick: s.tick + 240,
    });
    appointGovernor(s, provinceId, candidate.id);
    s = runMonths(s, 60);
    expect((s.secrets ?? []).some((entry) =>
      entry.ownerId === candidate.id && entry.type === 'diwan_embezzlement')).toBe(true);
  });

  it('wanderer rotation and recruitment', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    expect((s.wanderers ?? []).length).toBeGreaterThanOrEqual(12);
    const before = (s.wanderers ?? []).map((w) => w.courtFaction).join(',');
    s = runMonths(s, 30);
    const after = (s.wanderers ?? []).map((w) => w.courtFaction).join(',');
    expect(after).not.toBe(before);
    s.factions['seville']!.treasury = 2000;
    s.factions['seville']!.prestige = 100;
    let hired = false;
    for (const wanderer of [...(s.wanderers ?? [])]) {
      if (hireWanderer(s, wanderer.characterId, noop)) {
        hired = true;
        expect(s.characters[wanderer.characterId]?.factionId).toBe('seville');
        break;
      }
    }
    expect(hired).toBe(true);
  });

  it('province population growth vs siege devastation + recovery', () => {
    let s = createGame('fall-of-caliphate', 'seville', '42');
    const start = s.provincePop!['cordoba']!.rural + s.provincePop!['cordoba']!.urban;
    s = runMonths(s, 24);
    const grown = s.provincePop!['cordoba']!.rural + s.provincePop!['cordoba']!.urban;
    expect(grown).toBeGreaterThan(start);
    // Siege devastation.
    const army = s.armies.find((a) => a.faction !== 'cordoba')!;
    army.besieging = 'cordoba';
    const beforeSiege = grown;
    s = runMonths(s, 6);
    const afterSiege = s.provincePop!['cordoba']!.rural + s.provincePop!['cordoba']!.urban;
    expect(afterSiege).toBeLessThan(beforeSiege);
    for (const a of s.armies) if (a.besieging === 'cordoba') a.besieging = null;
    s = runMonths(s, 24);
    const recovered = s.provincePop!['cordoba']!.rural + s.provincePop!['cordoba']!.urban;
    expect(recovered).toBeGreaterThan(afterSiege);
  });

  it('save/load hash equality with governors, wanderers, populations', () => {
    let s = createGame('eve-of-zallaqa', 'seville', '42');
    s = runMonths(s, 12);
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
      expect(Object.keys(imported.envelope.state.governors ?? {}).length)
        .toBeGreaterThan(0);
      expect((imported.envelope.state.wanderers ?? []).length)
        .toBeGreaterThanOrEqual(12);
    }
  });
});
