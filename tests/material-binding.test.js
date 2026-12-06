import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPbrMaps } from '../src/material-binding.js';

test('binds each imported PBR slot to the Three.js material property it controls', () => {
  const maps = {
    baseColor: { id: 'base' },
    normal: { id: 'normal' },
    roughness: { id: 'roughness' },
    metallic: { id: 'metallic' },
    ambientOcclusion: { id: 'ao' },
  };
  const material = {};

  applyPbrMaps(material, maps);

  assert.equal(material.map, maps.baseColor);
  assert.equal(material.normalMap, maps.normal);
  assert.equal(material.roughnessMap, maps.roughness);
  assert.equal(material.metalnessMap, maps.metallic);
  assert.equal(material.aoMap, maps.ambientOcclusion);
  assert.equal(material.needsUpdate, true);
});

test('clearing a PBR slot removes the live map from its material input', () => {
  const material = {
    map: { id: 'base' },
    normalMap: { id: 'normal' },
    roughnessMap: { id: 'roughness' },
    metalnessMap: { id: 'metallic' },
    aoMap: { id: 'ao' },
  };

  applyPbrMaps(material, {});

  for (const property of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
    assert.equal(material[property], null);
  }
});
