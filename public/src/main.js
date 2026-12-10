import * as THREE from 'three';
import { createStage, computeFraming } from './stage.js';
import { createLogoA, A_BASE_Y, A_TOP_Y, A_HALF_WIDTH } from './logoA.js';
import { createWordmark } from './wordmark.js';
import { createAtmosphere } from './atmosphere.js';
import { createDotOrbit } from './orbit.js';
import { createManipulator } from './manipulate.js';
import { createTagline } from './tagline.js';
import { placeIntroCamera, placeFinalCamera } from './cinematic.js';
import { TIMELINE, TAGLINE_AT, SEQUENCE_END, clamp01, easeOutBack } from './timeline.js';

const WORDMARK_START_X = A_HALF_WIDTH + 0.2;
const ASCENDER_RATIO = 0.76; // "d" height relative to the "A"
const SWAY = 0.04;
const SKIP_TO_END = 1e4;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function showError(message) {
  const el = document.getElementById('error');
  el.textContent = message;
  el.hidden = false;
}

async function loadWordmark(root) {
  try {
    const wordmark = await createWordmark({ ascender: (A_TOP_Y - A_BASE_Y) * ASCENDER_RATIO });
    wordmark.group.position.set(WORDMARK_START_X, A_BASE_Y, 0);
    root.add(wordmark.group);
    return wordmark;
  } catch (error) {
    console.error('Wordmark font failed to load:', error);
    return null;
  }
}

function animateLetters(wordmark, time) {
  wordmark.letters.forEach((letter, i) => {
    const p = clamp01((time - TIMELINE.letterStart - i * TIMELINE.letterStagger) / TIMELINE.letterDuration);
    letter.scale.setScalar(p === 0 ? 0.0001 : easeOutBack(p));
    letter.position.y = (1 - p) * -0.4;
  });
}

function positionTagline(el, anchor, camera) {
  const projected = anchor.clone().project(camera);
  el.style.left = `${(projected.x * 0.5 + 0.5) * window.innerWidth}px`;
  el.style.top = `${(-projected.y * 0.5 + 0.5) * window.innerHeight}px`;
}

// Builds the 3D logo, centred on the parent's origin. Letters are measured at full size.
async function buildLogo(parent) {
  const root = new THREE.Group();
  const logoA = createLogoA();
  root.add(logoA.group);
  parent.add(root);
  const aCenter = new THREE.Box3().setFromObject(logoA.group, true).getCenter(new THREE.Vector3());

  const wordmark = await loadWordmark(root);
  const bounds = new THREE.Box3().setFromObject(root, true);
  const orbit = wordmark ? createDotOrbit({ root, wordmark, bounds }) : null;

  const offset = bounds.getCenter(new THREE.Vector3()).negate().setZ(0);
  root.position.copy(offset);
  const box = bounds.clone().translate(offset);
  // Tagline sits below both the letters and the bottom of the dot's ellipse.
  const lowest = Math.min(box.min.y - 0.6, orbit ? orbit.lowestY + offset.y - 0.5 : Infinity);
  // Everything the camera must keep in frame: letters, the ellipse (with its depth) and the tagline.
  const taglineBottom = new THREE.Vector3(0, lowest - 0.9, 0);
  const ellipsePoints = orbit ? orbit.outlinePoints.map((p) => p.clone().add(offset)) : [];
  const corners = [box.min, box.max].flatMap((a) => [box.min, box.max].map((b) => new THREE.Vector3(a.x, b.y, 0)));
  const points = [...corners, ...ellipsePoints, taglineBottom];
  const center = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3()).setZ(0);
  return { root, logoA, wordmark, orbit, offset, frame: { center, points }, taglineY: lowest, aFocus: aCenter.add(offset) };
}

async function main() {
  const stage = createStage(document.getElementById('scene'));
  const { scene, camera, composer, lights } = stage;
  const canvas = stage.renderer.domElement;
  const tagline = createTagline(document.getElementById('tagline'));
  const taglineEl = document.getElementById('tagline');
  const replayButton = document.getElementById('replay');

  // pivot: the user's drag/rotate/scale. sway: gentle idle motion. Both sit at the logo's centre.
  const pivot = new THREE.Group();
  const sway = new THREE.Group();
  pivot.add(sway);
  scene.add(pivot);

  const { root, logoA, wordmark, orbit, offset, frame, taglineY, aFocus } = await buildLogo(sway);
  const atmosphere = createAtmosphere({ glowX: 0, glowY: A_BASE_Y - 0.05 });
  root.add(atmosphere.floorGlow);
  scene.add(atmosphere.particles);
  const taglineAnchor = new THREE.Vector3(0, taglineY, 0);
  const manipulator = createManipulator(pivot, { canvas, camera });

  const clock = new THREE.Clock();
  const state = { framing: computeFraming(stage, frame), startedAt: 0, introDone: false };

  const finishIntro = () => {
    state.introDone = true;
    placeFinalCamera(camera, state.framing);
    manipulator.setEnabled(true);
  };

  const replay = () => {
    state.startedAt = clock.getElapsedTime();
    state.introDone = false;
    manipulator.setEnabled(false);
    manipulator.reset();
    tagline.hide();
    document.body.classList.remove('ready');
  };

  window.addEventListener('resize', () => {
    state.framing = computeFraming(stage, frame);
    if (state.introDone) placeFinalCamera(camera, state.framing);
  });
  replayButton.addEventListener('click', replay);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'r' || e.key === 'R') replay();
  });

  const tick = () => {
    const now = clock.getElapsedTime();
    const time = reducedMotion ? SKIP_TO_END : now - state.startedAt;

    logoA.setProgress(clamp01(time / TIMELINE.drawDuration));
    if (wordmark) animateLetters(wordmark, time);
    if (orbit) orbit.update(time);

    if (!reducedMotion) sway.rotation.set(Math.sin(now * 0.17) * SWAY * 0.3, Math.sin(now * 0.22) * SWAY, 0);
    manipulator.update();
    lights.sweep.position.x = Math.sin(now * 0.25) * 7;
    atmosphere.update(now);

    if (!state.introDone && placeIntroCamera(camera, state.framing, aFocus, time)) finishIntro();

    if (time >= TAGLINE_AT) tagline.show();
    if (time >= SEQUENCE_END) document.body.classList.add('ready');
    positionTagline(taglineEl, taglineAnchor, camera);
    composer.render();
  };
  stage.renderer.setAnimationLoop(tick);
}

main().catch((error) => {
  console.error('Scene failed to start:', error);
  showError('WebGL could not start in this browser.');
});
