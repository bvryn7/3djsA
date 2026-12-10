import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createBackground } from './atmosphere.js';

function addLights(scene) {
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(-4, 6, 8);
  const fill = new THREE.DirectionalLight(0x8fa8ff, 0.25);
  fill.position.set(6, -2, 6);
  const rimBlue = new THREE.PointLight(0x3d6bff, 70, 30);
  rimBlue.position.set(-6, 3, -4);
  const rimViolet = new THREE.PointLight(0x7a3cff, 45, 30);
  rimViolet.position.set(7, 2, -4);
  const sweep = new THREE.PointLight(0x9fd8ff, 4, 14);
  sweep.position.set(0, 1, 4);
  scene.add(key, fill, rimBlue, rimViolet, sweep, new THREE.AmbientLight(0x1a2350, 0.25));
  return { sweep };
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // Render at least 1.5x so edges stay sharp on standard-DPI screens.
  renderer.setPixelRatio(Math.min(2, Math.max(1.5, window.devicePixelRatio)));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.localClippingEnabled = true; // the "A" draws itself in with clipping planes

  const scene = new THREE.Scene();
  scene.background = createBackground();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);

  // Multisampled HDR target keeps edges crisp through post-processing.
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // High threshold: only the dot, its streak and the landing flash bloom.
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.8, 0.3, 1.55));
  composer.addPass(new OutputPass());

  const lights = addLights(scene);
  return { renderer, scene, camera, composer, lights };
}

/**
 * Sizes the canvas and returns the camera framing that keeps every point of `frame.points`
 * on screen, accounting for depth (points nearer the camera look bigger).
 */
export function computeFraming({ camera, renderer, composer }, { center, points }) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height, false);
  composer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const tanH = tanV * camera.aspect;
  // Portrait screens are width-bound: keep side margins tight so the logo isn't tiny.
  const marginX = camera.aspect < 1 ? 1.03 : 1.08;
  const marginY = 1.1;
  const distance = points.reduce((d, p) => {
    const depth = p.z - center.z;
    const needX = (Math.abs(p.x - center.x) * marginX) / tanH + depth;
    const needY = (Math.abs(p.y - center.y) * marginY) / tanV + depth;
    return Math.max(d, needX, needY);
  }, 0);
  return { target: center.clone(), distance };
}
