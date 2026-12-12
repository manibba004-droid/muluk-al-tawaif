import { useEffect, useMemo, useRef, useState } from 'react';
import { MAP } from '../engine/mapData';
import { FACTION_BY_ID } from '../engine/data/factions';
import { PROVINCE_BY_ID } from '../engine/data/provinces';
import { findSupplyPath } from '../engine/simulation';
import type { GameState } from '../engine/types';
import { t, type Lang } from '../i18n/strings';
import { drawTerrain } from './terrainLayer';
import { buildBorderTopology, classifyBorders, drawBorders } from './borderRenderer';
import { clampView, fitView, panBy, pinchView, zoomAt, type View } from './camera';
import { decodePickPixel, encodePickColor, pickSurface, worldToPick } from './picking';

interface Props {
  state: GameState; lang: Lang; selected: string | null;
  onSelect: (provinceId: string | null) => void;
}

const COS = Math.cos((38.5 * Math.PI) / 180);
const project = (lon: number, lat: number): [number, number] => [lon * COS, -lat];
const BOUNDS = {
  minX: MAP.bbox.minLon * COS, maxX: MAP.bbox.maxLon * COS,
  minY: -MAP.bbox.maxLat, maxY: -MAP.bbox.minLat,
};
const TERRAIN_W = 2400;

export default function MapCanvas({ state, lang, selected, onSelect }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pinchRef = useRef<{ x: number; y: number; dist: number } | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [, setFrame] = useState(0);
  const redraw = () => setFrame((n) => n + 1);

  const topology = useMemo(() => buildBorderTopology(MAP.provinces), []);

  // Offscreen terrain base layer, rendered once in world space.
  const terrain = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const scale = TERRAIN_W / (BOUNDS.maxX - BOUNDS.minX);
    const canvas = document.createElement('canvas');
    canvas.width = TERRAIN_W;
    canvas.height = Math.round((BOUNDS.maxY - BOUNDS.minY) * scale);
    const ctx = canvas.getContext('2d')!;
    drawTerrain(ctx, canvas.width, canvas.height, MAP.provinces, (lon, lat) => {
      const [x, y] = project(lon, lat);
      return [(x - BOUNDS.minX) * scale, (y - BOUNDS.minY) * scale];
    });
    return { canvas, scale };
  }, []);

  // Offscreen color-ID picking canvas in world space.
  const picking = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const surface = pickSurface(BOUNDS);
    const canvas = document.createElement('canvas');
    canvas.width = surface.width; canvas.height = surface.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    MAP.provinces.forEach((p, index) => {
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
    return index >= 0 ? MAP.provinces[index]?.id ?? null : null;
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
    ctx.fillStyle = '#41625e'; ctx.fillRect(0, 0, w, h);
    const toScreen = (lon: number, lat: number): [number, number] => {
      const [x, y] = project(lon, lat);
      return [x * view.scale + view.ox, y * view.scale + view.oy];
    };
    // Blit cached terrain (parchment, ocean, rhumb lines, rivers, ranges).
    if (terrain) {
      const k = view.scale / terrain.scale;
      ctx.drawImage(terrain.canvas,
        BOUNDS.minX * view.scale + view.ox, BOUNDS.minY * view.scale + view.oy,
        terrain.canvas.width * k, terrain.canvas.height * k);
    }
    const trace = (ring: [number, number][]) => {
      ring.forEach(([lon, lat], i) => {
        const [x, y] = toScreen(lon, lat);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
    };
    const owners = Object.fromEntries(
      MAP.provinces.map((p) => [p.id, state.provinces[p.id]?.owner ?? '']));
    // Watercolor wash: translucent faction tint so parchment/terrain show
    // through the center; stronger inner glow along realm perimeters.
    for (const p of MAP.provinces) {
      const color = FACTION_BY_ID.get(owners[p.id] ?? '')?.color ?? '#999';
      ctx.beginPath();
      for (const poly of p.polygons) for (const ring of poly) trace(ring);
      ctx.fillStyle = color + (p.id === selected ? 'b8' : '7a');
      ctx.fill('evenodd');
      ctx.save();
      ctx.clip('evenodd');
      ctx.strokeStyle = color + 'cc';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
    }
    // Dissolved borders: internal dashed, external thick ink, coast engraved.
    drawBorders(ctx, classifyBorders(topology, owners), toScreen);
    // Hovered / selected: illuminated golden-ink highlight.
    for (const [id, width] of [[hover?.id, 1.8], [selected, 2.6]] as const) {
      if (!id) continue;
      const p = MAP.provinces.find((prov) => prov.id === id);
      if (!p) continue;
      ctx.beginPath();
      for (const poly of p.polygons) for (const ring of poly) trace(ring);
      ctx.strokeStyle = '#c9962e';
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
    // Capitals, labels, army counters.
    ctx.textAlign = 'center';
    for (const p of MAP.provinces) {
      const seed = PROVINCE_BY_ID.get(p.id)!;
      const [x, y] = toScreen(p.lon, p.lat);
      const isCapital = FACTION_BY_ID.get(owners[p.id] ?? '')?.capital === p.id;
      if (isCapital) {
        ctx.fillStyle = '#f3e5c3'; ctx.strokeStyle = '#2b1d0e'; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y - 6); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 5, y); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      if (view.scale > 42 || isCapital) {
        ctx.font = `${lang === 'ar' ? 12 : 10.5}px Georgia, "Noto Naskh Arabic", serif`;
        ctx.fillStyle = 'rgba(35,24,12,0.92)';
        ctx.fillText(lang === 'ar' ? seed.nameAr : seed.nameEn, x, y + (isCapital ? 17 : 4));
      }
    }
    for (const army of state.armies) {
      const seed = PROVINCE_BY_ID.get(army.province)!;
      const [x, y] = toScreen(seed.lon + 0.28, seed.lat + 0.22);
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fillStyle = army.faction === state.playerFaction ? '#2b1d0e' : 'rgba(60,45,25,0.88)';
      ctx.fill();
      ctx.strokeStyle = army.supplied ? '#e8d9ae' : '#c0392b'; ctx.lineWidth = army.supplied ? 1 : 2; ctx.stroke();
      ctx.fillStyle = '#f3e5c3'; ctx.font = 'bold 9px Georgia, serif';
      ctx.fillText(`${Math.round(army.strength / 100) / 10}k`, x, y + 3);
      if (army.besieging) {
        ctx.strokeStyle = '#8c2b1d'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.stroke();
      }
    }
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
        onMouseDown={(e) => { dragRef.current = { x: e.clientX, y: e.clientY, moved: false }; }}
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
            e.deltaY < 0 ? 1.15 : 1 / 1.15, w, h, BOUNDS);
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
      <div className="mapHint">{t(lang, 'hint')}</div>
    </div>
  );
}
