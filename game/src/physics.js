// physics.js — SkyCourier's arcade flight model.
// Speed follows the throttle, pitch and bank steer the nose, a banked turn
// pulls the heading around, and below stall speed the wing stops flying
// and the plane sinks. The ground is the height field from noise.js.
// Touchdowns are reported, never judged here: the game decides whether a
// touchdown was a landing, a rough field stop or a crash.

import { terrainHeightAt } from './noise.js';

export const FLIGHT = {
  maxSpeed: 92, // m/s at full throttle
  cruiseSpeed: 46,
  stallSpeed: 21,
  climbRate: 0.9, // how strongly pitch turns into vertical speed
  rollRate: 1.9, // rad/s at full roll input
  pitchRate: 1.15, // rad/s at full pitch input
  turnRate: 0.55, // heading change per radian of bank
  gravitySink: 14, // m/s of sink at zero speed when stalled
  groundClearance: 2.4, // metres of gear below the origin
  takeoffSpeed: 34, // m/s needed to lift off the ground
};

export function makeFlightState(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    heading: spawn.heading, // radians, 0 = north (-Z)
    pitch: 0,
    roll: 0,
    speed: spawn.speed ?? 0,
    throttle: spawn.throttle ?? 0,
    grounded: spawn.grounded ?? false,
    crashed: false,
    justTouched: false, // true on the single frame the wheels touch
    touchdownSpeed: 0,
    touchdownSink: 0,
  };
}

export function updateFlight(state, input, dt) {
  if (state.crashed) return state;
  state.justTouched = false;
  // Throttle: Shift / W-up raises it, Ctrl / S-down lowers it; it moves
  // smoothly so the engine note and the speed follow instead of jumping.
  const throttleTarget = Math.max(0, Math.min(1, state.throttle + input.throttleDelta * dt));
  state.throttle += (throttleTarget - state.throttle) * Math.min(1, dt * 3);
  const targetSpeed = state.throttle * FLIGHT.maxSpeed;
  const accel = state.grounded ? 2.2 : 0.55;
  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * accel);

  // Roll and pitch answer the stick at every speed, but bite less when
  // slow, so the controls feel heavy near the stall and light in a dive.
  // On the ground the wings stay level: no pitch or roll until lift-off.
  const authority = 0.35 + 0.65 * Math.min(1, state.speed / FLIGHT.cruiseSpeed);
  if (!state.grounded) {
    state.roll += input.roll * FLIGHT.rollRate * authority * dt;
    state.pitch += input.pitch * FLIGHT.pitchRate * authority * dt;
    // Gentle self-levelling: the wings want to come back to level.
    state.roll += (0 - state.roll) * Math.min(1, dt * 0.45);
    state.pitch += (0 - state.pitch) * Math.min(1, dt * 0.22);
  }
  state.roll = Math.max(-1.35, Math.min(1.35, state.roll));
  state.pitch = Math.max(-0.6, Math.min(0.6, state.pitch));

  // A banked turn: the heading follows the bank, more so the faster you fly.
  if (!state.grounded) {
    state.heading -= Math.sin(state.roll) * FLIGHT.turnRate * Math.min(1, state.speed / FLIGHT.cruiseSpeed) * dt;
  }

  // Lift-off: fast enough on the ground and pulling back, the plane flies.
  if (state.grounded && state.speed >= FLIGHT.takeoffSpeed && input.pitch > 0.15) {
    state.grounded = false;
    state.pitch = 0.16;
  }

  // Velocity: forward along the nose, plus a stall sink when slow.
  const stalled = state.speed < FLIGHT.stallSpeed && !state.grounded;
  const forward = Math.cos(state.pitch);
  const vx = -Math.sin(state.heading) * forward * state.speed;
  const vz = -Math.cos(state.heading) * forward * state.speed;
  let vy = Math.sin(state.pitch) * state.speed * FLIGHT.climbRate;
  if (stalled) vy -= FLIGHT.gravitySink * (1 - state.speed / FLIGHT.stallSpeed);
  state.x += vx * dt;
  state.y += vy * dt;
  state.z += vz * dt;

  // Stay inside the island's airspace; the sea is out of bounds.
  const dist = Math.hypot(state.x, state.z);
  if (dist > 1450) {
    const s = 1450 / dist;
    state.x *= s;
    state.z *= s;
    state.heading += Math.PI;
  }
  if (state.y > 420) state.y = 420;

  // Ground contact: the gear touches the terrain height under the plane.
  const ground = terrainHeightAt(state.x, state.z);
  if (state.y - FLIGHT.groundClearance <= ground) {
    state.y = ground + FLIGHT.groundClearance;
    if (!state.grounded) {
      state.grounded = true;
      state.justTouched = true;
      state.touchdownSpeed = state.speed;
      state.touchdownSink = Math.max(0, -vy);
      state.pitch = 0;
      state.roll = 0;
    }
    // Rolling: friction bleeds speed when the throttle is low.
    if (state.throttle < 0.2) state.speed = Math.max(0, state.speed - 26 * dt);
    if (state.speed < 0.5 && state.throttle < 0.05) state.speed = 0;
  } else {
    state.grounded = false;
  }
  return state;
}

export function groundHeightBelow(state) {
  return terrainHeightAt(state.x, state.z);
}

export function heightAboveGround(state) {
  return state.y - terrainHeightAt(state.x, state.z);
}
