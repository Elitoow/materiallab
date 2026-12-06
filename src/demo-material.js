import * as THREE from 'three';
import { getMaterialPreset } from './material-presets.js';

const SIZE = 512;
const fract = value => value - Math.floor(value);
const hash = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453123);

function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

function surface(x, y) {
  const broad = noise(x / 48, y / 48);
  const medium = noise(x / 15, y / 15);
  const fine = noise(x / 4, y / 4);
  const groove = Math.pow(Math.max(0, Math.sin((x + 9 * medium) * 0.19)), 12);
  const height = Math.max(0, Math.min(1, broad * 0.42 + medium * 0.35 + fine * 0.15 + groove * 0.08));
  const rust = Math.max(0, Math.min(1, (medium * 0.52 + broad * 0.28 + groove * 0.2 - 0.44) * 3.3));
  return { broad, medium, fine, groove, height, rust };
}

function makeTexture(name, paint, colorSpace = THREE.NoColorSpace) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  const image = context.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) {
    const at = (y * SIZE + x) * 4;
    const [r, g, b] = paint(x, y);
    image.data[at] = r; image.data[at + 1] = g; image.data[at + 2] = b; image.data[at + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = name;
  texture.colorSpace = colorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.userData = { width: SIZE, height: SIZE, channels: 4, channelLabel: 'RGBA', format: 'Synthetic canvas' };
  return texture;
}

function normalAt(x, y) {
  const nx = (surface(x - 2, y).height - surface(x + 2, y).height) * 1.15;
  const ny = (surface(x, y - 2).height - surface(x, y + 2).height) * 1.15;
  const length = Math.hypot(nx, ny, 1);
  return [Math.round((nx / length * 0.5 + 0.5) * 255), Math.round((ny / length * 0.5 + 0.5) * 255), Math.round((1 / length * 0.5 + 0.5) * 255)];
}

function patternSignal(x, y, preset, surfaceData) {
  const { broad, medium, fine, groove } = surfaceData;
  if (preset.pattern === 'grain') return noise(x / 54, y / 8) * 0.72 + noise(x / 15, y / 2) * 0.28;
  if (preset.pattern === 'striated') return noise(x / 9, y / 14) * 0.7 + groove * 0.3;
  if (preset.pattern === 'aggregate') return fine * 0.72 + medium * 0.28;
  if (preset.pattern === 'brick') {
    const course = Math.floor(y / 54), offset = course % 2 ? 23 : 0;
    const vertical = Math.abs(fract((x + offset) / 48) - 0.5);
    const horizontal = Math.abs(fract(y / 54) - 0.5);
    return Math.max(0, Math.min(1, medium * 0.55 + broad * 0.3 + (vertical < 0.045 || horizontal < 0.045 ? 0.08 : 0.62)));
  }
  if (preset.pattern === 'smooth') return broad * 0.72 + medium * 0.2 + fine * 0.08;
  return broad * 0.48 + medium * 0.34 + fine * 0.18;
}

function colorFor(preset, signal, variation, channel) {
  const tint = preset.palette[channel];
  const centered = (signal - 0.5) * variation;
  const channelBias = (channel - 1) * (preset.pattern === 'grain' ? 13 : 5);
  return Math.max(0, Math.min(255, Math.round(tint + centered + channelBias)));
}

export function createSyntheticDemoMaps(presetId = 'metal') {
  const preset = getMaterialPreset(presetId);
  const maps = {};
  maps.baseColor = makeTexture(`Synthetic ${preset.name} base color`, (x, y) => {
    const surfaceData = surface(x, y);
    const signal = patternSignal(x, y, preset, surfaceData);
    return [0, 1, 2].map(channel => colorFor(preset, signal, preset.variation, channel));
  }, THREE.SRGBColorSpace);
  maps.normal = makeTexture(`Synthetic ${preset.name} tangent-space normal`, (x, y) => normalAt(x, y));
  maps.roughness = makeTexture('Synthetic roughness', (x, y) => {
    const surfaceData = surface(x, y);
    const signal = patternSignal(x, y, preset, surfaceData);
    const v = Math.round(Math.max(0.04, Math.min(1, preset.roughness + (signal - 0.5) * 0.24)) * 255);
    return [v, v, v];
  });
  maps.metallic = makeTexture('Synthetic metallic', (x, y) => {
    const surfaceData = surface(x, y);
    const signal = patternSignal(x, y, preset, surfaceData);
    const v = Math.round(Math.max(0, Math.min(1, preset.metalness + (signal - 0.5) * 0.12)) * 255);
    return [v, v, v];
  });
  maps.ambientOcclusion = makeTexture('Synthetic ambient occlusion', (x, y) => {
    const surfaceData = surface(x, y);
    const signal = patternSignal(x, y, preset, surfaceData);
    const v = Math.round(Math.max(0.12, Math.min(1, 0.7 + signal * 0.2 - surfaceData.groove * 0.3)) * 255);
    return [v, v, v];
  });
  return maps;
}
