// STARFALL CHART — Deep Survey: the world and its rules. Pure logic, no DOM.
// One clear job: own the state (ship, sites, asteroids, flares, log) and step it forward.
import {
  AUTOPILOT_ARRIVE, BASE_SCAN_RADIUS, DOCK_FUEL_AMOUNT, DOCK_PRICES, DOCK_REPAIR_AMOUNT,
  EVENT_ARTIFACT, EVENT_DISCOVER, EVENT_DOCK, EVENT_HURT, EVENT_LOSE,
  EVENT_NONE, EVENT_WIN, FLARE_ACTIVE_SECONDS, FLARE_WARN_SECONDS,
  MISSION_TIME, SCAN_COOLDOWN, SHIP, STAR,
  SURVEY_TIME, UPGRADED_SCAN_RADIUS, WORLD_H, WORLD_W,
} from './config.js';
import { angleDiff, clamp, dist, intRange, range, rngFromSeed } from './random.js';

// Eight named places, inner (safe, poor) to outer (rich, dangerous).
// yields: what a completed survey banks. artifact: a relic that also grants a free upgrade.
function buildSites() {
  return [
    {
      id: 'pell', name: 'PELL STATION', kind: 'station', x: 1320, y: 880, radius: 58,
      color: '#9fd8ff', sector: 'INNER RING', yields: {}, surveyed: false, revealed: true,
      blurb: 'Fuel, repairs and upgrades. Dock with F.',
    },
    {
      id: 'vellmoor', name: 'VELLMOOR', kind: 'rock', x: 2150, y: 760, radius: 52,
      color: '#c98f5f', sector: 'INNER RING', yields: { ore: 40, credits: 25 },
      surveyed: false, revealed: false, blurb: 'Rust-red highlands, rich in ore.',
    },
    {
      id: 'kestrel', name: 'KESTREL REACH', kind: 'gas', x: 2450, y: 1560, radius: 86,
      color: '#e8b64c', sector: 'MID BELT', yields: { fuel: 45, data: 12 },
      surveyed: false, revealed: false, blurb: 'A banded giant. Skim fuel from its clouds.',
    },
    {
      id: 'thale', name: 'THALE DRIFT', kind: 'ice', x: 1080, y: 1680, radius: 48,
      color: '#a8e6f0', sector: 'MID BELT', yields: { data: 30, ore: 15 },
      surveyed: false, revealed: false, blurb: 'Frozen telemetry archives under the ice.',
    },
    {
      id: 'iona', name: 'IONA SHELF', kind: 'ruins', x: 2830, y: 880, radius: 54,
      color: '#b48ce8', sector: 'MID BELT', yields: { data: 20, artifact: 1 },
      surveyed: false, revealed: false, blurb: 'Old ruins. Something here predates us.',
    },
    {
      id: 'rook', name: 'ROOK HOLLOW', kind: 'field', x: 880, y: 640, radius: 62,
      color: '#8a94a6', sector: 'OUTER DARK', yields: { ore: 60, credits: 40 },
      surveyed: false, revealed: false, blurb: 'A shattered world. Ore everywhere, rocks too.',
    },
    {
      id: 'sable', name: 'SABLE FEN', kind: 'storm', x: 3020, y: 1840, radius: 58,
      color: '#e86a8a', sector: 'OUTER DARK', yields: { artifact: 1, credits: 50 },
      surveyed: false, revealed: false, blurb: 'Storm-wracked. A relic sleeps in the murk.',
    },
    {
      id: 'aurum', name: 'AURUM VEIL', kind: 'veil', x: 3300, y: 470, radius: 50,
      color: '#ffd76a', sector: 'FAR REACH', yields: { artifact: 1, credits: 80, ore: 40 },
      surveyed: false, revealed: false, blurb: 'The farthest charted light. The richest find.',
    },
  ];
}

function describeYield(site) {
  const parts = [];
  const y = site.yields;
  if (y.fuel) parts.push(`+${y.fuel} fuel`);
  if (y.credits) parts.push(`+${y.credits} cr`);
  if (y.ore) parts.push(`+${y.ore} ore`);
  if (y.data) parts.push(`+${y.data} data`);
  if (y.artifact) parts.push('RELIC x1');
  return parts.join(' · ') || 'charted';
}

