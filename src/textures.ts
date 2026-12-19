import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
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

export interface ProceduralTexturePack {
  roadAlbedo: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  wickerAlbedo: THREE.CanvasTexture;
  wickerBump: THREE.CanvasTexture;
  grassAlbedo: THREE.CanvasTexture;
  featherBump: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  petalSprite: THREE.CanvasTexture;
  balloonStripeA: THREE.CanvasTexture;
  balloonStripeB: THREE.CanvasTexture;
  emblemFallback: THREE.CanvasTexture;
}

export function createProceduralTextures(): ProceduralTexturePack {
  // 1. Viaduct Cobblestone Road Deck (U = across width, V = along track)
  const [roadC, roadCtx] = makeCanvas(512, 512);
  const [roadBC, roadBCtx] = makeCanvas(512, 512);
  const randRoad = mulberry32(1042);

  roadCtx.fillStyle = '#5c5851';
  roadCtx.fillRect(0, 0, 512, 512);
  roadBCtx.fillStyle = '#262626';
  roadBCtx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 10;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + 3;
      const y = r * rh + 3;
      const w = cw - 6;
      const h = rh - 6;
      const shade = 152 + Math.floor(randRoad() * 44);
      const warm = Math.floor(randRoad() * 18);
      roadCtx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.55)}, ${shade - 8})`;
      roadCtx.beginPath();
      roadCtx.roundRect(x, y, w, h, 5);
      roadCtx.fill();

      // Subtle bevel highlight
      roadCtx.strokeStyle = `rgba(255, 245, 224, ${0.08 + randRoad() * 0.08})`;
      roadCtx.lineWidth = 1.5;
      roadCtx.stroke();

      const bVal = 175 + Math.floor(randRoad() * 65);
      roadBCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      roadBCtx.beginPath();
      roadBCtx.roundRect(x + 1, y + 1, w - 2, h - 2, 5);
      roadBCtx.fill();
    }
  }

  // Painted golden border stripes and center dashed line
  const drawEdgeTrim = (x: number, w: number) => {
    roadCtx.fillStyle = 'rgba(232, 186, 98, 0.88)';
    roadCtx.fillRect(x, 0, w, 512);
    roadCtx.fillStyle = 'rgba(72, 62, 48, 0.25)';
    roadCtx.fillRect(x + w, 0, 3, 512);
  };
  drawEdgeTrim(18, 12);
  drawEdgeTrim(482, 12);

  // Subtle cream lane dividers for the 3-lane skyway
  for (const laneX of [172, 340]) {
    for (let y = 16; y < 512; y += 64) {
      roadCtx.fillStyle = 'rgba(255, 244, 214, 0.55)';
      roadCtx.beginPath();
      roadCtx.roundRect(laneX - 3, y, 6, 30, 3);
      roadCtx.fill();
    }
  }

  const roadAlbedo = new THREE.CanvasTexture(roadC);
  roadAlbedo.wrapS = THREE.ClampToEdgeWrapping;
  roadAlbedo.wrapT = THREE.RepeatWrapping;
  roadAlbedo.repeat.set(1, 70);
  roadAlbedo.colorSpace = THREE.SRGBColorSpace;
  roadAlbedo.anisotropy = 8;

  const roadBump = new THREE.CanvasTexture(roadBC);
  roadBump.wrapS = THREE.ClampToEdgeWrapping;
  roadBump.wrapT = THREE.RepeatWrapping;
  roadBump.repeat.set(1, 70);

  // 2. Sandstone Viaduct Masonry
  const [stoneC, stoneCtx] = makeCanvas(512, 512);
  const [stoneBC, stoneBCtx] = makeCanvas(512, 512);
  const randStone = mulberry32(2088);

  stoneCtx.fillStyle = '#8b7b66';
  stoneCtx.fillRect(0, 0, 512, 512);
  stoneBCtx.fillStyle = '#303030';
  stoneBCtx.fillRect(0, 0, 512, 512);

  const sRows = 8;
  const sCols = 4;
  const srh = 512 / sRows;
  const scw = 512 / sCols;

  for (let r = 0; r < sRows; r++) {
    const off = (r % 2) * scw * 0.5;
    for (let c = -1; c <= sCols; c++) {
      const x = c * scw + off + 4;
      const y = r * srh + 4;
      const w = scw - 8;
      const h = srh - 8;
      const base = 188 + Math.floor(randStone() * 38);
      stoneCtx.fillStyle = `rgb(${base + 14}, ${base - 4}, ${base - 30})`;
      stoneCtx.beginPath();
      stoneCtx.roundRect(x, y, w, h, 4);
      stoneCtx.fill();

      // Speckled weathering
      for (let s = 0; s < 14; s++) {
        stoneCtx.fillStyle = randStone() > 0.5 ? 'rgba(92,74,52,0.12)' : 'rgba(255,244,222,0.14)';
        stoneCtx.fillRect(x + randStone() * w, y + randStone() * h, 6 + randStone() * 14, 3 + randStone() * 6);
      }
      const bv = 165 + Math.floor(randStone() * 75);
      stoneBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      stoneBCtx.fillRect(x, y, w, h);
    }
  }

  const stoneAlbedo = new THREE.CanvasTexture(stoneC);
  stoneAlbedo.wrapS = THREE.RepeatWrapping;
  stoneAlbedo.wrapT = THREE.RepeatWrapping;
  stoneAlbedo.repeat.set(2, 2);
  stoneAlbedo.colorSpace = THREE.SRGBColorSpace;

  const stoneBump = new THREE.CanvasTexture(stoneBC);
  stoneBump.wrapS = THREE.RepeatWrapping;
  stoneBump.wrapT = THREE.RepeatWrapping;
  stoneBump.repeat.set(2, 2);

  // 3. Warm Cedar Wood
  const [woodC, woodCtx] = makeCanvas(256, 256);
  const randWood = mulberry32(319);
  woodCtx.fillStyle = '#7d4a2a';
  woodCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    const y = i * 4;
    const tone = 90 + Math.floor(randWood() * 48);
    woodCtx.fillStyle = `rgba(${tone + 26}, ${tone - 12}, ${tone - 36}, 0.45)`;
    woodCtx.fillRect(0, y, 256, 2 + randWood() * 3);
  }
  const woodAlbedo = new THREE.CanvasTexture(woodC);
  woodAlbedo.wrapS = THREE.RepeatWrapping;
  woodAlbedo.wrapT = THREE.RepeatWrapping;
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;

  // 4. Woven Wicker Pannier Basket
  const [wC, wCtx] = makeCanvas(256, 256);
  const [wBC, wBCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#7d552d';
  wCtx.fillRect(0, 0, 256, 256);
  wBCtx.fillStyle = '#303030';
  wBCtx.fillRect(0, 0, 256, 256);
  const cell = 16;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const horiz = ((x + y) / cell) % 2 === 0;
      const g = horiz
        ? wCtx.createLinearGradient(x, y, x, y + cell)
        : wCtx.createLinearGradient(x, y, x + cell, y);
      g.addColorStop(0, '#6e4520');
      g.addColorStop(0.5, '#d5a061');
      g.addColorStop(1, '#5e3a1a');
      wCtx.fillStyle = g;
      wCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      wBCtx.fillStyle = horiz ? '#c8c8c8' : '#e4e4e4';
      wBCtx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }
  const wickerAlbedo = new THREE.CanvasTexture(wC);
  wickerAlbedo.wrapS = THREE.RepeatWrapping;
  wickerAlbedo.wrapT = THREE.RepeatWrapping;
  wickerAlbedo.repeat.set(2, 1.5);
  wickerAlbedo.colorSpace = THREE.SRGBColorSpace;
  const wickerBump = new THREE.CanvasTexture(wBC);
  wickerBump.wrapS = THREE.RepeatWrapping;
  wickerBump.wrapT = THREE.RepeatWrapping;
  wickerBump.repeat.set(2, 1.5);

  // 5. Lush Island Grass
  const [gC, gCtx] = makeCanvas(256, 256);
  const randGrass = mulberry32(441);
  gCtx.fillStyle = '#5c9150';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const gx = randGrass() * 256;
    const gy = randGrass() * 256;
    gCtx.fillStyle =
      randGrass() > 0.5 ? 'rgba(130, 182, 86, 0.35)' : 'rgba(61, 108, 57, 0.32)';
    gCtx.beginPath();
    gCtx.ellipse(gx, gy, 3 + randGrass() * 8, 2 + randGrass() * 4, randGrass() * Math.PI, 0, Math.PI * 2);
    gCtx.fill();
  }
  const grassAlbedo = new THREE.CanvasTexture(gC);
  grassAlbedo.wrapS = THREE.RepeatWrapping;
  grassAlbedo.wrapT = THREE.RepeatWrapping;
  grassAlbedo.repeat.set(3, 3);
  grassAlbedo.colorSpace = THREE.SRGBColorSpace;

  // 6. Soft Feather Barb Bump Map
  const [fC, fCtx] = makeCanvas(256, 256);
  fCtx.fillStyle = '#808080';
  fCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    for (let x = -16; x < 272; x += 22) {
      const off = ((y / 8) % 2) * 11;
      fCtx.strokeStyle = 'rgba(235,235,235,0.45)';
      fCtx.lineWidth = 2;
      fCtx.beginPath();
      fCtx.arc(x + off, y, 10, 0.25 * Math.PI, 0.75 * Math.PI);
      fCtx.stroke();
    }
  }
  const featherBump = new THREE.CanvasTexture(fC);
  featherBump.wrapS = THREE.RepeatWrapping;
  featherBump.wrapT = THREE.RepeatWrapping;
  featherBump.repeat.set(2, 2);

  // 7. Particle Soft Glow
  const [pC, pCtx] = makeCanvas(128, 128);
  const pg = pCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
  pg.addColorStop(0, 'rgba(255,255,255,1)');
  pg.addColorStop(0.28, 'rgba(255,244,205,0.82)');
  pg.addColorStop(0.7, 'rgba(255,214,142,0.18)');
  pg.addColorStop(1, 'rgba(255,214,142,0)');
  pCtx.fillStyle = pg;
  pCtx.fillRect(0, 0, 128, 128);
  const particleGlow = new THREE.CanvasTexture(pC);

  // 8. Cherry Blossom Petal Sprite
  const [petC, petCtx] = makeCanvas(128, 128);
  petCtx.translate(64, 64);
  const petG = petCtx.createRadialGradient(-8, -10, 6, 0, 0, 50);
  petG.addColorStop(0, '#fff5f8');
  petG.addColorStop(0.6, '#ffc2d4');
  petG.addColorStop(1, '#f48fb1');
  petCtx.fillStyle = petG;
  petCtx.beginPath();
  petCtx.moveTo(0, 44);
  petCtx.bezierCurveTo(-40, 26, -42, -26, -12, -40);
  petCtx.quadraticCurveTo(0, -24, 12, -40);
  petCtx.bezierCurveTo(42, -26, 40, 26, 0, 44);
  petCtx.fill();
  const petalSprite = new THREE.CanvasTexture(petC);
  petalSprite.colorSpace = THREE.SRGBColorSpace;

  // 9. Hot-Air Balloon Vintage Striped Envelopes
  const makeBalloonTex = (colors: string[]) => {
    const [bC, bCtx] = makeCanvas(256, 256);
    const stripes = colors.length * 2;
    const sw = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      bCtx.fillStyle = colors[i % colors.length];
      bCtx.fillRect(i * sw, 0, sw + 1, 256);
    }
    bCtx.fillStyle = '#d4a652';
    bCtx.fillRect(0, 114, 256, 12);
    bCtx.fillRect(0, 198, 256, 8);
    const tex = new THREE.CanvasTexture(bC);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const balloonStripeA = makeBalloonTex(['#d94e45', '#f7ebd4', '#2e6f7b', '#f2bd57']);
  const balloonStripeB = makeBalloonTex(['#3b7a62', '#f7f0df', '#d97e38', '#f7f0df']);

  // 10. Crisp Vector Fallback Headbadge
  const [eC, eCtx] = makeCanvas(256, 256);
  eCtx.fillStyle = '#0f2530';
  eCtx.fillRect(0, 0, 256, 256);
  eCtx.strokeStyle = '#d9b15f';
  eCtx.lineWidth = 10;
  eCtx.beginPath();
  eCtx.arc(128, 128, 108, 0, Math.PI * 2);
  eCtx.stroke();
  eCtx.fillStyle = '#f2d38a';
  eCtx.beginPath();
  eCtx.arc(128, 128, 70, 0, Math.PI * 2);
  eCtx.fill();
  const emblemFallback = new THREE.CanvasTexture(eC);
  emblemFallback.colorSpace = THREE.SRGBColorSpace;

  return {
    roadAlbedo,
    roadBump,
    stoneAlbedo,
    stoneBump,
    woodAlbedo,
    wickerAlbedo,
    wickerBump,
    grassAlbedo,
    featherBump,
    particleGlow,
    petalSprite,
    balloonStripeA,
    balloonStripeB,
    emblemFallback,
  };
}
