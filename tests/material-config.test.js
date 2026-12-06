import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMaterialConfig, parseMaterialConfig } from '../src/material-config.js';

const input = {
  selected: 'B',
  lighting: { key: 2.2, fill: 1, environment: 0.75, angle: 45 },
  materials: {
    A: { name: 'Sample steel', preset: 'metal', parameters: { tint: '#ffffff', normalStrength: 0.8, roughness: 0.3, metalness: 0.9, aoIntensity: 0.7 }, maps: { baseColor: { fileName: 'steel.png', width: 512, height: 512, format: 'PNG' } } },
    B: { name: 'Imported wood', preset: null, parameters: { tint: '#d08038', normalStrength: 1.2, roughness: 0.82, metalness: 0.05, aoIntensity: 0.5 }, maps: { baseColor: { fileName: 'wood.jpg', width: 1024, height: 512, format: 'JPEG' } } },
  },
};

test('material configuration round-trips settings and declares that texture bytes are not embedded', () => {
  const serialized = buildMaterialConfig(input);
  const restored = parseMaterialConfig(serialized);

  assert.equal(restored.selected, 'B');
  assert.equal(restored.materials.B.parameters.roughness, 0.82);
  assert.equal(restored.materials.A.maps.baseColor.fileName, 'steel.png');
  assert.equal(restored.texturePayloadsIncluded, false);
  assert.equal(restored.requiresTextureReselection, true);
});

test('material configuration strips no paths silently and rejects paths in untrusted texture names', () => {
  const config = JSON.parse(buildMaterialConfig(input));
  config.materials.B.maps.baseColor.fileName = '..\\private\\wood.jpg';
  assert.throws(() => parseMaterialConfig(JSON.stringify(config)), /filename|path/i);
});

test('material configuration rejects out-of-range rendering parameters and oversized input', () => {
  const config = JSON.parse(buildMaterialConfig(input));
  config.materials.A.parameters.metalness = 1.01;
  assert.throws(() => parseMaterialConfig(JSON.stringify(config)), /metalness/i);
  assert.throws(() => parseMaterialConfig(' '.repeat(1_048_577)), /size limit/i);
});