/** A fresh world for `seed`. Every run from the same seed builds the same system. */
export function createWorld(seed = 'starfall-1') {
  const rng = rngFromSeed(seed);
  const sites = buildSites();

  // Asteroid belts: rings that orbit their centre, so they stay where the chart says.
  // A sparse ring around the star, a dense one around Rook Hollow (kept clear of the
  // survey spot itself, so charting Rook is dangerous but not a pummelling).
  const asteroids = [];
  const rook = sites.find((s) => s.id === 'rook');
  for (let i = 0; i < 26; i += 1) {
    const a = range(rng, 0, Math.PI * 2);
    const r = range(rng, 640, 980);
    asteroids.push(makeOrbitAsteroid(rng, STAR.x, STAR.y, r, a));
  }
  for (let i = 0; i < 16; i += 1) {
    const a = range(rng, 0, Math.PI * 2);
    const r = range(rng, 220, 340);
    asteroids.push(makeOrbitAsteroid(rng, rook.x, rook.y, r, a));
  }
  for (let i = 0; i < 12; i += 1) {
    asteroids.push(makeAsteroid(rng, range(rng, 300, WORLD_W - 300), range(rng, 300, WORLD_H - 300), 8, 20));
  }

  return {
    seed,
    rng, // the world's own generator: flares stay deterministic per seed
    paused: false, // true while the title screen floats over the system
    phase: 'play', // play | won | lost
    endReason: '',
    elapsed: 0,
    timeLeft: MISSION_TIME,
    ship: {
      x: 1320, y: 1010, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: 100, hull: 100, credits: 40, ore: 0, data: 0, artifacts: 0,
      thrusting: false, turning: 0,
    },
    upgrades: { scanner: false, engine: false, plating: false },
    sites,
    asteroids,
    log: [],
    banner: null,
    scan: { cooldown: 0, ping: null },
    survey: null, // { site, progress }
    docked: false,
    navTarget: null,
    autopilot: false,
    flare: { phase: 'calm', timer: 44 },
    inRadiation: false,
    hurtCooldown: 0,
    shake: 0,
    score: 0,
    best: 0,
  };
}

function makeAsteroid(rng, x, y, minR, maxR) {
  const verts = [];
  const count = intRange(rng, 7, 9);
  for (let i = 0; i < count; i += 1) {
    verts.push({ a: (i / count) * Math.PI * 2, r: range(rng, 0.7, 1.15) });
  }
  return {
    x, y, vx: range(rng, -9, 9), vy: range(rng, -9, 9),
    radius: range(rng, minR, maxR), rot: range(rng, 0, Math.PI * 2),
    spin: range(rng, -0.4, 0.4), verts, orbit: null,
  };
}

/** A belt rock: it circles its centre forever instead of drifting away. */
function makeOrbitAsteroid(rng, cx, cy, radius, angle) {
  const rock = makeAsteroid(rng, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, 8, 22);
  rock.vx = 0; rock.vy = 0;
  rock.orbit = { cx, cy, r: radius, angle, angSpeed: range(rng, -0.045, 0.045) || 0.02 };
  return rock;
}

export function surveyedCount(world) {
  return world.sites.filter((s) => s.surveyed).length;
}

export function computeScore(world) {
  const s = world.ship;
  let score = s.credits + s.ore * 2 + s.data * 3 + s.artifacts * 150 + surveyedCount(world) * 25;
  if (world.phase === 'won') score += Math.round(world.timeLeft) * 2;
  return score;
}

export function pushLog(world, text, kind = 'info') {
  world.log.push({ t: world.elapsed, text, kind });
  if (world.log.length > 9) world.log.splice(0, world.log.length - 9);
}

function setBanner(world, text, sub = '') {
  world.banner = { text, sub, t: 4 };
}

