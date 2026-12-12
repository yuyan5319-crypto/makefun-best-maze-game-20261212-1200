// Node self-test: every depth solvable for many seeds, and a scripted keeper
// (shortest-path autopilot) can clear all 12 depths and win. Run: node selftest.mjs
import { World, PHASE } from './game/src/world.js';
import { findPath, distanceField } from './game/src/maze.js';
import { depthSpec, TOTAL_DEPTHS } from './game/src/config.js';

let checks = 0;
const ok = (cond, label) => {
  checks++;
  if (!cond) { console.error(`FAIL: ${label}`); process.exit(1); }
};

for (const seed of [1, 7, 42, 1234, 987654]) {
  for (let depth = 1; depth <= TOTAL_DEPTHS; depth++) {
    const world = new World(seed);
    world.loadDepth(depth);
    const spec = depthSpec(depth);
    ok(world.maze.cols === spec.cols && world.maze.rows === spec.rows, `seed ${seed} depth ${depth} size`);
    const dist = distanceField(world.maze, world.start.x, world.start.y);
    ok(dist.every((d) => d >= 0), `seed ${seed} depth ${depth} fully connected`);
    ok(findPath(world.maze, world.start.x, world.start.y, world.exit.x, world.exit.y), `seed ${seed} depth ${depth} exit reachable`);
    for (const shard of world.shards) {
      ok(findPath(world.maze, world.start.x, world.start.y, shard.x, shard.y), `seed ${seed} depth ${depth} shard reachable`);
    }
    ok(world.shards.length === spec.shards, `seed ${seed} depth ${depth} shard count`);
  }
}

// Full run: walk shard to shard, then the gate, depth after depth.
const world = new World(7);
world.startRun();
const walk = (gx, gy) => {
  world.walkTo(gx, gy);
  for (let t = 0; t < 300 && world.phase === PHASE.PLAY; t += 1 / 30) {
    world.oil = Math.max(world.oil, 90); // autopilot tests rules, not oil budgeting
    if (world.hunter) { world.hunter.active = false; world.hunter.wakeAt = Infinity; } // hunter tested separately
    world.update(1 / 30);
    if (!world.moveTo && !world.clickPath.length) break;
  }
};
for (let depth = 1; depth <= TOTAL_DEPTHS; depth++) {
  ok(world.phase === PHASE.PLAY && world.depth === depth, `run reaches depth ${depth}`);
  for (const shard of [...world.shards]) walk(shard.x, shard.y);
  ok(world.gateOpen, `depth ${depth} gate opens after shards`);
  walk(world.exit.x, world.exit.y);
  if (depth < TOTAL_DEPTHS) {
    ok(world.phase === PHASE.CLEAR, `depth ${depth} cleared`);
    ok(world.lastClear.stars >= 1 && world.lastClear.steps > 0, `depth ${depth} clear stats`);
    world.nextDepth();
  }
}
ok(world.phase === PHASE.WIN, 'run ends in WIN after depth 12');
ok(world.score > 0 && world.totalSteps > 100, `win totals score=${world.score} steps=${world.totalSteps}`);

// Oil death, compass, chalk, hunter catch.
const dark = new World(3);
dark.startRun();
dark.oil = 0.01;
dark.update(0.1);
ok(dark.phase === PHASE.DARK, 'oil running out ends the run');

const tools = new World(5);
tools.startRun();
ok(tools.pulseCompass() && tools.compassPath.length > 1, 'compass reveals a route');
ok(tools.dropChalk() && tools.chalk.size === 1, 'chalk marks a cell');
ok(tools.dropChalk() === false && tools.chalk.size === 0, 'chalk toggles off');

const hunted = new World(9);
hunted.startRun();
hunted.depth = 6;
hunted.loadDepth(6);
hunted.phase = PHASE.PLAY;
hunted.hunter.active = true;
hunted.hunter.x = hunted.player.x; hunted.hunter.y = hunted.player.y;
const oilBefore = hunted.oil;
hunted.stepHunter();
ok(hunted.oil < oilBefore, 'hunter catch drinks oil');
ok(hunted.player.x === hunted.start.x && hunted.player.y === hunted.start.y, 'hunter catch returns keeper to stair');

console.log(`selftest OK: ${checks} checks passed; winning run score=${world.score}, steps=${world.totalSteps}, time=${world.formatTime(world.totalTime)}`);
