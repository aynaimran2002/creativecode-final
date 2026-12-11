import * as THREE from 'three';
import { place } from './assets.js';
import { makeAwning } from './props.js';
import { makeShopSign } from './signs.js';

// Builds a house from the Medieval Village MegaKit's modular pieces.
// Each wall module is 2 m wide and each storey is 3 m tall.
// A facade string has one letter per module:
//   W wall   w wide flat window   r wide round window   t thin round window
//   D round door   d flat door
const MODULE = 2;
const STOREY = 3;

const WALL_NAMES = {
  brick: { W: 'Wall_UnevenBrick_Straight', w: 'Wall_UnevenBrick_Window_Wide_Flat', r: 'Wall_UnevenBrick_Window_Wide_Round',
    t: 'Wall_UnevenBrick_Window_Thin_Round', D: 'Wall_UnevenBrick_Door_Round', d: 'Wall_UnevenBrick_Door_Flat' },
  plaster: { W: 'Wall_Plaster_Straight', w: 'Wall_Plaster_Window_Wide_Flat', r: 'Wall_Plaster_Window_Wide_Round',
    t: 'Wall_Plaster_Window_Thin_Round', D: 'Wall_Plaster_Door_Round', d: 'Wall_Plaster_Door_Flat' },
};
WALL_NAMES.grid = { ...WALL_NAMES.plaster, W: 'Wall_Plaster_WoodGrid' };

// Pieces that sit inside a wall's opening.
const INSERTS = {
  w: { name: 'Window_Wide_Flat1' }, r: { name: 'Window_Wide_Round1' }, t: { name: 'Window_Thin_Round1' },
  D: { name: 'Door_1_Round', x: -0.53 }, d: { name: 'Door_1_Flat', x: -0.53 },
};
const SHUTTERS = { w: 'WindowShutters_Wide_Flat_Open', r: 'WindowShutters_Wide_Round_Open', t: 'WindowShutters_Thin_Round_Open' };

// Window glass that can glow. Dark and slightly glossy while the power is off.
export function makeGlassMaterial() {
  return new THREE.MeshStandardMaterial({
    name: 'GlowGlass', color: '#1d2333', roughness: 0.18, metalness: 0.1,
    emissive: new THREE.Color('#ffb562'), emissiveIntensity: 0,
  });
}

function useGlass(object, glass) {
  object.traverse(child => {
    if (child.isMesh && child.material?.name === 'MI_WindowGlass') child.material = glass;
  });
}

// Where the wall modules go on each side, in the building's own coordinates.
function sideSlots(side, w, d) {
  const hw = w, hd = d; // half sizes in metres (modules are 2 m)
  const slots = [];
  if (side === 'front') for (let i = 0; i < w; i++) slots.push({ x: -hw + 1 + MODULE * i, z: hd, ry: 0 });
  if (side === 'back') for (let i = 0; i < w; i++) slots.push({ x: hw - 1 - MODULE * i, z: -hd, ry: Math.PI });
  if (side === 'right') for (let i = 0; i < d; i++) slots.push({ x: hw, z: hd - 1 - MODULE * i, ry: Math.PI / 2 });
  if (side === 'left') for (let i = 0; i < d; i++) slots.push({ x: -hw, z: -hd + 1 + MODULE * i, ry: -Math.PI / 2 });
  return slots;
}

