// main.js — SkyCourier's bootstrap and game loop: scene, chase camera,
// states (menu / flying / crashed / game over / paused), the landing and
// crash verdicts, the fuel-out glide, and the ?shot= staging the maker
// uses to photograph the game (a photo mode: same renderer, same scene,
// the plane and camera placed for the picture).

import * as THREE from 'three';
import { buildSky, buildTerrain, buildTrees, buildAirfield, RUNWAY } from './terrain.js';
import { buildAircraft, spinPropeller } from './aircraft.js';
import { makeFlightState, updateFlight, heightAboveGround, groundHeightBelow, FLIGHT } from './physics.js';
import { makeInput } from './input.js';
import { makeHud } from './hud.js';
import { makeAudio } from './audio.js';
import { makeMissions, MISSION_NAMES } from './missions.js';
import { terrainHeightAt } from './noise.js';

const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot'); // menu | cover | ring | runway — photo staging

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('scene'), antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfd8e6, 500, 3800);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 9000);
camera.position.set(150, 60, -180);

const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x6b7a4a, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe0b0, 1.6);
sun.position.set(-800, 900, -700);
scene.add(sun);

const clouds = buildSky(scene);
buildTerrain(scene);
buildTrees(scene);
buildAirfield(scene);

const planeMesh = buildAircraft();
scene.add(planeMesh);

const input = makeInput();
input.attach(document.getElementById('scene'));
const hud = makeHud(document);
const audio = makeAudio();
const missions = makeMissions(scene);
const M = missions.state;

const SPAWN = {
  x: RUNWAY.centre.x,
  z: RUNWAY.centre.z,
  heading: -Math.PI / 2, // east, down the strip
};
let flight = makeFlightState({
  x: SPAWN.x,
  y: terrainHeightAt(SPAWN.x, SPAWN.z) + FLIGHT.groundClearance,
  z: SPAWN.z,
  heading: SPAWN.heading,
  speed: 0,
  throttle: 0,
  grounded: true,
});

let state = 'menu'; // menu | flying | crashed | over | paused
let crashTimer = 0;
let elapsed = 0;
let prevState = 'menu';

const menuEl = document.getElementById('menu');
const overEl = document.getElementById('gameover');
const crashEl = document.getElementById('crash');
const pauseEl = document.getElementById('pause');
const finalScoreEl = document.getElementById('final-score');

function showOnly(el) {
  for (const other of [menuEl, overEl, crashEl, pauseEl]) other.classList.remove('show');
  if (el) el.classList.add('show');
}

function startFlying() {
  state = 'flying';
  showOnly(null);
  audio.resume();
  hud.showMessage(MISSION_NAMES[0] + ' — fly through the rings!', 4);
}

function respawn() {
  flight = makeFlightState({
    x: SPAWN.x,
    y: terrainHeightAt(SPAWN.x, SPAWN.z) + FLIGHT.groundClearance,
    z: SPAWN.z,
    heading: SPAWN.heading,
    speed: 0,
    throttle: 0,
    grounded: true,
  });
  M.fuel = 100;
  state = 'flying';
  showOnly(null);
  hud.showMessage('Back on the strip — fuel full, hull ' + M.hull + '/3', 4);
}

function fullReset() {
  M.score = 0;
  M.hull = 3;
  M.fuel = 100;
  missions.startMission(0, 1);
  respawn();
}

function crashPlane(reason) {
  flight.crashed = true;
  audio.crashThud();
  missions.onCrash();
  crashEl.querySelector('.big').textContent = reason;
  state = 'crashed';
  crashTimer = 2.0;
  showOnly(crashEl);
  if (M.hull <= 0) {
    state = 'over';
    finalScoreEl.textContent = String(M.score).padStart(5, '0');
    showOnly(overEl);
  }
}

function judgeTouchdown() {
  // The wheels just touched. Sea or lake is a ditching; a fast or hard
  // impact is a crash; the runway at a sane speed is a landing; anywhere
  // else gentle enough is a rough field stop the pilot can fly out of.
  const ground = groundHeightBelow(flight);
  const onStrip = missions.isOnRunway(flight.x, flight.z);
  const speed = flight.touchdownSpeed;
  const sink = flight.touchdownSink;
  if (ground < 1.5) return crashPlane('DITCHED IN THE WATER');
  if (sink > 7 || speed > 40) return crashPlane('CRASHED — TOO HARD');
  if (onStrip && speed <= 40 && sink <= 7) {
    const wasFinal = M.index === 2;
    missions.onLanding(flight);
    audio.landingTone();
    hud.showMessage(wasFinal ? 'LANDED! +500 · Fuel full · Next round!' : 'LANDED! +500 · Fuel full', 4);
    flight.speed = Math.min(flight.speed, 12);
    return;
  }
  if (speed <= 26 && sink <= 5) {
    hud.showMessage('Rough field stop — throttle up to take off again', 3);
  }
}

