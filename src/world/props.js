import * as THREE from 'three';
import { place, kitTexture } from './assets.js';

// Small hand-built props the asset packs don't include.

const iron = new THREE.MeshStandardMaterial({ color: '#25272e', roughness: 0.5, metalness: 0.65 });
const timber = new THREE.MeshStandardMaterial({ color: '#5a3b2a', roughness: 0.85 });
const lightWood = new THREE.MeshStandardMaterial({ color: '#8a6142', roughness: 0.8 });

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// --- Striped fabric ---------------------------------------------------------

function stripeTexture(colors, stripes, scallops = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = scallops ? 96 : 256;
  const ctx = canvas.getContext('2d');
  const sw = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(i * sw, 0, Math.ceil(sw), canvas.height);
  }
  // Soft fabric shading: darker towards the edges of each stripe.
  for (let i = 0; i < stripes; i++) {
    const g = ctx.createLinearGradient(i * sw, 0, (i + 1) * sw, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.10)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = g;
    ctx.fillRect(i * sw, 0, sw, canvas.height);
  }
  if (scallops) {
    // Cut half-circle scallops out of the bottom edge.
    ctx.globalCompositeOperation = 'destination-out';
    const r = sw / 2;
    for (let i = 0; i < stripes; i++) {
      ctx.beginPath();
      ctx.ellipse(i * sw + r, canvas.height + r * 0.15, r * 1.02, r * 0.75, 0, Math.PI, 0, true);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'destination-over';
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const AWNING_COLOURS = ['#ece3cf', '#59603f'];

// A sloped shop awning fixed to a wall. The group's origin is where it meets the wall.
export function makeAwning(width, depth = 1.4, colours = AWNING_COLOURS) {
  const group = new THREE.Group();
  const stripes = Math.max(4, Math.round(width / 0.42) | 1);
  const drop = 0.6;
  const slope = Math.hypot(depth, drop);
  const canvas = new THREE.Mesh(
    new THREE.PlaneGeometry(width, slope),
    new THREE.MeshStandardMaterial({ map: stripeTexture(colours, stripes), side: THREE.DoubleSide, roughness: 0.9 }),
  );
  canvas.rotation.x = -Math.PI / 2 + Math.atan2(drop, depth);
  canvas.position.set(0, -drop / 2, depth / 2);
  canvas.castShadow = canvas.receiveShadow = true;
  group.add(canvas);

  const valance = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 0.34),
    new THREE.MeshStandardMaterial({ map: stripeTexture(colours, stripes, true), side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.5 }),
  );
  valance.position.set(0, -drop - 0.15, depth);
  valance.castShadow = true;
  group.add(valance);

  // Iron brackets at each end.
  for (const sx of [-1, 1]) {
    const arm = mesh(new THREE.CylinderGeometry(0.025, 0.025, slope, 6), iron, sx * (width / 2 - 0.05), -drop / 2 - 0.05, depth / 2);
    arm.rotation.x = Math.PI / 2 + Math.atan2(drop, depth);
    group.add(arm);
  }
  return group;
}

// --- Street lamp -------------------------------------------------------------

export function makeLamppost() {
  const group = new THREE.Group();
  group.add(mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.4, 10), iron, 0, 0.2, 0));
  group.add(mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.25, 10), iron, 0, 0.52, 0));
  group.add(mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.75, 8), iron, 0, 1.95, 0));
  group.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 10), iron, 0, 1.2, 0));
  group.add(mesh(new THREE.CylinderGeometry(0.1, 0.07, 0.14, 10), iron, 0, 3.32, 0));

  // Lantern head: glass box inside a thin iron frame, topped by a little roof.
  const glass = new THREE.MeshStandardMaterial({
    color: '#2a2a30', roughness: 0.2, emissive: new THREE.Color('#ffbf6b'), emissiveIntensity: 0,
  });
  const head = new THREE.Group();
  head.position.y = 3.62;
  head.add(mesh(new THREE.BoxGeometry(0.3, 0.42, 0.3), glass));
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    head.add(mesh(new THREE.BoxGeometry(0.035, 0.46, 0.035), iron, x * 0.16, 0, z * 0.16));
  }
  head.add(mesh(new THREE.BoxGeometry(0.36, 0.04, 0.36), iron, 0, -0.23, 0));
  const cap = mesh(new THREE.ConeGeometry(0.31, 0.26, 4), iron, 0, 0.34, 0);
  cap.rotation.y = Math.PI / 4;
  head.add(cap);
  head.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), iron, 0, 0.5, 0));
  group.add(head);

  const light = new THREE.PointLight('#ffb766', 0, 11, 1.5);
  light.position.y = 3.55;
  light.userData.full = 9;
  group.add(light);
  return { group, materials: [glass], lights: [light] };
}

