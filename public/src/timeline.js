// One-shot opening sequence. All times in seconds from the start (or replay).
export const TIMELINE = {
  drawDuration: 2.2,
  letterStart: 1.4,
  letterStagger: 0.12,
  letterDuration: 0.9,
  cameraDuration: 3.8,
  orbitStart: 3.4,
};

export const ORBIT = {
  flight: 4.6,
  flash: 2.4,
};

export const LAND_AT = TIMELINE.orbitStart + ORBIT.flight;
export const TAGLINE_AT = LAND_AT + 1.1;
export const SEQUENCE_END = TAGLINE_AT + 2.4;

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, t) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export const easeInOutSine = (x) => (1 - Math.cos(Math.PI * x)) / 2;
export const easeOutBack = (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;
