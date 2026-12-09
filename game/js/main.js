// KOPI TETES — main loop, rendering, input, game state.
import {
  COLORS, drawTableFrame, roundRectPath, drawCup, drawBean, drawGula,
  drawBall, drawFlipper, drawSpinner, mix,
} from './draw.js';
import {
  TABLE, makeBall, buildWalls, makeFlippers, stepFlipper, stepPhysics,
  collideStatics, collideFlipper,
} from './physics.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.querySelector('#status');

let W = 0, H = 0, DPR = 1, scale = 1, offX = 0, offY = 0;

function resize() {
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * devicePixelRatio; canvas.height = H * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  // fit 540x900 table centered
  scale = Math.min(W / (TABLE.W + 60), H / (TABLE.H + 20));
  offX = (W - TABLE.W * scale) / 2;
  offY = (H - TABLE.H * scale) / 2;
}
addEventListener('resize', resize);

// ---------- state ----------
const STATE = { TITLE: 0, PLAY: 1, GAMEOVER: 2, DRAIN: 3 };
let state = 'title';
let score = 0, balls = 3, highScore = 0, combo = 0, comboTimer = 0;
let bestBall = 0;
try {
  const s = sessionStorage.getItem('kopitetes_high');
  if (s) highScore = parseInt(s) || 0;
} catch (e) { /* in-memory fallback */ }

const keys = { left: false, right: false, charge: 0, launched: false, holdSpace: false };
const events = [];
let walls = buildWalls();
const flippers = makeFlippers();
let ball = makeBall();
let ballsLeft = 3;
let titleT = 0;
let shakeT = 0, shakeMag = 0;
let scorePops = [];   // {x,y,text,life,color}
let dripParticles = [];
let msgFlash = null, msgTimer = 0;
let drainTimer = 0;
let launchChargeVis = 0;
const trail = [];
let last = performance.now();
let gameOverAt = 0;

// ---------- audio (tiny WebAudio blips, no assets) ----------
let AC = null;
function beep(freq, dur = 0.08, type = 'square', vol = 0.06, slide = 0) {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.12, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.frequency.exponentialRampToValueAtTime(freq * 0.8, AC.currentTime + dur);
    o.connect(g).connect(AC.destination);
    o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* silent */ }
}
function chirp(f1, f2, dur = 0.12) {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(f1, AC.currentTime);
    o.frequency.exponentialRampToValueAtTime(f2, AC.currentTime + dur);
    g.gain.setValueAtTime(0.14, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination);
    o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* silent */ }
}

// ---------- input ----------
const keyLeft = () => keys.left;
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'Space') {
    e.preventDefault();
    if (state === 'title') startGame();
    else if (state === 'gameover' && performance.now() - gameOverAt > 800) startGame();
    else if (ball.inLane && state === 'play') keys.charge = 0.001;
  }
});
addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'Space') {
    if (state === 'play' && ball.inLane && keys.charge > 0) {
      keys.launched = true;
      chirp(220, 520, 0.2);
    }
  }
});
canvas.addEventListener('mousedown', (e) => {
  if (state === 'title') startGame();
  else if (state === 'gameover' && performance.now() - gameOverAt > 800) startGame();
  else if (ball.inLane) { keys.charge = 0.001; }
});
canvas.addEventListener('mouseup', () => {
  if (state === 'play' && ball.inLane && keys.charge > 0) { keys.launched = true; chirp(220, 520, 0.2); }
});

function startGame() {
  score = 0; balls = 3;
  state = 'play';
  resetBall();
  TABLE.targets.forEach(t => t.down = false);
  TABLE.lights.forEach(l => l.on = false);
  msg('SEDUH! — SELAMAT MAIN', COLORS.crema);
  chirp(300, 600, 0.25);
}
function resetBall() {
  ball = makeBall();
  keys.charge = 0; keys.launched = false;
  trail.length = 0;
}
function msg(text, color) { msgFlash = { text, color }; msgTimer = 2.2; }