// --- Barrels, crates, planters ----------------------------------------------

const barrelGeometry = (() => {
  const points = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    points.push(new THREE.Vector2(0.3 + Math.sin(t * Math.PI) * 0.06, t * 0.9));
  }
  return new THREE.LatheGeometry(points, 14);
})();
const barrelWood = new THREE.MeshStandardMaterial({ color: '#6f4a30', roughness: 0.8 });
const barrelTop = new THREE.MeshStandardMaterial({ color: '#4d3322', roughness: 0.9 });

export function makeBarrel() {
  const group = new THREE.Group();
  group.add(mesh(barrelGeometry, barrelWood));
  group.add(mesh(new THREE.CircleGeometry(0.3, 14).rotateX(-Math.PI / 2), barrelTop, 0, 0.9, 0));
  for (const y of [0.14, 0.76]) {
    const hoop = mesh(new THREE.TorusGeometry(0.335, 0.018, 5, 18), iron, 0, y, 0);
    hoop.rotation.x = Math.PI / 2;
    group.add(hoop);
  }
  return group;
}

export async function makePlanter(parent, { x, y = 0, z, ry = 0, length = 1.6 }) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = ry;
  parent.add(group);
  const stone = new THREE.MeshStandardMaterial({
    map: kitTexture('T_RockTrim_BaseColor', { srgb: true }),
    normalMap: kitTexture('T_RockTrim_Normal'), roughness: 0.9,
  });
  group.add(mesh(new THREE.BoxGeometry(length, 0.55, 0.7), stone, 0, 0.275, 0));
  group.add(mesh(new THREE.BoxGeometry(length - 0.12, 0.05, 0.58), new THREE.MeshStandardMaterial({ color: '#2d241e' }), 0, 0.56, 0));
  const flowers = ['Flower_3_Group', 'Flower_4_Group', 'Bush_Common_Flowers'];
  const count = Math.max(2, Math.round(length / 0.55));
  const jobs = [];
  for (let i = 0; i < count; i++) {
    const fx = -length / 2 + (i + 0.5) * (length / count);
    const name = flowers[i % flowers.length];
    const s = name.startsWith('Bush') ? 0.42 : 0.32;
    jobs.push(place(group, 'nature', name, { x: fx, y: 0.55, z: 0, ry: i * 1.7, s }));
  }
  await Promise.all(jobs);
  return group;
}

// --- Market stall ------------------------------------------------------------

export function makeMarketStall() {
  const group = new THREE.Group();
  const width = 2.8, depth = 1.3;
  // Counter.
  group.add(mesh(new THREE.BoxGeometry(width, 0.85, depth * 0.7), timber, 0, 0.425, 0.1));
  group.add(mesh(new THREE.BoxGeometry(width + 0.1, 0.07, depth * 0.78), lightWood, 0, 0.88, 0.1));
  // Posts.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    group.add(mesh(new THREE.BoxGeometry(0.09, 2.55, 0.09), timber, sx * (width / 2 - 0.05), 1.27, sz * (depth / 2)));
  }
  // Striped pitched canopy.
  const canopy = makeAwning(width + 0.35, depth / 2 + 0.35, ['#efe6d2', '#a2413a']);
  canopy.position.set(0, 2.85, 0);
  group.add(canopy);
  const back = makeAwning(width + 0.35, depth / 2 + 0.35, ['#efe6d2', '#a2413a']);
  back.position.set(0, 2.85, 0);
  back.rotation.y = Math.PI;
  group.add(back);

  // Crates of produce on the counter.
  const fruit = ['#c0392b', '#e08a2c', '#d8b23a', '#7b9a3c'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }));
  const ball = new THREE.SphereGeometry(0.075, 8, 6);
  for (let c = 0; c < 4; c++) {
    const cx = -width / 2 + 0.38 + c * 0.68;
    group.add(mesh(new THREE.BoxGeometry(0.58, 0.16, 0.48), lightWood, cx, 0.99, 0.12));
    for (let i = 0; i < 12; i++) {
      group.add(mesh(ball, fruit[c], cx - 0.2 + (i % 4) * 0.135, 1.1 + (i > 7 ? 0.06 : 0), 0.0 + Math.floor(i / 4) * 0.12));
    }
  }

  // A hanging lantern and a string of little bulbs along the canopy edge.
  const glow = new THREE.MeshStandardMaterial({ color: '#2b2a2c', roughness: 0.3, emissive: new THREE.Color('#ffc27a'), emissiveIntensity: 0 });
  const bulb = new THREE.SphereGeometry(0.045, 8, 6);
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const sag = Math.sin(t * Math.PI) * 0.12;
    group.add(mesh(bulb, glow, -width / 2 + t * width, 2.05 - sag, depth / 2 + 0.38));
  }
  group.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.4, 4), iron, 0.6, 2.42, 0.2));
  group.add(mesh(new THREE.BoxGeometry(0.17, 0.24, 0.17), glow, 0.6, 2.12, 0.2));

  const light = new THREE.PointLight('#ffb766', 0, 8, 1.6);
  light.position.set(0, 2.0, 0.9);
  light.userData.full = 8;
  group.add(light);
  return { group, materials: [glow], lights: [light] };
}

