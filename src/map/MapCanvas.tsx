import { useEffect, useMemo, useRef, useState } from 'react';
import { MAP } from '../engine/mapData';
import { FACTION_BY_ID } from '../engine/data/factions';
import { PROVINCE_BY_ID } from '../engine/data/provinces';
import { findSupplyPath } from '../engine/simulation';
import type { GameState } from '../engine/types';
import { t, type Lang } from '../i18n/strings';
import { drawTerrain } from './terrainLayer';
import { buildBorderTopology, classifyBorders, drawBorders } from './borderRenderer';
import { clampView, fitView, panBy, pinchView, visibleBounds, wheelFactor, zoomAt, type View } from './camera';
import { aabbContainsPoint } from './spatialIndex';
import { HOLDING_BY_ID } from '../engine/data/holdings';
import { decodePickPixel, encodePickColor, pickSurface, worldToPick } from './picking';
import { avoidCollisions, lodAlphas, realmClusters } from './labelLayout';
import {
  drawArmyBanner, drawCapitalIcon, drawMarchArrow, drawPortIcon, drawQasbaIcon,
  drawSiegeIcon, drawStraitMarker, drawTributeArrow,
} from './overlays';
import type { MapMode } from '../ui/MapModeBar';
import { ADJACENCY } from '../engine/mapData';
import { hasTruce, inLeague } from '../engine/simulation';
import { drawRelief, zoomBlendAlpha } from './terrainShader';
import { coaFor, drawCoa } from './heraldry';
import { drawAlcazar, drawEtaMarkers, drawHarborShip, drawNorthernCastle, drawQasbaProp, drawSiegeCamp } from './mapProps';
import { organicProvinces } from './organicBorders';
import { drawAtmosphere, seasonForMonth } from './atmosphere';
import { hijriFromDayCount, HIJRI_MONTHS_AR, HIJRI_MONTHS_EN } from '../engine/calendar';
import { hijriDayCount } from '../engine/simulation';
import { drawForests, drawRoads, drawSeaTraffic } from './microGeography';
import { drawFarmland, drawCliffs, drawShorelines, drawCapitalWalls, drawHarborPiers } from './terrainDetails';
import { occupiedProvinces, drawOccupationHatching, drawFrontierGlow, drawScorchedSiege } from './warOverlays';
import { unitSpriteFor, drawUnitSilhouette, drawSiegeCampProps, drawBattleClash } from './units';
import { drawPaperFrame, paperFrameAlpha } from './paperFrame';
import { flyToView, viewCenteredOn, type FlyTo } from './camera';

interface Props {
  state: GameState; lang: Lang; selected: string | null;
  onSelect: (provinceId: string | null) => void;
  mode?: MapMode;
}
const PORTS = new Set(['algeciras', 'tangier', 'ceuta', 'almeria', 'valencia', 'seville']);

const COS = Math.cos((38.5 * Math.PI) / 180);
const project = (lon: number, lat: number): [number, number] => [lon * COS, -lat];
const BOUNDS = {
  minX: MAP.bbox.minLon * COS, maxX: MAP.bbox.maxLon * COS,
  minY: -MAP.bbox.maxLat, maxY: -MAP.bbox.minLat,
};
const TERRAIN_W = 2400;
/** Organic fractal borders shared by fill, borders, terrain and picking. */
const ORGANIC = organicProvinces(MAP.provinces);

