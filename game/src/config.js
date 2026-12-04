// Every tuning number, colour and place in one place. The world is a star system about
// 8,400 units across; the camera shows a 1,280 x 720 window of it, so no rule below depends
// on the screen size. All names, places and art are original to this game.
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Mission length in seconds: the clock is the game's time pressure. */
export const MISSION_SECONDS = 360;

/** The ship. Thrust is the only way to move; there is no friction in space, only a whisper
 *  of damping so a pilot can stop without burning half the tank on the brake. */
export const SHIP = {
  radius: 13,
  thrust: 250,
  brake: 300,
  turn: 3.6,
  maxSpeed: 430,
  damping: 0.12,
  fuelMax: 100,
  fuelThrust: 3.5,
  fuelBrake: 3.0,
  fuelScan: 2.0,
  hullMax: 100,
};

/** A scan only lands when the ship is close and slow: that is the route decision. */
export const SCAN = {
  range: 230,
  maxSpeed: 95,
  seconds: 2.5,
  revealRange: 1300,
};

/** What a finished scan is worth, and the time it buys back: discoveries extend the mission. */
export const SCORE = {
  site: 40,
  anomaly: 120,
  timeBonus: 20,
  depotBonus: 0,
};

export const ASTEROID = {
  count: 60,
  beltInner: 1980,
  beltOuter: 2280,
  hitDamage: 8,
  minRadius: 7,
  maxRadius: 22,
};

export const FLARE = {
  firstAt: 50,
  every: 55,
  warnSeconds: 10,
  dangerRadius: 1250,
  damage: 3,
};

/** Planets, outward from the star. orbit is the radius of the orbit, angle the starting
 *  position on it, size the drawn radius. site is the named place worth scanning on it,
 *  data what that scan is worth, hint what its log entry points at next. */
export const PLANETS = [
  { name: 'Ember', orbit: 640, angle: 0.6, size: 34, data: 50,
    body: '#c65a2e', dark: '#7e2f16', light: '#ff9a52',
    kind: 'scorched', site: 'Glass Dunes', blurb: ' dunes of black glass, fused by the star',
    hint: 'The glass dunes hum at a frequency the vents on Vireo answer.' },
  { name: 'Vireo', orbit: 1120, angle: 2.4, size: 46, data: 60,
    body: '#2e8f7a', dark: '#14584a', light: '#7fd8c0',
    kind: 'ocean', site: 'Abyssal Vents', blurb: ' warm vents blooming on a dark ocean floor',
    hint: 'Something in the vents points outward, past the rust of Kargath.' },
  { name: 'Kargath', orbit: 1720, angle: 4.4, size: 52, data: 70,
    body: '#a4552f', dark: '#5f2c17', light: '#e08a54',
    kind: 'desert', site: 'Sunken Relic', blurb: ' a buried hull, older than any chart',
    hint: 'The relic’s beacon names a cold archive far out, past the giant.' },
  { name: 'Mirell', orbit: 2460, angle: 1.2, size: 86, data: 80,
    body: '#c9a86a', dark: '#7a5c2e', light: '#f2ddab',
    kind: 'giant', site: 'Storm Eye', blurb: ' a storm wider than worlds, turning slow',
    hint: 'The storm’s eye holds a signal that only the dark ice can answer.' },
  { name: 'Thessaly', orbit: 3160, angle: 3.5, size: 44, data: 90,
    body: '#9fc4e8', dark: '#4d7296', light: '#eaf6ff',
    kind: 'ice', site: 'Frozen Archive', blurb: ' vaults under blue ice, still powered',
    hint: 'The archive’s last entry is a whisper from beyond the belt: Nyx.' },
  { name: 'Nyx', orbit: 3840, angle: 5.5, size: 38, data: 200,
    body: '#5b4a8a', dark: '#2c2145', light: '#a794d8',
    kind: 'rogue', site: 'The Quiet Signal', blurb: ' a signal with no sender, waiting',
    hint: 'The signal is answered. The survey is complete.' },
];

/** Fuel depots: dock slow and close and the tank refills. */
export const DEPOTS = [
  { name: 'Depot Halo', orbit: 1120, angle: 2.4 + 0.55, size: 16 },
  { name: 'Depot Farlight', orbit: 3160, angle: 3.5 - 0.5, size: 16 },
  { name: 'Depot Eventide', orbit: 3840, angle: 5.5 - 0.55, size: 16 },
];

/** Hidden sites: invisible until a scan pulse passes near them, then a ping on the map.
 *  Each one sits within a scan's reach of a planet, so a survey that works the planets
 *  finds them: the Derelict off Kargath, the Crystal Field off Mirell, the Beacon off
 *  Thessaly. */
export const ANOMALIES = [
  { name: 'Derelict Freighter', x: 300, y: -1900, data: 120,
    blurb: ' a freighter with its lights still on and nobody aboard' },
  { name: 'Crystal Field', x: 1400, y: 2900, data: 120,
    blurb: ' crystals singing in the dark between the giant and the ice' },
  { name: 'Ancient Beacon', x: -2300, y: -1900, data: 150,
    blurb: ' a beacon older than the star’s charts, still transmitting' },
];

export const STAR = { radius: 150 };

export const RANKS = [
  { min: 0, name: 'CADET', line: 'The system keeps most of its secrets.' },
  { min: 200, name: 'SURVEYOR', line: 'A solid chart. The Guild nods.' },
  { min: 450, name: 'PATHFINDER', line: 'Nearly the whole system, mapped by one ship.' },
  { min: 700, name: 'MASTER CARTOGRAPHER', line: 'Every secret found. The chart is yours.' },
];

export const PALETTE = {
  backdrop: '#05070f',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: '#2a3a5e',
  text: '#e8eefc',
  muted: '#93a3c4',
  dim: '#5c6c8f',
  fuel: '#ffb454',
  hull: '#5ee0a0',
  data: '#7fd8ff',
  time: '#e8eefc',
  danger: '#ff6b5e',
  gold: '#ffd166',
  star: '#ffd9a0',
  scanRing: '#7fd8ff',
  target: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survey is kept between visits (this browser only). */
export const BEST_KEY = 'kestrel-survey.best';
