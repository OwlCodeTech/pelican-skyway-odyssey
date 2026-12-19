import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';
import { solveTwoBoneIKYZ } from './ik';
import { Spring1D, VerletRibbon } from './physics';

interface LegRig {
  side: 1 | -1;
  hipX: number;
  hipBaseY: number;
  hipBaseZ: number;
  thighGroup: THREE.Group;
  shinGroup: THREE.Group;
  footGroup: THREE.Group;
}

export interface PelicanRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  lowerJawPivot: THREE.Group;
  pouchMesh: THREE.Mesh;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  scarf: VerletRibbon;
  scarfMesh: THREE.Mesh;
  caughtFishGroup: THREE.Group;
  addFishVisual: (count: number) => void;
  triggerSquawk: () => void;
  impulseJiggle: (amount: number) => void;
  update: (
    dt: number,
    elapsed: number,
    crankAngle: number,
    speedMs: number,
    steerAngle: number,
    boostAmt: number,
    airborneAmt: number,
    getPedalLocal: (angle: number, side: 1 | -1, out: THREE.Vector3) => THREE.Vector3,
    windWorld: THREE.Vector3,
    upWorld: THREE.Vector3
  ) => void;
}

const UPPER_LEG_LEN = 0.46;
const LOWER_LEG_LEN = 0.46;

function createPouchGeometry(): THREE.BufferGeometry {
  // Smooth hammock-shaped gular pouch seamlessly hugging the lower mandible & throat
  const segZ = 16;
  const segU = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const vz = iz / segZ; // 0 = throat, 1 = tip of bill
    const z = vz * 0.50;
    const width = Math.sin(Math.pow(vz, 0.72) * Math.PI) * 0.072 + 0.014 * (1 - vz);
    const depth = Math.pow(Math.sin(Math.pow(vz, 0.65) * Math.PI), 0.75) * 0.195;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = u * Math.PI;
      const x = Math.cos(theta) * width;
      const y = -Math.sin(theta) * depth;
      positions.push(x, y, z);
      uvs.push(u, vz);
    }
  }

  const row = segU + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iz * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeLinkSegment(
  a: THREE.Vector3,
  b: THREE.Vector3,
  rA: number,
  rB: number,
  mat: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(rB, rA, len, 14);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createSculptedFeather(
  length: number,
  width: number,
  thickness: number,
  mat: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, width * 0.48);
  shape.quadraticCurveTo(length * 0.48, width * 0.65, length, 0);
  shape.quadraticCurveTo(length * 0.48, -width * 0.52, 0, -width * 0.48);
  shape.quadraticCurveTo(-width * 0.25, 0, 0, width * 0.48);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.45,
    bevelSize: thickness * 0.45,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // Point blade length along -Z and width along Y, thickness along X
  geo.rotateY(Math.PI * 0.5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

function createLayeredWing(
  side: 1 | -1,
  ivoryMat: THREE.Material,
  slateMat: THREE.Material,
  primaryMat: THREE.Material
): THREE.Group {
  const wing = new THREE.Group();

  const shoulderPos = new THREE.Vector3(side * 0.04, -0.02, 0.04);
  const elbowPos = new THREE.Vector3(side * 0.095, -0.14, 0.14);
  const gripPos = new THREE.Vector3(side * 0.075, -0.305, 0.445);

  // Seamless upper arm + rounded elbow + forearm reaching straight to the leather handlebar grip!
  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), ivoryMat);
  shoulderCap.scale.set(0.85, 0.95, 1.25);
  shoulderCap.position.copy(shoulderPos);
  shoulderCap.castShadow = true;
  wing.add(shoulderCap);

  wing.add(makeLinkSegment(shoulderPos, elbowPos, 0.088, 0.072, ivoryMat));

  const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.076, 14, 12), ivoryMat);
  elbowBall.position.copy(elbowPos);
  elbowBall.castShadow = true;
  wing.add(elbowBall);

  wing.add(makeLinkSegment(elbowPos, gripPos, 0.068, 0.044, ivoryMat));

  // Graceful smooth airfoil covert feathers sweeping cleanly behind the wing arm
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const f = createSculptedFeather(0.30 - t * 0.05, 0.105, 0.016, i % 2 === 0 ? ivoryMat : slateMat);
    f.position.set(
      side * (0.098 + t * 0.008),
      -0.06 - t * 0.06,
      0.04 - t * 0.025
    );
    f.rotation.set(-0.18 - t * 0.08, side * (-0.08 + t * 0.05), side * -0.14);
    wing.add(f);
  }

  // Sleek overlapping charcoal primary remiges fan (no boxy sawtooth edges!)
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const p = createSculptedFeather(0.38 - t * 0.07, 0.092, 0.014, primaryMat);
    p.position.set(
      side * (0.092 - t * 0.006),
      -0.12 - t * 0.055,
      -0.04 - t * 0.02
    );
    p.rotation.set(-0.24 - t * 0.12, side * (-0.04 + t * 0.06), side * -0.12);
    wing.add(p);
  }

  // Soft wrist/hand gripping the handlebar cleanly
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), ivoryMat);
  tip.scale.set(0.85, 0.78, 1.32);
  tip.position.copy(gripPos);
  tip.castShadow = true;
  wing.add(tip);

  return wing;
}

