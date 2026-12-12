/**
 * Carved war-table framing for the zoomed-out parchment paper map:
 * dark cedar/walnut border, gilded brass marginalia rules, degree
 * tick-marks, illuminated corner ornaments. Alpha fades with zoom.
 */

/** Frame opacity: full at paper zoom, gone once terrain takes over. */
export function paperFrameAlpha(blend: number): number {
  return Math.max(0, Math.min(1, 1 - blend * 1.6));
}

export function drawPaperFrame(
  ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number,
): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const band = 26;
  // Carved cedar/walnut border with wood-grain streaks.
  const wood = ctx.createLinearGradient(0, 0, w, h);
  wood.addColorStop(0, '#3a2a1c');
  wood.addColorStop(0.5, '#2a1e12');
  wood.addColorStop(1, '#3d2c1c');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, w, band);
  ctx.fillRect(0, h - band, w, band);
  ctx.fillRect(0, 0, band, h);
  ctx.fillRect(w - band, 0, band, h);
  ctx.strokeStyle = 'rgba(120,88,52,0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const t = (i * 173) % Math.max(1, Math.floor(w));
    ctx.beginPath(); ctx.moveTo(t, 3); ctx.lineTo(t + 26, band - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(t, h - band + 4); ctx.lineTo(t + 26, h - 3); ctx.stroke();
  }
  // Double gilded brass marginalia rules.
  ctx.strokeStyle = '#c6a15b';
  ctx.lineWidth = 2;
  ctx.strokeRect(band - 5, band - 5, w - 2 * (band - 5), h - 2 * (band - 5));
  ctx.lineWidth = 1;
  ctx.strokeRect(band + 3, band + 3, w - 2 * (band + 3), h - 2 * (band + 3));
  // Degree tick-marks along the inner rule.
  ctx.fillStyle = '#c6a15b';
  for (let x = band + 24; x < w - band - 12; x += 48) {
    ctx.fillRect(x, band - 9, 1.6, 7);
    ctx.fillRect(x, h - band + 2, 1.6, 7);
  }
  for (let y = band + 24; y < h - band - 12; y += 48) {
    ctx.fillRect(band - 9, y, 7, 1.6);
    ctx.fillRect(w - band + 2, y, 7, 1.6);
  }
  // Illuminated corner ornaments: astrolabe rings + star.
  for (const [cx, cy] of [[band / 2, band / 2], [w - band / 2, band / 2],
    [band / 2, h - band / 2], [w - band / 2, h - band / 2]] as const) {
    ctx.strokeStyle = '#e8c766';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9); ctx.lineTo(cx, cy + 9);
    ctx.moveTo(cx - 9, cy); ctx.lineTo(cx + 9, cy);
    ctx.stroke();
  }
  ctx.restore();
}
