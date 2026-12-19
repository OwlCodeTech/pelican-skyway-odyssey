import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import './style.css';
import { MOOD_PRESETS, type CameraId, type MoodId, type WeatherId } from './types';
import { createProceduralTextures } from './textures';
import { createSkywayTrack } from './track';
import { createSkywayWorld } from './world';
import { createBicycle } from './bicycle';
import { createPelican } from './pelican';
import { SkywayAudio } from './audio';
import { mountUi } from './ui';

const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;

// 1. High-craft WebGLRenderer with ACESFilmic tone mapping & soft PCF shadows
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true, // Enables crisp Photo Mode PNG capture
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = MOOD_PRESETS.sunrise.exposure;

const scene = new THREE.Scene();
const fog = new THREE.FogExp2(MOOD_PRESETS.sunrise.fogColor, MOOD_PRESETS.sunrise.fogDensity);
scene.fog = fog;

// Procedural HDR studio/sky reflection map for brass & clearcoat paint realism!
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = MOOD_PRESETS.sunrise.envIntensity;

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.25, 1050);
camera.position.set(14, 24, 108);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 2.0;
controls.maxDistance = 32;
controls.maxPolarAngle = Math.PI * 0.49;
controls.enabled = false;

// 2. Post-Processing Bloom Pipeline
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  MOOD_PRESETS.sunrise.bloomStrength,
  0.42,
  0.94
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// 3. Lighting Rig (Sun directional light tracks rider so shadow frustum stays razor sharp!)
const hemiLight = new THREE.HemisphereLight(
  MOOD_PRESETS.sunrise.hemiSky,
  MOOD_PRESETS.sunrise.hemiGround,
  MOOD_PRESETS.sunrise.hemiIntensity
);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(
  MOOD_PRESETS.sunrise.sunColor,
  MOOD_PRESETS.sunrise.sunIntensity
);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 85;
sunLight.shadow.camera.left = -12;
sunLight.shadow.camera.right = 12;
sunLight.shadow.camera.top = 12;
sunLight.shadow.camera.bottom = -12;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.02;
scene.add(sunLight);
scene.add(sunLight.target);

// Subtle cool rim fill separating pelican feathers from sunset backgrounds
const rimLight = new THREE.DirectionalLight('#b9dcff', 0.42);
rimLight.position.set(-20, 14, 18);
scene.add(rimLight);

// 4. Construct World, Track, Bicycle & Pelican
const textures = createProceduralTextures();
const track = createSkywayTrack(textures);
scene.add(track.group);

const world = createSkywayWorld(scene, track, textures);
const bicycle = createBicycle(textures);
const pelican = createPelican(textures);

// Attach rider cleanly onto bike leanGroup (NOT root!) so bike + pelican lean together into curves
bicycle.leanGroup.add(pelican.root);
scene.add(bicycle.root);
// World-space Verlet ribbons must be attached directly to scene to avoid double transform!
scene.add(bicycle.pennantMesh);
scene.add(pelican.scarfMesh);

// Load AI-generated Art Deco brass enamel emblem texture onto headbadge & Torii arch medallions!
const texLoader = new THREE.TextureLoader();
texLoader.load(
  './assets/emblem.jpg',
  (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    bicycle.headbadgeMat.map = tex;
    bicycle.headbadgeMat.needsUpdate = true;
    for (const bm of track.bannerMaterials) {
      bm.map = tex;
      bm.needsUpdate = true;
    }
  },
  undefined,
  () => {
    // Keep procedural fallback emblem if asset unavailable
  }
);

// 5. Simulation State
const audio = new SkywayAudio();

let trackU = 0.02;
let laneOffset = 0;
let laneVel = 0;
let targetSpeedKmh = 28;
let currentSpeedMs = 7.8;
let crankAngle = 0;
let steerAngle = 0;
let bikeLean = 0;

let jumpY = 0;
let jumpVel = 0;
let isAirborne = false;

let boostCharge = 1.0;
let boostHolding = false;
let boostRingTimer = 0;
let isBoosting = false;

let bellPulseT = 0;
let fishCount = 0;
let combo = 1;
let comboTimer = 0;
let laps = 1;
let prevU = trackU;
let distanceM = 0;

