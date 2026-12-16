export type LightingPresetId = 'morning' | 'noon' | 'sunset' | 'night';

export interface LightingPreset {
  id: LightingPresetId;
  label: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  cloudColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fillColor: string;
  fillIntensity: number;
  rimColor: string;
  rimStrength: number;
  nightAmount: number;
}

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPreset> = {
  morning: {
    id: 'morning',
    label: 'Manhã Suave',
    skyTop: '#63b4f7',
    skyMid: '#9cdbff',
    skyHorizon: '#e9f8ff',
    cloudColor: '#ffffff',
    fogColor: '#d9f2ff',
    fogDensity: 0.0115,
    sunColor: '#fff1cc',
    sunIntensity: 1.55,
    sunPosition: [26, 24, -18],
    hemiSky: '#a8e0ff',
    hemiGround: '#59b578',
    hemiIntensity: 1.05,
    fillColor: '#c9d8ff',
    fillIntensity: 0.45,
    rimColor: '#fff3cc',
    rimStrength: 0.24,
    nightAmount: 0,
  },
  noon: {
    id: 'noon',
    label: 'Meio-Dia',
    skyTop: '#479ef5',
    skyMid: '#86d1ff',
    skyHorizon: '#dff5ff',
    cloudColor: '#ffffff',
    fogColor: '#d2f0ff',
    fogDensity: 0.0105,
    sunColor: '#fff8e3',
    sunIntensity: 1.75,
    sunPosition: [14, 34, -12],
    hemiSky: '#98dbff',
    hemiGround: '#54b96e',
    hemiIntensity: 1.12,
    fillColor: '#c2e4ff',
    fillIntensity: 0.42,
    rimColor: '#ffffff',
    rimStrength: 0.2,
    nightAmount: 0,
  },
  sunset: {
    id: 'sunset',
    label: 'Entardecer',
    skyTop: '#6a7fd4',
    skyMid: '#f2a99b',
    skyHorizon: '#ffe0bd',
    cloudColor: '#fff0e6',
    fogColor: '#f8d8c8',
    fogDensity: 0.0125,
    sunColor: '#ffc88a',
    sunIntensity: 1.65,
    sunPosition: [-28, 13, -22],
    hemiSky: '#f7c1b8',
    hemiGround: '#4a8e6e',
    hemiIntensity: 0.98,
    fillColor: '#b7b6ff',
    fillIntensity: 0.5,
    rimColor: '#ffd1a3',
    rimStrength: 0.34,
    nightAmount: 0,
  },
  night: {
    id: 'night',
    label: 'Noite Estrelada',
    skyTop: '#10214a',
    skyMid: '#233f70',
    skyHorizon: '#496c94',
    cloudColor: '#aab9e6',
    fogColor: '#1d3150',
    fogDensity: 0.0085,
    sunColor: '#9cb9ff',
    sunIntensity: 0.36,
    sunPosition: [-52, 12, -84],
    hemiSky: '#8fa9e4',
    hemiGround: '#263b57',
    hemiIntensity: 0.68,
    fillColor: '#7898dc',
    fillIntensity: 0.38,
    rimColor: '#a6bcff',
    rimStrength: 0.42,
    nightAmount: 1,
  },
};

export type CameraPresetId = 'overview' | 'center' | 'hills';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  overview: {
    id: 'overview',
    label: 'Visão Geral',
    position: [10.5, 7.8, 13.5],
    target: [0, 1.2, 0],
  },
  center: {
    id: 'center',
    label: 'Perto do Kael',
    position: [2.3, 1.48, 3.55],
    target: [0, 0.66, 0],
  },
  hills: {
    id: 'hills',
    label: 'Mapa Amplo',
    position: [37, 26, 45],
    target: [0, 0.9, 0],
  },
};
