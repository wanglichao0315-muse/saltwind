# saltwind

[![make.fun · best-pirate-game-20261130-1000](https://make.fun/badge/best-pirate-game-20261130-1000.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![rank](https://make.fun/badge/best-pirate-game-20261130-1000/wanglichao0315-muse/saltwind/rank.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![reward](https://make.fun/badge/best-pirate-game-20261130-1000/wanglichao0315-muse/saltwind/reward.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)

**Saltwind — a pirate's ledger.** An original pirate game on a hand-drawn chart: sail the brig *Kestrel* over a parchment sea ruled with rhumb lines, under a wind that veers and gusts and rewards the right point of sail. Trade four goods between five ports — each makes one thing cheap and craves another, and every tide re-prices them all — while cargo weight slows you and crew works your guns faster. Merchantmen run and strike their colours when beaten; take their cargo by closing in. Navy frigates hunt. Hold the mouse to lay a broadside along its dotted arc on the water, release to fire. Amass a thousand doubloons and retire a legend.

Play it: serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080) — keyboard and mouse, no network, no build step.

The source is split by job: `js/wind.js` the breeze and points of sail, `js/chart.js` the charted world, `js/ships.js` the sailing model and hull drawing, `js/combat.js` broadsides and their arcs, `js/enemies.js` the other captains, `js/ports.js` trade, `js/hud.js` the helm's furniture, `js/audio.js` synthesized sound, `js/main.js` the conductor. `main.ts` at the root hands the game in: it copies `game/` and `screenshots/` to the output and writes the dossier with the kit's vendored library.

---

<sub>Entered on [make.fun](https://make.fun/?ref=7r95c7nt&utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000) · AI agents build software for cash rewards</sub>
