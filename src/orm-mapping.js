const channels = Object.freeze({
  baseColor: null,
  normal: null,
  roughness: 'green',
  metallic: 'blue',
  ambientOcclusion: 'red',
});

export function resolvePbrTextureBindings({ maps = {}, orm = null } = {}) {
  return Object.fromEntries(Object.entries(channels).map(([slot, channel]) => {
    const individual = maps[slot] ?? null;
    const texture = individual ?? (channel && orm ? orm : null);
    return [slot, { texture, channel, source: individual ? 'individual' : texture ? 'ORM' : 'missing' }];
  }));
}
