// The game's rules and state, with no drawing and no browser in it: the ship, the system, the
// scan, the clock, the fuel, the hull, the flares, the belt and the depots. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.
import { ASTEROID, FLARE, MISSION_SECONDS, SCORE, SHIP } from './config.js';
import { createSystem } from './system.js';
import { createShip, shipSpeed } from './ship.js';
import { createScanner, SCAN_RUNNING } from './scan.js';
import { createLog } from './log.js';

export const EVENT_DISCOVERED = 1;
export const EVENT_REVEALED = 2;
export const EVENT_HIT = 4;
export const EVENT_DOCKED = 8;
export const EVENT_FLARE_WARN = 16;
export const EVENT_FLARE = 32;
export const EVENT_OVER = 64;
export const EVENT_SCAN_LOST = 128;

const STAR_PULL = 1200000;
const PLANET_PULL = 90000;
const CRASH_DAMAGE = 14;
const STAR_DAMAGE = 25;

function addParticle(pool, x, y, vx, vy, life, size, colour) {
  for (let i = 0; i < pool.length; i += 1) {
    if (pool[i].life <= 0) {
      const p = pool[i];
      p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.max = life; p.size = size; p.colour = colour;
      return;
    }
  }
}

export function createWorld(random) {
  const system = createSystem(random);
  const shipApi = createShip();
  const scanner = createScanner();
  const log = createLog();
  const particles = [];
  for (let i = 0; i < 240; i += 1) {
    particles.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, colour: '#ffffff' });
  }

  const state = {
    ship: shipApi.ship,
    system,
    scanner: scanner.scan,
    log,
    particles,
    data: 0,
    timeLeft: MISSION_SECONDS,
    elapsed: 0,
    flareTimer: FLARE.firstAt,
    flareWarn: false,
    flareActive: 0,
    banner: null,
    bannerUntil: 0,
    target: null,
    waypoint: null,
    over: false,
    overReason: '',
    scanFlashes: 0,
  };

  function startPosition() {
    // Start parked beside Depot Halo, above Vireo: fuel full, first site in sight.
    const depot = system.depots[0];
    return { x: depot.x + 90, y: depot.y - 60, heading: Math.atan2(system.planets[1].y - depot.y, system.planets[1].x - depot.x) };
  }

  function reset() {
    const start = startPosition();
    shipApi.reset(start.x, start.y, start.heading);
    for (const planet of system.planets) planet.scanned = false;
    for (const anomaly of system.anomalies) {
      anomaly.revealed = false;
      anomaly.scanned = false;
    }
    state.data = 0;
    state.timeLeft = MISSION_SECONDS;
    state.elapsed = 0;
    state.flareTimer = FLARE.firstAt;
    state.flareWarn = false;
    state.flareActive = 0;
    state.banner = null;
    state.bannerUntil = 0;
    state.target = scanner.nextTarget(state.ship, system);
    state.waypoint = null;
    state.over = false;
    state.overReason = '';
    state.scanFlashes = 0;
    for (const p of particles) p.life = 0;
    log.add('SURVEY START — Kestrel on station at Depot Halo.');
    log.add('Scan the sites of all six worlds. Mind the fuel.');
  }

  function showBanner(text, sub) {
    state.banner = { text, sub };
    state.bannerUntil = state.elapsed + 3.5;
  }

  function burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + state.elapsed;
      addParticle(particles, x, y, Math.cos(a) * speed * (0.4 + 0.6 * ((i * 7) % 10) / 10),
        Math.sin(a) * speed * (0.4 + 0.6 * ((i * 7) % 10) / 10), 0.9, 2.5, colour);
    }
  }

  function damage(amount, what) {
    const ship = state.ship;
    if (ship.invulnerable > 0) return 0;
    ship.hull = Math.max(0, ship.hull - amount);
    ship.invulnerable = 1.2;
    log.add(`HULL -${amount} — ${what}. Hull ${Math.round(ship.hull)}.`);
    burst(ship.x, ship.y, '#ff6b5e', 14, 120);
    return EVENT_HIT;
  }

  function step(dt, controls, wantScan) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    state.timeLeft -= dt;
    system.step(dt);

    // Solar flares: a warning, then the star burns anything too close.
    if (state.flareActive > 0) {
      state.flareActive -= dt;
      if (state.flareActive <= 0) state.flareWarn = false;
      const d = Math.hypot(state.ship.x, state.ship.y);
      if (d < FLARE.dangerRadius && state.ship.docked === null) {
        state.ship.hull = Math.max(0, state.ship.hull - FLARE.damage * dt);
        if (state.ship.hull <= 0) {
          state.over = true;
          state.overReason = 'hull';
          return events | EVENT_OVER;
        }
      }
    } else {
      state.flareTimer -= dt;
      if (state.flareTimer <= FLARE.warnSeconds && !state.flareWarn) {
        state.flareWarn = true;
        events |= EVENT_FLARE_WARN;
        log.add('SOLAR FLARE WARNING — keep clear of the star.');
      }
      if (state.flareTimer <= 0) {
        state.flareActive = 4;
        state.flareTimer = FLARE.every;
        events |= EVENT_FLARE;
      }
    }

    // Gravity wells: the star pulls hard, planets tug a little.
    const wells = [{ x: 0, y: 0, pull: STAR_PULL }];
    for (const planet of system.planets) wells.push({ x: planet.x, y: planet.y, pull: PLANET_PULL });
    const ship = state.ship;
    shipApi.step(dt, controls, wells);

    // Thrust exhaust (seeded, so the same seed paints the same exhaust).
    if (ship.thrusting) {
      const bx = ship.x - Math.cos(ship.heading) * (SHIP.radius + 4);
      const by = ship.y - Math.sin(ship.heading) * (SHIP.radius + 4);
      addParticle(particles, bx, by,
        -Math.cos(ship.heading) * 90 + (random() - 0.5) * 40,
        -Math.sin(ship.heading) * 90 + (random() - 0.5) * 40,
        0.45, 2.5, '#ffb454');
    }

    // The star burns.
    const starD = Math.hypot(ship.x, ship.y);
    if (starD < system.star.radius + SHIP.radius) {
      const nx = ship.x / (starD || 1);
      const ny = ship.y / (starD || 1);
      ship.x = nx * (system.star.radius + SHIP.radius);
      ship.y = ny * (system.star.radius + SHIP.radius);
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) { ship.vx -= 2 * dot * nx; ship.vy -= 2 * dot * ny; }
      events |= damage(STAR_DAMAGE, 'flew into the star');
    }

    // Planets are solid: bounce off, pay hull.
    for (const planet of system.planets) {
      const dx = ship.x - planet.x;
      const dy = ship.y - planet.y;
      const d = Math.hypot(dx, dy);
      const min = planet.size + SHIP.radius;
      if (d < min && d > 0) {
        const nx = dx / d;
        const ny = dy / d;
        ship.x = planet.x + nx * min;
        ship.y = planet.y + ny * min;
        const dot = ship.vx * nx + ship.vy * ny;
        if (dot < 0) { ship.vx -= 1.0 * dot * nx; ship.vy -= 1.0 * dot * ny; }
        events |= damage(CRASH_DAMAGE, `struck ${planet.name}`);
      }
    }

    // The belt: rocks hurt, and they keep their own slow orbit.
    for (const rock of system.asteroids) {
      const dx = ship.x - rock.x;
      const dy = ship.y - rock.y;
      const d = Math.hypot(dx, dy);
      const min = rock.r + SHIP.radius;
      if (d < min && d > 0) {
        const nx = dx / d;
        const ny = dy / d;
        ship.x = rock.x + nx * min;
        ship.y = rock.y + ny * min;
        const dot = ship.vx * nx + ship.vy * ny;
        if (dot < 0) { ship.vx -= 1.0 * dot * nx; ship.vy -= 1.0 * dot * ny; }
        events |= damage(ASTEROID.hitDamage, 'hit an asteroid');
      }
    }

    // Depots: dock slow and close, the tank refills and the hull patches a little.
    ship.docked = null;
    for (const depot of system.depots) {
      const d = Math.hypot(ship.x - depot.x, ship.y - depot.y);
      if (d < 70 && shipSpeed(ship) < 60) {
        ship.docked = depot;
        if (ship.fuel < SHIP.fuelMax) {
          ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + 25 * dt);
          if (ship.fuel >= SHIP.fuelMax && !depot.fuelFull) {
            depot.fuelFull = true;
            events |= EVENT_DOCKED;
            log.add(`${depot.name} — tank full.`);
          }
        }
        if (ship.hull < SHIP.hullMax) ship.hull = Math.min(SHIP.hullMax, ship.hull + 2 * dt);
      } else if (d >= 70) {
        depot.fuelFull = false;
      }
    }

    // Scooping at Mirell: fly through the giant's high air and the tank fills, at hull risk.
    const mirell = system.planets[3];
    const md = Math.hypot(ship.x - mirell.x, ship.y - mirell.y);
    if (md < mirell.size + 60 && md > mirell.size) {
      ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + 10 * dt);
      ship.hull = Math.max(0, ship.hull - 1.5 * dt);
    }

    // Scanning: the survey itself.
    const scanEvent = scanner.step(dt, ship, system, wantScan, log);
    if (scanEvent !== null) {
      if (scanEvent.type === 'discovered') {
        state.data += scanEvent.data;
        state.timeLeft += SCORE.timeBonus;
        showBanner(`DISCOVERY — ${scanEvent.name}`, `+${scanEvent.data} DATA · +${SCORE.timeBonus}s mission time`);
        burst(ship.x, ship.y, '#7fd8ff', 26, 180);
        state.target = scanner.nextTarget(ship, system);
        events |= EVENT_DISCOVERED;
      } else if (scanEvent.type === 'revealed') {
        showBanner('ANOMALY PING', 'Something unknown — fly to it and scan.');
        events |= EVENT_REVEALED;
      } else if (scanEvent.type === 'scan-lost') {
        events |= EVENT_SCAN_LOST;
      }
    }
    if (scanner.scan.state === SCAN_RUNNING && state.scanFlashes !== Math.floor(scanner.scan.progress * 10)) {
      state.scanFlashes = Math.floor(scanner.scan.progress * 10);
    }

    // Particles fade.
    for (const p of particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    if (state.banner !== null && state.elapsed > state.bannerUntil) state.banner = null;
    if (ship.hull <= 0) {
      state.over = true;
      state.overReason = 'hull';
      return events | EVENT_OVER;
    }
    if (ship.fuel <= 0 && state.timeLeft < MISSION_SECONDS - 5) {
      // A stranded pilot is warned once, not nagged every frame.
      if (!state.fuelWarned) {
        state.fuelWarned = true;
        log.add('FUEL EMPTY — drifting. Reach a depot or scoop Mirell.');
      }
    } else if (ship.fuel > 5) {
      state.fuelWarned = false;
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.over = true;
      state.overReason = 'time';
      return events | EVENT_OVER;
    }
    return events;
  }

  /** Cycle the navigation target through the unscanned sites, in order. */
  function cycleTarget() {
    const sites = [];
    for (const planet of system.planets) if (!planet.scanned) sites.push({ kind: 'planet', ref: planet });
    for (const anomaly of system.anomalies) {
      if (anomaly.revealed && !anomaly.scanned) sites.push({ kind: 'anomaly', ref: anomaly });
    }
    if (sites.length === 0) {
      state.target = null;
      return;
    }
    let index = 0;
    if (state.target !== null) {
      const current = sites.findIndex((s) => s.ref === state.target.ref);
      index = (current + 1) % sites.length;
    }
    state.target = sites[index];
  }

  return { state, reset, step, cycleTarget, counts: () => scanner.counts(system) };
}