function applyDamage(world, amount, cause) {
  const reduced = world.upgrades.plating ? amount * 0.5 : amount;
  world.ship.hull = Math.max(0, world.ship.hull - reduced);
  world.shake = Math.min(10, world.shake + 5);
  if (cause) pushLog(world, `${cause} — hull ${Math.round(world.ship.hull)}%`, 'warn');
  return EVENT_HURT;
}

function sheltered(world) {
  const s = world.ship;
  return world.sites.some((site) => dist(s.x, s.y, site.x, site.y) < site.radius + 160);
}

function nearestUnsurveyed(world, fromX, fromY) {
  let best = null;
  let bestD = Infinity;
  for (const site of world.sites) {
    if (site.surveyed || site.kind === 'station') continue;
    const d = dist(fromX, fromY, site.x, site.y);
    if (d < bestD) { bestD = d; best = site; }
  }
  return best;
}

function station(world) {
  return world.sites.find((s) => s.id === 'pell');
}

/**
 * The nav computer: flies the ship toward `target` with arrive damping, and steers
 * around rocks ahead. Used by the autopilot key (P), the click-to-fly target and the
 * screenshot scenes, so all three fly the same way a player does.
 */
export function autopilotInput(world, target) {
  const s = world.ship;
  const input = { up: false, left: false, right: false, down: false, scan: false, survey: false, buy: 0 };
  if (world.docked) return input; // docked: shopping is the docked branch's job, not the pilot's
  if (!target) return input;
  const d = dist(s.x, s.y, target.x, target.y);
  const want = Math.atan2(target.y - s.y, target.x - s.x);
  // Dodge: if a rock sits ahead within 150 px, bias the heading sideways.
  let dodge = 0;
  for (const rock of world.asteroids) {
    const rd = dist(s.x, s.y, rock.x, rock.y);
    if (rd < 190 + rock.radius) {
      const ahead = Math.cos(angleDiff(s.angle, Math.atan2(rock.y - s.y, rock.x - s.x)));
      if (ahead > 0.35) dodge = angleDiff(s.angle, Math.atan2(rock.y - s.y, rock.x - s.x)) >= 0 ? -1 : 1;
    }
  }
  const diff = angleDiff(s.angle, want) + dodge * 0.7;
  // Star avoidance: never plot a course through the burn zone.
  const dStar = dist(s.x, s.y, STAR.x, STAR.y);
  let starDodge = 0;
  if (dStar < 520) {
    const away = Math.atan2(s.y - STAR.y, s.x - STAR.x);
    starDodge = angleDiff(s.angle, away) >= 0 ? 0.9 : -0.9;
  }
  const steer = diff + starDodge;
  if (steer > 0.12) input.right = true;
  else if (steer < -0.12) input.left = true;
  const speed = Math.hypot(s.vx, s.vy);
  const arrive = clamp(d / 260, 0.25, 1);
  if (d > AUTOPILOT_ARRIVE && Math.abs(diff) < 0.6 && speed < SHIP.maxSpeed * arrive + 60) input.up = true;
  if (d < 170 && speed > 130) input.down = true; // retro burn to arrive gently
  // The nav computer scans on its own, and docks when home is the destination.
  if (world.sites.some((site) => !site.revealed) && world.scan.cooldown <= 0) input.scan = true;
  if (target && target.kind === 'station' && d < target.radius + SHIP.surveyRange) input.survey = true;
  // Survey when parked over a chartable site: hold position and run the channel.
  for (const site of world.sites) {
    if (site.surveyed || site.kind === 'station') continue;
    if (dist(s.x, s.y, site.x, site.y) < site.radius + SHIP.surveyRange) {
      input.survey = true;
      input.up = false;
      input.down = true;
    }
  }
  return input;
}

/** Distance from the star to the straight line from (ax, ay) to (bx, by), and its closest point. */
function starClearance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((STAR.x - ax) * dx + (STAR.y - ay) * dy) / len2 : 0;
  t = clamp(t, 0, 1);
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return { dist: dist(cx, cy, STAR.x, STAR.y), cx, cy };
}

