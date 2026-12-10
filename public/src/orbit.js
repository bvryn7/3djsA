import * as THREE from 'three';
import { canvasTexture } from './atmosphere.js';
import { createOrbitLine } from './orbitLine.js';
import { ORBIT, TIMELINE, LAND_AT, smooth, easeInOutSine } from './timeline.js';

// Dot emissive levels: no glow while it travels, a big flash on landing, then a settled glow.
const DOT_IDLE = 0.3;
const DOT_PEAK = 14;
const DOT_SETTLED = 4.5;
const LINE_BASE = 0.75;
const TAU = Math.PI * 2;

// Tilted ellipse. Depth is zero at theta0 (the dot's resting spot), behind the logo for the
// half-lap after it and in front for the half-lap before it.
function ellipsePoint(theta, { center, a, h, d, roll, theta0 }) {
  const x = a * Math.cos(theta);
  const y = h * Math.sin(theta);
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  return new THREE.Vector3(center.x + x * c - y * s, center.y + x * s + y * c, center.z - d * Math.sin(theta - theta0));
}

// The ellipse around the logo, shifted just enough to pass exactly through the dot's resting spot,
// so the dot can ride it the whole way with no hop on or off.
function fitEllipse(rest, bounds) {
  const mid = bounds.getCenter(new THREE.Vector3());
  const extent = bounds.getSize(new THREE.Vector3());
  const a = extent.x * 0.56;
  const h = extent.y * 0.62;
  const roll = -0.16;
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const dx = rest.x - mid.x;
  const dy = rest.y - mid.y;
  const theta0 = Math.atan2((-s * dx + c * dy) / h, (c * dx + s * dy) / a);
  const ox = a * Math.cos(theta0);
  const oy = h * Math.sin(theta0);
  const center = new THREE.Vector3(rest.x - (ox * c - oy * s), rest.y - (ox * s + oy * c), rest.z);
  return { center, a, h, d: 2.4, roll, theta0 };
}

// Quick rise, long smooth decay into the settled level.
function flashCurve(g) {
  return g < 0.05 ? g / 0.05 : (1 - (g - 0.05) / 0.95) ** 2;
}

function createShockwave() {
  const map = canvasTexture(256, 256, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.6, 'rgba(60,110,255,0.1)');
    g.addColorStop(0.82, 'rgba(200,230,255,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    })
  );
}

/**
 * The "i" dot's one-shot move: a lap around the logo that draws the blue ellipse behind it,
 * a soft landing back on the "i", a glow, then a settled state.
 * Call while the letters are at full scale, with `bounds` in root-local space.
 */
export function createDotOrbit({ root, wordmark, bounds }) {
  const { dot, dotMaterial, blueMaterial } = wordmark;
  root.updateMatrixWorld(true);
  const rest = root.worldToLocal(dot.getWorldPosition(new THREE.Vector3()));
  const scale = dot.getWorldScale(new THREE.Vector3()).x;
  const radius = dot.geometry.parameters.radius * scale;

  const ellipse = fitEllipse(rest, bounds);
  // One full lap starting and ending exactly at the dot's resting spot.
  const path = (u) => ellipsePoint(ellipse.theta0 + TAU * u, ellipse);
  const line = createOrbitLine(path, { depth: ellipse.d, centerZ: ellipse.center.z });

  const orb = new THREE.Mesh(dot.geometry, dotMaterial);
  orb.scale.setScalar(scale);
  orb.visible = false;
  const light = new THREE.PointLight(0x6fb0ff, 0, 10, 1.5);
  light.position.copy(rest);
  const shockwave = createShockwave();
  shockwave.position.copy(rest);

  const group = new THREE.Group();
  group.add(orb, light, shockwave, line.group);
  root.add(group);
  const blueBase = blueMaterial.emissiveIntensity;
  const setDotGlow = (g) => {
    dotMaterial.emissiveIntensity = g;
  };

  const showOrb = (visible) => {
    orb.visible = visible;
    dot.visible = !visible;
  };

  const waiting = () => {
    showOrb(false);
    light.intensity = 0;
    shockwave.material.opacity = 0;
    setDotGlow(DOT_IDLE);
    blueMaterial.emissiveIntensity = blueBase;
    line.set({ head: 0, base: 0 });
  };

  const fly = (f) => {
    const u = easeInOutSine(f);
    showOrb(true);
    orb.position.copy(path(u));
    setDotGlow(DOT_IDLE);
    line.set({ head: u, base: LINE_BASE * smooth(0, 0.05, f), headGlow: smooth(0, 0.05, f) });
  };

  const land = (g) => {
    const flash = flashCurve(g);
    const settledDot = g < 0.05 ? DOT_IDLE : DOT_SETTLED;
    showOrb(false);
    light.intensity = flash * 40;
    setDotGlow(settledDot + (DOT_PEAK - settledDot) * flash);
    blueMaterial.emissiveIntensity = blueBase + flash * 1.2;
    shockwave.material.opacity = (1 - g) ** 2 * 0.85;
    shockwave.scale.setScalar(radius * (2 + g * 14));
    line.set({ head: 1, base: LINE_BASE, flash, flow: smooth(0.4, 1, g), time: g * ORBIT.flash });
  };

  const settled = (time) => {
    showOrb(false);
    light.intensity = 0;
    shockwave.material.opacity = 0;
    setDotGlow(DOT_SETTLED + Math.sin(time * 1.6) * 0.4);
    blueMaterial.emissiveIntensity = blueBase;
    line.set({ head: 1, base: LINE_BASE, flow: 1, time: time - LAND_AT });
  };

  // `time` is seconds since the sequence started.
  const update = (time) => {
    const local = time - TIMELINE.orbitStart;
    if (local < 0) waiting();
    else if (local < ORBIT.flight) fly(local / ORBIT.flight);
    else if (local < ORBIT.flight + ORBIT.flash) land((local - ORBIT.flight) / ORBIT.flash);
    else settled(time);
  };

  // The ellipse's extent in root space, so framing and the tagline can keep clear of it.
  const outlinePoints = Array.from({ length: 180 }, (_, i) => ellipsePoint((i / 180) * TAU, ellipse));
  const outline = new THREE.Box3().setFromPoints(outlinePoints);

  return { update, outline, outlinePoints, lowestY: outline.min.y };
}