// ---- photo staging (?shot=...) ----
function stageShot(name) {
  // Place the plane and camera for a picture, then hold the pose: the
  // render loop keeps drawing (prop spinning, clouds drifting) but the
  // flight model does not advance, so the shot is the same every time.
  const ring = M.rings[0];
  const aimAt = (tx, ty, tz, altitude, speed, throttle) => {
    const dx = tx - flight.x;
    const dz = tz - flight.z;
    flight.heading = Math.atan2(-dx, -dz);
    flight.y = altitude;
    flight.speed = speed;
    flight.throttle = throttle;
    flight.grounded = false;
  };
  if (name === 'menu') {
    state = 'menu';
    showOnly(menuEl);
    return;
  }
  state = 'flying';
  showOnly(null);
  if (name === 'cover' && ring) {
    flight.x = ring.x - 260;
    flight.z = ring.z - 60;
    aimAt(ring.x, ring.y, ring.z, ring.y + 12, 46, 0.62);
    M.objective = 'Fly through all 5 rings in order';
  } else if (name === 'ring' && ring) {
    // Parked inside the ring itself: the torus frames the plane.
    flight.x = ring.x - 6;
    flight.z = ring.z;
    flight.y = ring.y;
    flight.heading = -Math.PI / 2;
    flight.speed = 46;
    flight.throttle = 0.62;
    flight.grounded = false;
  } else if (name === 'runway') {
    // Short final: low over the flattened valley, the strip filling the
    // view ahead, hangar and windsock beside it.
    flight.x = RUNWAY.centre.x - 320;
    flight.z = RUNWAY.centre.z;
    flight.heading = -Math.PI / 2;
    flight.y = terrainHeightAt(flight.x, flight.z) + 48;
    flight.speed = 34;
    flight.throttle = 0.4;
    flight.grounded = false;
    missions.startMission(2, 1);
    M.objective = 'Land on the runway — slow, level, on the strip';
  } else if (name === 'landed') {
    // On the strip after a good landing: wheels down, rolling out, the
    // hangar and edge lights beside the plane.
    flight.x = RUNWAY.centre.x - 40;
    flight.z = RUNWAY.centre.z;
    flight.heading = -Math.PI / 2;
    flight.y = terrainHeightAt(flight.x, flight.z) + FLIGHT.groundClearance;
    flight.speed = 10;
    flight.throttle = 0.25;
    flight.grounded = true;
    missions.startMission(2, 1);
    M.objective = 'Landed — fuel full, next round';
  }
  hud.update({ ...flight, throttle: flight.throttle }, { ...M, groundHeight: groundHeightBelow(flight) }, 0.016);
  snapCamera();
}

function snapCamera() {
  const fwd = new THREE.Vector3(-Math.sin(flight.heading), 0, -Math.cos(flight.heading));
  const back = fwd.clone().multiplyScalar(-24);
  camera.position.set(flight.x + back.x, flight.y + 7.0, flight.z + back.z);
  camera.lookAt(flight.x + fwd.x * 34, flight.y + 1.2, flight.z + fwd.z * 34);
}

// ---- chase camera ----
const camPos = new THREE.Vector3(150, 60, -180);
const camTarget = new THREE.Vector3(150, 12, -260);
function updateCamera(dt) {
  const look = input.consumeLook();
  const fwd = new THREE.Vector3(-Math.sin(flight.heading), 0, -Math.cos(flight.heading));
  const yaw = look.x * 0.9;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const back = new THREE.Vector3(
    -(fwd.x * cosY - fwd.z * sinY),
    0,
    -(fwd.x * sinY + fwd.z * cosY),
  ).multiplyScalar(24);
  const desired = new THREE.Vector3(
    flight.x + back.x,
    flight.y + 7.0 + look.y * 6,
    flight.z + back.z,
  );
  const k = 1 - Math.exp(-dt * 5.5);
  camPos.lerp(desired, k);
  // Keep the camera out of the ground.
  const minY = terrainHeightAt(camPos.x, camPos.z) + 3;
  if (camPos.y < minY) camPos.y = minY;
  camera.position.copy(camPos);
  const lookPoint = new THREE.Vector3(
    flight.x + fwd.x * 34,
    flight.y + 1.0 + Math.sin(flight.pitch) * 22,
    flight.z + fwd.z * 34,
  );
  camTarget.lerp(lookPoint, 1 - Math.exp(-dt * 8));
  camera.lookAt(camTarget);
  camera.fov = 62 + (flight.speed / FLIGHT.maxSpeed) * 9;
  camera.updateProjectionMatrix();
}

