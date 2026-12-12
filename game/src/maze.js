// Maze generation and pathfinding. Pure logic, no DOM: the self-test imports this in Node.
//
// Cells carry wall flags N/E/S/W. Generation is an iterative recursive-backtracker over the
// cell graph, then a "braid" pass knocks out extra walls at dead ends so deeper mazes loop
// back on themselves instead of being one long tree of cul-de-sacs.
import { makeRandom } from './random.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];
export const dirByName = (name) => DIRS.find((d) => d.name === name);

export function generateMaze(cols, rows, seed, loopFactor = 0.08) {
  const rand = makeRandom(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  // Recursive backtracker, explicit stack.
  const stack = [at(0, 0)];
  stack[0].visited = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, cell: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter((o) => o.cell && !o.cell.visited);
    if (!options.length) { stack.pop(); continue; }
    const { d, cell } = options[rand.int(options.length)];
    cur.walls[d.wall] = false;
    cell.walls[d.opposite] = false;
    cell.visited = true;
    stack.push(cell);
  }

  // Braid: open some dead ends into loops (more loops deeper down).
  for (const cell of cells) {
    const open = DIRS.filter((d) => !cell.walls[d.wall]);
    if (open.length !== 1 || rand.next() > loopFactor * 4) continue;
    const closed = DIRS.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    if (!closed.length) continue;
    const d = closed[rand.int(closed.length)];
    cell.walls[d.wall] = false;
    at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
  }
  for (const cell of cells) delete cell.visited;
  return { cols, rows, cells, at };
}

export function openNeighbours(maze, x, y) {
  const cell = maze.at(x, y);
  if (!cell) return [];
  return DIRS.filter((d) => !cell.walls[d.wall])
    .map((d) => ({ x: x + d.dx, y: y + d.dy, dir: d.name }))
    .filter((p) => maze.at(p.x, p.y));
}

/** Breadth-first distances from (sx, sy); -1 where unreachable. */
export function distanceField(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const nb of openNeighbours(maze, cur.x, cur.y)) {
      const i = nb.y * maze.cols + nb.x;
      if (dist[i] !== -1) continue;
      dist[i] = dist[cur.y * maze.cols + cur.x] + 1;
      queue.push(nb);
    }
  }
  return dist;
}

/** Shortest path as a list of cells (start..goal inclusive), or null. */
export function findPath(maze, sx, sy, gx, gy) {
  if (sx === gx && sy === gy) return [{ x: sx, y: sy }];
  const prev = new Map();
  const seen = new Set([sy * maze.cols + sx]);
  const queue = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const nb of openNeighbours(maze, cur.x, cur.y)) {
      const key = nb.y * maze.cols + nb.x;
      if (seen.has(key)) continue;
      seen.add(key);
      prev.set(key, cur);
      if (nb.x === gx && nb.y === gy) {
        const path = [{ x: gx, y: gy }];
        let p = cur;
        while (p) { path.unshift({ x: p.x, y: p.y }); p = prev.get(p.y * maze.cols + p.x); }
        return path;
      }
      queue.push(nb);
    }
  }
  return null;
}

/** The farthest reachable cell from (sx, sy) — where the exit gate belongs. */
export function farthestCell(maze, sx, sy) {
  const dist = distanceField(maze, sx, sy);
  let best = { x: sx, y: sy, dist: 0 };
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const d = dist[y * maze.cols + x];
      if (d > best.dist) best = { x, y, dist: d };
    }
  }
  return best;
}

/** Dead-end cells (exactly one opening), farthest first — good shard hiding spots. */
export function deadEnds(maze, sx, sy) {
  const dist = distanceField(maze, sx, sy);
  return maze.cells
    .filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1)
    .map((c) => ({ x: c.x, y: c.y, dist: dist[c.y * maze.cols + c.x] }))
    .filter((c) => c.dist > 4)
    .sort((a, b) => b.dist - a.dist);
}
