// The survey ship: Newtonian drift, a little damping, and the gravity of the star and the
// planets pulling at it. Thrust burns fuel; the brake burns less; a crash into a planet or
// a rock costs hull. The ship never stops on its own: drift is the game.
import { SHIP } from './config.js';

const TWO_PI = Math.PI * 2;

export function createShip() {
  const ship = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    heading: -Math.PI / 2,
    fuel: SHIP.fuelMax,
    hull: SHIP.hullMax,
    thrusting: false,
    braking: false,
    docked: null,
    invulnerable: 0,
  };

  function reset(startX, startY, heading) {
    ship.x = startX;
    ship.y = startY;
    ship.vx = 0;
    ship.vy = 0;
    ship.heading = heading;
    ship.fuel = SHIP.fuelMax;
    ship.hull = SHIP.hullMax;
    ship.thrusting = false;
    ship.braking = false;
    ship.docked = null;
    ship.invulnerable = 0;
  }

  /**
   * One step. `controls` is { turn, thrust, brake } with turn in -1..1. `gravity` is a list
   * of { x, y, pull } wells. Returns the fuel burned this step.
   */
  function step(dt, controls, gravity) {
    ship.thrusting = false;
    ship.braking = false;
    let burned = 0;
    ship.heading = (ship.heading + controls.turn * SHIP.turn * dt) % TWO_PI;
    if (controls.thrust && ship.fuel > 0) {
      ship.vx += Math.cos(ship.heading) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.heading) * SHIP.thrust * dt;
      burned += SHIP.fuelThrust * dt;
      ship.thrusting = true;
    }
    if (controls.brake) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 1) {
        const cut = Math.min(speed, SHIP.brake * dt);
        ship.vx -= (ship.vx / speed) * cut;
        ship.vy -= (ship.vy / speed) * cut;
        burned += SHIP.fuelBrake * dt;
        ship.braking = true;
      }
    }
    for (const well of gravity) {
      const dx = well.x - ship.x;
      const dy = well.y - ship.y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2) || 1;
      const pull = well.pull / Math.max(d2, 90000);
      ship.vx += (dx / d) * pull * dt;
      ship.vy += (dy / d) * pull * dt;
    }
    const damp = Math.max(0, 1 - SHIP.damping * dt);
    ship.vx *= damp;
    ship.vy *= damp;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.fuel = Math.max(0, ship.fuel - burned);
    if (ship.invulnerable > 0) ship.invulnerable -= dt;
    return burned;
  }

  return { ship, reset, step };
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}
