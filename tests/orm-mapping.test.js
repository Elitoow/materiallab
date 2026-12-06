import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePbrTextureBindings } from '../src/orm-mapping.js';

test('packed ORM supplies red AO, green roughness, and blue metallic until individually overridden', () => {
  const orm = { id: 'orm-packed' };
  const individualRoughness = { id: 'roughness-separate' };
  const result = resolvePbrTextureBindings({ orm, maps: { roughness: individualRoughness } });

  assert.equal(result.ambientOcclusion.texture, orm);
  assert.equal(result.ambientOcclusion.channel, 'red');
  assert.equal(result.roughness.texture, individualRoughness);
  assert.equal(result.roughness.channel, 'green');
  assert.equal(result.metallic.texture, orm);
  assert.equal(result.metallic.channel, 'blue');
});

test('packed ORM is optional and a missing map remains missing', () => {
  const result = resolvePbrTextureBindings({ maps: { baseColor: { id: 'color' } } });
  assert.equal(result.baseColor.texture.id, 'color');
  assert.equal(result.roughness.texture, null);
  assert.equal(result.metallic.texture, null);
  assert.equal(result.ambientOcclusion.texture, null);
});
