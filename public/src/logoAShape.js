import * as THREE from 'three';

// Outline of the A, traced from the app icon. The whole A is one solid (no separate pieces), so
// the legs and the swoosh can't show a seam; the swoosh is painted on and raised by a bump map.
export const A_BASE_Y = -1.25;
export const A_TOP_Y = 1.56;
export const A_HALF_WIDTH = 1.93;

const v = (x, y) => new THREE.Vector2(x, y);

const LEFT_FOOT = v(-A_HALF_WIDTH, A_BASE_Y);
const RIGHT_FOOT = v(A_HALF_WIDTH, A_BASE_Y);
const FOLD_LEFT = v(-0.19, 1.5);
const FOLD_CTRL = v(0.08, 1.64);
const FOLD_RIGHT = v(0.42, A_TOP_Y);
const COUNTER_TIP = v(-0.01, 0.87);
const LEFT_INNER_FOOT = v(-1.3, A_BASE_Y);
const RIGHT_INNER_FOOT = v(1.17, A_BASE_Y);
const ARCH_FOOT = v(-0.91, A_BASE_Y); // where the opening under the swoosh meets the baseline
const ARCH_TOP = v(0.17, -0.33);

// The swoosh's top edge: rises from the left foot, crests, and runs down into the right leg.
export const SWOOSH_TOP = new THREE.CurvePath();
SWOOSH_TOP.add(new THREE.CubicBezierCurve(LEFT_FOOT, v(-1.35, -0.5), v(-0.5, 0.2), v(0.2, 0.2)));
SWOOSH_TOP.add(new THREE.CubicBezierCurve(v(0.2, 0.2), v(0.65, 0.2), v(0.95, -0.05), v(1.1, -0.45)));
export const SWOOSH_END_X = 1.1;

// Inner edge of the right leg, pointing up from its foot; the opening's right side follows it.
export const RIGHT_LEG_UP = COUNTER_TIP.clone().sub(RIGHT_INNER_FOOT).normalize();
export const RIGHT_INNER_FOOT_POINT = RIGHT_INNER_FOOT.clone();

const side = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

// Parameter on SWOOSH_TOP where it crosses the line through a and b.
function crossing(a, b) {
  const f = (t) => side(a, b, SWOOSH_TOP.getPoint(t));
  const steps = 200;
  for (let i = 0; i < steps; i++) {
    let lo = i / steps;
    let hi = (i + 1) / steps;
    if (Math.sign(f(lo)) === Math.sign(f(hi))) continue;
    for (let k = 0; k < 30; k++) {
      const mid = (lo + hi) / 2;
      if (Math.sign(f(mid)) === Math.sign(f(lo))) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  throw new Error('The swoosh edge does not cross the A leg; check the outline points.');
}

// Where the swoosh's top edge meets the left and right legs' inner edges (the counter's corners).
export const T_LEFT = crossing(LEFT_INNER_FOOT, COUNTER_TIP);
const T_RIGHT = crossing(RIGHT_INNER_FOOT, COUNTER_TIP);

// Points along the swoosh's top edge between parameters t0 and t1.
export function swooshTopPoints(t0, t1, count = 48) {
  return Array.from({ length: count + 1 }, (_, i) => SWOOSH_TOP.getPoint(t0 + ((t1 - t0) * i) / count));
}

// The triangular hole under the fold, closed at the bottom by the swoosh.
function counterPath() {
  const start = SWOOSH_TOP.getPoint(T_LEFT);
  const path = new THREE.Path();
  path.moveTo(start.x, start.y);
  path.lineTo(COUNTER_TIP.x, COUNTER_TIP.y);
  swooshTopPoints(T_RIGHT, T_LEFT).forEach((p) => path.lineTo(p.x, p.y));
  path.closePath();
  return path;
}

export function buildAShape() {
  // The opening's right side runs up the right leg's inner edge, then curves smoothly into the arch.
  const archJoin = RIGHT_INNER_FOOT.clone().addScaledVector(RIGHT_LEG_UP, 0.57);
  const archCtrl = archJoin.clone().addScaledVector(RIGHT_LEG_UP, 0.38);

  const shape = new THREE.Shape();
  shape.moveTo(LEFT_FOOT.x, LEFT_FOOT.y);
  shape.lineTo(FOLD_LEFT.x, FOLD_LEFT.y);
  shape.quadraticCurveTo(FOLD_CTRL.x, FOLD_CTRL.y, FOLD_RIGHT.x, FOLD_RIGHT.y);
  shape.lineTo(RIGHT_FOOT.x, RIGHT_FOOT.y);
  shape.lineTo(RIGHT_INNER_FOOT.x, RIGHT_INNER_FOOT.y);
  shape.lineTo(archJoin.x, archJoin.y);
  shape.bezierCurveTo(archCtrl.x, archCtrl.y, 0.45, ARCH_TOP.y, ARCH_TOP.x, ARCH_TOP.y);
  shape.bezierCurveTo(-0.35, ARCH_TOP.y, -0.75, -0.7, ARCH_FOOT.x, ARCH_FOOT.y);
  shape.closePath();
  shape.holes.push(counterPath());
  return shape;
}

// Adds the swoosh band (under its top edge, down to below the baseline) to a 2D canvas path.
export function traceSwooshBand(ctx) {
  ctx.moveTo(LEFT_FOOT.x, LEFT_FOOT.y);
  SWOOSH_TOP.curves.forEach((c) => ctx.bezierCurveTo(c.v1.x, c.v1.y, c.v2.x, c.v2.y, c.v3.x, c.v3.y));
  ctx.lineTo(SWOOSH_END_X + 0.2, A_BASE_Y - 0.3);
  ctx.lineTo(LEFT_FOOT.x - 0.1, A_BASE_Y - 0.3);
  ctx.closePath();
}
