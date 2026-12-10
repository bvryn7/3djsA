import * as THREE from 'three';

const ROTATE_SPEED = 0.008;
const PITCH_LIMIT = 1.25;
const MAX_SPIN = 0.12; // radians per frame carried into the release
const MAX_SLIDE = 0.25; // world units per frame carried into the release
const SPRING = 0.06;
const DAMPING = 0.84;
const STALE_MS = 90;
const TAU = Math.PI * 2;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// One damped spring step toward `home`; returns the new { value, velocity }.
const springStep = (value, velocity, home) => {
  const v = (velocity + (home - value) * SPRING) * DAMPING;
  return { value: value + v, velocity: v };
};

/**
 * Lets the user grab the logo itself (the camera stays put, so the tagline stays put):
 * drag to rotate, right-drag / shift-drag / two fingers to move. On release it springs
 * back to its normal pose, carrying the fling into the spring.
 */
export function createManipulator(target, { canvas, camera }) {
  const axes = {
    yaw: { value: 0, velocity: 0 },
    pitch: { value: 0, velocity: 0 },
    x: { value: 0, velocity: 0 },
    y: { value: 0, velocity: 0 },
  };
  const state = { enabled: false, lastMove: 0 };
  const pointers = new Map();

  const worldPerPixel = () => {
    const distance = camera.position.distanceTo(target.position);
    return (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / window.innerHeight;
  };

  const nudge = (axis, delta, maxVelocity, limit = Infinity) => {
    const a = axes[axis];
    const next = clamp(a.value + delta, -limit, limit);
    axes[axis] = { value: next, velocity: clamp(next - a.value, -maxVelocity, maxVelocity) };
  };

  const rotateBy = (dx, dy) => {
    nudge('yaw', dx * ROTATE_SPEED, MAX_SPIN);
    nudge('pitch', dy * ROTATE_SPEED, MAX_SPIN, PITCH_LIMIT);
  };

  const moveBy = (dx, dy) => {
    const k = worldPerPixel();
    nudge('x', dx * k, MAX_SLIDE);
    nudge('y', -dy * k, MAX_SLIDE);
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.enabled) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Capture can fail for synthetic or already-released pointers; dragging still works without it.
    }
    const mode = e.button === 2 || e.shiftKey ? 'move' : 'rotate';
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, mode });
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    pointers.set(e.pointerId, { ...p, x: e.clientX, y: e.clientY });
    if (pointers.size >= 2) moveBy(dx / 2, dy / 2);
    else if (p.mode === 'move') moveBy(dx, dy);
    else rotateBy(dx, dy);
    state.lastMove = performance.now();
  });

  const release = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0 && performance.now() - state.lastMove > STALE_MS) {
      Object.keys(axes).forEach((k) => {
        axes[k] = { ...axes[k], velocity: 0 };
      });
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const update = () => {
    if (pointers.size === 0) {
      const yawHome = Math.round(axes.yaw.value / TAU) * TAU;
      axes.yaw = springStep(axes.yaw.value, axes.yaw.velocity, yawHome);
      axes.pitch = springStep(axes.pitch.value, axes.pitch.velocity, 0);
      axes.x = springStep(axes.x.value, axes.x.velocity, 0);
      axes.y = springStep(axes.y.value, axes.y.velocity, 0);
    }
    target.rotation.set(axes.pitch.value, axes.yaw.value, 0, 'YXZ');
    target.position.set(axes.x.value, axes.y.value, 0);
  };

  return {
    update,
    setEnabled: (enabled) => {
      state.enabled = enabled;
      if (!enabled) pointers.clear();
    },
    reset: () => pointers.clear(),
  };
}
