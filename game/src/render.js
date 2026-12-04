// STARFALL CHART — Deep Survey: everything drawn on the canvas.
// One clear job: turn a world state into a readable frame — map, HUD, log, screens.
import { COLORS, SCREEN_END, SCREEN_PLAY, SCREEN_TITLE, STAR, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';
import { clamp, dist, rngFromSeed, range } from './random.js';
import { surveyedCount } from './world.js';

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
const MONO = '"SF Mono", "Cascadia Code", Menlo, Consolas, monospace';

let starfield = null;
let nebulae = null;

function buildBackdrop(seed) {
  const rng = rngFromSeed(`backdrop-${seed}`);
  starfield = [[], [], []];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [260, 170, 90][layer];
    for (let i = 0; i < count; i += 1) {
      starfield[layer].push({
        x: range(rng, 0, WORLD_W), y: range(rng, 0, WORLD_H),
        r: range(rng, 0.5, 1.4 + layer * 0.5), tw: range(rng, 0, Math.PI * 2),
      });
    }
  }
  nebulae = [];
  const hues = ['#173a5e', '#3a1c4e', '#0f4a3a', '#4e2c14'];
  for (let i = 0; i < 9; i += 1) {
    nebulae.push({
      x: range(rng, 0, WORLD_W), y: range(rng, 0, WORLD_H),
      r: range(rng, 260, 560), color: hues[i % hues.length],
    });
  }
}

