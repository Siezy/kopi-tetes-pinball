// KOPI TETES — Indonesian coffee-themed pinball.
// Palette: espresso browns, crema cream, copper glow, bandung-pink accents.
// Core loop: plunger launch (hold space) -> flippers (left/right) -> bumpers,
// spinner & ramps score -> drain costs a bean (ball) -> high score persisted.

export const COLORS = {
  bgDeep: '#1a110a',
  bgWarm: '#2b1c11',
  tableWood: '#3b2415',
  tableWoodDark: '#2a170d',
  wallCopper: '#c07b3a',
  wallCopperHi: '#f0a95c',
  crema: '#f2e3c6',
  cremaDim: '#d9c39a',
  espresso: '#170c06',
  beanBrown: '#6b3f1f',
  latte: '#e8d5b0',
  bandung: '#e88fa4',   // strawberry-milk pink accent
  pandan: '#7fb069',    // green accent
  gula: '#e0a458',      // palm-sugar amber
  glow: 'rgba(240,169,92,',
  danger: '#c94f38',
};

export function drawTableFrame(ctx, W, H) {
  // deep wood gradient backdrop
  const g = ctx.createRadialGradient(W / 2, H * 0.35, 60, W / 2, H * 0.5, H * 0.85);
  g.addColorStop(0, COLORS.bgWarm);
  g.addColorStop(1, COLORS.bgDeep);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

export function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawDropShadow(ctx, fn, blur = 10, color = 'rgba(0,0,0,0.45)') {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  fn();
  ctx.restore();
}

export function drawCup(ctx, x, y, s, hitFlash = 0) {
  // little kopi tubruk cup bumper: cup body + crema swirl
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineWidth = 3;
  ctx.strokeStyle = hitFlash > 0 ? COLORS.crema : COLORS.wallCopperHi;
  ctx.fillStyle = hitFlash > 0 ? mix('#8a5a2a', COLORS.crema, hitFlash * 0.6) : '#5a3517';
  ctx.shadowColor = hitFlash > 0 ? 'rgba(240,169,92,0.9)' : 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = hitFlash > 0 ? 25 : 8;
  ctx.beginPath();
  ctx.moveTo(-13, -12);
  ctx.lineTo(13, -12);
  ctx.lineTo(9, 12);
  ctx.lineTo(-9, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // crema surface
  ctx.beginPath();
  ctx.ellipse(0, -8, 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = hitFlash > 0 ? '#fff6e3' : COLORS.crema;
  ctx.fill();
  ctx.restore();
}

export function drawBean(ctx, x, y, s, hitFlash = 0) {
  // coffee bean bumper: bean shape with center crease
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  ctx.scale(s, s);
  ctx.shadowColor = hitFlash > 0 ? 'rgba(232,143,164,0.9)' : 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = hitFlash > 0 ? 25 : 8;
  ctx.fillStyle = hitFlash > 0 ? mix('#6b3f1f', '#f7c9d4', hitFlash * 0.7) : COLORS.beanBrown;
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hitFlash > 0 ? COLORS.bandung : '#3d2210';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -8.5);
  ctx.quadraticCurveTo(3.5, 0, 0, 8.5);
  ctx.stroke();
  ctx.restore();
}

export function drawGula(ctx, x, y, s, hitFlash = 0) {
  // palm-sugar cone bumper: triangle with amber glow
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.shadowColor = hitFlash > 0 ? 'rgba(224,164,88,0.95)' : 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = hitFlash > 0 ? 25 : 8;
  ctx.fillStyle = hitFlash > 0 ? mix('#b97c33', '#ffe9b3', hitFlash * 0.7) : COLORS.gula;
  ctx.strokeStyle = '#7a5220';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(11, 10);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `rgb(${r},${g},${bl})`;
}

export function drawBall(ctx, x, y, r, trail) {
  // condensed-milk dribble trail
  for (let i = 0; i < trail.length; i++) {
    const p = trail[i];
    const a = (i / trail.length) * 0.35;
    ctx.fillStyle = `rgba(242,227,198,${a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * (0.25 + 0.6 * (i / trail.length)), 0, Math.PI * 2);
    ctx.fill();
  }
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
  g.addColorStop(0, '#fff8e8');
  g.addColorStop(0.55, COLORS.crema);
  g.addColorStop(1, '#b99b6b');
  ctx.shadowColor = 'rgba(240,169,92,0.55)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // glossy highlight
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y - r * 0.42, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

export function drawFlipper(ctx, x, y, angle, len, side) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 8;
  // copper arm
  const g = ctx.createLinearGradient(0, -9, 0, 9);
  g.addColorStop(0, COLORS.wallCopperHi);
  g.addColorStop(0.5, COLORS.wallCopper);
  g.addColorStop(1, '#7a4a1e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.quadraticCurveTo(len * 0.55, -10, len, -4);
  ctx.quadraticCurveTo(len, 0, len, 0);
  ctx.quadraticCurveTo(len, 4, len, 0);
  ctx.quadraticCurveTo(len * 0.55, 10, -4, 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3a2210';
  ctx.lineWidth = 2;
  ctx.stroke();
  // pivot cap
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.crema;
  ctx.beginPath();
  ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2210';
  ctx.stroke();
  ctx.restore();
}

export function drawSpinner(ctx, x, y, angle, flash) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = flash > 0 ? 'rgba(127,176,105,0.9)' : 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = flash > 0 ? 22 : 6;
  ctx.strokeStyle = flash > 0 ? '#b8e39f' : COLORS.pandan;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, 18);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  const a = angle;
  ctx.beginPath();
  ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
  ctx.lineTo(-Math.cos(a) * 16, -Math.sin(a) * 16);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(Math.cos(a + Math.PI / 2) * 16, Math.sin(a + Math.PI / 2) * 16);
  ctx.lineTo(-Math.cos(a + Math.PI / 2) * 16, -Math.sin(a + Math.PI / 2) * 16);
  ctx.stroke();
  ctx.fillStyle = COLORS.crema;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
