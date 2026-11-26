// terrain.js — SkyCourier's island: ground, water, trees, clouds, runway
// and the glowing target rings. Builds Three.js meshes from the height
// field in noise.js and hands the scene its landmarks.

import * as THREE from 'three';
import { terrainHeightAt, riverPathZ, makeRng, clampToIsland } from './noise.js';

const WORLD_RADIUS = 1500;
const SEA_LEVEL = 0;

export const RUNWAY = {
  centre: { x: 150, z: -260 },
  heading: Math.PI / 2, // east-west strip
  length: 420,
  width: 26,
};

export function buildSky(scene) {
  // A big gradient dome, a low sun and a few drifting cloud puffs, all in
  // the same warm late-afternoon palette as the ground.
  const skyGeo = new THREE.SphereGeometry(4200, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2e5f9e) },
      mid: { value: new THREE.Color(0x7fb2dd) },
      low: { value: new THREE.Color(0xffd9a0) },
    },
    vertexShader: [
      'varying vec3 vPos;',
      'void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    ].join('\n'),
    fragmentShader: [
      'varying vec3 vPos;',
      'uniform vec3 top; uniform vec3 mid; uniform vec3 low;',
      'void main() {',
      '  float h = normalize(vPos).y;',
      '  vec3 c = h > 0.25 ? mix(mid, top, smoothstep(0.25, 0.8, h)) : mix(low, mid, smoothstep(-0.05, 0.25, h));',
      '  gl_FragColor = vec4(c, 1.0);',
      '}',
    ].join('\n'),
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  scene.add(sky);

  // Low sun: a bright disc with a soft halo, sitting over the sea.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(150, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false, transparent: true, opacity: 0.95 }),
  );
  sun.position.set(-2600, 420, -2600);
  sun.lookAt(0, 120, 0);
  scene.add(sun);
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(320, 32),
    new THREE.MeshBasicMaterial({ color: 0xffdf9e, fog: false, transparent: true, opacity: 0.28 }),
  );
  halo.position.copy(sun.position).multiplyScalar(1.001);
  halo.lookAt(0, 120, 0);
  scene.add(halo);

  const clouds = new THREE.Group();
  const rng = makeRng(20261126);
  const puffMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, flatShading: true });
  for (let i = 0; i < 26; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 4);
    for (let p = 0; p < puffs; p++) {
      const r = 26 + rng() * 42;
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), puffMat);
      puff.position.set((rng() - 0.5) * 190, (rng() - 0.5) * 22, (rng() - 0.5) * 90);
      puff.scale.y = 0.55;
      cloud.add(puff);
    }
    const angle = rng() * Math.PI * 2;
    const dist = 500 + rng() * 1500;
    cloud.position.set(Math.cos(angle) * dist, 260 + rng() * 150, Math.sin(angle) * dist);
    clouds.add(cloud);
  }
  scene.add(clouds);
  return clouds;
}

export function buildTerrain(scene) {
  // Heightfield mesh: 128 x 128 segments over the island, vertex colours
  // by height and slope so the ground reads as grass, rock and sand
  // without any texture file.
  const size = 3200;
  const segs = 128;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(0x4f7d33);
  const dryGrass = new THREE.Color(0x8a9a48);
  const rock = new THREE.Color(0x8a7f72);
  const sand = new THREE.Color(0xd9c08a);
  const snow = new THREE.Color(0xe8ecf0);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeightAt(x, z);
    pos.setY(i, h);
    if (h < 2.5) c.copy(sand);
    else if (h < 72) c.copy(grass).lerp(dryGrass, Math.min(1, h / 72) * 0.55);
    else if (h < 105) c.copy(grass).lerp(rock, (h - 72) / 33);
    else if (h < 130) c.copy(rock);
    else c.copy(rock).lerp(snow, Math.min(1, (h - 130) / 40));
    colours[i * 3] = c.r;
    colours[i * 3 + 1] = c.g;
    colours[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const ground = new THREE.Mesh(geo, mat);
  ground.receiveShadow = false;
  scene.add(ground);

  // Sea: one big flat sheet at y = 0, slightly transparent so the shore
  // reads as a coastline.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 9000),
    new THREE.MeshLambertMaterial({ color: 0x2f6f9e, transparent: true, opacity: 0.94 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = SEA_LEVEL;
  scene.add(sea);

  // The lake in the west, where the river ends.
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(150, 40),
    new THREE.MeshLambertMaterial({ color: 0x3d84b8, transparent: true, opacity: 0.96 }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(-1150, 1.2, -180);
  scene.add(lake);

  // The river itself: a blue ribbon hugging the carved channel floor,
  // following the S-curve down to the lake.
  const riverMat = new THREE.MeshLambertMaterial({ color: 0x3d84b8, transparent: true, opacity: 0.92 });
  for (let x = -1250; x <= 250; x += 36) {
    const z = riverPathZ(x);
    const z2 = riverPathZ(x + 36);
    const angle = Math.atan2(z2 - z, 36);
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), riverMat);
    seg.rotation.x = -Math.PI / 2;
    seg.rotation.z = -angle;
    seg.position.set(x + 18, terrainHeightAt(x + 18, (z + z2) / 2) + 0.7, (z + z2) / 2);
    scene.add(seg);
  }
  return ground;
}

export function buildTrees(scene) {
  // Low-poly pines: a cone on a cylinder trunk, instanced so 700 trees
  // cost one draw call. Kept off the runway valley, the river and the
  // steepest rock.
  const rng = makeRng(777);
  const trunkGeo = new THREE.CylinderGeometry(1.4, 2.0, 9, 5);
  const coneGeo = new THREE.ConeGeometry(9, 26, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f, flatShading: true });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x2f6b2a, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, 700);
  const crowns = new THREE.InstancedMesh(coneGeo, leafMat, 700);
  const dummy = new THREE.Object3D();
  let placed = 0;
  let tries = 0;
  while (placed < 700 && tries < 8000) {
    tries++;
    const angle = rng() * Math.PI * 2;
    const dist = 120 + rng() * 1250;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const h = terrainHeightAt(x, z);
    if (h < 4 || h > 95) continue;
    if (Math.abs(z - riverPathZ(x)) < 60) continue;
    const dx = (x - RUNWAY.centre.x) / 480;
    const dz = (z - RUNWAY.centre.z) / 240;
    if (dx * dx + dz * dz < 1) continue;
    const s = 0.8 + rng() * 0.9;
    dummy.position.set(x, h + 4 * s, z);
    dummy.scale.setScalar(s);
    dummy.rotation.y = rng() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);
    dummy.position.y = h + (9 + 11) * s;
    dummy.updateMatrix();
    crowns.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  trunks.count = placed;
  crowns.count = placed;
  scene.add(trunks);
  scene.add(crowns);
  return placed;
}

