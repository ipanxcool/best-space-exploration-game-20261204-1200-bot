// Voidlight Prospector: the staged screenshot scenes behind ?shot=start|play|
// survey|end. Each one plays the real rules forward from a fresh world for a
// fixed number of steps, steered by a simple autopilot (fly at the nearest
// unsurveyed site, hold off asteroids by veering away, hold E inside the
// survey ring), so the frame is what a short game really looks like and the
// same seed always gives the same frame.
import { STEP, SURVEY } from './config.js';
import { stepWorld } from './world.js';

const PLAY_SECONDS = 34;
const SURVEY_SECONDS = 46;
const END_LIMIT_SECONDS = 420;
const SAMPLE = STEP;

// Steer toward (tx, ty) while dodging any asteroid closer than 130px ahead.
function autopilot(state, tx, ty) {
  const ship = state.ship;
  let ax = tx - ship.x;
  let ay = ty - ship.y;
  const d = Math.hypot(ax, ay) || 1;
  ax /= d;
  ay /= d;
  for (const a of state.world.asteroids) {
    const ad = Math.hypot(a.x - ship.x, a.y - ship.y);
    if (ad < 190) {
      // Veer perpendicular to the rock.
      const px = -(a.y - ship.y) / (ad || 1);
      const py = (a.x - ship.x) / (ad || 1);
      ax += px * 1.8;
      ay += py * 1.8;
    }
  }
  // Stay clear of the star's heat.
  const sd = Math.hypot(ship.x - 2100, ship.y - 1450);
  if (sd < 480) {
    ax += (ship.x - 2100) / (sd || 1) * 1.2;
    ay += (ship.y - 1450) / (sd || 1) * 1.2;
  }
  const m = Math.hypot(ax, ay) || 1;
  ax /= m;
  ay /= m;
  const input = { up: ay < -0.35, down: ay > 0.35, left: ax < -0.35, right: ax > 0.35, brake: d < 60, survey: false };
  const near = state.world.sites.find((s) => !s.surveyed && Math.hypot(ship.x - s.x, ship.y - s.y) < SURVEY.radius + s.radius);
  if (near) {
    input.survey = true;
    input.brake = true;
    input.up = input.down = input.left = input.right = false;
  }
  return input;
}

function nearestUnsurveyed(state) {
  let best = null;
  let bestD = Infinity;
  for (const s of state.world.sites) {
    if (s.surveyed) continue;
    const d = Math.hypot(state.ship.x - s.x, state.ship.y - s.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function runFor(state, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (state.screen === 'won' || state.screen === 'over') break;
    const target = nearestUnsurveyed(state) || state.world.station;
    stepWorld(state, autopilot(state, target.x, target.y), STEP);
  }
}

/**
 * Set `state` to the named scene and return the screen to draw over it.
 * start: title screen after a short drift. play: mid-game, some sites done.
 * survey: the ship holding E inside a survey ring, progress visible.
 * end: played until the survey is complete (or the step cap), win screen.
 */
export function stageShot(name, state) {
  state.screen = 'play';
  if (name !== 'play' && name !== 'survey' && name !== 'end') {
    // Title: the fresh state, ship waiting at the station, no simulation —
    // the overlay is the shot, and the fuel and log stay pristine.
    state.hint = '';
    state.screen = 'title';
    return { screen: 'title' };
  }
  if (name === 'play') {
    runFor(state, PLAY_SECONDS);
    return { screen: 'play' };
  }
  if (name === 'survey') {
    // Run until the ship is actually mid-survey, then hold the frame at
    // about half progress so the survey ring and the planet both show.
    runFor(state, SURVEY_SECONDS);
    let waited = 0;
    while (!state.surveyTarget && waited < 120 && state.screen === 'play') {
      runFor(state, 1);
      waited += 1;
    }
    let held = 0;
    while (state.surveyTarget && state.surveyProgress < 0.55 && held < 5 && state.screen === 'play') {
      runFor(state, 0.5);
      held += 0.5;
    }
    return { screen: 'play' };
  }
  runFor(state, END_LIMIT_SECONDS);
  return { screen: state.screen === 'won' ? 'won' : 'play' };
}