// --- Bread for the bakery display -----------------------------------------------

export function makeBreadBasket() {
  const group = new THREE.Group();
  const basket = new THREE.MeshStandardMaterial({ color: '#8b6a3e', roughness: 0.9, side: THREE.DoubleSide });
  const crust = new THREE.MeshStandardMaterial({ color: '#b9773a', roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: '#8f5424', roughness: 0.6 });
  group.add(mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.14, 14, 1, true), basket, 0, 0.07, 0));
  group.add(mesh(new THREE.CircleGeometry(0.25, 14).rotateX(-Math.PI / 2), basket, 0, 0.02, 0));
  const loaf = new THREE.CapsuleGeometry(0.06, 0.16, 4, 8).rotateZ(Math.PI / 2);
  const roll = new THREE.SphereGeometry(0.07, 10, 8).scale(1, 0.7, 1);
  [[-0.1, 0.11, -0.05, 0.4, loaf, crust], [0.09, 0.11, 0.06, -0.3, loaf, dark], [0, 0.17, 0, 1.2, loaf, crust],
    [-0.12, 0.1, 0.12, 0, roll, dark], [0.14, 0.1, -0.1, 0, roll, crust]].forEach(([x, y, z, ry, g, m]) => {
    const piece = mesh(g, m, x, y, z);
    piece.rotation.y = ry;
    group.add(piece);
  });
  return group;
}

// --- Substation transformer ---------------------------------------------------

export function makeTransformer() {
  const group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: '#4e5b55', roughness: 0.6, metalness: 0.35 });
  const ceramic = new THREE.MeshStandardMaterial({ color: '#d9d2c3', roughness: 0.35 });
  group.add(mesh(new THREE.BoxGeometry(1.5, 0.25, 1.1), new THREE.MeshStandardMaterial({ color: '#6b6763', roughness: 0.9 }), 0, 0.12, 0));
  group.add(mesh(new THREE.BoxGeometry(1.2, 1.3, 0.85), body, 0, 0.9, 0));
  for (let i = 0; i < 5; i++) group.add(mesh(new THREE.BoxGeometry(0.04, 1.0, 0.95), body, -0.5 + i * 0.25, 0.9, 0));
  for (const x of [-0.38, 0, 0.38]) {
    for (let k = 0; k < 3; k++) group.add(mesh(new THREE.CylinderGeometry(0.09 - k * 0.012, 0.09 - k * 0.012, 0.07, 10), ceramic, x, 1.62 + k * 0.1, 0));
  }
  const indicator = new THREE.MeshStandardMaterial({ color: '#3a2a22', emissive: new THREE.Color('#ff9a3c'), emissiveIntensity: 0 });
  group.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), indicator, 0.42, 1.25, 0.44));
  const light = new THREE.PointLight('#ffa552', 0, 6, 1.8);
  light.position.set(0, 1.6, 0.9);
  light.userData.full = 5;
  group.add(light);
  return { group, materials: [indicator], lights: [light] };
}
