// Enemy captains: merchantmen that run and strike their colours, and navy
// frigates that hunt. Each thinks a few times a second, steers for a goal,
// minds the shallows, and fights when it must.

import { normAngle } from './wind.js';
import { fireBroadside } from './combat.js';
import { WORLD_W, WORLD_H } from './chart.js';

const NAMES = {
  merchant: ['Wanderer', 'Fat Hen', 'Prosperity', 'Merry Anne', 'Diligence', 'Santa Rosa'],
  frigate: ["Crown's Justice", 'Greyhound'],
};

export function spawnEnemy(G, kind, x, y) {
  const used = new Set(G.enemies.map(e => e.name));
  const name = NAMES[kind].find(n => !used.has(n)) ?? NAMES[kind][Math.floor(Math.random() * NAMES[kind].length)];
  const ship = new G.ShipClass({
    x, y, heading: Math.random() * Math.PI * 2,
    kind, name,
    hull: kind === 'frigate' ? 130 : 70,
    guns: kind === 'frigate' ? 10 : 2,
    crew: kind === 'frigate' ? 22 : 9,
    maxSpeed: kind === 'frigate' ? 66 : 46,
    sails: 2,
    reloadTime: kind === 'frigate' ? 5.2 : 6.5,
    gold: kind === 'merchant' ? 25 + Math.floor(Math.random() * 45) : 0,
    cargo: kind === 'merchant' ? { [G.world.ports[Math.floor(Math.random() * 5)].makes]: 4 + Math.floor(Math.random() * 5) } : {},
  });
  ship.think = Math.random() * 0.3;
  ship.goal = null;
  G.enemies.push(ship);
  return ship;
}

export function seedTraffic(G) {
  const lanes = G.world.ports;
  for (let i = 0; i < 4; i++) {
    const a = lanes[i % lanes.length], b = lanes[(i + 2) % lanes.length];
    const spot = clearWater(G, (a.x + b.x) / 2 + 160, (a.y + b.y) / 2 - 120);
    spawnEnemy(G, 'merchant', spot.x, spot.y);
  }
  spawnEnemy(G, 'frigate', 2500, 900);
  spawnEnemy(G, 'frigate', 800, 1700);
}

// Push a point out of every island's shallows so traffic never spawns aground.
export function clearWater(G, x, y) {
  for (const isl of G.world.islands) {
    const d = Math.hypot(isl.x - x, isl.y - y);
    if (d < isl.r + 80) {
      const a = Math.atan2(y - isl.y, x - isl.x);
      x = isl.x + Math.cos(a) * (isl.r + 110);
      y = isl.y + Math.sin(a) * (isl.r + 110);
    }
  }
  return { x, y };
}

export function stepEnemies(G, dt) {
  const P = G.player;
  for (const e of G.enemies) {
    if (!e.alive) continue;
    e.think -= dt;
    const distP = Math.hypot(P.x - e.x, P.y - e.y);

    if (e.think <= 0) {
      e.think = 0.25 + Math.random() * 0.2;
      e.goal = chooseGoal(G, e, distP);
    }
    if (e.goal) steerTo(G, e, e.goal.x, e.goal.y, dt);

    // Shallow water sense: turn away from island hearts.
    for (const isl of G.world.islands) {
      const d = Math.hypot(isl.x - e.x, isl.y - e.y);
      if (d < isl.r + 90) {
        const away = Math.atan2(e.y - isl.y, e.x - isl.x);
        e.heading = normAngle(e.heading + normAngle(away - e.heading) * dt * 2.2);
      }
    }
    e.x = Math.max(60, Math.min(WORLD_W - 60, e.x));
    e.y = Math.max(60, Math.min(WORLD_H - 60, e.y));

    // Fight: a frigate fires when the player is in arc and range; a
    // merchant fires only when cornered, and poorly.
    if (e.reload <= 0 && distP < 300 && distP > 40) {
      const bearing = Math.abs(normAngle(Math.atan2(P.y - e.y, P.x - e.x) - e.heading));
      const broadside = bearing > 0.7 && bearing < 2.45;
      if (broadside && (e.kind === 'frigate' || distP < 150)) {
        fireBroadside(G, e, P.x + P.speed * Math.cos(P.heading) * 0.4, P.y + P.speed * Math.sin(P.heading) * 0.4, e.kind === 'frigate' ? 0.07 : 0.16);
      }
    }
    e.step(dt, G.wind, 1);
  }
  // Sunk ships slip away; the sea lanes refill slowly.
  G.enemies = G.enemies.filter(e => !e.sunk);
  G.spawnT -= dt;
  if (G.spawnT <= 0) {
    G.spawnT = 45;
    const merchants = G.enemies.filter(e => e.kind === 'merchant').length;
    if (merchants < 4) {
      const p = G.world.ports[Math.floor(Math.random() * G.world.ports.length)];
      spawnEnemy(G, 'merchant', p.x + 220, p.y + 140);
    }
  }
}

function chooseGoal(G, e, distP) {
  const P = G.player;
  if (e.kind === 'merchant') {
    if (e.struck) return { x: e.x, y: e.y, stop: true };
    if (distP < 330) { // run from the pirate
      return { x: e.x + (e.x - P.x) * 2, y: e.y + (e.y - P.y) * 2 };
    }
    if (!e.goal || Math.hypot(e.goal.x - e.x, e.goal.y - e.y) < 120) {
      const p = G.world.ports[Math.floor(Math.random() * G.world.ports.length)];
      return { x: p.x, y: p.y };
    }
    return e.goal;
  }
  // Frigate: hunt when near, otherwise patrol between ports.
  if (distP < 520) return { x: P.x, y: P.y, chase: true };
  if (!e.goal || Math.hypot(e.goal.x - e.x, e.goal.y - e.y) < 140) {
    const p = G.world.ports[Math.floor(Math.random() * G.world.ports.length)];
    return { x: p.x + 120, y: p.y - 80 };
  }
  return e.goal;
}

function steerTo(G, e, tx, ty, dt) {
  if (e.goal?.stop) { e.sails = 0; return; }
  const want = Math.atan2(ty - e.y, tx - e.x);
  const diff = normAngle(want - e.heading);
  e.turn(dt, Math.sign(diff) * Math.min(1, Math.abs(diff) * 1.6), 1);
  // Sail trim by point of sail: full canvas on a run, less when close-hauled.
  const from = G.wind.dir + Math.PI;
  const a = Math.abs(normAngle(e.heading - from));
  e.sails = a < 0.62 ? 1 : (a < 1.6 ? 2 : 3);
  if (e.goal?.chase) e.sails = 3;
}