/** Where the camera looks: follows the ship, drifting slowly on the title screen. */
export function cameraFor(world, screen, time) {
  if (screen === SCREEN_TITLE) {
    return {
      x: clamp(STAR.x + Math.cos(time * 0.05) * 420 - VIEW_W / 2, 0, WORLD_W - VIEW_W),
      y: clamp(STAR.y + Math.sin(time * 0.04) * 260 - VIEW_H / 2, 0, WORLD_H - VIEW_H),
    };
  }
  const s = world.ship;
  return {
    x: clamp(s.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
    y: clamp(s.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
  };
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

function drawBackground(ctx, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, COLORS.bg);
  grad.addColorStop(1, COLORS.bgDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (!nebulae) return;
  for (const neb of nebulae) {
    const sx = neb.x - cam.x;
    const sy = neb.y - cam.y;
    if (sx < -neb.r || sx > VIEW_W + neb.r || sy < -neb.r || sy > VIEW_H + neb.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r);
    g.addColorStop(0, neb.color + '30');
    g.addColorStop(1, neb.color + '00');
    ctx.fillStyle = g;
    ctx.fillRect(sx - neb.r, sy - neb.r, neb.r * 2, neb.r * 2);
  }
  const parallax = [0.25, 0.5, 0.8];
  for (let layer = 0; layer < 3; layer += 1) {
    for (const st of starfield[layer]) {
      const sx = (st.x - cam.x * parallax[layer]) % WORLD_W;
      const sy = (st.y - cam.y * parallax[layer]) % WORLD_H;
      const px = sx < 0 ? sx + WORLD_W : sx;
      const py = sy < 0 ? sy + WORLD_H : sy;
      if (px > VIEW_W || py > VIEW_H) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.7 + st.tw);
      ctx.fillStyle = `rgba(220, 235, 255, ${0.35 + 0.55 * twinkle})`;
      ctx.fillRect(px, py, st.r, st.r);
    }
  }
}

function drawStar(ctx, cam, time) {
  const sx = STAR.x - cam.x;
  const sy = STAR.y - cam.y;
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, STAR.radius * 3.2);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
  glow.addColorStop(0.35, 'rgba(255, 150, 60, 0.18)');
  glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - STAR.radius * 3.2, sy - STAR.radius * 3.2, STAR.radius * 6.4, STAR.radius * 6.4);
  const body = ctx.createRadialGradient(sx - 30, sy - 30, 10, sx, sy, STAR.radius);
  body.addColorStop(0, '#fff3c4');
  body.addColorStop(0.55, '#ffc65e');
  body.addColorStop(1, '#ff8c2e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, STAR.radius, 0, Math.PI * 2);
  ctx.fill();
  // Slow corona spikes.
  ctx.strokeStyle = 'rgba(255, 200, 110, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i += 1) {
    const a = time * 0.12 + (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * STAR.radius * 0.95, sy + Math.sin(a) * STAR.radius * 0.95);
    ctx.lineTo(sx + Math.cos(a) * STAR.radius * 1.25, sy + Math.sin(a) * STAR.radius * 1.25);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd76a';
  ctx.font = `600 13px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText('EMBER PRIME', sx, sy + STAR.radius + 22);
}

function siteSurface(ctx, site, sx, sy, time) {
  const rng = rngFromSeed(`site-${site.id}`);
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, site.radius, 0, Math.PI * 2);
  ctx.clip();
  const g = ctx.createRadialGradient(sx - site.radius * 0.4, sy - site.radius * 0.4, 4, sx, sy, site.radius);
  g.addColorStop(0, site.color);
  g.addColorStop(1, '#0a0f1e');
  ctx.fillStyle = g;
  ctx.fillRect(sx - site.radius, sy - site.radius, site.radius * 2, site.radius * 2);
  // Craters / patches, fixed per site so the planet reads the same every frame.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let i = 0; i < 9; i += 1) {
    const a = rng() * Math.PI * 2;
    const rr = rng() * site.radius * 0.7;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 3 + rng() * site.radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  for (let i = 0; i < 5; i += 1) {
    const a = rng() * Math.PI * 2;
    const rr = rng() * site.radius * 0.7;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 2 + rng() * site.radius * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSites(ctx, world, cam, time) {
  const s = world.ship;
  for (const site of world.sites) {
    const sx = site.x - cam.x;
    const sy = site.y - cam.y;
    if (sx < -160 || sx > VIEW_W + 160 || sy < -160 || sy > VIEW_H + 160) continue;
    const dShip = dist(s.x, s.y, site.x, site.y);
    if (!site.revealed && dShip > 900) continue; // uncharted and far: nothing to see yet
    if (!site.revealed) {
      // A sensor whisper: dotted outline, no name, no riches.
      ctx.strokeStyle = 'rgba(159, 216, 255, 0.45)';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, site.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(159, 216, 255, 0.75)';
      ctx.font = `600 12px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText('? UNCHARTED SIGNAL', sx, sy + site.radius + 18);
      continue;
    }
    // Atmosphere halo.
    const halo = ctx.createRadialGradient(sx, sy, site.radius * 0.8, sx, sy, site.radius * 1.5);
    halo.addColorStop(0, site.color + '22');
    halo.addColorStop(1, site.color + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - site.radius * 1.5, sy - site.radius * 1.5, site.radius * 3, site.radius * 3);
    if (site.kind === 'station') {
      ctx.strokeStyle = site.color;
      ctx.lineWidth = 3;
      ctx.strokeRect(sx - 34, sy - 18, 68, 36);
      ctx.fillStyle = site.color;
      ctx.fillRect(sx - 46, sy - 6, 12, 12);
      ctx.fillRect(sx + 34, sy - 6, 12, 12);
      ctx.fillStyle = '#06202f';
      ctx.font = `700 11px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText('STN', sx, sy + 4);
    } else {
      siteSurface(ctx, site, sx, sy, time);
      if (site.kind === 'gas') {
        ctx.strokeStyle = 'rgba(232, 182, 76, 0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(sx, sy, site.radius * 1.5, site.radius * 0.32, -0.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (site.kind === 'field') {
        ctx.fillStyle = '#c8d0dc';
        for (let i = 0; i < 10; i += 1) {
          const a = (i / 10) * Math.PI * 2 + time * 0.05;
          ctx.fillRect(sx + Math.cos(a) * site.radius * 1.35 - 2, sy + Math.sin(a) * site.radius * 1.35 - 2, 4, 4);
        }
      }
    }
    // Survey ring while channeling.
    if (world.survey && world.survey.site === site) {
      ctx.strokeStyle = '#7dffa8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, site.radius + 12, -Math.PI / 2, -Math.PI / 2 + world.survey.progress * Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = site.surveyed ? '#7dffa8' : '#e8f4ff';
    ctx.font = `700 13px ${MONO}`;
    ctx.textAlign = 'center';
    // Labels under the HUD bar are unreadable: skip them until the world drops lower.
    if (sy + site.radius + 20 < 92) continue;
    ctx.fillText(`${site.surveyed ? '✓ ' : ''}${site.name}`, sx, sy + site.radius + 20);
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = `11px ${MONO}`;
    ctx.fillText(site.sector, sx, sy + site.radius + 36);
  }
}

function drawAsteroids(ctx, world, cam) {
  ctx.fillStyle = '#7d8598';
  ctx.strokeStyle = '#4a5261';
  ctx.lineWidth = 1;
  for (const rock of world.asteroids) {
    const sx = rock.x - cam.x;
    const sy = rock.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
    ctx.beginPath();
    for (let i = 0; i < rock.verts.length; i += 1) {
      const v = rock.verts[i];
      const a = v.a + rock.rot;
      const px = sx + Math.cos(a) * rock.radius * v.r;
      const py = sy + Math.sin(a) * rock.radius * v.r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawShip(ctx, world, cam, time) {
  const s = world.ship;
  const sx = s.x - cam.x;
  const sy = s.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  if (world.shake > 0) ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  ctx.rotate(s.angle);
  // Engine flame when thrusting.
  if (s.thrusting) {
    const flick = 14 + Math.random() * 10;
    const fg = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    fg.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
    fg.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-14 - flick, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a dart the eye can follow at a glance.
  ctx.fillStyle = '#dfe9f5';
  ctx.strokeStyle = '#5d7f9e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, -10);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1c5f8a';
  ctx.beginPath();
  ctx.arc(4, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc857';
  ctx.fillRect(-14, -3, 3, 6);
  ctx.restore();
  // Scan ping.
  if (world.scan.ping) {
    const p = world.scan.ping;
    const alpha = 1 - p.r / p.max;
    ctx.strokeStyle = `rgba(125, 255, 168, ${0.7 * alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, p.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Nav target marker.
  if (world.navTarget) {
    const nx = world.navTarget.x - cam.x;
    const ny = world.navTarget.y - cam.y;
    ctx.strokeStyle = '#ffc857';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(nx, ny, 12 + Math.sin(time * 4) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(nx - 18, ny); ctx.lineTo(nx - 8, ny);
    ctx.moveTo(nx + 8, ny); ctx.lineTo(nx + 18, ny);
    ctx.moveTo(nx, ny - 18); ctx.lineTo(nx, ny - 8);
    ctx.moveTo(nx, ny + 8); ctx.lineTo(nx, ny + 18);
    ctx.stroke();
  }
  // Radiation warning ring.
  if (world.inRadiation) {
    ctx.strokeStyle = `rgba(255, 107, 107, ${0.5 + 0.4 * Math.sin(time * 6)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#e8f4ff';
  ctx.font = `700 12px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(`${label} ${value}`, x + 6, y + h - 4);
}

function drawHud(ctx, world) {
  const s = world.ship;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(0, 0, VIEW_W, 54);
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, 54); ctx.lineTo(VIEW_W, 54);
  ctx.stroke();
  bar(ctx, 14, 10, 170, 16, s.fuel / 100, s.fuel < 25 ? '#ff6b6b' : '#ffc857', 'FUEL', `${Math.round(s.fuel)}%`);
  bar(ctx, 14, 30, 170, 16, s.hull / 100, s.hull < 30 ? '#ff6b6b' : '#7dffa8', 'HULL', `${Math.round(s.hull)}%`);
  ctx.fillStyle = '#e8f4ff';
  ctx.font = `700 15px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(`◈ ${s.credits} CR`, 205, 24);
  ctx.fillText(`⛏ ${s.ore} ORE`, 205, 44);
  ctx.fillText(`▤ ${s.data} DATA`, 320, 24);
  ctx.fillText(`✦ ${s.artifacts} RELIC${s.artifacts === 1 ? '' : 'S'}`, 320, 44);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.amber;
  ctx.fillText(`SITES ${surveyedCount(world)}/8`, 520, 24);
  ctx.fillStyle = world.timeLeft < 60 ? '#ff6b6b' : '#e8f4ff';
  const mm = Math.floor(world.timeLeft / 60);
  const ss = Math.floor(world.timeLeft % 60).toString().padStart(2, '0');
  ctx.fillText(`⏱ ${mm}:${ss}`, 520, 44);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hud;
  ctx.fillText(`SCORE ${world.score}`, VIEW_W - 16, 24);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `12px ${MONO}`;
  const upg = [];
  if (world.upgrades.scanner) upg.push('SCAN+');
  if (world.upgrades.engine) upg.push('ION');
  if (world.upgrades.plating) upg.push('PLATE');
  ctx.fillText(upg.length ? `UPGRADES: ${upg.join(' · ')}` : 'NO UPGRADES YET', VIEW_W - 16, 44);
  // Flare warning strip (only while a run is live, never over the end screen).
  if (world.phase === 'play' && world.flare.phase !== 'calm') {
    const warn = world.flare.phase === 'warn';
    ctx.fillStyle = warn ? 'rgba(255, 107, 107, 0.9)' : 'rgba(255, 140, 46, 0.9)';
    ctx.fillRect(VIEW_W / 2 - 190, 60, 380, 26);
    ctx.fillStyle = '#14060a';
    ctx.font = `700 13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      warn ? `⚠ SOLAR FLARE IN ${Math.ceil(world.flare.timer)}s — SHELTER!` : '☀ SOLAR FLARE ACTIVE — STAY SHELTERED',
      VIEW_W / 2, 78,
    );
  }
  // Hints line.
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `12px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('WASD/←↑→ fly · E scan · F survey/dock · P autopilot · click: set course · R restart', 14, VIEW_H - 12);
  if (world.autopilot) {
    ctx.fillStyle = '#7dffa8';
    ctx.font = `700 13px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText('◉ AUTOPILOT ENGAGED — P to take the stick', VIEW_W - 14, VIEW_H - 12);
  }
}

function drawLog(ctx, world) {
  const x = VIEW_W - 330;
  const y = 66;
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, x, y, 316, 196, 8);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.stroke();
  ctx.fillStyle = COLORS.amber;
  ctx.font = `700 13px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('— SURVEY LOG —', x + 12, y + 20);
  ctx.font = `12px ${MONO}`;
  const entries = world.log.slice(-7);
  entries.forEach((entry, i) => {
    ctx.fillStyle = entry.kind === 'warn' ? '#ff9d9d' : entry.kind === 'good' ? '#7dffa8' : entry.kind === 'find' ? '#9fd8ff' : '#c7d6e4';
    const line = entry.text.length > 42 ? entry.text.slice(0, 42) + '…' : entry.text;
    ctx.fillText(line, x + 12, y + 42 + i * 20);
  });
  if (entries.length === 0) {
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText('No discoveries yet. Press E to scan.', x + 12, y + 42);
  }
}

function drawMinimap(ctx, world) {
  const w = 200;
  const h = 134;
  const x = 14;
  const y = VIEW_H - h - 30;
  const sx = w / WORLD_W;
  const sy = h / WORLD_H;
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(x + STAR.x * sx, y + STAR.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  for (const site of world.sites) {
    ctx.fillStyle = site.surveyed ? '#7dffa8' : site.revealed ? site.color : '#5d7f9e';
    ctx.beginPath();
    ctx.arc(x + site.x * sx, y + site.y * sy, site.kind === 'station' ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  const px = x + world.ship.x * sx;
  const py = y + world.ship.y * sy;
  ctx.beginPath();
  ctx.moveTo(px, py - 5); ctx.lineTo(px - 4, py + 4); ctx.lineTo(px + 4, py + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `11px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('EMBER SYSTEM — CHART', x, y - 6);
}

