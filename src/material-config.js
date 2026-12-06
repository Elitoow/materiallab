const CONFIG_VERSION = 1;
const CONFIG_MAX_BYTES = 1_048_576;
const MATERIAL_IDS = ['A', 'B'];
const MAP_IDS = ['baseColor', 'normal', 'roughness', 'metallic', 'ambientOcclusion', 'orm'];
const PARAMETER_RANGES = Object.freeze({
  normalStrength: [0, 2],
  roughness: [0, 1],
  metalness: [0, 1],
  aoIntensity: [0, 1],
});
const LIGHTING_RANGES = Object.freeze({
  key: [0, 5],
  fill: [0, 4],
  environment: [0, 2],
  angle: [0, 360],
});

function boundedNumber(value, name, [minimum, maximum]) {
  if (!Number.isFinite(value) || value < minimum || value > maximum) throw new Error(`Invalid ${name} value.`);
  return value;
}

function normalizeMapRecord(record, id) {
  if (record == null) return null;
  if (typeof record !== 'object' || Array.isArray(record)) throw new Error(`Invalid ${id} map metadata.`);
  const fileName = record.fileName;
  if (typeof fileName !== 'string' || !fileName.trim() || fileName !== fileName.trim() || /[\\/\0]/.test(fileName) || fileName === '.' || fileName === '..') {
    throw new Error(`Invalid ${id} map filename or path.`);
  }
  const width = Number(record.width), height = Number(record.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 16384 || height > 16384) {
    throw new Error(`Invalid ${id} map dimensions.`);
  }
  const format = typeof record.format === 'string' && ['PNG', 'JPEG', 'Synthetic canvas'].includes(record.format) ? record.format : null;
  return { fileName, width, height, format };
}

function normalizeMaterial(material, id) {
  if (!material || typeof material !== 'object' || Array.isArray(material)) throw new Error(`Material ${id} is required.`);
  const parameters = material.parameters;
  if (!parameters || typeof parameters !== 'object') throw new Error(`Material ${id} parameters are required.`);
  if (typeof parameters.tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(parameters.tint)) throw new Error(`Invalid ${id} tint.`);
  const normalizedParameters = { tint: parameters.tint.toLowerCase() };
  for (const [key, range] of Object.entries(PARAMETER_RANGES)) normalizedParameters[key] = boundedNumber(parameters[key], `${id} ${key}`, range);
  const maps = {};
  for (const mapId of MAP_IDS) maps[mapId] = normalizeMapRecord(material.maps?.[mapId] ?? null, `${id} ${mapId}`);
  const name = typeof material.name === 'string' && material.name.trim() ? material.name.trim().slice(0, 100) : `Material ${id}`;
  const preset = material.preset == null ? null : typeof material.preset === 'string' && material.preset.length <= 40 ? material.preset : null;
  return { name, preset, parameters: normalizedParameters, maps };
}

function normalizeConfig(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.schema !== 'materiallab.material-config' || value.version !== CONFIG_VERSION) {
    throw new Error('Unsupported MaterialLab configuration format or version.');
  }
  if (!MATERIAL_IDS.includes(value.selected)) throw new Error('Invalid selected material.');
  const lighting = {};
  for (const [key, range] of Object.entries(LIGHTING_RANGES)) lighting[key] = boundedNumber(value.lighting?.[key], `lighting ${key}`, range);
  const materials = Object.fromEntries(MATERIAL_IDS.map(id => [id, normalizeMaterial(value.materials?.[id], id)]));
  return { schema: 'materiallab.material-config', version: CONFIG_VERSION, selected: value.selected, lighting, materials, texturePayloadsIncluded: false, requiresTextureReselection: true };
}

export function buildMaterialConfig(input) {
  const normalized = normalizeConfig({ ...input, schema: 'materiallab.material-config', version: CONFIG_VERSION });
  return JSON.stringify(normalized, null, 2);
}

export function parseMaterialConfig(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).byteLength > CONFIG_MAX_BYTES) throw new Error('Material configuration exceeds the 1 MiB size limit.');
  let value;
  try { value = JSON.parse(text); } catch { throw new Error('Material configuration is not valid JSON.'); }
  return normalizeConfig(value);
}
