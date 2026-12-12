import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, saifaAvailable, stateHash } from '../simulation';
import { BOOKMARKS, FACTION_BY_ID } from '../data/factions';
import { PROVINCE_BY_ID } from '../data/provinces';
import { STRINGS } from '../../i18n/strings';
import type { GameState } from '../types';

const tick = (s: GameState): GameState => {
  const next = applyCommand(s, { type: 'tick' });
  return next.pendingEvent ? applyCommand(next, { type: 'eventChoice', choiceIndex: 0 }) : next;
};

describe('366 AH al-Mansur bookmark', () => {
  it('six eras chronological; strict playability; no orphaned provinces', () => {
    expect(BOOKMARKS.map((b) => b.id)).toEqual(
      ['92ah', '138ah', '300ah', '366ah', 'fall-of-caliphate', 'eve-of-zallaqa']);
    const bookmark = BOOKMARKS.find((b) => b.id === '366ah')!;
    expect(bookmark.playable).toEqual(['caliphate366', 'medinaceli', 'zaragoza']);
    for (const id of bookmark.playable) {
      expect(FACTION_BY_ID.get(id)!.playable).toBe(true);
      expect(FACTION_BY_ID.get(id)!.polityGroup).toBe('andalusi_muslim');
    }
    for (const aiOnly of ['leon', 'castile', 'navarre', 'barcelona', 'maghreb366']) {
      expect(FACTION_BY_ID.get(aiOnly)!.playable, aiOnly).toBe(false);
      expect(() => createGame('366ah', aiOnly, 'x')).toThrow(/not playable/);
    }
    expect(FACTION_BY_ID.get('maghreb366')!.polityGroup).toBe('maghreb_muslim');
    for (const [pid, owner] of Object.entries(bookmark.owners)) {
      expect(PROVINCE_BY_ID.has(pid), pid).toBe(true);
      expect(FACTION_BY_ID.has(owner), owner).toBe(true);
    }
    expect(Object.keys(bookmark.owners).length).toBe(PROVINCE_BY_ID.size);
    expect(bookmark.courtFactions.nobles.en).toContain('Amirid');
    expect(bookmark.courtFactions.saqaliba.en).toContain('Saqaliba');
    expect(bookmark.courtFactions.ulema.en).toContain('Frontier');
    expect(bookmark.courtFactions.berbers.en).toContain('Zanata');
  });

  it('regency dominance: high control erodes frontier/palace loyalty, deterministically', () => {
    const run = (): GameState => {
      let s = createGame('366ah', 'caliphate366', 'regency-seed');
      expect(s.regencyControl).toBe(45);
      s.regencyControl = 80;
      const frontierBefore = s.factions['caliphate366']!.court.ulema;
      for (let i = 0; i < 12; i++) s = tick(s);
      expect(s.factions['caliphate366']!.court.ulema).toBeLessThan(frontierBefore);
      return s;
    };
    expect(stateHash(run())).toBe(stateHash(run()));
  });

  it('sawa’if resolves deterministically in summer, once per year', () => {
    const run = (): GameState => {
      let s = createGame('366ah', 'caliphate366', 'saifa-seed');
      s.monthCE = 7; // summer campaign season
      expect(saifaAvailable(s)).toBe(true);
      const goldBefore = s.factions['caliphate366']!.treasury;
      s = applyCommand(s, { type: 'launchSaifa', target: 'leon' });
      expect(s.lastSaifaYear).toBe(s.yearCE);
      expect(saifaAvailable(s)).toBe(false); // once per season/year
      const resolved = s.log.some((e) => e.key === 'ev.saifaVictory' || e.key === 'ev.saifaDefeat');
      expect(resolved).toBe(true);
      if (s.log.some((e) => e.key === 'ev.saifaVictory')) {
        expect(s.factions['caliphate366']!.treasury).toBeGreaterThan(goldBefore - 100);
        expect(s.regencyControl).toBeGreaterThan(45);
      }
      // Winter: no sa'ifa.
      const winter = createGame('366ah', 'caliphate366', 'saifa-seed');
      winter.monthCE = 1;
      expect(saifaAvailable(winter)).toBe(false);
      return s;
    };
    expect(stateHash(run())).toBe(stateHash(run()));
  });

  it('EN/AR parity for regency and sawa’if strings', () => {
    for (const k of ['regencyControl', 'launchSaifa', 'ev.regencyCoup',
      'ev.saifaVictory', 'ev.saifaDefeat'] as const) {
      expect(STRINGS.en[k], k).toBeTruthy();
      expect(STRINGS.ar[k], k).toBeTruthy();
    }
    const bookmark = BOOKMARKS.find((b) => b.id === '366ah')!;
    expect(bookmark.nameEn).toContain('Al-Mansur');
    expect(bookmark.nameAr).toContain('المنصور');
    expect(Object.keys(STRINGS.ar).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
});
