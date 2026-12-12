import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, findSupplyPath, attritionFor, hijriDate, stateHash } from '../simulation';
import { ADJACENCY, MAP } from '../mapData';
import { PROVINCE_SEEDS } from '../data/provinces';
import { BOOKMARKS, FACTIONS, FACTION_BY_ID } from '../data/factions';
import { STRINGS } from '../../i18n/strings';
import type { Command, GameState } from '../types';

/** Tick, auto-resolving any pending historical event with choice 0. */
const tick = (s: GameState): GameState => {
  const next = applyCommand(s, { type: 'tick' });
  return next.pendingEvent ? applyCommand(next, { type: 'eventChoice', choiceIndex: 0 }) : next;
};


const run = (seed: string, commands: Command[]): GameState => {
  let s = createGame('fall-of-caliphate', 'seville', seed);
  for (const c of commands) s = applyCommand(s, c);
  return s;
};
const script: Command[] = [
  { type: 'offerParias', from: 'seville', to: 'castile' },
  { type: 'hireMercenaries', faction: 'seville' },
  { type: 'appease', faction: 'seville', court: 'ulema' },
  ...Array.from({ length: 24 }, () => ({ type: 'tick' }) as Command),
];

describe('A. determinism', () => {
  it('two 24-tick runs with identical seed/commands yield identical hash', () => {
    expect(stateHash(run('zallaqa-1086', script))).toBe(stateHash(run('zallaqa-1086', script)));
  });
  it('different seeds diverge', () => {
    expect(stateHash(run('a', script))).not.toBe(stateHash(run('b', script)));
  });
  it('engine never needs Math.random: repeated tick from same state is identical', () => {
    const s = run('x', script.slice(0, 3));
    expect(stateHash(applyCommand(s, { type: 'tick' }))).toBe(stateHash(applyCommand(s, { type: 'tick' })));
  });
  it('dual dates: Nov 1031 CE is 422 AH; May 1086 CE is 479 AH', () => {
    expect(hijriDate(1031, 11).year).toBe(422);
    expect(hijriDate(1086, 5).year).toBe(479);
  });
  it('both bookmarks own every province', () => {
    for (const b of BOOKMARKS) for (const p of PROVINCE_SEEDS) expect(b.owners[p.id], `${b.id}:${p.id}`).toBeTruthy();
  });
});

describe('B. map adjacency', () => {
  it('adjacency is symmetric with matching kinds', () => {
    for (const [id, edges] of Object.entries(ADJACENCY)) {
      for (const e of edges) {
        const back = ADJACENCY[e.to]?.find((x) => x.to === id);
        expect(back, `${id}->${e.to}`).toBeTruthy();
        expect(back!.kind).toBe(e.kind);
      }
    }
  });
  it('no orphaned or unreachable provinces', () => {
    const seen = new Set([PROVINCE_SEEDS[0]!.id]);
    const queue = [...seen];
    while (queue.length) for (const e of ADJACENCY[queue.pop()!]!) if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
    expect(seen.size).toBe(PROVINCE_SEEDS.length);
    for (const p of PROVINCE_SEEDS) expect(ADJACENCY[p.id]!.length).toBeGreaterThan(0);
  });
  it('every province has clipped land polygons inside the bbox; Gibraltar strait edges exist', () => {
    expect(MAP.provinces).toHaveLength(PROVINCE_SEEDS.length);
    for (const p of MAP.provinces) {
      expect(p.polygons.length).toBeGreaterThan(0);
      for (const poly of p.polygons) for (const ring of poly) for (const [lon, lat] of ring) {
        expect(lon).toBeGreaterThanOrEqual(MAP.bbox.minLon - 0.001);
        expect(lon).toBeLessThanOrEqual(MAP.bbox.maxLon + 0.001);
        expect(lat).toBeGreaterThanOrEqual(MAP.bbox.minLat - 0.001);
        expect(lat).toBeLessThanOrEqual(MAP.bbox.maxLat + 0.001);
      }
    }
    const strait = ADJACENCY['algeciras']!.filter((e) => e.kind === 'sea_strait').map((e) => e.to);
    expect(strait).toContain('ceuta');
    expect(strait).toContain('tangier');
    const kinds = new Set(Object.values(ADJACENCY).flat().map((e) => e.kind));
    expect(kinds).toEqual(new Set(['land', 'mountain_pass', 'river_crossing', 'sea_strait']));
  });
});

