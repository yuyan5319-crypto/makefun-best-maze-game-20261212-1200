// LANTERNDEEP tuning: 12 depths, 4 biomes, growing mazes, shrinking light.
export const VIEW = { width: 1280, height: 720 };
export const TOTAL_DEPTHS = 12;

// Each biome paints 3 depths: wall, floor, accent and fog colours.
export const BIOMES = [
  { name: 'Ember Hollow', wall: '#4a2c3d', wallTop: '#6e4059', floor: '#241722', floorAlt: '#2c1c2b', accent: '#ffb347', glow: '#ffd98a', fog: '#120a12' },
  { name: 'Verdigris Vaults', wall: '#173f3a', wallTop: '#25665c', floor: '#0e2422', floorAlt: '#12302c', accent: '#5ee8c0', glow: '#b8ffe6', fog: '#061412' },
  { name: 'Indigo Deep', wall: '#232a5e', wallTop: '#39448f', floor: '#12163a', floorAlt: '#181d47', accent: '#8fb4ff', glow: '#d4e2ff', fog: '#070a20' },
  { name: 'The Gilded Dark', wall: '#4d3a12', wallTop: '#7a5c1e', floor: '#241a08', floorAlt: '#2e210c', accent: '#ffd23f', glow: '#fff3b0', fog: '#140e04' },
];

/** Depth table (1-based): grid size, sun shards to gather, lantern oil seconds, hunter pace. */
export function depthSpec(depth) {
  const d = Math.min(TOTAL_DEPTHS, Math.max(1, depth));
  return {
    depth: d,
    cols: 11 + (d - 1) * 2,            // 11 .. 33
    rows: 9 + Math.floor((d - 1) * 1.4), // 9 .. 24
    shards: d < 3 ? 1 : d < 7 ? 2 : 3,
    oil: 95 + d * 22,                  // seconds of lantern light
    flasks: 2 + Math.floor(d / 3),
    loops: 0.04 + d * 0.012,           // braid factor: extra loops as you descend
    lightRadius: Math.max(3.1, 4.6 - d * 0.11),
    hunterEvery: d < 3 ? 0 : Math.max(2, 5 - Math.floor(d / 3)), // hunter steps per N player steps
    biome: BIOMES[Math.floor((d - 1) / 3)],
  };
}

export const SCORE = { shard: 250, depthClear: 1000, oilSecondLeft: 6, stepCost: 2, chalkBonus: 0 };
export const TOOLS = { compassChargesPerDepth: 3, compassRevealSeconds: 2.6, chalkMarks: 40 };
