// KOPI TETES — physics + table definition.
// Pure module: table geometry (walls, arcs, slingshots, ramp lane), circle-wall
// collisions, flipper kinematics, plunger, spinner, drain. Render lives in draw.js.

import { COLORS } from './draw.js';

export const TABLE = (() => {
  // Logical playfield: 540 wide x 900 tall, drawn inside browser canvas.
  const W = 540, H = 900;
  const wall = 22;
  // Left/right walls inset so side gutters show wood
  const L = 58, R = W - 58; // inner playfield bounds
  const T = 26;
  const drainY = H - 6;
  const t = {
    W, H, L, R, T, wall,
    drainY,
    launchX: R - 20,          // plunger lane center (lane: R-40 .. R)
    launchLaneW: 40,
    ramp: { x: 190, y: 330, w: 160, h: 26 },  // raised ramp that catches ball into upper loop
    ramps: [],                // scoring ramp arcs (visual, scoring zones)
    spinner: { x: 300, y: 150, angle: 0, vel: 0, flash: 0, score: 150 },
    bumpers: [
      { x: 190, y: 250, kind: 'cup',  s: 1.5, r: 22, score: 500, flash: 0, pulse: 0 },
      { x: 300, y: 210, kind: 'bean', s: 1.6, r: 22, score: 300, flash: 0, pulse: 0 },
      { x: 380, y: 260, kind: 'gula', s: 1.5, r: 22, score: 400, flash: 0, pulse: 0 },
      { x: 150, y: 480, kind: 'bean', s: 1.4, r: 22, score: 300, flash: 0, pulse: 0 },
      { x: 300, y: 470, kind: 'cup',  s: 1.45, r: 22, score: 500, flash: 0, pulse: 0 },
      { x: 405, y: 520, kind: 'gula', s: 1.3, r: 22, score: 400, flash: 0, pulse: 0 },
    ],
    slingshots: [
      // each: two endpoints + outward normal; kick the ball when hit
      { x1: L + 6, y1: 560, x2: L + 44, y2: 640, nx: 0.83, ny: -0.55, flash: 0, score: 50 },
      { x2: R - 6, y1: 560, x1: R - 44, y2: 640, nx: -0.83, ny: -0.55, flash: 0, score: 50, flip: true },
    ],
    targets: [
      // drop-style bank: 3 pandan "cendol" targets, complete all for bonus
      { x: 96, y: 380, down: false, score: 800 },
      { x: 96, y: 440, down: false, score: 800 },
      { x: 96, y: 500, down: false, score: 800 },
    ],
    lights: [
      { x: 440, y: 420, on: false }, { x: 452, y: 470, on: false }, { x: 452, y: 520, on: false },
    ],
  };
  return t;
})();

export function makeBall() {
  return { x: TABLE.launchX, y: TABLE.H - 60, vx: 0, vy: 0, r: 13, inLane: true, dead: false };
}

// Segments forming the static geometry: {x1,y1,x2,y2} plus optional arc walls.
export function buildWalls() {
  const t = TABLE;
  const walls = [];
  const seg = (x1, y1, x2, y2) => walls.push({ x1, y1, x2, y2 });
  // top arc (semicircle over playfield)
  // playfield top arc from left wall top to right inner lane divider top
  walls.push({ arc: true, cx: (t.L + t.R - t.launchLaneW) / 2, cy: 300, r: (t.R - t.launchLaneW - t.L) / 2, a0: Math.PI, a1: 0, dir: -1 });
  // left wall
  seg(t.L, 300, t.L, t.drainY - 120);
  // right wall (inner, separating plunger lane)
  seg(t.R - t.launchLaneW, 300, t.R - t.launchLaneW, t.drainY - 120);
  // plunger lane outer wall
  seg(t.R, 300, t.R, t.drainY - 120);
  // lane top arc covering plunger lane too
  walls.push({ arc: true, cx: (t.L + t.R) / 2, cy: 300, r: (t.R - t.L) / 2, a0: Math.PI, a1: 2 * Math.PI, dir: -1 });
  // drain funnel walls (inward slanted)
  seg(t.L, t.drainY - 120, t.L + 96, t.drainY - 18);
  seg(t.R - t.launchLaneW, t.drainY - 120, t.R - t.launchLaneW - 96, t.drainY - 18);
  // plunger lane floor
  seg(t.R - t.launchLaneW, t.drainY - 18, t.R, t.drainY - 18);
  // lane gate: opening only at the very top of the lane; divider solid below
  seg(t.R - t.launchLaneW, 360, t.R - t.launchLaneW, t.drainY - 120); // lane divider (solid)
  // outlanes
  seg(t.L + 60, t.drainY - 60, t.L + 20, t.drainY - 10); // left outlane rail
  seg(t.R - t.launchLaneW - 60, t.drainY - 60, t.R - t.launchLaneW - 20, t.drainY - 10);
  return walls;
}