/** Where the autopilot wants to go next: nearest uncharted site, or the station when dry or hurt. */
export function autopilotTarget(world) {
  const s = world.ship;
  // A flare means shelter: the nearest world, whatever the chart says.
  if (world.flare.phase === 'warn' || world.flare.phase === 'active') {
    let best = null;
    let bestD = Infinity;
    for (const site of world.sites) {
      const d = dist(s.x, s.y, site.x, site.y);
      if (d < bestD) { bestD = d; best = site; }
    }
    return best;
  }
  if ((s.fuel < 32 || s.hull < 55) && surveyedCount(world) < world.sites.length) return station(world);
  const next = nearestUnsurveyed(world, s.x, s.y);
  const dest = next || station(world);
  // Never plot a course through the burn zone: detour around the star instead.
  const clear = starClearance(s.x, s.y, dest.x, dest.y);
  if (clear.dist < 430) {
    // Steer around the far side of the star from the plotted line.
    let nx = (clear.cx - STAR.x) / Math.max(1, clear.dist);
    let ny = (clear.cy - STAR.y) / Math.max(1, clear.dist);
    if (clear.dist < 50) {
      // Dead on the star: pick a perpendicular and go around it.
      const dx = (dest.x - s.x) / Math.max(1, dist(s.x, s.y, dest.x, dest.y));
      const dy = (dest.y - s.y) / Math.max(1, dist(s.x, s.y, dest.x, dest.y));
      nx = -dy; ny = dx;
    }
    return { id: 'waypoint', name: 'DETOUR', kind: 'waypoint', x: clear.cx + nx * 560, y: clear.cy + ny * 560, radius: 0 };
  }
  if (next && next.revealed) return next;
  if (next) return next; // fly toward the whisper even before the scan lands
  return station(world);
}

function doScan(world) {
  const s = world.ship;
  if (world.scan.cooldown > 0 || s.fuel < SHIP.scanCost || world.docked) return EVENT_NONE;
  s.fuel -= SHIP.scanCost;
  world.scan.cooldown = SCAN_COOLDOWN;
  const radius = world.upgrades.scanner ? UPGRADED_SCAN_RADIUS : BASE_SCAN_RADIUS;
  world.scan.ping = { x: s.x, y: s.y, r: 0, max: radius };
  let found = 0;
  for (const site of world.sites) {
    if (site.revealed) continue;
    if (dist(s.x, s.y, site.x, site.y) < radius + site.radius) {
      site.revealed = true;
      found += 1;
      pushLog(world, `Ping: ${site.name} — ${site.blurb}`, 'find');
    }
  }
  if (found === 0) pushLog(world, 'Ping: no new signals in range.', 'info');
  return EVENT_NONE;
}

function finishSurvey(world, site) {
  const s = world.ship;
  site.surveyed = true;
  const y = site.yields;
  s.fuel = clamp(s.fuel + (y.fuel || 0), 0, 100);
  s.credits += y.credits || 0;
  s.ore += y.ore || 0;
  s.data += y.data || 0;
  world.score = computeScore(world);
  if (y.artifact) {
    s.artifacts += 1;
    // A relic grants a free upgrade, cycling scanner -> engine -> plating.
    const grant = !world.upgrades.scanner ? 'scanner' : !world.upgrades.engine ? 'engine' : 'plating';
    world.upgrades[grant] = true;
    const names = { scanner: 'LONG-RANGE SCANNER', engine: 'ION ENGINE Mk II', plating: 'ABLATIVE PLATING' };
    pushLog(world, `RELIC recovered at ${site.name}! ${names[grant]} online.`, 'good');
    setBanner(world, 'RELIC RECOVERED', `${site.name} — ${names[grant]} online`);
  } else {
    pushLog(world, `Surveyed ${site.name}: ${describeYield(site)}.`, 'good');
    setBanner(world, 'SITE CHARTED', `${site.name} — ${describeYield(site)}`);
  }
  // The win check belongs here, past both branches: the last site may hold a relic.
  if (surveyedCount(world) === world.sites.length) {
    world.phase = 'won';
    world.endReason = 'All eight sites charted.';
    world.score = computeScore(world);
    return EVENT_WIN | (y.artifact ? EVENT_ARTIFACT : EVENT_DISCOVER);
  }
  return y.artifact ? EVENT_ARTIFACT : EVENT_DISCOVER;
}

