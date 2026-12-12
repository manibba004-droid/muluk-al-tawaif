import { useEffect, useRef, useState } from 'react';
import { MAP } from '../engine/mapData';
import { FACTION_BY_ID } from '../engine/data/factions';
import { PROVINCE_BY_ID } from '../engine/data/provinces';
import { findSupplyPath } from '../engine/simulation';
import type { GameState } from '../engine/types';
import { t, type Lang } from '../i18n/strings';

interface Props {
  state: GameState; lang: Lang; selected: string | null;
  onSelect: (provinceId: string | null) => void;
}
interface View { scale: number; ox: number; oy: number }

const COS = Math.cos((38.5 * Math.PI) / 180);
const project = (lon: number, lat: number): [number, number] => [lon * COS, -lat];

function pointInRing(x: number, y: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!, b = ring[j]!;
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function hitTest(lon: number, lat: number): string | null {
  for (const p of MAP.provinces) {
    for (const poly of p.polygons) {
      if (pointInRing(lon, lat, poly[0]!) && !poly.slice(1).some((h) => pointInRing(lon, lat, h))) return p.id;
    }
  }
  return null;
}

export default function MapCanvas({ state, lang, selected, onSelect }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [, setFrame] = useState(0);
  const redraw = () => setFrame((n) => n + 1);

  const fitView = (w: number, h: number): View => {
    const [x0, y0] = project(MAP.bbox.minLon, MAP.bbox.maxLat);
    const [x1, y1] = project(MAP.bbox.maxLon, MAP.bbox.minLat);
    const scale = Math.min(w / (x1 - x0), h / (y1 - y0)) * 0.98;
    return { scale, ox: (w - (x1 - x0) * scale) / 2 - x0 * scale, oy: (h - (y1 - y0) * scale) / 2 - y0 * scale };
  };

  useEffect(() => {
    const canvas = canvasRef.current!, wrap = wrapRef.current!;
    const dpr = window.devicePixelRatio || 1;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    if (!viewRef.current) viewRef.current = fitView(w, h);
    const view = viewRef.current;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Sea: aged parchment wash.
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#d9c9a3'); grad.addColorStop(1, '#c9b489');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    const toScreen = (lon: number, lat: number): [number, number] => {
      const [x, y] = project(lon, lat);
      return [x * view.scale + view.ox, y * view.scale + view.oy];
    };
    const trace = (ring: [number, number][]) => {
      ring.forEach(([lon, lat], i) => {
        const [x, y] = toScreen(lon, lat);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
    };
    // Provinces in faction colours.
    for (const p of MAP.provinces) {
      const owner = state.provinces[p.id]?.owner ?? '';
      const color = FACTION_BY_ID.get(owner)?.color ?? '#999';
      ctx.beginPath();
      for (const poly of p.polygons) for (const ring of poly) trace(ring);
      ctx.fillStyle = color + (p.id === selected ? 'ff' : 'c8');
      ctx.fill('evenodd');
      ctx.strokeStyle = p.id === selected ? '#2b1d0e' : 'rgba(43,29,14,0.55)';
      ctx.lineWidth = p.id === selected ? 2.2 : 0.8;
      ctx.stroke();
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
      const isCapital = FACTION_BY_ID.get(state.provinces[p.id]?.owner ?? '')?.capital === p.id;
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

  const toLonLat = (clientX: number, clientY: number): [number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const view = viewRef.current ?? fitView(rect.width, rect.height);
    const x = (clientX - rect.left - view.ox) / view.scale;
    const y = (clientY - rect.top - view.oy) / view.scale;
    return [x / COS, -y];
  };

  const hoverSeed = hover ? PROVINCE_BY_ID.get(hover.id) : undefined;
  const hoverOwner = hover ? FACTION_BY_ID.get(state.provinces[hover.id]?.owner ?? '') : undefined;

  return (
    <div ref={wrapRef} className="mapWrap" dir="ltr">
      <canvas
        ref={canvasRef}
        data-testid="map-canvas"
        onMouseDown={(e) => { dragRef.current = { x: e.clientX, y: e.clientY, moved: false }; }}
        onMouseMove={(e) => {
          const drag = dragRef.current;
          if (drag && viewRef.current) {
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
            viewRef.current.ox += dx; viewRef.current.oy += dy;
            drag.x = e.clientX; drag.y = e.clientY;
            redraw();
          }
          const [lon, lat] = toLonLat(e.clientX, e.clientY);
          const id = hitTest(lon, lat);
          const rect = wrapRef.current!.getBoundingClientRect();
          setHover(id ? { id, x: e.clientX - rect.left, y: e.clientY - rect.top } : null);
        }}
        onMouseUp={(e) => {
          const wasDrag = dragRef.current?.moved;
          dragRef.current = null;
          if (!wasDrag) {
            const [lon, lat] = toLonLat(e.clientX, e.clientY);
            onSelect(hitTest(lon, lat));
          }
        }}
        onMouseLeave={() => { dragRef.current = null; setHover(null); }}
        onWheel={(e) => {
          const view = viewRef.current;
          if (!view) return;
          const rect = canvasRef.current!.getBoundingClientRect();
          const mx = e.clientX - rect.left, my = e.clientY - rect.top;
          const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
          const next = Math.max(18, Math.min(320, view.scale * factor));
          const k = next / view.scale;
          view.ox = mx - (mx - view.ox) * k;
          view.oy = my - (my - view.oy) * k;
          view.scale = next;
          redraw();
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
