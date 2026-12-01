// Ports and trade: where cargo, crew and cannon change hands. Every port
// makes one good cheap and craves another; the hold is small, the sea is
// wide, and the difference between the two prices is the whole game.

import { GOODS, priceTable } from './chart.js';
import { sfx } from './audio.js';

export const HOLD_MAX = 40;
export const CREW_MAX = 30;
export const GUNS_MAX = 10;
const CREW_HIRE = 8;
const GUN_PRICE = 55;
const REPAIR_PER = 2;

let open = null; // { G, port }

export function nearPort(G) {
  for (const p of G.world.ports) {
    if (Math.hypot(p.x - G.player.x, p.y - G.player.y) < 86) return p;
  }
  return null;
}

export function tradeOpen() { return open !== null; }

export function openTrade(G, port) {
  open = { G, port };
  G.tradePort = port;
  renderTrade();
  document.getElementById('trade').classList.remove('hidden');
  sfx.bell();
}

export function closeTrade() {
  open = null;
  document.getElementById('trade').classList.add('hidden');
}

export function advanceTide(G) {
  // A new tide: every port re-prices. Chasing the spread is the living.
  G.world.ports.forEach((p, i) => { p.tide++; p.prices = priceTable(i, p.tide); });
  if (tradeOpen()) renderTrade();
}

function renderTrade() {
  if (!open) return;
  const { G, port } = open;
  const P = G.player;
  document.getElementById('port-name').textContent = port.name;
  document.getElementById('port-blurb').textContent = port.blurb;
  document.getElementById('trade-gold').textContent =
    `Your purse: ${P.gold} doubloons · Hold: ${P.holdUsed()}/${HOLD_MAX} · Crew: ${P.crew}/${CREW_MAX} · Cannons: ${P.guns}/${GUNS_MAX} · Hull: ${Math.max(0, Math.ceil(P.hull))}/${P.maxHull}`;

  const rows = GOODS.map(g => {
    const price = port.prices[g];
    const have = P.cargo[g] ?? 0;
    const tag = g === port.makes ? ' <i>(local)</i>' : g === port.wants ? ' <i>(in demand)</i>' : '';
    return `<tr>
      <td>${g}${tag}</td>
      <td class="num">${price}</td>
      <td class="num">${have}</td>
      <td class="num">
        <button data-act="buy" data-good="${g}" ${P.gold < price || P.holdUsed() >= HOLD_MAX ? 'disabled' : ''}>Buy</button>
        <button data-act="buy5" data-good="${g}" ${P.gold < price * 5 || P.holdUsed() > HOLD_MAX - 5 ? 'disabled' : ''}>Buy 5</button>
        <button data-act="sell" data-good="${g}" ${have < 1 ? 'disabled' : ''}>Sell</button>
        <button data-act="sellall" data-good="${g}" ${have < 1 ? 'disabled' : ''}>Sell all</button>
      </td></tr>`;
  }).join('');
  document.getElementById('goods').innerHTML =
    `<tr><th>Good</th><th class="num">Price</th><th class="num">You hold</th><th></th></tr>` + rows;

  const hurt = Math.ceil(P.maxHull - P.hull);
  document.getElementById('trade-actions').innerHTML = `
    <div>Hire a hand — ${CREW_HIRE} doubloons, feeds himself, works the guns faster.
      <button data-act="hire" ${P.gold < CREW_HIRE || P.crew >= CREW_MAX ? 'disabled' : ''}>Hire crew</button></div>
    <div>Mount another cannon — ${GUN_PRICE} doubloons, a heavier broadside.
      <button data-act="gun" ${P.gold < GUN_PRICE || P.guns >= GUNS_MAX ? 'disabled' : ''}>Buy cannon</button></div>
    <div>Repair the hull — ${REPAIR_PER} doubloons a point${hurt > 0 ? `, ${hurt} points wanted` : ', she is sound'}.
      <button data-act="repair" ${hurt <= 0 || P.gold < REPAIR_PER ? 'disabled' : ''}>Repair</button>
      <button data-act="repairall" ${hurt <= 0 || P.gold < REPAIR_PER ? 'disabled' : ''}>Repair all</button></div>`;

  document.querySelectorAll('#trade button[data-act]').forEach(btn => {
    btn.addEventListener('click', () => act(btn.dataset.act, btn.dataset.good));
  });
}

function act(action, good) {
  if (!open) return;
  const { G, port } = open;
  const P = G.player;
  const price = good ? port.prices[good] : 0;
  const buy = n => { P.gold -= price * n; P.cargo[good] = (P.cargo[good] ?? 0) + n; };
  const sell = n => { P.gold += price * n; P.cargo[good] -= n; if (P.cargo[good] <= 0) delete P.cargo[good]; };
  switch (action) {
    case 'buy': if (P.gold >= price && P.holdUsed() < HOLD_MAX) { buy(1); sfx.coin(); } break;
    case 'buy5': { const n = Math.min(5, Math.floor(P.gold / price), HOLD_MAX - P.holdUsed()); if (n > 0) { buy(n); sfx.coin(); } break; }
    case 'sell': if ((P.cargo[good] ?? 0) > 0) { sell(1); sfx.coin(); } break;
    case 'sellall': { const n = P.cargo[good] ?? 0; if (n > 0) { sell(n); sfx.coin(); } break; }
    case 'hire': if (P.gold >= CREW_HIRE && P.crew < CREW_MAX) { P.gold -= CREW_HIRE; P.crew++; } break;
    case 'gun': if (P.gold >= GUN_PRICE && P.guns < GUNS_MAX) { P.gold -= GUN_PRICE; P.guns++; sfx.boom(); } break;
    case 'repair': if (P.hull < P.maxHull && P.gold >= REPAIR_PER) { P.gold -= REPAIR_PER; P.hull = Math.min(P.maxHull, P.hull + 1); } break;
    case 'repairall': while (P.hull < P.maxHull && P.gold >= REPAIR_PER) { P.gold -= REPAIR_PER; P.hull = Math.min(P.maxHull, P.hull + 1); } break;
  }
  renderTrade();
  G.refreshHud();
}
