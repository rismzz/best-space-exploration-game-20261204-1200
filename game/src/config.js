// STARFALL CHART — Deep Survey: shared constants for the whole game.
// One clear job: every number and label the other modules agree on lives here.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 3600;
export const WORLD_H = 2400;
export const STEP = 1 / 60;
export const MISSION_TIME = 360; // seconds on the mission clock
export const SURVEY_TIME = 1.6; // seconds a survey channel takes
export const SCAN_COOLDOWN = 1.5;
export const BASE_SCAN_RADIUS = 520;
export const UPGRADED_SCAN_RADIUS = 920;

// Screens the game moves between.
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_END = 'end';

// The star everything orbits.
export const STAR = { x: 1800, y: 1200, radius: 150, name: 'Ember Prime' };

// Ship tuning: thrust you can feel, drift you have to plan around.
export const SHIP = {
  accel: 300,
  turn: 3.6,
  maxSpeed: 430,
  radius: 14,
  fuelBurn: 1.15, // per second of full thrust
  scanCost: 1,
  surveyRange: 46, // extra reach beyond a site's own radius
};

// Dock prices at Pell Station (credits).
export const DOCK_PRICES = { fuel: 30, repair: 25, scanner: 60, engine: 80, plating: 70 };
export const DOCK_FUEL_AMOUNT = 50;
export const DOCK_REPAIR_AMOUNT = 40;

// How close the nav computer calls "arrived" (pixels from the target).
export const AUTOPILOT_ARRIVE = 60;

// Flare cycle: warning seconds before the flare itself.
export const FLARE_WARN_SECONDS = 6;
export const FLARE_ACTIVE_SECONDS = 8;

export const COLORS = {
  bg: '#050914',
  bgDeep: '#02040a',
  hud: '#9fd8ff',
  hudDim: '#5d7f9e',
  amber: '#ffc857',
  green: '#7dffa8',
  red: '#ff6b6b',
  panel: 'rgba(6, 18, 34, 0.82)',
  panelEdge: '#2a4a66',
  star: '#ffb347',
};

// Events the world reports to the shell (bit flags).
export const EVENT_NONE = 0;
export const EVENT_DISCOVER = 1;
export const EVENT_ARTIFACT = 2;
export const EVENT_HURT = 4;
export const EVENT_DOCK = 8;
export const EVENT_WIN = 16;
export const EVENT_LOSE = 32;
