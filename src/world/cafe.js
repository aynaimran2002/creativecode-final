import * as THREE from 'three';
import { place } from './assets.js';

// Furnishes a building's flat roof as a café terrace: fairy lights strung between posts,
// little round tables with chairs, and a couple of plants. Everything is built in the
// building's own coordinates. Returns the glowing parts and the seats for diners to sit in.

const iron = new THREE.MeshStandardMaterial({ color: '#2a2b30', roughness: 0.5, metalness: 0.6 });
const wood = new THREE.MeshStandardMaterial({ color: '#7b5236', roughness: 0.8 });
const cloth = new THREE.MeshStandardMaterial({ color: '#efe4cc', roughness: 0.9 });

function part(geometry, material, x, y, z) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function cafeTable(parent, x, y, z) {
  const t = new THREE.Group();
  t.position.set(x, y, z);
  t.add(part(new THREE.CylinderGeometry(0.2, 0.24, 0.04, 14), iron, 0, 0.02, 0));
  t.add(part(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), iron, 0, 0.32, 0));
  t.add(part(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 20), wood, 0, 0.63, 0));
  t.add(part(new THREE.CylinderGeometry(0.41, 0.41, 0.012, 20), cloth, 0, 0.656, 0));
  parent.add(t);
  return t;
}

// A sagging string of bulbs between two points.
function bulbString(parent, a, b, bulbMaterial, { sag = 0.35, spacing = 0.32 } = {}) {
  const length = a.distanceTo(b);
  const count = Math.max(3, Math.round(length / spacing));
  const points = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    points.push(p);
  }
  const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.008, 4), iron);
  parent.add(wire);
  const bulb = new THREE.SphereGeometry(0.038, 8, 6);
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= Math.sin(t * Math.PI) * sag + 0.04;
    const m = new THREE.Mesh(bulb, bulbMaterial);
    m.position.copy(p);
    parent.add(m);
  }
}

export async function furnishRoofTerrace(group, spec, top) {
  const hw = spec.w, hd = spec.d; // half sizes in metres
  const floorY = top + 0.13;
  const jobs = [];

  // Warm fairy-light bulbs. They glow together with the café.
  const bulbs = new THREE.MeshStandardMaterial({ color: '#3b3226', emissive: new THREE.Color('#ffd08a'), emissiveIntensity: 0 });

  // Four posts in the corners carry the strings.
  const inset = 0.35, postHeight = 2.1;
  const corners = [[-hw + inset, -hd + inset], [hw - inset, -hd + inset], [hw - inset, hd - inset], [-hw + inset, hd - inset]];
  const tops = corners.map(([x, z]) => {
    group.add(part(new THREE.CylinderGeometry(0.04, 0.05, postHeight, 8), wood, x, floorY + postHeight / 2, z));
    return new THREE.Vector3(x, floorY + postHeight, z);
  });
  // Around the edge, then two strings crossing in the middle.
  for (let i = 0; i < 4; i++) bulbString(group, tops[i], tops[(i + 1) % 4], bulbs, { sag: 0.28 });
  bulbString(group, tops[0], tops[2], bulbs, { sag: 0.45 });
  bulbString(group, tops[1], tops[3], bulbs, { sag: 0.45 });

  // Two tables with two chairs each. Seats are returned so diners can sit in them.
  const seats = [];
  const tables = [[-0.85, 0.55], [0.95, -0.6]];
  for (const [tx, tz] of tables) {
    cafeTable(group, tx, floorY, tz);
    jobs.push(place(group, 'props', 'Mug', { x: tx + 0.12, y: floorY + 0.66, z: tz - 0.05 }));
    jobs.push(place(group, 'props', 'Table_Plate', { x: tx - 0.12, y: floorY + 0.66, z: tz + 0.06 }));
    for (const side of [-1, 1]) {
      // Chairs sit either side of the table along x, facing it.
      const cx = tx + side * 0.72;
      const facing = side < 0 ? Math.PI / 2 : -Math.PI / 2; // turn so the chair faces the table
      jobs.push(place(group, 'props', 'Chair_1', { x: cx, y: floorY, z: tz, ry: facing }));
      seats.push({ local: new THREE.Vector3(cx, floorY, tz), facing, side });
    }
  }
  // Plants in the free corners.
  jobs.push(place(group, 'nature', 'Bush_Common_Flowers', { x: -hw + 0.7, y: floorY, z: -hd + 0.7, s: 0.5 }));
  jobs.push(place(group, 'nature', 'Bush_Common_Flowers', { x: hw - 0.7, y: floorY, z: hd - 0.7, s: 0.5 }));

  // A soft warm glow over the terrace.
  const light = new THREE.PointLight('#ffc27a', 0, 7, 1.6);
  light.position.set(0, floorY + 2.4, 0);
  light.userData.full = 3.5;
  group.add(light);

  await Promise.all(jobs);
  // Convert seats to world space now that the group is placed.
  group.updateMatrixWorld(true);
  const worldYaw = group.rotation.y;
  return {
    materials: [bulbs],
    lights: [light],
    seats: seats.map(s => ({ position: group.localToWorld(s.local.clone()), facing: s.facing + worldYaw })),
  };
}
