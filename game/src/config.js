// Voidlight Prospector: tuning constants for the game world.
// All numbers are in world units (pixels) and seconds unless noted.
export const VIEW = { width: 1280, height: 800 };

export const WORLD = { width: 4200, height: 2800 };

export const SHIP = {
  radius: 14,
  thrust: 260, // acceleration, px/s^2
  maxSpeed: 320,
  drag: 0.55, // velocity damping per second
  brake: 3.2, // extra damping while Space is held
  fuelDrain: 1.4, // fuel per second at full thrust
  turnSpeed: 0, // the ship faces its velocity; no separate turning
};

export const SURVEY = {
  radius: 110, // must be this close to a site to survey it
  seconds: 2.5, // hold E this long to complete a survey
  stationRadius: 130, // dock with the station inside this range
};

export const FUEL_CELL_VALUE = 25;
export const START_FUEL = 100;
export const START_HULL = 100;
export const ASTEROID_HIT_DAMAGE = 8;
export const STAR_HEAT_RADIUS = 260;
export const STAR_HEAT_DPS = 6;

// Credits paid per unit of each resource when its site is surveyed.
export const RESOURCE_VALUE = {
  xenocrystal: 22,
  titanite: 18,
  ice: 12,
  relic: 30,
  helium: 16,
  signal: 40,
};

export const STEP = 1 / 60;
