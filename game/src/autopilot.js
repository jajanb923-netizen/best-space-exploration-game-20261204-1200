// The autopilot: a simple pilot that flies the real rules, used to stage the screenshot
// scenes and to play-test the game headlessly. It never cheats: it only uses the same
// controls a player has. It flies by velocity control — it works out the velocity it wants
// (toward the target, slower when close) and thrusts along the difference — so it intercepts
// a moving planet instead of flying past it. It routes around the star instead of through
// it, sidesteps rocks, escapes a planet it drifts too close to, and diverts to a fuel depot
// when the tank runs low.
import { SCAN } from './config.js';
import { shipSpeed } from './ship.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Closest approach of the segment from `from` to `to` to the origin (the star), with the
 *  fraction along the segment where it happens: only a pass strictly between the two ends
 *  counts as crossing the star's neighbourhood. */
function starClearance(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return { clearance: Math.hypot(from.x, from.y), t: 0 };
  const t = -(from.x * dx + from.y * dy) / len2;
  const clamped = Math.max(0, Math.min(1, t));
  const cx = from.x + clamped * dx;
  const cy = from.y + clamped * dy;
  return { clearance: Math.hypot(cx, cy), t };
}

export function autopilotControls(state) {
  const ship = state.ship;
  const controls = { turn: 0, thrust: false, brake: false };
  let wantScan = false;

  // Low fuel: divert to the nearest depot and sit on it until the tank is nearly full.
  let target = state.target;
  if (ship.fuel < 35 && ship.docked === null) {
    let bestDepot = null;
    let bestD = Infinity;
    for (const depot of state.system.depots) {
      const d = Math.hypot(depot.x - ship.x, depot.y - ship.y);
      if (d < bestD) { bestD = d; bestDepot = depot; }
    }
    if (bestDepot !== null) target = { kind: 'depot', ref: bestDepot };
  }
  if (ship.docked !== null && ship.fuel < 90) {
    return { controls, wantScan };
  }
  // Survey done: fly home to the nearest depot and park there, instead of drifting.
  if (target === null) {
    let bestDepot = null;
    let bestD = Infinity;
    for (const depot of state.system.depots) {
      const d = Math.hypot(depot.x - ship.x, depot.y - ship.y);
      if (d < bestD) { bestD = d; bestDepot = depot; }
    }
    if (bestDepot !== null) target = { kind: 'depot', ref: bestDepot };
  }
  if (target === null) return { controls, wantScan };

  const starD = Math.hypot(ship.x, ship.y);
  const speed = shipSpeed(ship);

  // Aim point: the target, unless the straight line to it passes too close to the star,
  // in which case a point on a wide ring around the star, on the target's side of it.
  let aimX = target.ref.x;
  let aimY = target.ref.y;
  let detouring = false;
  const pass = starClearance(ship, target.ref);
  if (pass.t > 0 && pass.t < 1 && pass.clearance < 800 && starD > 400) {
    const angShip = Math.atan2(ship.y, ship.x);
    const angTarget = Math.atan2(target.ref.y, target.ref.x);
    const side = angleDiff(angTarget, angShip) >= 0 ? 1 : -1;
    const detourAngle = angShip + side * 1.2;
    aimX = Math.cos(detourAngle) * 950;
    aimY = Math.sin(detourAngle) * 950;
    detouring = true;
  }

  // Hard rule: too close to the star, fly straight away from it whatever the target is.
  // A flare warning widens the rule: the burn reaches further than the surface.
  const fleeRadius = state.flareWarn || state.flareActive > 0 ? 1150 : 650;
  if (starD < fleeRadius) {
    const away = Math.atan2(ship.y, ship.x);
    const awayDiff = angleDiff(away, ship.heading);
    controls.turn = Math.abs(awayDiff) < 0.05 ? 0 : awayDiff > 0 ? 1 : -1;
    if (Math.abs(awayDiff) < 0.8) controls.thrust = true;
    if (speed > 120) controls.brake = true;
    return { controls, wantScan };
  }

  const dx = aimX - ship.x;
  const dy = aimY - ship.y;
  const dist = Math.hypot(dx, dy);
  const arriveDist = target.kind === 'planet' ? target.ref.size + 130 : target.kind === 'depot' ? 60 : 130;

  // Wanted velocity: toward the aim point, slower when close; hovering when a scan can land.
  const scanning = !detouring && target.kind !== 'depot' && dist < arriveDist + 60 && speed < SCAN.maxSpeed;
  const wantSpeed = scanning ? 0 : detouring ? 220 : Math.min(200, Math.max(55, dist * 0.45));
  let wantVx = (dx / (dist || 1)) * wantSpeed;
  let wantVy = (dy / (dist || 1)) * wantSpeed;

  // Planet escape: a planet that is not the target is solid — if the ship is closing on
  // one, get out radially, early enough that the speed cannot carry it into the surface.
  // The danger radius grows with speed, so a fast transit is pushed wide while a slow
  // hover beside a scan target is left alone.
  for (const planet of state.system.planets) {
    if (target.kind === 'planet' && planet === target.ref) continue;
    const pdx = ship.x - planet.x;
    const pdy = ship.y - planet.y;
    const pd = Math.hypot(pdx, pdy);
    const danger = planet.size + 60 + speed * 0.9;
    const toward = speed > 10 ? (ship.vx * -pdx + ship.vy * -pdy) / (speed * (pd || 1)) : 0;
    if (pd < danger && toward > 0.2) {
      wantVx = (pdx / (pd || 1)) * 200;
      wantVy = (pdy / (pd || 1)) * 200;
      break;
    }
  }

  // Belt dodge: a rock dead ahead and closing gets a sidestep, toward whichever side
  // keeps the aim point closer.
  let dodgeHeading = null;
  if (speed > 40) {
    const vx = ship.vx / speed;
    const vy = ship.vy / speed;
    for (const rock of state.system.asteroids) {
      const rx = rock.x - ship.x;
      const ry = rock.y - ship.y;
      const rd = Math.hypot(rx, ry);
      if (rd < 220 && (rx / rd) * vx + (ry / rd) * vy > 0.6) {
        const rockAngle = Math.atan2(ry, rx);
        const left = rockAngle + Math.PI / 2;
        const right = rockAngle - Math.PI / 2;
        const wantHeading = Math.atan2(dy, dx);
        dodgeHeading = Math.abs(angleDiff(left, wantHeading)) < Math.abs(angleDiff(right, wantHeading)) ? left : right;
        break;
      }
    }
  }

  // Velocity control: thrust along the difference between wanted and actual velocity.
  const dvx = wantVx - ship.vx;
  const dvy = wantVy - ship.vy;
  const dv = Math.hypot(dvx, dvy);
  if (dv > 8) {
    const wantHeading = dodgeHeading !== null ? dodgeHeading : Math.atan2(dvy, dvx);
    const diff = angleDiff(wantHeading, ship.heading);
    controls.turn = Math.abs(diff) < 0.05 ? 0 : diff > 0 ? 1 : -1;
    if (Math.abs(diff) < 0.5 && ship.fuel > 8) controls.thrust = true;
    else if (Math.abs(diff) > 2.4 && speed > 60) controls.brake = true;
  } else if (speed > wantSpeed + 20) {
    controls.brake = true;
  }

  if (scanning) {
    wantScan = true;
    controls.thrust = false;
    if (speed > 30) controls.brake = true;
  }
  return { controls, wantScan };
}
