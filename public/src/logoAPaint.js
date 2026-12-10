import * as THREE from 'three';
import {
  A_BASE_Y,
  A_HALF_WIDTH,
  A_TOP_Y,
  RIGHT_INNER_FOOT_POINT,
  RIGHT_LEG_UP,
  SWOOSH_END_X,
  SWOOSH_TOP,
  T_LEFT,
  swooshTopPoints,
  traceSwooshBand,
} from './logoAShape.js';

// The A is painted, not built from pieces: one colour texture and one bump texture, laid over
// the A's own (x, y) plane. This area covers the A plus its bevels.
export const PAINT_RECT = { minX: -2.125, minY: -1.45, width: 4.25, height: 3.25 };
const COLOR_RES = 320; // texels per unit
const BUMP_RES = 128; // texels per unit
const BUMP_BLUR = 3; // texels per box pass

const BASE_STOPS = ['#8fe6ff', '#5fb4ff', '#4a80ff', '#4d5cff', '#5a3bea'];
const SWOOSH_STOPS = [
  [0, 'rgba(168,240,255,0.85)'],
  [0.55, 'rgba(132,210,255,0.75)'],
  [0.66, 'rgba(112,186,255,0.6)'],
  [0.8, 'rgba(96,150,255,0.25)'],
  [1, 'rgba(90,120,255,0)'],
];

function createCanvas(res) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PAINT_RECT.width * res);
  canvas.height = Math.round(PAINT_RECT.height * res);
  const ctx = canvas.getContext('2d');
  // Draw in the A's own units with y pointing up.
  ctx.setTransform(res, 0, 0, -res, -PAINT_RECT.minX * res, (PAINT_RECT.minY + PAINT_RECT.height) * res);
  return { canvas, ctx };
}

function fillAll(ctx, style) {
  ctx.fillStyle = style;
  ctx.fillRect(PAINT_RECT.minX, PAINT_RECT.minY, PAINT_RECT.width, PAINT_RECT.height);
}

function linearGradient(ctx, from, to, stops) {
  const gradient = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
  stops.forEach(([at, color]) => gradient.addColorStop(at, color));
  return gradient;
}

const horizontal = (ctx, x0, x1, stops) => linearGradient(ctx, { x: x0, y: 0 }, { x: x1, y: 0 }, stops);

// The same cyan → blue → violet field the A has always used, running bottom-left to top-right.
function paintBase(ctx) {
  const dir = new THREE.Vector2(0.8, 0.3);
  const field = (x, y) => dir.x * x + dir.y * y;
  const min = field(-A_HALF_WIDTH, A_BASE_Y) - 0.1;
  const max = field(A_HALF_WIDTH, A_TOP_Y) + 0.1;
  const at = (value) => dir.clone().multiplyScalar(value / dir.lengthSq());
  const stops = BASE_STOPS.map((color, i) => [i / (BASE_STOPS.length - 1), color]);
  fillAll(ctx, linearGradient(ctx, at(min), at(max), stops));
}

// A soft violet shade along the opening's right side, where the ribbon folds down into the leg.
function paintFold(ctx) {
  const into = new THREE.Vector2(RIGHT_LEG_UP.y, -RIGHT_LEG_UP.x);
  const from = RIGHT_INNER_FOOT_POINT.clone().addScaledVector(into, -0.25);
  const to = RIGHT_INNER_FOOT_POINT.clone().addScaledVector(into, 0.45);
  const shade = createCanvas(COLOR_RES);
  const color = (alpha) => `rgba(72,44,215,${alpha})`;
  fillAll(shade.ctx, linearGradient(shade.ctx, from, to, [[0, color(0)], [0.36, color(0.38)], [1, color(0)]]));
  shade.ctx.globalCompositeOperation = 'destination-in';
  const fadeUp = [[0, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']];
  fillAll(shade.ctx, linearGradient(shade.ctx, { x: 0, y: A_BASE_Y }, { x: 0, y: -0.05 }, fadeUp));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(shade.canvas, 0, 0);
  ctx.restore();
}

// The part of the swoosh's top edge that lies over the left leg.
function strokeOverlapEdge(ctx, offset, width, style) {
  ctx.beginPath();
  swooshTopPoints(0, T_LEFT).forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x + offset.x, p.y + offset.y);
    else ctx.lineTo(p.x + offset.x, p.y + offset.y);
  });
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = style;
  ctx.stroke();
}

