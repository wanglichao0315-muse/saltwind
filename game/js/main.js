// Saltwind — a pirate's ledger. The conductor: game state, input, the main
// loop, collisions with islands and reefs, plunder, victory and the deep.
// Every other file has one job; this one keeps them in time.

import { Wind, normAngle } from './wind.js';
import { makeWorld, drawChart, drawIsland, drawPort, drawReef, WORLD_W, WORLD_H } from './chart.js';
import { Ship, drawShip } from './ships.js';
import { layGuns, drawAimArc, fireBroadside, stepBalls, drawBalls, stepEffects, drawEffects, poseBall } from './combat.js';
import { seedTraffic, stepEnemies } from './enemies.js';
import { nearPort, tradeOpen, openTrade, closeTrade, advanceTide } from './ports.js';
import { toast, refreshHud, drawMinimap } from './hud.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('sea');
const ctx = canvas.getContext('2d');
const VIEW = { w: 1280, h: 800 };

const G = {
  t: 0, wind: new Wind(), world: makeWorld(20261130),
  player: null, enemies: [], balls: [], splashes: [], smokes: [],
  cam: { x: 0, y: 0, w: VIEW.w, h: VIEW.h },
  keys: {}, mouse: { x: 640, y: 400, down: false },
  spawnT: 45, tideT: 75, scrapeT: 0, sailKeyT: 0, won: false, over: false,
  ShipClass: Ship,
  refreshHud: () => refreshHud(G),
  onPlayerSunk, onEnemySunk, onSurrender,
};

function resetGame() {
  const P = new Ship({ x: 1750, y: 1450, heading: -0.6, kind: 'brig', name: 'Kestrel', guns: 4, crew: 12, maxSpeed: 64, hull: 100 });
  P.gold = 120;
  P.cargo = { 'Salt Pork': 3 };
  G.player = P;
  G.enemies = []; G.balls = []; G.splashes = []; G.smokes = [];
  G.won = false; G.over = false; G.tideT = 75;
  seedTraffic(G);
  document.getElementById('banner').classList.add('hidden');
  refreshHud(G);
}

// ---------- consequences ----------

function onSurrender(ship) {
  toast(`The ${ship.name} strikes her colours! Close in and take her cargo.`, 4200);
  sfx.cheer();
}

function onEnemySunk(ship) {
  if (ship.kind === 'frigate') {
    const salvage = 30 + Math.floor(Math.random() * 35);
    G.player.gold += salvage;
    toast(`The ${ship.name} goes down — her strongbox floats free: +${salvage} doubloons.`, 4200);
  } else {
    toast(`The ${ship.name} goes down with all her cargo. A waste, captain.`, 3600);
  }
  sfx.boom(true);
  refreshHud(G);
}

function onPlayerSunk() {
  G.over = true;
  const b = document.getElementById('banner');
  b.innerHTML = `The Kestrel goes down.<small>Your ledger closes at ${G.player.gold} doubloons. Click to sail again.</small>`;
  b.classList.remove('hidden');
}

function plunder(e) {
  const P = G.player;
  let took = [];
  if (e.gold > 0) { P.gold += e.gold; took.push(`${e.gold} doubloons`); e.gold = 0; }
  for (const [good, n] of Object.entries(e.cargo)) {
    const space = 40 - P.holdUsed();
    const take = Math.min(space, n);
    if (take > 0) { P.cargo[good] = (P.cargo[good] ?? 0) + take; took.push(`${take} × ${good}`); }
  }
  e.cargo = {};
  e.plundered = true;
  toast(`Plundered the ${e.name}: ${took.join(', ') || 'nothing but hardtack'}.`, 4200);
  sfx.coin(); sfx.cheer();
  refreshHud(G);
  if (!G.won && P.gold >= 1000) {
    G.won = true;
    const b = document.getElementById('banner');
    b.innerHTML = `A thousand doubloons!<small>The Kestrel could retire a legend of the Saltwind — or sail on and grow richer still. Click to keep sailing.</small>`;
    b.classList.remove('hidden');
    sfx.cheer();
  }
}

// ---------- input ----------

addEventListener('keydown', ev => {
  G.keys[ev.key.toLowerCase()] = true;
  if (ev.key === ' ') ev.preventDefault();
  if ((ev.key === 'e' || ev.key === 'E') && !tradeOpen()) {
    const p = nearPort(G);
    if (p) openTrade(G, p);
  }
  if (ev.key === 'Escape' && tradeOpen()) closeTrade();
});
addEventListener('keyup', ev => { G.keys[ev.key.toLowerCase()] = false; });

function toWorld(mx, my) { return { x: mx + G.cam.x, y: my + G.cam.y }; }

