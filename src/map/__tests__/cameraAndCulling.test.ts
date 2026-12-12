import { describe, expect, it } from 'vitest';
import {
  MAX_SCALE, MIN_SCALE, clampView, fitView, screenToWorld, visibleBounds,
  wheelFactor, zoomAt, zoomStroke, zoomTier,
} from '../camera';
import { SpatialIndex, pointBounds } from '../spatialIndex';
import { HOLDING_SEEDS } from '../../engine/data/holdings';
import { PROVINCE_SEEDS } from '../../engine/data/provinces';

const BOUNDS = { minX: -10.5, minY: 33.5, maxX: 5, maxY: 44 };

describe('camera and culling', () => {
  it('cursor-anchored zoom keeps world point fixed 1x to 12x', () => {
    let view = fitView(1280, 720, BOUNDS);
    const fitScale = view.scale;
    for (let i = 0; i < 30; i++) {
      const before = screenToWorld(view, 640, 360);
      view = zoomAt(view, 640, 360, wheelFactor(-100), 1280, 720, BOUNDS);
      const after = screenToWorld(view, 640, 360);
      expect(Math.abs(before.x - after.x)).toBeLessThan(1e-4);
      expect(Math.abs(before.y - after.y)).toBeLessThan(1e-4);
    }
    expect(view.scale / fitScale).toBeGreaterThan(6);
    expect(view.scale).toBeLessThanOrEqual(MAX_SCALE);
  });

  it('clamping + tiers + stroke', () => {
    const view = clampView({ scale: 99999, ox: 0, oy: 0 }, 1280, 720, BOUNDS);
    expect(view.scale).toBe(MAX_SCALE);
    expect(clampView({ scale: 1, ox: 0, oy: 0 }, 1280, 720, BOUNDS).scale)
      .toBe(MIN_SCALE);
    expect(zoomTier(1)).toBe('macro');
    expect(zoomTier(2.5)).toBe('regional');
    expect(zoomTier(4)).toBe('local');
    expect(zoomTier(9)).toBe('closeup');
    expect(zoomStroke(2, 10)).toBeLessThan(zoomStroke(2, 1));
  });

  it('AABB culling at deep zoom returns <15% of holdings', () => {
    const provinceById = new Map(PROVINCE_SEEDS.map((p) => [p.id, p]));
    const index = new SpatialIndex(HOLDING_SEEDS.map((holding) => {
      const province = provinceById.get(holding.provinceId)!;
      return {
        id: holding.id,
        bounds: pointBounds(province.lon + holding.dx, province.lat + holding.dy, 0.1),
      };
    }));
    const seville = provinceById.get('seville')!;
    const deepView = {
      scale: 900,
      ox: 640 - seville.lon * 900,
      oy: 360 - seville.lat * 900,
    };
    const visible = index.queryVisible(visibleBounds(deepView, 1280, 720));
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.length / index.size).toBeLessThan(0.15);
    const hit = index.queryPoint(seville.lon, seville.lat);
    expect(hit.length).toBeGreaterThan(0);
  });
});
