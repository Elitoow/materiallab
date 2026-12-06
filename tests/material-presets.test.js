import test from 'node:test';
import assert from 'node:assert/strict';
import { getMaterialPreset, listMaterialPresets } from '../src/material-presets.js';

test('synthetic library contains six named procedural PBR presets with distinct physical controls', () => {
  const presets = listMaterialPresets();
  assert.deepEqual(presets.map(({ id }) => id), ['metal', 'wood', 'concrete', 'asphalt', 'brick', 'plastic']);
  assert.ok(new Set(presets.map(({ roughness, metalness }) => `${roughness}:${metalness}`)).size >= 5);
  assert.ok(presets.every(({ source }) => source === 'procedural synthetic'));
});

test('preset lookup returns stable values and rejects unknown names', () => {
  assert.equal(getMaterialPreset('wood').name, 'Weathered wood');
  assert.throws(() => getMaterialPreset('secret-material'), /unknown/i);
});
