// LANTERNDEEP world rules: descend 12 procedurally generated depths with a guttering lantern.
// Gather every sun shard to unseal the exit gate, keep the oil fed, chalk your dead ends,
// spend compass pulses to glimpse the true route, and from depth 3 outrun the shadow hunter.
// Pure logic (no DOM) so Node can self-test a full run.
import { TOTAL_DEPTHS, TOOLS, SCORE, depthSpec } from './config.js';
import { generateMaze, findPath, farthestCell, deadEnds, distanceField, dirByName } from './maze.js';
import { makeRandom, hashSeed } from './random.js';

export const PHASE = { TITLE: 'title', PLAY: 'play', CLEAR: 'clear', WIN: 'win', DARK: 'dark' };
export const EVENT = { STEP: 1, BUMP: 2, SHARD: 4, FLASK: 8, GATE_OPEN: 16, CLEAR: 32, CAUGHT: 64, DARK: 128, WIN: 256 };

const MOVE_SECONDS = 0.13; // one cell glide; input buffers so movement answers at once

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.phase = PHASE.TITLE;
    this.depth = 1;
    this.score = 0;
    this.totalSteps = 0;
    this.totalTime = 0;
    this.best = 0;
    this.message = '';
    this.messageT = 0;
    this.loadDepth(1);
  }

  startRun() {
    this.depth = 1;
    this.score = 0;
    this.totalSteps = 0;
    this.totalTime = 0;
    this.loadDepth(1);
    this.phase = PHASE.PLAY;
    this.say('Gather the sun shard, then reach the gate.');
  }

  loadDepth(depth) {
    const spec = depthSpec(depth);
    this.spec = spec;
    const seed = hashSeed(`lanterndeep:${this.seed}:${depth}`);
    this.maze = generateMaze(spec.cols, spec.rows, seed, spec.loops);
    const rand = makeRandom(seed ^ 0x9e3779b9);
    this.start = { x: 0, y: spec.rows - 1 };
    const far = farthestCell(this.maze, this.start.x, this.start.y);
    this.exit = { x: far.x, y: far.y };
    this.solution = findPath(this.maze, this.start.x, this.start.y, this.exit.x, this.exit.y) || [];
    this.optimalSteps = Math.max(1, this.solution.length - 1);

    // Shards hide in far dead ends, spread apart; flasks sit on middling cells.
    const ends = rand.shuffle(deadEnds(this.maze, this.start.x, this.start.y).slice(0, 14));
    this.shards = [];
    for (const spot of ends) {
      if (this.shards.length >= spec.shards) break;
      if (spot.x === this.exit.x && spot.y === this.exit.y) continue;
      if (this.shards.some((s) => Math.abs(s.x - spot.x) + Math.abs(s.y - spot.y) < 5)) continue;
      this.shards.push({ x: spot.x, y: spot.y, taken: false });
    }
    while (this.shards.length < spec.shards) { // tiny mazes: fall back to far cells
      const c = { x: rand.int(spec.cols), y: rand.int(spec.rows) };
      if ((c.x !== this.start.x || c.y !== this.start.y) && !this.shards.some((s) => s.x === c.x && s.y === c.y)) {
        this.shards.push({ ...c, taken: false });
      }
    }
    const dist = distanceField(this.maze, this.start.x, this.start.y);
    this.flasks = [];
    for (let tries = 0; tries < 200 && this.flasks.length < spec.flasks; tries++) {
      const c = { x: rand.int(spec.cols), y: rand.int(spec.rows) };
      const d = dist[c.y * spec.cols + c.x];
      if (d < 6 || (c.x === this.exit.x && c.y === this.exit.y)) continue;
      if (this.flasks.some((f) => f.x === c.x && f.y === c.y)) continue;
      this.flasks.push({ ...c, taken: false });
    }

    this.player = { x: this.start.x, y: this.start.y, px: this.start.x, py: this.start.y, facing: 'east' };
    this.moveFrom = null;
    this.moveTo = null;
    this.moveT = 0;
    this.bufferedDir = null;
    this.clickPath = [];
    this.steps = 0;
    this.time = 0;
    this.oil = spec.oil;
    this.compass = TOOLS.compassChargesPerDepth;
    this.compassT = 0;
    this.chalk = new Set();
    this.trail = [{ ...this.start }];
    this.explored = new Uint8Array(spec.cols * spec.rows);
    this.exploredCount = 0;
    this.hunter = spec.hunterEvery
      ? { x: this.exit.x, y: this.exit.y, px: this.exit.x, py: this.exit.y, active: false, wakeAt: 14 }
      : null;
    this.revealAround(this.player.x, this.player.y);
  }

  say(text) { this.message = text; this.messageT = 4; }
  get shardsGot() { return this.shards.filter((s) => s.taken).length; }
  get gateOpen() { return this.shardsGot >= this.shards.length; }
  get exploredPct() { return Math.round((100 * this.exploredCount) / this.explored.length); }

  revealAround(cx, cy) {
    const r = Math.ceil(this.spec.lightRadius) + 1;
    for (let y = Math.max(0, cy - r); y <= Math.min(this.spec.rows - 1, cy + r); y++) {
      for (let x = Math.max(0, cx - r); x <= Math.min(this.spec.cols - 1, cx + r); x++) {
        if (Math.hypot(x - cx, y - cy) > this.spec.lightRadius + 0.6) continue;
        const i = y * this.spec.cols + x;
        if (!this.explored[i]) { this.explored[i] = 1; this.exploredCount++; }
      }
    }
  }

  /** Queue a step; returns event flags. Buffered while gliding so turns feel instant. */
  tryMove(dirName) {
    if (this.phase !== PHASE.PLAY) return 0;
    this.clickPath = [];
    if (this.moveTo) { this.bufferedDir = dirName; return 0; }
    return this.beginStep(dirName);
  }

  beginStep(dirName) {
    const d = dirByName(dirName);
    const cell = this.maze.at(this.player.x, this.player.y);
    this.player.facing = dirName;
    if (!d || cell.walls[d.wall]) return EVENT.BUMP;
    this.moveFrom = { x: this.player.x, y: this.player.y };
    this.moveTo = { x: this.player.x + d.dx, y: this.player.y + d.dy };
    this.moveT = 0;
    return 0;
  }

  /** Click / tap a cell: walk the shortest known route there, step by step. */
  walkTo(gx, gy) {
    if (this.phase !== PHASE.PLAY || !this.maze.at(gx, gy)) return;
    const path = findPath(this.maze, this.player.x, this.player.y, gx, gy);
    if (path && path.length > 1) this.clickPath = path.slice(1);
  }

  dropChalk() {
    const key = `${this.player.x},${this.player.y}`;
    if (this.chalk.has(key)) this.chalk.delete(key);
    else if (this.chalk.size < TOOLS.chalkMarks) this.chalk.add(key);
    return this.chalk.has(key);
  }

  pulseCompass() {
    if (this.phase !== PHASE.PLAY || this.compass <= 0) return false;
    this.compass--;
    this.compassT = TOOLS.compassRevealSeconds;
    const goal = this.gateOpen ? this.exit : (this.shards.find((s) => !s.taken) || this.exit);
    this.compassPath = findPath(this.maze, this.player.x, this.player.y, goal.x, goal.y) || [];
    for (const c of this.compassPath) {
      const i = c.y * this.spec.cols + c.x;
      if (!this.explored[i]) { this.explored[i] = 1; this.exploredCount++; }
    }
    return true;
  }

  arrive() {
    let events = EVENT.STEP;
    this.player.x = this.moveTo.x;
    this.player.y = this.moveTo.y;
    this.player.px = this.player.x;
    this.player.py = this.player.y;
    this.moveFrom = this.moveTo = null;
    this.steps++;
    this.totalSteps++;
    this.trail.push({ x: this.player.x, y: this.player.y });
    if (this.trail.length > 400) this.trail.shift();
    this.revealAround(this.player.x, this.player.y);

    for (const shard of this.shards) {
      if (!shard.taken && shard.x === this.player.x && shard.y === this.player.y) {
        shard.taken = true;
        this.score += SCORE.shard;
        events |= EVENT.SHARD;
        this.say(this.gateOpen ? 'The gate unseals — follow the beacon!' : `Sun shard ${this.shardsGot}/${this.shards.length}.`);
        if (this.gateOpen) events |= EVENT.GATE_OPEN;
      }
    }
    for (const flask of this.flasks) {
      if (!flask.taken && flask.x === this.player.x && flask.y === this.player.y) {
        flask.taken = true;
        this.oil = Math.min(this.spec.oil, this.oil + 30);
        events |= EVENT.FLASK;
        this.say('+30s of lantern oil.');
      }
    }
    if (this.hunter && !this.hunter.active && this.steps >= this.hunter.wakeAt) {
      this.hunter.active = true;
      this.say('Something stirs in the dark…');
    }
    if (this.hunter && this.hunter.active && this.spec.hunterEvery && this.steps % this.spec.hunterEvery === 0) {
      events |= this.stepHunter();
    }
    if (this.player.x === this.exit.x && this.player.y === this.exit.y) {
      if (this.gateOpen) events |= this.clearDepth();
      else this.say(`Sealed. ${this.shards.length - this.shardsGot} sun shard(s) still hidden.`);
    }
    // Continue a buffered key or a click-path without dropping a beat.
    if (this.phase === PHASE.PLAY && !this.moveTo) {
      if (this.bufferedDir) { const d = this.bufferedDir; this.bufferedDir = null; events |= this.beginStep(d); }
      else if (this.clickPath.length) {
        const next = this.clickPath.shift();
        const dir = ['north', 'east', 'south', 'west'].find((name) => {
          const d = dirByName(name);
          return this.player.x + d.dx === next.x && this.player.y + d.dy === next.y;
        });
        if (dir) events |= this.beginStep(dir);
      }
    }
    return events;
  }

  stepHunter() {
    const h = this.hunter;
    const path = findPath(this.maze, h.x, h.y, this.player.x, this.player.y);
    if (path && path.length > 1) { h.x = path[1].x; h.y = path[1].y; }
    if (h.x === this.player.x && h.y === this.player.y) {
      // Caught: the hunter drinks half your oil and drags you back to the stair.
      this.oil = Math.max(6, this.oil * 0.5);
      this.player.x = this.start.x; this.player.y = this.start.y;
      this.player.px = this.start.x; this.player.py = this.start.y;
      this.clickPath = [];
      h.x = this.exit.x; h.y = this.exit.y; h.px = h.x; h.py = h.y;
      h.active = false; h.wakeAt = this.steps + 16;
      this.revealAround(this.player.x, this.player.y);
      this.say('The shadow caught you — half your oil is gone!');
      return EVENT.CAUGHT;
    }
    return 0;
  }

  clearDepth() {
    const bonus = SCORE.depthClear + Math.round(this.oil) * SCORE.oilSecondLeft - this.steps * SCORE.stepCost;
    this.score += Math.max(200, bonus);
    this.lastClear = {
      depth: this.depth, time: this.time, steps: this.steps,
      optimal: this.optimalSteps, exploredPct: this.exploredPct,
      stars: this.steps <= this.optimalSteps * 1.6 ? 3 : this.steps <= this.optimalSteps * 2.6 ? 2 : 1,
    };
    if (this.depth >= TOTAL_DEPTHS) {
      this.phase = PHASE.WIN;
      this.best = Math.max(this.best, this.score);
      return EVENT.WIN | EVENT.CLEAR;
    }
    this.phase = PHASE.CLEAR;
    return EVENT.CLEAR;
  }

  nextDepth() {
    if (this.phase !== PHASE.CLEAR) return;
    this.depth++;
    this.loadDepth(this.depth);
    this.phase = PHASE.PLAY;
    this.say(`${this.spec.biome.name} — depth ${this.depth} of ${TOTAL_DEPTHS}.`);
  }

  /** Advance timers and glides. dt in seconds. Returns event flags. */
  update(dt) {
    let events = 0;
    if (this.messageT > 0) this.messageT -= dt;
    if (this.compassT > 0) this.compassT -= dt;
    if (this.phase !== PHASE.PLAY) return events;
    this.time += dt;
    this.totalTime += dt;
    this.oil -= dt;
    if (this.oil <= 0) {
      this.oil = 0;
      this.phase = PHASE.DARK;
      this.best = Math.max(this.best, this.score);
      return EVENT.DARK;
    }
    if (this.moveTo) {
      this.moveT += dt / MOVE_SECONDS;
      const t = Math.min(1, this.moveT);
      const ease = t * t * (3 - 2 * t);
      this.player.px = this.moveFrom.x + (this.moveTo.x - this.moveFrom.x) * ease;
      this.player.py = this.moveFrom.y + (this.moveTo.y - this.moveFrom.y) * ease;
      if (t >= 1) events |= this.arrive();
    } else if (this.clickPath.length) {
      events |= this.arriveIdleKick();
    }
    if (this.hunter) { // hunter glides toward its cell for a readable chase
      this.hunter.px += (this.hunter.x - this.hunter.px) * Math.min(1, dt * 6);
      this.hunter.py += (this.hunter.y - this.hunter.py) * Math.min(1, dt * 6);
    }
    return events;
  }

  arriveIdleKick() {
    const next = this.clickPath.shift();
    const dir = ['north', 'east', 'south', 'west'].find((name) => {
      const d = dirByName(name);
      return this.player.x + d.dx === next.x && this.player.y + d.dy === next.y;
    });
    return dir ? this.beginStep(dir) : 0;
  }

  formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
}
