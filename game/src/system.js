// The star system itself: where everything sits, and the starfield behind it. Generation is
// seeded, so a seed always builds the same system; the planets sit on slow orbits and drift
// a little as the mission runs, so the map is alive but never surprises the pilot.
import { ANOMALIES, ASTEROID, DEPOTS, PLANETS, STAR } from './config.js';

const TWO_PI = Math.PI * 2;

function pointOnOrbit(orbit, angle) {
  return { x: Math.cos(angle) * orbit, y: Math.sin(angle) * orbit };
}

export function createSystem(random) {
  // Background stars: three parallax layers, each a scatter of points across a wide field.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = 260 - layer * 70;
    const spread = 5200 - layer * 900;
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: (random() * 2 - 1) * spread,
        y: (random() * 2 - 1) * spread,
        r: 0.6 + random() * (1.6 - layer * 0.4),
        a: 0.35 + random() * 0.6,
        layer,
      });
    }
  }
  // Nebula blobs: soft coloured clouds that make the dark read as a place.
  const nebulae = [];
  const nebulaColours = ['rgba(90, 70, 160, 0.10)', 'rgba(40, 110, 130, 0.10)', 'rgba(160, 70, 90, 0.08)'];
  for (let i = 0; i < 9; i += 1) {
    nebulae.push({
      x: (random() * 2 - 1) * 3600,
      y: (random() * 2 - 1) * 3600,
      r: 700 + random() * 900,
      colour: nebulaColours[i % nebulaColours.length],
    });
  }

  const planets = PLANETS.map((def) => {
    const pos = pointOnOrbit(def.orbit, def.angle);
    // Surface marks: craters for rock worlds, bands for the giant, cracks for the ice.
    const marks = [];
    const markCount = def.kind === 'giant' ? 0 : 7 + Math.floor(random() * 6);
    for (let i = 0; i < markCount; i += 1) {
      const a = random() * TWO_PI;
      const d = random() * def.size * 0.62;
      marks.push({
        x: Math.cos(a) * d,
        y: Math.sin(a) * d,
        r: def.size * (0.08 + random() * 0.16),
        shade: random() < 0.5 ? 'dark' : 'light',
      });
    }
    const bands = [];
    if (def.kind === 'giant') {
      for (let i = 0; i < 7; i += 1) {
        bands.push({ y: -def.size + (i + 0.5) * (2 * def.size) / 7, w: def.size * (0.12 + random() * 0.2) });
      }
    }
    return {
      ...def,
      x: pos.x,
      y: pos.y,
      orbitSpeed: 0.004 / Math.sqrt(def.orbit / 640),
      angle: def.angle,
      marks,
      bands,
      scanned: false,
    };
  });

  // Depots ride with their world: each one keeps a fixed offset from its planet, so the
  // planet can never orbit into the station — and a pilot always finds fuel beside a world.
  const depotNear = [1, 4, 5];
  const depots = DEPOTS.map((def, i) => {
    const planet = planets[depotNear[i]];
    const pos = pointOnOrbit(def.orbit, def.angle);
    return {
      ...def,
      x: pos.x,
      y: pos.y,
      near: planet,
      offX: pos.x - planet.x,
      offY: pos.y - planet.y,
    };
  });

  // Hidden anomalies ride with their planet: each one keeps a fixed offset from it, so a
  // scan that finds the planet can ping the anomaly beside it however far the orbit turns.
  const anomalyNear = [2, 3, 4];
  const anomalies = ANOMALIES.map((def, i) => {
    const planet = planets[anomalyNear[i]];
    return {
      ...def,
      near: planet,
      offX: def.x - planet.x,
      offY: def.y - planet.y,
      revealed: false,
      scanned: false,
    };
  });

  const asteroids = [];
  for (let i = 0; i < ASTEROID.count; i += 1) {
    const angle = random() * TWO_PI;
    const radius = ASTEROID.beltInner + random() * (ASTEROID.beltOuter - ASTEROID.beltInner);
    const verts = [];
    const n = 6 + Math.floor(random() * 4);
    for (let v = 0; v < n; v += 1) {
      const va = (v / n) * TWO_PI;
      verts.push({ x: Math.cos(va), y: Math.sin(va), r: 0.7 + random() * 0.5 });
    }
    asteroids.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      r: ASTEROID.minRadius + random() * (ASTEROID.maxRadius - ASTEROID.minRadius),
      angle,
      radius,
      spin: (random() - 0.5) * 0.6,
      rot: random() * TWO_PI,
      orbitSpeed: 0.008 / Math.sqrt(radius / 640),
      verts,
    });
  }

  return {
    star: { x: 0, y: 0, radius: STAR.radius },
    stars,
    nebulae,
    planets,
    depots,
    anomalies,
    asteroids,
    /** Planets and the belt drift along their orbits a little each step. */
    step(dt) {
      for (const planet of planets) {
        planet.angle += planet.orbitSpeed * dt;
        planet.x = Math.cos(planet.angle) * planet.orbit;
        planet.y = Math.sin(planet.angle) * planet.orbit;
      }
      for (const anomaly of anomalies) {
        anomaly.x = anomaly.near.x + anomaly.offX;
        anomaly.y = anomaly.near.y + anomaly.offY;
      }
      for (const depot of depots) {
        depot.x = depot.near.x + depot.offX;
        depot.y = depot.near.y + depot.offY;
      }
      for (const rock of asteroids) {
        rock.angle += rock.orbitSpeed * dt;
        rock.x = Math.cos(rock.angle) * rock.radius;
        rock.y = Math.sin(rock.angle) * rock.radius;
        rock.rot += rock.spin * dt;
      }
    },
  };
}