// Flipper: pivot point, rest angle, active angle, length, side.
export function makeFlippers() {
  const t = TABLE;
  const fy = t.drainY - 96;
  return [
    { px: t.L + 108, py: fy, len: 96, rest: 0.52, active: -0.62, side: 'L', ang: 0.52, av: 0 },
    { px: t.R - t.launchLaneW - 108, py: fy, len: 96, rest: Math.PI - 0.52, active: Math.PI + 0.62, side: 'R', ang: Math.PI - 0.52, av: 0 },
  ];
}

export function stepFlipper(f, pressed, dt) {
  const target = pressed ? f.active : f.rest;
  const speed = 22; // rad/s — fast snap
  const d = target - f.ang;
  const step = Math.sign(d) * Math.min(Math.abs(d), speed * dt);
  f.av = step / Math.max(dt, 1e-4);
  f.ang += step;
}

// Collide a circle with all static geometry. Returns impulse events.
export function collideStatics(ball, walls, dt, events) {
  const t = TABLE;
  // segment collisions
  for (const w of walls) {
    if (w.arc) {
      collideArc(ball, w, events);
      continue;
    }
    // closest point on segment
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
    const L2 = dx * dx + dy * dy;
    let u = ((ball.x - w.x1) * dx + (ball.y - w.y1) * dy) / L2;
    u = Math.max(0, Math.min(1, u));
    const px = w.x1 + u * dx, py = w.y1 + u * dy;
    const nx = ball.x - px, ny = ball.y - py;
    const d2 = nx * nx + ny * ny;
    if (d2 < ball.r * ball.r && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      const ux = nx / d, uy = ny / d;
      pushOut(ball, ux, uy, ball.r - d);
      bounce(ball, ux, uy, events, w);
    }
  }
  // bumpers
  for (const b of t.bumpers) {
    const dx = ball.x - b.x, dy = ball.y - b.y;
    const rr = ball.r + b.r;
    const d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      const ux = dx / d, uy = dy / d;
      pushOut(ball, ux, uy, rr - d);
      // bumper kick: fixed outward speed
      const kick = 560;
      ball.vx = ux * kick + (Math.random() - 0.5) * 40;
      ball.vy = uy * kick - 60;
      b.flash = 1; b.pulse = 1;
      events.push({ type: 'bumper', score: b.score, x: b.x, y: b.y - b.r });
    }
  }
  // slingshots
  for (const s of t.slingshots) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    const L2 = dx * dx + dy * dy;
    let u = ((ball.x - s.x1) * dx + (ball.y - s.y1) * dy) / L2;
    u = Math.max(0, Math.min(1, u));
    const px = s.x1 + u * dx, py = s.y1 + u * dy;
    const nx = ball.x - px, ny = ball.y - py;
    const d2 = nx * nx + ny * ny;
    if (d2 < (ball.r + 6) * (ball.r + 6) && d2 > 1e-6) {
      const d = Math.sqrt(d2) || 1;
      const ux = nx / d, uy = ny / d;
      pushOut(ball, ux, uy, ball.r + 6 - d);
      ball.vx += s.nx * 420; ball.vy += s.ny * 420;
      s.flash = 1;
      events.push({ type: 'sling', score: s.score, x: px, y: py });
    }
  }
  // left target bank (thin rectangles, deactivated when down)
  for (const tg of t.targets) {
    if (tg.down) continue;
    const hw = 9, hh = 20;
    if (Math.abs(ball.x - tg.x) < hw + ball.r && Math.abs(ball.y - tg.y) < hh + ball.r) {
      const ux = Math.sign(ball.x - tg.x) || 1, uy = Math.sign(ball.y - tg.y) || 0.2;
      const d = Math.hypot(ball.x - tg.x, ball.y - tg.y) || 1;
      pushOut(ball, ux / d, uy / d, 1);
      ball.vx = ux * 380; ball.vy = Math.min(ball.vy, uy * 380);
      tg.down = true;
      events.push({ type: 'target', score: tg.score, x: tg.x, y: tg.y });
      if (t.targets.every(x => x.down)) {
        events.push({ type: 'bank', score: 3000, x: tg.x, y: tg.y - 40 });
        setTimeout(() => t.targets.forEach(x => x.down = false), 1200);
      }
    }
  }
  // right lane lights (rollover lanes): pass through scores when lit toggles
  for (const li of t.lights) {
    if (!li.on && Math.abs(ball.x - li.x) < 26 && Math.abs(ball.y - li.y) < 26) {
      li.on = true;
      events.push({ type: 'light', score: 200, x: li.x, y: li.y });
      if (t.lights.every(x => x.on)) {
        events.push({ type: 'lanes', score: 1500, x: li.x, y: li.y - 30 });
        setTimeout(() => t.lights.forEach(x => x.on = false), 900);
      }
    }
  }
}

