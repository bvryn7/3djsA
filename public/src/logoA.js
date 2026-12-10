import * as THREE from 'three';
import { A_BASE_Y, A_HALF_WIDTH, A_TOP_Y, buildAShape } from './logoAShape.js';
import { paintA } from './logoAPaint.js';
import { clamp01, easeInOutCubic } from './timeline.js';

export { A_BASE_Y, A_HALF_WIDTH, A_TOP_Y };

const EXTRUDE = {
  depth: 0.34,
  bevelEnabled: true,
  bevelThickness: 0.05,
  bevelSize: 0.04,
  bevelSegments: 6,
  curveSegments: 48,
};
const BUMP_SCALE = 5;

// One solid A. Every vertex's uv is its own (x, y), so the painted textures line up on every face.
function extrudeA() {
  const geometry = new THREE.ExtrudeGeometry(buildAShape(), EXTRUDE);
  geometry.translate(0, 0, -EXTRUDE.depth / 2);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getY(i));
  uv.needsUpdate = true;
  return geometry;
}

function createAMaterial() {
  const { map, bumpMap } = paintA();
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.22,
    bumpMap,
    bumpScale: BUMP_SCALE,
    metalness: 0.15,
    roughness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
}

// The A draws in along a diagonal, from the bottom-left foot up to the fold.
const REVEAL_DIR = new THREE.Vector3(0.45, 1, 0).normalize();

function createReveal(mesh) {
  const pos = mesh.geometry.attributes.position;
  const along = Array.from({ length: pos.count }, (_, i) => REVEAL_DIR.x * pos.getX(i) + REVEAL_DIR.y * pos.getY(i));
  const start = along.reduce((a, b) => Math.min(a, b), Infinity) - 0.02;
  const end = along.reduce((a, b) => Math.max(a, b), -Infinity) + 0.02;
  const local = new THREE.Plane(REVEAL_DIR.clone().negate(), start);
  const world = new THREE.Plane();
  mesh.material.clippingPlanes = [world];
  return (progress) => {
    mesh.updateWorldMatrix(true, false);
    local.constant = progress >= 1 ? 100 : THREE.MathUtils.lerp(start, end, easeInOutCubic(clamp01(progress)));
    world.copy(local).applyMatrix4(mesh.matrixWorld);
  };
}

export function createLogoA() {
  const mesh = new THREE.Mesh(extrudeA(), createAMaterial());
  const group = new THREE.Group();
  group.add(mesh);
  const setProgress = createReveal(mesh);
  return { group, setProgress };
}
