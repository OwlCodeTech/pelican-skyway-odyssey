import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';
import type { SkywayTrack } from './track';
import {
  createBoostRingMaterial,
  createCloudSeaMaterial,
  createSkyDomeMaterial,
  createWaterfallMaterial,
} from './shaders';
import type { WeatherId } from './types';

export interface CollectibleFish {
  u: number;
  lane: number;
  mesh: THREE.Group;
  collected: boolean;
  respawnTimer: number;
  phase: number;
}

export interface BoostRing {
  u: number;
  lane: number;
  mesh: THREE.Mesh;
  cooldown: number;
}

interface BirdAgent {
  group: THREE.Group;
  leftW: THREE.Mesh;
  rightW: THREE.Mesh;
  orbitRadius: number;
  orbitSpeed: number;
  orbitAngle: number;
  baseHeight: number;
  flapSpeed: number;
  scatterBoost: number;
}

export interface SkywayWorld {
  skyMat: THREE.ShaderMaterial;
  cloudMat: THREE.ShaderMaterial;
  beaconGroup: THREE.Group;
  windmills: THREE.Group[];
  balloons: { group: THREE.Group; baseY: number; phase: number; speed: number }[];
  fishList: CollectibleFish[];
  boostRings: BoostRing[];
  weatherParticles: THREE.Points;
  boostTrailPoints: THREE.Points;
  scatterBirds: () => void;
  setWeather: (w: WeatherId) => void;
  emitBoostTrail: (pos: THREE.Vector3, backDir: THREE.Vector3) => void;
  update: (dt: number, elapsed: number, playerPos: THREE.Vector3, speedMs: number) => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSkywayWorld(
  scene: THREE.Scene,
  track: SkywayTrack,
  textures: ProceduralTexturePack
): SkywayWorld {
  const rand = mulberry32(7731);

  // 1. Dynamic Atmospheric Sky Dome (with Rayleigh/Mie, stars, aurora!)
  const skyMat = createSkyDomeMaterial();
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 32), skyMat);
  scene.add(skyDome);

  // 2. Billowing Golden Cloud Sea far below the sky-viaduct
  const cloudMat = createCloudSeaMaterial();
  const cloudGeo = new THREE.PlaneGeometry(980, 980, 128, 128);
  cloudGeo.rotateX(-Math.PI * 0.5);
  const cloudSea = new THREE.Mesh(cloudGeo, cloudMat);
  cloudSea.position.y = -18;
  scene.add(cloudSea);

  // Distant floating rocky silhouettes encircling the horizon
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#806d5a',
    bumpMap: textures.stoneBump,
    bumpScale: 0.25,
    roughness: 0.94,
    flatShading: true,
  });
  const grassMat = new THREE.MeshStandardMaterial({
    map: textures.grassAlbedo,
    roughness: 0.88,
  });
  const creamWallMat = new THREE.MeshStandardMaterial({
    color: '#f3e7d1',
    roughness: 0.78,
  });
  const roofRedMat = new THREE.MeshStandardMaterial({
    color: '#b84b3e',
    roughness: 0.65,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d4a652',
    metalness: 0.75,
    roughness: 0.3,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    roughness: 0.75,
  });
  const sailMat = new THREE.MeshStandardMaterial({
    color: '#fbf0dc',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const waterfallMat = createWaterfallMaterial();

  const windmills: THREE.Group[] = [];

  function buildFloatingIsland(
    pos: THREE.Vector3,
    radius: number,
    depth: number,
    hasWindmill: boolean,
    hasWaterfall: boolean,
    hasCherry: boolean
  ): THREE.Group {
    const isl = new THREE.Group();
    isl.position.copy(pos);

    // Sculpted inverted rocky stalactite underside
    const rockGeo = new THREE.ConeGeometry(radius, depth, 10, 4);
    rockGeo.rotateX(Math.PI);
    const rp = rockGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rp.count; i++) {
      const y = rp.getY(i);
      const frac = Math.abs(y) / depth;
      if (frac > 0.05 && frac < 0.95) {
        const j = 0.76 + rand() * 0.44;
        rp.setX(i, rp.getX(i) * j);
        rp.setZ(i, rp.getZ(i) * j);
      }
    }
    rockGeo.computeVertexNormals();
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.y = -depth * 0.5;
    rock.receiveShadow = true;
    rock.castShadow = true;
    isl.add(rock);

    // Grassy rounded plateau crown
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.02, radius * 0.96, 1.8, 12), grassMat);
    cap.position.y = 0.6;
    cap.receiveShadow = true;
    isl.add(cap);

    // Charming cherry blossom or coastal pine trees on plateau
    const treeCount = Math.floor(3 + radius * 0.35);
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 2.5, 6);
    const crownGeo = new THREE.DodecahedronGeometry(1.75, 1);
    const pinkCols = ['#f7b2c4', '#ffd0dc', '#ea8ca8'];
    const greenCols = ['#3c7a52', '#4c8e58', '#2f6544'];
    for (let t = 0; t < treeCount; t++) {
      const a = (t / treeCount) * Math.PI * 2 + rand() * 0.4;
      const dist = (0.35 + rand() * 0.48) * radius;
      const tx = Math.cos(a) * dist;
      const tz = Math.sin(a) * dist;
      if (hasWindmill && Math.hypot(tx, tz) < 4.5) continue;
      const trunk = new THREE.Mesh(trunkGeo, woodMat);
      trunk.position.set(tx, 2.3, tz);
      trunk.castShadow = true;
      isl.add(trunk);

      const usePink = hasCherry && rand() > 0.35;
      const palette = usePink ? pinkCols : greenCols;
      const fol = new THREE.Mesh(
        crownGeo,
        new THREE.MeshStandardMaterial({
          color: palette[Math.floor(rand() * palette.length)],
          roughness: 0.78,
          flatShading: true,
        })
      );
      const sc = 0.78 + rand() * 0.75;
      fol.scale.set(sc * 1.15, sc * 0.85, sc * 1.1);
      fol.position.set(tx, 4.1 + rand() * 0.8, tz);
      fol.castShadow = true;
      isl.add(fol);
    }

    // Studio-Ghibli windmill tower with spinning timber & canvas sails!
    if (hasWindmill) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.9, 8.2, 10), creamWallMat);
      tower.position.y = 5.4;
      tower.castShadow = true;
      tower.receiveShadow = true;
      isl.add(tower);

      const dome = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.8, 10), roofRedMat);
      dome.position.y = 10.7;
      dome.castShadow = true;
      isl.add(dome);

      const rotor = new THREE.Group();
      rotor.position.set(0, 8.4, 2.45);
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), brassMat);
      rotor.add(hub);
      for (let b = 0; b < 4; b++) {
        const arm = new THREE.Group();
        arm.rotation.z = (b * Math.PI) / 2;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.2, 0.16), woodMat);
        spar.position.y = 3.1;
        arm.add(spar);
        const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 4.8), sailMat);
        sail.position.set(0.75, 3.6, 0.08);
        sail.rotation.y = 0.18;
        arm.add(sail);
        rotor.add(arm);
      }
      isl.lookAt(0, pos.y, 0);
      isl.add(rotor);
      windmills.push(rotor);
    }

    // Cascading mist waterfall pouring off the island rim into the cloud sea!
    if (hasWaterfall) {
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 42), waterfallMat);
      wf.position.set(0, -19.5, radius * 0.98);
      isl.add(wf);
    }

    scene.add(isl);
    return isl;
  }

  // Hero floating archipelago islands positioned outside the viaduct spline
  buildFloatingIsland(new THREE.Vector3(-42, 22, -32), 16, 30, true, true, true);
  buildFloatingIsland(new THREE.Vector3(44, 18, -26), 14, 26, true, false, true);
  buildFloatingIsland(new THREE.Vector3(-34, 14, 34), 12, 24, false, true, true);
  buildFloatingIsland(new THREE.Vector3(38, 25, 36), 11, 22, true, false, false);
  buildFloatingIsland(new THREE.Vector3(-138, 30, -88), 24, 42, true, true, true);
  buildFloatingIsland(new THREE.Vector3(145, 28, -96), 22, 38, false, true, true);
  buildFloatingIsland(new THREE.Vector3(-155, 22, 84), 20, 36, false, false, true);
  buildFloatingIsland(new THREE.Vector3(148, 24, 72), 19, 34, true, false, true);
  buildFloatingIsland(new THREE.Vector3(0, 12, -162), 26, 48, false, true, true);

  // 3. Grand Observatory Lighthouse Spire (centered hero landmark visible across the entire 360° loop!)
  const lhIsland = buildFloatingIsland(new THREE.Vector3(-4, 18, -8), 19, 40, false, true, true);
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.4, 29, 14), creamWallMat);
  lhBase.position.y = 15.5;
  lhBase.castShadow = true;
  lhIsland.add(lhBase);

  const stripeMat = new THREE.MeshStandardMaterial({ color: '#c44b3c', roughness: 0.65 });
  for (const sy of [12, 22]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(4.6 - sy * 0.04, 4.85 - sy * 0.04, 3.2, 14), stripeMat);
    band.position.y = sy;
    lhIsland.add(band);
  }
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(3.1, 3.3, 4.2, 12),
    new THREE.MeshBasicMaterial({ color: '#ffe39c' })
  );
  lanternRoom.position.y = 31.5;
  lhIsland.add(lanternRoom);
  const lhRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 5.0, 12), roofRedMat);
  lhRoof.position.y = 36.0;
  lhIsland.add(lhRoof);

  // Sweeping Lighthouse Volumetric Light Beams!
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 31.5, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#ffe49e',
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const dir of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(16, 110, 16, 1, true), beamMat);
    beam.rotation.z = dir * Math.PI * 0.5;
    beam.position.x = dir * 55;
    beaconGroup.add(beam);
  }
  lhIsland.add(beaconGroup);

  // 4. Drifting Vintage Hot-Air Balloons
  const balloons: SkywayWorld['balloons'] = [];
  const balloonPositions = [
    new THREE.Vector3(-82, 54, -120),
    new THREE.Vector3(78, 62, -135),
    new THREE.Vector3(-124, 48, 12),
    new THREE.Vector3(122, 50, 28),
    new THREE.Vector3(24, 68, 118),
    new THREE.Vector3(-42, 58, 132),
  ];
  balloonPositions.forEach((bp, i) => {
    const bg = new THREE.Group();
    bg.position.copy(bp);
    const tex = i % 2 === 0 ? textures.balloonStripeA : textures.balloonStripeB;
    const env = new THREE.Mesh(
      new THREE.SphereGeometry(5.6, 20, 16),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65 })
    );
    env.scale.set(1, 1.18, 1);
    bg.add(env);
    const skirt = new THREE.Mesh(
      new THREE.ConeGeometry(3.2, 4.4, 14),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65 })
    );
    skirt.rotation.x = Math.PI;
    skirt.position.y = -4.6;
    bg.add(skirt);
    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.6, 2.1),
      new THREE.MeshStandardMaterial({ map: textures.wickerAlbedo, roughness: 0.85 })
    );
    basket.position.y = -9.2;
    bg.add(basket);
    const burner = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ffbd5c' })
    );
    burner.position.y = -7.2;
    bg.add(burner);
    const scale = 0.72 + (i % 3) * 0.25;
    bg.scale.setScalar(scale);
    scene.add(bg);
    balloons.push({ group: bg, baseY: bp.y, phase: i * 1.4, speed: 0.45 + rand() * 0.35 });
  });

  // 5. Orbiting Flapping Seabirds (scatter when the bicycle bell rings!)
  const birds: BirdAgent[] = [];
  const birdMat = new THREE.MeshStandardMaterial({ color: '#fbf7ee', roughness: 0.6, side: THREE.DoubleSide });
  const wingGeo = new THREE.BoxGeometry(0.72, 0.05, 0.28);
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), birdMat);
    body.scale.set(0.65, 0.55, 1.8);
    g.add(body);
    const lw = new THREE.Mesh(wingGeo, birdMat);
    lw.position.x = 0.36;
    const rw = new THREE.Mesh(wingGeo, birdMat);
    rw.position.x = -0.36;
    g.add(lw, rw);
    scene.add(g);
    birds.push({
      group: g,
      leftW: lw,
      rightW: rw,
      orbitRadius: 48 + rand() * 92,
      orbitSpeed: (rand() > 0.5 ? 1 : -1) * (0.08 + rand() * 0.1),
      orbitAngle: rand() * Math.PI * 2,
      baseHeight: 34 + rand() * 24,
      flapSpeed: 5.5 + rand() * 3.5,
      scatterBoost: 0,
    });
  }

  // 6. Collectible Golden Sky-Fish floating over the 3 viaduct lanes!
  const fishList: CollectibleFish[] = [];
  const fishGoldMat = new THREE.MeshStandardMaterial({
    color: '#ffd052',
    emissive: '#e08914',
    emissiveIntensity: 0.65,
    metalness: 0.65,
    roughness: 0.2,
  });
  const fishRingMat = new THREE.MeshBasicMaterial({
    color: '#fff0a8',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const fishCount = 24;
  for (let i = 0; i < fishCount; i++) {
    const u = (i / fishCount + 0.03) % 1;
    const lane = [-1.75, 0, 1.75][i % 3];
    const samp = track.sample(u, lane);
    const fg = new THREE.Group();
    fg.position.copy(samp.position).add(new THREE.Vector3(0, 1.35, 0));

    const fBody = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), fishGoldMat);
    fBody.scale.set(0.55, 0.78, 1.55);
    fg.add(fBody);
    const fTail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 4), fishGoldMat);
    fTail.rotation.x = -Math.PI * 0.5;
    fTail.position.z = -0.5;
    fg.add(fTail);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.035, 8, 24), fishRingMat);
    fg.add(halo);

    scene.add(fg);
    fishList.push({ u, lane, mesh: fg, collected: false, respawnTimer: 0, phase: i * 0.7 });
  }

  // 7. Sunlit Holographic Boost Rings along the track!
  const boostRings: BoostRing[] = [];
  const boostMat = createBoostRingMaterial();
  const boostPositions = [0.14, 0.39, 0.64, 0.89];
  boostPositions.forEach((u, idx) => {
    const lane = idx % 2 === 0 ? 0 : idx === 1 ? -1.4 : 1.4;
    const samp = track.sample(u, lane);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.14, 12, 36), boostMat);
    ring.position.copy(samp.position).add(new THREE.Vector3(0, 1.75, 0));
    ring.lookAt(ring.position.clone().add(samp.tangent));
    scene.add(ring);
    boostRings.push({ u, lane, mesh: ring, cooldown: 0 });
  });

  // 8. Ambient Weather Particle System (Blossoms / Sun Motes / Golden Rain!)
  const weatherCount = 460;
  const wPos = new Float32Array(weatherCount * 3);
  const wVel = new Float32Array(weatherCount * 3);
  for (let i = 0; i < weatherCount; i++) {
    wPos[i * 3 + 0] = (rand() - 0.5) * 90;
    wPos[i * 3 + 1] = rand() * 38 - 6;
    wPos[i * 3 + 2] = (rand() - 0.5) * 90;
    wVel[i * 3 + 0] = (rand() - 0.5) * 1.4;
    wVel[i * 3 + 1] = -0.8 - rand() * 1.6;
    wVel[i * 3 + 2] = (rand() - 0.5) * 1.4;
  }
  const weatherGeo = new THREE.BufferGeometry();
  weatherGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
  const weatherMat = new THREE.PointsMaterial({
    map: textures.petalSprite,
    size: 0.45,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    color: '#ffe8f0',
  });
  const weatherParticles = new THREE.Points(weatherGeo, weatherMat);
  scene.add(weatherParticles);

  // 9. Golden Boost Petal/Sparkle Trail emitted behind rear wheel!
  const trailCount = 90;
  const tPos = new Float32Array(trailCount * 3);
  const tVel = new Float32Array(trailCount * 3);
  const tLife = new Float32Array(trailCount);
  let trailCursor = 0;
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  const trailMat = new THREE.PointsMaterial({
    map: textures.particleGlow,
    size: 0.52,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: '#ffd978',
  });
  const boostTrailPoints = new THREE.Points(trailGeo, trailMat);
  scene.add(boostTrailPoints);

  let currentWeather: WeatherId = 'blossom';

  function setWeather(w: WeatherId): void {
    currentWeather = w;
    if (w === 'clear') {
      weatherMat.map = textures.particleGlow;
      weatherMat.size = 0.28;
      weatherMat.opacity = 0.45;
      weatherMat.color.set('#fff1c7');
    } else if (w === 'blossom') {
      weatherMat.map = textures.petalSprite;
      weatherMat.size = 0.52;
      weatherMat.opacity = 0.92;
      weatherMat.color.set('#ffdbe7');
    } else {
      weatherMat.map = textures.particleGlow;
      weatherMat.size = 0.22;
      weatherMat.opacity = 0.72;
      weatherMat.color.set('#b8e6ff');
    }
    weatherMat.needsUpdate = true;
  }
  setWeather('blossom');

  function emitBoostTrail(pos: THREE.Vector3, backDir: THREE.Vector3): void {
    for (let k = 0; k < 2; k++) {
      const idx = trailCursor % trailCount;
      trailCursor++;
      tPos[idx * 3 + 0] = pos.x + (Math.random() - 0.5) * 0.35;
      tPos[idx * 3 + 1] = pos.y + 0.1 + Math.random() * 0.35;
      tPos[idx * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.35;
      tVel[idx * 3 + 0] = backDir.x * 2.5 + (Math.random() - 0.5) * 1.4;
      tVel[idx * 3 + 1] = 0.8 + Math.random() * 1.6;
      tVel[idx * 3 + 2] = backDir.z * 2.5 + (Math.random() - 0.5) * 1.4;
      tLife[idx] = 1.0;
    }
  }

  function update(dt: number, elapsed: number, playerPos: THREE.Vector3, speedMs: number): void {
    skyMat.uniforms.uTime.value = elapsed;
    cloudMat.uniforms.uTime.value = elapsed;
    boostMat.uniforms.uTime.value = elapsed;
    waterfallMat.uniforms.uTime.value = elapsed;

    // Spin windmills smoothly
    for (let i = 0; i < windmills.length; i++) {
      windmills[i].rotation.z = elapsed * (0.45 + (i % 3) * 0.12);
    }

    // Rotate lighthouse beacon sweep
    beaconGroup.rotation.y = elapsed * 0.28;

    // Gently bob hot-air balloons
    for (const b of balloons) {
      b.group.position.y = b.baseY + Math.sin(elapsed * b.speed + b.phase) * 2.4;
      b.group.rotation.y = Math.sin(elapsed * 0.18 + b.phase) * 0.2;
    }

    // Animate orbiting seabirds
    for (const bird of birds) {
      bird.scatterBoost = Math.max(0, bird.scatterBoost - dt * 1.4);
      bird.orbitAngle += bird.orbitSpeed * (1 + bird.scatterBoost * 2.5) * dt;
      const r = bird.orbitRadius + bird.scatterBoost * 18;
      const x = Math.cos(bird.orbitAngle) * r;
      const z = Math.sin(bird.orbitAngle) * r;
      const y = bird.baseHeight + Math.sin(elapsed * 0.7 + bird.orbitAngle * 2) * 3.0 + bird.scatterBoost * 9.0;
      const nx = Math.cos(bird.orbitAngle + (bird.orbitSpeed > 0 ? 0.05 : -0.05)) * r;
      const nz = Math.sin(bird.orbitAngle + (bird.orbitSpeed > 0 ? 0.05 : -0.05)) * r;
      bird.group.position.set(x, y, z);
      bird.group.lookAt(nx, y, nz);
      const flap = Math.sin(elapsed * bird.flapSpeed * (1 + bird.scatterBoost) + bird.orbitAngle * 3) * 0.45;
      bird.leftW.rotation.z = flap;
      bird.rightW.rotation.z = -flap;
    }

    // Animate floating golden sky-fish & respawns
    for (const f of fishList) {
      if (f.collected) {
        f.respawnTimer -= dt;
        if (f.respawnTimer <= 0) {
          f.collected = false;
          f.mesh.visible = true;
        }
      } else {
        f.mesh.rotation.y = elapsed * 2.1 + f.phase;
        const samp = track.sample(f.u, f.lane);
        f.mesh.position.y = samp.position.y + 1.32 + Math.sin(elapsed * 2.8 + f.phase) * 0.24;
      }
    }

    // Cool down boost rings
    for (const br of boostRings) {
      if (br.cooldown > 0) br.cooldown -= dt;
      br.mesh.rotation.z += dt * 0.9;
    }

    // Keep weather particle volume centered around the rider!
    weatherParticles.position.set(playerPos.x, playerPos.y, playerPos.z);
    const wpAttr = weatherGeo.attributes.position as THREE.BufferAttribute;
    const arr = wpAttr.array as Float32Array;
    const fallMult = currentWeather === 'rain' ? 11.0 : currentWeather === 'blossom' ? 1.5 : 0.45;
    for (let i = 0; i < weatherCount; i++) {
      let px = arr[i * 3 + 0] + (wVel[i * 3 + 0] + Math.sin(elapsed + i) * 0.6) * dt;
      let py = arr[i * 3 + 1] + wVel[i * 3 + 1] * fallMult * dt;
      let pz = arr[i * 3 + 2] + (wVel[i * 3 + 2] + speedMs * 0.03) * dt;
      if (py < -12) py = 26;
      if (px > 45) px = -45;
      if (px < -45) px = 45;
      if (pz > 45) pz = -45;
      if (pz < -45) pz = 45;
      arr[i * 3 + 0] = px;
      arr[i * 3 + 1] = py;
      arr[i * 3 + 2] = pz;
    }
    wpAttr.needsUpdate = true;

    // Update boost trail sparks
    const tpAttr = trailGeo.attributes.position as THREE.BufferAttribute;
    const tArr = tpAttr.array as Float32Array;
    for (let i = 0; i < trailCount; i++) {
      if (tLife[i] > 0) {
        tLife[i] -= dt * 1.45;
        tArr[i * 3 + 0] += tVel[i * 3 + 0] * dt;
        tArr[i * 3 + 1] += tVel[i * 3 + 1] * dt;
        tArr[i * 3 + 2] += tVel[i * 3 + 2] * dt;
      } else {
        tArr[i * 3 + 1] = -999;
      }
    }
    tpAttr.needsUpdate = true;
  }

  return {
    skyMat,
    cloudMat,
    beaconGroup,
    windmills,
    balloons,
    fishList,
    boostRings,
    weatherParticles,
    boostTrailPoints,
    scatterBirds: () => {
      for (const b of birds) b.scatterBoost = 1.0;
    },
    setWeather,
    emitBoostTrail,
    update,
  };
}
