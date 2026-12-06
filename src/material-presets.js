const PRESETS = Object.freeze({
  metal: Object.freeze({ id: 'metal', name: 'Brushed steel', tint: '#aeb7bb', roughness: 0.28, metalness: 0.92, aoIntensity: 0.72, normalStrength: 0.8, pattern: 'striated', palette: [102, 112, 119], variation: 46, source: 'procedural synthetic' }),
  wood: Object.freeze({ id: 'wood', name: 'Weathered wood', tint: '#9b6b45', roughness: 0.82, metalness: 0.02, aoIntensity: 0.74, normalStrength: 1.1, pattern: 'grain', palette: [117, 77, 48], variation: 75, source: 'procedural synthetic' }),
  concrete: Object.freeze({ id: 'concrete', name: 'Cast concrete', tint: '#a4a29a', roughness: 0.91, metalness: 0.01, aoIntensity: 0.84, normalStrength: 0.7, pattern: 'mottled', palette: [138, 139, 132], variation: 58, source: 'procedural synthetic' }),
  asphalt: Object.freeze({ id: 'asphalt', name: 'Fine asphalt', tint: '#747779', roughness: 0.94, metalness: 0.01, aoIntensity: 0.7, normalStrength: 0.45, pattern: 'aggregate', palette: [55, 60, 63], variation: 42, source: 'procedural synthetic' }),
  brick: Object.freeze({ id: 'brick', name: 'Kiln brick', tint: '#a35f49', roughness: 0.88, metalness: 0.01, aoIntensity: 0.9, normalStrength: 1.3, pattern: 'brick', palette: [145, 75, 57], variation: 72, source: 'procedural synthetic' }),
  plastic: Object.freeze({ id: 'plastic', name: 'Molded polymer', tint: '#4e858b', roughness: 0.34, metalness: 0.04, aoIntensity: 0.45, normalStrength: 0.25, pattern: 'smooth', palette: [57, 123, 129], variation: 28, source: 'procedural synthetic' }),
});

export function listMaterialPresets() {
  return Object.values(PRESETS).map(preset => ({ ...preset }));
}

export function getMaterialPreset(id) {
  const preset = PRESETS[id];
  if (!preset) throw new Error(`Unknown synthetic material preset: ${id}`);
  return { ...preset };
}
