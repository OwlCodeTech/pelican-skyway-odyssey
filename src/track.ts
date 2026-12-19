import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  curvature: number;
  bankAngle: number;
}

export interface SkywayTrack {
  curve: THREE.CatmullRomCurve3;
  length: number;
  roadWidth: number;
  group: THREE.Group;
  lampLights: THREE.MeshBasicMaterial[];
  bannerMaterials: THREE.MeshStandardMaterial[];
  sample: (u: number, lateralOffset?: number, out?: TrackSample) => TrackSample;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

export function createSkywayTrack(textures: ProceduralTexturePack): SkywayTrack {
  const roadWidth = 6.2;

  // Scenic closed looping sky-viaduct soaring between floating archipelagos
  const controlPoints = [
    new THREE.Vector3(0, 19, 98),
    new THREE.Vector3(58, 22, 82),
    new THREE.Vector3(98, 26, 36),
    new THREE.Vector3(96, 20, -28),
    new THREE.Vector3(52, 16, -78),
    new THREE.Vector3(-4, 21, -98),
    new THREE.Vector3(-64, 28, -76),
    new THREE.Vector3(-102, 24, -22),
    new THREE.Vector3(-88, 17, 42),
    new THREE.Vector3(-46, 16, 86),
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.48);
  const length = curve.getLength();

  const _p = new THREE.Vector3();
  const _t = new THREE.Vector3();
  const _tNext = new THREE.Vector3();
  const _tPrev = new THREE.Vector3();
  const _r = new THREE.Vector3();
  const _u = new THREE.Vector3();
  const _cross = new THREE.Vector3();

  function sample(u: number, lateralOffset = 0, out?: TrackSample): TrackSample {
    const res: TrackSample = out ?? {
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      curvature: 0,
      bankAngle: 0,
    };

    const uu = ((u % 1) + 1) % 1;
    curve.getPointAt(uu, _p);
    curve.getTangentAt(uu, _t).normalize();

    // Signed horizontal curvature drives smooth natural viaduct banking & bike lean
    const eps = 0.004;
    curve.getTangentAt((uu + eps) % 1, _tNext).normalize();
    curve.getTangentAt((uu - eps + 1) % 1, _tPrev).normalize();
    _cross.crossVectors(_tPrev, _tNext);
    const curvature = _cross.y / (2 * eps * length);
    const bankAngle = THREE.MathUtils.clamp(curvature * -2.1, -0.14, 0.14);

    _r.crossVectors(_t, WORLD_UP).normalize();
    _u.crossVectors(_r, _t).normalize();

    // Keep viaduct deck subtly flat laterally so rider always looks naturally upright
    res.position.copy(_p).addScaledVector(_r, lateralOffset);
    res.tangent.copy(_t);
    res.right.copy(_r);
    res.up.copy(_u);
    res.curvature = curvature;
    res.bankAngle = bankAngle;
    return res;
  }

  const group = new THREE.Group();
  const segments = 320;
  const deckHalf = roadWidth * 0.5;
  const deckDepth = 1.45;
  const parapetH = 0.72;
  const parapetW = 0.42;

  // Build swept cobblestone top surface + thick stone viaduct sides/underside
  const topPos: number[] = [];
  const topUV: number[] = [];
  const topIdx: number[] = [];

  const bodyPos: number[] = [];
  const bodyUV: number[] = [];
  const bodyIdx: number[] = [];

  const s = sample(0);

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    sample(u, 0, s);
    const vCoord = u;

    // Road top ribbon (left to right)
    const lx = s.position.x - s.right.x * deckHalf;
    const ly = s.position.y - s.right.y * deckHalf;
    const lz = s.position.z - s.right.z * deckHalf;
    const rx = s.position.x + s.right.x * deckHalf;
    const ry = s.position.y + s.right.y * deckHalf;
    const rz = s.position.z + s.right.z * deckHalf;

    topPos.push(lx, ly, lz, rx, ry, rz);
    topUV.push(0, vCoord, 1, vCoord);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      topIdx.push(a, b, c, b, d, c);
    }

