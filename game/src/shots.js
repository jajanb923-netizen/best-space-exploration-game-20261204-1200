// The screenshot scenes behind ?shot=start|play|discover|end. Each one plays the real rules
// forward from a fresh world, steered by the autopilot, so the frame is what a real game
// looks like and the same seed always gives the same frame. The camera for each scene is
// chosen to show the ship, a planet, the HUD and the log in one frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCAN_RUNNING } from './scan.js';
import { autopilotControls } from './autopilot.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 55;
const DISCOVER_SECONDS = 240;
const END_LIMIT_SECONDS = 600;

/** Run the world forward with the autopilot for up to `limit` seconds. Returns events. */
function playForward(world, limit, stopWhen) {
  let events = 0;
  for (let i = 0; i < limit / STEP; i += 1) {
    const { controls, wantScan } = autopilotControls(world.state);
    events = world.step(STEP, controls, wantScan);
    if (events & EVENT_OVER) break;
    if (stopWhen && stopWhen(world)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw, the best score to show and
 * the camera to use. Any unknown name is the start scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // Stop mid-scan at the second site: the frame shows the scan ring, the planet, the
    // dashed scan line, a log with finds in it and real resource figures — not empty transit.
    playForward(world, PLAY_SECONDS, (w) => w.state.scanner.state === SCAN_RUNNING && w.state.data > 0);
    return {
      screen: SCREEN_PLAY,
      best: 0,
      camera: { x: world.state.ship.x, y: world.state.ship.y, zoom: 1 },
    };
  }
  if (name === 'discover') {
    const before = world.state.data;
    playForward(world, DISCOVER_SECONDS, (w) => w.state.data > before);
    // Let the discovery banner land: a little more than a second, while it still stands.
    playForward(world, 1.2);
    return {
      screen: SCREEN_PLAY,
      best: 0,
      camera: { x: world.state.ship.x, y: world.state.ship.y, zoom: 1 },
    };
  }
  if (name === 'end') {
    playForward(world, END_LIMIT_SECONDS);
    return {
      screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY,
      best: world.state.data,
      camera: { x: world.state.ship.x, y: world.state.ship.y, zoom: 1 },
    };
  }
  // Start: a fresh world, idled a few seconds with no input so the system turns a little
  // and the ship sits on station at Depot Halo — nothing scanned yet, tank full, clock
  // whole. The camera pulls back to show the star, Vireo and the ship in one frame.
  for (let index = 0; index < START_SECONDS / STEP; index += 1) {
    world.step(STEP, { turn: 0, thrust: false, brake: false }, false);
  }
  return {
    screen: SCREEN_TITLE,
    best: 0,
    camera: { x: -500, y: 250, zoom: 0.62 },
  };
}