export async function buildHouse(parent, spec, glass) {
  const group = new THREE.Group();
  group.name = spec.id;
  group.position.set(spec.x, spec.y ?? 0, spec.z);
  group.rotation.y = spec.rot ?? 0;
  parent.add(group);

  const { w, d } = spec;
  const jobs = [];

  spec.storeys.forEach((storey, level) => {
    const y = level * STOREY;
    const names = WALL_NAMES[storey.style];
    for (const side of ['front', 'back', 'left', 'right']) {
      const pattern = storey[side];
      sideSlots(side, w, d).forEach((slot, i) => {
        const code = pattern[i] ?? 'W';
        jobs.push(place(group, 'village', names[code], { ...slot, y }));
        const insert = INSERTS[code];
        if (insert) {
          // Offset along the wall, rotated into the wall's direction.
          const ox = (insert.x ?? 0) * Math.cos(slot.ry);
          const oz = -(insert.x ?? 0) * Math.sin(slot.ry);
          jobs.push(place(group, 'village', insert.name, { x: slot.x + ox, y, z: slot.z + oz, ry: slot.ry })
            .then(object => useGlass(object, glass)));
        }
        if (storey.shutters && SHUTTERS[code]) jobs.push(place(group, 'village', SHUTTERS[code], { ...slot, y }));
      });
    }
    // Corner posts tidy up the joints between walls.
    const corner = storey.style === 'brick' ? 'Corner_Exterior_Brick' : 'Corner_Exterior_Wood';
    const corners = [[-w, d, 0], [w, d, Math.PI / 2], [w, -d, Math.PI], [-w, -d, -Math.PI / 2]];
    for (const [x, z, ry] of corners) jobs.push(place(group, 'village', corner, { x, y, z, ry }));
  });

  const top = spec.storeys.length * STOREY;
  if (spec.roof?.type === 'terrace') {
    // A flat roof you can sit on: wooden floor tiles with a railing round the edge.
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
      jobs.push(place(group, 'village', 'Floor_WoodLight', { x: -w + 1 + MODULE * i, y: top + 0.13, z: -d + 1 + MODULE * j }));
    }
    for (const side of ['front', 'back', 'left', 'right']) {
      for (const slot of sideSlots(side, w, d)) {
        // The railing piece sits on the edge of a floor tile, so step one metre inwards.
        jobs.push(place(group, 'village', 'Balcony_Simple_Straight', {
          x: slot.x - Math.sin(slot.ry), y: top + 0.12, z: slot.z - Math.cos(slot.ry), ry: slot.ry,
        }));
      }
    }
  } else {
    // Roof: the kit names roofs by the span across the ridge × length along it.
    const ridgeAlongZ = spec.roof?.ridge !== 'x';
    const across = ridgeAlongZ ? 2 * w : 2 * d;
    const along = ridgeAlongZ ? 2 * d : 2 * w;
    jobs.push(place(group, 'village', `Roof_RoundTiles_${across}x${along}`, { y: top, ry: ridgeAlongZ ? 0 : Math.PI / 2 }));
    const gable = `Roof_Front_Brick${across}`;
    if (ridgeAlongZ) {
      jobs.push(place(group, 'village', gable, { y: top, z: d, ry: 0 }));
      jobs.push(place(group, 'village', gable, { y: top, z: -d, ry: Math.PI }));
    } else {
      jobs.push(place(group, 'village', gable, { y: top, x: w, ry: Math.PI / 2 }));
      jobs.push(place(group, 'village', gable, { y: top, x: -w, ry: -Math.PI / 2 }));
    }
  }
  if (spec.chimney) {
    jobs.push(place(group, 'village', 'Prop_Chimney', { x: spec.chimney[0], y: top + 0.3, z: spec.chimney[1] }));
  }

  if (spec.awning) {
    const awning = makeAwning(w * MODULE - 0.6, 1.5, spec.awningColours);
    awning.position.set(0, 2.85, d + 0.12);
    group.add(awning);
  }

  // Painted name board across the front. By default it sits just above the ground-floor windows.
  if (spec.sign) {
    const width = spec.sign.width ?? Math.min(w * MODULE - 0.5, 3.6);
    const height = spec.sign.height ?? 0.44;
    const sign = makeShopSign({ ...spec.sign, width, height });
    sign.position.set(spec.sign.x ?? 0, spec.sign.y ?? STOREY - 0.2, d + 0.16);
    group.add(sign);
  }

  // Warm light that spills out of the windows onto the street when powered.
  const light = new THREE.PointLight('#ffad5c', 0, 9, 1.6);
  light.position.set(0, 2.1, d + 1.6);
  light.userData.full = 14;
  group.add(light);

  await Promise.all(jobs);
  return { group, light, top };
}
