/**
 * Procedural Andalusi heraldry: deterministic coats of arms seeded by
 * dynasty/faction id. Muslim realms: circular adarga shields and rayat
 * banners with geometric motifs; Christian kingdoms: heater shields.
 */
export interface CoaSpec {
  shape: 'adarga' | 'heater';
  field: string;
  charge: string;
  motif: 'star8' | 'crescent' | 'arch' | 'band' | 'castle' | 'lion' | 'bars' | 'cross';
  seed: number;
}

const MUSLIM_FIELDS = ['#2e6e4e', '#7a3b2e', '#1f4d5a', '#5d3a6e', '#8c6a1d', '#274156', '#6e2e3e'];
const CHRISTIAN_FIELDS = ['#8c2b1d', '#b8860b', '#274156', '#5d1f1f', '#3a5a2e'];
const CHARGES = ['#f3e5c3', '#c9962e', '#f8f4e8'];
const MUSLIM_MOTIFS: CoaSpec['motif'][] = ['star8', 'crescent', 'arch', 'band'];
const CHRISTIAN_MOTIFS: CoaSpec['motif'][] = ['castle', 'lion', 'bars', 'cross'];

function seedFrom(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic CoA spec for a faction/dynasty id. */
export function coaFor(id: string, muslim: boolean): CoaSpec {
  const seed = seedFrom(id);
  const fields = muslim ? MUSLIM_FIELDS : CHRISTIAN_FIELDS;
  const motifs = muslim ? MUSLIM_MOTIFS : CHRISTIAN_MOTIFS;
  return {
    shape: muslim ? 'adarga' : 'heater',
    field: fields[seed % fields.length]!,
    charge: CHARGES[(seed >>> 4) % CHARGES.length]!,
    motif: motifs[(seed >>> 8) % motifs.length]!,
    seed,
  };
}

function drawMotif(ctx: CanvasRenderingContext2D, spec: CoaSpec, r: number): void {
  ctx.fillStyle = spec.charge;
  ctx.strokeStyle = spec.charge;
  switch (spec.motif) {
    case 'star8': {
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2 - Math.PI / 2;
        const radius = i % 2 === 0 ? r * 0.62 : r * 0.3;
        const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'crescent': {
      ctx.beginPath(); ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.arc(r * 0.28, -r * 0.12, r * 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      break;
    }
    case 'arch': {
      ctx.lineWidth = r * 0.16;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, r * 0.55);
      ctx.lineTo(-r * 0.45, -r * 0.1);
      ctx.arc(0, -r * 0.1, r * 0.45, Math.PI, 0);
      ctx.lineTo(r * 0.45, r * 0.55);
      ctx.stroke();
      for (let i = 0; i < 5; i++) ctx.fillRect(-r * 0.55 + i * r * 0.26, -r * 0.72, r * 0.14, r * 0.18);
      break;
    }
    case 'band': {
      ctx.fillRect(-r, -r * 0.2, r * 2, r * 0.4);
      ctx.fillStyle = spec.field;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(-r * 0.6 + i * r * 0.4, 0, r * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'castle': {
      ctx.fillRect(-r * 0.5, -r * 0.1, r, r * 0.65);
      ctx.fillRect(-r * 0.5, -r * 0.45, r * 0.28, r * 0.4);
      ctx.fillRect(r * 0.22, -r * 0.45, r * 0.28, r * 0.4);
      ctx.fillRect(-r * 0.14, -r * 0.55, r * 0.28, r * 0.5);
      break;
    }
    case 'lion': {
      // Stylized rampant silhouette.
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, r * 0.6);
      ctx.quadraticCurveTo(-r * 0.55, 0, -r * 0.1, -r * 0.35);
      ctx.quadraticCurveTo(r * 0.15, -r * 0.7, r * 0.45, -r * 0.45);
      ctx.quadraticCurveTo(r * 0.2, -r * 0.1, r * 0.5, r * 0.15);
      ctx.quadraticCurveTo(r * 0.15, r * 0.25, r * 0.25, r * 0.6);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'bars': {
      for (let i = 0; i < 3; i++) ctx.fillRect(-r * 0.62 + i * r * 0.5, -r, r * 0.26, r * 2);
      break;
    }
    case 'cross': {
      ctx.fillRect(-r * 0.16, -r * 0.72, r * 0.32, r * 1.44);
      ctx.fillRect(-r * 0.62, -r * 0.2, r * 1.24, r * 0.32);
      break;
    }
  }
}

/** Draw a crisp CoA shield centered at (x,y) with radius r. */
export function drawCoa(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, spec: CoaSpec,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  if (spec.shape === 'adarga') {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
  } else {
    ctx.moveTo(-r * 0.85, -r * 0.9);
    ctx.lineTo(r * 0.85, -r * 0.9);
    ctx.lineTo(r * 0.85, r * 0.15);
    ctx.quadraticCurveTo(r * 0.85, r * 0.85, 0, r * 1.05);
    ctx.quadraticCurveTo(-r * 0.85, r * 0.85, -r * 0.85, r * 0.15);
    ctx.closePath();
  }
  ctx.fillStyle = spec.field;
  ctx.fill();
  ctx.save();
  ctx.clip();
  drawMotif(ctx, spec, r);
  ctx.restore();
  ctx.strokeStyle = '#c9962e';
  ctx.lineWidth = Math.max(1.2, r * 0.14);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(43,29,14,0.85)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}
