// The helm's furniture: the ledger panel (gold, crew, hold, hull), the wind
// compass, the little chart in the corner, and the toast line that tells
// the captain what just happened.

import { SAIL_NAMES } from './ships.js';
import { HOLD_MAX } from './ports.js';
import { WORLD_W, WORLD_H } from './chart.js';

const el = id => document.getElementById(id);
let toastTimer = 0;

export function toast(msg, ms = 3400) {
  const t = el('toast');
  t.textContent = msg;
  t.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.opacity = 0; }, ms);
}

export function refreshHud(G) {
  const P = G.player;
  el('h-gold').textContent = P.gold;
  el('h-crew').textContent = P.crew;
  el('h-guns').textContent = P.guns;
  el('h-hold').textContent = `${P.holdUsed()}/${HOLD_MAX}`;
  el('h-sails').textContent = SAIL_NAMES[P.sails];
  el('h-speed').textContent = `${Math.abs(P.speed / 6.2).toFixed(1)} kn`;
  const hullEl = el('h-hull');
  const pct = Math.max(0, P.hull / P.maxHull) * 100;
  hullEl.style.width = pct + '%';
  hullEl.style.background = pct > 55 ? 'linear-gradient(90deg,#7fb069,#a7c957)' : pct > 28 ? '#e0a458' : '#c0392b';
  const cargo = Object.entries(P.cargo).filter(([, n]) => n > 0);
  el('cargo-list').innerHTML = cargo.length
    ? cargo.map(([g, n]) => `${g} × ${n}`).join('<br>')
    : '<i>hold empty</i>';
  el('wind-text').textContent = `from ${G.wind.compassName()} · ${G.wind.speed.toFixed(0)} kn`;
  drawCompass(G);
}

function drawCompass(G) {
  const c = el('compass').getContext('2d');
  c.clearRect(0, 0, 92, 92);
  c.save();
  c.translate(46, 46);
  c.strokeStyle = '#cbb27a';
  c.beginPath(); c.arc(0, 0, 40, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#cbb27a';
  c.font = '10px Georgia, serif';
  c.textAlign = 'center';
  c.fillText('N', 0, -30);
  // Wind arrow: points where the wind blows TO, screen-north up.
  const a = G.wind.dir + Math.PI / 2;
  c.rotate(a);
  c.fillStyle = '#ffd968';
  c.beginPath();
  c.moveTo(0, -30); c.lineTo(7, 6); c.lineTo(0, 0); c.lineTo(-7, 6);
  c.closePath(); c.fill();
  c.restore();
}

export function drawMinimap(G) {
  const c = el('minimap').getContext('2d');
  const W = 212, H = 162;
  c.fillStyle = '#e9dcb2';
  c.fillRect(0, 0, W, H);
  const sx = W / WORLD_W, sy = H / WORLD_H;
  c.fillStyle = '#7d9b57';
  for (const isl of G.world.islands) {
    c.beginPath(); c.arc(isl.x * sx, isl.y * sy, Math.max(2.5, isl.r * sx), 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = '#8a2f2a';
  for (const r of G.world.reefs) c.fillRect(r.x * sx - 1.5, r.y * sy - 1.5, 3, 3);
  c.fillStyle = '#27407c';
  for (const p of G.world.ports) { c.beginPath(); c.arc(p.x * sx, p.y * sy, 3, 0, Math.PI * 2); c.fill(); }
  for (const e of G.enemies) {
    if (!e.alive) continue;
    c.fillStyle = e.kind === 'frigate' ? '#3c4148' : '#7a5a30';
    c.fillRect(e.x * sx - 2, e.y * sy - 2, 4, 4);
  }
  // The player: a gold diamond, and the camera's view box.
  const P = G.player;
  c.fillStyle = '#d4a017';
  c.save();
  c.translate(P.x * sx, P.y * sy);
  c.rotate(P.heading);
  c.beginPath(); c.moveTo(6, 0); c.lineTo(-4, -3.6); c.lineTo(-4, 3.6); c.closePath(); c.fill();
  c.restore();
  c.strokeStyle = 'rgba(90, 70, 40, 0.6)';
  c.strokeRect(G.cam.x * sx, G.cam.y * sy, 1280 * sx, 800 * sy);
}
