// Voidlight Prospector: entry point. Wires the canvas, input and world together,
// runs the fixed-step loop, and stages deterministic screenshot scenes when
// the page is opened with ?shot=start|play|survey|end&seed=N.
import { VIEW, STEP } from './config.js';
import { createWorld, createState, stepWorld, resetWorld } from './world.js';
import { draw } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = Math.floor(VIEW.width * scale) + 'px';
  canvas.style.height = Math.floor(VIEW.height * scale) + 'px';
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const world = createWorld(seed);
const state = createState(world);
const input = createInput();

function announce() {
  if (!status) return;
  const s = state.ship;
  status.textContent = `Fuel ${Math.round(s.fuel)} percent. Hull ${Math.round(s.hull)} percent. ` +
    `Surveyed ${state.surveyed} of ${state.world.sites.length} sites. Credits ${state.credits}. ` +
    (state.hint || '');
}

if (shot) {
  // Screenshot mode: stage the scene, draw one frame, stop. The frame is
  // deterministic for a given shot name and seed.
  stageShot(shot, state);
  fitCanvas();
  draw(ctx, state);
  announce();
} else {
  window.addEventListener('resize', fitCanvas);
  fitCanvas();
  let last = performance.now();
  let acc = 0;
  let announceAt = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (state.screen === 'title') {
      if (input.isDown('Enter') || input.wasClicked()) state.screen = 'play';
      // The backdrop stays alive behind the title (twinkling stars) without
      // the world simulating: the ship waits safely at the station.
      state.time += STEP;
    } else if (state.screen === 'play') {
      acc += dt;
      while (acc >= STEP) {
        stepWorld(state, input.input, STEP);
        acc -= STEP;
        if (state.screen !== 'play') break;
      }
      if (input.isDown('KeyR')) {
        resetWorld(state);
        state.screen = 'play';
      }
    } else if (input.isDown('KeyR')) {
      resetWorld(state);
      state.screen = 'play';
    }
    if (input.wasClicked() && state.screen === 'title') state.screen = 'play';
    draw(ctx, state);
    if (now - announceAt > 1000) {
      announceAt = now;
      announce();
    }
  }
  requestAnimationFrame(frame);
}
