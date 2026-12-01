// Ships: the sailing model and the drawing of every hull on the chart.
// One class serves the player's brig, the fat merchantmen and the navy's
// grey frigates — they differ in paint, pace and temper, not in kind.

import { normAngle } from './wind.js';

export const SAIL_NAMES = ['Bare poles', 'Half sail', 'Full sail', 'All canvas'];

export class Ship {
  constructor(opts) {
    this.x = opts.x; this.y = opts.y;
    this.heading = opts.heading ?? 0;
    this.speed = 0;
    this.sails = opts.sails ?? 2;            // 0..3 trim steps
    this.hull = opts.hull ?? 100;
    this.maxHull = this.hull;
    this.guns = opts.guns ?? 4;
    this.crew = opts.crew ?? 12;
    this.kind = opts.kind ?? 'brig';         // brig | merchant | frigate
    this.name = opts.name ?? 'Kestrel';
    this.maxSpeed = opts.maxSpeed ?? 62;     // world units per second at best trim
    this.reload = 0;                         // seconds until the guns speak again
    this.reloadTime = opts.reloadTime ?? 4.2;
    this.sinkT = -1;                         // >= 0 while going down
    this.bob = Math.random() * Math.PI * 2;
    this.cargo = opts.cargo ?? {};           // good -> units
    this.gold = opts.gold ?? 0;
  }

  holdUsed() {
    return Object.values(this.cargo).reduce((a, b) => a + b, 0);
  }

  // Sail one step. Returns false when the ship is a wreck or sinking.
  step(dt, wind, loadFactor = 1) {
    if (this.sinkT >= 0) { this.sinkT += dt; this.speed *= 0.98; return false; }
    this.bob += dt * 1.7;
    const trim = [0, 0.45, 0.78, 1][this.sails];
    const target = this.maxSpeed * trim * wind.pointOfSail(this.heading) * loadFactor;
    const accel = this.kind === 'merchant' ? 5.5 : 8;
    this.speed += Math.max(-accel * dt, Math.min(accel * dt, target - this.speed));
    this.x += Math.cos(this.heading) * this.speed * dt;
    this.y += Math.sin(this.heading) * this.speed * dt;
    if (this.reload > 0) this.reload -= dt;
    return true;
  }

  // Turn the helm. Crew enough to work the ship turns her quicker.
  turn(dt, dir, crewFactor = 1) {
    const rate = (0.35 + Math.abs(this.speed) / 130) * crewFactor;
    this.heading = normAngle(this.heading + dir * rate * dt);
  }

  broadsideSide(toX, toY) {
    const dx = toX - this.x, dy = toY - this.y;
    const rel = normAngle(Math.atan2(dy, dx) - this.heading);
    return rel > 0 ? 1 : -1; // 1 = starboard, -1 = port
  }

  get sunk() { return this.sinkT > 2.6; }
  get alive() { return this.sinkT < 0; }
}

const PAINT = {
  brig:     { hull: '#5a3d22', trim: '#2e2110', sail: '#f5ecd2', flag: '#b03030' },
  merchant: { hull: '#7a5a30', trim: '#4a3517', sail: '#efe3c2', flag: '#3f6d3a' },
  frigate:  { hull: '#3c4148', trim: '#191d22', sail: '#e8e8e4', flag: '#27407c' },
};

