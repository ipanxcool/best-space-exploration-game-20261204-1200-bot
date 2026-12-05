// Voidlight Prospector: the world model. Everything the game simulates lives
// here — the ship, the survey sites, the asteroid belt, the station, the
// discovery log — so the renderer only draws and the shot stager only steps.
import { WORLD, SHIP, SURVEY, FUEL_CELL_VALUE, START_FUEL, START_HULL, ASTEROID_HIT_DAMAGE, STAR_HEAT_RADIUS, STAR_HEAT_DPS, RESOURCE_VALUE, STEP } from './config.js';
import { mulberry32, range, clamp, dist2 } from './random.js';

// The six survey sites of the Kestrel Reach. Each has its own palette,
// resource and survey payout, and its own line in the discovery log.
export const SITES = [
  { id: 'virelia', name: 'Virelia', kind: 'Jungle World', resource: 'xenocrystal', resourceName: 'Xenocrystal', units: 12, x: 640, y: 560, radius: 64, colors: ['#2fae6e', '#1d7a4a', '#7fe0a8'], ring: '#57d68d' },
  { id: 'cinder', name: 'Cinder', kind: 'Volcanic World', resource: 'titanite', resourceName: 'Titanite', units: 14, x: 3480, y: 620, radius: 58, colors: ['#e2482e', '#8f1f0e', '#ffb347'], ring: '#ff7a4d' },
  { id: 'glaciem', name: 'Glaciem', kind: 'Ice World', resource: 'ice', resourceName: 'Water Ice', units: 16, x: 620, y: 2240, radius: 62, colors: ['#bfe6ff', '#5f9fd0', '#eaf7ff'], ring: '#9fd4ff' },
  { id: 'hollow', name: 'Hollow', kind: 'Barren Rock', resource: 'relic', resourceName: 'Relic Alloys', units: 8, x: 3560, y: 2200, radius: 52, colors: ['#a08b6d', '#6b5a44', '#d8c49a'], ring: '#d8b98a' },
  { id: 'zephra', name: 'Zephra', kind: 'Gas Giant', resource: 'helium', resourceName: 'Helium-3', units: 18, x: 2100, y: 480, radius: 92, colors: ['#9a6fd0', '#5b3a8c', '#d3a6ff'], ring: '#c79aff' },
  { id: 'shattered', name: 'The Shattered Ring', kind: 'Debris Anomaly', resource: 'signal', resourceName: 'Ancient Signal', units: 6, x: 2100, y: 2380, radius: 74, colors: ['#e8c84a', '#a8871f', '#fff3b0'], ring: '#ffe066' },
];

export const STAR = { x: 2100, y: 1450, radius: 150, name: 'Ember' };
export const STATION = { x: 2100, y: 1450, radius: 46, name: 'Kestrel Gate' };
// The station orbits the star at a fixed offset so it is easy to find.
export const STATION_OFFSET = { x: 420, y: -260 };

export function createWorld(seed) {
  const rng = mulberry32(seed);
  // Parallax starfield: three layers of stars with fixed positions.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [150, 90, 50][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({ x: rng() * WORLD.width, y: rng() * WORLD.height, r: range(rng, 0.6, 1.6 + layer * 0.7), layer, tw: range(rng, 0, Math.PI * 2) });
    }
  }
  // Asteroid belt: a loose ring around the middle of the map, plus strays.
  const asteroids = [];
  for (let i = 0; i < 34; i += 1) {
    const angle = rng() * Math.PI * 2;
    const rad = range(rng, 700, 1150);
    const x = clamp(2100 + Math.cos(angle) * rad * 1.25, 120, WORLD.width - 120);
    const y = clamp(1450 + Math.sin(angle) * rad, 120, WORLD.height - 120);
    const verts = [];
    const nv = 7 + Math.floor(rng() * 4);
    for (let v = 0; v < nv; v += 1) verts.push(range(rng, 0.7, 1.3));
    asteroids.push({
      x, y, r: range(rng, 14, 34), verts,
      rot: rng() * Math.PI * 2, spin: range(rng, -0.4, 0.4),
      vx: range(rng, -9, 9), vy: range(rng, -9, 9),
    });
  }
  // Fuel cells drift near the lanes between sites.
  const cells = [];
  for (let i = 0; i < 9; i += 1) {
    cells.push({ x: range(rng, 300, WORLD.width - 300), y: range(rng, 300, WORLD.height - 300), taken: false, bob: rng() * Math.PI * 2 });
  }
  const station = { x: STAR.x + STATION_OFFSET.x, y: STAR.y + STATION_OFFSET.y, radius: STATION.radius, name: STATION.name };
  return { seed, rng, stars, asteroids, cells, station, sites: SITES.map((s) => ({ ...s, surveyed: false })) };
}

