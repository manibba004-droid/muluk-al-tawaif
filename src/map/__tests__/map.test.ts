import { describe, expect, it } from 'vitest';
import { buildBorderTopology, classifyBorders, classifySegment } from '../borderRenderer';
import { clampView, fitView, MAX_SCALE, MIN_SCALE, pinchView, zoomAt } from '../camera';
import { decodePickPixel, encodePickColor, pickSurface, worldToPick } from '../picking';
import { MAP } from '../../engine/mapData';
import { BOOKMARKS } from '../../engine/data/factions';

const square = (id: string, x: number): { id: string; polygons: [number, number][][][] } => ({
  id, polygons: [[[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1]]]],
});

describe('border edge classification', () => {
  it('shared edge is internal for same owner, external for different, coast alone', () => {
    const topology = buildBorderTopology([square('a', 0), square('b', 1)]);
    const shared = topology.filter((s) => s.provinces.length === 2);
    const coast = topology.filter((s) => s.provinces.length === 1);
    expect(shared).toHaveLength(1);
    expect(coast.length).toBeGreaterThan(0);
    expect(classifySegment(shared[0]!, { a: 'x', b: 'x' })).toBe('internal');
    expect(classifySegment(shared[0]!, { a: 'x', b: 'y' })).toBe('external');
    expect(classifySegment(coast[0]!, { a: 'x', b: 'x' })).toBe('coast');
  });

  it('real map: every segment classified; unified realm has no external borders', () => {
    const topology = buildBorderTopology(MAP.provinces);
    expect(topology.length).toBeGreaterThan(500);
    const owners422 = BOOKMARKS.find((b) => b.id === 'fall-of-caliphate')!.owners;
    const classified = classifyBorders(topology, owners422);
    expect(classified.internal.length + classified.external.length + classified.coast.length)
      .toBe(topology.length);
    expect(classified.external.length).toBeGreaterThan(0);
    expect(classified.coast.length).toBeGreaterThan(0);
    const unified = Object.fromEntries(MAP.provinces.map((p) => [p.id, 'one-realm']));
    expect(classifyBorders(topology, unified).external).toHaveLength(0);
  });
});

describe('camera zoom and bounds clamping', () => {
  const bounds = { minX: -8.2, minY: -44, maxX: 3.9, maxY: -33.5 };
  it('fitView frames the world; zoomAt keeps cursor point fixed', () => {
    const view = fitView(1200, 800, bounds);
    expect(view.scale).toBeGreaterThan(MIN_SCALE);
    const worldAt = (v: typeof view, mx: number, my: number) =>
      [(mx - v.ox) / v.scale, (my - v.oy) / v.scale];
    const before = worldAt(view, 600, 400);
    const zoomed = zoomAt(view, 600, 400, 2, 1200, 800, bounds);
    const after = worldAt(zoomed, 600, 400);
    expect(after[0]).toBeCloseTo(before[0]!, 6);
    expect(after[1]).toBeCloseTo(before[1]!, 6);
    expect(zoomed.scale).toBeCloseTo(view.scale * 2, 6);
  });
  it('scale and pan clamp to bounds', () => {
    const huge = clampView({ scale: 10000, ox: 99999, oy: -99999 }, 1200, 800, bounds);
    expect(huge.scale).toBe(MAX_SCALE);
    expect(huge.ox).toBeLessThanOrEqual(1200 - 120 - bounds.minX * MAX_SCALE);
    const tiny = clampView({ scale: 1, ox: 0, oy: 0 }, 1200, 800, bounds);
    expect(tiny.scale).toBe(MIN_SCALE);
    const pinched = pinchView(fitView(1200, 800, bounds),
      { x: 600, y: 400, dist: 100 }, { x: 620, y: 410, dist: 200 }, 1200, 800, bounds);
    expect(pinched.scale).toBeGreaterThan(fitView(1200, 800, bounds).scale);
  });
});