describe('C. supply lines & attrition', () => {
  it('supply path traces through friendly provinces with edge costs', () => {
    const s = createGame('fall-of-caliphate', 'seville', 'supply');
    const path = findSupplyPath(s, 'seville', 'cordoba'); // Jahwarid-held: no friendly route through it alone
    // Córdoba borders Seville-held land, so a one-step path exists.
    expect(path).not.toBeNull();
    expect(path!.path[path!.path.length - 1]).not.toBe('cordoba');
    expect(path!.cost).toBeGreaterThan(0);
  });
  it('army deep in enemy territory is cut off and suffers heavy attrition', () => {
    const s = createGame('fall-of-caliphate', 'seville', 'supply2');
    const army = s.armies.find((a) => a.faction === 'seville')!;
    army.province = 'leon'; // far north, no friendly corridor
    expect(findSupplyPath(s, 'seville', 'leon')).toBeNull();
    expect(attritionFor(s, army)).toBe(Math.ceil(army.strength * 0.09));
  });
  it('mountain-pass march bleeds men; siege drains food and captures', () => {
    let s = createGame('fall-of-caliphate', 'granada', 'siege');
    const army = s.armies.find((a) => a.faction === 'granada')!;
    const target = (ADJACENCY[army.province] ?? []).find((e) => s.provinces[e.to]!.owner !== 'granada')!;
    const before = army.strength;
    s = applyCommand(s, { type: 'moveArmy', armyId: army.id, target: target.to });
    const moved = s.armies.find((a) => a.id === army.id)!;
    expect(moved.besieging).toBe(target.to);
    if (target.kind === 'mountain_pass') expect(moved.strength).toBeLessThan(before);
    s.provinces[target.to]!.food = 1;
    s = tick(s);
    expect(s.provinces[target.to]!.owner).toBe('granada');
  });
});

describe('D. parias, mercenaries, court crises', () => {
  it('parias drains gold, grants truce, bankruptcy breaks it', () => {
    let s = createGame('fall-of-caliphate', 'seville', 'parias');
    s = applyCommand(s, { type: 'offerParias', from: 'seville', to: 'castile' });
    expect(s.tributes.filter(t=>t.payer==='seville')).toHaveLength(1);
    expect(s.truces.some((t) => [t.a, t.b].includes('castile'))).toBe(true);
    const goldBefore = s.factions['seville']!.treasury;
    s = tick(s);
    expect(s.factions['seville']!.treasury).not.toBe(goldBefore);
    s.factions['seville']!.treasury = 0;
    // Force bankruptcy: zero income by stripping provinces is overkill; set amount huge.
    s.tributes.find(t=>t.payer==='seville')!.amount = 99999;
    s = tick(s);
    expect(s.tributes.filter(t=>t.payer==='seville')).toHaveLength(0);
    expect(s.log.some((e) => e.key === 'ev.tributeBankrupt')).toBe(true);
  });
  it('unpaid mercenaries defect and pillage after two months', () => {
    let s = createGame('fall-of-caliphate', 'seville', 'mercs');
    s = applyCommand(s, { type: 'hireMercenaries', faction: 'seville' });
    expect(s.mercenaries.filter(m=>m.employer==='seville')).toHaveLength(1);
    s.factions['seville']!.treasury = -10000; // cannot meet wages even after income
    s = tick(s);
    s = tick(s);
    expect(s.mercenaries.filter(m=>m.employer==='seville')).toHaveLength(0);
    expect(s.log.some((e) => e.key === 'ev.mercDefected')).toBe(true);
  });
  it('low Saqaliba loyalty triggers a coup; low Berber loyalty defects a garrison', () => {
    let s = createGame('fall-of-caliphate', 'seville', 'coup');
    s.factions['seville']!.court.saqaliba = 5;
    s.factions['seville']!.court.berbers = 5;
    const prestige = s.factions['seville']!.prestige;
    s = tick(s);
    expect(s.log.some((e) => e.key === 'ev.coup')).toBe(true);
    expect(s.log.some((e) => e.key === 'ev.garrisonDefect')).toBe(true);
    expect(s.factions['seville']!.prestige).toBeLessThan(prestige);
  });
  it('1086: calling the Almoravids spawns their host at Algeciras with annexation risk', () => {
    let s = createGame('eve-of-zallaqa', 'seville', 'zallaqa');
    s = applyCommand(s, { type: 'callAlmoravids', faction: 'seville' });
    expect(s.almoravid?.calledBy).toBe('seville');
    expect(s.armies.some((a) => a.faction === 'almoravids' && a.province === 'algeciras' && a.strength >= 6000)).toBe(true);
    for (let i = 0; i < 20; i++) s = tick(s);
    // Either annexation happened or risk is visibly accumulating.
    expect(s.almoravid === null || s.almoravid.annexRisk > 0).toBe(true);
  });
});

