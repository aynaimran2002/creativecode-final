// Turns level data into the flat plan the blueprint and simulation work with:
// power nodes (substation, buildings, lamps), places poles can't stand, and things wires can't cross.
// All coordinates are world metres on the ground plane (x, z).

import { TERRACE_EDGE } from '../data/level1.js';

const TRUNK_RADIUS = 0.7;   // keep poles this far from tree trunks
const CANOPY_RADIUS = 2.3;  // wires can't pass through big tree canopies

function rectAround(x, z, halfX, halfZ) {
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ };
}

function footprint(spec) {
  // Buildings are only ever turned by quarter turns, so swap sizes when turned sideways.
  const sideways = Math.abs(Math.sin(spec.rot ?? 0)) > 0.5;
  return rectAround(spec.x, spec.z, sideways ? spec.d : spec.w, sideways ? spec.w : spec.d);
}

export function buildMap(level) {
  const nodes = new Map();
  const add = node => nodes.set(node.id, node);

  const sub = level.substation;
  add({ id: sub.id, kind: 'substation', name: sub.name, demand: 0, supply: sub.supply, x: sub.x, z: sub.z,
    rect: rectAround(sub.x, sub.z, 2, 2), maxLines: level.puzzle.feeders });
  for (const b of level.buildings) {
    add({ id: b.id, kind: 'building', name: b.name, demand: b.demand, x: b.x, z: b.z, rect: footprint(b), maxLines: 1 });
  }
  const m = level.market;
  add({ id: m.id, kind: 'market', name: m.name, demand: m.demand, x: m.x, z: m.z, rect: rectAround(m.x, m.z, 1.6, 0.85), maxLines: 1 });
  level.lamps.forEach((lamp, i) => {
    add({ id: lamp.id, kind: 'lamp', name: `Street lamp ${i + 1}`, demand: 1, x: lamp.x, z: lamp.z, maxLines: 1 });
  });

  const { canal, bounds } = level;
  const stairsMinX = Math.min(...level.stairs.map(s => s.x)) - 1;
  const stairsMaxX = Math.max(...level.stairs.map(s => s.x)) + 1;
  const transformer = { x: sub.x + 3.0, z: sub.z + 2.5 };

  // Places poles can't stand, with the message shown when you try.
  const noPole = [
    { rect: { minX: canal.minX, maxX: canal.maxX, minZ: TERRACE_EDGE, maxZ: bounds.maxZ + 5 }, reason: 'No poles in the canal', kind: 'canal' },
    { rect: { minX: stairsMinX, maxX: stairsMaxX, minZ: TERRACE_EDGE, maxZ: TERRACE_EDGE + 2 }, reason: 'Keep the stairs clear', kind: 'stairs' },
    { rect: rectAround(transformer.x, transformer.z, 1.1, 1.0), reason: 'That’s the transformer yard', kind: 'yard' },
  ];
  for (const node of nodes.values()) {
    if (node.rect) noPole.push({ rect: grow(node.rect, 0.25), reason: `A pole can’t stand inside the ${node.name}`, kind: 'building', id: node.id });
  }

  const inBounds = t => t.x > bounds.minX && t.x < bounds.maxX && t.z > bounds.minZ && t.z < bounds.maxZ;
  const trees = level.trees.filter(inBounds).map(t => ({
    x: t.x, z: t.z, label: t.label ?? 'tree',
    canopy: t.blocksCables ? CANOPY_RADIUS * (t.s ?? 1) / 0.85 : 0,
  }));

  return {
    level, nodes, noPole, trees, bounds,
    canal: { ...canal, maxZ: bounds.maxZ },
    stairs: { minX: stairsMinX, maxX: stairsMaxX, minZ: TERRACE_EDGE, maxZ: TERRACE_EDGE + 2 },
    terraceEdge: TERRACE_EDGE,
    footbridgeZ: level.footbridgeZ,
    transformer,
    rules: level.puzzle,
  };
}

export function grow(r, by) {
  return { minX: r.minX - by, maxX: r.maxX + by, minZ: r.minZ - by, maxZ: r.maxZ + by };
}

export function insideRect(p, r) {
  return p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;
}

// Closest point of a rectangle to p (p itself if it's inside).
export function clampToRect(p, r) {
  return { x: Math.min(r.maxX, Math.max(r.minX, p.x)), z: Math.min(r.maxZ, Math.max(r.minZ, p.z)) };
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function distanceToSegment(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const lengthSq = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSq));
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

// Does the segment a→b pass through the inside of rectangle r? (Liang–Barsky clipping.)
export function segmentCrossesRect(a, b, r) {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dz = b.z - a.z;
  const edges = [[-dx, a.x - r.minX], [dx, r.maxX - a.x], [-dz, a.z - r.minZ], [dz, r.maxZ - a.z]];
  for (const [p, q] of edges) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t1 - t0 > 1e-4;
}

// Why a pole can't go at p, or null if it can.
export function poleProblem(map, p) {
  const { bounds } = map;
  if (p.x < bounds.minX + 0.3 || p.x > bounds.maxX - 0.3 || p.z < bounds.minZ + 0.3 || p.z > bounds.maxZ - 0.3) {
    return 'Poles must stay inside the town';
  }
  for (const zone of map.noPole) if (insideRect(p, zone.rect)) return zone.reason;
  for (const tree of map.trees) if (distance(p, tree) < TRUNK_RADIUS) return 'There’s a tree trunk there';
  for (const node of map.nodes.values()) {
    if (node.kind === 'lamp' && distance(p, node) < 0.5) return 'Too close to the lamp post';
  }
  return null;
}
