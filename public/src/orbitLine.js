import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying float vAlong;
  varying float vZ;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vAlong = uv.x;
    vZ = position.z;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = mv.xyz;
    vNormalView = normalMatrix * normal;
    gl_Position = projectionMatrix * mv;
  }
`;

// Only what the dot has already travelled is drawn (vAlong <= uHead).
// Colour runs cyan at the dot to violet on the far side; the part behind the logo is dimmer;
// a comet head leads while drawing and light pulses flow around it once settled.
const fragmentShader = /* glsl */ `
  uniform float uHead;
  uniform float uBase;
  uniform float uHeadGlow;
  uniform float uFlash;
  uniform float uFlow;
  uniform float uTime;
  uniform float uCenterZ;
  uniform float uDepth;
  uniform float uSoftness;
  uniform float uStrength;
  varying float vAlong;
  varying float vZ;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    if (vAlong > uHead) discard;
    float facing = abs(dot(normalize(vNormalView), normalize(-vViewPos)));
    float body = pow(facing, uSoftness);

    float around = 0.5 - 0.5 * cos(6.2831853 * vAlong);
    vec3 cyan = vec3(0.25, 0.8, 1.0);
    vec3 blue = vec3(0.12, 0.32, 1.0);
    vec3 violet = vec3(0.42, 0.2, 1.0);
    vec3 color = around < 0.5 ? mix(cyan, blue, around * 2.0) : mix(blue, violet, around * 2.0 - 1.0);

    float depthLight = mix(0.4, 1.0, smoothstep(-uDepth, uDepth, vZ - uCenterZ));
    float head = exp(-(uHead - vAlong) / 0.06) * uHeadGlow;
    float pulses = pow(0.5 + 0.5 * sin(6.2831853 * (vAlong * 3.0 - uTime * 0.18)), 18.0) * uFlow;

    vec3 glow = color * uBase * depthLight
      + vec3(0.7, 0.9, 1.0) * head * 1.4
      + vec3(0.6, 0.85, 1.0) * pulses * 0.9
      + vec3(0.45, 0.7, 1.0) * uFlash * 2.2;
    gl_FragColor = vec4(glow * body * uStrength, 1.0);
  }
`;

const MIN_STEP = 1e-4;

function createMaterial(shared, { softness, strength }) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      ...shared,
      uSoftness: { value: softness },
      uStrength: { value: strength },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * A glowing ring along `curve(u)` (u 0..1): a bright core tube inside a soft halo tube.
 * `set({ head, base, headGlow, flash, flow, time })` reveals it up to `head` and drives the effects.
 */
export function createOrbitLine(curve, { samples = 600, core = 0.03, halo = 0.13, depth = 2.4, centerZ = 0 } = {}) {
  const raw = Array.from({ length: samples + 1 }, (_, i) => ({ u: i / samples, p: curve(i / samples) }));
  const nodes = raw.filter((n, i) => i === 0 || n.p.distanceTo(raw[i - 1].p) > MIN_STEP);

  // Arc-length fraction per node, so curve parameter u maps onto the tubes' uv.x.
  const steps = nodes.map((n, i) => (i === 0 ? 0 : n.p.distanceTo(nodes[i - 1].p)));
  const cumulative = steps.reduce((acc, d, i) => {
    acc.push(i === 0 ? 0 : acc[i - 1] + d);
    return acc;
  }, []);
  const total = cumulative[cumulative.length - 1] || 1;
  const fractions = cumulative.map((d) => d / total);

  const spline = new THREE.CatmullRomCurve3(nodes.map((n) => n.p), false, 'centripetal');
  const uniforms = {
    uHead: { value: 0 },
    uBase: { value: 0 },
    uHeadGlow: { value: 0 },
    uFlash: { value: 0 },
    uFlow: { value: 0 },
    uTime: { value: 0 },
    uCenterZ: { value: centerZ },
    uDepth: { value: depth },
  };
  const coreMesh = new THREE.Mesh(
    new THREE.TubeGeometry(spline, 1200, core, 12, false),
    createMaterial(uniforms, { softness: 0.6, strength: 1.0 })
  );
  const haloMesh = new THREE.Mesh(
    new THREE.TubeGeometry(spline, 600, halo, 12, false),
    createMaterial(uniforms, { softness: 3.0, strength: 0.35 })
  );
  const group = new THREE.Group();
  group.add(haloMesh, coreMesh);

  const arcFraction = (u) => {
    const idx = nodes.findIndex((n) => n.u >= u);
    if (idx === 0) return 0;
    if (idx < 0) return 1;
    const a = nodes[idx - 1];
    const b = nodes[idx];
    const t = (u - a.u) / (b.u - a.u || 1);
    return fractions[idx - 1] + (fractions[idx] - fractions[idx - 1]) * t;
  };

  const set = ({ head, base, headGlow = 0, flash = 0, flow = 0, time = 0 }) => {
    uniforms.uHead.value = head >= 1 ? 1.01 : arcFraction(head);
    uniforms.uBase.value = base;
    uniforms.uHeadGlow.value = headGlow;
    uniforms.uFlash.value = flash;
    uniforms.uFlow.value = flow;
    uniforms.uTime.value = time;
  };

  return { group, set };
}
