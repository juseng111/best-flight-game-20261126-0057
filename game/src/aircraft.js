// aircraft.js — SkyCourier's courier plane, built from primitives only:
// a tapered fuselage, swept wings, tail, a spinning propeller and a lit
// cockpit canopy. No model file, no borrowed art.

import * as THREE from 'three';

export function buildAircraft() {
  const plane = new THREE.Group();
  const paint = new THREE.MeshLambertMaterial({ color: 0xe8542f, flatShading: true });
  const cream = new THREE.MeshLambertMaterial({ color: 0xf5ead0, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f36, flatShading: true });
  const glass = new THREE.MeshLambertMaterial({
    color: 0x9fd8ef,
    emissive: 0x2a6f8f,
    emissiveIntensity: 0.7,
    flatShading: true,
  });

  // Fuselage: a long tapered body, nose forward on -Z.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, 9.5, 8), paint);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.z = 0.4;
  plane.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 8), cream);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -5.9;
  plane.add(nose);

  // Canopy: a lit glasshouse over the cockpit, plus a warm instrument glow.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), glass);
  canopy.scale.set(0.85, 0.75, 1.7);
  canopy.position.set(0, 1.25, -1.4);
  plane.add(canopy);
  const dashGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.5, 0.2),
    new THREE.MeshBasicMaterial({ color: 0xffd27a }),
  );
  dashGlow.position.set(0, 0.9, -2.6);
  plane.add(dashGlow);

  // Main wing: one wide slab with cream tips; tailplane and fin behind.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.32, 2.6), cream);
  wing.position.set(0, -0.25, -0.6);
  plane.add(wing);
  const wingCentre = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.4, 2.8), paint);
  wingCentre.position.set(0, -0.2, -0.6);
  plane.add(wingCentre);
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.26, 1.7), cream);
  tailplane.position.set(0, 0.45, 4.6);
  plane.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 2.2), paint);
  fin.position.set(0, 1.5, 4.5);
  plane.add(fin);
  const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.9, 2.3), cream);
  tailTip.position.set(0, 2.6, 4.5);
  plane.add(tailTip);

  // Landing gear: two fixed wheels and a tail wheel, always down.
  const wheelGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.5, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 6), dark);
    strut.position.set(side * 1.7, -1.5, -1.2);
    plane.add(strut);
    const wheel = new THREE.Mesh(wheelGeo, dark);
    wheel.position.set(side * 1.7, -2.2, -1.2);
    plane.add(wheel);
  }

  // Navigation lights: red on the left tip, green on the right, white tail.
  const navMat = (c) => new THREE.MeshBasicMaterial({ color: c });
  const leftNav = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), navMat(0xff2a2a));
  leftNav.position.set(-7.8, -0.2, -0.6);
  plane.add(leftNav);
  const rightNav = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), navMat(0x2aff5e));
  rightNav.position.set(7.8, -0.2, -0.6);
  plane.add(rightNav);
  const tailNav = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), navMat(0xffffff));
  tailNav.position.set(0, 0.5, 5.4);
  plane.add(tailNav);

  // Propeller: a spinner cone and two blades that spin with the throttle.
  const prop = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 8), dark);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.9;
  prop.add(spinner);
  const bladeGeo = new THREE.BoxGeometry(0.55, 4.6, 0.18);
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0x22242a, flatShading: true });
  for (const a of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.rotation.z = a;
    prop.add(blade);
  }
  prop.position.z = -7.1;
  plane.add(prop);

  plane.userData.propeller = prop;
  plane.userData.canopy = canopy;
  return plane;
}

export function spinPropeller(plane, throttle, dt) {
  // The prop spins faster with throttle and keeps a lazy idle spin on the
  // ground, so the plane always looks alive.
  const speed = 4 + throttle * 46;
  plane.userData.propeller.rotation.z += speed * dt;
}
