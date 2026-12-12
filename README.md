# LANTERNDEEP: descend 12 procedurally generated maze depths by lantern light — 4 biomes, 1–3 sun shards a depth to unseal the exit gate, a map that fills as you go, 3 compass pulses, 40 chalk marks, 1 shadow hunter, every run timed and step-counted

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/yuyan5319-crypto/makefun-best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/yuyan5319-crypto/makefun-best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

You are the lantern keeper. Twelve depths of stone maze lie below, each one generated
fresh: 11×9 cells at the top growing to 33×24 at the bottom, braiding into more loops
the deeper you go. Your lantern only lights a few cells around you, so the sidebar map
**fills in as you explore** — explored corridors stay dimly readable, the rest is dark
with the occasional glint of a hidden sun shard.

## How a depth works

- **Gather every sun shard** (1 on depths 1–2, 2 on depths 3–6, 3 from depth 7) hidden
  in far dead ends. Only then does the exit gate unseal and light its beacon.
- **Lantern oil is your clock.** It drains in real time, so wrong turns cost you.
  Orange flasks refill 30 seconds.
- **Tools change the route:** 3 compass pulses per depth (Space) briefly glow the true
  shortest route to the next shard or the gate; chalk (C) marks up to 40 dead ends so
  you never re-walk them; your breadcrumb trail shows where you have been.
- **From depth 3 the shadow hunter wakes** after your first steps and pathfinds toward
  you every few steps you take. Caught, it drinks half your oil and drags you back to
  the stair.
- **Every run is timed and counted:** HUD shows time, steps, shards, map % and score;
  clearing a depth grades you 1–3 stars against the shortest possible route.
- 4 biomes (Ember Hollow, Verdigris Vaults, Indigo Deep, The Gilded Dark), shrinking
  light radius, synthesized WebAudio sounds, no assets and no network requests.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys (hold) | Walk, buffered turns |
| Click / tap a cell | Walk the shortest route there |
| Swipe | Step that way |
| Space | Compass pulse (3 per depth) |
| C | Chalk mark on / off |
| M / P / R | Mute / pause / restart run |
| Enter | Start, descend, or relight |

Add `?seed=123` to the URL for a reproducible set of mazes.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
node selftest.mjs      # logic checks: solvability + a full winning run
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the hand-in dossier
```

## Structure

- `game/index.html` — the page (offline, static, no build step)
- `game/src/config.js` — 12-depth table, biomes, scoring
- `game/src/maze.js` — recursive-backtracker generation, braiding, BFS pathfinding
- `game/src/world.js` — run rules: oil, shards, gate, hunter, chalk, compass (pure, Node-testable)
- `game/src/render.js` — canvas renderer: lantern fog, filling map, HUD, screens
- `game/src/input.js` / `audio.js` — keyboard+mouse+touch, synthesized sounds
- `game/src/shots.js` — `?shot=cover|start|deep|win` scenes the screenshots were taken from
- `main.ts` — hand-in program; `vendor/makefun-game.ts` — kit library, unchanged
- `screenshots/` — 4 real renders of the game in headless Chrome

MIT licensed. An original game: idea, art, sounds and names are its own.
