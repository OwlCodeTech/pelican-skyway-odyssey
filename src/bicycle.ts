import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';
import { VerletRibbon } from './physics';
import { createBellPulseMaterial } from './shaders';

export interface BicycleRig {
  root: THREE.Group;
  leanGroup: THREE.Group;
  frontFork: THREE.Group;
  rearWheel: THREE.Group;
  frontWheel: THREE.Group;
  crankSet: THREE.Group;
  leftPedalWorldTarget: THREE.Vector3;
  rightPedalWorldTarget: THREE.Vector3;
  leftGripLocal: THREE.Vector3;
  rightGripLocal: THREE.Vector3;
  saddleLocal: THREE.Vector3;
  bellHammer: THREE.Group;
  bellPulse: THREE.Mesh;
  bellPulseMat: THREE.ShaderMaterial;
  headlampLight: THREE.SpotLight;
  headlampCone: THREE.Mesh;
  headlampGlassMat: THREE.MeshBasicMaterial;
  rearLanternMat: THREE.MeshBasicMaterial;
  headbadgeMat: THREE.MeshStandardMaterial;
  pennant: VerletRibbon;
  pennantMesh: THREE.Mesh;
  update: (
    dt: number,
    elapsed: number,
    speedMs: number,
    crankAngle: number,
    steerAngle: number,
    bellPulseT: number,
    windWorld: THREE.Vector3,
    upWorld: THREE.Vector3
  ) => void;
  getPedalLocalPos: (crankAngle: number, side: 1 | -1, out: THREE.Vector3) => THREE.Vector3;
}

export const BIKE_DIMS = {
  wheelRadius: 0.36,
  rearAxleZ: -0.56,
  frontAxleZ: 0.58,
  bbY: 0.31,
  bbZ: -0.04,
  crankLen: 0.165,
  pedalHalfX: 0.155,
  saddleY: 0.855,
  saddleZ: -0.27,
  gripX: 0.255,
  gripY: 0.945,
  gripZ: 0.22,
};

function makeTubeBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  rA: number,
  rB: number,
  mat: THREE.Material,
  radialSegs = 12
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(rB, rA, len, radialSegs);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createWheel(
  radius: number,
  rimMat: THREE.Material,
  tireMat: THREE.Material,
  brassMat: THREE.Material,
  spokeMat: THREE.Material
): { group: THREE.Group; blurDisc: THREE.Mesh } {
  const group = new THREE.Group();

  // Gumwall rubber tire
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.025, 0.028, 12, 48), tireMat);
  tire.rotation.y = Math.PI * 0.5;
  tire.castShadow = true;
  group.add(tire);

  // Cream pinstripe sidewall ring
  const wallMat = new THREE.MeshStandardMaterial({ color: '#eadcc0', roughness: 0.72, metalness: 0.05 });
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.036, 0.008, 6, 40), wallMat);
    wall.rotation.y = Math.PI * 0.5;
    wall.position.x = s * 0.017;
    group.add(wall);
  }

  // Polished alloy/brass deep rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.05, 0.015, 10, 48), rimMat);
  rim.rotation.y = Math.PI * 0.5;
  rim.castShadow = true;
  group.add(rim);

  // Hub
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.11, 14), brassMat);
  hub.rotation.z = Math.PI * 0.5;
  group.add(hub);

  // 24 Crossed tensioned steel spokes
  const spokeCount = 24;
  const spokeLen = radius - 0.055;
  const spokeGeo = new THREE.CylinderGeometry(0.0028, 0.0028, spokeLen, 4);
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2;
    const flangeX = i % 2 === 0 ? 0.034 : -0.034;
    const sp = new THREE.Mesh(spokeGeo, spokeMat);
    sp.position.set(
      flangeX * 0.5,
      Math.cos(a) * spokeLen * 0.5,
      Math.sin(a) * spokeLen * 0.5
    );
    sp.rotation.x = a;
    sp.rotation.z = flangeX > 0 ? 0.08 : -0.08;
    group.add(sp);
  }

  // Valve stem + amber spoke reflector
  const reflector = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.038, 0.022),
    new THREE.MeshStandardMaterial({ color: '#ff9924', emissive: '#a84f00', emissiveIntensity: 0.4 })
  );
  reflector.position.set(0, radius * 0.62, 0.01);
  group.add(reflector);

  // Subtle high-speed translucent motion-blur disc
  const blurDisc = new THREE.Mesh(
    new THREE.CircleGeometry(radius - 0.052, 32),
    new THREE.MeshBasicMaterial({
      color: '#f4e6cc',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  blurDisc.rotation.y = Math.PI * 0.5;
  group.add(blurDisc);

  return { group, blurDisc };
}

export function createBicycle(textures: ProceduralTexturePack): BicycleRig {
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  // Materials matching the vintage sage-green & brushed-brass poster aesthetic
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: '#4e7559',
    roughness: 0.24,
    metalness: 0.35,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d8ad5a',
    roughness: 0.24,
    metalness: 0.88,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#cfd6d9',
    roughness: 0.28,
    metalness: 0.82,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#7a4424',
    roughness: 0.62,
    metalness: 0.06,
  });
  const darkLeatherMat = new THREE.MeshStandardMaterial({
    color: '#522c16',
    roughness: 0.68,
    metalness: 0.06,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#282a2c',
    roughness: 0.88,
    metalness: 0.04,
  });
  const wickerMat = new THREE.MeshStandardMaterial({
    map: textures.wickerAlbedo,
    bumpMap: textures.wickerBump,
    bumpScale: 0.025,
    roughness: 0.86,
  });

  // Key frame junction points
  const bb = new THREE.Vector3(0, BIKE_DIMS.bbY, BIKE_DIMS.bbZ);
  const rearL = new THREE.Vector3(-0.065, BIKE_DIMS.wheelRadius, BIKE_DIMS.rearAxleZ);
  const rearR = new THREE.Vector3(0.065, BIKE_DIMS.wheelRadius, BIKE_DIMS.rearAxleZ);
  const seatCluster = new THREE.Vector3(0, 0.75, -0.24);
  const headTop = new THREE.Vector3(0, 0.81, 0.32);
  const headBot = new THREE.Vector3(0, 0.57, 0.40);
  const headMid = new THREE.Vector3().lerpVectors(headBot, headTop, 0.84);

  // Main diamond frame tubes
  leanGroup.add(
    makeTubeBetween(bb, seatCluster, 0.021, 0.021, frameMat),
    makeTubeBetween(bb, headBot, 0.023, 0.023, frameMat),
    makeTubeBetween(seatCluster, headMid, 0.019, 0.019, frameMat),
    // Slightly curved vintage cross-brace
    makeTubeBetween(
      new THREE.Vector3(0, 0.52, -0.13),
      new THREE.Vector3(0, 0.66, 0.37),
      0.011,
      0.011,
      brassMat
    ),
    makeTubeBetween(headBot, headTop, 0.027, 0.027, frameMat),
    // Chainstays & seatstays
    makeTubeBetween(new THREE.Vector3(-0.045, bb.y, bb.z), rearL, 0.013, 0.011, frameMat),
    makeTubeBetween(new THREE.Vector3(0.045, bb.y, bb.z), rearR, 0.013, 0.011, frameMat),
    makeTubeBetween(new THREE.Vector3(-0.032, seatCluster.y - 0.02, seatCluster.z), rearL, 0.011, 0.009, frameMat),
    makeTubeBetween(new THREE.Vector3(0.032, seatCluster.y - 0.02, seatCluster.z), rearR, 0.011, 0.009, frameMat)
  );

  // Cast brass frame lugs at junctions
  for (const pt of [bb, seatCluster, headTop, headBot]) {
    const lug = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), brassMat);
    lug.position.copy(pt);
    lug.scale.set(1.0, 1.12, 1.25);
    leanGroup.add(lug);
  }

  // Headbadge plate on front of headtube (receives AI-generated emblem!)
  const headbadgeMat = new THREE.MeshStandardMaterial({
    map: textures.emblemFallback,
    roughness: 0.32,
    metalness: 0.38,
  });
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.012, 24), headbadgeMat);
  badge.rotation.x = Math.PI * 0.5 - 0.25;
  badge.position.set(0, 0.695, 0.39);
  leanGroup.add(badge);

  // Rear painted fender (mudguard)
  const rearFender = new THREE.Mesh(
    new THREE.TorusGeometry(BIKE_DIMS.wheelRadius + 0.022, 0.026, 8, 32, Math.PI * 1.12),
    frameMat
  );
  rearFender.rotation.y = Math.PI * 0.5;
  rearFender.rotation.z = 0.25;
  rearFender.scale.set(1, 1, 1.3);
  rearFender.position.set(0, BIKE_DIMS.wheelRadius, BIKE_DIMS.rearAxleZ);
  leanGroup.add(rearFender);

  // Seatpost + Riveted Leather Brooks Saddle with Dual Coil Springs
  leanGroup.add(
    makeTubeBetween(seatCluster, new THREE.Vector3(0, 0.835, -0.265), 0.015, 0.015, steelMat)
  );
  const saddleGroup = new THREE.Group();
  saddleGroup.position.set(0, BIKE_DIMS.saddleY, BIKE_DIMS.saddleZ);
  const saddleBody = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), leatherMat);
  saddleBody.scale.set(0.92, 0.34, 1.38);
  saddleBody.castShadow = true;
  saddleGroup.add(saddleBody);
  const saddleNose = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.056, 0.14, 10), leatherMat);
  saddleNose.rotation.x = Math.PI * 0.5;
  saddleNose.position.set(0, 0.005, 0.10);
  saddleGroup.add(saddleNose);
  // Brass rivets & coil springs
  for (const sx of [-0.055, 0.055]) {
    const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.055, 10), brassMat);
    spring.position.set(sx, -0.042, -0.06);
    saddleGroup.add(spring);
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), brassMat);
    rivet.position.set(sx * 0.85, 0.034, -0.09);
    saddleGroup.add(rivet);
  }
  leanGroup.add(saddleGroup);

  // Rear Brass Luggage Rack + Twin Leather Touring Saddlebags (matching poster!)
  const rackTopY = 0.78;
  leanGroup.add(
    makeTubeBetween(new THREE.Vector3(-0.075, rackTopY, -0.34), new THREE.Vector3(-0.075, rackTopY, -0.78), 0.009, 0.009, brassMat),
    makeTubeBetween(new THREE.Vector3(0.075, rackTopY, -0.34), new THREE.Vector3(0.075, rackTopY, -0.78), 0.009, 0.009, brassMat),
    makeTubeBetween(new THREE.Vector3(-0.075, rackTopY, -0.78), new THREE.Vector3(0.075, rackTopY, -0.78), 0.009, 0.009, brassMat),
    makeTubeBetween(new THREE.Vector3(-0.075, rackTopY, -0.72), rearL, 0.008, 0.008, brassMat),
    makeTubeBetween(new THREE.Vector3(0.075, rackTopY, -0.72), rearR, 0.008, 0.008, brassMat)
  );
  for (const side of [-1, 1]) {
    const bag = new THREE.Group();
    bag.position.set(side * 0.145, 0.59, -0.57);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.25, 0.30), leatherMat);
    body.castShadow = true;
    bag.add(body);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.09, 0.31), darkLeatherMat);
    flap.position.y = 0.09;
    bag.add(flap);
    for (const sz of [-0.08, 0.08]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.18, 0.022), darkLeatherMat);
      strap.position.set(0, 0.02, sz);
      bag.add(strap);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.026, 0.032), brassMat);
      buckle.position.set(side * 0.004, -0.02, sz);
      bag.add(buckle);
    }
    leanGroup.add(bag);
  }

  // Glowing vintage brass tail lantern
  const rearLanternMat = new THREE.MeshBasicMaterial({ color: '#ff5c47' });
  const tailBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.065, 10), brassMat);
  tailBody.rotation.x = Math.PI * 0.5;
  tailBody.position.set(0, 0.72, -0.81);
  leanGroup.add(tailBody);
  const tailGlass = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), rearLanternMat);
  tailGlass.position.set(0, 0.72, -0.845);
  leanGroup.add(tailGlass);

  // Rear fluttering crimson pennant flag pole
  const poleTop = new THREE.Vector3(0.11, 1.38, -0.78);
  leanGroup.add(
    makeTubeBetween(new THREE.Vector3(0.11, 0.76, -0.78), poleTop, 0.007, 0.005, brassMat)
  );
  const pennantFinial = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), brassMat);
  pennantFinial.position.copy(poleTop);
  leanGroup.add(pennantFinial);

  const pennant = new VerletRibbon(10, 0.062, 0.12, 0.018, poleTop.clone());
  const pennantMesh = new THREE.Mesh(
    pennant.geometry,
    new THREE.MeshStandardMaterial({
      color: '#e8a83e',
      roughness: 0.65,
      side: THREE.DoubleSide,
    })
  );
  pennantMesh.frustumCulled = false; // CRITICAL: updated in world space every frame!
  pennantMesh.castShadow = true;

  // Rear wheel + cassette
  const { group: rearWheel, blurDisc: rearBlur } = createWheel(
    BIKE_DIMS.wheelRadius,
    brassMat,
    tireMat,
    brassMat,
    steelMat
  );
  rearWheel.position.set(0, BIKE_DIMS.wheelRadius, BIKE_DIMS.rearAxleZ);
  // Multi-speed cassette rings
  for (let g = 0; g < 5; g++) {
    const cog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056 - g * 0.007, 0.056 - g * 0.007, 0.006, 20),
      steelMat
    );
    cog.rotation.z = Math.PI * 0.5;
    cog.position.x = -0.042 - g * 0.007;
    rearWheel.add(cog);
  }
  leanGroup.add(rearWheel);

  // Rotating Crankset, Chainring & Counter-Rotated Platform Pedals
  const crankSet = new THREE.Group();
  crankSet.position.copy(bb);
  leanGroup.add(crankSet);

  const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.008, 32), brassMat);
  chainring.rotation.z = Math.PI * 0.5;
  chainring.position.x = -0.055;
  chainring.castShadow = true;
  crankSet.add(chainring);

  // Inner cutaway spider ring visual
  const spider = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.012, 6, 24), frameMat);
  spider.rotation.y = Math.PI * 0.5;
  spider.position.x = -0.059;
  crankSet.add(spider);

  const pedalMeshes: { group: THREE.Group; side: 1 | -1 }[] = [];
  for (const side of [-1, 1] as const) {
    const armOffset = side === 1 ? 0 : Math.PI;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, BIKE_DIMS.crankLen, 0.028), steelMat);
    arm.position.set(
      side * 0.078,
      Math.cos(armOffset) * BIKE_DIMS.crankLen * 0.5,
      Math.sin(armOffset) * BIKE_DIMS.crankLen * 0.5
    );
    arm.rotation.x = armOffset;
    arm.castShadow = true;
    crankSet.add(arm);

    const pGroup = new THREE.Group();
    pGroup.position.set(
      side * BIKE_DIMS.pedalHalfX,
      Math.cos(armOffset) * BIKE_DIMS.crankLen,
      Math.sin(armOffset) * BIKE_DIMS.crankLen
    );
    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.024, 0.095), tireMat);
    plat.castShadow = true;
    pGroup.add(plat);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.01, 0.098), brassMat);
    pGroup.add(trim);
    const pRefl = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.014, 0.012),
      new THREE.MeshBasicMaterial({ color: '#ff9421' })
    );
    pRefl.position.z = 0.049;
    pGroup.add(pRefl);
    crankSet.add(pGroup);
    pedalMeshes.push({ group: pGroup, side });
  }

  // Animated Roller Chain Links (InstancedMesh running around chainring & cassette!)
  const chainLinksCount = 46;
  const chainGeo = new THREE.BoxGeometry(0.012, 0.011, 0.024);
  const chainInst = new THREE.InstancedMesh(chainGeo, steelMat, chainLinksCount);
  leanGroup.add(chainInst);

  // Rear derailleur cage
  const dera = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.085, 0.036), brassMat);
  dera.position.set(-0.062, 0.28, BIKE_DIMS.rearAxleZ + 0.02);
  dera.rotation.x = 0.35;
  leanGroup.add(dera);

  // Steerable Front Fork Assembly
  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.72, 0.35);
  leanGroup.add(frontFork);

  const forkCrown = new THREE.Vector3(0, -0.15, 0.05);
  const forkTipL = new THREE.Vector3(-0.06, -0.36, 0.23);
  const forkTipR = new THREE.Vector3(0.06, -0.36, 0.23);
  frontFork.add(
    makeTubeBetween(new THREE.Vector3(0, 0.09, -0.03), forkCrown, 0.021, 0.021, frameMat),
    makeTubeBetween(forkCrown, forkTipL, 0.016, 0.011, frameMat),
    makeTubeBetween(forkCrown, forkTipR, 0.016, 0.011, frameMat),
    makeTubeBetween(new THREE.Vector3(0, 0.09, -0.03), new THREE.Vector3(0, 0.27, -0.09), 0.015, 0.015, steelMat),
    makeTubeBetween(new THREE.Vector3(0, 0.27, -0.09), new THREE.Vector3(0, 0.26, -0.01), 0.014, 0.014, brassMat)
  );

  // Front fender
  const frontFender = new THREE.Mesh(
    new THREE.TorusGeometry(BIKE_DIMS.wheelRadius + 0.022, 0.025, 8, 28, Math.PI * 0.9),
    frameMat
  );
  frontFender.rotation.y = Math.PI * 0.5;
  frontFender.rotation.z = 0.45;
  frontFender.position.set(0, -0.36, 0.23);
  frontFork.add(frontFender);

  // Swept-back Touring Handlebars with Stitched Leather Grips
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, 0.225, -0.13),
    new THREE.Vector3(-0.22, 0.245, -0.03),
    new THREE.Vector3(-0.08, 0.26, -0.005),
    new THREE.Vector3(0.08, 0.26, -0.005),
    new THREE.Vector3(0.22, 0.245, -0.03),
    new THREE.Vector3(0.27, 0.225, -0.13),
  ]);
  const barMesh = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 28, 0.014, 10, false), steelMat);
  barMesh.castShadow = true;
  frontFork.add(barMesh);

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.115, 12), leatherMat);
    grip.rotation.x = Math.PI * 0.5 + 0.14;
    grip.rotation.z = side * -0.45;
    grip.position.set(side * 0.255, 0.232, -0.095);
    frontFork.add(grip);
  }

  // Functional Brass Bicycle Bell + expanding sound-wave ring
  const bellDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.038, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    brassMat
  );
  bellDome.position.set(-0.14, 0.295, -0.02);
  frontFork.add(bellDome);
  const bellHammer = new THREE.Group();
  bellHammer.position.set(-0.175, 0.28, -0.02);
  const hArm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.01, 0.012), steelMat);
  hArm.position.x = -0.01;
  bellHammer.add(hArm);
  frontFork.add(bellHammer);

  const bellPulseMat = createBellPulseMaterial();
  const bellPulse = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 36), bellPulseMat);
  bellPulse.rotation.x = Math.PI * 0.5;
  bellPulse.position.set(-0.14, 0.3, -0.02);
  frontFork.add(bellPulse);

  // Woven Wicker Front Basket with Rolled Parchment Maps & Wildflowers (matching poster!)
  const basketGroup = new THREE.Group();
  basketGroup.position.set(0, 0.145, 0.185);
  const bBottom = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.025, 0.21), wickerMat);
  bBottom.position.y = -0.105;
  basketGroup.add(bBottom);
  const bWalls = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.16, 0.22, 4, 1, true), wickerMat);
  bWalls.rotation.y = Math.PI * 0.25;
  bWalls.scale.set(1.22, 1.0, 0.92);
  bWalls.material = wickerMat.clone();
  (bWalls.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  bWalls.castShadow = true;
  basketGroup.add(bWalls);
  const bRim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.015, 8, 4), darkLeatherMat);
  bRim.rotation.x = Math.PI * 0.5;
  bRim.rotation.z = Math.PI * 0.25;
  bRim.scale.set(1.22, 0.92, 1.0);
  bRim.position.y = 0.11;
  basketGroup.add(bRim);

  // Rolled maps & pastel wildflowers peeking out of basket
  const mapMat = new THREE.MeshStandardMaterial({ color: '#f3e5c5', roughness: 0.78 });
  for (let m = 0; m < 2; m++) {
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 10), mapMat);
    scroll.position.set(0.05 + m * 0.038, 0.09 + m * 0.02, -0.02 + m * 0.025);
    scroll.rotation.z = -0.25 - m * 0.14;
    scroll.rotation.x = 0.15;
    basketGroup.add(scroll);
  }
  const stemMat = new THREE.MeshStandardMaterial({ color: '#4d7c46', roughness: 0.8 });
  const petalCols = ['#ffadc2', '#fff4c8', '#ffc98b', '#f2789a'];
  for (let f = 0; f < 8; f++) {
    const fx = -0.09 + (f % 4) * 0.042;
    const fz = -0.04 + Math.floor(f / 4) * 0.065;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.15, 4), stemMat);
    stem.position.set(fx, 0.08, fz);
    stem.rotation.z = fx * 2.2;
    basketGroup.add(stem);
    const blossom = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 8, 6),
      new THREE.MeshStandardMaterial({ color: petalCols[f % petalCols.length], roughness: 0.6 })
    );
    blossom.position.set(fx * 1.35, 0.155 + (f % 3) * 0.022, fz);
    basketGroup.add(blossom);
  }
  frontFork.add(basketGroup);

  // Brass Dynamo Headlamp mounted under basket
  const lampHouse = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.032, 0.08, 14), brassMat);
  lampHouse.rotation.x = Math.PI * 0.5;
  lampHouse.position.set(0, -0.015, 0.235);
  frontFork.add(lampHouse);
  const headlampGlassMat = new THREE.MeshBasicMaterial({ color: '#fff3c4' });
  const lampLens = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), headlampGlassMat);
  lampLens.scale.set(1, 1, 0.45);
  lampLens.position.set(0, -0.015, 0.275);
  frontFork.add(lampLens);

  const headlampLight = new THREE.SpotLight('#ffebc2', 0.6, 36, Math.PI * 0.25, 0.55, 1.1);
  headlampLight.position.set(0, -0.015, 0.30);
  const headlampTarget = new THREE.Object3D();
  headlampTarget.position.set(0, -0.8, 12.0);
  frontFork.add(headlampTarget);
  headlampLight.target = headlampTarget;
  frontFork.add(headlampLight);

  // Subtle volumetric light cone mesh glowing forward at dusk & aurora night!
  const headlampConeMat = new THREE.MeshBasicMaterial({
    color: '#ffe6a6',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headlampCone = new THREE.Mesh(
    new THREE.ConeGeometry(1.85, 8.2, 20, 1, true),
    headlampConeMat
  );
  headlampCone.rotation.x = Math.PI * 0.5 + 0.07;
  headlampCone.position.set(0, -0.28, 4.35);
  frontFork.add(headlampCone);

  // Front wheel
  const { group: frontWheel, blurDisc: frontBlur } = createWheel(
    BIKE_DIMS.wheelRadius,
    brassMat,
    tireMat,
    brassMat,
    steelMat
  );
  frontWheel.position.set(0, -0.36, 0.23);
  frontFork.add(frontWheel);

  // Helper computing exact pedal surface coordinates in bike-lean local space
  function getPedalLocalPos(crankAngle: number, side: 1 | -1, out: THREE.Vector3): THREE.Vector3 {
    const a = crankAngle + (side === 1 ? 0 : Math.PI);
    out.set(
      side * BIKE_DIMS.pedalHalfX,
      BIKE_DIMS.bbY + Math.cos(a) * BIKE_DIMS.crankLen + 0.016,
      BIKE_DIMS.bbZ + Math.sin(a) * BIKE_DIMS.crankLen
    );
    return out;
  }

  // Chain link path helper (upper straight + rear cog arc + lower straight + front ring arc)
  const dummy = new THREE.Object3D();
  const cX = -0.055;
  const fY = BIKE_DIMS.bbY;
  const fZ = BIKE_DIMS.bbZ;
  const fR = 0.112;
  const rY = BIKE_DIMS.wheelRadius;
  const rZ = BIKE_DIMS.rearAxleZ;
  const rR = 0.044;

  const chainPoints: THREE.Vector3[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    chainPoints.push(new THREE.Vector3(cX, THREE.MathUtils.lerp(fY + fR, rY + rR, t), THREE.MathUtils.lerp(fZ, rZ, t)));
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    chainPoints.push(new THREE.Vector3(cX, rY + Math.cos(a) * rR, rZ - Math.sin(a) * rR));
  }
  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    chainPoints.push(new THREE.Vector3(cX, THREE.MathUtils.lerp(rY - rR, fY - fR, t), THREE.MathUtils.lerp(rZ, fZ, t)));
  }
  for (let i = 0; i < 14; i++) {
    const a = Math.PI + (i / 14) * Math.PI;
    chainPoints.push(new THREE.Vector3(cX, fY + Math.cos(a) * fR, fZ - Math.sin(a) * fR));
  }

  const poleAnchorWorld = new THREE.Vector3();
  let chainPhase = 0;

  const update: BicycleRig['update'] = (
    dt,
    elapsed,
    speedMs,
    crankAngle,
    steerAngle,
    bellPulseT,
    windWorld,
    upWorld
  ) => {
    const wheelOmega = speedMs / BIKE_DIMS.wheelRadius;
    rearWheel.rotation.x += wheelOmega * dt;
    frontWheel.rotation.x += wheelOmega * dt;
    frontFork.rotation.y = steerAngle;

    // Motion blur disc ramps smoothly with speed
    const blurAlpha = THREE.MathUtils.clamp((speedMs - 8) / 22, 0, 0.28);
    (rearBlur.material as THREE.MeshBasicMaterial).opacity = blurAlpha;
    (frontBlur.material as THREE.MeshBasicMaterial).opacity = blurAlpha;

    // Rotate crankset & keep pedals perfectly horizontal in local world!
    crankSet.rotation.x = crankAngle;
    for (const p of pedalMeshes) {
      p.group.rotation.x = -crankAngle;
    }

    // Advance animated roller chain links around loop
    chainPhase = (chainPhase + speedMs * dt * 2.2) % chainPoints.length;
    for (let i = 0; i < chainLinksCount; i++) {
      const idxF = (i * (chainPoints.length / chainLinksCount) + chainPhase) % chainPoints.length;
      const idx0 = Math.floor(idxF);
      const idx1 = (idx0 + 1) % chainPoints.length;
      const frac = idxF - idx0;
      const p0 = chainPoints[idx0];
      const p1 = chainPoints[idx1];
      dummy.position.lerpVectors(p0, p1, frac);
      dummy.rotation.set(Math.atan2(p1.y - p0.y, p1.z - p0.z), 0, 0);
      dummy.scale.set(1, i % 2 === 0 ? 1.0 : 0.78, 1);
      dummy.updateMatrix();
      chainInst.setMatrixAt(i, dummy.matrix);
    }
    chainInst.instanceMatrix.needsUpdate = true;

    // Bell ring hammer vibrate + expanding golden acoustic wave ring
    if (bellPulseT > 0 && bellPulseT < 1) {
      bellHammer.rotation.z = Math.sin(bellPulseT * Math.PI * 12) * 0.45 * (1 - bellPulseT);
      const scale = 0.6 + bellPulseT * 11.5;
      bellPulse.scale.set(scale, scale, 1);
      bellPulseMat.uniforms.uOpacity.value = Math.sin(bellPulseT * Math.PI) * 0.78;
    } else {
      bellHammer.rotation.z = 0;
      bellPulseMat.uniforms.uOpacity.value = 0;
    }

    // Verlet fluttering pennant ribbon behind the rear rack
    poleAnchorWorld.copy(poleTop);
    leanGroup.localToWorld(poleAnchorWorld);
    pennant.step(dt, poleAnchorWorld, windWorld, upWorld, elapsed, 1.1 + speedMs * 0.08, -1.6);
  };

  return {
    root,
    leanGroup,
    frontFork,
    rearWheel,
    frontWheel,
    crankSet,
    leftPedalWorldTarget: new THREE.Vector3(),
    rightPedalWorldTarget: new THREE.Vector3(),
    leftGripLocal: new THREE.Vector3(BIKE_DIMS.gripX, BIKE_DIMS.gripY, BIKE_DIMS.gripZ),
    rightGripLocal: new THREE.Vector3(-BIKE_DIMS.gripX, BIKE_DIMS.gripY, BIKE_DIMS.gripZ),
    saddleLocal: new THREE.Vector3(0, BIKE_DIMS.saddleY, BIKE_DIMS.saddleZ),
    bellHammer,
    bellPulse,
    bellPulseMat,
    headlampLight,
    headlampCone,
    headlampGlassMat,
    rearLanternMat,
    headbadgeMat,
    pennant,
    pennantMesh,
    update,
    getPedalLocalPos,
  };
}
