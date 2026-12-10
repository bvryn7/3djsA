import * as THREE from 'three';

export function sampleStops(stops, t) {
  const clamped = Math.min(1, Math.max(0, t));
  const scaled = clamped * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  return stops[i].clone().lerp(stops[i + 1], scaled - i);
}

/**
 * Paints a vertex-color gradient; `project` maps a vertex to a scalar along the gradient.
 * Pass a fixed `range` to share one colour field across several meshes so they match where they meet.
 */
export function paintGradient(geometry, hexStops, project, range = null) {
  const stops = hexStops.map((hex) => new THREE.Color(hex));
  const pos = geometry.attributes.position;
  const values = Array.from({ length: pos.count }, (_, i) =>
    project(pos.getX(i), pos.getY(i), pos.getZ(i))
  );
  const min = range ? range.min : values.reduce((a, b) => Math.min(a, b), Infinity);
  const max = range ? range.max : values.reduce((a, b) => Math.max(a, b), -Infinity);
  const span = max - min || 1;
  const colors = new Float32Array(pos.count * 3);
  values.forEach((value, i) => {
    const c = sampleStops(stops, (value - min) / span);
    colors.set([c.r, c.g, c.b], i * 3);
  });
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// Glossy material whose emissive glow follows the vertex colors, so bloom picks up the gradient.
export function createGlowMaterial({ emissiveIntensity = 0.45, roughness = 0.2, metalness = 0.3 } = {}) {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    metalness,
    roughness,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    emissive: 0xffffff,
    emissiveIntensity,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'
    );
  };
  return material;
}

export function createPearlMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xf2f4fc,
    metalness: 0.0,
    roughness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    emissive: 0xc8d2ff,
    emissiveIntensity: 0.0,
  });
}
