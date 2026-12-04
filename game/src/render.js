// The renderer: everything the player sees, painted on one canvas. The world is drawn in
// world space through the camera; the HUD is drawn in screen space on top. Screens are
// title, play, paused and debrief. Nothing here changes the rules: it only paints state.
import { FLARE, MISSION_SECONDS, PALETTE, RANKS, SCAN, VIEW } from './config.js';
import { shipSpeed } from './ship.js';
import { SCAN_RUNNING } from './scan.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const TWO_PI = Math.PI * 2;
const MINIMAP = { x: 1052, y: 556, w: 208, h: 144, scale: 208 / 8600 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, colour, label, value) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = colour;
  roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, Math.max(0, frac))), h - 4, 3);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 13px ' + 'system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w - 8, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 0, y: 0, zoom: 1 };

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(VIEW.width * dpr);
    canvas.height = Math.floor(VIEW.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function toScreen(x, y) {
    return {
      x: (x - camera.x) * camera.zoom + VIEW.width / 2,
      y: (y - camera.y) * camera.zoom + VIEW.height / 2,
    };
  }

  function drawStarfield(system) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const neb of system.nebulae) {
      const p = toScreen(neb.x, neb.y);
      const r = neb.r * camera.zoom * 0.5;
      if (p.x < -r || p.x > VIEW.width + r || p.y < -r || p.y > VIEW.height + r) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, neb.colour);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    for (const star of system.stars) {
      const par = 1 - star.layer * 0.18;
      const p = toScreen(star.x * par, star.y * par);
      if (p.x < 0 || p.x > VIEW.width || p.y < 0 || p.y > VIEW.height) continue;
      ctx.globalAlpha = star.a;
      ctx.fillStyle = '#dfe8ff';
      ctx.fillRect(p.x, p.y, star.r, star.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(system, elapsed, flareActive) {
    const p = toScreen(0, 0);
    const r = system.star.radius * camera.zoom;
    const glow = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r * (flareActive > 0 ? 4.2 : 3.1));
    glow.addColorStop(0, 'rgba(255, 214, 140, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 140, 60, 0.18)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - r * 4.2, p.y - r * 4.2, r * 8.4, r * 8.4);
    const body = ctx.createRadialGradient(p.x - r * 0.25, p.y - r * 0.25, r * 0.1, p.x, p.y, r);
    body.addColorStop(0, '#fff3c4');
    body.addColorStop(0.55, '#ffb454');
    body.addColorStop(1, '#e85d26');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TWO_PI);
    ctx.fill();
    // Solar surface: slow-turning bright flecks, kept small so the star reads as a star.
    ctx.fillStyle = 'rgba(255, 240, 190, 0.3)';
    for (let i = 0; i < 5; i += 1) {
      const a = elapsed * 0.12 + (i * TWO_PI) / 5;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r * 0.55, p.y + Math.sin(a) * r * 0.55, r * 0.05, 0, TWO_PI);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HELIOS PRIME', p.x, p.y + r + 16);
  }

  function drawPlanet(planet, elapsed) {
    const p = toScreen(planet.x, planet.y);
    const r = planet.size * camera.zoom;
    if (p.x < -r - 80 || p.x > VIEW.width + r + 80 || p.y < -r - 80 || p.y > VIEW.height + r + 80) return;
    // Orbit ring.
    ctx.strokeStyle = 'rgba(147, 163, 196, 0.20)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(VIEW.width / 2 - camera.x * camera.zoom, VIEW.height / 2 - camera.y * camera.zoom,
      planet.orbit * camera.zoom, planet.orbit * camera.zoom, 0, 0, TWO_PI);
    ctx.stroke();
    // Atmosphere.
    const atmo = ctx.createRadialGradient(p.x, p.y, r * 0.85, p.x, p.y, r * 1.35);
    atmo.addColorStop(0, planet.light + '44');
    atmo.addColorStop(1, planet.light + '00');
    ctx.fillStyle = atmo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.35, 0, TWO_PI);
    ctx.fill();
    // Body.
    const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
    body.addColorStop(0, planet.light);
    body.addColorStop(0.45, planet.body);
    body.addColorStop(1, planet.dark);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TWO_PI);
    ctx.fill();
    // Surface marks.
    for (const mark of planet.marks) {
      ctx.fillStyle = mark.shade === 'dark' ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.20)';
      ctx.beginPath();
      ctx.arc(p.x + mark.x * camera.zoom, p.y + mark.y * camera.zoom, Math.max(1, mark.r * camera.zoom), 0, TWO_PI);
      ctx.fill();
    }
    // Gas giant bands.
    if (planet.kind === 'giant') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TWO_PI);
      ctx.clip();
      for (const band of planet.bands) {
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(p.x - r, p.y + band.y * camera.zoom - band.w * camera.zoom / 2, r * 2, band.w * camera.zoom);
      }
      // Ring.
      ctx.strokeStyle = 'rgba(242, 221, 171, 0.75)';
      ctx.lineWidth = Math.max(2, r * 0.10);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.7, r * 0.42, -0.35, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
    // Scanned check.
    if (planet.scanned) {
      ctx.fillStyle = '#5ee0a0';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓ ' + planet.name.toUpperCase(), p.x, p.y - r - 24);
    } else {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(planet.name.toUpperCase(), p.x, p.y - r - 24);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(planet.site, p.x, p.y - r - 9);
    }
  }

  function drawDepot(depot, elapsed) {
    const p = toScreen(depot.x, depot.y);
    const r = depot.size * camera.zoom;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(elapsed * 0.4);
    ctx.strokeRect(-r, -r * 0.45, r * 2, r * 0.9);
    ctx.beginPath();
    ctx.moveTo(-r * 1.7, 0);
    ctx.lineTo(-r, 0);
    ctx.moveTo(r, 0);
    ctx.lineTo(r * 1.7, 0);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(depot.name.toUpperCase() + ' · FUEL', p.x, p.y - r - 8);
  }

  function drawAsteroids(system) {
    ctx.fillStyle = '#8a7f74';
    for (const rock of system.asteroids) {
      const p = toScreen(rock.x, rock.y);
      const r = rock.r * camera.zoom;
      if (p.x < -r || p.x > VIEW.width + r || p.y < -r || p.y > VIEW.height + r) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rock.rot);
      ctx.beginPath();
      for (let i = 0; i < rock.verts.length; i += 1) {
        const v = rock.verts[i];
        if (i === 0) ctx.moveTo(v.x * r * v.r, v.y * r * v.r);
        else ctx.lineTo(v.x * r * v.r, v.y * r * v.r);
      }
      ctx.closePath();
      ctx.fillStyle = '#6f655b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawShip(state, elapsed) {
    const ship = state.ship;
    const p = toScreen(ship.x, ship.y);
    const r = 13 * camera.zoom;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.heading);
    // Engine flame.
    if (ship.thrusting) {
      const flick = 0.7 + 0.3 * Math.sin(elapsed * 40);
      const flame = ctx.createLinearGradient(-r - 16 * flick, 0, -r, 0);
      flame.addColorStop(0, 'rgba(255, 180, 84, 0)');
      flame.addColorStop(1, 'rgba(255, 180, 84, 0.95)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-r, -5);
      ctx.lineTo(-r - 18 * flick, 0);
      ctx.lineTo(-r, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a swept survey dart, gold nose, pale flanks.
    ctx.fillStyle = '#e8eefc';
    ctx.beginPath();
    ctx.moveTo(r * 1.5, 0);
    ctx.lineTo(-r * 0.9, -r * 0.85);
    ctx.lineTo(-r * 0.45, 0);
    ctx.lineTo(-r * 0.9, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(r * 1.5, 0);
    ctx.lineTo(r * 0.4, -r * 0.3);
    ctx.lineTo(r * 0.4, r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a3a5e';
    ctx.beginPath();
    ctx.arc(r * 0.45, 0, r * 0.28, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
    // Scan ring.
    if (state.scanner.state === SCAN_RUNNING) {
      const prog = state.scanner.progress;
      ctx.strokeStyle = PALETTE.scanRing;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 26, -Math.PI / 2, -Math.PI / 2 + prog * TWO_PI);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(127, 216, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 26, 0, TWO_PI);
      ctx.stroke();
      const target = state.scanner.target;
      if (target) {
        const tp = toScreen(target.ref.x, target.ref.y);
        ctx.strokeStyle = 'rgba(127, 216, 255, 0.6)';
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tp.x, tp.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    if (ship.invulnerable > 0 && Math.floor(elapsed * 12) % 2 === 0) {
      ctx.strokeStyle = 'rgba(255, 107, 94, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 8, 0, TWO_PI);
      ctx.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (p.life <= 0) continue;
      const s = toScreen(p.x, p.y);
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.colour;
      ctx.fillRect(s.x - p.size / 2, s.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawTargetArrow(state) {
    const target = state.target;
    if (!target) return;
    const ship = state.ship;
    const tx = target.ref.x;
    const ty = target.ref.y;
    const dx = tx - ship.x;
    const dy = ty - ship.y;
    const dist = Math.hypot(dx, dy);
    const p = toScreen(tx, ty);
    if (p.x > 40 && p.x < VIEW.width - 40 && p.y > 40 && p.y < VIEW.height - 40) {
      // On screen: a gold ring on the target.
      ctx.strokeStyle = PALETTE.target;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26 + 4 * Math.sin(state.elapsed * 4), 0, TWO_PI);
      ctx.stroke();
      return;
    }
    // Off screen: an arrow at the edge pointing the way, with the distance. Kept clear
    // of the HUD panels (top bar, log, minimap) so it never overlaps them.
    const ang = Math.atan2(dy, dx);
    let cx = VIEW.width / 2 + Math.cos(ang) * (VIEW.width / 2 - 60);
    let cy = VIEW.height / 2 + Math.sin(ang) * (VIEW.height / 2 - 60);
    cx = Math.max(420, Math.min(1220, cx));
    cy = Math.max(150, Math.min(680, cy));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = PALETTE.target;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.target;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const name = target.kind === 'planet' ? `${target.ref.site} · ${target.ref.name}` : target.ref.name;
    const labelX = Math.max(110, Math.min(1170, cx));
    ctx.fillText(`${name}  ${Math.round(dist)}u`, labelX, cy + 30);
  }

  function drawWaypoint(state) {
    if (!state.waypoint) return;
    const p = toScreen(state.waypoint.x, state.waypoint.y);
    ctx.strokeStyle = 'rgba(232, 238, 252, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10, 0, TWO_PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - 14, p.y);
    ctx.lineTo(p.x + 14, p.y);
    ctx.moveTo(p.x, p.y - 14);
    ctx.lineTo(p.x, p.y + 14);
    ctx.stroke();
  }

  function drawMinimap(state) {
    const m = MINIMAP;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, m.x, m.y, m.w, m.h, 6);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    const cx = m.x + m.w / 2;
    const cy = m.y + m.h / 2;
    const dot = (x, y) => ({ x: cx + x * m.scale, y: cy + y * m.scale });
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, TWO_PI);
    ctx.fill();
    for (const planet of state.system.planets) {
      const p = dot(planet.x, planet.y);
      ctx.fillStyle = planet.scanned ? '#5ee0a0' : planet.body;
      ctx.beginPath();
      ctx.arc(p.x, p.y, planet.scanned ? 3 : 3.5, 0, TWO_PI);
      ctx.fill();
    }
    for (const anomaly of state.system.anomalies) {
      if (!anomaly.revealed || anomaly.scanned) continue;
      const p = dot(anomaly.x, anomaly.y);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', p.x, p.y + 4);
    }
    for (const depot of state.system.depots) {
      const p = dot(depot.x, depot.y);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    const s = dot(state.ship.x, state.ship.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5.5, 0, TWO_PI);
    ctx.stroke();
    if (state.target) {
      const t = dot(state.target.ref.x, state.target.ref.y);
      ctx.strokeStyle = PALETTE.target;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 6, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SYSTEM CHART', m.x + 8, m.y + 13);
  }

  function drawHud(state, screen) {
    const ship = state.ship;
    const counts = { found: 0, sites: 0 };
    for (const planet of state.system.planets) {
      counts.sites += 1;
      if (planet.scanned) counts.found += 1;
    }
    for (const anomaly of state.system.anomalies) {
      counts.sites += 1;
      if (anomaly.scanned) counts.found += 1;
    }
    // Top bar.
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 12, 12, 700, 64, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    bar(ctx, 24, 22, 200, 20, ship.fuel / 100, PALETTE.fuel, 'FUEL', `${Math.round(ship.fuel)}`);
    bar(ctx, 24, 48, 200, 20, ship.hull / 100, ship.hull < 30 ? PALETTE.danger : PALETTE.hull, 'HULL', `${Math.round(ship.hull)}`);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${state.data} DATA`, 244, 36);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`SITES ${counts.found}/${counts.sites}`, 244, 58);
    const mm = Math.floor(state.timeLeft / 60);
    const ss = Math.floor(state.timeLeft % 60).toString().padStart(2, '0');
    ctx.fillStyle = state.timeLeft < 60 ? PALETTE.danger : PALETTE.text;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${mm}:${ss}`, 700, 38);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('MISSION TIME', 700, 58);
    // Objective line (play only: the title screen carries its own briefing).
    if (screen !== SCREEN_TITLE) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = '14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      const targetName = state.target
        ? (state.target.kind === 'planet' ? `Scan ${state.target.ref.site} on ${state.target.ref.name}` : `Scan the ${state.target.ref.name}`)
        : 'All sites surveyed — return to Depot Halo';
      ctx.fillText(`▸ NEXT: ${targetName}`, 24, 96);
    }
    // Log panel (play only: the title screen carries its own briefing).
    if (screen !== SCREEN_TITLE) {
      ctx.fillStyle = PALETTE.panel;
      roundRect(ctx, 12, 108, 360, 168, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('— DISCOVERY LOG —', 24, 128);
      ctx.font = '12px system-ui, sans-serif';
      const entries = state.log.list();
      for (let i = 0; i < entries.length; i += 1) {
        ctx.fillStyle = i === 0 ? PALETTE.text : PALETTE.muted;
        const line = entries[i];
        // One line each, truncated to fit the panel.
        ctx.fillText(line.length > 52 ? line.slice(0, 52) + '…' : line, 24, 148 + i * 17);
      }
    }
    // Controls hint (play only).
    if (screen !== SCREEN_TITLE) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('W thrust · A/D steer · S brake · E scan (slow + close) · Q next site · click: waypoint', 24, 700);
      // Speed readout.
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`VEL ${Math.round(shipSpeed(ship))} u/s`, 1028, 700);
      ctx.textAlign = 'left';
    }
    // Docked / scoop notes (play only).
    if (screen === SCREEN_PLAY && ship.docked) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(`◈ DOCKED AT ${ship.docked.name.toUpperCase()} — REFUELLING`, 24, 300);
    }
    // Flare warning.
    if (state.flareWarn) {
      ctx.fillStyle = state.flareActive > 0 ? PALETTE.danger : '#ffb454';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.flareActive > 0 ? '☀ SOLAR FLARE — KEEP CLEAR OF THE STAR' : '⚠ SOLAR FLARE INCOMING', VIEW.width / 2, 110);
      ctx.textAlign = 'left';
    }
    // Discovery banner: centred just right of the log panel so it never covers it.
    if (state.banner) {
      ctx.fillStyle = 'rgba(5, 7, 15, 0.72)';
      roundRect(ctx, 420, 170, 560, 72, 10);
      ctx.fill();
      ctx.strokeStyle = PALETTE.data;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = PALETTE.data;
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.banner.text, 700, 200);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(state.banner.sub, 700, 226);
      ctx.textAlign = 'left';
    }
    drawMinimap(state);
    if (screen === SCREEN_TITLE) drawTitle(state);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawDebrief(state);
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(5, 7, 15, 0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('THE GUILD OF CARTOGRAPHERS PRESENTS', 90, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('KESTREL', 86, 225);
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.data;
    ctx.fillText('A DEEP-SPACE SURVEY', 90, 272);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px system-ui, sans-serif';
    const lines = [
      'Six worlds. Nine sites. One ship, one tank of fuel, six minutes.',
      'Fly the Kestrel, scan every site, and chart what nobody has seen.',
      'Slow down close in to scan — speed breaks the lock. Fuel is life:',
      'dock at a depot, or scoop the giant Mirell, to keep flying.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 90, 312 + i * 26));
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('▶  PRESS SPACE OR CLICK TO LAUNCH', 90, 470);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('W thrust · A/D steer · S brake · E scan · Q next site · P pause', 90, 500);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5, 7, 15, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, 330);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Space to keep flying', VIEW.width / 2, 368);
    ctx.textAlign = 'left';
  }

  function drawDebrief(state) {
    const rank = RANKS.filter((r) => state.data >= r.min).pop();
    ctx.fillStyle = 'rgba(5, 7, 15, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.overReason === 'hull' ? 'KESTREL LOST' : 'SURVEY COMPLETE', VIEW.width / 2, 190);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(rank.name, VIEW.width / 2, 240);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(rank.line, VIEW.width / 2, 272);
    const counts = { found: 0, sites: 0 };
    for (const planet of state.system.planets) {
      counts.sites += 1;
      if (planet.scanned) counts.found += 1;
    }
    for (const anomaly of state.system.anomalies) {
      counts.sites += 1;
      if (anomaly.scanned) counts.found += 1;
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`DATA  ${state.data}`, VIEW.width / 2, 330);
    ctx.fillText(`SITES SURVEYED  ${counts.found} / ${counts.sites}`, VIEW.width / 2, 362);
    ctx.fillText(`FUEL LEFT  ${Math.round(state.ship.fuel)}  ·  HULL  ${Math.round(state.ship.hull)}`, VIEW.width / 2, 394);
    ctx.fillText(`TIME FLOWN  ${Math.floor(state.elapsed / 60)}:${Math.floor(state.elapsed % 60).toString().padStart(2, '0')}`, VIEW.width / 2, 426);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Press Space to fly again', VIEW.width / 2, 480);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, cam) {
    camera.x = cam.x;
    camera.y = cam.y;
    camera.zoom = cam.zoom;
    drawStarfield(state.system);
    drawStar(state.system, state.elapsed, state.flareActive);
    drawAsteroids(state.system);
    for (const planet of state.system.planets) drawPlanet(planet, state.elapsed);
    for (const depot of state.system.depots) drawDepot(depot, state.elapsed);
    // Revealed anomalies.
    for (const anomaly of state.system.anomalies) {
      if (!anomaly.revealed || anomaly.scanned) continue;
      const p = toScreen(anomaly.x, anomaly.y);
      const pulse = 18 + 6 * Math.sin(state.elapsed * 5);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulse, 0, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', p.x, p.y + 5);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText('ANOMALY', p.x, p.y + pulse + 14);
      ctx.textAlign = 'left';
    }
    drawParticles(state);
    drawTargetArrow(state);
    drawWaypoint(state);
    drawShip(state, state.elapsed);
    drawHud(state, screen);
    // Best score note on the title screen.
    if (screen === SCREEN_TITLE && best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Best survey so far: ${best} DATA`, 90, 530);
    }
  }

  return { draw, camera };
}

export { FLARE, MISSION_SECONDS };
