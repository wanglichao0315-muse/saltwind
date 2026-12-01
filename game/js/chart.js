// The charted sea: a parchment chart world — islands, ports, reefs and the
// rhumb-line drawing the player sails over. World generation is seeded so
// every captain gets the same fair chart.

export const WORLD_W = 3400;
export const WORLD_H = 2600;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PORT_DEFS = [
  { name: 'Port Saffron',    x: 420,  y: 420,  blurb: 'Saffron and nutmeg leave here cheap; silk is worth its weight in gold.', makes: 'Nutmeg', wants: 'Raw Silk' },
  { name: 'Gullhaven',       x: 2900, y: 380,  blurb: 'A rum town. The cooperage never sleeps and the cellars never empty.', makes: 'Barbados Rum', wants: 'Salt Pork' },
  { name: 'Isla Bruma',      x: 1750, y: 1250, blurb: 'Mist, weavers and quiet money. Silk comes off the looms by the bale.', makes: 'Raw Silk', wants: 'Barbados Rum' },
  { name: "Smuggler's Rest", x: 520,  y: 2150, blurb: 'No questions asked, no manifests kept. Pork salters work the shore.', makes: 'Salt Pork', wants: 'Nutmeg' },
  { name: 'Fort Mercy',      x: 2950, y: 2200, blurb: 'A garrison port that pays garrison prices for anything it cannot grow.', makes: 'Nutmeg', wants: 'Barbados Rum' },
];

export const GOODS = ['Barbados Rum', 'Raw Silk', 'Nutmeg', 'Salt Pork'];
const BASE_PRICE = { 'Barbados Rum': 22, 'Raw Silk': 46, 'Nutmeg': 34, 'Salt Pork': 14 };

export function makeWorld(seed) {
  const rand = mulberry32(seed);
  const islands = [];
  // One island under each port, plus bare islets scattered for scenery.
  for (const p of PORT_DEFS) islands.push(makeIsland(rand, p.x, p.y, 150 + rand() * 60));
  for (let i = 0; i < 7; i++) {
    islands.push(makeIsland(rand, 300 + rand() * 2800, 300 + rand() * 2000, 60 + rand() * 80));
  }
  const reefs = [];
  for (let i = 0; i < 9; i++) {
    // Foul ground never grows through an island: nudge each reef clear.
    let rx = 250 + rand() * 2900, ry = 250 + rand() * 2100;
    for (const isl of islands) {
      const d = Math.hypot(isl.x - rx, isl.y - ry);
      if (d < isl.r + 150) { const a = Math.atan2(ry - isl.y, rx - isl.x); rx = isl.x + Math.cos(a) * (isl.r + 170); ry = isl.y + Math.sin(a) * (isl.r + 170); }
    }
    reefs.push({ x: rx, y: ry, r: 26 + rand() * 30 });
  }
  const ports = PORT_DEFS.map((d, i) => ({ ...d, island: islands[i], prices: priceTable(i, 0), tide: 0 }));
  return { islands, reefs, ports };
}

function makeIsland(rand, x, y, r) {
  const points = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.72 + rand() * 0.5);
    points.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr * 0.78 });
  }
  return { x, y, r, points };
}

// Prices: a port sells what it makes cheap and buys what it wants dear.
// `tide` is the market round; prices drift a little every tide.
export function priceTable(portIndex, tide) {
  const rand = mulberry32(9000 + portIndex * 131 + tide * 17);
  const def = PORT_DEFS[portIndex];
  const table = {};
  for (const g of GOODS) {
    let p = BASE_PRICE[g] * (0.85 + rand() * 0.3);
    if (g === def.makes) p *= 0.55;
    if (g === def.wants) p *= 1.75;
    table[g] = Math.max(3, Math.round(p));
  }
  return table;
}

