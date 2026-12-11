import * as THREE from 'three';
import { place, kitTexture } from './assets.js';
import { buildHouse, makeGlassMaterial } from './buildings.js';
import { makeLamppost, makeMarketStall, makePlanter, makeTransformer, makeBreadBasket } from './props.js';
import { makeChalkboard } from './signs.js';
import { makeCanalWater, makeSkyReflection, makeRowboat } from './canal.js';
import { furnishRoofTerrace } from './cafe.js';
import { buildCast } from './people.js';
import { TERRACE_EDGE, TERRACE_HEIGHT, groundY } from '../data/level1.js';

const TILE = 2.4; // metres per repeat of the cobblestone texture

// A flat rectangle whose texture repeats in world units instead of stretching.
function worldPlane(width, height, material, tile = TILE) {
  const geometry = new THREE.PlaneGeometry(width, height);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width / tile, uv.getY(i) * height / tile);
  const plane = new THREE.Mesh(geometry, material);
  plane.receiveShadow = true;
  return plane;
}

function groundRect(parent, material, minX, maxX, minZ, maxZ, y) {
  const plane = worldPlane(maxX - minX, maxZ - minZ, material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set((minX + maxX) / 2, y, (minZ + maxZ) / 2);
  parent.add(plane);
  return plane;
}

function wallRect(parent, material, minX, maxX, minY, maxY, z) {
  const plane = worldPlane(maxX - minX, maxY - minY, material, 2.6);
  plane.position.set((minX + maxX) / 2, (minY + maxY) / 2, z);
  plane.castShadow = true;
  parent.add(plane);
  return plane;
}

function addAtmosphere(scene) {
  scene.background = new THREE.Color('#1b1f38');
  scene.fog = new THREE.Fog('#262a4a', 42, 85);

  // Cool blue-violet twilight from the sky, deep plum bounce from the ground.
  scene.add(new THREE.HemisphereLight('#8c92d6', '#4a3644', 1.7));

  const moon = new THREE.DirectionalLight('#b3bcff', 2.1);
  moon.position.set(-16, 26, 12);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 20, bottom: -20, near: 1, far: 80 });
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.03;
  scene.add(moon);

  // Faint dusky rose rim from the horizon behind the village.
  const rim = new THREE.DirectionalLight('#d88a9a', 0.35);
  rim.position.set(10, 8, -30);
  scene.add(rim);
}

