/**
 * Procedural vector icons & living map overlays in ink and gold:
 * alcazar capitals, qasba towers, port anchors, siege rings, heraldic
 * army banners, curved march arrows, strait crossing markers.
 */
const INK = '#2b1d0e';
const GOLD = '#c9962e';
const PARCHMENT = '#f3e5c3';

/** Stylized Andalusi domed alcazar with star emblem. */
export function drawCapitalIcon(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = PARCHMENT; ctx.strokeStyle = INK; ctx.lineWidth = 1.1;
  // Walls with crenellations.
  ctx.beginPath();
  ctx.rect(-8, 0, 16, 7);
  for (let i = 0; i < 4; i++) ctx.rect(-8 + i * 4.4, -2.4, 2.6, 2.6);
  ctx.fill(); ctx.stroke();
  // Dome.
  ctx.beginPath();
  ctx.arc(0, -1, 5.4, Math.PI, 0);
  ctx.quadraticCurveTo(0, -11, 0, -11);
  ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill(); ctx.stroke();
  // Finial star.
  ctx.fillStyle = INK;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? 2.6 : 1.1;
    const px = Math.cos(angle) * r, py = -12.5 + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** Crenellated qasba tower scaled by fortification level (1..10). */
export function drawQasbaIcon(
  ctx: CanvasRenderingContext2D, x: number, y: number, fortification: number,
): void {
  const h = 7 + fortification * 1.1;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(243,229,195,0.92)';
  ctx.strokeStyle = INK; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(-4, -h, 8, h);
  ctx.rect(-5, -h - 3, 3, 3); ctx.rect(-1.5, -h - 3, 3, 3); ctx.rect(2, -h - 3, 3, 3);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillRect(-1, -h + 3, 2, 3.4); // arrow slit
  ctx.restore();
}

/** Anchor + lateen sail for strait/coastal ports. */
export function drawPortIcon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK; ctx.fillStyle = PARCHMENT; ctx.lineWidth = 1.2;
  // Lateen sail.
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(7, 2); ctx.lineTo(-1, 2); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, 5); ctx.stroke();
  // Hull.
  ctx.beginPath();
  ctx.moveTo(-7, 4); ctx.quadraticCurveTo(0, 9, 8, 4); ctx.lineTo(6, 2); ctx.lineTo(-5, 2);
  ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** Crossed swords with radial garrison-food progress ring. */
export function drawSiegeIcon(
  ctx: CanvasRenderingContext2D, x: number, y: number, foodRatio: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  // Progress ring (food remaining).
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(43,29,14,0.35)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, foodRatio)));
  ctx.strokeStyle = '#8c2b1d'; ctx.stroke();
  // Crossed swords.
  ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * -6, -7); ctx.lineTo(dir * 6, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dir * 3.4, 3.4); ctx.lineTo(dir * 6.6, 6.6);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
  }
  ctx.restore();
}

/** Heraldic banner counter: strength, commander stars, supply dot. */
export function drawArmyBanner(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  opts: { strength: number; stars: number; supplied: boolean; player: boolean; besieging: boolean },
): void {
  ctx.save();
  ctx.translate(x, y);
  // Pole + pennant.
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-11, -12); ctx.lineTo(-11, 9); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-11, -12); ctx.lineTo(3, -9); ctx.lineTo(-11, -5); ctx.closePath();
  ctx.fillStyle = opts.player ? '#2e6e4e' : '#7a3b2e';
  ctx.fill(); ctx.stroke();
  // Shield counter.
  ctx.beginPath();
  ctx.moveTo(-9, -3); ctx.lineTo(11, -3); ctx.lineTo(11, 5);
  ctx.quadraticCurveTo(1, 13, -9, 5);
  ctx.closePath();
  ctx.fillStyle = opts.player ? INK : 'rgba(60,45,25,0.92)';
  ctx.fill();
  ctx.strokeStyle = opts.besieging ? '#8c2b1d' : GOLD;
  ctx.lineWidth = opts.besieging ? 2 : 1.2;
  ctx.stroke();
  ctx.fillStyle = PARCHMENT;
  ctx.font = 'bold 9px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(opts.strength / 100) / 10}k`, 1, 4.5);
  // Commander martial stars.
  ctx.fillStyle = GOLD;
  ctx.font = '7px Georgia, serif';
  if (opts.stars > 0) ctx.fillText('★'.repeat(Math.min(3, opts.stars)), 1, -4.5);
  // Supply dot.
  ctx.beginPath(); ctx.arc(12, -4, 3, 0, Math.PI * 2);
  ctx.fillStyle = opts.supplied ? '#3f7d4e' : '#c0392b';
  ctx.fill(); ctx.strokeStyle = PARCHMENT; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}

/** Curved dashed Bezier march arrow with arrowhead. */
export function drawMarchArrow(
  ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], phase = 0,
): void {
  const [ax, ay] = from, [bx, by] = to;
  const mx = (ax + bx) / 2, my = (ay + by) / 2;
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const cx = mx - (dy / len) * len * 0.18, cy = my + (dx / len) * len * 0.18;
  ctx.save();
  ctx.strokeStyle = 'rgba(140,43,29,0.9)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -phase;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(cx, cy, bx, by);
  ctx.stroke();
  ctx.setLineDash([]);
  const angle = Math.atan2(by - cy, bx - cx);
  ctx.fillStyle = 'rgba(140,43,29,0.95)';
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx - Math.cos(angle - 0.42) * 11, by - Math.sin(angle - 0.42) * 11);
  ctx.lineTo(bx - Math.cos(angle + 0.42) * 11, by - Math.sin(angle + 0.42) * 11);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** Animated dashed maritime crossing marker between strait hubs. */
export function drawStraitMarker(
  ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], phase = 0,
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(243,229,195,0.75)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = -phase;
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.lineTo(to[0], to[1]);
  ctx.stroke();
  ctx.restore();
}

/** Directional gold arrow for parias tribute flows. */
export function drawTributeArrow(
  ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], amount: number,
): void {
  const [ax, ay] = from, [bx, by] = to;
  const mx = (ax + bx) / 2, my = (ay + by) / 2 - 26;
  ctx.save();
  ctx.strokeStyle = 'rgba(201,150,46,0.92)';
  ctx.lineWidth = Math.max(1.6, Math.min(5, amount / 9));
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(mx, my, bx, by);
  ctx.stroke();
  const angle = Math.atan2(by - my, bx - mx);
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx - Math.cos(angle - 0.4) * 12, by - Math.sin(angle - 0.4) * 12);
  ctx.lineTo(bx - Math.cos(angle + 0.4) * 12, by - Math.sin(angle + 0.4) * 12);
  ctx.closePath(); ctx.fill();
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.fillText(`${amount}`, mx, my - 4);
  ctx.restore();
}
