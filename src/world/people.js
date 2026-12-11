import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { loadingManager } from './assets.js';

// Villagers. Everyone is indoors during the blackout; each person steps out once the
// building or lamp they belong to is lit.
//
// Two kinds of people:
//  - Townsfolk (Baker, Postman, Kid): rigged glTF models with Idle and Walk animations.
//  - Background folk (RG Poly): static FBX meshes modelled in a T-pose. We bend their arms down
//    (and, for diners, their legs forward) by moving vertices in code, since they have no skeleton.

const TOWNSFOLK = '/assets/lowpoly-townsfolk/GLB/';
const RG = '/assets/rgpoly-characters/';
const RG_SCALE = 0.0085; // the FBX files are in centimetres; this makes them about 1.6 m tall

const gltfLoader = new GLTFLoader(loadingManager);
const fbxLoader = new FBXLoader(loadingManager);
fbxLoader.setResourcePath(`${RG}Textures/`);
const textureLoader = new THREE.TextureLoader(loadingManager);

let rgTextures = null;
function rgMaterials() {
  if (!rgTextures) {
    const load = name => {
      const t = textureLoader.load(`${RG}Textures/${name}`);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const atlas = new THREE.MeshStandardMaterial({ map: load('Mafia Atlas.png'), roughness: 0.85 });
    const cloth = new THREE.MeshStandardMaterial({ map: load('Character Cloths Texture.png'), roughness: 0.9 });
    rgTextures = { atlas, cloth };
  }
  return rgTextures;
}

// --- Reshaping the background folk --------------------------------------------------------

// Arms stick straight out at about 1.07 m; swing each one down, pivoting at its shoulder.
// Vertices near the shoulder bend partway so the joint doesn't tear.
function lowerArmsAtShoulders(geometry) {
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  const PY = 107, PZ = 32, angle = 78 * Math.PI / 180;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i), az = Math.abs(z);
    if (az < PZ - 6 || y < 82 || y > 128) continue;
    const w = Math.min(1, Math.max(0, (az - (PZ - 6)) / 10));
    const s = Math.sign(z), a = angle * w;
    const dy = y - PY, dz = az - PZ;
    p.setY(i, PY + dy * Math.cos(a) - dz * Math.sin(a));
    p.setZ(i, s * (PZ + dy * Math.sin(a) + dz * Math.cos(a)));
    if (n) {
      const ny = n.getY(i), nz = n.getZ(i) * s;
      n.setY(i, ny * Math.cos(a) - nz * Math.sin(a));
      n.setZ(i, s * (ny * Math.sin(a) + nz * Math.cos(a)));
    }
  }
  p.needsUpdate = true;
  if (n) n.needsUpdate = true;
}

// Swing the (short) legs forward at the hip so the figure sits with legs out in front.
// The figures face -x, so "forward" is -x.
const HIP = 33;
function sitDown(geometry) {
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    if (y > HIP + 4) continue;
    const w = Math.min(1, (HIP + 4 - y) / 8);
    const a = (-Math.PI / 2) * w;
    const dx = x, dy = y - HIP;
    const c = Math.cos(a), s = Math.sin(a);
    p.setX(i, dx * c - dy * s);
    p.setY(i, HIP + dx * s + dy * c);
    if (n) {
      const nx = n.getX(i), ny = n.getY(i);
      n.setX(i, nx * c - ny * s);
      n.setY(i, nx * s + ny * c);
    }
  }
  p.needsUpdate = true;
  if (n) n.needsUpdate = true;
}

// The FBX meshes arrive split into hundreds of tiny groups; merge them to one per material
// so each person costs a handful of draw calls instead of hundreds.
function compactGroups(geometry) {
  if (geometry.index || geometry.groups.length <= 1) return;
  const order = [...geometry.groups].sort((a, b) => a.materialIndex - b.materialIndex);
  const attributes = Object.entries(geometry.attributes);
  const fresh = attributes.map(([name, attr]) => [name, new attr.array.constructor(attr.array.length), attr.itemSize]);
  const groups = [];
  let cursor = 0;
  for (const g of order) {
    for (let k = 0; k < attributes.length; k++) {
      const [, attr] = attributes[k];
      const size = attr.itemSize;
      fresh[k][1].set(attr.array.subarray(g.start * size, (g.start + g.count) * size), cursor * size);
    }
    const last = groups[groups.length - 1];
    if (last && last.materialIndex === g.materialIndex) last.count += g.count;
    else groups.push({ start: cursor, count: g.count, materialIndex: g.materialIndex });
    cursor += g.count;
  }
  for (const [name, array, size] of fresh) geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  geometry.clearGroups();
  for (const g of groups) geometry.addGroup(g.start, g.count, g.materialIndex);
}