function addScore(n, x, y, color = COLORS.crema) {
  score += n;
  if (x !== undefined) scorePops.push({ x, y, text: n.toLocaleString('en-US'), life: 1, color });
  if (score > highScore) { highScore = score; try { sessionStorage.setItem('kopitetes_high', String(highScore)); } catch (e) {} }
}

function handleEvents(evs) {
  for (const ev of evs) {
    switch (ev.type) {
      case 'bumper': addScore(ev.score, ev.x, ev.y, COLORS.bandung); chirp(520 + Math.random() * 200, 900, 0.1); break;
      case 'sling': addScore(ev.score, ev.x, ev.y, COLORS.gula); chirp(700, 300, 0.08); break;
      case 'target': addScore(ev.score, ev.x, ev.y, COLORS.pandan); chirp(880, 1400, 0.12); break;
      case 'bank': addScore(ev.score, ev.x, ev.y, '#fff'); msg('CENDOL COMPLETE! +3000', COLORS.pandan); chirp(600, 1800, 0.4); break;
      case 'light': addScore(ev.score, ev.x, ev.y, COLORS.gula); chirp(990, 1500, 0.07); break;
      case 'lanes': addScore(ev.score, ev.x, ev.y, '#fff'); msg('KOPI LANES! +1500', COLORS.gula); chirp(500, 1600, 0.3); break;
      case 'spinner': addScore(ev.score, ev.x, ev.y, COLORS.pandan); chirp(1200, 1600, 0.05); break;
      case 'ramp': addScore(ev.score, ev.x, ev.y, COLORS.bandung); break;
      case 'launch': msg('TIING!', COLORS.crema); break;
    }
  }
}

// ---------- update ----------
function update(dt) {
  const t = TABLE;
  if (state !== 'play') return;
  stepFlipper(flippers[0], keys.left, dt);
  stepFlipper(flippers[1], keys.right, dt);

  const evs = [];
  stepPhysics(ball, flippers, keys, dt, evs);

  if (!ball.inLane) {
    // substepped physics: integrate + collide together for stability
    const SUB = 4;
    const sdt = dt / SUB;
    for (let i = 0; i < SUB; i++) {
      ball.vy += 1500 * sdt;
      const sp0 = Math.hypot(ball.vx, ball.vy);
      if (sp0 > 1300) { ball.vx *= 1300 / sp0; ball.vy *= 1300 / sp0; }
      ball.x += ball.vx * sdt;
      ball.y += ball.vy * sdt;
      collideStatics(ball, walls, sdt, evs);
      for (const f of flippers) collideFlipper(ball, f, evs);
    }
    // spinner: ball passing near spinner center spins & scores
    const sp = t.spinner;
    const dsx = ball.x - sp.x, dsy = ball.y - sp.y;
    if (Math.hypot(dsx, dsy) < 40 && Math.abs(ball.vy) > 120) {
      sp.vel = Math.max(sp.vel, Math.abs(ball.vx + ball.vy) * 0.09);
      if (sp.flash <= 0) { evs.push({ type: 'spinner', score: sp.score, x: sp.x, y: sp.y }); sp.flash = 1; }
    }
    // ramp zone: ball entering ramp rect from below gets flung along top loop (scores repeatedly)
    const rp = t.ramp;
    if (ball.vy < -260 && ball.x > rp.x && ball.x < rp.x + rp.w && Math.abs(ball.y - (rp.y + rp.h)) < 30 && !ball.onRamp) {
      ball.onRamp = true;
      evs.push({ type: 'ramp', score: 1000, x: ball.x, y: ball.y });
      msg('DIATAS RAMP! +1000', COLORS.bandung);
      // fling along the top arc
      ball.vx = -420; ball.vy = -420;
    }
    if (ball.onRamp && ball.vy > 0 && ball.y > rp.y + 80) ball.onRamp = false;

    // drain
    if (ball.y > t.drainY + 30) {
      balls--;
      if (balls <= 0) {
        state = 'gameover'; gameOverAt = performance.now();
      } else {
        state = 'drain'; drainTimer = 1.1;
      }
      chirp(300, 60, 0.5);
    }
  }
  handleEvents(evs);

  if (state === 'drain') {
    drainTimer -= dt;
    if (drainTimer <= 0) { state = 'play'; resetBall(); msg('BEAN ' + (4 - balls), COLORS.crema); }
  }

  // ambient timers
  for (const b of t.bumpers) { b.flash = Math.max(0, b.flash - dt * 3); b.pulse = Math.max(0, b.pulse - dt * 2); }
  for (const s of t.slingshots) s.flash = Math.max(0, s.flash - dt * 3);
  t.spinner.angle += t.spinner.vel * dt; t.spinner.vel *= (1 - dt * 2.5);
  t.spinner.flash = Math.max(0, t.spinner.flash - dt * 3);
  for (let i = scorePops.length - 1; i >= 0; i--) {
    scorePops[i].life -= dt; scorePops[i].y -= 40 * dt;
    if (scorePops[i].life <= 0) scorePops.splice(i, 1);
  }
  if (msgTimer > 0) msgTimer -= dt;
  // trail
  trail.push({ x: ball.x, y: ball.y });
  if (trail.length > 14) trail.shift();
}