export function drawChart(ctx, cam, t) {
  // Parchment sea.
  ctx.fillStyle = '#e9dcb2';
  ctx.fillRect(0, 0, cam.w, cam.h);
  const gx = -cam.x, gy = -cam.y;

  // Faint depth patches.
  ctx.fillStyle = 'rgba(178, 156, 102, 0.16)';
  for (let i = 0; i < 26; i++) {
    const px = ((i * 613) % WORLD_W) + gx, py = ((i * 389) % WORLD_H) + gy;
    ctx.beginPath(); ctx.ellipse(px, py, 190, 90, i, 0, Math.PI * 2); ctx.fill();
  }

  // Rhumb lines from two compass roses, the way old charts are ruled.
  ctx.strokeStyle = 'rgba(146, 118, 66, 0.35)';
  ctx.lineWidth = 1;
  for (const rose of [{ x: 850, y: 700 }, { x: 2550, y: 1800 }]) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(rose.x + gx, rose.y + gy);
      ctx.lineTo(rose.x + gx + Math.cos(a) * 2600, rose.y + gy + Math.sin(a) * 2600);
      ctx.stroke();
    }
    drawCompassRose(ctx, rose.x + gx, rose.y + gy, 54);
  }

  // Animated swell: soft contour strokes drifting with the wind of time.
  ctx.strokeStyle = 'rgba(120, 140, 130, 0.20)';
  for (let i = 0; i < 34; i++) {
    const px = ((i * 271 + t * 12) % (WORLD_W + 300)) - 150 + gx;
    const py = ((i * 431) % WORLD_H) + gy;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + 26, py - 7, px + 52, py);
    ctx.stroke();
  }
}

export function drawIsland(ctx, isl, cam) {
  const gx = -cam.x, gy = -cam.y;
  ctx.beginPath();
  isl.points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x + gx, p.y + gy) : ctx.lineTo(p.x + gx, p.y + gy));
  ctx.closePath();
  ctx.fillStyle = '#d9bd7f';
  ctx.fill();
  ctx.strokeStyle = '#9a7c46';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  isl.points.forEach((p, i) => {
    const sx = isl.x + (p.x - isl.x) * 0.68 + gx, sy = isl.y + (p.y - isl.y) * 0.68 + gy;
    i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fillStyle = '#7d9b57';
  ctx.fill();
  // Palm dots.
  ctx.fillStyle = '#4e7038';
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4, px = isl.x + Math.cos(a) * isl.r * 0.34 + gx, py = isl.y + Math.sin(a) * isl.r * 0.26 + gy;
    ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawPort(ctx, port, cam, t) {
  const x = port.x - cam.x, y = port.y - cam.y;
  // Anchorage ring and a bobbing buoy bell.
  ctx.strokeStyle = 'rgba(122, 90, 40, 0.55)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.arc(x, y, 64, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // Anchor mark.
  ctx.strokeStyle = '#5d4825';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y - 13); ctx.lineTo(x, y + 13);
  ctx.moveTo(x - 9, y - 5); ctx.lineTo(x + 9, y - 5);
  ctx.moveTo(x - 10, y + 4); ctx.quadraticCurveTo(x, y + 16, x + 10, y + 4);
  ctx.stroke();
  // Name in chart lettering.
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillStyle = '#4a3517';
  ctx.textAlign = 'center';
  ctx.fillText(port.name, x, y + 92);
}

export function drawReef(ctx, reef, cam) {
  const x = reef.x - cam.x, y = reef.y - cam.y;
  ctx.fillStyle = 'rgba(110, 96, 70, 0.8)';
  for (let i = 0; i < 6; i++) {
    const a = i * 1.13, px = x + Math.cos(a) * reef.r * 0.55, py = y + Math.sin(a) * reef.r * 0.4;
    ctx.beginPath(); ctx.moveTo(px, py - 8); ctx.lineTo(px + 7, py + 5); ctx.lineTo(px - 7, py + 5); ctx.closePath(); ctx.fill();
  }
  ctx.font = 'italic 12px Georgia, serif';
  ctx.fillStyle = 'rgba(90, 70, 40, 0.75)';
  ctx.textAlign = 'center';
  ctx.fillText('foul ground', x, y + reef.r + 12);
}

function drawCompassRose(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(122, 90, 40, 0.6)';
  ctx.fillStyle = 'rgba(122, 90, 40, 0.5)';
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - 0.1) * r * 0.25, Math.sin(a - 0.1) * r * 0.25);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a + 0.1) * r * 0.25, Math.sin(a + 0.1) * r * 0.25);
    ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