canvas.addEventListener('mousemove', ev => {
  const r = canvas.getBoundingClientRect();
  G.mouse.x = (ev.clientX - r.left) * (VIEW.w / r.width);
  G.mouse.y = (ev.clientY - r.top) * (VIEW.h / r.height);
});
canvas.addEventListener('mousedown', () => { G.mouse.down = true; });
addEventListener('mouseup', () => {
  if (G.mouse.down && !tradeOpen() && !G.over) {
    const w = toWorld(G.mouse.x, G.mouse.y);
    fireBroadside(G, G.player, w.x, w.y);
    refreshHud(G);
  }
  G.mouse.down = false;
});
document.getElementById('leave').addEventListener('click', closeTrade);
document.getElementById('banner').addEventListener('click', () => {
  if (G.over) resetGame();
  else document.getElementById('banner').classList.add('hidden');
});

// ---------- the world step ----------

function step(dt) {
  const P = G.player;
  G.wind.update(dt);
  if (!tradeOpen() && !G.over) {
    // Helm and sails.
    const crewFactor = 0.65 + (P.crew / 30) * 0.7;
    if (G.keys['a'] || G.keys['arrowleft']) P.turn(dt, -1, crewFactor);
    if (G.keys['d'] || G.keys['arrowright']) P.turn(dt, 1, crewFactor);
    if (G.keys['w'] || G.keys['arrowup']) { P.sails = Math.min(3, P.sails + (G.sailKeyT <= 0 ? 1 : 0)); G.sailKeyT = 0.22; }
    if (G.keys['s'] || G.keys['arrowdown']) { P.sails = Math.max(0, P.sails - (G.sailKeyT <= 0 ? 1 : 0)); G.sailKeyT = 0.22; }
    G.sailKeyT = Math.max(0, (G.sailKeyT ?? 0) - dt);
    const load = 1 - (P.holdUsed() / 40) * 0.18;
    P.step(dt, G.wind, load);

    // The chart's hard edges.
    P.x = Math.max(50, Math.min(WORLD_W - 50, P.x));
    P.y = Math.max(50, Math.min(WORLD_H - 50, P.y));
    G.scrapeT -= dt;
    for (const isl of G.world.islands) {
      const d = Math.hypot(isl.x - P.x, isl.y - P.y);
      if (d < isl.r * 0.72) {
        const push = Math.atan2(P.y - isl.y, P.x - isl.x);
        P.x = isl.x + Math.cos(push) * isl.r * 0.72;
        P.y = isl.y + Math.sin(push) * isl.r * 0.72;
        P.speed *= 0.35;
        if (G.scrapeT <= 0) { P.hull -= 3; G.scrapeT = 1.2; toast('Shoals! She scrapes along the island shore.'); if (P.hull <= 0 && P.sinkT < 0) { P.sinkT = 0; onPlayerSunk(); } }
      }
    }
    for (const r of G.world.reefs) {
      if (Math.hypot(r.x - P.x, r.y - P.y) < r.r && G.scrapeT <= 0) {
        P.hull -= 5; G.scrapeT = 1.4; P.speed *= 0.5;
        toast('Foul ground! The reef tears at her hull.');
        if (P.hull <= 0 && P.sinkT < 0) { P.sinkT = 0; onPlayerSunk(); }
      }
    }

    stepEnemies(G, dt);
    stepBalls(G, dt);

    // Plunder a struck merchant by closing in.
    for (const e of G.enemies) {
      if (e.struck && !e.plundered && Math.hypot(e.x - P.x, e.y - P.y) < 74) plunder(e);
      if (e.plundered) { // she limps for the nearest port and is gone
        const port = G.world.ports.reduce((a, b) => Math.hypot(a.x - e.x, a.y - e.y) < Math.hypot(b.x - e.x, b.y - e.y) ? a : b);
        e.goal = { x: port.x, y: port.y };
        if (Math.hypot(port.x - e.x, port.y - e.y) < 90) e.gone = true; // slips into port and is gone
      }
    }
    G.enemies = G.enemies.filter(e => !e.gone);

    // The tide turns: prices shift everywhere.
    G.tideT -= dt;
    if (G.tideT <= 0) { G.tideT = 75; advanceTide(G); toast('The tide turns — prices shift in every port.'); }
  }
  stepEffects(G, dt);
  G.cam.x = Math.max(0, Math.min(WORLD_W - VIEW.w, P.x - VIEW.w / 2));
  G.cam.y = Math.max(0, Math.min(WORLD_H - VIEW.h, P.y - VIEW.h / 2));
  refreshHud(G);
  drawMinimap(G);
}

