const MAP_BINDINGS = Object.freeze({
  baseColor: 'map',
  normal: 'normalMap',
  roughness: 'roughnessMap',
  metallic: 'metalnessMap',
  ambientOcclusion: 'aoMap',
});

export function applyPbrMaps(material, maps) {
  for (const [slot, property] of Object.entries(MAP_BINDINGS)) {
    material[property] = maps[slot] ?? null;
  }
  material.needsUpdate = true;
  return material;
}

export { MAP_BINDINGS };
