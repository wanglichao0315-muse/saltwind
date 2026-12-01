// Combat: broadsides with a drawn arc. While the player holds the mouse,
// the guns lay along a dotted parabola to the splash point; on release the
// whole side speaks at once. Balls fly with height — the shadow parts from
// the ball as it climbs — then fall as splashes, hits or hungry misses.

import { normAngle } from './wind.js';
import { sfx } from './audio.js';

export const BALL_GRAVITY = 260;   // world units / s^2 of the height illusion
const BALL_SPEED = 330;

export function broadsideCount(ship, side) {
  return Math.max(1, Math.floor(ship.guns / 2));
}

// The shot the guns are laying: origin, direction and range to the target.
export function layGuns(ship, tx, ty) {
  const side = ship.broadsideSide(tx, ty);
  const perp = ship.heading + side * Math.PI / 2;
  const ox = ship.x + Math.cos(perp) * 14, oy = ship.y + Math.sin(perp) * 14;
  const dx = tx - ox, dy = ty - oy;
  const range = Math.max(70, Math.min(330, Math.hypot(dx, dy)));
  const dir = Math.atan2(dy, dx);
  return { side, ox, oy, dir, range };
}

// Where a ball of the broadside lands after its flight, for the arc preview.
export function arcPoints(lay, n = 22) {
  const flight = lay.range / BALL_SPEED;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * flight;
    const d = BALL_SPEED * t;
    const h = heightAt(t, flight);
    pts.push({ x: lay.ox + Math.cos(lay.dir) * d, y: lay.oy + Math.sin(lay.dir) * d, h });
  }
  return pts;
}

function heightAt(t, flight) {
  // Parabola peaking mid-flight; the arc's drawn height on the water.
  const peak = BALL_GRAVITY * flight * flight / 8;
  return Math.max(0, peak * (1 - Math.pow((t - flight / 2) / (flight / 2), 2)));
}

export function drawAimArc(ctx, lay, cam) {
  const pts = arcPoints(lay);
  ctx.save();
  ctx.strokeStyle = 'rgba(70, 40, 20, 0.85)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([2, 9]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const sx = p.x - cam.x, sy = p.y - cam.y - p.h * 0.55;
    i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  // The splash mark where the broadside will fall.
  const end = pts[pts.length - 1];
  ctx.strokeStyle = 'rgba(160, 40, 30, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(end.x - cam.x, end.y - cam.y, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(end.x - cam.x - 8, end.y - cam.y); ctx.lineTo(end.x - cam.x + 8, end.y - cam.y);
  ctx.moveTo(end.x - cam.x, end.y - cam.y - 8); ctx.lineTo(end.x - cam.x, end.y - cam.y + 8);
  ctx.stroke();
  ctx.restore();
}

export function fireBroadside(G, ship, tx, ty, spread = 0.05) {
  if (ship.reload > 0 || !ship.alive) return false;
  const lay = layGuns(ship, tx, ty);
  const n = broadsideCount(ship, lay.side);
  const flight = lay.range / BALL_SPEED;
  for (let i = 0; i < n; i++) {
    const jitter = (Math.random() - 0.5) * spread * 2;
    const rJitter = lay.range * (1 + (Math.random() - 0.5) * 0.09);
    G.balls.push({
      x: lay.ox, y: lay.oy, dir: lay.dir + jitter,
      range: rJitter, flight: rJitter / BALL_SPEED, t: 0,
      from: ship, side: lay.side,
    });
  }
  ship.reload = ship.reloadTime * (ship.crew >= 10 ? 1 : 1.45); // short-handed guns load slow
  G.smokes.push({ x: lay.ox, y: lay.oy, r: 7, a: 0.75, vx: Math.cos(lay.dir) * 26, vy: Math.sin(lay.dir) * 26 });
  sfx.boom(ship.kind === 'frigate');
  return true;
}