function draw() {
  const cam = G.cam;
  drawChart(ctx, cam, G.t);
  for (const isl of G.world.islands) drawIsland(ctx, isl, cam);
  for (const r of G.world.reefs) drawReef(ctx, r, cam);
  for (const p of G.world.ports) drawPort(ctx, p, cam, G.t);
  for (const e of G.enemies) drawShip(ctx, e, cam, G.wind, G.t);
  drawShip(ctx, G.player, cam, G.wind, G.t);
  drawEffects(ctx, G, cam);
  drawBalls(ctx, G, cam);
  if (G.mouse.down && !tradeOpen() && !G.over && G.player.reload <= 0) {
    const w = toWorld(G.mouse.x, G.mouse.y);
    drawAimArc(ctx, layGuns(G.player, w.x, w.y), cam);
  }
  // A soft vignette to sit the chart in its frame.
  const grad = ctx.createRadialGradient(640, 400, 420, 640, 400, 820);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(43, 32, 14, 0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

// ---------- screenshot scenes (the maker's own staging, ?shot=) ----------

function setupScene(name) {
  const P = G.player;
  P.gold = 214; P.crew = 16; P.guns = 6;
  P.cargo = { 'Barbados Rum': 6, 'Nutmeg': 4, 'Salt Pork': 3 };
  const mer = G.enemies.find(e => e.kind === 'merchant');
  const fri = G.enemies.find(e => e.kind === 'frigate');
  if (name === 'cover') {
    P.x = 1180; P.y = 900; P.heading = -0.5; P.sails = 3; P.speed = 55;
    if (mer) { mer.x = 1620; mer.y = 760; mer.heading = 2.6; mer.sails = 3; }
    if (fri) { fri.x = 830; fri.y = 690; fri.heading = 2.2; fri.sails = 2; }
    G.wind.baseDir = -0.9;
  } else if (name === 'aim') {
    P.x = 1050; P.y = 830; P.heading = 0.35; P.sails = 2; P.speed = 30;
    if (mer) { mer.x = 1300; mer.y = 760; mer.heading = 1.2; mer.sails = 1; mer.hull = 44; }
    if (fri) { fri.x = 2500; fri.y = 500; }
    G.mouse.down = true;
    const w = { x: mer ? mer.x : 1810, y: mer ? mer.y : 1090 };
    G.mouse.x = w.x - (P.x - VIEW.w / 2); G.mouse.y = w.y - (P.y - VIEW.h / 2);
    G.cam.x = P.x - VIEW.w / 2; G.cam.y = P.y - VIEW.h / 2;
    G.mouse.x = w.x - G.cam.x; G.mouse.y = w.y - G.cam.y;
  } else if (name === 'battle') {
    P.x = 1030; P.y = 860; P.heading = 0.2; P.sails = 2; P.speed = 34; P.hull = 78;
    if (fri) {
      fri.x = 1300; fri.y = 760; fri.heading = 3.0; fri.sails = 2; fri.hull = 71;
      fireBroadside(G, P, fri.x, fri.y, 0.03);
      for (const b of G.balls) { b.t = b.flight * 0.45; poseBall(b); }
      G.splashes.push({ x: fri.x - 26, y: fri.y + 18, r: 12, a: 0.9, wood: true });
      G.splashes.push({ x: fri.x + 40, y: fri.y - 8, r: 8, a: 0.8, wood: false });
      G.smokes.push({ x: fri.x - 8, y: fri.y, r: 16, a: 0.6, vx: 3, vy: -6 });
    }
    if (mer) { mer.x = 2500; mer.y = 480; }
  } else if (name === 'trade') {
    const port = G.world.ports[1]; // Gullhaven, the rum town
    P.x = port.x + 30; P.y = port.y + 40; P.heading = 2.4; P.sails = 0; P.speed = 0;
    P.cargo = { 'Barbados Rum': 9, 'Raw Silk': 5, 'Salt Pork': 3 };
    openTrade(G, port);
  }
  refreshHud(G);
}

// ---------- boot ----------

resetGame();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) setupScene(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.t += dt;
  if (!shot) step(dt);
  else { // hold the staged scene still, alive but unmoving
    G.cam.x = Math.max(0, Math.min(WORLD_W - VIEW.w, G.player.x - VIEW.w / 2));
    G.cam.y = Math.max(0, Math.min(WORLD_H - VIEW.h, G.player.y - VIEW.h / 2));
    drawMinimap(G);
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setTimeout(() => { window.__ready = true; }, 500);
if (!shot) setTimeout(() => toast('The Saltwind, captain. A thousand doubloons makes a legend — trade, plunder, and mind the frigates.'), 700);
