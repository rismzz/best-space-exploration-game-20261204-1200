// STARFALL CHART — Deep Survey: staged screenshot scenes behind ?shot=.
// One clear job: play the real rules forward with the nav computer, so every
// screenshot is a frame a real game actually reaches, deterministically.
import { STEP } from './config.js';
import { autopilotInput, autopilotTarget, createWorld, resetWorld, stepWorld, surveyedCount } from './world.js';

const START_SECONDS = 5; // short: the ship is still beside the first world it charted
const PLAY_SECONDS = 48;
const DISCOVER_LIMIT_SECONDS = 240;
const END_LIMIT_SECONDS = 420;
const SAMPLE = STEP;

/** One autopilot step: survey when parked over a site, shop when docked. */
function pilotStep(world) {
  const input = autopilotInput(world, autopilotTarget(world));
  const s = world.ship;
  // Survey when parked over a site.
  for (const site of world.sites) {
    if (site.surveyed || site.kind === 'station') continue;
    const d = Math.hypot(s.x - site.x, s.y - site.y);
    if (d < site.radius + 40) { input.survey = true; input.up = false; input.down = true; }
  }
  // Shop while docked, then undock and fly on. Clear the pilot's dock request first:
  // it would otherwise undock the ship in the same step it tries to shop.
  if (world.docked) {
    input.survey = false;
    if (s.fuel < 95 && s.credits >= 30) input.buy = 1;
    else if (s.hull < 70 && s.credits >= 25) input.buy = 2;
    else input.survey = true; // undock
  }
  return input;
}

function runFor(world, seconds, stopWhen) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, SAMPLE, pilotStep(world));
    if (stopWhen && stopWhen(world)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: a fresh run drifting toward the first world, title up.
 * play: mid-run, sites charted, log filling.
 * discover: the moment a relic is recovered, banner on screen.
 * end: the run played to its conclusion, win or lose.
 */
export function stageShot(name, world) {
  resetWorld(world);
  if (name === 'play') {
    runFor(world, PLAY_SECONDS);
    return { screen: 'play', best: world.score };
  }
  if (name === 'discover') {
    runFor(world, DISCOVER_LIMIT_SECONDS, (w) => w.ship.artifacts >= 1);
    if (world.ship.artifacts < 1) runFor(world, PLAY_SECONDS); // fallback: a rich mid-run frame
    else runFor(world, 2.2); // let the RELIC banner sit on screen
    return { screen: 'play', best: world.score };
  }
  if (name === 'end') {
    runFor(world, END_LIMIT_SECONDS, (w) => w.phase !== 'play');
    return { screen: 'end', best: world.score };
  }
  runFor(world, START_SECONDS);
  return { screen: 'title', best: 0 };
}

/** A fresh world for screenshots, seeded so the same shot always matches. */
export function shotWorld(seed = 'starfall-1') {
  return createWorld(seed);
}

export { surveyedCount };