let autoPilot = true;
let cameraMode: CameraId = 'director';
let moodId: MoodId = 'sunrise';
let weatherId: WeatherId = 'blossom';
let photoMode = false;
let directorTimer = 0;
let directorIndex = 0;
let started = false;

// Smooth mood interpolation targets
const curTop = new THREE.Color(MOOD_PRESETS.sunrise.skyTop);
const curMid = new THREE.Color(MOOD_PRESETS.sunrise.skyMid);
const curHor = new THREE.Color(MOOD_PRESETS.sunrise.skyHorizon);
const curSunCol = new THREE.Color(MOOD_PRESETS.sunrise.sunColor);
const curCloudLit = new THREE.Color(MOOD_PRESETS.sunrise.cloudLit);
const curCloudShade = new THREE.Color(MOOD_PRESETS.sunrise.cloudShade);
const curCloudRim = new THREE.Color(MOOD_PRESETS.sunrise.cloudRim);
const curFogCol = new THREE.Color(MOOD_PRESETS.sunrise.fogColor);
const curSunDir = new THREE.Vector3(...MOOD_PRESETS.sunrise.sunDir).normalize();
const curHemiSky = new THREE.Color(MOOD_PRESETS.sunrise.hemiSky);
const curHemiGround = new THREE.Color(MOOD_PRESETS.sunrise.hemiGround);

// Input state
const keys = {
  left: false,
  right: false,
  up: false,
  down: false,
  shift: false,
};
let touchSteerDir = 0;

function ringBell(): void {
  audio.unlock();
  audio.playBell();
  bellPulseT = 0.001;
  world.scatterBirds();
  ui.showToast('叮铃铃！海鸟飞起来啦', true);
}

function squawk(): void {
  audio.unlock();
  audio.playSquawk();
  pelican.triggerSquawk();
}

function triggerJump(): void {
  audio.unlock();
  if (!isAirborne) {
    isAirborne = true;
    jumpVel = 6.2;
    audio.playJump();
    pelican.impulseJiggle(-0.65);
  }
}

function capturePhoto(): void {
  const prevPhoto = photoMode;
  ui.setPhotoMode(true);
  photoMode = true;
  composer.render();
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `pelican-skyway-${Date.now()}.png`;
  a.click();
  ui.showToast('已保存高清快照！按 Esc 退出摄影模式');
  if (!prevPhoto) {
    // Stay in photo mode so user can admire cleanly, with Exit button visible
  }
}

function resetRide(): void {
  trackU = 0.02;
  laneOffset = 0;
  laneVel = 0;
  jumpY = 0;
  jumpVel = 0;
  isAirborne = false;
  boostCharge = 1.0;
  distanceM = 0;
  laps = 1;
  const s = track.sample(trackU, 0);
  const backDir = s.tangent.clone().multiplyScalar(-1);
  pelican.scarf.reset(s.position.clone().add(new THREE.Vector3(0, 1.4, 0)), backDir);
  bicycle.pennant.reset(s.position.clone().add(new THREE.Vector3(0, 1.38, 0)), backDir);
  ui.showToast('已回到起点天桥');
}

