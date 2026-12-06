import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { applyPbrMaps } from './material-binding.js';

export class PbrViewport {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#202629');
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.camera.position.set(3.1, 2.35, 4.2);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.handleContextLost = event => {
      event.preventDefault();
      this.canvas.dispatchEvent(new CustomEvent('materiallab-context-status', { detail: { state: 'lost' } }));
    };
    this.handleContextRestored = () => this.canvas.dispatchEvent(new CustomEvent('materiallab-context-status', { detail: { state: 'restored' } }));
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 2.1;
    this.controls.maxDistance = 9;
    this.controls.target.set(0, 0, 0);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environmentScene = new RoomEnvironment();
    this.environment = this.pmrem.fromScene(this.environmentScene, 0.04).texture;
    this.material = new THREE.MeshStandardMaterial({
      color: '#a65f3c',
      roughness: 0.72,
      metalness: 0.68,
      envMap: this.environment,
      envMapIntensity: 1,
      side: THREE.DoubleSide,
    });

    this.keyLight = new THREE.DirectionalLight('#fff1dc', 2.4);
    this.keyLight.position.set(3.8, 5, 3);
    this.fillLight = new THREE.DirectionalLight('#9eb6c7', 1.2);
    this.fillLight.position.set(-4, 2, -2);
    this.hemisphere = new THREE.HemisphereLight('#d4e0e2', '#343638', 0.85);
    this.scene.add(this.keyLight, this.fillLight, this.hemisphere);

    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#252b2e', roughness: 0.94 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -1.16;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    this.grid = new THREE.GridHelper(20, 20, '#606c6c', '#384244');
    this.grid.position.y = -1.155;
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.32;
    this.scene.add(this.grid);

    this.mesh = null;
    this.geometryName = 'sphere';
    this.replaceGeometry('sphere');
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    this.resize();
    this.animate = this.animate.bind(this);
    this.frame = requestAnimationFrame(this.animate);
  }

  replaceGeometry(name) {
    const geometry = name === 'cube'
      ? new THREE.BoxGeometry(1.9, 1.9, 1.9, 48, 48, 48)
      : name === 'plane'
        ? new THREE.PlaneGeometry(2.6, 1.9, 96, 72)
        : new THREE.SphereGeometry(1.08, 128, 96);
    if (geometry.attributes.uv) geometry.setAttribute('uv2', geometry.attributes.uv.clone());
    geometry.computeVertexNormals();
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
    }
    this.geometryName = name;
    this.canvas.dataset.geometry = name;
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.scene.add(this.mesh);
  }

  setMaps(maps) {
    applyPbrMaps(this.material, maps);
    for (const texture of Object.values(maps)) {
      if (!texture) continue;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      texture.needsUpdate = true;
    }
  }

  setNormalConvention(isDirectX) {
    this.normalY = isDirectX ? -1 : 1;
    this.material.normalScale.set(1, this.normalY);
    this.material.needsUpdate = true;
  }

  setSurface({ tint, normalStrength, roughness, metalness, aoIntensity }) {
    this.material.color.set(tint);
    this.material.normalScale.set(normalStrength, normalStrength * (this.normalY || 1));
    this.material.roughness = roughness;
    this.material.metalness = metalness;
    this.material.aoMapIntensity = aoIntensity;
    this.material.needsUpdate = true;
  }

  setLighting({ key, fill, environment, angle }) {
    this.keyLight.intensity = key;
    this.fillLight.intensity = fill;
    const radians = THREE.MathUtils.degToRad(angle);
    this.keyLight.position.set(Math.sin(radians) * 4.6, 4.4, Math.cos(radians) * 4.6);
    this.material.envMapIntensity = environment;
    this.material.needsUpdate = true;
  }

  resetCamera() {
    this.camera.position.set(3.1, 2.35, 4.2);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  getCameraPose() {
    return {
      position: this.camera.position.toArray(),
      quaternion: this.camera.quaternion.toArray(),
      target: this.controls.target.toArray(),
    };
  }

  setCameraPose(pose) {
    this.camera.position.fromArray(pose.position);
    this.camera.quaternion.fromArray(pose.quaternion);
    this.controls.target.fromArray(pose.target);
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas.parentElement;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  animate() {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.animate);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.mesh?.geometry.dispose();
    this.material.dispose();
    this.environment.dispose();
    this.environmentScene.dispose();
    this.pmrem.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.grid.geometry.dispose();
    this.grid.material.dispose();
    this.renderer.dispose();
  }
}
