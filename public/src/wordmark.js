import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createGlowMaterial, createPearlMaterial, paintGradient } from './materials.js';

const FONT_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/fonts/helvetiker_bold.typeface.json';

const TEXT = {
  size: 1,
  depth: 0.22,
  curveSegments: 14,
  bevelEnabled: true,
  bevelThickness: 0.03,
  bevelSize: 0.018,
  bevelSegments: 4,
};

const LETTER_GAP = 0.085;
const BLUE_A = ['#3a9dff', '#3a5cff', '#5a2cff'];
const BLUE_I = ['#3a8cff', '#3a4cff'];

function glyph(font, ch) {
  const geometry = new TextGeometry(ch, { ...TEXT, font });
  geometry.translate(0, 0, -TEXT.depth / 2);
  geometry.computeBoundingBox();
  return geometry;
}

// Dotless "i" stem plus a glowing orb for the tittle.
function buildI(font, blueMaterial, dotMaterial) {
  const xHeight = glyph(font, 'x').boundingBox.max.y;
  const lBox = glyph(font, 'l').boundingBox;
  const stemWidth = lBox.max.x - lBox.min.x;
  const depth = TEXT.depth + TEXT.bevelThickness * 2;
  const stemGeo = new RoundedBoxGeometry(stemWidth, xHeight, depth, 4, 0.03);
  stemGeo.translate(stemWidth / 2, xHeight / 2, 0);
  paintGradient(stemGeo, BLUE_I, (_x, y) => -y);

  const radius = stemWidth * 0.52;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), dotMaterial);
  dot.position.set(stemWidth / 2, xHeight + radius * 1.55, 0);

  const group = new THREE.Group();
  group.add(new THREE.Mesh(stemGeo, blueMaterial), dot);
  return { object: group, width: stemWidth, minX: 0, dot };
}

function buildGlyph(font, ch, material, colors) {
  const geometry = glyph(font, ch);
  if (colors) paintGradient(geometry, colors, (x, y) => x - y * 0.4);
  const { min, max } = geometry.boundingBox;
  return { object: new THREE.Mesh(geometry, material), width: max.x - min.x, minX: min.x };
}

/**
 * Builds the "dvaio" wordmark. Baseline sits at y = 0; scale so the "d" ascender = ascender.
 */
export async function createWordmark({ ascender }) {
  const font = await new FontLoader().loadAsync(FONT_URL);
  const pearl = createPearlMaterial();
  const blue = createGlowMaterial({ emissiveIntensity: 0.18, metalness: 0.15, roughness: 0.18 });
  const dotMaterial = new THREE.MeshStandardMaterial({
    color: 0x6aa8ff,
    emissive: 0x5aa8ff,
    emissiveIntensity: 0.3,
    roughness: 0.25,
    metalness: 0.1,
  });

  const parts = [
    buildGlyph(font, 'd', pearl),
    buildGlyph(font, 'v', pearl),
    buildGlyph(font, 'a', blue, BLUE_A),
    buildI(font, blue, dotMaterial),
    buildGlyph(font, 'o', pearl),
  ];

  const group = new THREE.Group();
  const letters = parts.reduce(
    ({ cursor, placed }, part) => {
      const holder = new THREE.Group();
      holder.position.x = cursor - part.minX;
      holder.add(part.object);
      group.add(holder);
      return { cursor: cursor + part.width + LETTER_GAP, placed: [...placed, holder] };
    },
    { cursor: 0, placed: [] }
  ).placed;

  const dHeight = parts[0].object.geometry.boundingBox.max.y;
  group.scale.setScalar(ascender / dHeight);

  const dot = parts[3].dot;
  return { group, letters, dot, dotMaterial, blueMaterial: blue };
}