const edgeEnd = () => SWOOSH_TOP.getPoint(T_LEFT).x;

// A soft shadow on the leg just above the swoosh, so the swoosh reads as lying on top of it.
function paintOverlapShadow(ctx) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(PAINT_RECT.minX, PAINT_RECT.minY, PAINT_RECT.width, PAINT_RECT.height);
  traceSwooshBand(ctx);
  ctx.clip('evenodd');
  const color = (alpha) => `rgba(34,22,140,${alpha})`;
  [0.12, 0.07, 0.035].forEach((width) => {
    const style = horizontal(ctx, -A_HALF_WIDTH, edgeEnd(), [[0, color(0)], [0.25, color(0.16)], [1, color(0.16)]]);
    strokeOverlapEdge(ctx, { x: -0.01, y: 0.012 }, width, style);
  });
  ctx.restore();
}

function paintSwoosh(ctx) {
  ctx.beginPath();
  traceSwooshBand(ctx);
  ctx.fillStyle = horizontal(ctx, -A_HALF_WIDTH, SWOOSH_END_X, SWOOSH_STOPS);
  ctx.fill();
}

// A thin highlight along the swoosh's top edge where it crosses the left leg.
function paintRim(ctx) {
  const color = (alpha) => `rgba(228,249,255,${alpha})`;
  const style = horizontal(ctx, -A_HALF_WIDTH, edgeEnd(), [[0, color(0)], [0.3, color(0.55)], [1, color(0.55)]]);
  strokeOverlapEdge(ctx, { x: 0.004, y: -0.006 }, 0.016, style);
}

// One box-blur pass along every line (a row or a column) of a single-channel image.
function boxBlurLines(src, { lines, length, lineStride, step }, radius) {
  const out = new Float32Array(src.length);
  for (let line = 0; line < lines; line++) {
    const base = line * lineStride;
    const at = (i) => src[base + Math.min(length - 1, Math.max(0, i)) * step];
    let sum = 0;
    for (let i = -radius; i <= radius; i++) sum += at(i);
    for (let i = 0; i < length; i++) {
      out[base + i * step] = sum / (2 * radius + 1);
      sum += at(i + radius + 1) - at(i - radius);
    }
  }
  return out;
}

// Three box passes each way approximate a Gaussian, so the raised edge is a smooth, rounded lip.
function blurHeight(canvas, radius) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const rows = { lines: height, length: width, lineStride: width, step: 1 };
  const cols = { lines: width, length: height, lineStride: 1, step: width };
  let values = Float32Array.from({ length: width * height }, (_, i) => image.data[i * 4]);
  for (let pass = 0; pass < 3; pass++) {
    values = boxBlurLines(boxBlurLines(values, rows, radius), cols, radius);
  }
  values.forEach((value, i) => {
    image.data.set([value, value, value, 255], i * 4);
  });
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// Height: the swoosh is raised where it lies over the left leg, then levels out before the
// counter so that only that overlap edge catches the light.
function paintBump() {
  const { canvas, ctx } = createCanvas(BUMP_RES);
  fillAll(ctx, '#000');
  ctx.beginPath();
  traceSwooshBand(ctx);
  const x = edgeEnd();
  const t = (at) => (at + A_HALF_WIDTH) / (SWOOSH_END_X + A_HALF_WIDTH);
  ctx.fillStyle = horizontal(ctx, -A_HALF_WIDTH, SWOOSH_END_X, [
    [0, '#fff'],
    [t(x - 0.3), '#fff'],
    [t(x + 0.1), '#000'],
    [1, '#000'],
  ]);
  ctx.fill();
  return blurHeight(canvas, BUMP_BLUR);
}

// Maps the texture onto uv = the A's own (x, y), which is how logoA.js sets the uvs.
function toTexture(canvas, srgb) {
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.repeat.set(1 / PAINT_RECT.width, 1 / PAINT_RECT.height);
  texture.offset.set(-PAINT_RECT.minX / PAINT_RECT.width, -PAINT_RECT.minY / PAINT_RECT.height);
  return texture;
}

export function paintA() {
  const { canvas, ctx } = createCanvas(COLOR_RES);
  paintBase(ctx);
  paintFold(ctx);
  paintOverlapShadow(ctx);
  paintSwoosh(ctx);
  paintRim(ctx);
  return { map: toTexture(canvas, true), bumpMap: toTexture(paintBump(), false) };
}
