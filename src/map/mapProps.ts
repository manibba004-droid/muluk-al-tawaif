/**
 * Miniature isometric holdings & living war effects: alcazar/minaret,
 * qasba, harbor ship, northern castle, siege tents with amber embers,
 * and ETA tick markers along march paths.
 */
const INK = '#2b1d0e';
const GOLD = '#c9962e';

/** Whitewashed alcazar + mosque minaret for Andalusi capitals. */
export function drawAlcazar(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = INK; ctx.lineWidth = 1;
  // Isometric whitewashed walls.
  ctx.fillStyle = '#f6efdc';
  ctx.beginPath();
  ctx.moveTo(-13, 6); ctx.lineTo(0, 11); ctx.lineTo(13, 6); ctx.lineTo(13, -3);
  ctx.lineTo(0, 2); ctx.lineTo(-13, -3); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e6d9ba';
  ctx.beginPath();
  ctx.moveTo(-13, -3); ctx.lineTo(0, 2); ctx.lineTo(13, -3); ctx.lineTo(0, -8); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Dome.
  ctx.beginPath(); ctx.arc(-3, -7, 5.5, Math.PI, 0); ctx.closePath();
  ctx.fillStyle = '#2e6e4e'; ctx.fill(); ctx.stroke();
  // Minaret.
  ctx.fillStyle = '#f6efdc';
  ctx.fillRect(7, -20, 4.4, 17); ctx.strokeRect(7, -20, 4.4, 17);
  ctx.beginPath();
  ctx.moveTo(6, -20); ctx.lineTo(9.2, -27); ctx.lineTo(12.4, -20); ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** Stone qasba fortress for fortified provinces. */
export function drawQasbaProp(ctx: CanvasRenderingContext2D, x: number, y: number, fortification: number): void {
  const h = 10 + fortification * 1.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK; ctx.lineWidth = 1;
  ctx.fillStyle = '#cbb98f';
  ctx.beginPath();
  ctx.moveTo(-8, 5); ctx.lineTo(0, 9); ctx.lineTo(8, 5); ctx.lineTo(8, 5 - h);
  ctx.lineTo(0, 9 - h); ctx.lineTo(-8, 5 - h); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#b39d6e';
  for (let i = 0; i < 3; i++) ctx.fillRect(-8 + i * 5.6, 2 - h, 3.4, 3.4);
  ctx.fillStyle = INK;
  ctx.fillRect(-1.2, 0, 2.4, 5);
  ctx.restore();
}

/** Coastal harbor ship with lateen sails. */
export function drawHarborShip(ctx: CanvasRenderingContext2D, x: number, y: number, phase = 0): void {
  const bob = Math.sin(phase * 0.5) * 1.2;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-11, 3); ctx.quadraticCurveTo(0, 9, 12, 3); ctx.lineTo(9, 0); ctx.lineTo(-8, 0);
  ctx.closePath();
  ctx.fillStyle = '#7a4a28'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -14); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -14); ctx.lineTo(10, -2); ctx.lineTo(1, -2); ctx.closePath();
  ctx.fillStyle = '#f6efdc'; ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -12); ctx.lineTo(-8, -2); ctx.lineTo(-1, -2); ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** Miniature northern castle for AI Christian provinces. */
export function drawNorthernCastle(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK; ctx.lineWidth = 1;
  ctx.fillStyle = '#a89a82';
  ctx.fillRect(-9, -6, 18, 12); ctx.strokeRect(-9, -6, 18, 12);
  ctx.fillRect(-12, -13, 6, 19); ctx.strokeRect(-12, -13, 6, 19);
  ctx.fillRect(6, -13, 6, 19); ctx.strokeRect(6, -13, 6, 19);
  ctx.fillStyle = '#5d4a3a';
  for (const tx of [-12, 6]) {
    ctx.beginPath();
    ctx.moveTo(tx - 1, -13); ctx.lineTo(tx + 3, -20); ctx.lineTo(tx + 7, -13);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = INK;
  ctx.fillRect(-2, 0, 4, 6);
  ctx.restore();
}

/** Siege tents + animated amber fire/smoke embers. */
export function drawSiegeCamp(
  ctx: CanvasRenderingContext2D, x: number, y: number, phase = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  for (const [tx, ty, s] of [[-14, 8, 1], [12, 10, 0.85], [0, 14, 0.7]] as const) {
    ctx.beginPath();
    ctx.moveTo(tx - 7 * s, ty);
    ctx.lineTo(tx, ty - 9 * s);
    ctx.lineTo(tx + 7 * s, ty);
    ctx.closePath();
    ctx.fillStyle = '#e8dcc0'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tx - 2 * s, ty); ctx.lineTo(tx, ty - 5 * s); ctx.lineTo(tx + 2 * s, ty);
    ctx.closePath();
    ctx.fillStyle = '#7a3b2e'; ctx.fill();
  }
  // Embers rising deterministically from phase.
  for (let i = 0; i < 9; i++) {
    const t = ((phase * 0.14 + i * 0.37) % 1);
    const ex = Math.sin(i * 2.7 + phase * 0.3) * 10;
    const ey = -4 - t * 26;
    ctx.beginPath();
    ctx.arc(ex, ey, 2.2 - t * 1.4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(232,${140 - Math.round(t * 60)},40,${0.85 - t * 0.7})`;
    ctx.fill();
  }
  ctx.restore();
}

/** ETA tick markers along a march path (one per month of travel). */
export function drawEtaMarkers(
  ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], ticks: number,
): void {
  ctx.save();
  ctx.font = 'bold 8.5px Georgia, serif';
  ctx.textAlign = 'center';
  for (let i = 1; i <= ticks; i++) {
    const t = i / (ticks + 1);
    const x = from[0] + (to[0] - from[0]) * t;
    const y = from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * 12;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(248,240,218,0.92)'; ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(`${i}`, x, y + 2.8);
  }
  ctx.restore();
}