// ---------- render ----------
function render() {
  const t = TABLE;
  ctx.clearRect(0, 0, W, H);
  drawTableFrame(ctx, W, H);
  ctx.save();
  ctx.translate(offX, offY);
  ctx.scale(scale, scale);

  // playfield wood
  const g = ctx.createLinearGradient(t.L, 0, t.R, 0);
  g.addColorStop(0, '#40291619');
  ctx.fillStyle = 'rgba(59,36,21,0.85)';
  roundRectPath(ctx, t.L - 14, t.T, (t.R - t.L) + 28, t.H - 40, 18);
  ctx.fill();

  // ==== title screen ====
  if (state === 'title') { drawTitle(); ctx.restore(); return; }

  // walls (copper glow)
  ctx.save();
  ctx.shadowColor = 'rgba(240,169,92,0.35)';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = COLORS.wallCopper;
  ctx.lineWidth = t.wall - 6;
  ctx.lineCap = 'round';
  for (const w of walls) {
    if (w.arc) {
      ctx.beginPath();
      ctx.arc(w.cx, w.cy, w.r, w.a0, w.a1);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // apron + drain arrows
  ctx.fillStyle = COLORS.espresso;
  roundRectPath(ctx, t.L + 20, t.drainY - 18, (t.R - t.launchLaneW) - (t.L + 20) + 40, 40, 10);
  ctx.fill();
  ctx.fillStyle = COLORS.danger;
  ctx.font = 'bold 22px Georgia';
  ctx.textAlign = 'center';
  ctx.fillText('▼ DRAIN ▼', (t.L + t.R) / 2, t.drainY + 6);

  // slingshots (visual triangles above the kick lines)
  for (const s of t.slingshots) {
    const cxm = (s.x1 + s.x2) / 2, cym = (s.y1 + s.y2) / 2;
    ctx.save();
    ctx.shadowColor = s.flash > 0 ? 'rgba(224,164,88,0.9)' : 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = s.flash > 0 ? 22 : 6;
    ctx.fillStyle = s.flash > 0 ? mix('#8a5a2a', '#ffe9b3', s.flash * 0.7) : '#8a5a2a';
    ctx.strokeStyle = COLORS.wallCopperHi;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.lineTo(cxm + s.nx * 26, cym + s.ny * 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // flippers
  drawFlipper(ctx, flippers[0].px, flippers[0].py, flippers[0].ang, flippers[0].len);
  drawFlipper(ctx, flippers[1].px, flippers[1].py, flippers[1].ang, flippers[1].len);

  // decorative latte-art rosetta, faint etching mid-table
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = COLORS.crema;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const lx = 240, ly = 620;
  ctx.beginPath();
  ctx.moveTo(lx, ly - 70);
  ctx.quadraticCurveTo(lx + 60, ly - 20, lx, ly + 60);
  ctx.quadraticCurveTo(lx - 60, ly - 20, lx, ly - 70);
  ctx.stroke();
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(lx, ly + i * 18 - 8);
    ctx.quadraticCurveTo(lx + 34, ly + i * 18 - 20, lx + 44, ly + i * 18 - 4);
    ctx.quadraticCurveTo(lx + 20, ly + i * 18 + 8, lx, ly + i * 18 + 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(lx, ly + i * 18 - 8);
    ctx.quadraticCurveTo(lx - 34, ly + i * 18 - 20, lx - 44, ly + i * 18 - 4);
    ctx.quadraticCurveTo(lx - 20, ly + i * 18 + 8, lx, ly + i * 18 + 6);
    ctx.stroke();
  }
  ctx.restore();

  // ramp visual: glowing arch
  ctx.save();
  ctx.strokeStyle = 'rgba(232,143,164,0.85)';
  ctx.lineWidth = 10;
  ctx.shadowColor = 'rgba(232,143,164,0.7)'; ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc((t.L + t.R) / 2, 300, (t.R - t.launchLaneW - t.L) / 2 - 6, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = COLORS.crema;
  ctx.font = 'bold 17px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('↺ RAMP', t.ramp.x + t.ramp.w / 2, t.ramp.y - 8);

  // spinner
  drawSpinner(ctx, t.spinner.x, t.spinner.y, t.spinner.angle, t.spinner.flash);

  // bumpers
  for (const b of t.bumpers) {
    if (b.kind === 'cup') drawCup(ctx, b.x, b.y, b.s, b.flash);
    else if (b.kind === 'bean') drawBean(ctx, b.x, b.y, b.s, b.flash);
    else drawGula(ctx, b.x, b.y, b.s, b.flash);
    // score label
    ctx.fillStyle = `rgba(242,227,198,${0.5 + b.flash * 0.5})`;
    ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(b.score, b.x, b.y + b.r + 16);
  }

  // left target bank (cendol strips)
  for (const tg of t.targets) {
    ctx.save();
    if (tg.down) ctx.globalAlpha = 0.25;
    ctx.fillStyle = COLORS.pandan;
    roundRectPath(ctx, tg.x - 9, tg.y - 20, 18, 40, 5);
    ctx.fill();
    ctx.strokeStyle = '#4a7a38'; ctx.lineWidth = 2; ctx.stroke();
    // wavy cendol texture
    ctx.strokeStyle = '#2d4a22';
    ctx.beginPath();
    for (let i = -14; i <= 14; i += 8) { ctx.moveTo(tg.x - 6, tg.y + i); ctx.lineTo(tg.x + 6, tg.y + i + 3); }
    ctx.stroke();
    ctx.restore();
  }

  // right lane lights
  t.lights.forEach((li, i) => {
    ctx.beginPath(); ctx.arc(li.x, li.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = li.on ? '#ffe9a8' : 'rgba(107,63,31,0.9)';
    ctx.shadowColor = li.on ? 'rgba(240,169,92,0.9)' : 'transparent';
    ctx.shadowBlur = li.on ? 20 : 0;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = COLORS.cremaDim; ctx.lineWidth = 2; ctx.stroke();
  });

  // plunger lane visual
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(t.R - t.launchLaneW, 300, t.launchLaneW, t.drainY - 300);
  ctx.strokeStyle = 'rgba(192,123,58,0.4)'; ctx.lineWidth = 2;
  ctx.strokeRect(t.R - t.launchLaneW, 300, t.launchLaneW, t.drainY - 300);

  // plunger
  if (ball.inLane) {
    const ch = keys.charge;
    ctx.fillStyle = `rgba(201,79,56,${0.4 + ch * 0.6})`;
    const py = t.drainY - 20 - ch * 60;
    ctx.fillRect(t.launchX - 14, py, 28, 18);
    ctx.fillStyle = COLORS.crema;
    ctx.font = 'bold 12px Georgia'; ctx.textAlign = 'center';
    if (ch > 0) ctx.fillText(Math.round(ch * 100) + '%', t.launchX, py - 6);
    else ctx.fillText('HOLD SPACE', t.launchX - 2, t.drainY - 50);
  }

  // ball
  if (state !== 'gameover') drawBall(ctx, ball.x, ball.y, ball.r, trail);

  // score popups
  for (const p of scorePops) {
    ctx.globalAlpha = Math.min(1, p.life);
    ctx.fillStyle = p.color;
    ctx.font = 'bold 22px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('+' + p.text, p.x, p.y - (1 - p.life) * 40);
  }
  ctx.globalAlpha = 1;

  // message flash
  if (msgTimer > 0) {
    ctx.globalAlpha = Math.min(1, msgTimer);
    ctx.fillStyle = msgFlash.color;
    ctx.font = 'bold 30px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(msgFlash.text, t.W / 2, 120);
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  function drawHUD() {
    // top HUD — drawn in screen space, above the table
    ctx.save();
    ctx.fillStyle = COLORS.crema;
    ctx.font = 'bold 26px Georgia'; ctx.textAlign = 'left';
    ctx.fillText('SCORE ' + score.toLocaleString('en-US'), 24, 34);
    ctx.textAlign = 'right';
    ctx.font = 'bold 20px Georgia';
    ctx.fillStyle = COLORS.bandung;
    ctx.fillText('HIGH ' + highScore.toLocaleString('en-US'), W - 24, 34);
    // bean icons for remaining balls
    for (let i = 0; i < balls; i++) {
      drawBean(ctx, 40 + i * 34, 78, 0.9);
    }
    ctx.restore();
  }
  drawHUD();

if (state === 'title') drawTitle();
if (state === 'gameover') drawGameOver();
}

function drawTitle() {
  const t = TABLE;
  ctx.fillStyle = 'rgba(23,16,10,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  // cup logo (drawn as playfield art, not overlapping title text)
  drawCup(ctx, t.W / 2, 380, 3.2);
  ctx.fillStyle = COLORS.crema;
  ctx.font = 'bold 84px Georgia';
  ctx.fillText('KOPI TETES', t.W / 2, 230);
  ctx.font = 'italic 22px Georgia';
  ctx.fillStyle = COLORS.gula;
  ctx.fillText('— Indonesian Coffee Pinball —', t.W / 2, 268);
  // steam above cup
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = 'rgba(242,227,198,0.25)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    const bx = t.W / 2 + (i - 1) * 60;
    ctx.moveTo(bx, 330);
    ctx.quadraticCurveTo(bx + 18, 300, bx, 275);
    ctx.stroke();
  }
  ctx.font = '18px Georgia';
  ctx.fillStyle = COLORS.cremaDim;
  ctx.fillText('SPACE hold & release: launch', t.W / 2, 640);
  ctx.fillText('← → or A D: flippers', t.W / 2, 668);
  ctx.fillStyle = COLORS.bandung;
  ctx.font = 'bold 22px Georgia';
  ctx.fillText('PRESS SPACE TO SEDUH', t.W / 2, 720);
  if (highScore > 0) {
    ctx.fillStyle = COLORS.cremaDim; ctx.font = '16px Georgia';
    ctx.fillText('HIGH SCORE ' + highScore.toLocaleString('en-US'), t.W / 2, 760);
  }
}

function drawGameOver() {
  ctx.fillStyle = 'rgba(23,16,10,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.crema;
  ctx.font = 'bold 52px Georgia';
  ctx.fillText('GAME OVER', W / 2, H / 2 - 60);
  ctx.font = 'bold 30px Georgia';
  ctx.fillStyle = COLORS.gula;
  ctx.fillText('SCORE ' + score.toLocaleString('en-US'), W / 2, H / 2 + 6);
  ctx.font = '22px Georgia';
  ctx.fillStyle = score >= highScore ? COLORS.bandung : COLORS.cremaDim;
  if (score >= highScore && score > 0) ctx.fillText('★ NEW HIGH SCORE ★', W / 2, H / 2 + 48);
  ctx.fillStyle = COLORS.cremaDim;
  ctx.font = '18px Georgia';
  ctx.fillText('press SPACE to brew again', W / 2, H / 2 + 60);
}

// ---------- boot ----------
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
resize();
requestAnimationFrame(frame);
