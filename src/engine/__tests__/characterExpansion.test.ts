import { describe, expect, it } from 'vitest';
import { createGame, stateHash } from '../simulation';
import { simulationTier } from '../population';
import { castellanOf, parleyCastellan, siegeResilience } from '../castellans';
import { eligibleForOffice, householdOf, takeConcubine } from '../household';
import { filterCharacters } from '../../ui/CharacterFinderModal';
import { exportSave, importSave } from '../serialization';

const BOOKMARKS: [string, string][] = [
  ['92ah', 'tariq'], ['138ah', 'umayyad'], ['300ah', 'emirate300'],
  ['366ah', 'caliphate366'], ['fall-of-caliphate', 'seville'],
  ['eve-of-zallaqa', 'seville'],
];

describe('character expansion', () => {
  it('all 6 bookmarks >=350 living, unique ids, parent gaps', () => {
    for (const [bookmark, faction] of BOOKMARKS) {
      const s = createGame(bookmark, faction, '42');
      const living = Object.values(s.characters).filter((c) => c.alive);
      expect(living.length).toBeGreaterThanOrEqual(350);
      expect(living.length).toBeLessThanOrEqual(720);
      expect(new Set(living.map((c) => c.id)).size).toBe(living.length);
      for (const c of living) {
        if (c.fatherId && s.characters[c.fatherId]) {
          expect(c.birthYearHijri - s.characters[c.fatherId]!.birthYearHijri)
            .toBeGreaterThanOrEqual(13);
        }
      }
    }
  });

  it('tiers + castellans + parley + office exclusion', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const ruler = Object.values(s.characters).find(
      (c) => c.alive && c.factionId === 'seville' && c.role === 'ruler')!;
    expect(simulationTier(s, ruler.id)).toBe('active');
    const holding = Object.values(s.holdings ?? {})
      .find((h) => h.provinceId === 'granada' && h.type === 'hisn')!;
    const castellanId = castellanOf(s, holding.id)!;
    expect(castellanId).toBeTruthy();
    expect(s.characters[castellanId]?.gender).toBe('M');
    expect(siegeResilience(s, holding.id)).toBeGreaterThanOrEqual(0.85);
    expect(siegeResilience(s, holding.id)).toBeLessThanOrEqual(1.2);
    // Hook enables parley.
    s.hooks = [...(s.hooks ?? []), {
      holderId: ruler.id, targetId: castellanId, tier: 'weak',
      expiresTick: s.tick + 120, cooldownUntilTick: 0, source: 'test',
    }];
    expect(parleyCastellan(s, holding.id, () => undefined)).toBe(true);
    expect(holding.occupiedBy).toBe('seville');
    // Wives/concubines never castellans.
    const woman = Object.values(s.characters).find(
      (c) => c.alive && c.gender === 'F' && c.factionId === 'seville' && c.birthYearHijri < 400 && !c.spouseIds.length)!;
    takeConcubine(s, ruler.id, woman.id, () => undefined);
    expect(eligibleForOffice(s, woman.id)).toBe(false);
    expect(Object.values(s.castellans ?? {})).not.toContain(woman.id);
    expect(householdOf(s, ruler.id).concubineIds).toContain(woman.id);
  });

  it('finder filter/sort across 600+ characters', () => {
    const s = createGame('fall-of-caliphate', 'seville', '42');
    const all = filterCharacters(s, '', 'all', 'martial');
    expect(all.length).toBeGreaterThanOrEqual(500);
    expect(all[0]!.martial).toBeGreaterThanOrEqual(all[10]!.martial);
    const wandering = filterCharacters(s, '', 'wandering', 'age');
    expect(wandering.length).toBeGreaterThanOrEqual(30);
    const mine = filterCharacters(s, '', 'mine', 'learning');
    expect(mine.every((c) => c.factionId === 'seville')).toBe(true);
  });

  it('save/load hash equality with 500+ characters + castellans', () => {
    const s = createGame('eve-of-zallaqa', 'seville', '42');
    const imported = importSave(exportSave(s, '42', '2026-12-12T00:00:00Z'));
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(stateHash(imported.envelope.state)).toBe(stateHash(s));
      expect(Object.keys(imported.envelope.state.castellans ?? {}).length)
        .toBeGreaterThan(100);
    }
  });
});