export async function buildVillage(scene, level, glow, renderer) {
  addAtmosphere(scene);
  const animated = []; // things that move every frame
  const root = new THREE.Group();
  root.name = 'village';
  scene.add(root);
  const jobs = [];

  // --- Ground ---------------------------------------------------------------
  const cobble = new THREE.MeshStandardMaterial({
    map: kitTexture('T_UnevenBrick_BaseColor', { srgb: true }),
    normalMap: kitTexture('T_UnevenBrick_Normal'),
    roughnessMap: kitTexture('T_UnevenBrick_Roughness'),
    color: '#c9bdb4',
  });
  const stoneWall = new THREE.MeshStandardMaterial({
    map: kitTexture('T_Brick_BaseColor', { srgb: true }),
    normalMap: kitTexture('T_Brick_Normal'),
    roughnessMap: kitTexture('T_Brick_Roughness'),
    color: '#b7aaa3',
  });
  const grass = new THREE.MeshStandardMaterial({
    map: kitTexture('T_Noise_Terrain', { srgb: true }), color: '#6f8a5a', roughness: 1,
  });

  const { canal, bounds } = level;
  // Wide grassy base so the edges of the square never show the void.
  // It leaves a gap where the canal runs, so the water shows through.
  const meadows = [
    [-70, canal.minX, -60, 50], [canal.maxX, 70, -60, 50], [canal.minX, canal.maxX, -60, TERRACE_EDGE],
  ];
  for (const [minX, maxX, minZ, maxZ] of meadows) {
    const meadow = groundRect(root, grass, minX, maxX, minZ, maxZ, -0.03);
    const uv = meadow.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.12, uv.getY(i) * 0.12);
  }
  // Cobbled roads leading out of the square, so it feels like part of a bigger town.
  groundRect(root, cobble, -4.5, -0.5, bounds.maxZ, bounds.maxZ + 20, -0.005);
  groundRect(root, cobble, bounds.minX - 30, bounds.minX, 0.5, 4.5, -0.005);
  groundRect(root, cobble, bounds.maxX, bounds.maxX + 30, 2.3, 4.6, -0.005);
  // Lower square, split around the canal.
  groundRect(root, cobble, bounds.minX, canal.minX, TERRACE_EDGE, bounds.maxZ, 0);
  groundRect(root, cobble, canal.maxX, bounds.maxX, TERRACE_EDGE, bounds.maxZ, 0);
  // Raised terrace and its retaining wall.
  groundRect(root, cobble, bounds.minX, bounds.maxX, bounds.minZ, TERRACE_EDGE, TERRACE_HEIGHT);
  wallRect(root, stoneWall, bounds.minX, canal.minX, 0, TERRACE_HEIGHT, TERRACE_EDGE);
  wallRect(root, stoneWall, canal.maxX, bounds.maxX, 0, TERRACE_HEIGHT, TERRACE_EDGE);
  for (const x of [bounds.minX, bounds.maxX]) {
    const side = worldPlane(bounds.maxZ - bounds.minZ, TERRACE_HEIGHT + 0.6, stoneWall, 2.6);
    side.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
    side.position.set(x, (TERRACE_HEIGHT - 0.6) / 2, (bounds.minZ + bounds.maxZ) / 2);
    root.add(side);
  }

  // Arch where the canal runs under the terrace.
  const archWidth = canal.maxX - canal.minX;
  const archShape = new THREE.Shape();
  archShape.moveTo(-archWidth / 2, canal.waterY);
  archShape.lineTo(archWidth / 2, canal.waterY);
  archShape.lineTo(archWidth / 2, TERRACE_HEIGHT);
  archShape.lineTo(-archWidth / 2, TERRACE_HEIGHT);
  archShape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, canal.waterY + 0.05, archWidth / 2 - 0.35, 0, Math.PI, false);
  archShape.holes.push(hole);
  const archGeometry = new THREE.ShapeGeometry(archShape);
  const archUV = archGeometry.attributes.uv;
  for (let i = 0; i < archUV.count; i++) archUV.setXY(i, archUV.getX(i) / 2.6, archUV.getY(i) / 2.6);
  const arch = new THREE.Mesh(archGeometry, stoneWall);
  arch.position.set((canal.minX + canal.maxX) / 2, 0, TERRACE_EDGE);
  arch.receiveShadow = true;
  root.add(arch);
  const tunnel = new THREE.Mesh(new THREE.PlaneGeometry(archWidth, 2), new THREE.MeshBasicMaterial({ color: '#07080d' }));
  tunnel.position.set((canal.minX + canal.maxX) / 2, 0, TERRACE_EDGE - 0.6);
  root.add(tunnel);

  // --- Canal ------------------------------------------------------------------
  const canalLength = canal.maxZ - canal.minZ + 20;
  const canalCenterZ = canal.minZ + canalLength / 2;
  for (const [x, ry] of [[canal.minX, Math.PI / 2], [canal.maxX, -Math.PI / 2]]) {
    const bank = worldPlane(canalLength, 1.2, stoneWall, 2.6);
    bank.rotation.y = ry;
    bank.position.set(x, -0.6, canalCenterZ);
    root.add(bank);
  }
  const water = makeCanalWater({ width: archWidth, length: canalLength, envMap: makeSkyReflection(renderer) });
  water.group.position.set((canal.minX + canal.maxX) / 2, canal.waterY, canalCenterZ);
  root.add(water.group);
  animated.push(water.update);

  // Little wooden footbridge across the canal.
  const plank = new THREE.MeshStandardMaterial({ color: '#6a4a35', roughness: 0.9 });
  const bridge = new THREE.Group();
  bridge.position.set((canal.minX + canal.maxX) / 2, 0, level.footbridgeZ);
  for (let i = 0; i < 9; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(archWidth + 0.9, 0.12, 0.26), plank);
    p.position.set(0, 0.07, -1 + i * 0.25);
    p.castShadow = p.receiveShadow = true;
    bridge.add(p);
  }
  for (const z of [-1.1, 1.1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(archWidth + 0.9, 0.08, 0.08), plank);
    rail.position.set(0, 0.85, z);
    rail.castShadow = true;
    bridge.add(rail);
    for (const x of [-(archWidth / 2 + 0.3), 0, archWidth / 2 + 0.3]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.1), plank);
      post.position.set(x, 0.45, z);
      post.castShadow = true;
      bridge.add(post);
    }
  }
  root.add(bridge);

  // --- Stairs and terrace edge -----------------------------------------------
  for (const flight of level.stairs) {
    jobs.push(place(root, 'village', 'Stairs_Exterior_Straight', { x: flight.x, z: flight.z, ry: 0 }));
  }
  const stairMin = Math.min(...level.stairs.map(s => s.x)) - 1;
  const stairMax = Math.max(...level.stairs.map(s => s.x)) + 1;
  for (let x = bounds.minX + 1; x < bounds.maxX; x += 2) {
    if (x > stairMin && x < stairMax) continue;
    jobs.push(place(root, 'village', 'Prop_ExteriorBorder_Straight1', { x, y: TERRACE_HEIGHT, z: TERRACE_EDGE, ry: Math.PI }));
  }

  // --- Buildings ----------------------------------------------------------------
  const terraceY = groundY;
  const seats = []; // café chairs for diners to sit in
  for (const spec of level.buildings) {
    const glass = makeGlassMaterial();
    jobs.push(buildHouse(root, { ...spec, y: terraceY(spec.z) }, glass).then(async ({ group, light, top }) => {
      // A roof terrace brings its own fairy lights, which glow with the building.
      const terrace = spec.roof?.type === 'terrace' ? await furnishRoofTerrace(group, spec, top) : null;
      if (terrace) seats.push(...terrace.seats);
      glow.register(spec.id, {
        materials: [glass, ...(terrace?.materials ?? [])],
        lights: [light, ...(terrace?.lights ?? [])],
      });
    }));
  }

  // Substation: a small brick power house with a fenced transformer yard.
  const sub = level.substation;
  const subGlass = makeGlassMaterial();
  const transformer = makeTransformer();
  transformer.group.position.set(sub.x + 3.0, terraceY(sub.z), sub.z + 2.5);
  root.add(transformer.group);
  jobs.push(buildHouse(root, {
    id: 'substation', x: sub.x, z: sub.z, y: terraceY(sub.z), w: 2, d: 2, rot: 0,
    storeys: [{ style: 'brick', front: 'DW', back: 'WW', left: 'WW', right: 'tW' }], roof: { ridge: 'z' }, sign: sub.sign,
  }, subGlass).then(({ light }) => {
    glow.register('substation', { materials: [subGlass, ...transformer.materials], lights: [light, ...transformer.lights] });
  }));
  for (const [x, z, ry] of [[sub.x + 3.0, sub.z + 3.5, 0], [sub.x + 4.1, sub.z + 2.4, Math.PI / 2]]) {
    jobs.push(place(root, 'village', 'Prop_WoodenFence_Single', { x, y: terraceY(sub.z), z, ry }));
  }

  // --- Market stall and street lamps -------------------------------------------
  const market = makeMarketStall();
  market.group.position.set(level.market.x, 0, level.market.z);
  market.group.rotation.y = level.market.rot ?? 0;
  root.add(market.group);
  glow.register(level.market.id, { materials: market.materials, lights: market.lights, emissive: 3.2 });

  for (const lamp of level.lamps) {
    const post = makeLamppost();
    post.group.position.set(lamp.x, groundY(lamp.z), lamp.z);
    root.add(post.group);
    glow.register(lamp.id, { materials: post.materials, lights: post.lights, emissive: 4 });
  }

  // --- Trees and greenery ------------------------------------------------------
  for (const tree of level.trees) {
    jobs.push(place(root, 'nature', tree.model, { x: tree.x, y: groundY(tree.z), z: tree.z, s: tree.s, ry: tree.x * 0.7 }));
  }
  // A darker band of forest behind and beside the village.
  const backdrop = ['Pine_1', 'CommonTree_3', 'Pine_4', 'CommonTree_4', 'Pine_5', 'CommonTree_1'];
  for (let i = 0; i < 14; i++) {
    const x = bounds.minX - 10 + i * 3.9 + Math.sin(i * 2.3) * 1.2;
    const z = bounds.minZ - 3.5 - (i % 3) * 2.4;
    jobs.push(place(root, 'nature', backdrop[i % backdrop.length], { x, y: TERRACE_HEIGHT - 0.2, z, s: 1 + (i % 4) * 0.12, ry: i }));
  }
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (bounds.maxX + 3 + (i % 3) * 2.2);
    const z = bounds.minZ + 2 + Math.floor(i / 2) * 6;
    jobs.push(place(root, 'nature', backdrop[(i + 2) % backdrop.length], { x, y: -0.2, z, s: 0.9 + (i % 3) * 0.1, ry: i * 2 }));
  }
  const { decor } = level;
  decor.bushes.forEach(([x, z], i) => {
    jobs.push(place(root, 'nature', 'Bush_Common_Flowers', { x, y: groundY(z), z, s: 0.75 + (i % 3) * 0.12, ry: i * 1.3 }));
  });

  // Scatter grass, ferns and flowers over the meadow around the square (never on the cobbles or roads).
  const onPaving = (x, z) =>
    (x > bounds.minX - 0.5 && x < bounds.maxX + 0.5 && z > bounds.minZ - 0.5 && z < bounds.maxZ + 0.5) ||
    (x > -5 && x < 0 && z > bounds.maxZ) || (z > 0 && z < 5 && x < bounds.minX) ||
    (x > bounds.maxX && z > 2 && z < 5) ||
    (x > canal.minX - 0.6 && x < canal.maxX + 0.6 && z > TERRACE_EDGE);
  const tufts = ['Grass_Common_Short', 'Grass_Common_Tall', 'Grass_Wispy_Short', 'Clover_1', 'Fern_1', 'Flower_3_Group', 'Flower_4_Group'];
  let seed = 4021;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let placed = 0, tries = 0; placed < 150 && tries < 1200; tries++) {
    const x = (random() - 0.5) * 62;
    const z = -16 + random() * 36;
    if (onPaving(x, z)) continue;
    const name = tufts[Math.floor(random() * tufts.length)];
    const s = name === 'Fern_1' ? 0.18 + random() * 0.1 : name.startsWith('Flower') ? 0.3 + random() * 0.15 : 0.7 + random() * 0.5;
    jobs.push(place(root, 'nature', name, { x, z, s, ry: random() * 6.28 }));
    placed++;
  }
  // Low stone kerb around the open edges of the square.
  for (let x = bounds.minX + 1; x < bounds.maxX; x += 2) {
    if ((x > canal.minX - 1 && x < canal.maxX + 1) || (x > -5 && x < 0)) continue;
    jobs.push(place(root, 'village', 'Prop_ExteriorBorder_Straight1', { x, z: bounds.maxZ, ry: 0 }));
  }
  for (const x of decor.vines) {
    jobs.push(place(root, 'village', 'Prop_Vine2', { x, y: TERRACE_HEIGHT - 0.05, z: TERRACE_EDGE + 0.02, s: 0.48 }));
  }

  // --- Clutter and shopfront details -------------------------------------------------
  for (const [name, x, z, s = 1, ry = 0, lift = 0] of decor.props) {
    jobs.push(place(root, 'props', name, { x, y: groundY(z) + lift, z, s, ry }));
  }
  for (const [x, z, lift] of decor.breadBaskets) {
    const basket = makeBreadBasket();
    basket.position.set(x, groundY(z) + lift, z);
    root.add(basket);
  }
  for (const board of decor.chalkboards) {
    const chalkboard = makeChalkboard(board.lines);
    chalkboard.position.set(board.x, groundY(board.z), board.z);
    chalkboard.rotation.y = board.ry;
    root.add(chalkboard);
  }
  for (const planter of decor.planters) jobs.push(makePlanter(root, { ...planter, y: groundY(planter.z) }));

  // A rowboat moored in the canal, bobbing gently. Its lantern lights with the canal lamp.
  const boat = makeRowboat();
  boat.group.position.set(decor.boat.x, canal.waterY - 0.12, decor.boat.z);
  boat.group.rotation.y = decor.boat.ry;
  root.add(boat.group);
  glow.targets.get('lamp_canal')?.materials.push(...boat.materials);
  const iron = new THREE.MeshStandardMaterial({ color: '#2a2b30', roughness: 0.6, metalness: 0.5 });
  const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.45, 10), iron);
  bollard.position.set(canal.minX - 0.35, 0.22, decor.boat.z + 0.9);
  bollard.castShadow = true;
  root.add(bollard);
  let boatTime = 0;
  animated.push(dt => {
    boatTime += dt;
    boat.group.position.y = canal.waterY - 0.12 + Math.sin(boatTime * 1.3) * 0.025;
    boat.group.rotation.z = Math.sin(boatTime * 1.1) * 0.03;
    boat.group.rotation.x = Math.sin(boatTime * 0.8 + 1) * 0.015;
  });
  const { wagon } = decor;
  jobs.push(place(root, 'village', 'Prop_Wagon', { x: wagon.x, y: 0, z: wagon.z, ry: wagon.ry, s: wagon.s }));

  await Promise.all(jobs);

  // Villagers come last, once the café seats exist.
  const cast = await buildCast(root, level, glow, { groundY, seats });
  animated.push(cast.update);

  return { root, update: dt => animated.forEach(fn => fn(dt)) };
}
