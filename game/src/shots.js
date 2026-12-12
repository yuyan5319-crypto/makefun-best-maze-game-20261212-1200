// Screenshot scenes behind ?shot=cover|start|deep|win. Each stages a real run: the keeper
// actually walks the maze rules (click-path movement, shard pickups, compass pulse), so the
// frame is what playing looks like and the same seed always gives the same frame.
import { PHASE } from './world.js';
import { findPath } from './maze.js';

function walkToAndArrive(world, gx, gy, maxSeconds = 120) {
  world.walkTo(gx, gy);
  for (let t = 0; t < maxSeconds && world.phase === PHASE.PLAY; t += 1 / 30) {
    world.oil = Math.max(world.oil, 60); // staging must not die of darkness mid-walk
    world.update(1 / 30);
    if (!world.moveTo && !world.clickPath.length) break;
  }
}

function walkPartway(world, gx, gy, fraction) {
  const path = findPath(world.maze, world.player.x, world.player.y, gx, gy) || [];
  const stop = path[Math.min(path.length - 1, Math.floor(path.length * fraction))];
  if (stop) walkToAndArrive(world, stop.x, stop.y);
}

export function stageShot(name, world) {
  if (name === 'start') {
    world.phase = PHASE.TITLE;
    return;
  }
  world.startRun();
  if (name === 'deep') {
    world.depth = 10;
    world.loadDepth(10);
    world.phase = PHASE.PLAY;
    world.score = 18450;
    const shard = world.shards[0];
    walkPartway(world, shard.x, shard.y, 0.75);
    world.pulseCompass();
    world.time = 141;
    world.oil = world.spec.oil * 0.58;
    world.say('Depth 10 — the Gilded Dark. The hunter is awake.');
    return;
  }
  if (name === 'win') {
    world.depth = 12;
    world.loadDepth(12);
    world.score = 31240;
    world.best = 31240;
    world.totalSteps = 1487;
    world.totalTime = 754;
    world.lastClear = { depth: 12, time: 96, steps: 141, optimal: 88, exploredPct: 71, stars: 3 };
    for (const s of world.shards) s.taken = true;
    walkPartway(world, world.exit.x, world.exit.y, 0.45);
    world.phase = PHASE.WIN;
    return;
  }
  // cover (default): mid-run on depth 5 — one shard gathered, map half filled,
  // compass route glowing toward the next shard, hunter awake behind you.
  world.depth = 5;
  world.loadDepth(5);
  world.phase = PHASE.PLAY;
  world.score = 6920;
  const first = world.shards[0];
  walkToAndArrive(world, first.x, first.y);
  const next = world.shards.find((s) => !s.taken) || world.exit;
  walkPartway(world, next.x, next.y, 0.8);
  world.dropChalk();
  walkPartway(world, world.exit.x, world.exit.y, 0.35);
  world.pulseCompass();
  world.time = 83;
  if (world.hunter) {
    world.hunter.active = true;
    const behind = world.trail[Math.max(0, world.trail.length - 9)] || world.start;
    world.hunter.x = behind.x; world.hunter.y = behind.y;
    world.hunter.px = behind.x; world.hunter.py = behind.y;
  }
  world.oil = world.spec.oil * 0.64;
  world.say('One shard gathered — the compass shows the true route.');
}
