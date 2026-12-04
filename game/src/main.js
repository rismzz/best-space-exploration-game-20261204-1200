// STARFALL CHART — Deep Survey: the shell. Loop, screens, keys, mouse, shots.
// One clear job: own the frame — read input, step the world, draw it, make sound.
import { EVENT_ARTIFACT, EVENT_DISCOVER, EVENT_DOCK, EVENT_HURT, EVENT_LOSE, EVENT_WIN, SCREEN_END, SCREEN_PLAY, SCREEN_TITLE, STEP, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';
import { clamp } from './random.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { cameraFor, draw } from './render.js';
import { createWorld, resetWorld, stepWorld } from './world.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const seed = params.get('seed') || 'starfall-1';
const shotName = params.get('shot');
const status = document.getElementById('status');

const world = createWorld(seed);
world.paused = true; // the title screen floats over the system; the clock starts on launch
const input = createInput(canvas);
const audio = createAudio();
let screen = SCREEN_TITLE;
let time = 0;
let accumulator = 0;
let last = performance.now();
let announced = '';

function announce(text) {
  if (text === announced) return;
  announced = text;
  if (status) status.textContent = text;
}

/** Map a canvas click to a world point and set it as the nav target. */
function clickToWorld() {
  const cam = cameraFor(world, screen, time);
  world.navTarget = { x: input.mouse.clickX + cam.x, y: input.mouse.clickY + cam.y };
  world.autopilot = false;
}

/** Build one frame's world input from the keyboard state. */
function readKeys() {
  const k = input;
  return {
    up: k.isDown('w') || k.isDown('arrowup'),
    left: k.isDown('a') || k.isDown('arrowleft'),
    right: k.isDown('d') || k.isDown('arrowright'),
    down: k.isDown('s') || k.isDown('arrowdown'),
    scan: k.wasPressed('e'),
    survey: k.wasPressed('f'),
    buy: k.wasPressed('1') ? 1 : k.wasPressed('2') ? 2 : k.wasPressed('3') ? 3 : k.wasPressed('4') ? 4 : k.wasPressed('5') ? 5 : 0,
  };
}

function handleEvents(events) {
  if (events & EVENT_DISCOVER) audio.discover();
  if (events & EVENT_ARTIFACT) audio.artifact();
  if (events & EVENT_HURT) audio.hurt();
  if (events & EVENT_DOCK) audio.dock();
  if (events & EVENT_WIN) {
    world.best = Math.max(world.best, world.score);
    audio.win();
    screen = SCREEN_END;
    announce(`Mission complete. Final score ${world.score}. Press R to fly again.`);
  }
  if (events & EVENT_LOSE) {
    world.best = Math.max(world.best, world.score);
    audio.lose();
    screen = SCREEN_END;
    announce(`Mission lost. ${world.endReason} Final score ${world.score}. Press R to fly again.`);
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;

  if (screen === SCREEN_TITLE) {
    audio.unlock();
    if (input.wasPressed('enter') || input.wasPressed(' ')) {
      audio.unlock();
      world.paused = false;
      screen = SCREEN_PLAY;
      announce('Launched. Scan with E, survey with F, dock at Pell Station.');
    }
    // The title floats over a living system: drift the world gently.
    stepWorld(world, dt, {});
    draw(ctx, world, SCREEN_TITLE, time);
  } else if (screen === SCREEN_PLAY) {
    audio.unlock();
    if (input.wasPressed('p')) {
      world.autopilot = !world.autopilot;
      world.navTarget = null;
      announce(world.autopilot ? 'Autopilot engaged.' : 'Autopilot off.');
    }
    if (input.wasPressed('m')) audio.toggleMute();
    if (input.mouse.clicked) clickToWorld();
    if (input.wasPressed('r')) {
      resetWorld(world);
      announce('New run. Scan with E, survey with F.');
    }
    const keys = readKeys();
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const events = stepWorld(world, STEP, keys);
      keys.scan = false;
      keys.survey = false;
      keys.buy = 0;
      handleEvents(events);
      if (screen !== SCREEN_PLAY) break;
    }
    audio.setThrust(world.ship.thrusting ? 1 : 0);
    draw(ctx, world, SCREEN_PLAY, time);
  } else {
    if (input.wasPressed('r') || input.wasPressed('enter')) {
      resetWorld(world);
      screen = SCREEN_PLAY;
      announce('New run. Scan with E, survey with F.');
    }
    draw(ctx, world, SCREEN_END, time);
  }

  input.endFrame();
  requestAnimationFrame(frame);
}

// Deterministic screenshots: stage the scene once, draw one frame, stop.
// The cover frames the ship (not the star drift), and the draw time is picked so the
// title's ENTER prompt is at full brightness instead of mid-pulse.
if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  world.best = staged.best;
  const cam = shotName === 'start'
    ? {
      x: clamp(world.ship.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
      y: clamp(world.ship.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
    }
    : null;
  draw(ctx, world, screen, 0.5236, cam);
  document.title = `STARFALL CHART — shot ${shotName}`;
  window.__shotDone = true;
} else {
  requestAnimationFrame(frame);
}

// Hooks for automated playtests (read-only state, no cheats).
window.__starfall = { world, get screen() { return screen; }, version: 'starfall-1.0' };
