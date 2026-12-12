import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, findSupplyPath, isSupplied, provincesOf, stateHash } from '../simulation';
import { ADJACENCY, edgeBetween } from '../mapData';
import { BOOKMARKS, FACTION_BY_ID } from '../data/factions';
import { PROVINCE_SEEDS } from '../data/provinces';
import { STRINGS } from '../../i18n/strings';
import type { Command, GameState } from '../types';

/** Tick, auto-resolving any pending historical event with choice 0. */
const tick = (s: GameState): GameState => {
  const next = applyCommand(s, { type: 'tick' });
  return next.pendingEvent ? applyCommand(next, { type: 'eventChoice', choiceIndex: 0 }) : next;
};


describe('92 AH bookmark setup', () => {
  it('only the Tariq expedition is playable; Visigoths, holdouts and Ifriqiya are AI-only', () => {
    const b = BOOKMARKS.find((x) => x.id === '92ah')!;
    expect(b.playable).toEqual(['tariq']);
    expect(FACTION_BY_ID.get('tariq')!.playable).toBe(true);
    for (const id of ['visigoths', 'holdouts', 'ifriqiya']) {
      expect(FACTION_BY_ID.get(id)!.playable, id).toBe(false);
      expect(() => createGame('92ah', id, 'x'), id).toThrowError(/not playable/);
    }
    expect(b.nameEn).toContain('Al-Fath');
    expect(b.nameAr).toContain('الفتح');
  });
  it('era-accurate court factions for 92 AH, Taifa court retained later', () => {
    const b92 = BOOKMARKS.find((x) => x.id === '92ah')!;
    expect(b92.courtFactions.berbers.en).toBe('Berber Forces');
    expect(b92.courtFactions.saqaliba.en).toBe('Ifriqiyan Arab Jund');
    expect(b92.courtFactions.nobles.en).toBe('Defected Visigothic Nobles');
    expect(b92.courtFactions.ulema.en).toBe('Damascus Caliphate Mandate');
    for (const id of ['fall-of-caliphate', 'eve-of-zallaqa']) {
      const b = BOOKMARKS.find((x) => x.id === id)!;
      expect(b.courtFactions.ulema.en).toContain('Ulema');
      expect(b.courtFactions.saqaliba.en).toContain('Saqaliba');
    }
    for (const b of BOOKMARKS) {
      for (const label of Object.values(b.courtFactions)) {
        expect(label.en.length).toBeGreaterThan(0);
        expect(label.ar.length).toBeGreaterThan(0);
      }
    }
  });
  it('Tariq holds Tangier/Ceuta/bridgehead, supplied across the Strait; no orphans', () => {
    const s = createGame('92ah', 'tariq', 'fath');
    expect(provincesOf(s, 'tariq').sort()).toEqual(['algeciras', 'ceuta', 'tangier']);
    expect(edgeBetween('algeciras', 'ceuta')?.kind).toBe('sea_strait');
    expect(edgeBetween('algeciras', 'tangier')?.kind).toBe('sea_strait');
    const army = s.armies.find((a) => a.faction === 'tariq')!;
    expect(army.province).toBe('algeciras');
    expect(isSupplied(s, army)).toBe(true);
    // Supply traces across the strait if the bridgehead itself is besieged ground:
    const path = findSupplyPath(s, 'tariq', 'cadiz');
    expect(path).not.toBeNull();
    expect(path!.path).toContain('algeciras');
    // Zero orphaned/unreachable provinces in the 92 AH ownership map.
    const seen = new Set([PROVINCE_SEEDS[0]!.id]);
    const queue = [...seen];
    while (queue.length) for (const e of ADJACENCY[queue.pop()!]!) if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
    expect(seen.size).toBe(PROVINCE_SEEDS.length);
    for (const p of PROVINCE_SEEDS) expect(s.provinces[p.id]!.owner).toBeTruthy();
    // Roderic: high territory, fractured loyalty, split garrisons.
    expect(provincesOf(s, 'visigoths').length).toBeGreaterThan(30);
    expect(s.factions['visigoths']!.court.ulema).toBeLessThan(30);
    expect(s.dynasties['visigoths']!.ruler.nameEn).toBe('Roderic');
    expect(s.dynasties['tariq']!.ruler.nameEn).toContain('Tariq ibn Ziyad');
    expect(s.dynasties['ifriqiya']!.ruler.nameEn).toContain('Musa ibn Nusayr');
  });
});