export function drawShip(ctx, ship, cam, wind, t) {
  const x = ship.x - cam.x, y = ship.y - cam.y;
  if (x < -120 || y < -120 || x > cam.w + 120 || y > cam.h + 120) return;
  const p = PAINT[ship.kind];
  const sinking = ship.sinkT >= 0;
  const roll = Math.sin(ship.bob) * 0.05 + (sinking ? ship.sinkT * 0.22 : 0);
  const sinkDrop = sinking ? Math.min(10, ship.sinkT * 5) : 0;

  // Soft shadow on the water, unrotated, so the hull sits on the sea.
  ctx.fillStyle = 'rgba(74, 60, 32, 0.20)';
  ctx.beginPath(); ctx.ellipse(x + 6, y + 8 + sinkDrop, 15, 27, ship.heading, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(x, y + sinkDrop);
  ctx.scale(1.32, 1.32); // ships draw large: the chart is wide and the sea is big

  // Wake.
  if (ship.speed > 6 && !sinking) {
    ctx.strokeStyle = 'rgba(255, 252, 240, 0.5)';
    ctx.lineWidth = 2;
    const back = 30 + ship.speed * 0.55;
    ctx.beginPath();
    ctx.moveTo(-Math.cos(ship.heading) * 18, -Math.sin(ship.heading) * 18);
    ctx.lineTo(-Math.cos(ship.heading) * back, -Math.sin(ship.heading) * back);
    ctx.stroke();
  }

  ctx.rotate(ship.heading + Math.PI / 2 + roll);

  // Hull: a long leaf shape, bow up.
  const L = ship.kind === 'frigate' ? 56 : 48, W = 15;
  ctx.beginPath();
  ctx.moveTo(0, -L / 2);
  ctx.quadraticCurveTo(W, -L * 0.18, W * 0.82, L * 0.32);
  ctx.quadraticCurveTo(W * 0.5, L / 2, 0, L / 2);
  ctx.quadraticCurveTo(-W * 0.5, L / 2, -W * 0.82, L * 0.32);
  ctx.quadraticCurveTo(-W, -L * 0.18, 0, -L / 2);
  ctx.fillStyle = p.hull;
  ctx.fill();
  ctx.strokeStyle = p.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Gunports.
  ctx.fillStyle = p.trim;
  const ports = Math.floor(ship.guns / 2);
  for (let i = 0; i < ports; i++) {
    const gy = -L * 0.22 + i * (L * 0.13);
    ctx.fillRect(W * 0.72, gy, 3.4, 3.4);
    ctx.fillRect(-W * 0.72 - 3.4, gy, 3.4, 3.4);
  }
  // Deck line and masts.
  ctx.strokeStyle = 'rgba(240, 226, 188, 0.5)';
  ctx.beginPath(); ctx.moveTo(0, -L / 2 + 5); ctx.lineTo(0, L / 2 - 5); ctx.stroke();

  // Sails: from above, a square sail is a yard across the mast with the
  // cloth bellied out astern of it — a shallow curved band, not a balloon,
  // so the hull stays readable underneath. Bare poles show only the yards.
  const trimScale = [0.02, 0.45, 0.78, 1][ship.sails];
  ctx.fillStyle = p.sail;
  ctx.strokeStyle = 'rgba(120, 100, 70, 0.8)';
  ctx.lineWidth = 1.2;
  for (const mastY of [-L * 0.22, L * 0.14]) {
    const wHalf = 14 * trimScale + 1.5;
    const belly = 3 + 6.5 * trimScale + Math.sin(ship.bob * 0.7) * 0.8;
    if (trimScale > 0.05) {
      ctx.beginPath();
      ctx.moveTo(-wHalf, mastY);
      ctx.quadraticCurveTo(0, mastY + belly, wHalf, mastY);
      ctx.quadraticCurveTo(0, mastY + belly + 6.5 * trimScale, -wHalf, mastY);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-wHalf - 3, mastY); ctx.lineTo(wHalf + 3, mastY); ctx.stroke();
    }
    ctx.fillStyle = p.trim;
    ctx.beginPath(); ctx.arc(0, mastY, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.sail;
  }
  // The jib: a triangle running from the foremast to the bowsprit.
  if (trimScale > 0.05) {
    ctx.beginPath();
    ctx.moveTo(0, -L * 0.22);
    ctx.lineTo(0, -L / 2 - 7);
    ctx.quadraticCurveTo(4.5 * trimScale, -L * 0.36, 0, -L * 0.22 + 4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // Ensign on a little staff at the stern, snapping in the wind.
  const flap = Math.sin(t * 6 + ship.bob) * 2.4;
  ctx.strokeStyle = p.trim;
  ctx.beginPath(); ctx.moveTo(0, L / 2 - 4); ctx.lineTo(0, L / 2 + 7); ctx.stroke();
  ctx.fillStyle = p.flag;
  ctx.beginPath();
  ctx.moveTo(0, L / 2 + 7);
  ctx.quadraticCurveTo(6, L / 2 + 8 + flap * 0.3, 11, L / 2 + 7 + flap);
  ctx.lineTo(0, L / 2 + 11);
  ctx.closePath(); ctx.fill();

  ctx.restore();

  // Name and state, in chart lettering, never rotated.
  ctx.font = '12.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(58, 42, 18, 0.9)';
  ctx.fillText(ship.name, x, y + 46 + sinkDrop);
  if (ship.hull < ship.maxHull && ship.alive) {
    ctx.fillStyle = 'rgba(60, 30, 20, 0.55)';
    ctx.fillRect(x - 20, y + 50 + sinkDrop, 40, 4);
    ctx.fillStyle = ship.hull > 35 ? '#7fb069' : '#c0392b';
    ctx.fillRect(x - 20, y + 50 + sinkDrop, 40 * Math.max(0, ship.hull / ship.maxHull), 4);
  }
  if (sinking) {
    ctx.font = 'italic 13px Georgia, serif';
    ctx.fillStyle = 'rgba(90, 40, 30, 0.9)';
    ctx.fillText('going down…', x, y - 40);
  }
}
