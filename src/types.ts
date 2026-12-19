export type MoodId = 'sunrise' | 'noon' | 'dusk' | 'aurora';
export type CameraId = 'director' | 'chase' | 'side' | 'wingtip' | 'cockpit' | 'orbit';
export type WeatherId = 'clear' | 'blossom' | 'rain';

export interface MoodPreset {
  id: MoodId;
  label: string;
  sunDir: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  cloudLit: string;
  cloudShade: string;
  cloudRim: string;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  envIntensity: number;
  exposure: number;
  bloomStrength: number;
  stars: number;
  aurora: number;
  lampIntensity: number;
  headlampIntensity: number;
  headlampConeOpacity: number;
}

export const MOOD_PRESETS: Record<MoodId, MoodPreset> = {
  sunrise: {
    id: 'sunrise',
    label: '破晓金辉',
    sunDir: [0.58, 0.24, -0.78],
    sunColor: '#ffcb8c',
    sunIntensity: 2.35,
    skyTop: '#244e85',
    skyMid: '#7d8ab8',
    skyHorizon: '#ffd2a3',
    cloudLit: '#fff2dc',
    cloudShade: '#9aa7c9',
    cloudRim: '#ffb86e',
    fogColor: '#e8c4a6',
    fogDensity: 0.0028,
    hemiSky: '#c6d8f8',
    hemiGround: '#d9a06c',
    hemiIntensity: 0.72,
    envIntensity: 0.28,
    exposure: 0.98,
    bloomStrength: 0.22,
    stars: 0.14,
    aurora: 0.0,
    lampIntensity: 0.9,
    headlampIntensity: 0.4,
    headlampConeOpacity: 0.0,
  },
  noon: {
    id: 'noon',
    label: '晴空蔚蓝',
    sunDir: [0.42, 0.72, -0.55],
    sunColor: '#fff6e5',
    sunIntensity: 2.45,
    skyTop: '#1c6ab8',
    skyMid: '#5ca9e6',
    skyHorizon: '#d9f0ff',
    cloudLit: '#ffffff',
    cloudShade: '#96b9db',
    cloudRim: '#fff9eb',
    fogColor: '#c8e4f7',
    fogDensity: 0.0022,
    hemiSky: '#b7e0ff',
    hemiGround: '#7ca26d',
    hemiIntensity: 0.85,
    envIntensity: 0.34,
    exposure: 0.96,
    bloomStrength: 0.14,
    stars: 0.0,
    aurora: 0.0,
    lampIntensity: 0.0,
    headlampIntensity: 0.0,
    headlampConeOpacity: 0.0,
  },
  dusk: {
    id: 'dusk',
    label: '琥珀暮色',
    sunDir: [-0.66, 0.14, -0.74],
    sunColor: '#ff9652',
    sunIntensity: 1.95,
    skyTop: '#1e2752',
    skyMid: '#8a4c6e',
    skyHorizon: '#ff9c63',
    cloudLit: '#ffc491',
    cloudShade: '#543c66',
    cloudRim: '#ff7d47',
    fogColor: '#a86972',
    fogDensity: 0.0033,
    hemiSky: '#9a688c',
    hemiGround: '#4a3132',
    hemiIntensity: 0.56,
    envIntensity: 0.18,
    exposure: 1.04,
    bloomStrength: 0.34,
    stars: 0.42,
    aurora: 0.1,
    lampIntensity: 2.6,
    headlampIntensity: 8.5,
    headlampConeOpacity: 0.09,
  },
  aurora: {
    id: 'aurora',
    label: '星穹极光',
    sunDir: [-0.3, 0.36, -0.88],
    sunColor: '#88c8ff',
    sunIntensity: 0.62,
    skyTop: '#050c1a',
    skyMid: '#0b223d',
    skyHorizon: '#164657',
    cloudLit: '#2b5470',
    cloudShade: '#0d192b',
    cloudRim: '#4ef2c2',
    fogColor: '#0e2436',
    fogDensity: 0.0031,
    hemiSky: '#2e6b85',
    hemiGround: '#0e1724',
    hemiIntensity: 0.3,
    envIntensity: 0.08,
    exposure: 1.05,
    bloomStrength: 0.46,
    stars: 1.0,
    aurora: 1.0,
    lampIntensity: 3.6,
    headlampIntensity: 16.0,
    headlampConeOpacity: 0.16,
  },
};

export interface HudSnapshot {
  speedKmh: number;
  altitudeM: number;
  fishCount: number;
  combo: number;
  boostCharge: number;
  isBoosting: boolean;
  autoPilot: boolean;
  camera: CameraId;
  mood: MoodId;
  weather: WeatherId;
  muted: boolean;
  voiceEnabled: boolean;
  laps: number;
  distanceM: number;
  directorLabel: string;
}