describe('E. localization parity', () => {
  it('every English key exists in Arabic with identical interpolation tokens', () => {
    const enKeys = Object.keys(STRINGS.en).sort();
    const arKeys = Object.keys(STRINGS.ar).sort();
    expect(arKeys).toEqual(enKeys);
    const tokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of enKeys as (keyof typeof STRINGS.en)[]) {
      expect(tokens(STRINGS.ar[k]), k).toEqual(tokens(STRINGS.en[k]));
      expect(STRINGS.ar[k].length).toBeGreaterThan(0);
    }
  });
});

describe('F. only Andalusi Muslim polities are playable', () => {
  it('every playable faction in every bookmark is an Andalusi Muslim polity', () => {
    for (const b of BOOKMARKS) {
      expect(b.playable.length).toBeGreaterThan(0);
      for (const id of b.playable) {
        const def = FACTION_BY_ID.get(id)!;
        expect(def.playable, `${b.id}:${id}`).toBe(true);
        expect(def.polityGroup, `${b.id}:${id}`).toBe('andalusi_muslim');
      }
    }
  });
  it('every Christian kingdom and Maghreb power has playable === false and runs as AI-only', () => {
    const christians = FACTIONS.filter((f) => f.polityGroup === 'christian_kingdom');
    expect(christians.map((f) => f.id).sort()).toEqual(['aragon', 'asturias', 'barcelona', 'castile', 'franks', 'holdouts', 'leon', 'navarre', 'visigoths']);
    for (const f of christians) expect(f.playable, f.id).toBe(false);
    for (const f of FACTIONS) {
      expect(f.playable, f.id).toBe(f.polityGroup === 'andalusi_muslim' && f.id !== 'bobastro'); // Bobastro: Andalusi rebel, AI-only
    }
    const maghreb = FACTIONS.filter((f) => f.polityGroup === 'maghreb_muslim');
    expect(maghreb.map((f) => f.id).sort()).toEqual(['abbasidrebels', 'almoravids', 'ceuta', 'fatimids', 'hammadids', 'ifriqiya', 'maghreb138', 'maghreb366']);
    for (const f of maghreb) expect(f.playable, f.id).toBe(false);
    // Christian kingdoms still exist on the map and act through the AI.
    let s = createGame('fall-of-caliphate', 'seville', 'ai-only');
    expect(Object.values(s.provinces).some((p) => p.owner === 'castile')).toBe(true);
    for (let i = 0; i < 12; i++) s = tick(s);
    expect(s.factions['castile']!.alive).toBe(true);
  });
  it('initializing a game with a non-playable faction is rejected', () => {
    for (const id of ['leon', 'castile', 'aragon', 'navarre', 'barcelona', 'almoravids', 'hammadids', 'ceuta', 'visigoths', 'holdouts', 'ifriqiya']) {
      expect(() => createGame('fall-of-caliphate', id, 'x'), id).toThrowError(/not playable.*AI-only/);
      expect(() => createGame('eve-of-zallaqa', id, 'x'), id).toThrowError(/not playable/);
    }
    expect(() => createGame('fall-of-caliphate', 'no-such-faction', 'x')).toThrowError(/Unknown player faction/);
    expect(() => createGame('fall-of-caliphate', 'granada', 'x')).not.toThrow();
    expect(() => createGame('92ah', 'tariq', 'x')).not.toThrow();
  });
  it('AI-only label exists in English and Arabic', () => {
    expect(STRINGS.en.aiOnly).toBe('AI Only');
    expect(STRINGS.ar.aiOnly).toBe('للذكاء الاصطناعي فقط');
    expect(STRINGS.ar.inspectFactions.length).toBeGreaterThan(0);
  });
});
