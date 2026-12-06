import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateTextureMemoryBytes,
  inspectTextureHeader,
  validateTextureBudget,
  validateTextureImage,
} from '../src/texture-diagnostics.js';

function pngHeader(width, height, colorType = 6) {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write('IHDR', 12);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  bytes[24] = 8;
  bytes[25] = colorType;
  return bytes;
}

function jpegHeader(width, height, channels = 3) {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08,
    (height >> 8) & 255, height & 255,
    (width >> 8) & 255, width & 255,
    channels,
    1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0,
  ]);
}

test('inspects PNG dimensions and source channel layout', () => {
  assert.deepEqual(inspectTextureHeader(pngHeader(512, 256, 6), 'image/png'), {
    format: 'PNG',
    width: 512,
    height: 256,
    channels: 4,
    channelLabel: 'RGBA',
  });
  assert.equal(inspectTextureHeader(pngHeader(32, 32, 0), 'image/png').channelLabel, 'grayscale');
});

test('inspects JPEG dimensions and component count', () => {
  assert.deepEqual(inspectTextureHeader(jpegHeader(1024, 512), 'image/jpeg'), {
    format: 'JPEG',
    width: 1024,
    height: 512,
    channels: 3,
    channelLabel: 'RGB',
  });
});

test('rejects unsupported or malformed image headers', () => {
  assert.throws(() => inspectTextureHeader(Buffer.from('not an image'), 'image/png'), /PNG signature/);
  assert.throws(() => inspectTextureHeader(Buffer.from('not an image'), 'image/webp'), /Unsupported texture format/);
});

test('accepts bounded color textures and rejects excessive resolution or file size', () => {
  const info = { format: 'PNG', width: 1024, height: 1024, channels: 4, channelLabel: 'RGBA' };
  assert.equal(validateTextureImage(info, { size: 1024, name: 'albedo.png' }, 'baseColor').accepted, true);
  assert.throws(() => validateTextureImage({ ...info, width: 8192 }, { size: 1024 }, 'normal'), /maximum dimension/);
  assert.throws(() => validateTextureImage(info, { size: 40 * 1024 * 1024 }, 'roughness'), /file size limit/);
});

test('enforces aggregate decoded-pixel budget and reports estimated GPU memory', () => {
  const maps = Array.from({ length: 6 }, () => ({ width: 1024, height: 1024 }));
  assert.equal(validateTextureBudget(maps).accepted, true);
  assert.equal(validateTextureBudget([...maps, { width: 2048, height: 2048 }]).accepted, false);
  assert.equal(estimateTextureMemoryBytes(1024, 1024), 5_592_406);
});
