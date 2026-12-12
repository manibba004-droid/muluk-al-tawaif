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