export function createState(world) {
  return {
    world,
    screen: 'title', // title | play | won | over
    time: 0,
    ship: { x: world.station.x, y: world.station.y + 190, vx: 0, vy: 0, angle: -Math.PI / 2, fuel: START_FUEL, hull: START_HULL, thrusting: false },
    cargo: {}, // resource id -> units
    cargoUnits: 0,
    credits: 0,
    surveyed: 0,
    surveyTarget: null, // site id currently being surveyed
    surveyProgress: 0,
    log: [{ text: 'Departed Kestrel Gate. Survey 6 sites to complete the sector.', t: 0 }],
    particles: [],
    shake: 0,
    docked: false,
    hint: '',
    overReason: '',
    flash: 0, // red flash timer after hull damage
  };
}

function addLog(state, text) {
  state.log.push({ text, t: state.time });
  if (state.log.length > 6) state.log.shift();
}

function spawnSparks(state, x, y, n, color) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 120;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5 + Math.random() * 0.4, max: 0.9, color, r: 1.5 + Math.random() * 2 });
  }
}

export function stepWorld(state, input, dt) {
  const ship = state.ship;
  const world = state.world;
  state.time += dt;
  const accel = { x: 0, y: 0 };
  if (input.up) accel.y -= 1;
  if (input.down) accel.y += 1;
  if (input.left) accel.x -= 1;
  if (input.right) accel.x += 1;
  const mag = Math.hypot(accel.x, accel.y);
  ship.thrusting = mag > 0 && ship.fuel > 0;
  if (ship.thrusting) {
    const nx = accel.x / mag;
    const ny = accel.y / mag;
    ship.vx += nx * SHIP.thrust * dt;
    ship.vy += ny * SHIP.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrain * dt);
    ship.angle = Math.atan2(ship.vy, ship.vx);
    // Engine trail.
    if (Math.random() < 0.6) {
      state.particles.push({ x: ship.x - Math.cos(ship.angle) * 16, y: ship.y - Math.sin(ship.angle) * 16, vx: -Math.cos(ship.angle) * 60 + (Math.random() - 0.5) * 30, vy: -Math.sin(ship.angle) * 60 + (Math.random() - 0.5) * 30, life: 0.35, max: 0.35, color: '#ffb347', r: 2 });
    }
  }
  const damp = Math.exp(-(SHIP.drag + (input.brake ? SHIP.brake : 0)) * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x = clamp(ship.x + ship.vx * dt, 40, WORLD.width - 40);
  ship.y = clamp(ship.y + ship.vy * dt, 40, WORLD.height - 40);
  if (ship.x <= 40 || ship.x >= WORLD.width - 40) ship.vx *= -0.5;
  if (ship.y <= 40 || ship.y >= WORLD.height - 40) ship.vy *= -0.5;

  // Star heat: flying too close to Ember cooks the hull.
  const starD = Math.hypot(ship.x - STAR.x, ship.y - STAR.y);
  if (starD < STAR.radius + STAR_HEAT_RADIUS) {
    ship.hull = Math.max(0, ship.hull - STAR_HEAT_DPS * dt);
    state.flash = Math.max(state.flash, 0.15);
    if (Math.random() < 0.2) addLog(state, 'Warning: hull temperature rising near Ember.');
  }

  // Asteroids drift, spin and bounce off the ship.
  for (const a of world.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.x < 60 || a.x > WORLD.width - 60) a.vx *= -1;
    if (a.y < 60 || a.y > WORLD.height - 60) a.vy *= -1;
    const d = Math.hypot(ship.x - a.x, ship.y - a.y);
    if (d < a.r + SHIP.radius) {
      const nx = (ship.x - a.x) / (d || 1);
      const ny = (ship.y - a.y) / (d || 1);
      ship.vx = nx * 190 + a.vx;
      ship.vy = ny * 190 + a.vy;
      ship.x = a.x + nx * (a.r + SHIP.radius + 2);
      ship.y = a.y + ny * (a.r + SHIP.radius + 2);
      if (state.time - (a.lastHit || -99) > 1.5) {
        a.lastHit = state.time;
        ship.hull = Math.max(0, ship.hull - ASTEROID_HIT_DAMAGE);
        state.shake = 0.35;
        state.flash = 0.4;
        spawnSparks(state, ship.x, ship.y, 14, '#ffb347');
        addLog(state, `Hull hit by asteroid! Hull ${Math.round(ship.hull)}%.`);
      }
    }
  }

  // Fuel cells: fly through one to take it.
  for (const c of world.cells) {
    if (c.taken) continue;
    c.bob += dt * 2;
    if (dist2(ship.x, ship.y, c.x, c.y) < (SHIP.radius + 18) ** 2) {
      c.taken = true;
      ship.fuel = Math.min(100, ship.fuel + FUEL_CELL_VALUE);
      spawnSparks(state, c.x, c.y, 10, '#4dd8ff');
      addLog(state, `Fuel cell collected (+${FUEL_CELL_VALUE} fuel).`);
    }
  }

  // Docking: slow inside the station ring refuels, repairs and sells cargo.
  const stD = Math.hypot(ship.x - world.station.x, ship.y - world.station.y);
  const wasDocked = state.docked;
  state.docked = stD < SURVEY.stationRadius && speed < 60;
  if (state.docked && !wasDocked) {
    // Selling the hold: 5 credits per unit on top of the survey payout.
    const sold = state.cargoUnits;
    const sale = sold * 5;
    state.credits += sale;
    ship.fuel = 100;
    ship.hull = Math.min(100, ship.hull + 30);
    state.cargo = {};
    state.cargoUnits = 0;
    addLog(state, sold > 0 ? `Docked at Kestrel Gate. Sold ${sold} units for Cr ${sale}, refuelled, hull patched.` : 'Docked at Kestrel Gate. Refuelled, hull patched.');
  }

  // Surveying: hold E inside a site's ring to scan it.
  let near = null;
  for (const s of world.sites) {
    if (!s.surveyed && dist2(ship.x, ship.y, s.x, s.y) < (SURVEY.radius + s.radius) ** 2) { near = s; break; }
  }
  if (near && input.survey && ship.fuel > 0) {
    if (state.surveyTarget !== near.id) {
      state.surveyTarget = near.id;
      state.surveyProgress = 0;
    }
    state.surveyProgress += dt / SURVEY.seconds;
    if (Math.random() < 0.5) {
      const a = Math.random() * Math.PI * 2;
      state.particles.push({ x: near.x + Math.cos(a) * near.radius, y: near.y + Math.sin(a) * near.radius, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30, life: 0.4, max: 0.4, color: near.ring, r: 1.5 });
    }
    if (state.surveyProgress >= 1) {
      near.surveyed = true;
      state.surveyed += 1;
      state.cargo[near.resource] = (state.cargo[near.resource] || 0) + near.units;
      state.cargoUnits += near.units;
      const pay = near.units * RESOURCE_VALUE[near.resource];
      state.credits += pay;
      addLog(state, `Surveyed ${near.name} — ${near.resourceName} +${near.units} (Cr ${pay}).`);
      spawnSparks(state, near.x, near.y, 22, near.ring);
      state.surveyTarget = null;
      state.surveyProgress = 0;
      if (state.surveyed >= world.sites.length) {
        state.screen = 'won';
        addLog(state, `Sector survey complete! ${state.credits} credits earned.`);
      }
    }
  } else {
    state.surveyTarget = null;
    state.surveyProgress = 0;
  }
  state.hint = near ? (state.surveyTarget ? 'Surveying…' : 'Hold E to survey ' + near.name) : state.docked ? 'Docked — refuelled and repaired' : '';

  // Particles age.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);

  // Lose conditions.
  if (ship.hull <= 0) {
    state.screen = 'over';
    state.overReason = 'Hull destroyed. Your survey skiff broke apart in the Reach.';
  } else if (ship.fuel <= 0 && speed < 8 && !state.docked) {
    state.screen = 'over';
    state.overReason = 'Out of fuel, drifting in the dark. The Reach keeps its secrets.';
  }
  return state;
}

export function resetWorld(state) {
  const fresh = createState(state.world);
  // Keep the same generated world (same seed) so a restart replays the map.
  Object.assign(state, fresh);
}

export { STEP };
