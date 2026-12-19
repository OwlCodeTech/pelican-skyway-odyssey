import * as THREE from 'three';

/**
 * Lightweight Verlet chain used for the pelican's crimson aviator scarf
 * and the bicycle's fluttering pennant ribbon.
 */
export class VerletRibbon {
  readonly count: number;
  readonly segLength: number;
  readonly widthStart: number;
  readonly widthEnd: number;
  readonly positions: THREE.Vector3[];
  readonly prevPositions: THREE.Vector3[];
  readonly geometry: THREE.BufferGeometry;

  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpC = new THREE.Vector3();
  private readonly tmpDelta = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();

  constructor(
    count: number,
    segLength: number,
    widthStart: number,
    widthEnd: number,
    anchor: THREE.Vector3
  ) {
    this.count = count;
    this.segLength = segLength;
    this.widthStart = widthStart;
    this.widthEnd = widthEnd;
    this.positions = [];
    this.prevPositions = [];

    for (let i = 0; i < count; i++) {
      const p = anchor.clone().add(new THREE.Vector3(0, -i * segLength * 0.15, -i * segLength));
      this.positions.push(p);
      this.prevPositions.push(p.clone());
    }

    const vertCount = count * 2;
    const posArr = new Float32Array(vertCount * 3);
    const uvArr = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i < count; i++) {
      const v = i / (count - 1);
      uvArr[i * 4 + 0] = 0;
      uvArr[i * 4 + 1] = v;
      uvArr[i * 4 + 2] = 1;
      uvArr[i * 4 + 3] = v;
      if (i < count - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    this.geometry.setIndex(indices);
    this.updateGeometry(new THREE.Vector3(0, 1, 0), 0);
  }

  reset(anchor: THREE.Vector3, backDir: THREE.Vector3): void {
    for (let i = 0; i < this.count; i++) {
      this.positions[i].copy(anchor).addScaledVector(backDir, i * this.segLength);
      this.prevPositions[i].copy(this.positions[i]);
    }
  }

  step(
    dt: number,
    anchor: THREE.Vector3,
    windWorld: THREE.Vector3,
    upHint: THREE.Vector3,
    elapsed: number,
    turbulence = 1.0,
    gravity = -3.8
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.045);
    const dt2 = safeDt * safeDt;
    const damping = 0.965;

    this.positions[0].copy(anchor);
    this.prevPositions[0].copy(anchor);

    for (let i = 1; i < this.count; i++) {
      const p = this.positions[i];
      const prev = this.prevPositions[i];
      const t = i / (this.count - 1);

      const vx = (p.x - prev.x) * damping;
      const vy = (p.y - prev.y) * damping;
      const vz = (p.z - prev.z) * damping;
      prev.copy(p);

      // Traveling sinusoidal wind flutter orthogonal to flow
      const wave = Math.sin(elapsed * (9.5 + turbulence * 3.0) - i * 0.72) * (0.65 + t * 2.2) * turbulence;
      const flutter = Math.cos(elapsed * 14.3 - i * 0.95) * (0.28 + t * 1.1) * turbulence;

      p.x += vx + (windWorld.x * (0.85 + 0.35 * t) + wave * 0.85) * dt2 * 6.0;
      p.y += vy + (gravity + windWorld.y + flutter * 0.9) * dt2 * 2.6;
      p.z += vz + (windWorld.z * (0.85 + 0.35 * t) + wave * 0.35) * dt2 * 6.0;
    }

    // Distance constraints (4 relaxation iterations keep ribbon taut & silky)
    for (let iter = 0; iter < 4; iter++) {
      this.positions[0].copy(anchor);
      for (let i = 0; i < this.count - 1; i++) {
        const p1 = this.positions[i];
        const p2 = this.positions[i + 1];
        this.tmpDelta.subVectors(p2, p1);
        const dist = this.tmpDelta.length();
        if (dist < 1e-5) continue;
        const diff = (dist - this.segLength) / dist;
        if (i === 0) {
          p2.addScaledVector(this.tmpDelta, -diff);
        } else {
          p1.addScaledVector(this.tmpDelta, diff * 0.32);
          p2.addScaledVector(this.tmpDelta, -diff * 0.68);
        }
      }
    }

    this.updateGeometry(upHint, elapsed);
  }

  private updateGeometry(upHint: THREE.Vector3, elapsed: number): void {
    const posAttr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;

    for (let i = 0; i < this.count; i++) {
      const p = this.positions[i];
      if (i === 0) {
        this.tmpDir.subVectors(this.positions[1], p);
      } else if (i === this.count - 1) {
        this.tmpDir.subVectors(p, this.positions[i - 1]);
      } else {
        this.tmpDir.subVectors(this.positions[i + 1], this.positions[i - 1]);
      }
      if (this.tmpDir.lengthSq() < 1e-6) this.tmpDir.set(0, 0, -1);
      else this.tmpDir.normalize();

      // Twist slightly along the ribbon so light catches silk folds
      const twist = Math.sin(elapsed * 5.2 + i * 0.55) * 0.38 * (i / (this.count - 1));
      this.tmpA.copy(upHint).normalize();
      this.tmpSide.crossVectors(this.tmpDir, this.tmpA);
      if (this.tmpSide.lengthSq() < 1e-6) this.tmpSide.set(1, 0, 0);
      else this.tmpSide.normalize();

      this.tmpB.crossVectors(this.tmpSide, this.tmpDir).normalize();
      this.tmpC
        .copy(this.tmpSide)
        .multiplyScalar(Math.cos(twist))
        .addScaledVector(this.tmpB, Math.sin(twist));

      const t = i / (this.count - 1);
      const halfW = THREE.MathUtils.lerp(this.widthStart, this.widthEnd, t) * 0.5;
      // Slight swallowtail notch taper on final segment
      const tipScale = i === this.count - 1 ? 0.65 : 1.0;

      const idx = i * 6;
      arr[idx + 0] = p.x - this.tmpC.x * halfW * tipScale;
      arr[idx + 1] = p.y - this.tmpC.y * halfW * tipScale;
      arr[idx + 2] = p.z - this.tmpC.z * halfW * tipScale;

      arr[idx + 3] = p.x + this.tmpC.x * halfW * tipScale;
      arr[idx + 4] = p.y + this.tmpC.y * halfW * tipScale;
      arr[idx + 5] = p.z + this.tmpC.z * halfW * tipScale;
    }

    posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}

/**
 * Simple critically-damped scalar spring for pouch jiggle, body bob, and bell sway.
 */
export class Spring1D {
  value: number;
  velocity = 0;

  constructor(initial = 0) {
    this.value = initial;
  }

  impulse(deltaV: number): void {
    this.velocity += deltaV;
  }

  step(target: number, stiffness: number, damping: number, dt: number): number {
    const safeDt = Math.min(dt, 0.05);
    const force = (target - this.value) * stiffness - this.velocity * damping;
    this.velocity += force * safeDt;
    this.value += this.velocity * safeDt;
    return this.value;
  }
}