    // Viaduct masonry body cross-section (10 vertices around profile)
    const outerHalf = deckHalf + parapetW;
    const pts: [number, number][] = [
      [-deckHalf, 0],
      [-deckHalf, parapetH],
      [-outerHalf, parapetH],
      [-outerHalf, -deckDepth * 0.55],
      [-deckHalf * 0.78, -deckDepth],
      [deckHalf * 0.78, -deckDepth],
      [outerHalf, -deckDepth * 0.55],
      [outerHalf, parapetH],
      [deckHalf, parapetH],
      [deckHalf, 0],
    ];
    for (let k = 0; k < pts.length; k++) {
      const [px, py] = pts[k];
      bodyPos.push(
        s.position.x + s.right.x * px + s.up.x * py,
        s.position.y + s.right.y * px + s.up.y * py,
        s.position.z + s.right.z * px + s.up.z * py
      );
      bodyUV.push(k / (pts.length - 1), u * 36);
    }
    if (i < segments) {
      const stride = pts.length;
      for (let k = 0; k < stride - 1; k++) {
        const a = i * stride + k;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        bodyIdx.push(a, b, c, b, d, c);
      }
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
  topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(topUV, 2));
  topGeo.setIndex(topIdx);
  topGeo.computeVertexNormals();

  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.roadAlbedo,
    bumpMap: textures.roadBump,
    bumpScale: 0.045,
    roughness: 0.86,
    metalness: 0.04,
  });
  const topMesh = new THREE.Mesh(topGeo, roadMat);
  topMesh.receiveShadow = true;
  group.add(topMesh);

  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(bodyPos, 3));
  bodyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bodyUV, 2));
  bodyGeo.setIndex(bodyIdx);
  bodyGeo.computeVertexNormals();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    bumpMap: textures.stoneBump,
    bumpScale: 0.09,
    roughness: 0.9,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, stoneMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Brass handrail caps along both parapets
  const railMat = new THREE.MeshStandardMaterial({
    color: '#c9a050',
    metalness: 0.78,
    roughness: 0.28,
  });
  for (const side of [-1, 1]) {
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i < segments; i++) {
      sample(i / segments, side * (deckHalf + parapetW * 0.5), s);
      railPts.push(s.position.clone().addScaledVector(s.up, parapetH + 0.08));
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts, true);
    const railGeo = new THREE.TubeGeometry(railCurve, 260, 0.065, 6, true);
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.castShadow = true;
    group.add(railMesh);
  }

  // Towering sandstone viaduct piers & arched ribs descending into the cloud sea
  const pierCount = 22;
  const pierGeo = new THREE.BoxGeometry(2.3, 44, 6.2);
  const archGeo = new THREE.TorusGeometry(11.4, 0.95, 8, 22, Math.PI);
  const pierInst = new THREE.InstancedMesh(pierGeo, stoneMat, pierCount);
  const archInst = new THREE.InstancedMesh(archGeo, stoneMat, pierCount);
  pierInst.receiveShadow = true;
  pierInst.castShadow = true;
  archInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const mat4 = new THREE.Matrix4();

  for (let i = 0; i < pierCount; i++) {
    const u = i / pierCount;
    sample(u, 0, s);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);

    dummy.position.copy(s.position);
    dummy.position.y -= 23.2;
    dummy.rotation.set(0, yaw + Math.PI * 0.5, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pierInst.setMatrixAt(i, dummy.matrix);

    // Arched rib bridging toward next pier
    sample((u + 0.5 / pierCount) % 1, 0, s);
    const archYaw = Math.atan2(s.tangent.x, s.tangent.z);
    dummy.position.copy(s.position);
    dummy.position.y -= 12.2;
    dummy.rotation.set(0, archYaw + Math.PI * 0.5, 0);
    dummy.scale.set(1.18, 1.0, 2.4);
    dummy.updateMatrix();
    archInst.setMatrixAt(i, dummy.matrix);
  }
  pierInst.instanceMatrix.needsUpdate = true;
  archInst.instanceMatrix.needsUpdate = true;
  group.add(pierInst, archInst);

  // Decorative brass streetlamps flanking the viaduct
  const lampCount = 34;
  const lampLights: THREE.MeshBasicMaterial[] = [];
  const lampPoleMat = new THREE.MeshStandardMaterial({
    color: '#2c3d3b',
    metalness: 0.72,
    roughness: 0.35,
  });
  const poleGeo = new THREE.CylinderGeometry(0.065, 0.11, 3.6, 8);
  const capGeo = new THREE.ConeGeometry(0.32, 0.25, 6);
  const bulbGeo = new THREE.SphereGeometry(0.18, 10, 10);
  const poleInst = new THREE.InstancedMesh(poleGeo, lampPoleMat, lampCount);
  const capInst = new THREE.InstancedMesh(capGeo, railMat, lampCount);
  poleInst.castShadow = true;

  const sharedBulbMat = new THREE.MeshBasicMaterial({ color: '#ffdf9e' });
  lampLights.push(sharedBulbMat);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, sharedBulbMat, lampCount);

  for (let i = 0; i < lampCount; i++) {
    const u = i / lampCount;
    const side = i % 2 === 0 ? -1 : 1;
    // Mount streetlamp posts OUTSIDE the brass handrail on the outer parapet ledge!
    sample(u, side * (deckHalf + parapetW + 0.14), s);
    dummy.position.copy(s.position).addScaledVector(upVec, parapetH + 1.8);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.y += 1.98;
    dummy.updateMatrix();
    capInst.setMatrixAt(i, dummy.matrix);

    dummy.position.y -= 0.2;
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  group.add(poleInst, capInst, bulbInst);

  // 4 Grand Timber & Brass Torii Sky-Arches with hanging glowing lanterns & emblem banners
  const bannerMaterials: THREE.MeshStandardMaterial[] = [];
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    color: '#c25740',
    roughness: 0.65,
    metalness: 0.08,
  });
  const lanternMat = new THREE.MeshBasicMaterial({ color: '#ffcf7a' });
  lampLights.push(lanternMat);

  for (let i = 0; i < 4; i++) {
    const u = i * 0.25 + 0.04;
    sample(u, 0, s);
    const arch = new THREE.Group();
    arch.position.copy(s.position);
    mat4.lookAt(s.position, s.position.clone().add(s.tangent), WORLD_UP);
    arch.quaternion.setFromRotationMatrix(mat4);

    const postGeo = new THREE.CylinderGeometry(0.24, 0.3, 7.6, 12);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(side * (deckHalf + 0.2), 3.8, 0);
      post.castShadow = true;
      arch.add(post);

      // Brass plinth base
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.7, 10), railMat);
      plinth.position.set(side * (deckHalf + 0.2), 0.35, 0);
      arch.add(plinth);
    }

    // Double curved top beams
    const beamMain = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 2.8, 0.56, 0.62), woodMat);
    beamMain.position.set(0, 7.3, 0);
    beamMain.castShadow = true;
    arch.add(beamMain);

    const beamSub = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 1.4, 0.34, 0.42), railMat);
    beamSub.position.set(0, 6.25, 0);
    arch.add(beamSub);

    // Center circular emblem medallion hung cleanly inside the arch frame!
    const bannerMat = new THREE.MeshStandardMaterial({
      map: textures.emblemFallback,
      roughness: 0.38,
      metalness: 0.22,
    });
    bannerMaterials.push(bannerMat);
    const plaque = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.14, 32), bannerMat);
    plaque.rotation.x = Math.PI * 0.5;
    plaque.position.set(0, 5.18, 0.0);
    arch.add(plaque);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.075, 10, 32), railMat);
    rim.position.set(0, 5.18, 0.0);
    arch.add(rim);

    // Brass suspension hangers from lower crossbeam to plaque
    for (const hx of [-0.45, 0.45]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), railMat);
      rod.position.set(hx, 6.02, 0);
      arch.add(rod);
    }

    // Hanging lanterns with clearly visible brass cords
    for (const side of [-1, 1]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.95, 6), railMat);
      cord.position.set(side * 2.15, 5.78, 0);
      arch.add(cord);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), lanternMat);
      l.scale.set(1, 1.32, 1);
      l.position.set(side * 2.15, 5.15, 0);
      arch.add(l);
      const capL = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.12, 8), lampPoleMat);
      capL.position.set(side * 2.15, 5.48, 0);
      arch.add(capL);
    }

    group.add(arch);
  }

  return {
    curve,
    length,
    roadWidth,
    group,
    lampLights,
    bannerMaterials,
    sample,
  };
}
