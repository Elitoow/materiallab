export const MAX_TEXTURE_FILE_BYTES = 32 * 1024 * 1024;
export const MAX_TEXTURE_DIMENSION = 4096;
export const MAX_TOTAL_TEXTURE_PIXELS = 8_388_608;
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

function asBytes(input) {
  if (input instanceof Uint8Array) return input;
  return new Uint8Array(input);
}

export function inspectTextureHeader(input, mimeType) {
  const bytes = asBytes(input);

  if (mimeType === 'image/png') {
    if (bytes.length < 26 || !PNG_SIGNATURE.every((value, index) => bytes[index] === value)) {
      throw new Error('PNG signature or IHDR header is invalid.');
    }
    if (String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') {
      throw new Error('PNG IHDR header is missing.');
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    const colorType = bytes[25];
    const channelInfo = {
      0: [1, 'grayscale'],
      2: [3, 'RGB'],
      3: [1, 'indexed color'],
      4: [2, 'grayscale + alpha'],
      6: [4, 'RGBA'],
    }[colorType];
    if (!channelInfo) throw new Error('PNG color type is invalid.');
    return { format: 'PNG', width, height, channels: channelInfo[0], channelLabel: channelInfo[1] };
  }

  if (mimeType === 'image/jpeg') {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      throw new Error('JPEG signature is invalid.');
    }
    let offset = 2;
    while (offset + 3 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (bytes[offset] === 0xff) offset += 1;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 1 >= bytes.length) break;
      const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
      const isStartOfFrame = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker);
      if (isStartOfFrame) {
        if (segmentLength < 8 || offset + segmentLength > bytes.length) break;
        const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
        const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
        const channels = bytes[offset + 7];
        const channelLabel = channels === 1 ? 'grayscale' : channels === 3 ? 'RGB' : `${channels}-component`;
        return { format: 'JPEG', width, height, channels, channelLabel };
      }
      offset += segmentLength;
    }
    throw new Error('JPEG frame header is missing or incomplete.');
  }

  throw new Error('Unsupported texture format. Choose PNG or JPEG.');
}

export function estimateTextureMemoryBytes(width, height) {
  return Math.ceil(width * height * 4 * (4 / 3));
}

export function validateTextureImage(info, file, role) {
  if (!Number.isInteger(info.width) || !Number.isInteger(info.height) || info.width < 1 || info.height < 1) {
    throw new Error('Texture dimensions must be positive integers.');
  }
  if (Math.max(info.width, info.height) > MAX_TEXTURE_DIMENSION) {
    throw new Error(`Texture exceeds the maximum dimension of ${MAX_TEXTURE_DIMENSION}px.`);
  }
  if (file.size > MAX_TEXTURE_FILE_BYTES) {
    throw new Error('Texture exceeds the 32 MiB file size limit.');
  }
  const warnings = [];
  if (role === 'baseColor' && info.channels < 3) warnings.push('Base color is grayscale; the map will render without chroma.');
  if (role === 'normal' && info.channels < 3) warnings.push('Normal maps need at least three color channels.');
  return {
    accepted: true,
    warnings,
    estimatedGpuBytes: estimateTextureMemoryBytes(info.width, info.height),
  };
}

export function validateTextureBudget(maps) {
  const totalPixels = maps.reduce((sum, map) => sum + map.width * map.height, 0);
  return {
    accepted: totalPixels <= MAX_TOTAL_TEXTURE_PIXELS,
    totalPixels,
    maximumPixels: MAX_TOTAL_TEXTURE_PIXELS,
    estimatedGpuBytes: maps.reduce((sum, map) => sum + estimateTextureMemoryBytes(map.width, map.height), 0),
  };
}