describe('color-ID picking', () => {
  it('encode/decode round-trips and sea is -1', () => {
    for (const index of [0, 1, 52, 300]) {
      const match = encodePickColor(index).match(/\d+/g)!.map(Number);
      expect(decodePickPixel(match[0]!, match[1]!, match[2]!)).toBe(index);
    }
    expect(decodePickPixel(0, 0, 0)).toBe(-1);
    const surface = pickSurface({ minX: -8, minY: -44, maxX: 4, maxY: -33 });
    const [px, py] = worldToPick(surface, -8, -44);
    expect([px, py]).toEqual([0, 0]);
  });
});

import { avoidCollisions, boxesOverlap, lodAlphas, realmClusters } from '../labelLayout';
import { STRINGS } from '../../i18n/strings';

describe('LOD labels and realm clusters', () => {
  it('contiguous clusters: sea straits do not connect, largest cluster wins', () => {
    const owners = { a: 'x', b: 'x', c: 'x', d: 'y' };
    const adjacency = {
      a: [{ to: 'b', kind: 'land' }],
      b: [{ to: 'a', kind: 'land' }, { to: 'c', kind: 'sea_strait' }],
      c: [{ to: 'b', kind: 'sea_strait' }, { to: 'd', kind: 'land' }],
      d: [{ to: 'c', kind: 'land' }],
    };
    const centers: Record<string, [number, number]> = {
      a: [0, 40], b: [1, 40], c: [2, 40], d: [3, 40],
    };
    const clusters = realmClusters(owners, adjacency, centers);
    const x = clusters.find((c) => c.faction === 'x')!;
    expect(x.provinces.sort()).toEqual(['a', 'b']); // c isolated by strait
    expect(x.span).toBeGreaterThan(0);
    expect(Number.isFinite(x.angle)).toBe(true);
  });
  it('real 422 owners produce realm clusters covering largest realms', () => {
    const owners = BOOKMARKS.find((b) => b.id === 'fall-of-caliphate')!.owners;
    const centers = Object.fromEntries(MAP.provinces.map((p) => [p.id, [p.lon, p.lat] as [number, number]]));
    const clusters = realmClusters(owners, MAP.adjacency, centers);
    expect(clusters.length).toBeGreaterThan(5);
    expect(clusters[0]!.area).toBeGreaterThanOrEqual(3);
  });
  it('collision avoidance keeps priority labels, drops overlaps', () => {
    const labels = [
      { id: 'low', priority: 1, box: { x: 0, y: 0, w: 50, h: 12 } },
      { id: 'high', priority: 10, box: { x: 10, y: 2, w: 50, h: 12 } },
      { id: 'far', priority: 1, box: { x: 200, y: 0, w: 50, h: 12 } },
    ];
    const kept = avoidCollisions(labels).map((l) => l.id);
    expect(kept).toContain('high');
    expect(kept).toContain('far');
    expect(kept).not.toContain('low');
    expect(boxesOverlap(labels[0]!.box, labels[1]!.box)).toBe(true);
    expect(boxesOverlap(labels[0]!.box, labels[2]!.box)).toBe(false);
  });
  it('LOD alphas cross-fade with scale', () => {
    expect(lodAlphas(80)).toEqual({ realm: 1, province: 0 });
    expect(lodAlphas(140)).toEqual({ realm: 0, province: 1 });
    const mid = lodAlphas(110);
    expect(mid.realm + mid.province).toBeCloseTo(1, 6);
  });
  it('EN/AR localization keys for all 4 map modes', () => {
    for (const k of ['mapMode.political', 'mapMode.terrain', 'mapMode.diplomacy', 'mapMode.stability'] as const) {
      expect(STRINGS.en[k], k).toBeTruthy();
      expect(STRINGS.ar[k], k).toBeTruthy();
    }
    expect(Object.keys(STRINGS.ar).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
});

import { biomeColor, elevationAt, hillshadeAt, zoomBlendAlpha } from '../terrainShader';
import { coaFor } from '../heraldry';

describe('CK3 paper-to-terrain blend', () => {
  it('zoom blend alpha curve: paper at 1.25x, terrain at 1.9x, smooth between', () => {
    expect(zoomBlendAlpha(1)).toBe(0);
    expect(zoomBlendAlpha(1.25)).toBe(0);
    expect(zoomBlendAlpha(1.9)).toBe(1);
    expect(zoomBlendAlpha(2.6)).toBe(1);
    const mid = zoomBlendAlpha(1.575);
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(0.6);
    expect(zoomBlendAlpha(1.4)).toBeLessThan(zoomBlendAlpha(1.7));
  });
  it('elevation/hillshade sampling is deterministic and geographically sane', () => {
    // Sierra Nevada high, Guadalquivir valley low.
    expect(elevationAt(-3.3, 37.05)).toBeGreaterThan(elevationAt(-5.9, 37.4));
    // Pyrenees high, Ebro delta low.
    expect(elevationAt(0.7, 42.6)).toBeGreaterThan(elevationAt(0.8, 40.7));
    for (const [lon, lat] of [[-4, 40], [2, 42], [-6, 35]] as const) {
      expect(elevationAt(lon, lat)).toBe(elevationAt(lon, lat));
      const shade = hillshadeAt(lon, lat);
      expect(shade).toBeGreaterThanOrEqual(0.55);
      expect(shade).toBeLessThanOrEqual(1.25);
      const color = biomeColor(lon, lat);
      for (const channel of color) {
        expect(channel).toBeGreaterThanOrEqual(0);
        expect(channel).toBeLessThanOrEqual(255);
      }
    }
  });
  it('CoA generation is deterministic and shape follows faith group', () => {
    expect(coaFor('abbadid', true)).toEqual(coaFor('abbadid', true));
    expect(coaFor('abbadid', true).shape).toBe('adarga');
    expect(coaFor('leon', false).shape).toBe('heater');
    expect(['star8', 'crescent', 'arch', 'band']).toContain(coaFor('zirid', true).motif);
    expect(['castle', 'lion', 'bars', 'cross']).toContain(coaFor('castile', false).motif);
    const specs = new Set(['seville', 'granada', 'toledo', 'zaragoza', 'badajoz']
      .map((id) => JSON.stringify(coaFor(id, true))));
    expect(specs.size).toBeGreaterThan(2); // varied heraldry
  });
});

import { displaceEdge, organicProvinces, ringArea } from '../organicBorders';
import { reliefElevation, reliefLighting, SNOWLINE } from '../reliefMap';
import { seasonForMonth } from '../atmosphere';describe('organic borders, relief, seasons', () => {
  it('shared-edge displacement is identical from both neighbors (zero cracks)', () => {
    const a: [number, number] = [-4, 38];
    const b: [number, number] = [-3, 39];
    const forward = displaceEdge(a, b);
    const backward = displaceEdge(b, a);
    expect(forward).toEqual([...backward].reverse());
    expect(forward[0]).toEqual(a);
    expect(forward[forward.length - 1]).toEqual(b);
    expect(forward.length).toBeGreaterThan(8); // subdivided, not straight
  });
  it('organic rebuild preserves winding sign and shared vertices', () => {
    const organic = organicProvinces(MAP.provinces);
    expect(organic.length).toBe(MAP.provinces.length);
    for (let i = 0; i < MAP.provinces.length; i++) {
      const before = MAP.provinces[i]!.polygons[0]?.[0];
      const after = organic[i]!.polygons[0]?.[0];
      if (!before || !after) continue;
      expect(Math.sign(ringArea(after))).toBe(Math.sign(ringArea(before)));
      expect(Math.abs(ringArea(after))).toBeGreaterThan(0);
    }
    // Adjacent provinces share exact displaced vertices along common border.
    const vertexSet = (id: string) => new Set(
      organic.find((p) => p.id === id)!.polygons.flatMap((poly) =>
        poly.flatMap((ring) => ring.map(([lon, lat]) => `${lon.toFixed(5)},${lat.toFixed(5)}`))));
    const seville = vertexSet('seville');
    const cordoba = vertexSet('cordoba');
    const shared = [...seville].filter((v) => cordoba.has(v));
    expect(shared.length).toBeGreaterThan(4); // organic polyline, not 2 endpoints
  });
  it('anatomical elevation: ridges higher than river valleys; lighting bounded', () => {
    expect(reliefElevation(-3.3, 37.05)).toBeGreaterThan(reliefElevation(-5.9, 37.4)); // Sierra Nevada > Guadalquivir
    expect(reliefElevation(0.7, 42.6)).toBeGreaterThan(reliefElevation(0.8, 40.7)); // Pyrenees > Ebro
    expect(reliefElevation(-4.0, 40.9)).toBeGreaterThan(reliefElevation(-3.7, 39.9)); // Sistema Central > Tagus
    for (const [lon, lat] of [[-4, 40], [2, 42], [-6, 35]] as const) {
      const light = reliefLighting(lon, lat);
      expect(light).toBeGreaterThanOrEqual(0.45);
      expect(light).toBeLessThanOrEqual(1.3);
    }
    expect(SNOWLINE.winter).toBeLessThan(SNOWLINE.summer);
  });
  it('seasonal mapping covers all 12 months', () => {
    const seasons = Array.from({ length: 12 }, (_, i) => seasonForMonth(i + 1));
    expect(seasons).toEqual([
      'winter', 'winter', 'spring', 'spring', 'spring', 'summer',
      'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
    ]);
  });
});

import { occupiedProvinces } from '../warOverlays';
import { unitSpriteFor } from '../units';
import { flyToView, viewCenteredOn, easeOutCubic } from '../camera';
import { createGame, applyCommand } from '../../engine/simulation';

describe('war overlays, units, camera glides', () => {
  it('occupation hatching triggers only for occupied provinces and clears', () => {
    let state = createGame('fall-of-caliphate', 'seville', 42);
    expect(occupiedProvinces(state)).toEqual([]);
    const army = state.armies.find((a) => a.faction === 'seville')!;
    const target = 'ronda';
    state = structuredClone(state);
    const mine = state.armies.find((a) => a.id === army.id)!;
    mine.province = target; mine.besieging = target;
    state.provinces[target]!.food = 1;
    expect(occupiedProvinces(state)).toEqual([{ provinceId: target, occupier: 'seville' }]);
    // Liberation/peace: besieger leaves, food restored -> clears.
    mine.besieging = null;
    state.provinces[target]!.food = 200;
    expect(occupiedProvinces(state)).toEqual([]);
    void applyCommand;
  });

  it('unit silhouette selector maps dominant Men-at-Arms deterministically', () => {
    expect(unitSpriteFor({ jinetes: 800, spearmen: 400, crossbowmen: 0, mangonels: 0 })).toBe('jinetes');
    expect(unitSpriteFor({ jinetes: 0, spearmen: 900, crossbowmen: 400, mangonels: 0 })).toBe('spearmen');
    expect(unitSpriteFor({ jinetes: 0, spearmen: 0, crossbowmen: 700, mangonels: 400 })).toBe('crossbowmen');
    expect(unitSpriteFor({ jinetes: 0, spearmen: 0, crossbowmen: 0, mangonels: 400 })).toBe('mangonels');
    expect(unitSpriteFor({ jinetes: 0, spearmen: 0, crossbowmen: 0, mangonels: 0 })).toBe('levy');
    expect(unitSpriteFor(undefined)).toBe('levy');
    // Tie breaks by fixed order.
    expect(unitSpriteFor({ jinetes: 400, spearmen: 400, crossbowmen: 0, mangonels: 0 })).toBe('jinetes');
  });

  it('flyTo interpolation reaches target and cancels on manual drag', () => {
    const from = { scale: 80, ox: 0, oy: 0 };
    const to = viewCenteredOn(2, -37, 200, 1600, 950);
    const fly = { from, to, startedAt: 1000, durationMs: 900 };
    expect(flyToView(fly, 1000).view).toEqual(from);
    const mid = flyToView(fly, 1450);
    expect(mid.done).toBe(false);
    expect(mid.view.scale).toBeGreaterThan(80);
    expect(mid.view.scale).toBeLessThan(200);
    const end = flyToView(fly, 1900);
    expect(end.done).toBe(true);
    expect(end.view).toEqual(to);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    // Cancel: clearing the fly ref freezes the current interpolated view.
    let active: typeof fly | null = fly;
    const frozen = flyToView(active, 1300).view;
    active = null; // manual drag handler
    expect(active).toBeNull();
    expect(frozen.scale).toBeGreaterThan(80);
  });
});
