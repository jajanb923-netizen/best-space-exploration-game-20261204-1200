// Scanning and discovery: what the survey is for. A scan only lands when the ship is close
// and slow, takes a few seconds, and costs fuel. Finishing one logs the find, pays data, buys
// back mission time, and points at the next unvisited site — so every discovery changes the
// next move. A scan pulse also reveals hidden anomalies it passes near.
import { SCAN, SCORE } from './config.js';
import { shipSpeed } from './ship.js';

export const SCAN_NONE = 0;
export const SCAN_RUNNING = 1;
export const SCAN_DONE = 2;

/** Distance from the ship to a site. Sites are planets (their site) or anomalies. */
function siteDistance(ship, site) {
  return Math.hypot(site.x - ship.x, site.y - ship.y);
}

export function createScanner() {
  const scan = { state: SCAN_NONE, target: null, progress: 0, pulse: 0 };

  function nearestScannable(ship, system) {
    let best = null;
    let bestD = Infinity;
    for (const planet of system.planets) {
      if (planet.scanned) continue;
      const d = Math.hypot(planet.x - ship.x, planet.y - ship.y) - planet.size;
      if (d < bestD) { bestD = d; best = { kind: 'planet', ref: planet, dist: d }; }
    }
    for (const anomaly of system.anomalies) {
      if (!anomaly.revealed || anomaly.scanned) continue;
      const d = Math.hypot(anomaly.x - ship.x, anomaly.y - ship.y);
      if (d < bestD) { bestD = d; best = { kind: 'anomaly', ref: anomaly, dist: d }; }
    }
    return best;
  }

  function canScan(ship, target) {
    return target !== null && target.dist <= SCAN.range && shipSpeed(ship) <= SCAN.maxSpeed;
  }

  /**
   * One step. `wantScan` is true while the pilot holds the scan key. Returns an event object
   * when something worth announcing happened: { type: 'discovered', ... } or
   * { type: 'revealed', ... }.
   */
  function step(dt, ship, system, wantScan, log) {
    let event = null;
    if (scan.state === SCAN_RUNNING) {
      const target = scan.target;
      const stillThere = target !== null && !target.ref.scanned;
      const inRange = stillThere && siteDistance(ship, target.ref) - (target.kind === 'planet' ? target.ref.size : 0) <= SCAN.range;
      if (!stillThere || !inRange || shipSpeed(ship) > SCAN.maxSpeed * 1.6 || ship.fuel <= 0) {
        scan.state = SCAN_NONE;
        scan.target = null;
        scan.progress = 0;
        return { type: 'scan-lost' };
      }
      scan.progress += dt / SCAN.seconds;
      scan.pulse += dt;
      if (scan.progress >= 1) {
        const ref = target.ref;
        ref.scanned = true;
        scan.state = SCAN_DONE;
        scan.target = null;
        scan.progress = 0;
        const data = ref.data;
        event = {
          type: 'discovered',
          kind: target.kind,
          name: target.kind === 'planet' ? `${ref.site} on ${ref.name}` : ref.name,
          data,
          blurb: ref.blurb,
          hint: ref.hint ?? null,
        };
        log.add(`FOUND ${event.name} — +${data} DATA${event.blurb ? ',' + event.blurb : ''}`);
        if (event.hint) log.add(`HINT ${event.hint}`);
      }
    } else if (wantScan) {
      const target = nearestScannable(ship, system);
      if (canScan(ship, target)) {
        scan.state = SCAN_RUNNING;
        scan.target = target;
        scan.progress = 0;
        scan.pulse = 0;
      }
    }
    // A running scan's pulse reveals hidden anomalies it passes near.
    if (scan.state === SCAN_RUNNING) {
      for (const anomaly of system.anomalies) {
        if (anomaly.revealed || anomaly.scanned) continue;
        if (Math.hypot(anomaly.x - ship.x, anomaly.y - ship.y) <= SCAN.revealRange) {
          anomaly.revealed = true;
          log.add(`ANOMALY PING — something unknown at ${Math.round(anomaly.x)}, ${Math.round(anomaly.y)}`);
          if (event === null) event = { type: 'revealed', name: anomaly.name };
        }
      }
    }
    return event;
  }

  /** The next place worth flying to: nearest unscanned site, revealed anomaly first. */
  function nextTarget(ship, system) {
    let best = null;
    let bestD = Infinity;
    for (const anomaly of system.anomalies) {
      if (!anomaly.revealed || anomaly.scanned) continue;
      const d = Math.hypot(anomaly.x - ship.x, anomaly.y - ship.y);
      if (d < bestD) { bestD = d; best = { kind: 'anomaly', ref: anomaly }; }
    }
    if (best !== null) return best;
    for (const planet of system.planets) {
      if (planet.scanned) continue;
      const d = Math.hypot(planet.x - ship.x, planet.y - ship.y);
      if (d < bestD) { bestD = d; best = { kind: 'planet', ref: planet }; }
    }
    return best;
  }

  function counts(system) {
    const sites = system.planets.length + system.anomalies.length;
    const found = system.planets.filter((p) => p.scanned).length
      + system.anomalies.filter((a) => a.scanned).length;
    return { sites, found };
  }

  return { scan, step, nearestScannable, canScan, nextTarget, counts };
}

export { SCORE };