const ui = mountUi({
  onStart: () => {
    started = true;
    audio.unlock();
    audio.playVoice('start', 0);
    ui.hideSplash();
    ui.showToast('欢迎起飞！A/D 转向 · Space 跃起 · Shift 冲刺');
  },
  onCamera: (cam) => {
    cameraMode = cam;
    controls.enabled = cam === 'orbit';
    if (cam === 'orbit') {
      controls.target.copy(bicycle.root.position).add(new THREE.Vector3(0, 1.15, 0));
      controls.update();
    }
    directorTimer = 0;
  },
  onMood: (m) => {
    moodId = m;
    ui.showToast(`切换天色：${MOOD_PRESETS[m].label}`);
  },
  onWeather: (w) => {
    weatherId = w;
    world.setWeather(w);
  },
  onSpeed: (kmh) => {
    targetSpeedKmh = kmh;
  },
  onToggleAuto: () => {
    autoPilot = !autoPilot;
    ui.showToast(autoPilot ? '已开启自动巡航' : '已切换手动骑行');
  },
  onToggleMute: () => {
    audio.unlock();
    audio.setMuted(!audio.muted);
  },
  onToggleVoice: () => {
    audio.voiceEnabled = !audio.voiceEnabled;
  },
  onMusicVol: (v) => audio.setMusicVolume(v),
  onSfxVol: (v) => audio.setSfxVolume(v),
  onBell: ringBell,
  onSquawk: squawk,
  onJump: triggerJump,
  onBoost: (active) => {
    audio.unlock();
    boostHolding = active;
    if (active && boostCharge > 0.15) {
      audio.playBoost();
      audio.playVoice('boost', 9000);
    }
  },
  onSteerInput: (dir) => {
    touchSteerDir = dir;
    if (dir !== 0) autoPilot = false;
  },
  onPhoto: capturePhoto,
  onReset: resetRide,
});

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (e.repeat && ['Space', 'KeyB', 'KeyQ', 'KeyP', 'KeyM'].includes(e.code)) return;
  switch (e.code) {
    case 'KeyA':
    case 'ArrowLeft':
      keys.left = true;
      if (started) autoPilot = false;
      break;
    case 'KeyD':
    case 'ArrowRight':
      keys.right = true;
      if (started) autoPilot = false;
      break;
    case 'KeyW':
    case 'ArrowUp':
      keys.up = true;
      break;
    case 'KeyS':
    case 'ArrowDown':
      keys.down = true;
      break;
    case 'ShiftLeft':
    case 'ShiftRight':
      keys.shift = true;
      if (started && boostCharge > 0.15) {
        audio.unlock();
        audio.playBoost();
      }
      break;
    case 'Space':
      if (started) {
        e.preventDefault();
        triggerJump();
      }
      break;
    case 'KeyB':
      if (started) ringBell();
      break;
    case 'KeyQ':
      if (started) squawk();
      break;
    case 'KeyM':
      audio.unlock();
      audio.setMuted(!audio.muted);
      break;
    case 'KeyP':
      if (started) capturePhoto();
      break;
    case 'Escape':
      photoMode = false;
      ui.setPhotoMode(false);
      break;
    case 'Digit1':
      cameraMode = 'director';
      controls.enabled = false;
      break;
    case 'Digit2':
      cameraMode = 'chase';
      controls.enabled = false;
      break;
    case 'Digit3':
      cameraMode = 'side';
      controls.enabled = false;
      break;
    case 'Digit4':
      cameraMode = 'wingtip';
      controls.enabled = false;
      break;
    case 'Digit5':
      cameraMode = 'cockpit';
      controls.enabled = false;
      break;
    case 'Digit6':
      cameraMode = 'orbit';
      controls.enabled = true;
      controls.target.copy(bicycle.root.position).add(new THREE.Vector3(0, 1.15, 0));
      break;
  }
});

window.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyA':
    case 'ArrowLeft':
      keys.left = false;
      break;
    case 'KeyD':
    case 'ArrowRight':
      keys.right = false;
      break;
    case 'KeyW':
    case 'ArrowUp':
      keys.up = false;
      break;
    case 'KeyS':
    case 'ArrowDown':
      keys.down = false;
      break;
    case 'ShiftLeft':
    case 'ShiftRight':
      keys.shift = false;
      break;
  }
});

// Resize & WebGL context loss resilience
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.resolution.set(w, h);
});

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  ui.showToast('WebGL 上下文暂停，正在等待恢复…');
});

// Expose a clean debug hook so automated QA can switch cameras/moods cleanly if desired
(window as unknown as { __pelicanApp?: Record<string, unknown> }).__pelicanApp = {
  setCamera: (c: CameraId) => {
    cameraMode = c;
    controls.enabled = c === 'orbit';
    directorTimer = 0;
  },
  setMood: (m: MoodId) => {
    moodId = m;
  },
  setWeather: (w: WeatherId) => {
    weatherId = w;
    world.setWeather(w);
  },
  start: () => {
    started = true;
    ui.hideSplash();
  },
  triggerBell: ringBell,
  triggerSquawk: squawk,
  triggerJump,
  getStats: () => ({ trackU, laneOffset, speedKmh: currentSpeedMs * 3.6, fishCount, moodId, cameraMode }),
};

