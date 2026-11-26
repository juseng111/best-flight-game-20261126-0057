// missions.js — SkyCourier's sorties: what the pilot has to do, in what
// order, and what it pays. Three missions run in a loop, each harder than
// the last: rings over the valley, rings low along the river, then a
// landing back on the strip that refuels the plane.

import { terrainHeightAt, riverPathZ, makeRng } from './noise.js';
import { RUNWAY, makeRingMesh, setRingLit } from './terrain.js';

export const MISSION_NAMES = ['Ring Run', 'River Run', 'Final Approach'];

function ringPositionsForRound(round, rng) {
  // Ring Run: five rings arcing across the valley, each higher than the
  // last, so the pilot climbs through the course.
  const rings = [];
  const baseX = -650 + rng() * 260;
  const baseZ = -420 + rng() * 240;
  for (let i = 0; i < 5; i++) {
    const x = baseX + i * 230 + (rng() - 0.5) * 90;
    const z = baseZ + Math.sin(i * 0.9) * 260 + (rng() - 0.5) * 80;
    const ground = terrainHeightAt(x, z);
    rings.push({ x, y: ground + 55 + i * 16 + rng() * 22, z, radius: 15 });
  }
  return rings;
}

function riverRingsForRound(round, rng) {
  // River Run: three low rings following the river westward, down to the
  // lake, flown low and fast between the banks.
  const rings = [];
  const startX = -350 - rng() * 100;
  for (let i = 0; i < 3; i++) {
    const x = startX - i * 260;
    const z = riverPathZ(x) + (rng() - 0.5) * 50;
    const ground = terrainHeightAt(x, z);
    rings.push({ x, y: ground + 26 + rng() * 12, z, radius: 13 });
  }
  return rings;
}

export function makeMissions(scene) {
  const state = {
    round: 1,
    index: 0, // 0 = Ring Run, 1 = River Run, 2 = Final Approach
    rings: [],
    ringMeshes: [],
    nextRing: 0,
    score: 0,
    fuel: 100,
    hull: 3,
    targetDistance: null,
    groundHeight: 0,
    landed: false,
    name: MISSION_NAMES[0],
    objective: '',
  };

  function clearRings() {
    for (const mesh of state.ringMeshes) scene.remove(mesh);
    state.ringMeshes = [];
    state.rings = [];
    state.nextRing = 0;
  }

  function placeRings(defs) {
    clearRings();
    for (const def of defs) {
      const mesh = makeRingMesh(def.radius);
      mesh.position.set(def.x, def.y, def.z);
      // The course runs east-west, so each ring stands in the Y/Z plane,
      // facing the pilot flying along +X.
      mesh.rotation.y = Math.PI / 2;
      scene.add(mesh);
      state.ringMeshes.push(mesh);
      state.rings.push(def);
    }
    refreshRingLights();
  }

  function refreshRingLights() {
    state.ringMeshes.forEach((mesh, i) => {
      setRingLit(mesh, i < state.nextRing ? 'done' : i === state.nextRing ? 'next' : 'idle');
    });
  }

  function startMission(index, round) {
    state.index = index;
    state.round = round;
    state.name = MISSION_NAMES[index] + (round > 1 ? ' · Round ' + round : '');
    const rng = makeRng(1000 + round * 77 + index * 13);
    if (index === 0) {
      placeRings(ringPositionsForRound(round, rng));
      state.objective = 'Fly through all 5 rings in order';
    } else if (index === 1) {
      placeRings(riverRingsForRound(round, rng));
      state.objective = 'Follow the river — 3 low rings to the lake';
    } else {
      clearRings();
      state.objective = 'Land on the runway — slow, level, on the strip';
    }
  }

  function ringPassed(plane) {
    // A ring counts when the plane crosses its plane within its radius.
    // The rings stand in the Y/Z plane (facing ±X along the course), so
    // the crossing is measured along X and the radial distance in Y/Z.
    if (state.index === 2) return false;
    if (state.nextRing >= state.rings.length) return false;
    const ring = state.rings[state.nextRing];
    const dx = plane.x - ring.x;
    const dy = plane.y - ring.y;
    const dz = plane.z - ring.z;
    if (Math.abs(dx) > 14) return false;
    const radial = Math.sqrt(dy * dy + dz * dz);
    return radial < ring.radius;
  }

  function onRingPassed() {
    const ring = state.rings[state.nextRing];
    state.score += 150 + Math.round(ring.y);
    state.nextRing++;
    refreshRingLights();
    const done = state.nextRing >= state.rings.length;
    if (done) {
      state.score += 250;
      advanceMission();
      return { done: true, missionComplete: true };
    }
    return { done: true, missionComplete: false };
  }

  function advanceMission() {
    if (state.index < 2) {
      startMission(state.index + 1, state.round);
    } else {
      startMission(0, state.round + 1);
    }
  }

  function drainFuel(throttle, dt) {
    // Fuel burns with the throttle: a full-throttle climb drinks it, a
    // gentle cruise sips it. Out of fuel the engine quits (the flight
    // model sees throttle forced to zero by the game loop).
    state.fuel -= (0.22 + throttle * 0.85) * dt;
    if (state.fuel < 0) state.fuel = 0;
    return state.fuel;
  }

  function isOnRunway(x, z) {
    // The strip runs east-west; check the local coordinates along and
    // across it, with a little margin at each end.
    const dx = x - RUNWAY.centre.x;
    const dz = z - RUNWAY.centre.z;
    return Math.abs(dx) < RUNWAY.length / 2 + 12 && Math.abs(dz) < RUNWAY.width / 2 + 4;
  }

  function onLanding(plane) {
    // A good landing pays, refuels and starts the next mission.
    state.score += 500;
    state.fuel = 100;
    state.landed = true;
    advanceMission();
  }

  function onCrash() {
    state.hull -= 1;
    state.score = Math.max(0, state.score - 250);
  }

  function updateTargetDistance(plane) {
    if (state.index === 2) {
      const dx = plane.x - RUNWAY.centre.x;
      const dz = plane.z - RUNWAY.centre.z;
      state.targetDistance = Math.hypot(dx, dz);
    } else if (state.nextRing < state.rings.length) {
      const ring = state.rings[state.nextRing];
      state.targetDistance = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
    } else {
      state.targetDistance = null;
    }
  }

  startMission(0, 1);
  return {
    state,
    ringPassed,
    onRingPassed,
    drainFuel,
    isOnRunway,
    onLanding,
    onCrash,
    startMission,
    updateTargetDistance,
  };
}
