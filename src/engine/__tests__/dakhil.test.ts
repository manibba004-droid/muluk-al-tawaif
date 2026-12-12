import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, provincesOf, stateHash } from '../simulation';
import { ADJACENCY, edgeBetween } from '../mapData';
import { BOOKMARKS, FACTION_BY_ID } from '../data/factions';
import { PROVINCE_SEEDS } from '../data/provinces';
import { STRINGS } from '../../i18n/strings';
import type { GameState } from '../types';

/** Tick, auto-resolving any pending historical event with choice 0. */
const tick = (s: GameState): GameState => {
  const next = applyCommand(s, { type: 'tick' });
  return next.pendingEvent ? applyCommand(next, { type: 'eventChoice', choiceIndex: 0 }) : next;
};


describe('138 AH bookmark setup', () => {
  it('bookmark order is chronological and only Andalusi factions are playable', () => {
    expect(BOOKMARKS.map((b) => b.id)).toEqual(['92ah', '138ah', '300ah', '366ah', 'fall-of-caliphate', 'eve-of-zallaqa']);
    const b = BOOKMARKS.find((x) => x.id === '138ah')!;
    expect(b.playable).toEqual(['umayyad', 'fihri', 'uppermarch']);
    for (const id of b.playable) {
      expect(FACTION_BY_ID.get(id)!.playable, id).toBe(true);
      expect(FACTION_BY_ID.get(id)!.polityGroup, id).toBe('andalusi_muslim');
      expect(() => createGame('138ah', id, 'x'), id).not.toThrow();
    }
    for (const id of ['asturias', 'franks', 'maghreb138', 'abbasidrebels']) {
      expect(FACTION_BY_ID.get(id)!.playable, id).toBe(false);
      expect(() => createGame('138ah', id, 'x'), id).toThrowError(/not playable/);
    }
    expect(FACTION_BY_ID.get('asturias')!.polityGroup).toBe('christian_kingdom');
    expect(FACTION_BY_ID.get('franks')!.polityGroup).toBe('christian_kingdom');
    expect(FACTION_BY_ID.get('maghreb138')!.polityGroup).toBe('maghreb_muslim');
    expect(b.nameEn).toContain('Al-Dakhil');
    expect(b.nameAr).toContain('الداخل');
  });
  it('era court factions: qays, yaman, mawali, berbers', () => {
    const b = BOOKMARKS.find((x) => x.id === '138ah')!;
    expect(b.courtFactions.nobles).toEqual({ en: 'Qays / Mudar Arabs', ar: 'قيس ومضر' }); // qays slot
    expect(b.courtFactions.ulema).toEqual({ en: 'Yamanite Arabs', ar: 'اليمنية' }); // yaman slot
    expect(b.courtFactions.saqaliba.en).toContain('Mawali'); // mawali slot
    expect(b.courtFactions.saqaliba.ar).toContain('موالي بني أمية');
    expect(b.courtFactions.berbers).toEqual({ en: 'Andalusi Berbers', ar: 'القبائل البربرية' });
  });
  it('starting positions, rulers, no orphans, strait/mountain adjacency valid', () => {
    const s = createGame('138ah', 'umayyad', 'dakhil');
    expect(provincesOf(s, 'umayyad').sort()).toEqual(['algeciras', 'granada', 'malaga', 'ronda']);
    expect(s.provinces['cordoba']!.owner).toBe('fihri');
    expect(s.provinces['seville']!.owner).toBe('fihri');
    expect(s.provinces['toledo']!.owner).toBe('fihri');
    expect(s.provinces['zaragoza']!.owner).toBe('uppermarch');
    expect(s.factions['umayyad']!.treasury).toBeLessThan(s.factions['fihri']!.treasury);
    expect(s.factions['fihri']!.court.ulema).toBeLessThan(40); // tribal instability
    expect(s.dynasties['umayyad']!.ruler.nameEn).toContain('Abd al-Rahman al-Dakhil');
    expect(s.dynasties['fihri']!.ruler.nameEn).toContain('Yusuf al-Fihri');
    expect(s.dynasties['fihri']!.heir?.nameEn).toContain('al-Sumayl');
    expect(s.dynasties['asturias']!.ruler.nameEn).toBe('Alfonso I');
    const seen = new Set([PROVINCE_SEEDS[0]!.id]);
    const queue = [...seen];
    while (queue.length) for (const e of ADJACENCY[queue.pop()!]!) if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
    expect(seen.size).toBe(PROVINCE_SEEDS.length);
    for (const p of PROVINCE_SEEDS) expect(s.provinces[p.id]!.owner).toBeTruthy();
    expect(edgeBetween('algeciras', 'ceuta')?.kind).toBe('sea_strait');
    expect(edgeBetween('cordoba', 'toledo')?.kind).toBe('mountain_pass'); // Sierra Morena
  });
});