// Reusable scratch vectors (zero per-frame GC churn!)
const _sample = track.sample(0);
const _lookMat = new THREE.Matrix4();
const _targetQuat = new THREE.Quaternion();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _camSmoothedLook = new THREE.Vector3();
const _windWorld = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _rearWorld = new THREE.Vector3();
const _backDir = new THREE.Vector3();
const _tmpSunPos = new THREE.Vector3();
const _tmpMoodSun = new THREE.Vector3();
const _tmpColor = new THREE.Color();

const directorAngles = [
  { name: '英雄前侧', offset: [2.25, 1.65, 3.65], look: [0, 1.22, 0.12], fov: 48 },
  { name: '逆运动学侧写', offset: [2.62, 1.22, 0.15], look: [0, 0.96, 0.02], fov: 54 },
  { name: '云海追随', offset: [-1.8, 2.55, -5.6], look: [0, 1.35, 3.8], fov: 54 },
  { name: '高空航拍', offset: [11.5, 7.6, -9.5], look: [0, 1.4, 4.0], fov: 48 },
];

// Prime initial rider transform & ribbons so frame 1 looks flawless!
{
  const s0 = track.sample(trackU, 0);
  bicycle.root.position.copy(s0.position);
  _lookMat.lookAt(s0.position.clone().add(s0.tangent), s0.position, _worldUp);
  bicycle.root.quaternion.setFromRotationMatrix(_lookMat);
  const b0 = s0.tangent.clone().multiplyScalar(-1);
  pelican.scarf.reset(s0.position.clone().add(new THREE.Vector3(0, 1.38, 0)), b0);
  bicycle.pennant.reset(s0.position.clone().add(new THREE.Vector3(0, 1.38, 0)), b0);
  _camSmoothedLook.copy(s0.position).add(new THREE.Vector3(0, 1.3, 0));
}

const clock = new THREE.Clock();
let elapsed = 0;
let hudTick = 0;

