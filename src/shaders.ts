import * as THREE from 'three';

const GLSL_NOISE_2D = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
`;

export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.58, 0.24, -0.78).normalize() },
      uTopColor: { value: new THREE.Color('#244e85') },
      uMidColor: { value: new THREE.Color('#7d8ab8') },
      uHorizonColor: { value: new THREE.Color('#ffd2a3') },
      uSunColor: { value: new THREE.Color('#ffcb8c') },
      uStars: { value: 0.14 },
      uAurora: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uStars;
      uniform float uAurora;
      varying vec3 vWorldDir;

      ${GLSL_NOISE_2D}

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        float up = max(d.y, 0.0);

        // Smooth three-band atmospheric gradient
        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, up));
        sky = mix(sky, uTopColor, smoothstep(0.18, 0.85, up));
        // Below horizon warm bounce tint
        if (d.y < 0.0) {
          sky = mix(uHorizonColor, uTopColor * 0.35 + uHorizonColor * 0.45, smoothstep(0.0, -0.45, d.y));
        }

        // Mie forward scattering halo + crisp solar/lunar disk
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        sky += uSunColor * pow(sunAmt, 6.0) * 0.32;
        sky += uSunColor * pow(sunAmt, 48.0) * 0.45;
        float disk = smoothstep(0.9972, 0.9988, sunAmt);
        sky += mix(uSunColor, vec3(1.0, 0.98, 0.92), 0.7) * disk * 2.2;

        // Soft painterly high-altitude cloud wisps
        if (d.y > 0.02) {
          vec2 cuv = d.xz / (d.y + 0.22) * 1.15 + vec2(uTime * 0.008, uTime * 0.004);
          float c1 = fbm(cuv);
          float c2 = fbm(cuv * 2.1 - vec2(uTime * 0.012, 0.0));
          float cloudMask = smoothstep(0.46, 0.82, c1 * 0.75 + c2 * 0.32) * smoothstep(0.02, 0.22, d.y);
          vec3 cloudCol = mix(uHorizonColor * 1.08, vec3(1.0, 0.96, 0.9), 0.45 + 0.45 * pow(sunAmt, 2.0));
          sky = mix(sky, cloudCol, cloudMask * (0.42 - uAurora * 0.22));
        }

        // Twinkling starfield
        if (uStars > 0.01 && d.y > 0.0) {
          vec2 suv = floor(d.xz / (d.y + 0.35) * 170.0);
          float sr = hash21(suv);
          if (sr > 0.992) {
            float tw = 0.55 + 0.45 * sin(uTime * (2.5 + sr * 12.0) + sr * 80.0);
            sky += vec3(0.85, 0.93, 1.0) * tw * uStars * smoothstep(0.04, 0.3, d.y) * 1.45;
          }
        }

        // Polar aurora curtains for night/aurora mood
        if (uAurora > 0.01 && d.y > 0.05) {
          vec2 aUv = d.xz / (d.y + 0.38);
          float ribbon = sin(aUv.x * 2.2 + fbm(aUv * 1.2 + uTime * 0.05) * 3.8 + uTime * 0.14);
          float band = smoothstep(0.55, 0.98, 1.0 - abs(ribbon));
          float fade = smoothstep(0.06, 0.32, d.y) * (1.0 - smoothstep(0.62, 0.92, d.y));
          float shimmer = 0.55 + 0.45 * fbm(aUv * 3.5 - vec2(0.0, uTime * 0.08));
          vec3 aurCol = mix(vec3(0.18, 0.98, 0.72), vec3(0.54, 0.38, 0.98), clamp(d.y * 1.6, 0.0, 1.0));
          sky += aurCol * band * fade * shimmer * uAurora * 0.85;
        }

        // Subtle warm horizon mist band
        float hBand = pow(1.0 - clamp(abs(d.y) * 3.2, 0.0, 1.0), 2.5);
        sky = mix(sky, mix(uHorizonColor, uSunColor, pow(sunAmt, 3.0) * 0.5), hBand * 0.25);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

export function createCloudSeaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.58, 0.24, -0.78).normalize() },
      uLitColor: { value: new THREE.Color('#fff2dc') },
      uShadeColor: { value: new THREE.Color('#9aa7c9') },
      uRimColor: { value: new THREE.Color('#ffb86e') },
      uFogColor: { value: new THREE.Color('#e8c4a6') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vBillow;

      ${GLSL_NOISE_2D}

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 uv = wp.xz * 0.014 + vec2(uTime * 0.018, uTime * 0.01);
        float n1 = fbm(uv);
        float n2 = fbm(uv * 2.15 - vec2(uTime * 0.024, uTime * 0.014));
        float billow = n1 * 0.72 + n2 * 0.35;
        wp.y += (billow - 0.5) * 14.5;
        vWorldPos = wp.xyz;
        vBillow = billow;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uLitColor;
      uniform vec3 uShadeColor;
      uniform vec3 uRimColor;
      uniform vec3 uFogColor;
      varying vec3 vWorldPos;
      varying float vBillow;

      ${GLSL_NOISE_2D}

      void main() {
        vec2 uv = vWorldPos.xz * 0.014 + vec2(uTime * 0.018, uTime * 0.01);
        float eps = 0.04;
        float hC = fbm(uv);
        float hX = fbm(uv + vec2(eps, 0.0));
        float hZ = fbm(uv + vec2(0.0, eps));
        vec3 n = normalize(vec3((hC - hX) * 6.5, 1.0, (hC - hZ) * 6.5));

        vec3 sun = normalize(uSunDir);
        float ndl = clamp(dot(n, sun) * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uShadeColor, uLitColor, smoothstep(0.22, 0.85, ndl * 0.7 + vBillow * 0.45));

        // Silver/golden backlit scattering rim
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float back = pow(clamp(dot(-viewDir, sun), 0.0, 1.0), 4.0);
        float puff = smoothstep(0.42, 0.78, vBillow);
        col += uRimColor * (back * 0.52 + puff * 0.16);

        // Crevice AO
        col *= mix(0.84, 1.06, smoothstep(0.25, 0.78, vBillow));

        // Smooth distance fog into sky horizon
        float dist = length(vWorldPos.xz);
        float fogAmt = smoothstep(140.0, 440.0, dist);
        col = mix(col, uFogColor, fogAmt);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createBoostRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#ffd166') },
      uColorB: { value: new THREE.Color('#5ef2d6') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;

      void main() {
        float pulse = 0.5 + 0.5 * sin(vUv.x * 37.699 - uTime * 5.0);
        float band = smoothstep(0.15, 0.5, sin(vUv.y * 6.28318 * 2.0 + uTime * 3.0) * 0.5 + 0.5);
        vec3 col = mix(uColorA, uColorB, pulse * 0.55);
        float alpha = (0.38 + 0.52 * pulse) * (0.65 + 0.35 * band);
        gl_FragColor = vec4(col * 1.4, alpha);
      }
    `,
  });
}

export function createWaterfallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColorTop: { value: new THREE.Color('#c8f4ff') },
      uColorBot: { value: new THREE.Color('#ffffff') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorTop;
      uniform vec3 uColorBot;
      varying vec2 vUv;

      ${GLSL_NOISE_2D}

      void main() {
        float scroll = fbm(vec2(vUv.x * 9.0, vUv.y * 4.5 + uTime * 2.4));
        float streaks = smoothstep(0.32, 0.85, scroll);
        float edge = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        float mistFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
        vec3 col = mix(uColorBot, uColorTop, vUv.y) + vec3(0.18) * streaks;
        float alpha = edge * mistFade * (0.36 + 0.45 * streaks);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createBellPulseMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color('#ffe291') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(uColor * 1.5, uOpacity);
      }
    `,
  });
}