function createWebbedFoot(footMat: THREE.Material): THREE.Group {
  const foot = new THREE.Group();
  // Ankle pad
  const pad = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), footMat);
  pad.scale.set(1.0, 0.65, 1.1);
  foot.add(pad);

  // 3 spread toes + connecting webbing fan
  const toeGeo = new THREE.CylinderGeometry(0.011, 0.016, 0.135, 6);
  for (const ang of [-0.34, 0, 0.34]) {
    const toe = new THREE.Mesh(toeGeo, footMat);
    toe.rotation.x = Math.PI * 0.5;
    toe.rotation.z = -ang;
    toe.position.set(Math.sin(ang) * 0.06, -0.004, Math.cos(ang) * 0.06);
    toe.castShadow = true;
    foot.add(toe);
  }

  const web = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.035, 0.012, 3), footMat);
  web.scale.set(1.15, 1.0, 1.25);
  web.position.set(0, -0.007, 0.058);
  web.rotation.y = Math.PI;
  web.castShadow = true;
  foot.add(web);

  return foot;
}

export function createPelican(textures: ProceduralTexturePack): PelicanRig {
  const root = new THREE.Group();

  // Tactile feathered materials (calibrated ivory albedo so sunlit highlights never clip!)
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: '#ece2cf',
    bumpMap: textures.featherBump,
    bumpScale: 0.016,
    roughness: 0.82,
    metalness: 0.02,
  });
  const creamShadeMat = new THREE.MeshStandardMaterial({
    color: '#dfd2ba',
    bumpMap: textures.featherBump,
    bumpScale: 0.014,
    roughness: 0.85,
  });
  const slateWingMat = new THREE.MeshStandardMaterial({
    color: '#4e5861',
    roughness: 0.72,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: '#2c3138',
    roughness: 0.75,
  });
  const billTopMat = new THREE.MeshPhysicalMaterial({
    color: '#f2a441',
    roughness: 0.32,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
  });
  const pouchMat = new THREE.MeshPhysicalMaterial({
    color: '#f4be6b',
    roughness: 0.42,
    sheen: 0.55,
    sheenColor: new THREE.Color('#ffdfb0'),
    side: THREE.DoubleSide,
  });
  const hookMat = new THREE.MeshStandardMaterial({
    color: '#d44c3d',
    roughness: 0.38,
  });
  const footMat = new THREE.MeshStandardMaterial({
    color: '#ea7c2e',
    roughness: 0.56,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: '#5b341e',
    roughness: 0.58,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#ddb15b',
    roughness: 0.22,
    metalness: 0.88,
  });
  const goggleLensMat = new THREE.MeshPhysicalMaterial({
    color: '#59a6bd',
    roughness: 0.08,
    metalness: 0.35,
    clearcoat: 1.0,
    reflectivity: 1.0,
    emissive: '#123846',
    emissiveIntensity: 0.25,
  });

  // Body pivot centered nicely over the leather saddle
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 1.08, -0.22);
  root.add(bodyPivot);

  // Plump sculpted teardrop pelican torso (LatheGeometry!)
  const torsoProfile = [
    new THREE.Vector2(0.01, -0.31),
    new THREE.Vector2(0.14, -0.27),
    new THREE.Vector2(0.24, -0.14),
    new THREE.Vector2(0.265, 0.02),
    new THREE.Vector2(0.23, 0.19),
    new THREE.Vector2(0.155, 0.31),
    new THREE.Vector2(0.095, 0.38),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 24);
  const torso = new THREE.Mesh(torsoGeo, ivoryMat);
  torso.scale.set(0.95, 1.0, 1.16);
  torso.rotation.x = 0.28; // athletic forward cycling lean
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Soft chest plumage puff
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 14), creamShadeMat);
  chest.scale.set(0.94, 1.06, 0.88);
  chest.position.set(0, 0.04, 0.16);
  chest.castShadow = true;
  bodyPivot.add(chest);

  // Sculpted tail fan peeking behind saddle
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, -0.14, -0.26);
  tailGroup.rotation.x = -0.32;
  for (let i = -3; i <= 3; i++) {
    const f = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, 0.022, 0.24 - Math.abs(i) * 0.02),
      Math.abs(i) > 1 ? slateWingMat : ivoryMat
    );
    f.position.set(i * 0.036, -Math.abs(i) * 0.008, -0.09);
    f.rotation.y = -i * 0.14;
    f.castShadow = true;
    tailGroup.add(f);
  }
  bodyPivot.add(tailGroup);

  // Crimson knitted aviator scarf collar + Verlet trailing ribbon
  const scarfMat = new THREE.MeshPhysicalMaterial({
    color: '#cb2d26',
    roughness: 0.72,
    sheen: 0.55,
    sheenColor: new THREE.Color('#ff887a'),
    side: THREE.DoubleSide,
  });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.048, 14, 28), scarfMat);
  collar.rotation.x = Math.PI * 0.5 + 0.14;
  collar.position.set(0, 0.295, 0.115);
  collar.castShadow = true;
  bodyPivot.add(collar);

  const scarfKnot = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), scarfMat);
  scarfKnot.position.set(0.11, 0.285, 0.02);
  bodyPivot.add(scarfKnot);

  const scarf = new VerletRibbon(16, 0.095, 0.135, 0.088, new THREE.Vector3(0, 1.38, -0.2));
  const scarfMesh = new THREE.Mesh(scarf.geometry, scarfMat);
  scarfMesh.frustumCulled = false; // CRITICAL: updated in world space every frame!
  scarfMesh.castShadow = true;

  // Articulated S-curved Neck
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.27, 0.115);
  bodyPivot.add(neckPivot);

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.13, -0.025),
    new THREE.Vector3(0, 0.26, 0.045),
    new THREE.Vector3(0, 0.34, 0.075),
  ]);
  const neckGeo = new THREE.TubeGeometry(neckCurve, 14, 0.088, 14, false);
  const neckMesh = new THREE.Mesh(neckGeo, ivoryMat);
  neckMesh.castShadow = true;
  neckPivot.add(neckMesh);

  // Expressive Head Pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.345, 0.085);
  neckPivot.add(headPivot);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.128, 20, 16), ivoryMat);
  skull.scale.set(0.95, 0.96, 1.12);
  skull.castShadow = true;
  headPivot.add(skull);

  // Cute swept feather tuft peeking out the back of the aviator helmet!
  for (let i = 0; i < 4; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.12, 6), ivoryMat);
    tuft.position.set((i - 1.5) * 0.025, 0.085 - Math.abs(i - 1.5) * 0.015, -0.14);
    tuft.rotation.x = -1.25 - i * 0.1;
    tuft.rotation.z = (i - 1.5) * 0.22;
    headPivot.add(tuft);
  }

  // Vintage Brown Leather Aviator Helmet Cap + Ear Flaps tucked cleanly behind expressive eyes
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.136, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
    helmetMat
  );
  cap.scale.set(0.97, 0.96, 1.1);
  cap.rotation.x = -0.34;
  cap.position.set(0, 0.025, -0.015);
  cap.castShadow = true;
  headPivot.add(cap);

  for (const side of [-1, 1]) {
    const flap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), helmetMat);
    flap.scale.set(0.45, 1.15, 0.92);
    flap.position.set(side * 0.118, -0.015, -0.055);
    flap.rotation.z = side * -0.1;
    headPivot.add(flap);
  }

  // Brass-rimmed Aviator Goggles perched neatly over the forehead!
  const goggleStrap = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.014, 8, 28), helmetMat);
  goggleStrap.rotation.x = Math.PI * 0.5 - 0.3;
  goggleStrap.position.set(0, 0.082, -0.012);
  headPivot.add(goggleStrap);

  for (const side of [-1, 1]) {
    const gGroup = new THREE.Group();
    gGroup.position.set(side * 0.054, 0.098, 0.105);
    gGroup.rotation.x = -0.34;
    gGroup.rotation.y = side * 0.22;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 10, 20), brassMat);
    gGroup.add(rim);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 10), goggleLensMat);
    lens.scale.set(1, 1, 0.36);
    lens.position.z = 0.005;
    gGroup.add(lens);
    headPivot.add(gGroup);
  }

  // Expressive Blinking Amber Eyes with Catchlights
  const eyeLidMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eGroup = new THREE.Group();
    eGroup.position.set(side * 0.088, 0.024, 0.082);
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.033, 14, 12),
      new THREE.MeshStandardMaterial({ color: '#fff8de', roughness: 0.2 })
    );
    eGroup.add(sclera);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#14171c' })
    );
    pupil.position.set(side * 0.009, 0.002, 0.023);
    eGroup.add(pupil);
    const catchlight = new THREE.Mesh(
      new THREE.SphereGeometry(0.007, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#ffffff' })
    );
    catchlight.position.set(side * 0.013, 0.012, 0.034);
    eGroup.add(catchlight);
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      ivoryMat
    );
    lid.rotation.x = -Math.PI * 0.5;
    lid.scale.set(1, 1, 0.02);
    eGroup.add(lid);
    eyeLidMeshes.push(lid);
    headPivot.add(eGroup);
  }

  // Iconic Sculpted Organic Upper Pelican Bill + Graceful Curved Crimson Tip
  const billShape = new THREE.Shape();
  billShape.moveTo(0, -0.02);
  billShape.lineTo(0, 0.055);
  billShape.quadraticCurveTo(0.28, 0.045, 0.49, 0.008);
  billShape.quadraticCurveTo(0.56, -0.006, 0.545, -0.052);
  billShape.quadraticCurveTo(0.505, -0.02, 0.45, -0.018);
  billShape.lineTo(0, -0.02);
  const billGeo = new THREE.ExtrudeGeometry(billShape, {
    depth: 0.092,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 16,
  });
  billGeo.translate(0, 0, -0.046);
  billGeo.rotateY(-Math.PI * 0.5);
  const upperBill = new THREE.Mesh(billGeo, billTopMat);
  upperBill.position.set(0, -0.018, 0.075);
  upperBill.castShadow = true;
  headPivot.add(upperBill);

  const hookCap = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), hookMat);
  hookCap.scale.set(0.85, 1.35, 1.15);
  hookCap.position.set(0, -0.048, 0.618);
  hookCap.rotation.x = 0.35;
  headPivot.add(hookCap);

  // Articulated Lower Jaw + Deformable Soft-Body Gular Pouch!
  const lowerJawPivot = new THREE.Group();
  lowerJawPivot.position.set(0, -0.036, 0.08);
  headPivot.add(lowerJawPivot);

  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.49, 8), billTopMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.set(side * 0.048, -0.005, 0.245);
    rim.rotation.y = side * -0.045;
    lowerJawPivot.add(rim);
  }

  const pouchGeo = createPouchGeometry();
  const pouchBasePos = new Float32Array((pouchGeo.attributes.position as THREE.BufferAttribute).array);
  const pouchMesh = new THREE.Mesh(pouchGeo, pouchMat);
  pouchMesh.castShadow = true;
  lowerJawPivot.add(pouchMesh);

  // Caught golden sky-fish silhouettes tucked neatly inside the top rim of the pouch (never poking out side!)
  const caughtFishGroup = new THREE.Group();
  caughtFishGroup.position.set(0, -0.008, 0.27);
  lowerJawPivot.add(caughtFishGroup);

  const fishMat = new THREE.MeshStandardMaterial({
    color: '#ffc64f',
    emissive: '#c86f0e',
    emissiveIntensity: 0.25,
    roughness: 0.25,
    metalness: 0.45,
  });

  function addFishVisual(count: number): void {
    const visibleSlots = Math.min(count, 3);
    while (caughtFishGroup.children.length < visibleSlots) {
      const idx = caughtFishGroup.children.length;
      const tail = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), fishMat);
      body.scale.set(0.65, 0.85, 1.65);
      tail.add(body);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.04, 4), fishMat);
      fin.rotation.x = Math.PI * 0.5;
      fin.position.z = 0.042;
      tail.add(fin);
      tail.position.set((idx - 1) * 0.022, -0.012, (idx % 2) * 0.045);
      tail.rotation.set(0.75, (idx - 1) * 0.2, 0.08);
      caughtFishGroup.add(tail);
    }
  }

  // Layered Articulated Wings reaching naturally to the handlebar grips
  const leftWing = createLayeredWing(1, ivoryMat, slateWingMat, charcoalMat);
  leftWing.position.set(0.18, 0.19, 0.02);
  bodyPivot.add(leftWing);

  const rightWing = createLayeredWing(-1, ivoryMat, slateWingMat, charcoalMat);
  rightWing.position.set(-0.18, 0.19, 0.02);
  bodyPivot.add(rightWing);

  // Two-Bone Analytical IK Legs locked to the rotating pedals!
  const legs: LegRig[] = [];
  for (const side of [1, -1] as const) {
    const thighGroup = new THREE.Group();
    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), ivoryMat);
    hipBall.scale.set(0.92, 1.0, 1.05);
    thighGroup.add(hipBall);
    const thighGeo = new THREE.CylinderGeometry(0.094, 0.058, UPPER_LEG_LEN, 14);
    thighGeo.translate(0, -UPPER_LEG_LEN * 0.5, 0);
    const thighMesh = new THREE.Mesh(thighGeo, ivoryMat);
    thighMesh.castShadow = true;
    thighGroup.add(thighMesh);
    const thighKneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), ivoryMat);
    thighKneeCap.position.y = -UPPER_LEG_LEN;
    thighGroup.add(thighKneeCap);

    const shinGroup = new THREE.Group();
    const shinGeo = new THREE.CylinderGeometry(0.024, 0.031, LOWER_LEG_LEN, 10);
    shinGeo.translate(0, -LOWER_LEG_LEN * 0.5, 0);
    const shinMesh = new THREE.Mesh(shinGeo, footMat);
    shinMesh.castShadow = true;
    shinGroup.add(shinMesh);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), footMat);
    shinGroup.add(kneeCap);

    const footGroup = createWebbedFoot(footMat);

    root.add(thighGroup, shinGroup, footGroup);
    legs.push({
      side,
      hipX: side * 0.118,
      hipBaseY: 0.96,
      hipBaseZ: -0.25,
      thighGroup,
      shinGroup,
      footGroup,
    });
  }

  // Soft-body springs
  const pouchSpring = new Spring1D(0);
  const squawkSpring = new Spring1D(0);
  const neckSpring = new Spring1D(0);
  let blinkTimer = 2.8;
  let fishLoaded = 0;

  const _pedal = new THREE.Vector3();
  const _collarAnchorWorld = new THREE.Vector3();

  const update: PelicanRig['update'] = (
    dt,
    elapsed,
    crankAngle,
    speedMs,
    steerAngle,
    boostAmt,
    airborneAmt,
    getPedalLocal,
    windWorld,
    upWorld
  ) => {
    // Rhythmic pedaling bob & subtle torso sway
    const pedalBob = Math.sin(crankAngle * 2) * 0.022 * Math.min(1, speedMs / 5);
    const torsoSway = Math.cos(crankAngle) * 0.042;
    bodyPivot.position.y = 1.075 + pedalBob + boostAmt * 0.04;
    bodyPivot.rotation.z = torsoSway;
    bodyPivot.rotation.x = 0.05 + boostAmt * 0.14; // aero tuck when boosting!

    // Neck & head anticipate curves + gentle stabilizing counter-bob
    const neckBounce = neckSpring.step(Math.sin(crankAngle * 2 + 0.6) * 0.045, 95, 11, dt);
    neckPivot.rotation.x = neckBounce - boostAmt * 0.08;
    neckPivot.rotation.y = steerAngle * 0.45;
    headPivot.rotation.y = steerAngle * 0.65 + Math.sin(elapsed * 0.9) * 0.08;
    headPivot.rotation.x = -0.04 + Math.sin(elapsed * 1.4) * 0.03 - squawkSpring.value * 0.34;

    // Blinking animation
    blinkTimer -= dt;
    let blinkScale = 0.02;
    if (blinkTimer < 0.14 && blinkTimer > 0) {
      blinkScale = Math.sin((blinkTimer / 0.14) * Math.PI);
    } else if (blinkTimer <= 0) {
      blinkTimer = 2.4 + Math.random() * 3.8;
    }
    for (const lid of eyeLidMeshes) {
      lid.scale.z = Math.max(0.02, blinkScale);
    }

    // Squawk & soft-body pouch jiggle physics!
    const squawkVal = squawkSpring.step(0, 75, 7.5, dt);
    lowerJawPivot.rotation.x = Math.max(0, squawkVal) * 0.56;

    const targetStretch = 0.015 + Math.sin(crankAngle * 2) * 0.018 + boostAmt * 0.04 + Math.min(fishLoaded, 4) * 0.018;
    const pouchVal = pouchSpring.step(targetStretch, 85, 6.2, dt);

    const pAttr = pouchGeo.attributes.position as THREE.BufferAttribute;
    const arr = pAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const bx = pouchBasePos[i];
      const by = pouchBasePos[i + 1];
      const bz = pouchBasePos[i + 2];
      // Lower vertices sag & billow backward more dynamically!
      const sagMask = Math.min(1, Math.abs(by) / 0.16);
      const wave = Math.sin(elapsed * 10.5 - bz * 14.0) * 0.012 * sagMask * (0.4 + speedMs * 0.05);
      arr[i] = bx * (1 + pouchVal * 0.7 * sagMask);
      arr[i + 1] = by - pouchVal * 0.9 * sagMask + wave;
      arr[i + 2] = bz - Math.max(0, speedMs * 0.002) * sagMask;
    }
    pAttr.needsUpdate = true;
    pouchGeo.computeVertexNormals();

    caughtFishGroup.visible = fishLoaded > 0 && squawkVal > 0.06;
    caughtFishGroup.position.y = -0.008 + Math.abs(Math.sin(elapsed * 7.0)) * 0.012;

    // Wings: steady grip on handlebars during cruise, joyful aerodynamic flare/flap during boost or jump!
    const wingFlare = Math.min(1, boostAmt * 0.85 + airborneAmt * 1.1);
    const flap = wingFlare > 0.05 ? Math.sin(elapsed * 16.0) * 0.24 * wingFlare : 0;
    leftWing.rotation.set(-wingFlare * 0.25, -wingFlare * 0.42, wingFlare * 0.78 + flap);
    rightWing.rotation.set(-wingFlare * 0.25, wingFlare * 0.42, -wingFlare * 0.78 - flap);

    // Solve exact Analytical 2-Bone IK for both legs!
    for (const leg of legs) {
      getPedalLocal(crankAngle, leg.side, _pedal);
      const hipY = leg.hipBaseY + pedalBob * 0.65;
      const hipZ = leg.hipBaseZ;
      const ik = solveTwoBoneIKYZ(hipY, hipZ, _pedal.y, _pedal.z, UPPER_LEG_LEN, LOWER_LEG_LEN, 1);

      // Position thigh from hip aimed straight at knee
      leg.thighGroup.position.set(leg.hipX, hipY, hipZ);
      const thighPitch = Math.atan2(ik.kneeZ - hipZ, hipY - ik.kneeY);
      leg.thighGroup.rotation.set(-thighPitch, 0, leg.side * 0.08);

      // Position shin from knee aimed straight at pedal ankle
      const kneeX = leg.hipX + leg.side * 0.025;
      leg.shinGroup.position.set(kneeX, ik.kneeY, ik.kneeZ);
      const shinPitch = Math.atan2(_pedal.z - ik.kneeZ, ik.kneeY - _pedal.y);
      leg.shinGroup.rotation.set(-shinPitch, 0, leg.side * -0.05);

      // Lock webbed orange foot cleanly onto pedal top!
      leg.footGroup.position.set(_pedal.x, _pedal.y + 0.008, _pedal.z);
      leg.footGroup.rotation.set(Math.sin(crankAngle + (leg.side === 1 ? 0 : Math.PI)) * 0.14, 0, 0);
    }

    // Step Verlet crimson aviator scarf in world space!
    _collarAnchorWorld.set(0.115, 0.285, 0.02);
    bodyPivot.localToWorld(_collarAnchorWorld);
    scarf.step(
      dt,
      _collarAnchorWorld,
      windWorld,
      upWorld,
      elapsed,
      1.15 + speedMs * 0.08 + boostAmt * 0.9,
      -1.2
    );
  };

  return {
    root,
    bodyPivot,
    neckPivot,
    headPivot,
    lowerJawPivot,
    pouchMesh,
    leftWing,
    rightWing,
    scarf,
    scarfMesh,
    caughtFishGroup,
    addFishVisual: (count: number) => {
      fishLoaded = count;
      addFishVisual(count);
      pouchSpring.impulse(0.65);
      squawkSpring.impulse(0.9);
    },
    triggerSquawk: () => {
      squawkSpring.impulse(3.8);
      pouchSpring.impulse(0.8);
      neckSpring.impulse(-1.4);
    },
    impulseJiggle: (amount: number) => {
      pouchSpring.impulse(amount);
      neckSpring.impulse(-amount * 0.8);
    },
    update,
  };
}
