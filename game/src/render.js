// Canvas renderer: lantern fog over a stone maze, a sidebar map that fills in as you
// explore, HUD counters for time / steps / shards / oil, and title / clear / win screens.
import { VIEW, TOTAL_DEPTHS } from './config.js';
import { PHASE } from './world.js';

const TOP = 64;          // HUD bar height
const SIDE = 308;        // sidebar width (minimap + tools + legend)
const PAD = 18;

export function computeLayout(world) {
  const areaW = VIEW.width - SIDE - PAD * 2;
  const areaH = VIEW.height - TOP - PAD * 2;
  const cell = Math.floor(Math.min(areaW / world.spec.cols, areaH / world.spec.rows));
  const w = cell * world.spec.cols;
  const h = cell * world.spec.rows;
  return { cell, x: PAD + (areaW - w) / 2, y: TOP + PAD + (areaH - h) / 2, w, h };
}

export function cellFromPoint(world, px, py) {
  const L = computeLayout(world);
  const cx = Math.floor((px - L.x) / L.cell);
  const cy = Math.floor((py - L.y) / L.cell);
  return world.maze.at(cx, cy) ? { x: cx, y: cy } : null;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMaze(ctx, world, L, now) {
  const { maze, spec } = world;
  const biome = spec.biome;
  const cell = L.cell;
  // Floor + fog: unexplored is near-black, explored stays dimly readable (the map fills).
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) {
      const px = L.x + x * cell;
      const py = L.y + y * cell;
      const seen = world.explored[y * spec.cols + x];
      if (!seen) {
        ctx.fillStyle = biome.fog;
        ctx.fillRect(px, py, cell + 1, cell + 1);
        if ((x * 7 + y * 13) % 11 === 0) { // faint stars in the dark
          ctx.fillStyle = 'rgba(255,255,255,0.10)';
          ctx.fillRect(px + cell * 0.45, py + cell * 0.45, 2, 2);
        }
        continue;
      }
      ctx.fillStyle = (x + y) % 2 ? biome.floor : biome.floorAlt;
      ctx.fillRect(px, py, cell + 1, cell + 1);
    }
  }
  // Breadcrumb trail of where you have walked.
  ctx.fillStyle = 'rgba(255,217,138,0.35)';
  for (const p of world.trail) {
    ctx.beginPath();
    ctx.arc(L.x + (p.x + 0.5) * cell, L.y + (p.y + 0.5) * cell, Math.max(1.6, cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  // Chalk marks.
  ctx.strokeStyle = 'rgba(240,248,255,0.9)';
  ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.lineCap = 'round';
  for (const key of world.chalk) {
    const [cx, cy] = key.split(',').map(Number);
    const px = L.x + cx * cell;
    const py = L.y + cy * cell;
    const m = cell * 0.28;
    ctx.beginPath();
    ctx.moveTo(px + m, py + m); ctx.lineTo(px + cell - m, py + cell - m);
    ctx.moveTo(px + cell - m, py + m); ctx.lineTo(px + m, py + cell - m);
    ctx.stroke();
  }
  // Compass pulse: the true route glows for a few seconds.
  if (world.compassT > 0 && world.compassPath) {
    const alpha = Math.min(1, world.compassT / 0.8);
    ctx.fillStyle = `rgba(94,232,192,${0.85 * alpha})`;
    for (const p of world.compassPath) {
      ctx.beginPath();
      ctx.arc(L.x + (p.x + 0.5) * cell, L.y + (p.y + 0.5) * cell, Math.max(2.4, cell * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawPickups(ctx, world, L, now);
  drawExitGate(ctx, world, L, now);
  // Walls: thick stone segments with a lit top edge, only where explored.
  const t = Math.max(3, cell * 0.22);
  for (let y = 0; y < spec.rows; y++) {
    for (let x = 0; x < spec.cols; x++) {
      if (!world.explored[y * spec.cols + x]) continue;
      const c = maze.at(x, y);
      const px = L.x + x * cell;
      const py = L.y + y * cell;
      ctx.fillStyle = biome.wall;
      if (c.walls.n) ctx.fillRect(px - t / 2, py - t / 2, cell + t, t);
      if (c.walls.w) ctx.fillRect(px - t / 2, py - t / 2, t, cell + t);
      if (y === spec.rows - 1 && c.walls.s) ctx.fillRect(px - t / 2, py + cell - t / 2, cell + t, t);
      if (x === spec.cols - 1 && c.walls.e) ctx.fillRect(px + cell - t / 2, py - t / 2, t, cell + t);
      ctx.fillStyle = biome.wallTop;
      if (c.walls.n) ctx.fillRect(px - t / 2, py - t / 2, cell + t, Math.max(1.5, t * 0.35));
      if (c.walls.w) ctx.fillRect(px - t / 2, py - t / 2, Math.max(1.5, t * 0.35), cell + t);
    }
  }
  if (world.hunter && world.hunter.active) drawHunter(ctx, world, L, now);
  drawKeeper(ctx, world, L, now);
  // Lantern light: warm radial glow, edges fall back into gloom.
  const lx = L.x + (world.player.px + 0.5) * cell;
  const ly = L.y + (world.player.py + 0.5) * cell;
  const flicker = 1 + Math.sin(now * 9) * 0.02 + Math.sin(now * 23.7) * 0.015;
  const oilFrac = Math.max(0.25, Math.min(1, world.oil / 45));
  const radius = spec.lightRadius * cell * flicker * (0.55 + 0.45 * oilFrac);
  const grad = ctx.createRadialGradient(lx, ly, cell * 0.4, lx, ly, radius * 1.7);
  grad.addColorStop(0, 'rgba(255,205,110,0.20)');
  grad.addColorStop(0.55, 'rgba(255,180,90,0.05)');
  grad.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(L.x - PAD, L.y - PAD, L.w + PAD * 2, L.h + PAD * 2);
  // Frame.
  ctx.strokeStyle = biome.accent;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  roundRect(ctx, L.x - 8, L.y - 8, L.w + 16, L.h + 16, 10);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawPickups(ctx, world, L, now) {
  const cell = L.cell;
  for (const flask of world.flasks) {
    if (flask.taken || !world.explored[flask.y * world.spec.cols + flask.x]) continue;
    const px = L.x + (flask.x + 0.5) * cell;
    const py = L.y + (flask.y + 0.5) * cell + Math.sin(now * 3 + flask.x) * 1.5;
    ctx.fillStyle = '#ff9f43';
    roundRect(ctx, px - cell * 0.14, py - cell * 0.2, cell * 0.28, cell * 0.42, cell * 0.1);
    ctx.fill();
    ctx.fillStyle = '#ffe3b3';
    ctx.fillRect(px - cell * 0.06, py - cell * 0.3, cell * 0.12, cell * 0.12);
  }
  for (const shard of world.shards) {
    if (shard.taken) continue;
    const seen = world.explored[shard.y * world.spec.cols + shard.x];
    const px = L.x + (shard.x + 0.5) * cell;
    const py = L.y + (shard.y + 0.5) * cell;
    if (!seen) { // a faint glint in the dark: worth finding, not yet found
      ctx.fillStyle = `rgba(255,210,63,${0.25 + 0.2 * Math.sin(now * 2.4 + shard.x * 2)})`;
      ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    const bob = Math.sin(now * 3.2 + shard.x * 1.7) * cell * 0.06;
    const r = cell * 0.3;
    const glow = ctx.createRadialGradient(px, py + bob, 1, px, py + bob, r * 2.2);
    glow.addColorStop(0, 'rgba(255,210,63,0.55)');
    glow.addColorStop(1, 'rgba(255,210,63,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py + bob, r * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(px, py + bob);
    ctx.rotate(now * 1.6);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const rad = i % 2 ? r * 0.45 : r;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff7d6';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawExitGate(ctx, world, L, now) {
  const cell = L.cell;
  const px = L.x + world.exit.x * cell;
  const py = L.y + world.exit.y * cell;
  const open = world.gateOpen;
  // Beacon: a column of light you can spot across the dark once the gate unseals.
  if (open) {
    const beam = ctx.createLinearGradient(0, L.y - 30, 0, py + cell);
    beam.addColorStop(0, 'rgba(94,232,192,0)');
    beam.addColorStop(1, `rgba(94,232,192,${0.30 + 0.12 * Math.sin(now * 4)})`);
    ctx.fillStyle = beam;
    ctx.fillRect(px + cell * 0.32, L.y - 30, cell * 0.36, py + cell - L.y + 30);
  }
  ctx.fillStyle = open ? '#123f36' : '#2a2438';
  roundRect(ctx, px + cell * 0.12, py + cell * 0.06, cell * 0.76, cell * 0.9, cell * 0.34);
  ctx.fill();
  ctx.strokeStyle = open ? '#5ee8c0' : '#8d84b8';
  ctx.lineWidth = Math.max(2, cell * 0.08);
  ctx.stroke();
  ctx.fillStyle = open ? '#b8ffe6' : '#cfc8ee';
  ctx.font = `700 ${Math.max(11, cell * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(open ? 'EXIT' : '🔒', px + cell / 2, py + cell * 0.52);
  if (!open) {
    ctx.font = `600 ${Math.max(9, cell * 0.24)}px system-ui, sans-serif`;
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(`${world.shardsGot}/${world.shards.length} ☀`, px + cell / 2, py + cell * 0.86);
  }
}

function drawKeeper(ctx, world, L, now) {
  const cell = L.cell;
  const px = L.x + (world.player.px + 0.5) * cell;
  const py = L.y + (world.player.py + 0.5) * cell;
  const bob = world.moveTo ? Math.abs(Math.sin(now * 16)) * cell * 0.05 : Math.sin(now * 2.2) * cell * 0.02;
  // Cloak.
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(px, py - cell * 0.34 - bob);
  ctx.quadraticCurveTo(px + cell * 0.34, py + cell * 0.1, px + cell * 0.26, py + cell * 0.38);
  ctx.lineTo(px - cell * 0.26, py + cell * 0.38);
  ctx.quadraticCurveTo(px - cell * 0.34, py + cell * 0.1, px, py - cell * 0.34 - bob);
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#f4a259';
  ctx.beginPath(); ctx.arc(px, py - cell * 0.18 - bob, cell * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe8d6';
  ctx.beginPath(); ctx.arc(px, py - cell * 0.14 - bob, cell * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#33241a';
  const look = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[world.player.facing] || [1, 0];
  ctx.beginPath();
  ctx.arc(px - cell * 0.05 + look[0] * cell * 0.04, py - cell * 0.15 - bob + look[1] * cell * 0.03, cell * 0.025, 0, Math.PI * 2);
  ctx.arc(px + cell * 0.05 + look[0] * cell * 0.04, py - cell * 0.15 - bob + look[1] * cell * 0.03, cell * 0.025, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in hand.
  const lx = px + cell * 0.34;
  const ly = py + cell * 0.12 + Math.sin(now * 5) * cell * 0.03;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, cell * 0.85);
  glow.addColorStop(0, 'rgba(255,220,140,0.85)');
  glow.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, cell * 0.85, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2c1c';
  roundRect(ctx, lx - cell * 0.09, ly - cell * 0.13, cell * 0.18, cell * 0.26, 3);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(lx, ly, cell * 0.055, 0, Math.PI * 2); ctx.fill();
}

function drawHunter(ctx, world, L, now) {
  const cell = L.cell;
  const h = world.hunter;
  const px = L.x + (h.px + 0.5) * cell;
  const py = L.y + (h.py + 0.5) * cell;
  const wob = Math.sin(now * 6) * cell * 0.04;
  ctx.fillStyle = 'rgba(10,6,24,0.92)';
  ctx.beginPath();
  ctx.moveTo(px, py - cell * 0.42 + wob);
  ctx.quadraticCurveTo(px + cell * 0.4, py, px + cell * 0.3, py + cell * 0.42);
  for (let i = 0; i < 4; i++) {
    ctx.lineTo(px + cell * (0.3 - i * 0.2), py + cell * (0.3 + (i % 2) * 0.14));
  }
  ctx.quadraticCurveTo(px - cell * 0.4, py, px, py - cell * 0.42 + wob);
  ctx.fill();
  ctx.fillStyle = '#ff4d6d';
  ctx.beginPath();
  ctx.arc(px - cell * 0.11, py - cell * 0.12 + wob, cell * 0.045, 0, Math.PI * 2);
  ctx.arc(px + cell * 0.11, py - cell * 0.12 + wob, cell * 0.045, 0, Math.PI * 2);
  ctx.fill();
}

function drawHud(ctx, world, now) {
  const biome = world.spec.biome;
  ctx.fillStyle = 'rgba(10,8,18,0.92)';
  ctx.fillRect(0, 0, VIEW.width, TOP);
  ctx.fillStyle = biome.accent;
  ctx.fillRect(0, TOP - 2, VIEW.width, 2);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff3d6';
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillText('🏮 LANTERNDEEP', 18, TOP / 2);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = biome.glow;
  ctx.fillText(`Depth ${world.depth}/${TOTAL_DEPTHS} · ${biome.name}`, 252, TOP / 2);

  const stats = [
    ['⏱ TIME', world.formatTime(world.time)],
    ['👣 STEPS', String(world.steps)],
    ['☀ SHARDS', `${world.shardsGot}/${world.shards.length}`],
    ['🗺 MAPPED', `${world.exploredPct}%`],
    ['★ SCORE', String(world.score)],
  ];
  let x = 520;
  for (const [label, value] of stats) {
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,243,214,0.55)';
    ctx.fillText(label, x, 18);
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, x, 42);
    x += label.includes('SCORE') ? 110 : 104;
  }
  // Oil bar.
  const oilFrac = Math.max(0, world.oil / world.spec.oil);
  const bx = VIEW.width - 196;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,243,214,0.55)';
  ctx.fillText(`🪔 LANTERN OIL ${Math.ceil(world.oil)}s`, bx, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, bx, 30, 178, 14, 7); ctx.fill();
  ctx.fillStyle = oilFrac < 0.22 ? (Math.sin(now * 8) > 0 ? '#ff4d6d' : '#ff8fa3') : '#ffb347';
  if (oilFrac > 0) { roundRect(ctx, bx, 30, Math.max(14, 178 * oilFrac), 14, 7); ctx.fill(); }
}

function drawSidebar(ctx, world, now) {
  const x0 = VIEW.width - SIDE + 14;
  const biome = world.spec.biome;
  ctx.fillStyle = 'rgba(12,10,22,0.88)';
  roundRect(ctx, VIEW.width - SIDE + 4, TOP + 10, SIDE - 16, VIEW.height - TOP - 20, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = biome.glow;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('🗺  MAP — FILLS AS YOU GO', x0, TOP + 34);

  // Minimap: explored cells light up; you, shards and the gate are marked.
  const mapW = SIDE - 44;
  const mc = Math.min(mapW / world.spec.cols, 300 / world.spec.rows);
  const mw = mc * world.spec.cols;
  const mh = mc * world.spec.rows;
  const mx = x0 + (mapW - mw) / 2;
  const my = TOP + 52;
  ctx.fillStyle = '#08060f';
  roundRect(ctx, mx - 6, my - 6, mw + 12, mh + 12, 8); ctx.fill();
  for (let y = 0; y < world.spec.rows; y++) {
    for (let x = 0; x < world.spec.cols; x++) {
      if (!world.explored[y * world.spec.cols + x]) continue;
      ctx.fillStyle = biome.wallTop;
      ctx.fillRect(mx + x * mc, my + y * mc, mc + 0.5, mc + 0.5);
    }
  }
  const dot = (cx, cy, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(mx + (cx + 0.5) * mc, my + (cy + 0.5) * mc, r, 0, Math.PI * 2); ctx.fill();
  };
  for (const s of world.shards) if (!s.taken) dot(s.x, s.y, '#ffd23f', Math.max(2.5, mc * 0.32));
  dot(world.exit.x, world.exit.y, world.gateOpen ? '#5ee8c0' : '#8d84b8', Math.max(3, mc * 0.38));
  if (world.hunter && world.hunter.active) dot(world.hunter.x, world.hunter.y, '#ff4d6d', Math.max(2.5, mc * 0.3));
  dot(world.player.x, world.player.y, '#ffffff', Math.max(3, mc * 0.36));
  ctx.strokeStyle = '#e4572e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(mx + (world.player.x + 0.5) * mc, my + (world.player.y + 0.5) * mc, Math.max(4.5, mc * 0.5), 0, Math.PI * 2); ctx.stroke();

  let y = my + mh + 34;
  const line = (text, colour = 'rgba(255,243,214,0.85)', font = '600 13.5px system-ui, sans-serif') => {
    ctx.font = font; ctx.fillStyle = colour; ctx.fillText(text, x0, y); y += 23;
  };
  line(world.gateOpen ? '🚪 Gate OPEN — follow the beacon!' : `☀ ${world.shards.length - world.shardsGot} more shard(s) unseal the gate`, world.gateOpen ? '#5ee8c0' : '#ffd23f', '700 13.5px system-ui, sans-serif');
  line(`🧭 Compass: ${'●'.repeat(world.compass)}${'○'.repeat(Math.max(0, 3 - world.compass))}  (Space)`);
  line(`✕ Chalk marks: ${world.chalk.size}/40  (C)`);
  if (world.hunter) line(world.hunter.active ? '👁 The shadow hunter is awake!' : '👁 Something sleeps below…', world.hunter.active ? '#ff8fa3' : 'rgba(255,243,214,0.55)');
  y += 6;
  line('HOW TO PLAY', biome.glow, '800 13px system-ui, sans-serif');
  line('WASD / arrows — walk (hold)');
  line('Click / tap a cell — walk there');
  line('Swipe — step that way');
  line('Space — compass: true route');
  line('C — chalk a dead end · M — mute');
  line('Wrong turns burn oil.');
  line('Flasks refill it (+30s).');
  if (world.best > 0) line(`Best score: ${world.best}`, '#ffd23f');
}

function drawOverlay(ctx, world, now) {
  const cx = (VIEW.width - SIDE) / 2;
  const panel = (title, lines, accent) => {
    ctx.fillStyle = 'rgba(6,4,14,0.72)';
    ctx.fillRect(0, TOP, VIEW.width - SIDE, VIEW.height - TOP);
    const w = 640;
    const h = 120 + lines.length * 30;
    const x = cx - w / 2;
    const y = (VIEW.height - h) / 2 + 20;
    ctx.fillStyle = 'rgba(16,12,30,0.96)';
    roundRect(ctx, x, y, w, h, 18); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText(title, cx, y + 52);
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = '#fff3d6';
    lines.forEach((text, i) => ctx.fillText(text, cx, y + 102 + i * 30));
  };
  if (world.phase === PHASE.TITLE) {
    panel('🏮 LANTERNDEEP', [
      'Descend 12 procedurally generated depths · 4 biomes',
      'Gather 1–3 sun shards a depth to unseal the exit gate',
      'Your map fills as you go — wrong turns burn lantern oil',
      '3 compass pulses, 40 chalk marks, 1 shadow hunter',
      '',
      '▶  Press ENTER or click to descend',
      'WASD / arrows / click / swipe to walk · Space = compass · C = chalk',
    ], '#ffb347');
  } else if (world.phase === PHASE.CLEAR && world.lastClear) {
    const c = world.lastClear;
    panel(`DEPTH ${c.depth} CLEARED ${'★'.repeat(c.stars)}${'☆'.repeat(3 - c.stars)}`, [
      `Time ${world.formatTime(c.time)} · Steps ${c.steps} (shortest route ${c.optimal})`,
      `Map filled ${c.exploredPct}% · Score ${world.score}`,
      '',
      `▶  ENTER — descend to depth ${world.depth + 1} of ${TOTAL_DEPTHS}`,
    ], '#5ee8c0');
  } else if (world.phase === PHASE.WIN) {
    panel('🌅 YOU REACHED THE DAWN', [
      `All ${TOTAL_DEPTHS} depths cleared!`,
      `Total time ${world.formatTime(world.totalTime)} · Total steps ${world.totalSteps}`,
      `Final score ${world.score} · Best ${world.best}`,
      '',
      '▶  ENTER — descend again',
    ], '#ffd23f');
  } else if (world.phase === PHASE.DARK) {
    panel('🕯 THE LANTERN DIED', [
      `The dark took you on depth ${world.depth} of ${TOTAL_DEPTHS}.`,
      `Score ${world.score} · Best ${world.best} · Steps ${world.totalSteps}`,
      '',
      '▶  ENTER — light a new lantern',
    ], '#ff8fa3');
  }
  if (world.messageT > 0 && world.phase === PHASE.PLAY) {
    ctx.font = '700 19px system-ui, sans-serif';
    const w = ctx.measureText(world.message).width + 44;
    ctx.fillStyle = 'rgba(10,8,20,0.88)';
    roundRect(ctx, cx - w / 2, VIEW.height - 58, w, 40, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,71,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#ffe9c4';
    ctx.textAlign = 'center';
    ctx.fillText(world.message, cx, VIEW.height - 37);
  }
}

/** fx: array of {x, y, vx, vy, life, colour} particles in cell coordinates. */
export function drawGame(ctx, world, fx, now) {
  ctx.fillStyle = '#0a0814';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const L = computeLayout(world);
  drawMaze(ctx, world, L, now);
  for (const p of fx) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(L.x + (p.x + 0.5) * L.cell, L.y + (p.y + 0.5) * L.cell, Math.max(2, L.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawHud(ctx, world, now);
  drawSidebar(ctx, world, now);
  drawOverlay(ctx, world, now);
}
