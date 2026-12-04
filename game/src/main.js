// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and debrief. The camera follows the
// ship in play and pulls back to show the system on the title screen.
//
// ?seed=N fixes the system. ?shot=start|play|discover|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, MISSION_SECONDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DISCOVERED, EVENT_DOCKED, EVENT_FLARE, EVENT_FLARE_WARN, EVENT_HIT, EVENT_OVER, EVENT_REVEALED } from './world.js';
import { ACTION_CONFIRM, ACTION_CYCLE, ACTION_PAUSE, createInput } from './input.js';
import { createSound } from './sound.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.camera);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let camera = { x: -500, y: 250, zoom: 0.62 };
  const ship = world.state.ship;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    camera = { x: ship.x, y: ship.y, zoom: 1 };
    sound.unlock();
    announce('Playing. Survey the six worlds before the mission clock runs out.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.data > best) {
      best = world.state.data;
      saveBest(best);
    }
    announce(`Survey over. ${world.state.data} data. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_CYCLE && screen === SCREEN_PLAY) world.cycleTarget();
    const waypoint = input.takeWaypoint();
    if (waypoint !== null && screen === SCREEN_PLAY) {
      // Screen pixels to world space through the camera.
      world.state.waypoint = {
        x: camera.x + (waypoint.x - 640) / camera.zoom,
        y: camera.y + (waypoint.y - 360) / camera.zoom,
      };
      const target = world.state.target;
      if (target) {
        // A click near the current target clears the waypoint; anywhere else, the
        // waypoint is just a marker — the pilot still flies by hand.
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { turn: 0, thrust: false, brake: false }, false);
      return;
    }
    const events = world.step(STEP, input.controls(), input.scanHeld());
    if (events & EVENT_DISCOVERED) {
      sound.discovered();
      announce(`Discovery. ${world.state.data} data.`);
    }
    if (events & EVENT_REVEALED) sound.revealed();
    if (events & EVENT_FLARE_WARN) sound.alarm();
    if (events & EVENT_FLARE) announce('Solar flare.');
    if (events & EVENT_HIT) {
      sound.thud();
      announce(`Hull ${Math.round(world.state.ship.hull)}.`);
    }
    if (events & EVENT_DOCKED) sound.docked();
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // The camera eases toward the ship in play, and rests wide on the title screen.
    if (screen === SCREEN_PLAY) {
      const k = 1 - Math.pow(0.001, STEP);
      camera.x += (ship.x - camera.x) * k;
      camera.y += (ship.y - camera.y) * k;
      camera.zoom += (1 - camera.zoom) * k;
    } else if (screen === SCREEN_TITLE) {
      camera.x = -500;
      camera.y = 250;
      camera.zoom = 0.62;
    }
    renderer.draw(world.state, screen, best, camera);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Kestrel, a deep-space survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

export { MISSION_SECONDS };