function collideArc(ball, w, events) {
  const dx = ball.x - w.cx, dy = ball.y - w.cy;
  const d = Math.hypot(dx, dy) || 1;
  if (w.dir < 0) {
    // inner boundary: ball must stay inside r - ball.r... only bounce if beyond
    if (d > w.r - ball.r && d < w.r + ball.r + 40) {
      // only if outside circle
      if (d >= w.r - ball.r) {
        const ux = dx / d, uy = dy / d;
        // push back inside
        pushOut(ball, -ux, -uy, d - (w.r - ball.r));
        bounce(ball, -ux, -uy, events, w);
      }
    }
  }
}

function pushOut(ball, ux, uy, amt) {
  ball.x += ux * amt;
  ball.y += uy * amt;
}

function bounce(ball, ux, uy, events, src) {
  const vn = ball.vx * ux + ball.vy * uy;
  if (vn < 0) {
    const REST = 0.82;
    ball.vx -= (1 + REST) * vn * ux;
    ball.vy -= (1 + REST) * vn * uy;
    events.push({ type: 'wall' });
  }
}

// Flipper-ball collision: treat flipper as capsule from pivot along angle.
export function collideFlipper(ball, f, events) {
  const dx = Math.cos(f.ang), dy = Math.sin(f.ang);
  const tipx = f.px + dx * f.len, tipy = f.py + dy * f.len;
  // closest point on segment pivot->tip
  const sx = tipx - f.px, sy = tipy - f.py;
  const L2 = sx * sx + sy * sy;
  let u = ((ball.x - f.px) * sx + (ball.y - f.py) * sy) / L2;
  u = Math.max(0, Math.min(1, u));
  const px = f.px + u * sx, py = f.py + u * sy;
  const nx = ball.x - px, ny = ball.y - py;
  const d2 = nx * nx + ny * ny;
  const rr = ball.r + 9;
  if (d2 < rr * rr && d2 > 1e-6) {
    const d = Math.sqrt(d2);
    const ux = nx / d, uy = ny / d;
    pushOut(ball, ux, uy, rr - d);
    // surface velocity from rotation
    const surf = f.av * u * f.len;
    const svx = -dy * surf, svy = dx * surf;
    const relvx = ball.vx - svx, relvy = ball.vy - svy;
    const vn = relvx * ux + relvy * uy;
    if (vn < 0) {
      ball.vx -= 1.65 * vn * ux + svx * 0.4;
      ball.vy -= 1.65 * vn * uy + svy * 0.4;
      if (Math.abs(f.av) > 4) events.push({ type: 'flip', score: 5, x: px, y: py });
      events.push({ type: 'wall' });
    }
  }
}

export function stepPhysics(ball, flippers, keys, dt, events) {
  const t = TABLE;
  // gravity scaled
  const G = 1500;
  if (ball.inLane) {
    // plunger: hold space to charge
    if (keys.charge > 0) {
      keys.charge = Math.min(keys.charge + dt * 1.6, 1);
    }
    ball.x = t.launchX;
    ball.y = Math.min(ball.y, t.drainY - 22);
    if (keys.launched) {
      const power = 700 + keys.charge * 750;
      ball.vy = -power;
      ball.inLane = false;
      keys.launched = false;
      events.push({ type: 'launch' });
    }
    return;
  }
  ball.vy += G * dt;
  // ramp: while over ramp zone, ball rides up along a curved path (fake but scores)
  ball.vx *= (1 - 0.06 * dt);
  ball.vy *= (1 - 0.02 * dt);
  // max speed clamp
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > 1300) { ball.vx *= 1300 / sp; ball.vy *= 1300 / sp; }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
}
