import * as THREE from 'three';

export function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createBackground() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, w * 0.5);
    g.addColorStop(0, '#0a1650');
    g.addColorStop(0.4, '#040924');
    g.addColorStop(1, '#010107');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

// Horizontal glow pool under the "A" — from the front it reads as a bright light line.
function createFloorGlow(x, y) {
  const texture = canvasTexture(512, 512, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(170,200,255,1)');
    g.addColorStop(0.18, 'rgba(80,120,255,0.75)');
    g.addColorStop(0.5, 'rgba(50,60,220,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.7), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, 0.1);
  return mesh;
}

function createParticles(count, bounds) {
  const sprite = canvasTexture(64, 64, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(160,185,255,0.6)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
  const base = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    base.set(
      [(Math.random() - 0.5) * bounds.x, (Math.random() - 0.5) * bounds.y, -Math.random() * bounds.z - 1],
      i * 3
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
  const material = new THREE.PointsMaterial({
    size: 0.05,
    map: sprite,
    color: 0x7f9bff,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);

  const update = (time) => {
    const pos = geometry.attributes.position;
    for (let i = 0; i < count; i++) {
      const phase = i * 12.9898;
      pos.setY(i, base[i * 3 + 1] + Math.sin(time * 0.12 + phase) * 0.2);
      pos.setX(i, base[i * 3] + Math.cos(time * 0.08 + phase) * 0.15);
    }
    pos.needsUpdate = true;
  };
  return { points, update };
}

export function createAtmosphere({ glowX, glowY }) {
  const floorGlow = createFloorGlow(glowX, glowY);
  const particles = createParticles(350, new THREE.Vector3(34, 16, 14));

  const update = (time) => {
    particles.update(time);
    floorGlow.material.opacity = 0.5 + Math.sin(time * 0.8) * 0.05;
  };
  // floorGlow belongs to the logo (moves with it); particles stay in the world.
  return { floorGlow, particles: particles.points, update };
}