describe('92 AH mechanics determinism', () => {
  const script = (): Command[] => [
    { type: 'tick' },
    ...Array.from({ length: 16 }, () => ({ type: 'tick' }) as Command),
  ];
  it('sulh capitulation: peaceful capture, low unrest, reduced taxes; deterministic', () => {
    const run = (): GameState => {
      let s = createGame('92ah', 'tariq', 'sulh-seed');
      const army = s.armies.find((a) => a.faction === 'tariq')!;
      s = applyCommand(s, { type: 'moveArmy', armyId: army.id, target: 'cadiz' });
      const besieger = s.armies.find((a) => a.faction === 'tariq')!;
      expect(besieger.besieging).toBe('cadiz');
      s.provinces['cadiz']!.garrison = 300; // weakened: sulh must be accepted
      s = applyCommand(s, { type: 'offerSulh', armyId: besieger.id });
      return s;
    };
    const a = run(), b = run();
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.provinces['cadiz']!.owner).toBe('tariq');
    expect(a.provinces['cadiz']!.unrest).toBe(10);
    expect(a.provinces['cadiz']!.sulhUntilTick).toBeGreaterThan(a.tick);
    expect(a.log.some((e) => e.key === 'ev.sulhAccepted')).toBe(true);
  });
  it('storming instead yields plunder and high unrest', () => {
    let s = createGame('92ah', 'tariq', 'storm-seed');
    const army = s.armies.find((a) => a.faction === 'tariq')!;
    const goldBefore = s.factions['tariq']!.treasury;
    s = applyCommand(s, { type: 'moveArmy', armyId: army.id, target: 'cadiz' });
    s.provinces['cadiz']!.food = 1;
    s = tick(s);
    expect(s.provinces['cadiz']!.owner).toBe('tariq');
    expect(s.provinces['cadiz']!.unrest).toBeGreaterThanOrEqual(59);
    expect(s.factions['tariq']!.treasury).toBeGreaterThan(goldBefore);
  });
  it("Musa arrives deterministically at 93 AH (tick 12) with rivalry; identical hashes", () => {
    const run = (): GameState => script().reduce((st, cmd) => cmd.type === 'tick' ? tick(st) : applyCommand(st, cmd), createGame('92ah', 'tariq', 'musa-seed'));
    const a = run(), b = run();
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.musa?.arrived).toBe(true);
    expect(a.armies.some((x) => x.faction === 'ifriqiya' && x.province === 'algeciras')).toBe(true);
    expect(a.log.some((e) => e.key === 'ev.musaArrived')).toBe(true);
    // Not before the milestone:
    let early = createGame('92ah', 'tariq', 'musa-seed');
    for (let i = 0; i < 11; i++) early = tick(early);
    expect(early.musa?.arrived).toBe(false);
    early = tick(early);
    expect(early.musa?.arrived).toBe(true);
    expect(early.musa!.rivalry).toBeGreaterThan(0);
  });
  it('Musa also arrives early when Córdoba is threatened', () => {
    let s = createGame('92ah', 'tariq', 'musa-early');
    s.provinces['cordoba']!.owner = 'tariq';
    s = tick(s);
    expect(s.musa?.arrived).toBe(true);
  });
});

describe('92 AH localization parity', () => {
  it('sulh/Musa keys exist in EN and AR with identical tokens', () => {
    const keys = ['offerSulh', 'sulhActive', 'ev.sulhAccepted', 'ev.sulhRefused', 'ev.musaArrived'] as const;
    const tokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of keys) {
      expect(STRINGS.en[k], k).toBeTruthy();
      expect(STRINGS.ar[k], k).toBeTruthy();
      expect(tokens(STRINGS.ar[k]), k).toEqual(tokens(STRINGS.en[k]));
    }
    // Full parity is also enforced by engine.test.ts section E.
    expect(Object.keys(STRINGS.ar).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
});