async function loadBackgroundPerson(name, pose) {
  const object = await fbxLoader.loadAsync(`${RG}FBX/${name}.fbx`);
  const { atlas, cloth } = rgMaterials();
  object.traverse(child => {
    if (!child.isMesh) return;
    compactGroups(child.geometry);
    lowerArmsAtShoulders(child.geometry);
    if (pose === 'sit') sitDown(child.geometry);
    child.geometry.computeBoundingSphere();
    child.material = [].concat(child.material).map(m => (m.name.includes('Cloths') ? cloth : atlas));
    if (child.material.length === 1) child.material = child.material[0];
    child.castShadow = true;
    child.receiveShadow = true;
  });
  object.scale.setScalar(RG_SCALE);
  // Wrap it so the wrapper's rotation means "facing" in our convention (0 = towards +z).
  const holder = new THREE.Group();
  object.rotation.y = Math.PI / 2; // the model faces -x; this turns it to face +z
  holder.add(object);
  return holder;
}

async function loadTownsfolk(name) {
  const gltf = await gltfLoader.loadAsync(`${TOWNSFOLK}${name}.glb`);
  gltf.scene.traverse(child => {
    if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; child.frustumCulled = false; }
  });
  const holder = new THREE.Group();
  holder.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const clips = Object.fromEntries(gltf.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
  return { holder, mixer, clips };
}

// --- The cast ----------------------------------------------------------------------------------

// Points along a closed path, walked at a steady pace.
function pathWalker(points, speed) {
  const segments = points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    return { from: p, to: q, length: Math.hypot(q[0] - p[0], q[1] - p[1]) };
  });
  const total = segments.reduce((t, s) => t + s.length, 0);
  let distance = 0;
  return dt => {
    distance = (distance + dt * speed) % total;
    let d = distance;
    for (const s of segments) {
      if (d <= s.length) {
        const t = d / s.length;
        return { x: s.from[0] + (s.to[0] - s.from[0]) * t, z: s.from[1] + (s.to[1] - s.from[1]) * t, yaw: Math.atan2(s.to[0] - s.from[0], s.to[1] - s.from[1]) };
      }
      d -= s.length;
    }
    return { x: points[0][0], z: points[0][1], yaw: 0 };
  };
}

export async function buildCast(parent, level, glow, { groundY, seats = [] }) {
  const people = [];
  const jobs = [];

  for (const spec of level.people.townsfolk) {
    jobs.push(loadTownsfolk(spec.model).then(({ holder, mixer, clips }) => {
      holder.scale.setScalar(spec.scale ?? 1);
      holder.position.set(spec.x, groundY(spec.z) + (spec.lift ?? 0), spec.z);
      holder.rotation.y = spec.facing ?? 0;
      if (spec.hide) holder.traverse(c => { if (spec.hide.includes(c.name)) c.visible = false; });
      parent.add(holder);
      const action = clips[spec.path ? 'Walk' : 'Idle'];
      action?.play();
      action && (action.time = Math.random() * action.getClip().duration);
      people.push({ spec, holder, mixer, walk: spec.path ? pathWalker(spec.path, spec.speed ?? 1) : null });
    }));
  }

  const background = [...level.people.background];
  // Diners fill the café seats in order.
  level.people.diners.forEach((model, i) => {
    const seat = seats[i];
    if (seat) background.push({ model, seat, trigger: level.people.dinerTrigger, pose: 'sit' });
  });
  for (const spec of background) {
    jobs.push(loadBackgroundPerson(spec.model, spec.pose).then(holder => {
      if (spec.seat) {
        // Sit on the chair: the hip sits a little above the floor at chair height.
        holder.position.copy(spec.seat.position);
        holder.position.y += 0.46 - HIP * RG_SCALE;
        holder.rotation.y = spec.seat.facing;
        // Shift back onto the seat (the chair's centre) since legs now stick forward.
        holder.translateZ(-0.05);
      } else {
        holder.position.set(spec.x, groundY(spec.z), spec.z);
        holder.rotation.y = spec.facing ?? 0;
      }
      parent.add(holder);
      people.push({ spec, holder });
    }));
  }
  await Promise.all(jobs);

  for (const person of people) {
    person.shown = false;
    person.appear = 0;
    person.holder.visible = false;
    person.baseScale = person.holder.scale.x;
  }

  // Each frame: step out when your light comes on, hide again when the power is off.
  function update(dt) {
    for (const person of people) {
      const level = glow.targets.get(person.spec.trigger)?.level ?? 0;
      if (!person.shown && level > 0.95) {
        person.shown = true;
        person.appear = 0;
        person.holder.visible = true;
      } else if (person.shown && level === 0) {
        person.shown = false;
        person.holder.visible = false;
      }
      if (!person.shown) continue;
      // A small pop as they appear.
      person.appear = Math.min(1, person.appear + dt * 2.5);
      const t = person.appear;
      const pop = t < 1 ? 1 + Math.sin(t * Math.PI) * 0.12 : 1;
      person.holder.scale.setScalar(person.baseScale * Math.min(1, t * 1.6) * pop);
      person.mixer?.update(dt);
      if (person.walk) {
        const { x, z, yaw } = person.walk(dt);
        person.holder.position.set(x, groundY(z), z);
        person.holder.rotation.y = yaw;
      }
    }
  }
  return { people, update };
}
