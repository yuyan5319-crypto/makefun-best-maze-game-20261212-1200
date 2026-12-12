// LANTERNDEEP entry point: wires the world rules, canvas renderer, input and synth
// sounds together, runs the frame loop, and stages ?shot= scenes for screenshots.
import { VIEW } from './config.js';
import { World, PHASE, EVENT } from './world.js';
import { drawGame, cellFromPoint } from './render.js';
import { bindInput } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const world = new World(seed);
world.best = Number(localStorage.getItem('lanterndeep-best')) || 0;
const sound = new SoundBank();
const fx = [];
let paused = false;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

function burst(x, y, colour, count = 18) {
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    fx.push({ x, y, vx: Math.cos(ang) * 2.4, vy: Math.sin(ang) * 2.4 - 0.8, life: 0.9, colour });
  }
}

function handleEvents(events) {
  if (events & EVENT.STEP) sound.step();
  if (events & EVENT.BUMP) sound.bump();
  if (events & EVENT.SHARD) { sound.shard(); burst(world.player.x, world.player.y, '#ffd23f'); }
  if (events & EVENT.FLASK) { sound.flask(); burst(world.player.x, world.player.y, '#ff9f43', 10); }
  if (events & EVENT.GATE_OPEN) { sound.gate(); burst(world.exit.x, world.exit.y, '#5ee8c0', 26); }
  if (events & EVENT.CAUGHT) { sound.caught(); burst(world.player.x, world.player.y, '#ff4d6d', 22); }
  if (events & EVENT.CLEAR) { sound.clear(); burst(world.exit.x, world.exit.y, '#5ee8c0', 34); }
  if (events & EVENT.DARK) sound.dark();
  if (events & (EVENT.WIN | EVENT.DARK)) localStorage.setItem('lanterndeep-best', String(world.best));
}

function confirm() {
  sound.wake();
  if (world.phase === PHASE.TITLE || world.phase === PHASE.WIN || world.phase === PHASE.DARK) world.startRun();
  else if (world.phase === PHASE.CLEAR) world.nextDepth();
}

const input = bindInput(canvas, {
  onMove(dir) {
    sound.wake();
    if (world.phase !== PHASE.PLAY) return;
    handleEvents(world.tryMove(dir));
  },
  onTap(clientX, clientY) {
    sound.wake();
    if (world.phase !== PHASE.PLAY) { confirm(); return; }
    const rect = canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * VIEW.width;
    const py = ((clientY - rect.top) / rect.height) * VIEW.height;
    const cell = cellFromPoint(world, px, py);
    if (cell) world.walkTo(cell.x, cell.y);
  },
  onCompass() { sound.wake(); if (world.pulseCompass()) sound.compass(); },
  onChalk() { if (world.phase === PHASE.PLAY) { world.dropChalk(); sound.chalk(); } },
  onMute() { sound.muted = !sound.muted; world.say(sound.muted ? 'Sound off.' : 'Sound on.'); },
  onRestart() { sound.wake(); world.startRun(); },
  onConfirm: confirm,
  onPause() { paused = !paused; world.say(paused ? 'Paused — P to resume.' : ''); },
});

const shot = params.get('shot');
if (shot) stageShot(shot, world);

// Auto-pause when the tab loses focus: lantern oil should only burn while you play.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && world.phase === PHASE.PLAY && !paused) {
    paused = true;
    world.say('Paused — P to resume.');
  }
});
window.addEventListener('blur', () => {
  if (world.phase === PHASE.PLAY && !paused) {
    paused = true;
    world.say('Paused — P to resume.');
  }
});

const status = document.getElementById('status');
let last = performance.now();
let statusT = 0;
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!paused && !shot) {
    input.repeatHeld();
    handleEvents(world.update(dt));
  }
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt; p.life -= dt;
    if (p.life <= 0) fx.splice(i, 1);
  }
  drawGame(ctx, world, fx, nowMs / 1000);
  statusT += dt;
  if (status && statusT > 0.5) {
    statusT = 0;
    status.textContent = `Depth ${world.depth}, ${world.shardsGot} of ${world.shards.length} shards, ${world.steps} steps, oil ${Math.ceil(world.oil)} seconds.`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