function updateMoodBlend(dt: number): void {
  const m = MOOD_PRESETS[moodId];
  const k = Math.min(1, dt * 2.4);

  curTop.lerp(_tmpColor.set(m.skyTop), k);
  curMid.lerp(_tmpColor.set(m.skyMid), k);
  curHor.lerp(_tmpColor.set(m.skyHorizon), k);
  curSunCol.lerp(_tmpColor.set(m.sunColor), k);
  curCloudLit.lerp(_tmpColor.set(m.cloudLit), k);
  curCloudShade.lerp(_tmpColor.set(m.cloudShade), k);
  curCloudRim.lerp(_tmpColor.set(m.cloudRim), k);
  curFogCol.lerp(_tmpColor.set(m.fogColor), k);
  curHemiSky.lerp(_tmpColor.set(m.hemiSky), k);
  curHemiGround.lerp(_tmpColor.set(m.hemiGround), k);
  _tmpMoodSun.set(...m.sunDir).normalize();
  curSunDir.lerp(_tmpMoodSun, k).normalize();

  world.skyMat.uniforms.uTopColor.value.copy(curTop);
  world.skyMat.uniforms.uMidColor.value.copy(curMid);
  world.skyMat.uniforms.uHorizonColor.value.copy(curHor);
  world.skyMat.uniforms.uSunColor.value.copy(curSunCol);
  world.skyMat.uniforms.uSunDir.value.copy(curSunDir);
  world.skyMat.uniforms.uStars.value = THREE.MathUtils.lerp(world.skyMat.uniforms.uStars.value, m.stars, k);
  world.skyMat.uniforms.uAurora.value = THREE.MathUtils.lerp(world.skyMat.uniforms.uAurora.value, m.aurora, k);

  world.cloudMat.uniforms.uLitColor.value.copy(curCloudLit);
  world.cloudMat.uniforms.uShadeColor.value.copy(curCloudShade);
  world.cloudMat.uniforms.uRimColor.value.copy(curCloudRim);
  world.cloudMat.uniforms.uFogColor.value.copy(curFogCol);
  world.cloudMat.uniforms.uSunDir.value.copy(curSunDir);

  fog.color.copy(curFogCol);
  fog.density = THREE.MathUtils.lerp(fog.density, m.fogDensity, k);
  hemiLight.color.copy(curHemiSky);
  hemiLight.groundColor.copy(curHemiGround);
  hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, m.hemiIntensity, k);
  scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity, m.envIntensity, k);
  sunLight.color.copy(curSunCol);
  sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, m.sunIntensity, k);
  renderer.toneMappingExposure = THREE.MathUtils.lerp(renderer.toneMappingExposure, m.exposure, k);
  bloomPass.strength = THREE.MathUtils.lerp(bloomPass.strength, m.bloomStrength, k);

  bicycle.headlampLight.intensity = THREE.MathUtils.lerp(
    bicycle.headlampLight.intensity,
    m.headlampIntensity,
    k
  );
  const coneMat = bicycle.headlampCone.material as THREE.MeshBasicMaterial;
  coneMat.opacity = THREE.MathUtils.lerp(coneMat.opacity, m.headlampConeOpacity, k);
  const lampGlow = 0.72 + m.lampIntensity * 0.25;
  for (const lm of track.lampLights) {
    lm.color.setRGB(1.0 * lampGlow, 0.82 * lampGlow, 0.52 * lampGlow);
  }
}

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  // 1. Speed & Boost physics
  if (keys.up) targetSpeedKmh = Math.min(46, targetSpeedKmh + dt * 16);
  if (keys.down) targetSpeedKmh = Math.max(10, targetSpeedKmh - dt * 18);

  const manualBoost = (keys.shift || boostHolding) && boostCharge > 0.02;
  if (boostRingTimer > 0) boostRingTimer = Math.max(0, boostRingTimer - dt);
  isBoosting = manualBoost || boostRingTimer > 0;

  if (manualBoost) {
    boostCharge = Math.max(0, boostCharge - dt * 0.34);
  } else {
    boostCharge = Math.min(1, boostCharge + dt * 0.14);
  }

  const desiredMs = (targetSpeedKmh / 3.6) * (isBoosting ? 1.48 : 1.0);
  currentSpeedMs = THREE.MathUtils.lerp(currentSpeedMs, desiredMs, dt * 3.5);

  // Advance around closed viaduct spline
  prevU = trackU;
  const du = (currentSpeedMs * dt) / track.length;
  trackU = (trackU + du) % 1;
  distanceM += currentSpeedMs * dt;
  if (trackU < prevU) {
    laps++;
    ui.showToast(`完成第 ${laps - 1} 圈环天航线！`);
  }

  // 2. Steering & Autopilot Lane Weave toward upcoming Sky-Fish!
  const steerInput = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + touchSteerDir;
  if (autoPilot) {
    let targetLane = Math.sin(elapsed * 0.28) * 1.45;
    // Gently steer toward nearest uncollected sky-fish ahead
    let bestDist = 0.06;
    for (const f of world.fishList) {
      if (f.collected) continue;
      let diffU = f.u - trackU;
      if (diffU < 0) diffU += 1;
      if (diffU > 0.004 && diffU < bestDist) {
        bestDist = diffU;
        targetLane = f.lane;
      }
    }
    laneVel = THREE.MathUtils.lerp(laneVel, (targetLane - laneOffset) * 2.2, dt * 4.5);
  } else {
    laneVel = THREE.MathUtils.lerp(laneVel, steerInput * 3.6, dt * 7.5);
  }
  laneOffset = THREE.MathUtils.clamp(laneOffset + laneVel * dt, -2.25, 2.25);

  // 3. Jump Vertical Dynamics
  if (isAirborne) {
    jumpY += jumpVel * dt;
    jumpVel -= 15.8 * dt;
    if (jumpY <= 0) {
      jumpY = 0;
      jumpVel = 0;
      isAirborne = false;
      pelican.impulseJiggle(0.85);
    }
  }

  // 4. Position Bike & Rider on the Viaduct Surface
  track.sample(trackU, laneOffset, _sample);
  bicycle.root.position.copy(_sample.position);
  bicycle.root.position.y += jumpY;

  // Align bicycle +Z forward along track tangent!
  _lookMat.lookAt(
    bicycle.root.position.clone().add(_sample.tangent),
    bicycle.root.position,
    _worldUp
  );
  _targetQuat.setFromRotationMatrix(_lookMat);
  bicycle.root.quaternion.slerp(_targetQuat, Math.min(1, dt * 10));

  // Natural leaning into curves & lane changes (note: bike +Z forward, +X left)
  steerAngle = THREE.MathUtils.lerp(steerAngle, THREE.MathUtils.clamp(-laneVel * 0.08 - _sample.curvature * 1.4, -0.32, 0.32), dt * 9);
  const desiredLean = THREE.MathUtils.clamp(laneVel * 0.055 + _sample.bankAngle * 0.9, -0.24, 0.24);
  bikeLean = THREE.MathUtils.lerp(bikeLean, desiredLean, dt * 8);
  bicycle.leanGroup.rotation.z = bikeLean;
  // Subtle wheelie tilt on jumps!
  bicycle.leanGroup.rotation.x = isAirborne ? THREE.MathUtils.clamp(-jumpVel * 0.035, -0.18, 0.16) : 0;

  // Cadence synchronized cleanly with speed (gear ratio ~3.1x!)
  crankAngle += (currentSpeedMs / (0.36 * 3.1)) * dt;

  // Relative headwind vector for Verlet scarf & pennant
  _backDir.copy(_sample.tangent).multiplyScalar(-1);
  _windWorld.copy(_backDir).multiplyScalar(3.5 + currentSpeedMs * 1.05);
  _windWorld.y += Math.sin(elapsed * 2.1) * 0.9;

  if (bellPulseT > 0) {
    bellPulseT += dt * 1.25;
    if (bellPulseT >= 1) bellPulseT = 0;
  }

  bicycle.update(dt, elapsed, currentSpeedMs, crankAngle, steerAngle, bellPulseT, _windWorld, _worldUp);
  pelican.update(
    dt,
    elapsed,
    crankAngle,
    currentSpeedMs,
    steerAngle,
    isBoosting ? 1 : 0,
    isAirborne ? 1 : 0,
    bicycle.getPedalLocalPos,
    _windWorld,
    _worldUp
  );

  // Boost petal/sparkle trail
  if (isBoosting) {
    _rearWorld.set(0, 0.32, -0.62);
    bicycle.leanGroup.localToWorld(_rearWorld);
    world.emitBoostTrail(_rearWorld, _backDir);
  }

  // 5. Collectible Sky-Fish & Boost Ring Collisions
  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) combo = 1;
  }

  for (const f of world.fishList) {
    if (f.collected) continue;
    const dSq = f.mesh.position.distanceToSquared(bicycle.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
    if (dSq < 2.25) {
      f.collected = true;
      f.mesh.visible = false;
      f.respawnTimer = 18;
      fishCount++;
      combo = comboTimer > 0 ? Math.min(8, combo + 1) : 1;
      comboTimer = 5.0;
      boostCharge = Math.min(1, boostCharge + 0.25);
      pelican.addFishVisual(fishCount);
      audio.playFishCatch(combo);
      audio.playVoice('fish', 9500);
      if (combo >= 2) ui.showToast(`捕获天空飞鱼！连击 x${combo}`);
    }
  }

  for (const br of world.boostRings) {
    if (br.cooldown > 0) continue;
    const dSq = br.mesh.position.distanceToSquared(bicycle.root.position.clone().add(new THREE.Vector3(0, 1.4, 0)));
    if (dSq < 4.5) {
      br.cooldown = 3.5;
      boostRingTimer = 2.6;
      boostCharge = 1.0;
      audio.playBoost();
      pelican.impulseJiggle(-0.6);
      ui.showToast('穿过顺风加速环！全翼展冲刺', true);
    }
  }

  // 6. Keep Shadow Camera Tightly Centered on the Rider
  _tmpSunPos.copy(bicycle.root.position).addScaledVector(curSunDir, 38);
  sunLight.position.copy(_tmpSunPos);
  sunLight.target.position.copy(bicycle.root.position);

  // Update world, sky, clouds, audio wind, and mood blending
  world.update(dt, elapsed, bicycle.root.position, currentSpeedMs);
  updateMoodBlend(dt);
  audio.updateWind(currentSpeedMs, bicycle.root.position.y);

  // 7. Cinematic Camera Director
  let directorLabel = '';
  if (cameraMode === 'orbit') {
    controls.target.lerp(bicycle.root.position.clone().add(new THREE.Vector3(0, 1.15, 0)), Math.min(1, dt * 8));
    controls.update();
  } else {
    let targetOffset = new THREE.Vector3(3.2, 1.95, 4.4);
    let targetLook = new THREE.Vector3(0, 1.25, 0.25);
    let targetFov = 48;

    if (!started) {
      // Gorgeous hero showcase framing right behind the splash curtain!
      const sway = Math.sin(elapsed * 0.24) * 1.1;
      targetOffset.set(3.5 + sway, 1.7, 3.8);
      targetLook.set(0, 1.2, 0.2);
      targetFov = 44;
      directorLabel = '开场巡礼';
    } else if (cameraMode === 'director') {
      directorTimer += dt;
      if (directorTimer > 7.5) {
        directorTimer = 0;
        directorIndex = (directorIndex + 1) % directorAngles.length;
      }
      const preset = directorAngles[directorIndex];
      targetOffset.set(...(preset.offset as [number, number, number]));
      targetLook.set(...(preset.look as [number, number, number]));
      targetFov = preset.fov;
      directorLabel = preset.name;
    } else if (cameraMode === 'chase') {
      targetOffset.set(0.35, 2.45, -5.4 - (isBoosting ? 1.0 : 0));
      targetLook.set(0, 1.35, 4.5);
      targetFov = isBoosting ? 62 : 54;
    } else if (cameraMode === 'side') {
      // Automatically sit on the wider side of the viaduct so neither parapet nor handrail ever occludes!
      const camSide = laneOffset >= 0 ? 1 : -1;
      targetOffset.set(camSide * 2.55, 1.24, 0.12);
      targetLook.set(0, 0.96, 0.04);
      targetFov = 54;
    } else if (cameraMode === 'wingtip') {
      const camSide = laneOffset >= 0 ? 1 : -1;
      targetOffset.set(camSide * 2.05, 1.56, 3.25);
      targetLook.set(0, 1.22, 0.16);
      targetFov = 48;
    } else if (cameraMode === 'cockpit') {
      targetOffset.set(0, 1.72, 0.06);
      targetLook.set(0, 1.48, 8.0);
      targetFov = 68;
    }

    // Transform offset from bike local frame to world space
    _camGoal.copy(targetOffset).applyQuaternion(bicycle.root.quaternion).add(bicycle.root.position);
    _lookGoal.copy(targetLook).applyQuaternion(bicycle.root.quaternion).add(bicycle.root.position);

    const camLerp = cameraMode === 'cockpit' ? 1.0 : Math.min(1, dt * 4.5);
    camera.position.lerp(_camGoal, camLerp);
    _camSmoothedLook.lerp(_lookGoal, cameraMode === 'cockpit' ? 1.0 : Math.min(1, dt * 7.5));
    camera.lookAt(_camSmoothedLook);

    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 4));
    camera.updateProjectionMatrix();
  }

  composer.render();

  // Throttle DOM HUD updates to ~15 Hz so zero main-thread layout thrashing
  hudTick += dt;
  if (hudTick > 0.065) {
    hudTick = 0;
    ui.update({
      speedKmh: currentSpeedMs * 3.6,
      altitudeM: bicycle.root.position.y,
      fishCount,
      combo,
      boostCharge,
      isBoosting,
      autoPilot,
      camera: cameraMode,
      mood: moodId,
      weather: weatherId,
      muted: audio.muted,
      voiceEnabled: audio.voiceEnabled,
      laps,
      distanceM,
      directorLabel,
    });
  }
}

animate();