function tryDock(world) {
  const s = world.ship;
  const st = station(world);
  if (dist(s.x, s.y, st.x, st.y) > st.radius + SHIP.surveyRange) return EVENT_NONE;
  world.docked = true;
  world.navTarget = null;
  s.vx = 0; s.vy = 0;
  pushLog(world, 'Docked at PELL STATION — 1 fuel · 2 repair · 3 scanner · 4 engine · 5 plating · F undock.', 'info');
  setBanner(world, 'DOCKED', 'PELL STATION — outfitters open');
  // Docking charts the station itself: it is the eighth site on the chart.
  if (!st.surveyed) {
    st.surveyed = true;
    pushLog(world, 'PELL STATION charted — home base logged.', 'good');
    world.score = computeScore(world);
    if (surveyedCount(world) === world.sites.length) {
      world.phase = 'won';
      world.endReason = 'All eight sites charted.';
      world.score = computeScore(world);
      return EVENT_DOCK | EVENT_WIN;
    }
  }
  return EVENT_DOCK;
}

function buyDock(world, key) {
  const s = world.ship;
  const p = DOCK_PRICES;
  const fail = (what) => { pushLog(world, `Cannot buy ${what}: not enough credits.`, 'warn'); return EVENT_NONE; };
  if (key === 1) {
    if (s.credits < p.fuel || s.fuel >= 100) return s.fuel >= 100 ? EVENT_NONE : fail('fuel');
    s.credits -= p.fuel; s.fuel = clamp(s.fuel + DOCK_FUEL_AMOUNT, 0, 100);
    pushLog(world, `Refuelled +${DOCK_FUEL_AMOUNT} — fuel ${Math.round(s.fuel)}%.`, 'good');
  } else if (key === 2) {
    if (s.credits < p.repair || s.hull >= 100) return s.hull >= 100 ? EVENT_NONE : fail('repairs');
    s.credits -= p.repair; s.hull = clamp(s.hull + DOCK_REPAIR_AMOUNT, 0, 100);
    pushLog(world, `Hull patched +${DOCK_REPAIR_AMOUNT} — hull ${Math.round(s.hull)}%.`, 'good');
  } else if (key === 3) {
    if (world.upgrades.scanner) return EVENT_NONE;
    if (s.credits < p.scanner) return fail('scanner');
    s.credits -= p.scanner; world.upgrades.scanner = true;
    pushLog(world, 'LONG-RANGE SCANNER installed — scan reach 920.', 'good');
  } else if (key === 4) {
    if (world.upgrades.engine) return EVENT_NONE;
    if (s.credits < p.engine) return fail('engine');
    s.credits -= p.engine; world.upgrades.engine = true;
    pushLog(world, 'ION ENGINE Mk II installed — fuel burn -35%.', 'good');
  } else if (key === 5) {
    if (world.upgrades.plating) return EVENT_NONE;
    if (s.credits < p.plating) return fail('plating');
    s.credits -= p.plating; world.upgrades.plating = true;
    pushLog(world, 'ABLATIVE PLATING installed — hazard damage halved.', 'good');
  }
  world.score = computeScore(world);
  return EVENT_NONE;
}

function stepFlare(world, dt) {
  const f = world.flare;
  if (f.phase === 'calm') {
    f.timer -= dt;
    if (f.timer <= 0) {
      f.phase = 'warn'; f.timer = FLARE_WARN_SECONDS;
      pushLog(world, 'SOLAR FLARE INCOMING — shelter near a world or dock!', 'warn');
      setBanner(world, 'SOLAR FLARE INCOMING', 'Shelter near a world — 6s');
    }
  } else if (f.phase === 'warn') {
    f.timer -= dt;
    if (f.timer <= 0) { f.phase = 'active'; f.timer = FLARE_ACTIVE_SECONDS; }
  } else {
    f.timer -= dt;
    if (!world.docked && !sheltered(world)) {
      const ev = applyDamage(world, 2 * dt, 'Flare radiation');
      if (ev && world.ship.hull <= 0) return ev;
    }
    if (f.timer <= 0) { f.phase = 'calm'; f.timer = 40 + world.rng() * 20; }
  }
  return EVENT_NONE;
}