function drawBanner(ctx, world) {
  if (!world.banner) return;
  const alpha = clamp(world.banner.t / 1.2, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(6, 18, 34, 0.88)';
  ctx.fillRect(VIEW_W / 2 - 260, 96, 520, 64);
  ctx.strokeStyle = COLORS.amber;
  ctx.lineWidth = 2;
  ctx.strokeRect(VIEW_W / 2 - 260, 96, 520, 64);
  ctx.fillStyle = COLORS.amber;
  ctx.font = `700 24px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText(world.banner.text, VIEW_W / 2, 124);
  ctx.fillStyle = '#e8f4ff';
  ctx.font = `14px ${MONO}`;
  ctx.fillText(world.banner.sub, VIEW_W / 2, 148);
  ctx.restore();
}

function drawDock(ctx, world) {
  const p = { fuel: 30, repair: 25, scanner: 60, engine: 80, plating: 70 };
  const s = world.ship;
  const x = VIEW_W / 2 - 250;
  const y = 180;
  ctx.fillStyle = 'rgba(4, 10, 22, 0.92)';
  roundRect(ctx, x, y, 500, 250, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.amber;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = COLORS.amber;
  ctx.font = `700 20px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText('PELL STATION — OUTFITTERS', VIEW_W / 2, y + 34);
  ctx.fillStyle = '#e8f4ff';
  ctx.font = `15px ${MONO}`;
  ctx.textAlign = 'left';
  const rows = [
    ['1', `Refuel +50 — ${p.fuel} cr`, s.fuel >= 100 ? 'FULL' : s.credits >= p.fuel ? 'BUY' : 'NO CR'],
    ['2', `Repair +40 hull — ${p.repair} cr`, s.hull >= 100 ? 'FULL' : s.credits >= p.repair ? 'BUY' : 'NO CR'],
    ['3', `Long-Range Scanner — ${p.scanner} cr`, world.upgrades.scanner ? 'OWNED' : s.credits >= p.scanner ? 'BUY' : 'NO CR'],
    ['4', `Ion Engine Mk II — ${p.engine} cr`, world.upgrades.engine ? 'OWNED' : s.credits >= p.engine ? 'BUY' : 'NO CR'],
    ['5', `Ablative Plating — ${p.plating} cr`, world.upgrades.plating ? 'OWNED' : s.credits >= p.plating ? 'BUY' : 'NO CR'],
  ];
  rows.forEach((row, i) => {
    ctx.fillText(`[${row[0]}]  ${row[1]}`, x + 30, y + 72 + i * 30);
    ctx.fillStyle = row[2] === 'BUY' ? '#7dffa8' : COLORS.hudDim;
    ctx.textAlign = 'right';
    ctx.fillText(row[2], x + 470, y + 72 + i * 30);
    ctx.fillStyle = '#e8f4ff';
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = COLORS.hudDim;
  ctx.textAlign = 'center';
  ctx.fillText('F — undock', VIEW_W / 2, y + 228);
}

function drawTitle(ctx, world, time) {
  ctx.fillStyle = 'rgba(2, 4, 10, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffc857';
  ctx.font = `700 26px ${MONO}`;
  ctx.fillText('MAKE.FUN PRESENTS', VIEW_W / 2, 120);
  ctx.fillStyle = '#e8f4ff';
  ctx.font = `700 72px ${FONT}`;
  ctx.fillText('STARFALL CHART', VIEW_W / 2, 205);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `600 26px ${MONO}`;
  ctx.fillText('— D E E P   S U R V E Y —', VIEW_W / 2, 248);
  ctx.fillStyle = '#c7d6e4';
  ctx.font = `17px ${FONT}`;
  ctx.fillText('Chart all eight worlds of the Ember system before the clock runs out.', VIEW_W / 2, 292);
  ctx.fillText('Scan them, survey them, dodge the rocks — and bring a relic home.', VIEW_W / 2, 318);
  const pulse = 0.6 + 0.4 * Math.sin(time * 3);
  ctx.fillStyle = `rgba(255, 200, 87, ${pulse})`;
  ctx.font = `700 22px ${MONO}`;
  ctx.fillText('▶  PRESS ENTER TO LAUNCH', VIEW_W / 2, 392);
  ctx.fillStyle = '#9fb4c8';
  ctx.font = `15px ${MONO}`;
  ctx.fillText('WASD / arrows — fly      E — scan      F — survey / dock', VIEW_W / 2, 440);
  ctx.fillText('P — autopilot      click — set course      R — restart', VIEW_W / 2, 466);
  if (world.best > 0) {
    ctx.fillStyle = COLORS.amber;
    ctx.font = `700 16px ${MONO}`;
    ctx.fillText(`BEST SCORE: ${world.best}`, VIEW_W / 2, 512);
  }
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = `13px ${MONO}`;
  ctx.fillText('Fuel is life. The farther you fly, the richer the find.', VIEW_W / 2, 560);
}

function drawEnd(ctx, world) {
  const won = world.phase === 'won';
  ctx.fillStyle = 'rgba(2, 4, 10, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7dffa8' : '#ff6b6b';
  ctx.font = `700 56px ${FONT}`;
  ctx.fillText(won ? 'MISSION COMPLETE' : 'MISSION LOST', VIEW_W / 2, 170);
  ctx.fillStyle = '#e8f4ff';
  ctx.font = `19px ${FONT}`;
  ctx.fillText(world.endReason, VIEW_W / 2, 210);
  ctx.fillStyle = COLORS.amber;
  ctx.font = `700 30px ${MONO}`;
  ctx.fillText(`FINAL SCORE  ${world.score}`, VIEW_W / 2, 268);
  const s = world.ship;
  ctx.fillStyle = '#c7d6e4';
  ctx.font = `16px ${MONO}`;
  const lines = [
    `Sites charted: ${surveyedCount(world)} / 8`,
    `Relics: ${s.artifacts}   ·   Ore: ${s.ore}   ·   Data: ${s.data}   ·   Credits: ${s.credits}`,
    `Hull: ${Math.round(s.hull)}%   ·   Fuel: ${Math.round(s.fuel)}%   ·   Time left: ${Math.max(0, Math.round(world.timeLeft))}s`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 318 + i * 30));
  const pulse = 0.6 + 0.4 * Math.sin(Date.now() / 300);
  ctx.fillStyle = `rgba(255, 200, 87, ${pulse})`;
  ctx.font = `700 20px ${MONO}`;
  ctx.fillText('PRESS R OR ENTER TO FLY AGAIN', VIEW_W / 2, 452);
}

/** Draw one frame. `screen` is title | play | end; `time` is seconds since load.
 * `cameraOverride` pins the camera (the cover shot frames the ship, not the star). */
export function draw(ctx, world, screen, time, cameraOverride = null) {
  if (!starfield) buildBackdrop(world.seed);
  const cam = cameraOverride || cameraFor(world, screen, time);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawBackground(ctx, cam, time);
  drawStar(ctx, cam, time);
  drawSites(ctx, world, cam, time);
  drawAsteroids(ctx, world, cam);
  drawShip(ctx, world, cam, time);
  if (screen === SCREEN_PLAY) {
    drawHud(ctx, world);
    drawLog(ctx, world);
    drawMinimap(ctx, world);
    drawBanner(ctx, world);
    if (world.docked) drawDock(ctx, world);
  } else if (screen === SCREEN_TITLE) {
    drawHud(ctx, world);
    drawLog(ctx, world);
    drawTitle(ctx, world, time);
  } else if (screen === SCREEN_END) {
    drawHud(ctx, world);
    drawEnd(ctx, world);
  }
}