describe('138 AH mechanics determinism', () => {
  it('Qays-Yaman reciprocal polarization, dampened by standing guard', () => {
    const run = (): GameState => {
      let s = createGame('138ah', 'fihri', 'polar');
      s = applyCommand(s, { type: 'appease', faction: 'fihri', court: 'nobles' }); // favor Qays
      return s;
    };
    const a = run(), b = run();
    expect(stateHash(a)).toBe(stateHash(b));
    // Yaman (ulema slot): 34 - 2 (generic) - 8 (polarization) = 24
    expect(a.factions['fihri']!.court.ulema).toBe(24);
    expect(a.log.some((e) => e.key === 'ev.polarization')).toBe(true);
    // Vice versa, with guard dampening the shift from 8 to 6 at guard level 1.
    let s = createGame('138ah', 'fihri', 'polar2');
    s = applyCommand(s, { type: 'recruitGuard', faction: 'fihri' });
    expect(s.factions['fihri']!.guard).toBe(1);
    expect(s.factions['fihri']!.treasury).toBe(650 - 150);
    s = applyCommand(s, { type: 'appease', faction: 'fihri', court: 'ulema' }); // favor Yaman
    expect(s.factions['fihri']!.court.nobles).toBe(38 - 2 - 6);
    // No polarization outside 138ah:
    let other = createGame('fall-of-caliphate', 'seville', 'polar3');
    const before = other.factions['seville']!.court.ulema;
    other = applyCommand(other, { type: 'appease', faction: 'seville', court: 'nobles' });
    expect(other.factions['seville']!.court.ulema).toBe(before - 2);
  });
  it('proclamation on taking Cordoba: legitimacy/prestige boost and mawali flips', () => {
    const run = (): GameState => {
      let s = createGame('138ah', 'umayyad', 'proclaim');
      const legBefore = s.dynasties['umayyad']!.ruler.legitimacy;
      s.provinces['cordoba']!.owner = 'umayyad';
      s = tick(s);
      expect(s.dynasties['umayyad']!.ruler.legitimacy).toBeGreaterThan(legBefore);
      return s;
    };
    const a = run(), b = run();
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.emirate?.proclaimed).toBe(true);
    expect(a.log.some((e) => e.key === 'ev.emirateProclaimed')).toBe(true);
    // Mawali loyalty 78 > 60: adjacent wavering provinces flipped from Fihri.
    const flipped = (ADJACENCY['cordoba'] ?? []).filter((e) => a.provinces[e.to]!.owner === 'umayyad');
    expect(flipped.length).toBeGreaterThan(1);
    // With low mawali loyalty, no flips.
    let s = createGame('138ah', 'umayyad', 'proclaim2');
    s.factions['umayyad']!.court.saqaliba = 40;
    s.provinces['cordoba']!.owner = 'umayyad';
    const jaenBefore = s.provinces['jaen']!.owner;
    s = tick(s);
    expect(s.emirate?.proclaimed).toBe(true);
    expect(s.provinces['jaen']!.owner).toBe(jaenBefore);
  });
  it('Abbasid-backed revolt spawns deterministically after proclamation', () => {
    const run = (): GameState => {
      let s = createGame('138ah', 'umayyad', 'revolt');
      s.provinces['cordoba']!.owner = 'umayyad';
      for (let i = 0; i < 10; i++) s = tick(s);
      return s;
    };
    const a = run(), b = run();
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.emirate?.revoltSpawned).toBe(true);
    expect(a.armies.some((x) => x.faction === 'abbasidrebels' && x.province === 'silves')).toBe(true);
    expect(a.log.some((e) => e.key === 'ev.abbasidRevolt')).toBe(true);
    expect(a.dynasties['abbasidrebels']!.ruler.nameEn).toContain('Al-Ala ibn Mughith');
    // No revolt before proclamation:
    let early = createGame('138ah', 'umayyad', 'revolt2');
    for (let i = 0; i < 12; i++) early = tick(early);
    expect(early.emirate?.revoltSpawned).toBe(false);
  });
});

describe('138 AH localization parity', () => {
  it('new keys exist in EN and AR with identical tokens; full parity holds', () => {
    const keys = ['recruitGuard', 'guardLevel', 'polarizationWarning', 'ev.polarization',
      'ev.guardRecruited', 'ev.emirateProclaimed', 'ev.abbasidRevolt'] as const;
    const tokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of keys) {
      expect(STRINGS.en[k], k).toBeTruthy();
      expect(STRINGS.ar[k], k).toBeTruthy();
      expect(tokens(STRINGS.ar[k]), k).toEqual(tokens(STRINGS.en[k]));
    }
    expect(Object.keys(STRINGS.ar).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
});