export function buildAirfield(scene) {
  // The runway: a dark strip with a pale centre line, threshold bars and
  // edge lights, plus a windsock and a little hangar so the field reads
  // as an airfield from the air.
  const group = new THREE.Group();
  const { centre, length, width } = RUNWAY;
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(length, width),
    new THREE.MeshLambertMaterial({ color: 0x33363c }),
  );
  // Flat on the ground, long axis east-west along the strip.
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(centre.x, 8.6, centre.z);
  group.add(strip);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf5f2e8 });
  for (let i = -8; i <= 8; i++) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.6), lineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(centre.x + i * 22, 8.75, centre.z);
    group.add(dash);
  }
  // Threshold bars at both ends: longitudinal stripes across the strip.
  for (const end of [-1, 1]) {
    for (let b = -2; b <= 2; b++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.2), lineMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(centre.x + end * (length / 2 - 14), 8.75, centre.z + b * 4.4);
      group.add(bar);
    }
  }
  // Edge lights: small amber posts along both edges.
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  const lightGeo = new THREE.SphereGeometry(0.7, 6, 6);
  for (let i = -10; i <= 10; i++) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(lightGeo, lightMat);
      lamp.position.set(centre.x + i * 20, 9.6, centre.z + side * (width / 2 + 3));
      group.add(lamp);
    }
  }
  // Windsock on a pole beside the strip.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 18, 6),
    new THREE.MeshLambertMaterial({ color: 0xd8d8d8 }),
  );
  pole.position.set(centre.x - 40, 17, centre.z + 34);
  group.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 11, 8, 1, true),
    new THREE.MeshLambertMaterial({ color: 0xff6b35, side: THREE.DoubleSide }),
  );
  sock.rotation.z = Math.PI / 2 - 0.35;
  sock.position.set(centre.x - 34, 25, centre.z + 34);
  group.add(sock);
  // Hangar: a half-cylinder shed with a warm lit door.
  const hangar = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 16, 34, 12, 1, false, 0, Math.PI),
    new THREE.MeshLambertMaterial({ color: 0x7d8a99, flatShading: true }),
  );
  hangar.rotation.z = Math.PI / 2;
  hangar.rotation.y = Math.PI / 2;
  hangar.position.set(centre.x + 30, 8.4, centre.z - 58);
  group.add(hangar);
  const door = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 12),
    new THREE.MeshBasicMaterial({ color: 0xffc46b }),
  );
  door.position.set(centre.x + 30, 14.5, centre.z - 41.6);
  group.add(door);
  scene.add(group);
  return group;
}

export function makeRingMesh(radius) {
  // One glowing target ring: an emissive torus plus a soft halo sprite,
  // so it stays visible against bright sky and dark ground alike.
  const group = new THREE.Group();
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 1.6, 10, 40),
    new THREE.MeshBasicMaterial({ color: 0xffa62b }),
  );
  group.add(torus);
  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.7, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 }),
  );
  group.add(inner);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffa62b,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.35, 32), haloMat);
  group.add(halo);
  group.userData.torus = torus;
  group.userData.inner = inner;
  group.userData.halo = halo;
  return group;
}

export function setRingLit(ring, lit) {
  // The next ring burns bright orange; passed rings go dim green; the
  // rest stay a quiet amber.
  const colour = lit === 'next' ? 0xffa62b : lit === 'done' ? 0x39d353 : 0xc98a2b;
  const core = lit === 'next' ? 0xffe9a8 : lit === 'done' ? 0x9be89b : 0xe8c98a;
  ring.userData.torus.material.color.setHex(colour);
  ring.userData.inner.material.color.setHex(core);
  ring.userData.halo.material.color.setHex(colour);
  ring.userData.halo.material.opacity = lit === 'next' ? 0.22 : 0.08;
}

export { clampToIsland, WORLD_RADIUS };
