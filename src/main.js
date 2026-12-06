import * as THREE from 'three';
import './style.css';
import { PbrViewport } from './pbr-viewport.js';
import { createSyntheticDemoMaps } from './demo-material.js';
import { getMaterialPreset, listMaterialPresets } from './material-presets.js';
import { resolvePbrTextureBindings } from './orm-mapping.js';
import { buildMaterialConfig, parseMaterialConfig } from './material-config.js';
import {
  MAX_TEXTURE_FILE_BYTES,
  inspectTextureHeader,
  validateTextureBudget,
  validateTextureImage,
  estimateTextureMemoryBytes,
} from './texture-diagnostics.js';

const slots = [
  { key: 'baseColor', title: 'Base color', subtitle: 'Albedo · sRGB', swatch: 'swatch-color', channel: 'rgb' },
  { key: 'normal', title: 'Normal', subtitle: 'Tangent space · OpenGL +Y', swatch: 'swatch-normal', channel: 'rgb' },
  { key: 'roughness', title: 'Roughness', subtitle: 'Green channel · linear', swatch: 'swatch-roughness', channel: 'green' },
  { key: 'metallic', title: 'Metallic', subtitle: 'Blue channel · linear', swatch: 'swatch-metallic', channel: 'blue' },
  { key: 'ambientOcclusion', title: 'Ambient occlusion', subtitle: 'Red channel · UV2', swatch: 'swatch-ao', channel: 'red' },
];
const materialIds = ['A', 'B'];
const emptyMaps = () => Object.fromEntries([...slots.map(({ key }) => key), 'orm'].map(key => [key, { texture: null, info: null, fileName: 'No map loaded', enabled: true, objectUrl: null }]));
const defaultParameters = preset => ({
  tint: preset.tint,
  normalStrength: preset.normalStrength,
  roughness: preset.roughness,
  metalness: preset.metalness,
  aoIntensity: preset.aoIntensity,
  normalDx: false,
});
const materialState = Object.fromEntries(materialIds.map((id, index) => {
  const preset = getMaterialPreset(index === 0 ? 'metal' : 'wood');
  return [id, { maps: emptyMaps(), parameters: defaultParameters(preset), name: preset.name, preset: preset.id, expectedMaps: {} }];
}));
let selectedMaterial = 'A';
let state = materialState[selectedMaterial].maps;
let viewerA;
let viewerB;
let toastTimeout;
let geometryName = 'sphere';
let sharedLighting = { key: 2.4, fill: 1.2, environment: 1, angle: 35 };

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const mapList = $('#map-slots');
const diagnosticGrid = $('#diagnostics-grid');
const warning = $('#diagnostic-warning');
const toast = $('#toast');
const viewers = { A: null, B: null };

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 3600);
}

function setViewerMaps(id) {
  const maps = materialState[id].maps;
  const bindings = resolvePbrTextureBindings({
    maps: Object.fromEntries(slots.map(({ key }) => [key, maps[key].enabled ? maps[key].texture : null])),
    orm: maps.orm.enabled ? maps.orm.texture : null,
  });
  for (const slot of slots) if (!maps[slot.key].enabled) bindings[slot.key].texture = null;
  viewers[id]?.setMaps(Object.fromEntries(Object.entries(bindings).map(([key, binding]) => [key, binding.texture])));
}

function releaseMap(entry) {
  if (entry?.texture) entry.texture.dispose();
  if (entry?.texture?.image instanceof ImageBitmap) entry.texture.image.close();
  if (entry?.objectUrl) URL.revokeObjectURL(entry.objectUrl);
}

function releaseMaterialMaps(id) {
  for (const entry of Object.values(materialState[id].maps)) releaseMap(entry);
  materialState[id].maps = emptyMaps();
  if (id === selectedMaterial) state = materialState[id].maps;
}

function gpuBytes(entry) {
  if (!entry?.info) return 0;
  return estimateTextureMemoryBytes(entry.info.width, entry.info.height);
}