export function poseBall(b) {
  if (b.x0 === undefined) { b.x0 = b.x; b.y0 = b.y; }
  const d = BALL_SPEED * Math.min(b.t, b.flight);
  b.x = b.x0 + Math.cos(b.dir) * d;
  b.y = b.y0 + Math.sin(b.dir) * d;
  b.h = heightAt(b.t, b.flight);
}

export function stepBalls(G, dt) {
  const landed = [];
  for (const b of G.balls) {
    b.t += dt;
    poseBall(b);
    if (b.t >= b.flight) landed.push(b);
  }
  G.balls = G.balls.filter(b => b.t < b.flight);
  for (const b of landed) landBall(G, b);
}

function landBall(G, b) {
  const lx = b.x0 + Math.cos(b.dir) * b.range;
  const ly = b.y0 + Math.sin(b.dir) * b.range;
  const targets = b.from === G.player ? G.enemies : [G.player];
  let hitShip = null;
  for (const s of targets) {
    if (!s.alive) continue;
    if (Math.hypot(s.x - lx, s.y - ly) < 30) { hitShip = s; break; }
  }
  if (hitShip) {
    const dmg = 5 + Math.random() * 5;
    hitShip.hull -= dmg;
    G.splashes.push({ x: lx, y: ly, r: 4, a: 0.9, wood: true });
    G.smokes.push({ x: lx, y: ly, r: 9, a: 0.6, vx: 4, vy: -7 });
    sfx.hit();
    if (hitShip.hull <= 0 && hitShip.sinkT < 0) {
      hitShip.sinkT = 0;
      if (hitShip === G.player) G.onPlayerSunk();
      else G.onEnemySunk(hitShip);
    } else if (hitShip.kind === 'merchant' && hitShip.hull < 32 && !hitShip.struck) {
      hitShip.struck = true;   // colours struck: she is yours to plunder
      G.onSurrender(hitShip);
    }
  } else {
    G.splashes.push({ x: lx, y: ly, r: 3, a: 0.85, wood: false });
    sfx.splash();
  }
}

export function drawBalls(ctx, G, cam) {
  for (const b of G.balls) {
    const x = b.x - cam.x, y = b.y - cam.y;
    // Shadow on the water, parting from the ball as it climbs.
    ctx.fillStyle = 'rgba(60, 50, 30, 0.35)';
    ctx.beginPath(); ctx.ellipse(x, y, 4.4, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d1a16';
    ctx.beginPath(); ctx.arc(x, y - (b.h ?? 0) * 0.55, 3.6, 0, Math.PI * 2); ctx.fill();
  }
}

export function stepEffects(G, dt) {
  for (const s of G.splashes) { s.r += dt * 26; s.a -= dt * 1.5; }
  G.splashes = G.splashes.filter(s => s.a > 0);
  for (const s of G.smokes) { s.r += dt * 15; s.a -= dt * 0.5; s.x += s.vx * dt; s.y += s.vy * dt; }
  G.smokes = G.smokes.filter(s => s.a > 0);
}

export function drawEffects(ctx, G, cam) {
  for (const s of G.splashes) {
    ctx.strokeStyle = s.wood ? `rgba(120, 72, 30, ${s.a})` : `rgba(250, 248, 238, ${s.a})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x - cam.x, s.y - cam.y, s.r, 0, Math.PI * 2); ctx.stroke();
    if (s.wood) {
      ctx.fillStyle = `rgba(90, 55, 25, ${s.a})`;
      for (let i = 0; i < 5; i++) {
        const a = i * 2.3 + s.r;
        ctx.fillRect(s.x - cam.x + Math.cos(a) * s.r * 0.7, s.y - cam.y + Math.sin(a) * s.r * 0.5, 3, 2);
      }
    }
  }
  for (const s of G.smokes) {
    ctx.fillStyle = `rgba(235, 230, 218, ${s.a * 0.55})`;
    ctx.beginPath(); ctx.arc(s.x - cam.x, s.y - cam.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
}