/**
 * Advance the world by `dt` seconds. `input` carries the frame's keys:
 * { up, left, right, down, scan, survey, buy, nav, autopilot }.
 * Returns a bitmask of EVENT_* flags for sound and UI.
 */
export function stepWorld(world, dt, input = {}) {
  let events = EVENT_NONE;
  const s = world.ship;

  // Ambient motion always runs, even on the title screen.
  for (const rock of world.asteroids) {
    if (rock.orbit) {
      rock.orbit.angle += rock.orbit.angSpeed * dt;
      rock.x = rock.orbit.cx + Math.cos(rock.orbit.angle) * rock.orbit.r;
      rock.y = rock.orbit.cy + Math.sin(rock.orbit.angle) * rock.orbit.r;
    } else {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
    }
    rock.rot += rock.spin * dt;
    if (rock.x < -80) rock.x = WORLD_W + 80;
    if (rock.x > WORLD_W + 80) rock.x = -80;
    if (rock.y < -80) rock.y = WORLD_H + 80;
    if (rock.y > WORLD_H + 80) rock.y = -80;
  }
  if (world.banner) { world.banner.t -= dt; if (world.banner.t <= 0) world.banner = null; }
  if (world.scan.ping) {
    world.scan.ping.r += dt * 620;
    if (world.scan.ping.r > world.scan.ping.max) world.scan.ping = null;
  }
  if (world.scan.cooldown > 0) world.scan.cooldown -= dt;
  if (world.hurtCooldown > 0) world.hurtCooldown -= dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 22);
  // Paused (title screen): the system drifts, but the mission clock does not run.
  if (world.paused || world.phase !== 'play') return events;

  world.elapsed += dt;
  world.timeLeft -= dt;
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    world.phase = 'lost';
    world.endReason = 'The mission clock ran out.';
    world.score = computeScore(world);
    return events | EVENT_LOSE;
  }

  // Docked: only shop keys and undock work; the clock still ticks. The nav computer,
  // when engaged, shops for itself: refuel, patch up, then fly on.
  if (world.docked) {
    if (input.survey) { world.docked = false; pushLog(world, 'Undocked. Fly safe, surveyor.', 'info'); }
    else if (input.buy) buyDock(world, input.buy);
    else if (world.autopilot) {
      if (s.fuel < 95 && s.credits >= DOCK_PRICES.fuel) buyDock(world, 1);
      else if (s.hull < 70 && s.credits >= DOCK_PRICES.repair) buyDock(world, 2);
      else { world.docked = false; pushLog(world, 'Undocked. Fly safe, surveyor.', 'info'); }
    }
    return events;
  }

  // Autopilot / nav target steer the ship; manual keys override them.
  let nav = input;
  if (world.autopilot) nav = autopilotInput(world, autopilotTarget(world));
  else if (world.navTarget && !input.up && !input.left && !input.right) {
    nav = autopilotInput(world, world.navTarget);
    if (dist(s.x, s.y, world.navTarget.x, world.navTarget.y) < AUTOPILOT_ARRIVE) world.navTarget = null;
  }
  // The nav computer may also scan and dock on its own.
  if (nav.scan) input.scan = true;
  if (nav.survey) input.survey = true;

  s.thrusting = false;
  s.turning = 0;
  if (nav.left) { s.angle -= SHIP.turn * dt; s.turning = -1; }
  if (nav.right) { s.angle += SHIP.turn * dt; s.turning = 1; }
  if (nav.down) { s.vx *= (1 - 2.2 * dt); s.vy *= (1 - 2.2 * dt); }
  if (nav.up && s.fuel > 0) {
    const burn = world.upgrades.engine ? SHIP.fuelBurn * 0.65 : SHIP.fuelBurn;
    s.fuel = Math.max(0, s.fuel - burn * dt);
    s.vx += Math.cos(s.angle) * SHIP.accel * dt;
    s.vy += Math.sin(s.angle) * SHIP.accel * dt;
    s.thrusting = true;
  }
  const speed = Math.hypot(s.vx, s.vy);
  if (speed > SHIP.maxSpeed) { s.vx *= SHIP.maxSpeed / speed; s.vy *= SHIP.maxSpeed / speed; }

  // Star gravity: a gentle pull in, and a slingshot ring that pays you back for the risk.
  const dStar = dist(s.x, s.y, STAR.x, STAR.y);
  if (dStar < 1000 && dStar > 10) {
    const pull = 55 * (1 - dStar / 1000);
    s.vx += ((STAR.x - s.x) / dStar) * pull * dt;
    s.vy += ((STAR.y - s.y) / dStar) * pull * dt;
  }
  if (dStar > 300 && dStar < 560 && speed > 60) {
    s.vx += (s.vx / speed) * 42 * dt;
    s.vy += (s.vy / speed) * 42 * dt;
  }
  s.x = clamp(s.x + s.vx * dt, 20, WORLD_W - 20);
  s.y = clamp(s.y + s.vy * dt, 20, WORLD_H - 20);

  // Radiation close to the star.
  world.inRadiation = dStar < 320;
  if (world.inRadiation) {
    events |= applyDamage(world, 5 * dt, 'Star radiation');
    if (world.ship.hull <= 0) { world.phase = 'lost'; world.endReason = 'The ship burned in Ember Prime.'; world.score = computeScore(world); return events | EVENT_LOSE; }
  }

  // Asteroid strikes.
  if (world.hurtCooldown <= 0) {
    for (const rock of world.asteroids) {
      if (dist(s.x, s.y, rock.x, rock.y) < rock.radius + SHIP.radius) {
        world.hurtCooldown = 1.2;
        const nx = (s.x - rock.x) / Math.max(1, dist(s.x, s.y, rock.x, rock.y));
        const ny = (s.y - rock.y) / Math.max(1, dist(s.x, s.y, rock.x, rock.y));
        s.vx = nx * 170; s.vy = ny * 170;
        events |= applyDamage(world, 5, 'Rock strike');
        if (world.ship.hull <= 0) { world.phase = 'lost'; world.endReason = 'Hull breached by an asteroid.'; world.score = computeScore(world); return events | EVENT_LOSE; }
        break;
      }
    }
  }

  // Solar flare cycle.
  events |= stepFlare(world, dt);
  if (world.ship.hull <= 0 && world.phase === 'play') {
    world.phase = 'lost'; world.endReason = 'The ship was lost to the flare.'; world.score = computeScore(world);
    return events | EVENT_LOSE;
  }

  // Scan ping.
  if (input.scan) doScan(world);

  // Survey channel: press F near a site to start; it runs while you hold position.
  if (world.survey) {
    const site = world.survey.site;
    if (dist(s.x, s.y, site.x, site.y) > site.radius + SHIP.surveyRange) {
      world.survey = null;
      pushLog(world, 'Survey interrupted — hold position.', 'warn');
    } else {
      world.survey.progress += dt / SURVEY_TIME;
      if (world.survey.progress >= 1) {
        world.survey = null;
        events |= finishSurvey(world, site);
        if (world.phase !== 'play') return events;
      }
    }
  } else if (input.survey) {
    // The station is always dockable, charted or not: check it before the survey loop,
    // which skips sites already charted.
    const st = station(world);
    if (dist(s.x, s.y, st.x, st.y) < st.radius + SHIP.surveyRange) {
      events |= tryDock(world);
    } else {
      for (const site of world.sites) {
        if (site.surveyed) continue;
        if (dist(s.x, s.y, site.x, site.y) < site.radius + SHIP.surveyRange) {
          if (site.kind === 'station') { events |= tryDock(world); }
          else { world.survey = { site, progress: 0 }; pushLog(world, `Surveying ${site.name}…`, 'info'); }
          break;
        }
      }
    }
  }

  world.score = computeScore(world);
  return events;
}

/** Reset the world to a fresh run of the same seed. */
export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  fresh.best = world.best;
  Object.keys(fresh).forEach((k) => { world[k] = fresh[k]; });
}