function bytesLabel(bytes) {
  if (!bytes) return '—';
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MiB` : `${Math.ceil(bytes / 1024)} KiB`;
}

function mapCard(slot) {
  const card = make('article', 'map-card');
  card.dataset.slot = slot.key;
  const top = make('div', 'map-card-top');
  const swatch = make('span', `map-swatch ${slot.swatch}`);
  const labels = make('div', 'map-labels');
  labels.append(make('strong', '', slot.title), make('small', '', slot.subtitle));
  const toggleLabel = make('label', 'map-toggle');
  toggleLabel.setAttribute('aria-label', `Enable ${slot.title} map`);
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.checked = true;
  toggle.dataset.mapEnabled = slot.key;
  toggle.setAttribute('aria-label', `Enable ${slot.title} map`);
  toggleLabel.append(toggle, make('i'));
  top.append(swatch, labels, toggleLabel);
  const status = make('div', 'map-file-name', 'No map loaded');
  status.dataset.mapStatus = slot.key;
  const footer = make('div', 'map-card-footer');
  const view = make('button', 'text-button map-view-button', 'View');
  view.type = 'button';
  view.dataset.mapView = slot.key;
  view.disabled = true;
  const fileLabel = make('label', 'upload-button', 'Choose file');
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,.png,.jpg,.jpeg';
  input.hidden = true;
  input.dataset.mapInput = slot.key;
  fileLabel.append(input);
  const dimensions = make('span', 'map-dimensions', '—');
  dimensions.dataset.mapDimensions = slot.key;
  footer.append(view, fileLabel, dimensions);
  card.append(top, status, footer);
  return card;
}

function populatePresetSelectors() {
  for (const select of $$('[data-sample]')) {
    for (const preset of listMaterialPresets()) select.add(new Option(preset.name, preset.id));
    select.value = materialState[select.dataset.sample].preset;
  }
}

function mapMetadata(entry) {
  if (!entry?.info) return null;
  return { fileName: entry.fileName, width: entry.info.width, height: entry.info.height, format: entry.info.format };
}

function effectiveMapEntry(id, slotKey) {
  const maps = materialState[id].maps;
  if (!maps[slotKey].enabled) return { ...maps[slotKey], source: 'disabled' };
  return maps[slotKey].texture ? { ...maps[slotKey], source: 'individual' } : maps.orm.texture ? { ...maps.orm, source: 'ORM' } : { ...maps[slotKey], source: 'missing' };
}

function updateMapCards() {
  for (const slot of slots) {
    const individual = state[slot.key];
    const entry = effectiveMapEntry(selectedMaterial, slot.key);
    const label = entry.source === 'disabled' ? `Disabled · ${individual.texture ? individual.fileName : 'map'}` : individual.texture ? individual.fileName : entry.source === 'ORM' ? `Packed ORM · ${entry.fileName}` : 'No map loaded';
    $(`[data-map-status="${slot.key}"]`).textContent = label;
    $(`[data-map-dimensions="${slot.key}"]`).textContent = entry.info ? `${entry.info.width} × ${entry.info.height}` : '—';
    $(`[data-map-enabled="${slot.key}"]`).checked = individual.enabled;
    $(`[data-map-view="${slot.key}"]`).disabled = !entry.texture;
    const expected = materialState[selectedMaterial].expectedMaps[slot.key];
    $(`[data-map-status="${slot.key}"]`).title = expected && !entry.texture ? `Expected ${expected.fileName}; reselect this texture because JSON configurations do not embed images.` : label;
  }
  $('#orm-status').textContent = state.orm.texture ? state.orm.fileName : 'No packed map loaded';
  $('#orm-dimensions').textContent = state.orm.info ? `${state.orm.info.width} × ${state.orm.info.height}` : '';
}

function activeMaps(id) {
  const maps = materialState[id].maps;
  const bindings = resolvePbrTextureBindings({
    maps: Object.fromEntries(slots.map(({ key }) => [key, maps[key].enabled ? maps[key].texture : null])),
    orm: maps.orm.enabled ? maps.orm.texture : null,
  });
  for (const slot of slots) if (!maps[slot.key].enabled) bindings[slot.key].texture = null;
  return Object.fromEntries(Object.entries(bindings).map(([key, binding]) => [key, binding.texture]));
}

function loadSample(id = selectedMaterial, announce = true, presetId = null) {
  const chosen = presetId ?? materialState[id].preset ?? (id === 'A' ? 'metal' : 'wood');
  const preset = getMaterialPreset(chosen);
  releaseMaterialMaps(id);
  const demoMaps = createSyntheticDemoMaps(chosen);
  for (const slot of slots) {
    const texture = demoMaps[slot.key];
    const info = { format: 'Synthetic canvas', width: 512, height: 512, channels: 4, channelLabel: 'RGBA' };
    materialState[id].maps[slot.key] = { texture, info, fileName: 'Procedural demo map', enabled: true, objectUrl: null };
  }
  materialState[id].parameters = defaultParameters(preset);
  materialState[id].name = preset.name;
  materialState[id].preset = chosen;
  materialState[id].expectedMaps = {};
  if (id === selectedMaterial) {
    state = materialState[id].maps;
    setSelectedControls();
    updateMapCards();
    renderDiagnostics();
  }
  setViewerMaps(id);
  applyParameters(id);
  const heading = $(`[data-material-panel="${id}"] h3`);
  heading.textContent = preset.name;
  $(`[data-sample="${id}"]`).value = chosen;
  updateReadouts();
  if (announce) showToast(`${preset.name} loaded into Material ${id}.`);
}

async function loadUserTexture(slotKey, file, target = selectedMaterial) {
  let objectUrl;
  try {
    if (file.size > MAX_TEXTURE_FILE_BYTES) throw new Error('Texture exceeds the 32 MiB file size limit.');
    const mime = file.type || (/\.jpe?g$/i.test(file.name) ? 'image/jpeg' : 'image/png');
    const header = inspectTextureHeader(await file.slice(0, 65536).arrayBuffer(), mime);
    const validation = validateTextureImage(header, file, slotKey);
    const mapSet = materialState[target].maps;
    const nextBudgetMaps = Object.values(mapSet)
      .filter(entry => entry.texture && entry !== mapSet[slotKey] && (slotKey === 'orm' || entry !== mapSet.orm))
      .map(entry => entry.info)
      .concat(header);
    const budget = validateTextureBudget(nextBudgetMaps);
    if (!budget.accepted) throw new Error('Texture set exceeds the 8.4 million decoded-pixel workspace budget.');

    objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.decoding = 'async';
    image.src = objectUrl;
    try { await image.decode(); } catch { throw new Error('The selected image could not be decoded.'); }
    if (image.naturalWidth !== header.width || image.naturalHeight !== header.height) throw new Error('Image dimensions do not match its file header.');

    const texture = new THREE.Texture(image);
    texture.name = file.name;
    texture.colorSpace = slotKey === 'baseColor' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.userData = header;
    texture.needsUpdate = true;
    if (slotKey === 'orm') {
      for (const role of ['roughness', 'metallic', 'ambientOcclusion']) {
        releaseMap(mapSet[role]);
        mapSet[role] = emptyMaps()[role];
        materialState[target].expectedMaps[role] = null;
      }
    }
    releaseMap(mapSet[slotKey]);
    mapSet[slotKey] = { texture, info: header, fileName: file.name, enabled: true, objectUrl };
    materialState[target].expectedMaps[slotKey] = null;
    objectUrl = null;
    setViewerMaps(target);
    if (target === selectedMaterial) {
      state = mapSet;
      updateMapCards();
      renderDiagnostics();
    }
    updateReadouts();
    const note = validation.warnings.length ? ` ${validation.warnings.join(' ')}` : '';
    if (note) {
      warning.textContent = `${warning.hidden ? '' : `${warning.textContent} `}${note}`.trim();
      warning.hidden = false;
    }
    showToast(`${slots.find(item => item.key === slotKey)?.title ?? 'Packed ORM'} map loaded locally.${note}`, Boolean(note));
  } catch (error) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    warning.textContent = error.message;
    warning.hidden = false;
    showToast(error.message, true);
  }
}

function configureMapInputs() {
  for (const slot of slots) {
    const card = mapCard(slot);
    mapList.append(card);
    const input = card.querySelector('[data-map-input]');
    card.querySelector('.upload-button').addEventListener('click', event => { event.preventDefault(); input.click(); });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.value = '';
      if (file) await loadUserTexture(slot.key, file);
    });
    card.querySelector('[data-map-enabled]').addEventListener('change', event => {
      state[slot.key].enabled = event.currentTarget.checked;
      setViewerMaps(selectedMaterial);
      updateReadouts();
    });
    card.querySelector('[data-map-view]').addEventListener('click', () => showMapPreview(slot.key));
  }
  $('#orm-input').addEventListener('change', async event => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) await loadUserTexture('orm', file);
  });
  $('#clear-orm').addEventListener('click', () => {
    releaseMap(state.orm);
    state.orm = emptyMaps().orm;
    setViewerMaps(selectedMaterial);
    updateMapCards();
    renderDiagnostics();
    updateReadouts();
  });
}

function showMapPreview(slotKey) {
  const slot = slots.find(item => item.key === slotKey);
  const entry = effectiveMapEntry(selectedMaterial, slotKey);
  if (!entry.texture?.image) return;
  const canvas = $('#map-preview-canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(entry.texture.image, 0, 0, canvas.width, canvas.height);
  let channel = null;
  if (slot.channel === 'red') channel = 0;
  if (slot.channel === 'green') channel = 1;
  if (slot.channel === 'blue') channel = 2;
  if (entry.source === 'ORM' && channel !== null) {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < pixels.data.length; index += 4) {
      const value = pixels.data[index + channel];
      pixels.data[index] = value; pixels.data[index + 1] = value; pixels.data[index + 2] = value;
    }
    context.putImageData(pixels, 0, 0);
  }
  $('#map-preview-title').textContent = `${slot.title} · Material ${selectedMaterial}`;
  const channelLabel = slot.channel === 'rgb' ? 'RGB channels' : `${slot.channel} channel`;
  $('#map-preview-info').textContent = `${entry.fileName} · ${entry.info.width} × ${entry.info.height} · ${entry.source === 'ORM' ? `packed ORM ${channelLabel} preview` : `${channelLabel} preview`} · ${slot.key === 'baseColor' ? 'sRGB' : 'linear / non-color'}`;
  $('#map-preview').showModal();
}

function diagnosticEntry(id, slot) {
  const effective = effectiveMapEntry(id, slot.key);
  const expected = materialState[id].expectedMaps[slot.key];
  const status = effective.source === 'disabled' ? 'Disabled map' : !effective.texture ? expected ? `Missing · reselect ${expected.fileName}` : 'Missing map' : `${effective.source === 'ORM' ? 'Packed ORM' : 'Individual'} · ${effective.fileName}`;
  const used = slot.channel === 'rgb' ? slot.key === 'baseColor' ? 'RGB · sRGB' : 'RGB tangent space' : `${slot.channel} channel · linear`;
  return { slot, effective, expected, status, used };
}

function renderDiagnostics() {
  diagnosticGrid.replaceChildren();
  const diagnostics = slots.map(slot => diagnosticEntry(selectedMaterial, slot));
  for (const item of diagnostics) {
    const card = make('article', 'diagnostic-cell');
    card.dataset.diagnosticSlot = item.slot.key;
    const header = make('div', 'diagnostic-cell-header');
    header.append(make('span', `map-swatch ${item.slot.swatch}`), make('strong', '', item.slot.title));
    const details = make('p', 'diagnostic-file', item.status);
    const data = make('div', 'diagnostic-meta');
    const info = item.effective.info;
    data.append(make('span', '', info ? `${info.width} × ${info.height}` : 'No dimensions'),
      make('span', '', info ? info.channelLabel : 'No channels'),
      make('span', '', info ? `${info.format} · ~${bytesLabel(gpuBytes(item.effective))} GPU` : 'Not allocated'));
    const channel = make('span', 'space-badge', item.used);
    card.append(header, details, data, channel);
    diagnosticGrid.append(card);
  }
  const orm = state.orm;
  const ormCard = make('article', 'diagnostic-cell diagnostic-cell-orm');
  ormCard.dataset.diagnosticSlot = 'orm';
  const ormHeader = make('div', 'diagnostic-cell-header');
  ormHeader.append(make('span', 'map-swatch swatch-roughness'), make('strong', '', 'Packed ORM'));
  ormCard.append(ormHeader, make('p', 'diagnostic-file', orm.texture ? orm.fileName : 'Not loaded'), make('div', 'diagnostic-meta', orm.info ? `${orm.info.width} × ${orm.info.height} · ${orm.info.channelLabel}` : 'No texture'), make('span', 'space-badge', 'R AO · G Rough · B Metal'));
  diagnosticGrid.append(ormCard);

  const missing = diagnostics.filter(item => !item.effective.texture).map(item => item.slot.title);
  const resolutions = [...new Set(diagnostics.filter(item => item.effective.info).map(item => `${item.effective.info.width} × ${item.effective.info.height}`))];
  const messages = [];
  if (missing.length) messages.push(`Missing maps: ${missing.join(', ')}.`);
  if (resolutions.length > 1) messages.push(`Resolution mismatch: loaded maps have ${resolutions.join(', ')}. UV tiling and texel density are not automatically reconciled.`);
  if (orm.texture) messages.push('Packed ORM convention is applied: red = ambient occlusion, green = roughness, blue = metallic. Individual role maps override their ORM channel.');
  warning.textContent = messages.join(' ');
  warning.hidden = messages.length === 0;
  const imported = diagnostics.filter(item => item.effective.texture && item.effective.info.format !== 'Synthetic canvas').length;
  $('#audit-summary').textContent = `${imported} imported maps · Material ${selectedMaterial} · local`;
}

function updateReadouts() {
  for (const id of materialIds) {
    const maps = activeMaps(id);
    const active = Object.values(maps).filter(Boolean).length;
    const memory = validateTextureBudget(Object.values(materialState[id].maps).filter(item => item.texture).map(item => item.info));
    $(`[data-material-maps="${id}"]`).textContent = `${active} / 5 maps active`;
    $(`[data-material-memory="${id}"]`).textContent = `~ ${bytesLabel(memory.estimatedGpuBytes)}`;
  }
  const maps = activeMaps(selectedMaterial);
  $('#active-map-count').textContent = `${Object.values(maps).filter(Boolean).length} / 5`;
  const budget = validateTextureBudget(Object.values(state).filter(item => item.texture).map(item => item.info));
  $('#memory-estimate').textContent = `~ ${bytesLabel(budget.estimatedGpuBytes)}`;
}

function value(id) { return Number($(id).value); }

function applyParameters(id) {
  const parameters = materialState[id].parameters;
  viewers[id]?.setNormalConvention(parameters.normalDx);
  viewers[id]?.setSurface(parameters);
}

function applyLighting() {
  viewers.A?.setLighting(sharedLighting);
  viewers.B?.setLighting(sharedLighting);
}

function setSelectedControls() {
  const parameters = materialState[selectedMaterial].parameters;
  $('#base-tint').value = parameters.tint;
  $('#normal-strength').value = parameters.normalStrength;
  $('#roughness-value').value = parameters.roughness;
  $('#metalness-value').value = parameters.metalness;
  $('#ao-strength').value = parameters.aoIntensity;
  $('#normal-dx').checked = parameters.normalDx;
  updateControls();
}

function updateControls() {
  const parameters = materialState[selectedMaterial].parameters;
  parameters.tint = $('#base-tint').value;
  parameters.normalStrength = value('#normal-strength');
  parameters.roughness = value('#roughness-value');
  parameters.metalness = value('#metalness-value');
  parameters.aoIntensity = value('#ao-strength');
  parameters.normalDx = $('#normal-dx').checked;
  sharedLighting = { key: value('#key-light'), fill: value('#fill-light'), environment: value('#environment-light'), angle: value('#light-angle') };
  const outputs = {
    '#normal-strength-value': parameters.normalStrength.toFixed(1),
    '#roughness-value-value': parameters.roughness.toFixed(2),
    '#metalness-value-value': parameters.metalness.toFixed(2),
    '#ao-strength-value': parameters.aoIntensity.toFixed(2),
    '#key-light-value': sharedLighting.key.toFixed(1),
    '#fill-light-value': sharedLighting.fill.toFixed(1),
    '#environment-light-value': sharedLighting.environment.toFixed(2),
    '#light-angle-value': `${sharedLighting.angle}°`,
  };
  for (const [selector, text] of Object.entries(outputs)) $(selector).textContent = text;
  for (const id of materialIds) applyParameters(id);
  applyLighting();
}

function selectMaterialTarget(id) {
  if (!materialIds.includes(id)) return;
  selectedMaterial = id;
  state = materialState[id].maps;
  for (const button of $$('[data-target]')) {
    const active = button.dataset.target === id;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  for (const panel of $$('[data-material-panel]')) panel.classList.toggle('selected', panel.dataset.materialPanel === id);
  setSelectedControls();
  updateMapCards();
  renderDiagnostics();
  updateReadouts();
}

function syncCamera(source, target) {
  if (!source || !target) return;
  const pose = source.getCameraPose();
  target.setCameraPose(pose);
}

function wireCameraSync() {
  viewerA.controls.enableDamping = false;
  viewerB.controls.enableDamping = false;
  viewerA.controls.addEventListener('change', () => syncCamera(viewerA, viewerB));
  viewerB.controls.addEventListener('change', () => syncCamera(viewerB, viewerA));
}

function attachContextStatus(viewer, id) {
  viewer.canvas.addEventListener('materiallab-context-status', event => {
    const status = event.detail.state;
    $('.render-state').textContent = status === 'lost' ? `WEBGL CONTEXT LOST · ${id}` : 'WEBGL READY';
    $('.render-state').classList.toggle('context-lost', status === 'lost');
  });
}

function updateComparisonGeometry(name) {
  geometryName = name;
  viewerA?.replaceGeometry(name);
  viewerB?.replaceGeometry(name);
  $('#scene').dataset.geometry = name;
  $('#scene-b').dataset.geometry = name;
  $$('.shape-button').forEach(button => {
    const active = button.dataset.geometry === name;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function resetCamera() {
  viewerA?.resetCamera();
  syncCamera(viewerA, viewerB);
}

function configSnapshot() {
  return {
    selected: selectedMaterial,
    lighting: sharedLighting,
    materials: Object.fromEntries(materialIds.map(id => {
      const record = materialState[id];
      const maps = Object.fromEntries([...slots.map(({ key }) => key), 'orm'].map(key => [key, mapMetadata(record.maps[key]) ?? record.expectedMaps[key] ?? null]));
      return [id, { name: record.name, preset: record.preset, parameters: record.parameters, maps }];
    })),
  };
}

function downloadJson(name, value) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function importConfiguration(file) {
  try {
    if (file.size > 1_048_576) throw new Error('Material configuration exceeds the 1 MiB size limit.');
    const config = parseMaterialConfig(await file.text());
    for (const id of materialIds) {
      const incoming = config.materials[id];
      const existing = materialState[id];
      existing.parameters = { ...incoming.parameters, normalDx: existing.parameters.normalDx };
      existing.name = incoming.name;
      existing.preset = incoming.preset && listMaterialPresets().some(item => item.id === incoming.preset) ? incoming.preset : null;
      existing.expectedMaps = incoming.maps;
      $(`[data-material-panel="${id}"] h3`).textContent = incoming.name;
      $(`[data-sample="${id}"]`).value = existing.preset ?? '';
      applyParameters(id);
    }
    sharedLighting = config.lighting;
    $('#key-light').value = sharedLighting.key;
    $('#fill-light').value = sharedLighting.fill;
    $('#environment-light').value = sharedLighting.environment;
    $('#light-angle').value = sharedLighting.angle;
    selectMaterialTarget(config.selected);
    showToast('Material configuration restored. Texture bytes are not embedded; missing files must be selected again.');
  } catch (error) {
    showToast(error.message, true);
    warning.textContent = error.message;
    warning.hidden = false;
  }
}

function exportDiagnostics() {
  const materials = Object.fromEntries(materialIds.map(id => [id, {
    name: materialState[id].name,
    geometry: geometryName,
    maps: Object.fromEntries(slots.map(slot => {
      const item = diagnosticEntry(id, slot);
      return [slot.key, { status: item.status, source: item.effective.source, dimensions: item.effective.info ? { width: item.effective.info.width, height: item.effective.info.height } : null, channels: item.effective.info?.channelLabel ?? null, channelUsed: item.used, colorSpace: slot.key === 'baseColor' ? 'sRGB' : 'linear / non-color', estimatedGpuBytes: gpuBytes(item.effective) }];
    })),
    packedOrm: mapMetadata(materialState[id].maps.orm),
  }]));
  downloadJson('materiallab-map-diagnostics.json', { version: 1, materials, sharedLighting });
}

function resetWorkspace() {
  loadSample('A', false, 'metal');
  loadSample('B', false, 'wood');
  selectMaterialTarget('A');
  updateComparisonGeometry('sphere');
  resetCamera();
}

function configureMaterialControls() {
  for (const button of $$('[data-target]')) button.addEventListener('click', () => selectMaterialTarget(button.dataset.target));
  for (const select of $$('[data-sample]')) select.addEventListener('change', () => loadSample(select.dataset.sample, true, select.value));
  $('#load-demo').addEventListener('click', () => loadSample(selectedMaterial));
  $('#reset-material').addEventListener('click', () => {
    const record = materialState[selectedMaterial];
    record.parameters = defaultParameters(getMaterialPreset(record.preset ?? (selectedMaterial === 'A' ? 'metal' : 'wood')));
    setSelectedControls();
  });
  $('#reset-camera').addEventListener('click', resetCamera);
  $('#reset-all').addEventListener('click', resetWorkspace);
  $('#base-tint').addEventListener('input', updateControls);
  $('#normal-dx').addEventListener('change', updateControls);
  for (const id of ['#normal-strength', '#roughness-value', '#metalness-value', '#ao-strength', '#key-light', '#fill-light', '#environment-light', '#light-angle']) $(id).addEventListener('input', updateControls);
  $$('.shape-button').forEach(button => button.addEventListener('click', () => updateComparisonGeometry(button.dataset.geometry)));
  $('#export-config').addEventListener('click', () => {
    try { downloadJson('materiallab-material-config.json', JSON.parse(buildMaterialConfig(configSnapshot()))); }
    catch (error) { showToast(error.message, true); }
  });
  $('#import-config-file').addEventListener('change', async event => {
    const file = event.currentTarget.files?.[0]; event.currentTarget.value = '';
    if (file) await importConfiguration(file);
  });
  $('#export-diagnostics').addEventListener('click', exportDiagnostics);
  configureMapInputs();
}

populatePresetSelectors();
configureMaterialControls();
try {
  viewerA = new PbrViewport($('#scene'));
  viewerB = new PbrViewport($('#scene-b'));
  viewers.A = viewerA;
  viewers.B = viewerB;
  wireCameraSync();
  attachContextStatus(viewerA, 'A');
  attachContextStatus(viewerB, 'B');
  $('#webgl-error').hidden = true;
  updateComparisonGeometry(geometryName);
  loadSample('A', false, 'metal');
  loadSample('B', false, 'wood');
  setSelectedControls();
  updateMapCards();
  renderDiagnostics();
} catch (error) {
  console.error('MaterialLab could not initialize WebGL:', error);
  $('#webgl-error').hidden = false;
  $('.render-state').textContent = 'WEBGL UNAVAILABLE';
}
$('#reset-all').addEventListener('click', () => { clearTimeout(toastTimeout); });
window.addEventListener('beforeunload', () => {
  clearTimeout(toastTimeout);
  for (const id of materialIds) releaseMaterialMaps(id);
  viewerA?.dispose();
  viewerB?.dispose();
});
updateReadouts();