export default function MapCanvas({ state, lang, selected, onSelect, mode = 'political' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const flyRef = useRef<FlyTo | null>(null);
  useEffect(() => {
    const onFly = (e: Event) => {
      const provinceId = (e as CustomEvent<string>).detail;
      const seed = PROVINCE_BY_ID.get(provinceId);
      const wrap = wrapRef.current;
      if (!seed || !wrap || !viewRef.current) return;
      const [x, y] = project(seed.lon, seed.lat);
      const targetScale = Math.max(viewRef.current.scale, 190);
      flyRef.current = {
        from: viewRef.current,
        to: viewCenteredOn(x, y, targetScale, wrap.clientWidth, wrap.clientHeight),
        startedAt: performance.now(), durationMs: 900,
      };
    };
    window.addEventListener('muluk:flyTo', onFly);
    return () => window.removeEventListener('muluk:flyTo', onFly);
  }, []);
  useEffect(() => {
    if (!flyRef.current) return;
    const id = window.setInterval(() => {
      if (!flyRef.current) { window.clearInterval(id); return; }
      const { view, done } = flyToView(flyRef.current, performance.now());
      viewRef.current = view;
      setFrame((n) => n + 1);
      if (done) { flyRef.current = null; window.clearInterval(id); }
    }, 16);
    return () => window.clearInterval(id);
  });
  const pinchRef = useRef<{ x: number; y: number; dist: number } | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [, setFrame] = useState(0);
  const redraw = () => setFrame((n) => n + 1);

  const topology = useMemo(() => buildBorderTopology(ORGANIC), []);
  const [phase, setPhase] = useState(0);
  const [, setResizeTick] = useState(0);
  useEffect(() => {
    const onResize = () => { viewRef.current = null; setResizeTick((n) => n + 1); };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setPhase((n) => n + 1), 140);
    return () => clearInterval(timer);
  }, []);

  // Offscreen terrain base layer, rendered once in world space.
  const terrain = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const scale = TERRAIN_W / (BOUNDS.maxX - BOUNDS.minX);
    const canvas = document.createElement('canvas');
    canvas.width = TERRAIN_W;
    canvas.height = Math.round((BOUNDS.maxY - BOUNDS.minY) * scale);
    const ctx = canvas.getContext('2d')!;
    drawTerrain(ctx, canvas.width, canvas.height, ORGANIC, (lon, lat) => {
      const [x, y] = project(lon, lat);
      return [(x - BOUNDS.minX) * scale, (y - BOUNDS.minY) * scale];
    });
    return { canvas, scale };
  }, []);

  // Offscreen physical relief layer, cached per season.
  const season = seasonForMonth(state.monthCE);
  const relief = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const scale = TERRAIN_W / (BOUNDS.maxX - BOUNDS.minX);
    const canvas = document.createElement('canvas');
    canvas.width = TERRAIN_W;
    canvas.height = Math.round((BOUNDS.maxY - BOUNDS.minY) * scale);
    const ctx = canvas.getContext('2d')!;
    drawRelief(ctx, canvas.width, canvas.height, ORGANIC,
      (lon, lat) => {
        const [x, y] = project(lon, lat);
        return [(x - BOUNDS.minX) * scale, (y - BOUNDS.minY) * scale];
      },
      (px, py) => [(px / scale + BOUNDS.minX) / COS, -(py / scale + BOUNDS.minY)], season);
    // Living micro-geography baked into the cached layer.
    const toCanvas = (lon: number, lat: number): [number, number] => {
      const [x, y] = project(lon, lat);
      return [(x - BOUNDS.minX) * scale, (y - BOUNDS.minY) * scale];
    };
    const landTest = (lon: number, lat: number) => ORGANIC.some((prov) =>
      prov.polygons.some((poly) => poly.some((ring) => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
          if ((yi > lat) !== (yj > lat) &&
              lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      })));
    drawForests(ctx, canvas.width, canvas.height, toCanvas,
      (px, py) => [(px / scale + BOUNDS.minX) / COS, -(py / scale + BOUNDS.minY)],
      landTest, ORGANIC.map((prov) => [prov.lon, prov.lat] as [number, number]), season);
    const roads: { from: [number, number]; to: [number, number]; kind: string }[] = [];
    for (const prov of ORGANIC) {
      for (const edge of ADJACENCY[prov.id] ?? []) {
        if (prov.id >= edge.to || (edge.kind !== 'land' && edge.kind !== 'mountain_pass')) continue;
        const other = ORGANIC.find((o) => o.id === edge.to);
        if (other) roads.push({ from: [prov.lon, prov.lat], to: [other.lon, other.lat], kind: edge.kind });
      }
    }
    drawRoads(ctx, roads, toCanvas);
    const capitals = ORGANIC.map((prov) => [prov.lon, prov.lat] as [number, number]);
    drawFarmland(ctx, toCanvas, landTest, capitals, season);
    drawCliffs(ctx, canvas.width, canvas.height,
      (px, py) => [(px / scale + BOUNDS.minX) / COS, -(py / scale + BOUNDS.minY)], landTest);
    drawShorelines(ctx, toCanvas,
      ORGANIC.flatMap((prov) => prov.polygons.flatMap((poly) => poly)));
    return { canvas, scale };
  }, [season]);

  // Offscreen color-ID picking canvas in world space.
  const picking = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const surface = pickSurface(BOUNDS);
    const canvas = document.createElement('canvas');
    canvas.width = surface.width; canvas.height = surface.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ORGANIC.forEach((p, index) => {
      ctx.beginPath();
      for (const poly of p.polygons) for (const ring of poly) {
        ring.forEach(([lon, lat], i) => {
          const [x, y] = project(lon, lat);
          const px = (x - surface.minX) * surface.scale;
          const py = (y - surface.minY) * surface.scale;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.closePath();
      }
      ctx.fillStyle = encodePickColor(index);
      ctx.fill('evenodd');
    });
    return { ctx, surface };
  }, []);

  const pick = (clientX: number, clientY: number): string | null => {
    if (!picking || !canvasRef.current) return null;
    const rect = canvasRef.current.getBoundingClientRect();
    const view = viewRef.current ?? fitView(rect.width, rect.height, BOUNDS);
    const wx = (clientX - rect.left - view.ox) / view.scale;
    const wy = (clientY - rect.top - view.oy) / view.scale;
    const [px, py] = worldToPick(picking.surface, wx, wy);
    if (px < 0 || py < 0 || px >= picking.surface.width || py >= picking.surface.height) return null;
    const [r, g, b] = picking.ctx.getImageData(px, py, 1, 1).data;
    const index = decodePickPixel(r!, g!, b!);
    return index >= 0 ? ORGANIC[index]?.id ?? null : null;
  };

  useEffect(() => {
    const canvas = canvasRef.current!, wrap = wrapRef.current!;
    const dpr = window.devicePixelRatio || 1;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    if (!viewRef.current) viewRef.current = fitView(w, h, BOUNDS);
    viewRef.current = clampView(viewRef.current, w, h, BOUNDS);
    const view = viewRef.current;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#33495c'; ctx.fillRect(0, 0, w, h);
    const toScreen = (lon: number, lat: number): [number, number] => {
      const [x, y] = project(lon, lat);
      return [x * view.scale + view.ox, y * view.scale + view.oy];
    };
    // CK3 dual-scale blend: paper map -> physical relief by zoom ratio.
    const fitScale = fitView(w, h, BOUNDS).scale;
    const blend = zoomBlendAlpha(view.scale / fitScale);
    if (terrain) {
      const k = view.scale / terrain.scale;
      ctx.globalAlpha = 1 - blend;
      ctx.drawImage(terrain.canvas,
        BOUNDS.minX * view.scale + view.ox, BOUNDS.minY * view.scale + view.oy,
        terrain.canvas.width * k, terrain.canvas.height * k);
      ctx.globalAlpha = 1;
    }
    if (relief && blend > 0.01) {
      const k = view.scale / relief.scale;
      ctx.globalAlpha = blend;
      ctx.drawImage(relief.canvas,
        BOUNDS.minX * view.scale + view.ox, BOUNDS.minY * view.scale + view.oy,
        relief.canvas.width * k, relief.canvas.height * k);
      ctx.globalAlpha = 1;
      // Animated water shimmer over the relief ocean.
      ctx.save();
      ctx.strokeStyle = 'rgba(220,245,240,0.20)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 26; i++) {
        const sx = ((i * 173 + phase * 9) % Math.max(1, w));
        const sy = ((i * 211) % Math.max(1, h));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + 9, sy - 3, sx + 18, sy);
        ctx.stroke();
      }
      ctx.restore();
    }
    const trace = (ring: [number, number][]) => {
      ring.forEach(([lon, lat], i) => {
        const [x, y] = toScreen(lon, lat);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
    };
    const owners = Object.fromEntries(
      ORGANIC.map((p) => [p.id, state.provinces[p.id]?.owner ?? '']));
    // Watercolor wash: translucent faction tint so parchment/terrain show
    // through the center; stronger inner glow along realm perimeters.
    const focusFaction = selected ? owners[selected] : state.playerFaction;
    const washFor = (pid: string): string => {
      const owner = owners[pid] ?? '';
      if (mode === 'terrain') return '#8a6d3b3d';
      if (mode === 'stability') {
        const unrest = state.provinces[pid]?.unrest ?? 0;
        const t = Math.max(0, Math.min(1, unrest / 80));
        const r = Math.round(232 - t * 60), g = Math.round(217 - t * 130), b = Math.round(174 - t * 120);
        return `rgba(${r},${g},${b},0.82)`;
      }
      if (mode === 'diplomacy') {
        if (owner === focusFaction) return '#2e8b57a8';
        if (inLeague(state, focusFaction ?? '', owner) ||
            state.marriages.some((m) => (m.a === focusFaction && m.b === owner) || (m.b === focusFaction && m.a === owner))) return '#3a6ea8a8';
        if (hasTruce(state, focusFaction ?? '', owner)) return '#708090a8';
        const atWar = state.armies.some((a) =>
          (a.faction === focusFaction && a.besieging && owners[a.besieging] === owner) ||
          (a.faction === owner && a.besieging && owners[a.besieging] === focusFaction));
        if (atWar) return '#b03030a8';
        return '#9a8a6a66';
      }
      const color = FACTION_BY_ID.get(owner)?.color ?? '#999';
      const alpha = Math.round(0x7a * (1 - blend * 0.72));
      return color + alpha.toString(16).padStart(2, '0');
    };
    for (const p of ORGANIC) {
      const wash = washFor(p.id);
      ctx.beginPath();
      for (const poly of p.polygons) for (const ring of poly) trace(ring);
      ctx.fillStyle = wash;
      ctx.fill('evenodd');
      if (mode === 'political' && p.id !== selected) {
        ctx.save();
        ctx.clip('evenodd');
        ctx.strokeStyle = (FACTION_BY_ID.get(owners[p.id] ?? '')?.color ?? '#999') + 'cc';
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.restore();
      }
      if (mode === 'diplomacy' && hasTruce(state, focusFaction ?? '', owners[p.id] ?? '') && owners[p.id] !== focusFaction) {
        ctx.save();
        ctx.clip('evenodd');
        ctx.strokeStyle = 'rgba(240,240,240,0.35)';
        ctx.lineWidth = 3;
        for (let d = -h; d < w + h; d += 14) {
          ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d + h, h); ctx.stroke();
        }
        ctx.restore();
      }
    }
    // Dissolved borders: internal dashed, external thick ink, coast engraved.
    drawBorders(ctx, classifyBorders(topology, owners), toScreen);
    // Hovered / selected: illuminated golden-ink highlight.
    for (const [id, width] of [[hover?.id, 1.8], [selected, 2.6]] as const) {
      if (!id) continue;
      const p = ORGANIC.find((prov) => prov.id === id);
      if (!p) continue;
      ctx.beginPath();
      for (const poly of p.polygons) for (const ring of poly) trace(ring);
      if (id === selected) {
        // Gilded double-line rim + soft inner glow; terrain stays clear.
        ctx.save();
        ctx.clip('evenodd');
        ctx.strokeStyle = 'rgba(232,199,102,0.18)';
        ctx.lineWidth = 14;
        ctx.stroke();
        ctx.restore();
        ctx.beginPath();
        for (const poly of p.polygons) for (const ring of poly) trace(ring);
        ctx.strokeStyle = '#8a6a2e';
        ctx.lineWidth = width + 2.2;
        ctx.stroke();
      }
      ctx.strokeStyle = '#e8c766';
      ctx.lineWidth = width;
      ctx.shadowColor = 'rgba(201,150,46,0.65)';
      ctx.shadowBlur = 6;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    // Supply lines for the player's armies.
    ctx.save();
    ctx.strokeStyle = 'rgba(90,40,20,0.85)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
    for (const army of state.armies.filter((a) => a.faction === state.playerFaction)) {
      const path = findSupplyPath(state, army.faction, army.province);
      if (!path || path.path.length < 2) continue;
      ctx.beginPath();
      path.path.forEach((pid, i) => {
        const seed = PROVINCE_BY_ID.get(pid)!;
        const [x, y] = toScreen(seed.lon, seed.lat);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.restore();
    // Strait crossing markers (animated dashed maritime links).
    const straitSeen = new Set<string>();
    for (const p of ORGANIC) {
      for (const edge of ADJACENCY[p.id] ?? []) {
        if (edge.kind !== 'sea_strait') continue;
        const id = [p.id, edge.to].sort().join('|');
        if (straitSeen.has(id)) continue;
        straitSeen.add(id);
        const other = PROVINCE_BY_ID.get(edge.to)!;
        const seed = PROVINCE_BY_ID.get(p.id)!;
        drawStraitMarker(ctx, toScreen(seed.lon, seed.lat), toScreen(other.lon, other.lat), phase * 1.4);
      }
    }
    // Terrain mode: mountain-pass badges + supply coverage.
    if (mode === 'terrain') {
      const seen = new Set<string>();
      for (const p of ORGANIC) {
        for (const edge of ADJACENCY[p.id] ?? []) {
          if (edge.kind !== 'mountain_pass') continue;
          const id = [p.id, edge.to].sort().join('|');
          if (seen.has(id)) continue;
          seen.add(id);
          const a = PROVINCE_BY_ID.get(p.id)!, b = PROVINCE_BY_ID.get(edge.to)!;
          const [x, y] = toScreen((a.lon + b.lon) / 2, (a.lat + b.lat) / 2);
          ctx.fillStyle = 'rgba(243,229,195,0.9)';
          ctx.strokeStyle = '#2b1d0e'; ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#2b1d0e'; ctx.font = '8px Georgia, serif'; ctx.textAlign = 'center';
          ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 4.5, y + 3.5); ctx.lineTo(x - 4.5, y + 3.5); ctx.closePath(); ctx.fill();
        }
      }
    }
    // Diplomacy mode: parias tribute flow arrows between capitals.
    if (mode === 'diplomacy') {
      for (const tribute of state.tributes) {
        const payer = FACTION_BY_ID.get(tribute.payer);
        const receiver = FACTION_BY_ID.get(tribute.receiver);
        if (!payer || !receiver) continue;
        const a = PROVINCE_BY_ID.get(payer.capital)!, b = PROVINCE_BY_ID.get(receiver.capital)!;
        drawTributeArrow(ctx, toScreen(a.lon, a.lat), toScreen(b.lon, b.lat), tribute.amount);
      }
    }
    // Icons: capitals, qasba towers, ports, stability tiers.
    for (const p of ORGANIC) {
      const seed = PROVINCE_BY_ID.get(p.id)!;
      const [x, y] = toScreen(p.lon, p.lat);
      const isCapital = FACTION_BY_ID.get(owners[p.id] ?? '')?.capital === p.id;
      const ownerDef = FACTION_BY_ID.get(owners[p.id] ?? '');
      const muslim = ownerDef?.polityGroup !== 'christian_kingdom';
      if (isCapital) {
        if (blend > 0.35) {
          if (muslim) drawAlcazar(ctx, x, y - 2, 1.05);
          else drawNorthernCastle(ctx, x, y - 2);
        } else {
          drawCapitalIcon(ctx, x, y - 4, 0.9);
        }
        // Coat of arms on realm capitals (and diplomacy overlays).
        drawCoa(ctx, x + 16, y - 14, mode === 'diplomacy' ? 11 : 9,
          coaFor(state.dynasties[owners[p.id] ?? '']?.ruler.dynastyId ?? owners[p.id] ?? p.id, muslim));
      } else if (mode === 'stability' || view.scale > 105) {
        if (blend > 0.35) drawQasbaProp(ctx, x - 12, y + 6, seed.fortification);
        else drawQasbaIcon(ctx, x - 12, y + 6, seed.fortification);
      }
      if (PORTS.has(p.id) && view.scale > 72) {
        if (blend > 0.35) drawHarborShip(ctx, x + 15, y + 10, phase);
        else drawPortIcon(ctx, x + 13, y + 8);
      }
      if (mode === 'stability') {
        ctx.font = 'bold 9.5px Georgia, serif'; ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(35,24,12,0.95)';
        const garrison = state.provinces[p.id]?.garrison ?? 0;
        ctx.fillText(`${seed.fortification} · ${Math.round(garrison / 100) / 10}k`, x, y + 20);
      }
    }
    // Holdings layer: split-province sub-territory + settlement markers.
    const cullBounds = visibleBounds(view, canvas.width, canvas.height);
    for (const holding of Object.values(state.holdings ?? {})) {
      const seedProv = ORGANIC.find((p) => p.id === holding.provinceId);
      if (!seedProv) continue;
      if (!aabbContainsPoint(cullBounds, seedProv.lon + holding.dx, seedProv.lat + holding.dy)) continue;
      const [hx, hy] = toScreen(seedProv.lon + holding.dx, seedProv.lat + holding.dy);
      const split = holding.ownerId !== state.provinces[holding.provinceId]?.owner;
      if (split) {
        ctx.beginPath();
        ctx.arc(hx, hy, Math.max(10, view.scale * 0.22), 0, Math.PI * 2);
        ctx.fillStyle = FACTION_BY_ID.get(holding.ownerId)?.color ?? '#888';
        ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(40,28,14,0.9)'; ctx.lineWidth = 1.4; ctx.stroke();
      }
      if (view.scale > 85 && holding.type !== 'madina') {
        ctx.beginPath();
        ctx.arc(hx, hy, holding.type === 'qarya' ? 2.4 : 3.6, 0, Math.PI * 2);
        ctx.fillStyle = holding.type === 'mina' ? '#2e5f6e' : '#3a2c18';
        ctx.fill();
        ctx.strokeStyle = 'rgba(248,240,218,0.9)'; ctx.lineWidth = 1; ctx.stroke();
      }
      if (view.scale > 260) {
        ctx.font = '600 11px Georgia, serif'; ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(35,24,12,0.95)';
        const seed = HOLDING_BY_ID.get(holding.id);
        if (seed) ctx.fillText(lang === 'ar' ? seed.nameAr : seed.nameEn, hx, hy - 8);
      }
    }
    // LOD labels: realm names (macro) cross-fading to province names.
    const { realm: realmAlpha, province: provinceAlpha } = lodAlphas(view.scale);
    ctx.textAlign = 'center';
    if (realmAlpha > 0.03 && mode !== 'stability') {
      const centers = Object.fromEntries(ORGANIC.map((p) => [p.id, [p.lon, p.lat] as [number, number]]));
      const clusters = realmClusters(owners, ADJACENCY, centers);
      const realmLabels = clusters
        .filter((c) => c.area >= 3 || view.scale > 105)
        .map((c) => {
          const [x, y] = toScreen(c.center[0], c.center[1]);
          const size = Math.max(11, Math.min(30, 9 + c.area * 1.5));
          const name = lang === 'ar'
            ? FACTION_BY_ID.get(c.faction)?.nameAr ?? c.faction
            : FACTION_BY_ID.get(c.faction)?.nameEn ?? c.faction;
          return { c, x, y, size, name, priority: c.area,
            box: { x: x - size * 3.2, y: y - size / 2, w: size * 6.4, h: size } };
        });
      for (const label of avoidCollisions(realmLabels)) {
        ctx.save();
        ctx.globalAlpha = realmAlpha;
        ctx.translate(label.x, label.y);
        const angle = Math.max(-0.5, Math.min(0.5, label.c.angle));
        ctx.font = `bold ${label.size}px Georgia, "Noto Naskh Arabic", serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(248,240,218,0.85)';
        ctx.fillStyle = 'rgba(35,24,12,0.95)';
        ctx.shadowColor = 'rgba(248,240,218,0.9)';
        ctx.shadowBlur = 3;
        if (lang === 'ar') {
          // Ligature-safe: full connected string, rotated as one unit.
          ctx.rotate(angle * 0.6);
          ctx.strokeText(label.name, 0, 0);
          ctx.fillText(label.name, 0, 0);
        } else {
          // English: tracked letters along a gentle quadratic arc.
          ctx.rotate(angle);
          const text = label.name.toUpperCase();
          const tracking = label.size * 0.16;
          const widths = [...text].map((ch) => ctx.measureText(ch).width + tracking);
          const total = widths.reduce((sum, w) => sum + w, 0);
          let cursor = -total / 2;
          [...text].forEach((ch, i) => {
            const cx = cursor + widths[i]! / 2;
            const tArc = total > 0 ? cx / (total / 2) : 0;
            const cy = -(1 - tArc * tArc) * label.size * 0.55;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(tArc * 0.16);
            ctx.strokeText(ch, 0, 0);
            ctx.fillText(ch, 0, 0);
            ctx.restore();
            cursor += widths[i]!;
          });
        }
        ctx.restore();
      }
    }
    if (provinceAlpha > 0.03) {
      const provinceLabels = ORGANIC.map((p) => {
        const seed = PROVINCE_BY_ID.get(p.id)!;
        const [x, y] = toScreen(p.lon, p.lat);
        const isCapital = FACTION_BY_ID.get(owners[p.id] ?? '')?.capital === p.id;
        const name = lang === 'ar' ? seed.nameAr : seed.nameEn;
        return { name, x, y: y + (isCapital ? 17 : 4), priority: isCapital ? 10 : 1,
          box: { x: x - 34, y: y - 6, w: 68, h: 14 } };
      });
      ctx.save();
      ctx.globalAlpha = provinceAlpha;
      ctx.font = `${lang === 'ar' ? 12 : 10.5}px Georgia, "Noto Naskh Arabic", serif`;
      for (const label of avoidCollisions(provinceLabels)) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(248,240,218,0.8)';
        ctx.strokeText(label.name, label.x, label.y);
        ctx.fillStyle = 'rgba(35,24,12,0.95)';
        ctx.fillText(label.name, label.x, label.y);
      }
      ctx.restore();
    }
    // March arrows + siege rings + army banners.
    for (const army of state.armies) {
      if (!army.besieging) continue;
      const from = PROVINCE_BY_ID.get(army.province)!;
      const to = PROVINCE_BY_ID.get(army.besieging)!;
      if (army.province !== army.besieging) {
        drawMarchArrow(ctx, toScreen(from.lon, from.lat), toScreen(to.lon, to.lat), phase * 2);
        drawEtaMarkers(ctx, toScreen(from.lon, from.lat), toScreen(to.lon, to.lat), 2);
      }
      const prov = state.provinces[army.besieging]!;
      const maxFood = 40 + to.fortification * 18;
      const [sx, sy] = toScreen(to.lon, to.lat);
      drawSiegeIcon(ctx, sx + 16, sy - 14, prov.food / maxFood);
      if (blend > 0.2) drawSiegeCamp(ctx, sx, sy + 12, phase);
    }
    for (const army of state.armies) {
      const seed = PROVINCE_BY_ID.get(army.province)!;
      const [x, y] = toScreen(seed.lon + 0.28, seed.lat + 0.22);
      const commander = Object.values(state.characters).find((c) => c.assignedArmyId === army.id);
      const stars = commander ? Math.max(1, Math.round(commander.martial / 4)) : 0;
      drawArmyBanner(ctx, x, y, {
        strength: army.strength, stars, supplied: army.supplied,
        player: army.faction === state.playerFaction, besieging: !!army.besieging,
      });
      drawUnitSilhouette(ctx, x + 24, y + 8, unitSpriteFor(army.maa),
        army.march && army.march.toProvinceId < army.province ? -1 : 1, 0.9);
      const armyMuslim = FACTION_BY_ID.get(army.faction)?.polityGroup !== 'christian_kingdom';
      drawCoa(ctx, x - 17, y - 10, 7,
        coaFor(state.dynasties[army.faction]?.ruler.dynastyId ?? army.faction, armyMuslim));
    }
    // Live multi-day marches: filling arrow, lock, arrival badge.
    for (const army of state.armies) {
      if (!army.march) continue;
      const from = PROVINCE_BY_ID.get(army.march.fromProvinceId)!;
      const to = PROVINCE_BY_ID.get(army.march.toProvinceId)!;
      const [fx, fy] = toScreen(from.lon, from.lat);
      const [tx, ty] = toScreen(to.lon, to.lat);
      const progress = army.march.progressDays / army.march.totalTravelDays;
      drawMarchArrow(ctx, [fx, fy], [tx, ty], phase * 2);
      const px = fx + (tx - fx) * progress, py = fy + (ty - fy) * progress;
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#c9962e'; ctx.fill();
      ctx.strokeStyle = '#2b1d0e'; ctx.lineWidth = 1.4; ctx.stroke();
      const remaining = army.march.totalTravelDays - army.march.progressDays;
      const arrival = hijriFromDayCount(hijriDayCount(state) + remaining);
      const badge = `${army.march.locked ? '[locked] ' : ''}${arrival.day} ${
        lang === 'ar' ? HIJRI_MONTHS_AR[arrival.month - 1] : HIJRI_MONTHS_EN[arrival.month - 1]}`;
      ctx.font = 'bold 11px Georgia, "Noto Naskh Arabic", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(21,19,17,0.9)';
      ctx.strokeText(badge, px, py - 10);
      ctx.fillStyle = '#f3e5c3'; ctx.fillText(badge, px, py - 10);
    }
    // Active multi-day battles: crossed swords + dual morale bars.
    for (const battle of state.activeBattles) {
      const seed = PROVINCE_BY_ID.get(battle.provinceId)!;
      const [x, y] = toScreen(seed.lon, seed.lat);
      ctx.strokeStyle = '#f3e5c3'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 24); ctx.lineTo(x + 7, y - 10);
      ctx.moveTo(x + 7, y - 24); ctx.lineTo(x - 7, y - 10);
      ctx.stroke();
      const bar = (value: number, dy: number, color: string) => {
        ctx.fillStyle = 'rgba(21,19,17,0.85)';
        ctx.fillRect(x - 22, y + dy, 44, 5);
        ctx.fillStyle = color;
        ctx.fillRect(x - 22, y + dy, 44 * Math.max(0, Math.min(100, value)) / 100, 5);
      };
      bar(battle.attackerMorale, -12, '#b03a2e');
      bar(battle.defenderMorale, -5, '#2e6e4e');
      drawBattleClash(ctx, x, y + 18, phase);
    }
    // Ambient sea traffic (fades in with terrain) + cloud shadows/vignette.
    if (blend > 0.05) drawSeaTraffic(ctx, toScreen, phase, blend);
    // War readability: occupation hatching + hostile frontier glow.
    for (const occupation of occupiedProvinces(state)) {
      const prov = ORGANIC.find((o) => o.id === occupation.provinceId);
      if (!prov) continue;
      ctx.beginPath();
      for (const poly of prov.polygons) for (const ring of poly) trace(ring);
      const [cx, cy] = toScreen(prov.lon, prov.lat);
      drawOccupationHatching(ctx,
        FACTION_BY_ID.get(occupation.occupier)?.color ?? '#7e2a22',
        { x: cx - 90, y: cy - 70, w: 180, h: 140 });
      drawFrontierGlow(ctx, phase);
    }
    // Scorched sieges + pitched camps.
    for (const army of state.armies) {
      if (!army.besieging) continue;
      const seed = PROVINCE_BY_ID.get(army.besieging)!;
      const [sx, sy] = toScreen(seed.lon, seed.lat);
      drawScorchedSiege(ctx, sx, sy, phase);
      if (blend > 0.2) drawSiegeCampProps(ctx, sx, sy + 16, phase);
    }
    // Capital walls + harbor piers at zoom.
    if (blend > 0.35) {
      for (const prov of ORGANIC) {
        const [x, y] = toScreen(prov.lon, prov.lat);
        drawCapitalWalls(ctx, x, y, 13);
        if (['algeciras', 'tangier', 'ceuta', 'almeria', 'valencia', 'seville', 'cadiz', 'malaga']
          .includes(prov.id)) drawHarborPiers(ctx, x, y + 8, phase);
      }
    }
    drawAtmosphere(ctx, w, h, phase);
    drawPaperFrame(ctx, w, h, paperFrameAlpha(blend));
  });

  const hoverSeed = hover ? PROVINCE_BY_ID.get(hover.id) : undefined;
  const hoverOwner = hover ? FACTION_BY_ID.get(state.provinces[hover.id]?.owner ?? '') : undefined;
  const wrapSize = () => {
    const rect = wrapRef.current!.getBoundingClientRect();
    return { w: rect.width, h: rect.height, rect };
  };

  return (
    <div ref={wrapRef} className="mapWrap" dir="ltr">
      <canvas
        ref={canvasRef}
        data-testid="map-canvas"
        style={{ touchAction: 'none' }}
        onMouseDown={(e) => { flyRef.current = null; dragRef.current = { x: e.clientX, y: e.clientY, moved: false }; }}
        onMouseMove={(e) => {
          const drag = dragRef.current;
          if (drag && viewRef.current) {
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
            const { w, h } = wrapSize();
            viewRef.current = panBy(viewRef.current, dx, dy, w, h, BOUNDS);
            drag.x = e.clientX; drag.y = e.clientY;
            redraw();
          }
          const id = pick(e.clientX, e.clientY);
          const rect = wrapRef.current!.getBoundingClientRect();
          setHover(id ? { id, x: e.clientX - rect.left, y: e.clientY - rect.top } : null);
        }}
        onMouseUp={(e) => {
          const wasDrag = dragRef.current?.moved;
          dragRef.current = null;
          if (!wasDrag) onSelect(pick(e.clientX, e.clientY));
        }}
        onMouseLeave={() => { dragRef.current = null; setHover(null); }}
        onWheel={(e) => {
          if (!viewRef.current) return;
          const { w, h, rect } = wrapSize();
          viewRef.current = zoomAt(viewRef.current,
            e.clientX - rect.left, e.clientY - rect.top,
            wheelFactor(e.deltaY), w, h, BOUNDS);
          redraw();
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 1) {
            const touch = e.touches[0]!;
            dragRef.current = { x: touch.clientX, y: touch.clientY, moved: false };
          } else if (e.touches.length === 2) {
            const [a, b] = [e.touches[0]!, e.touches[1]!];
            pinchRef.current = {
              x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2,
              dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
            };
            dragRef.current = null;
          }
        }}
        onTouchMove={(e) => {
          if (!viewRef.current) return;
          const { w, h, rect } = wrapSize();
          if (e.touches.length === 1 && dragRef.current) {
            const touch = e.touches[0]!;
            const dx = touch.clientX - dragRef.current.x;
            const dy = touch.clientY - dragRef.current.y;
            if (Math.abs(dx) + Math.abs(dy) > 3) dragRef.current.moved = true;
            viewRef.current = panBy(viewRef.current, dx, dy, w, h, BOUNDS);
            dragRef.current.x = touch.clientX; dragRef.current.y = touch.clientY;
            redraw();
          } else if (e.touches.length === 2 && pinchRef.current) {
            const [a, b] = [e.touches[0]!, e.touches[1]!];
            const next = {
              x: (a.clientX + b.clientX) / 2 - rect.left,
              y: (a.clientY + b.clientY) / 2 - rect.top,
              dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
            };
            const prev = { ...pinchRef.current, x: pinchRef.current.x - rect.left, y: pinchRef.current.y - rect.top };
            viewRef.current = pinchView(viewRef.current, prev, next, w, h, BOUNDS);
            pinchRef.current = { x: next.x + rect.left, y: next.y + rect.top, dist: next.dist };
            redraw();
          }
        }}
        onTouchEnd={(e) => {
          if (e.touches.length === 0) {
            const touch = e.changedTouches[0];
            if (touch && dragRef.current && !dragRef.current.moved) {
              onSelect(pick(touch.clientX, touch.clientY));
            }
            dragRef.current = null;
            pinchRef.current = null;
          }
        }}
      />
      {hover && hoverSeed && hoverOwner && (
        <div className="tooltip" style={{ left: hover.x + 14, top: hover.y + 12 }}>
          <strong>{lang === 'ar' ? hoverSeed.nameAr : hoverSeed.nameEn}</strong>
          <span>{lang === 'ar' ? hoverOwner.nameAr : hoverOwner.nameEn} · {t(lang, hoverSeed.terrain)}</span>
        </div>
      )}
    </div>
  );
}