// ---- main loop ----
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  elapsed += dt;

  input.update();

  if (input.pressed('KeyM') && !frame._mPressed) {
    const muted = audio.toggleMute();
    hud.showMessage(muted ? 'Sound off (M to turn on)' : 'Sound on', 2);
  }
  frame._mPressed = input.pressed('KeyM');

  if (state === 'menu' && (input.pressed('Enter') || input.pressed('Space'))) startFlying();
  if (state === 'over' && input.pressed('KeyR')) { fullReset(); }
  if (state === 'flying' && input.pressed('KeyP')) {
    prevState = state;
    state = 'paused';
    showOnly(pauseEl);
  } else if (state === 'paused' && input.pressed('KeyP')) {
    state = prevState;
    showOnly(null);
  }

  if (state === 'flying') {
    // Out of fuel: the engine quits and the throttle can only fall.
    if (M.fuel <= 0) {
      input.throttleDelta = Math.min(0, input.throttleDelta);
      flight.throttle = Math.max(0, flight.throttle - dt * 0.5);
      if (flight.speed < FLIGHT.stallSpeed) hud.showMessage('OUT OF FUEL — glide to the runway!', 2);
    }
    // Mouse steer assist blends into the stick.
    const stick = {
      roll: input.roll + input.mouseSteer * 0.7,
      pitch: input.pitch + (input.mousePitch || 0) * 0.6,
      throttleDelta: input.throttleDelta,
    };
    updateFlight(flight, stick, dt);
    M.groundHeight = groundHeightBelow(flight);
    missions.drainFuel(flight.throttle, dt);
    missions.updateTargetDistance(flight);
    if (flight.justTouched) judgeTouchdown();
    if (!flight.crashed && M.index !== 2 && missions.ringPassed(flight)) {
      const result = missions.onRingPassed();
      audio.ringChime();
      hud.showMessage(
        result.missionComplete ? 'MISSION COMPLETE! +250' : 'RING! +' + (150 + Math.round(M.rings[Math.max(0, M.nextRing - 1)].y)),
        2.5,
      );
      if (result.missionComplete) audio.missionChime();
    }
    audio.setFlight(flight.throttle, flight.speed, flight.speed < FLIGHT.stallSpeed && !flight.grounded);
    spinPropeller(planeMesh, flight.throttle, dt);
    updateCamera(dt);
    hud.update(flight, M, dt);
  } else if (state === 'crashed') {
    crashTimer -= dt;
    spinPropeller(planeMesh, 0, dt);
    updateCamera(dt);
    if (crashTimer <= 0 && M.hull > 0) respawn();
  } else if (state === 'menu') {
    // Attract mode: the plane sits on the strip, prop idling, camera
    // slowly orbiting so the menu shows the island.
    spinPropeller(planeMesh, 0.12, dt);
    const t = elapsed * 0.05;
    camera.position.set(
      flight.x + Math.sin(t) * 26,
      flight.y + 7 + Math.sin(t * 0.7) * 2,
      flight.z + Math.cos(t) * 26,
    );
    camera.lookAt(flight.x, flight.y + 1, flight.z);
  } else if (state === 'over' || state === 'paused') {
    spinPropeller(planeMesh, 0, dt);
  }

  // The plane mesh follows the flight state.
  planeMesh.position.set(flight.x, flight.y, flight.z);
  planeMesh.rotation.order = 'YXZ';
  planeMesh.rotation.y = flight.heading;
  planeMesh.rotation.x = -flight.pitch;
  planeMesh.rotation.z = flight.roll;

  // Clouds drift with the wind; the next ring pulses gently.
  for (const cloud of clouds.children) {
    cloud.position.x += dt * 2.2;
    if (cloud.position.x > 2200) cloud.position.x = -2200;
  }
  if (M.ringMeshes && M.nextRing < M.ringMeshes.length) {
    const pulse = 1 + Math.sin(elapsed * 3) * 0.05;
    M.ringMeshes[M.nextRing].scale.setScalar(pulse);
  }
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.getElementById('menu').addEventListener('click', () => startFlying());
document.getElementById('gameover').addEventListener('click', () => fullReset());

// Test hook: lets an automated play-test (and the maker) read and steer
// the live game without touching the DOM. Harmless in play.
window.SKYCOURIER = {
  get state() { return state; },
  get flight() { return flight; },
  get missions() { return M; },
  start: startFlying,
  reset: fullReset,
  teleport(x, y, z, heading) {
    flight.x = x;
    flight.y = y;
    flight.z = z;
    flight.heading = heading;
    flight.grounded = false;
    flight.crashed = false;
  },
};

if (SHOT) {
  stageShot(SHOT);
  // In photo mode the loop still runs (prop, clouds, render) but the
  // flight model is frozen: re-freeze the pose every frame.
  const frozen = { ...flight };
  const frozenLoop = (now) => {
    requestAnimationFrame(frozenLoop);
    const dt = 0.016;
    elapsed += dt;
    spinPropeller(planeMesh, frozen.throttle, dt);
    planeMesh.position.set(frozen.x, frozen.y, frozen.z);
    planeMesh.rotation.order = 'YXZ';
    planeMesh.rotation.y = frozen.heading;
    planeMesh.rotation.x = -frozen.pitch;
    planeMesh.rotation.z = frozen.roll;
    for (const cloud of clouds.children) {
      cloud.position.x += dt * 2.2;
      if (cloud.position.x > 2200) cloud.position.x = -2200;
    }
    if (M.ringMeshes && M.nextRing < M.ringMeshes.length) {
      M.ringMeshes[M.nextRing].scale.setScalar(1 + Math.sin(elapsed * 3) * 0.05);
    }
    renderer.render(scene, camera);
  };
  requestAnimationFrame(frozenLoop);
} else {
  requestAnimationFrame(frame);
}
