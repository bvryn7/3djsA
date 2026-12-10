import * as THREE from 'three';
import { TIMELINE, clamp01, easeInOutCubic } from './timeline.js';

const START = { radius: 0.5, azimuth: -0.55, polar: Math.PI / 2 + 0.14 };
const END_POLAR = Math.PI / 2 - 0.04;

/**
 * Opening shot: starts low and close on the "A", then pulls back and swings round to the front.
 * Returns true once the camera has reached its final framing.
 */
export function placeIntroCamera(camera, framing, focus, time) {
  const p = easeInOutCubic(clamp01(time / TIMELINE.cameraDuration));
  const target = focus.clone().lerp(framing.target, p);
  const radius = THREE.MathUtils.lerp(framing.distance * START.radius, framing.distance, p);
  const azimuth = THREE.MathUtils.lerp(START.azimuth, 0, p);
  const polar = THREE.MathUtils.lerp(START.polar, END_POLAR, p);
  camera.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(radius, polar, azimuth));
  camera.lookAt(target);
  return p >= 1;
}

export function placeFinalCamera(camera, framing) {
  const offset = new THREE.Vector3().setFromSphericalCoords(framing.distance, END_POLAR, 0);
  camera.position.copy(framing.target).add(offset);
  camera.lookAt(framing.target);
}
