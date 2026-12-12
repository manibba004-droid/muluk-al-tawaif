import { describe, expect, it } from 'vitest';
import { applyCommand, caliphateEligible, createGame, stateHash } from '../simulation';
import { BOOKMARKS, FACTION_BY_ID } from '../data/factions';
import { PROVINCE_BY_ID } from '../data/provinces';
import { STRINGS } from '../../i18n/strings';
import type { GameState } from '../types';

const tick = (s: GameState): GameState => {
  const next = applyCommand(s, { type: 'tick' });
  return next.pendingEvent ? applyCommand(next, { type: 'eventChoice', choiceIndex: 0 }) : next;
};

describe('300 AH Al-Nasir bookmark', () => {
  it('positioned between 138ah and 422ah; strict playability; no orphaned provinces', () => {
    const ids = BOOKMARKS.map((b) => b.id);
    expect(ids.indexOf('300ah')).toBe(ids.indexOf('138ah') + 1);
    expect(ids.indexOf('300ah')).toBe(ids.indexOf('fall-of-caliphate') - 1);
    const bookmark = BOOKMARKS.find((b) => b.id === '300ah')!;
    expect(bookmark.playable).toEqual(['emirate300', 'seville', 'badajoz', 'zaragoza']);
    for (const id of bookmark.playable) {
      expect(FACTION_BY_ID.get(id)!.playable).toBe(true);
      expect(FACTION_BY_ID.get(id)!.polityGroup).toBe('andalusi_muslim');
    }
    for (const aiOnly of ['bobastro', 'leon', 'navarre', 'fatimids']) {
      expect(FACTION_BY_ID.get(aiOnly)!.playable, aiOnly).toBe(false);
      expect(() => createGame('300ah', aiOnly, 'x')).toThrow(/not playable/);
    }
    expect(FACTION_BY_ID.get('leon')!.polityGroup).toBe('christian_kingdom');
    expect(FACTION_BY_ID.get('navarre')!.polityGroup).toBe('christian_kingdom');
    expect(FACTION_BY_ID.get('fatimids')!.polityGroup).toBe('maghreb_muslim');
    // Every province owned by a real faction; every owner appears on the map.
    for (const [pid, owner] of Object.entries(bookmark.owners)) {
      expect(PROVINCE_BY_ID.has(pid), pid).toBe(true);
      expect(FACTION_BY_ID.has(owner), owner).toBe(true);
    }
    expect(Object.keys(bookmark.owners).length).toBe(PROVINCE_BY_ID.size);
    // Era court factions.
    expect(bookmark.courtFactions.nobles.en).toContain('Quraysh');
    expect(bookmark.courtFactions.berbers.en).toContain('Muwallad');
    expect(bookmark.courtFactions.saqaliba.ar).toContain('الصقالبة');
    expect(bookmark.courtFactions.ulema.en).toContain('Maliki');
  });

  it('ta‘a submission incorporates a weakened autonomous lordship and recruits commanders', () => {
    let s = createGame('300ah', 'emirate300', 'taa-seed');
    const army = s.armies.find((a) => a.faction === 'emirate300')!;
    army.province = 'cordoba';
    army.besieging = 'seville';
    army.strength = 8000;
    s.provinces['seville']!.garrison = 400; // weakened below threshold
    s = applyCommand(s, { type: 'offerTaa', armyId: army.id });
    expect(s.provinces['seville']!.owner).toBe('emirate300');
    expect(s.provinces['seville']!.unrest).toBeLessThanOrEqual(10);
    expect(s.characters['ahmad_ibn_maslama']!.factionId).toBe('emirate300');
    expect(s.log.some((e) => e.key === 'ev.taaAccepted')).toBe(true);
    // Ta'a is Cordoba-only and 300 AH-only.
    let other = createGame('300ah', 'seville', 'taa-seed');
    const otherArmy = other.armies.find((a) => a.faction === 'seville')!;
    otherArmy.besieging = 'cordoba';
    other.provinces['cordoba']!.garrison = 100;
    other = applyCommand(other, { type: 'offerTaa', armyId: otherArmy.id });
    expect(other.provinces['cordoba']!.owner).toBe('emirate300');
  });

  it('Caliphate proclamation trigger is deterministic (reunification and 316 AH paths)', () => {
    const run = (): GameState => {
      let s = createGame('300ah', 'emirate300', 'caliph-seed');
      expect(caliphateEligible(s)).toBe(false);
      // Reunification path: Cordoba + Seville + Bobastro + >=65% Andalusi.
      for (const pid of ['seville', 'huelva', 'cadiz', 'silves', 'ronda', 'malaga', 'algeciras']) {
        s.provinces[pid]!.owner = 'emirate300';
      }
      expect(caliphateEligible(s)).toBe(true);
      const legitimacyBefore = s.dynasties['emirate300']!.ruler.legitimacy;
      s = applyCommand(s, { type: 'proclaimCaliphate' });
      expect(s.flags).toContain('caliphate_proclaimed');
      expect(s.dynasties['emirate300']!.ruler.legitimacy).toBeGreaterThan(legitimacyBefore);
      expect(caliphateEligible(s)).toBe(false); // once only
      for (let i = 0; i < 12; i++) s = tick(s);
      return s;
    };
    expect(stateHash(run())).toBe(stateHash(run()));
    // 316 AH path: legitimacy >= 75 and Bobastro subdued.
    const late = createGame('300ah', 'emirate300', 'late-seed');
    late.yearCE = 929; // ~316 AH
    late.dynasties['emirate300']!.ruler.legitimacy = 80;
    late.provinces['ronda']!.owner = 'emirate300';
    expect(caliphateEligible(late)).toBe(true);
  });

  it('EN/AR parity for bookmark, ta‘a, and Caliphate strings', () => {
    for (const k of ['offerTaa', 'proclaimCaliphate', 'ev.taaAccepted', 'ev.taaRefused',
      'ev.caliphateProclaimed'] as const) {
      expect(STRINGS.en[k], k).toBeTruthy();
      expect(STRINGS.ar[k], k).toBeTruthy();
    }
    const bookmark = BOOKMARKS.find((b) => b.id === '300ah')!;
    expect(bookmark.nameEn).toContain('Al-Nasir');
    expect(bookmark.nameAr).toContain('الناصر');
    expect(Object.keys(STRINGS.ar).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
});
