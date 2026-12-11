// The player's electrical network: poles and the cables between nodes.
// It checks every rule when a cable is added and keeps an undo history.

import { clampToRect, distance, poleProblem, segmentCrossesRect, distanceToSegment, grow } from './map.js';

export class Network {
  constructor(map) {
    this.map = map;
    this.rules = map.rules;
    this.poles = new Map();   // id -> { id, x, z }
    this.cables = new Map();  // id -> { id, a, b, type }
    this.nextId = 1;
    this.history = [];
  }

  // --- Lookups -------------------------------------------------------------

  node(id) {
    return this.map.nodes.get(id) ?? this.poles.get(id);
  }

  isPole(id) {
    return this.poles.has(id);
  }

  linesAt(id) {
    let count = 0;
    for (const c of this.cables.values()) if (c.a === id || c.b === id) count++;
    return count;
  }

  maxLines(id) {
    return this.isPole(id) ? this.rules.pole.maxLines : this.node(id).maxLines;
  }

  // Where a cable actually touches each end. Buildings take the wire at the nearest point of their wall.
  ends(aId, bId) {
    const a = this.node(aId), b = this.node(bId);
    let pa = { x: a.x, z: a.z }, pb = { x: b.x, z: b.z };
    for (let i = 0; i < 2; i++) {
      if (a.rect) pa = clampToRect(pb, a.rect);
      if (b.rect) pb = clampToRect(pa, b.rect);
    }
    return [pa, pb];
  }

  // Ends for a cable whose far end is a loose point (while dragging).
  endsToPoint(aId, point) {
    const a = this.node(aId);
    const pa = a.rect ? clampToRect(point, a.rect) : { x: a.x, z: a.z };
    return [pa, point];
  }

  cableLength(cable) {
    const [pa, pb] = this.ends(cable.a, cable.b);
    return distance(pa, pb);
  }

  cost() {
    let wire = 0, metres = { light: 0, heavy: 0 };
    for (const c of this.cables.values()) {
      const length = this.cableLength(c);
      metres[c.type] += length;
      wire += length * this.rules.wires[c.type].costPerMetre;
    }
    const poles = this.poles.size * this.rules.pole.cost;
    return { total: Math.round(wire + poles), wire: Math.round(wire), poles, metres, poleCount: this.poles.size };
  }

  // Are two nodes already joined through the network?
  connected(fromId, toId) {
    const seen = new Set([fromId]);
    const queue = [fromId];
    while (queue.length) {
      const id = queue.shift();
      if (id === toId) return true;
      for (const c of this.cables.values()) {
        const next = c.a === id ? c.b : c.b === id ? c.a : null;
        if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    return false;
  }

  // --- Picking -----------------------------------------------------------------

  // The node under a point, if any. Poles and lamps are small targets; buildings use their footprint.
  nodeAt(p) {
    let best = null, bestDistance = Infinity;
    for (const pole of this.poles.values()) {
      const d = distance(p, pole);
      if (d < 0.6 && d < bestDistance) { best = pole.id; bestDistance = d; }
    }
    if (best) return best;
    for (const node of this.map.nodes.values()) {
      if (node.rect) {
        const r = grow(node.rect, 0.15);
        if (p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ) return node.id;
      } else if (distance(p, node) < 0.65) return node.id;
    }
    return null;
  }

  cableAt(p, tolerance = 0.4) {
    let best = null, bestDistance = tolerance;
    for (const c of this.cables.values()) {
      const [pa, pb] = this.ends(c.a, c.b);
      const d = distanceToSegment(p, pa, pb);
      if (d < bestDistance) { best = c.id; bestDistance = d; }
    }
    return best;
  }

  // --- Rule checks --------------------------------------------------------------

  // What's wrong with a straight wire between two ground points, ignoring the end nodes' own footprints.
  pathProblem(pa, pb, endIds) {
    const length = distance(pa, pb);
    if (length > this.rules.maxSpan + 1e-6) return `Too long: wires reach ${this.rules.maxSpan} m at most`;
    for (const node of this.map.nodes.values()) {
      if (!node.rect || endIds.includes(node.id)) continue;
      if (segmentCrossesRect(pa, pb, node.rect)) return `Wires can’t run over the ${node.name}`;
    }
    for (const tree of this.map.trees) {
      if (tree.canopy && distanceToSegment(tree, pa, pb) < tree.canopy) return `The ${tree.label.toLowerCase()} is in the way`;
    }
    return null;
  }

  // Check a proposed cable. start/end are { id } for existing nodes or { x, z } for a new pole.
  check(start, end) {
    for (const end_ of [start, end]) {
      if (!end_.id) {
        const problem = poleProblem(this.map, end_);
        if (problem) return { problem, at: end_ };
      }
    }
    if (start.id && end.id && start.id === end.id) return { problem: 'Pick a different end point' };
    const startNode = start.id ? this.node(start.id) : start;
    const endNode = end.id ? this.node(end.id) : end;

    // Work out the actual touch points.
    let pa, pb;
    if (start.id && end.id) [pa, pb] = this.ends(start.id, end.id);
    else if (start.id) [pa, pb] = this.endsToPoint(start.id, end);
    else if (end.id) [pb, pa] = this.endsToPoint(end.id, start);
    else [pa, pb] = [start, end];

    const pathProblem = this.pathProblem(pa, pb, [start.id, end.id].filter(Boolean));
    if (pathProblem) return { problem: pathProblem, at: pb, pa, pb };

    for (const ref of [start, end]) {
      if (!ref.id) continue;
      const node = this.node(ref.id);
      if (this.linesAt(ref.id) >= this.maxLines(ref.id)) {
        if (this.isPole(ref.id)) return { problem: `A pole carries ${this.rules.pole.maxLines} lines at most`, at: node };
        if (node.kind === 'substation') return { problem: `The substation has only ${node.maxLines} feeders`, at: node };
        return { problem: `The ${node.name} already has its line`, at: node };
      }
    }
    if (start.id && end.id) {
      if ([...this.cables.values()].some(c => (c.a === start.id && c.b === end.id) || (c.a === end.id && c.b === start.id))) {
        return { problem: 'Those two are already joined', at: endNode };
      }
      if (this.connected(start.id, end.id)) return { problem: 'That would close a loop', at: endNode };
    }
    return { problem: null, pa, pb, length: distance(pa, pb), startNode, endNode };
  }

  // --- Editing ---------------------------------------------------------------------

  save() {
    this.history.push(JSON.stringify({ poles: [...this.poles.values()], cables: [...this.cables.values()], nextId: this.nextId }));
    if (this.history.length > 200) this.history.shift();
  }

  restore(json) {
    const state = JSON.parse(json);
    this.poles = new Map(state.poles.map(p => [p.id, p]));
    this.cables = new Map(state.cables.map(c => [c.id, c]));
    this.nextId = state.nextId;
  }

  undo() {
    const previous = this.history.pop();
    if (previous) this.restore(previous);
    return Boolean(previous);
  }

  clear() {
    if (!this.cables.size && !this.poles.size) return;
    this.save();
    this.poles.clear();
    this.cables.clear();
  }

  addPole(p) {
    const id = `pole${this.nextId++}`;
    this.poles.set(id, { id, x: p.x, z: p.z });
    return id;
  }

  // Add a cable if the rules allow it. Returns the check result.
  add(start, end, type) {
    const result = this.check(start, end);
    if (result.problem) return result;
    this.save();
    const a = start.id ?? this.addPole(start);
    const b = end.id ?? this.addPole(end);
    const id = `cable${this.nextId++}`;
    this.cables.set(id, { id, a, b, type });
    return { ...result, cableId: id };
  }

  setType(cableId, type) {
    const cable = this.cables.get(cableId);
    if (!cable || cable.type === type) return false;
    this.save();
    cable.type = type;
    return true;
  }

  removeCable(cableId) {
    if (!this.cables.has(cableId)) return false;
    this.save();
    this.cables.delete(cableId);
    this.prunePoles();
    return true;
  }

  removePole(poleId) {
    if (!this.poles.has(poleId)) return false;
    this.save();
    for (const [id, c] of this.cables) if (c.a === poleId || c.b === poleId) this.cables.delete(id);
    this.poles.delete(poleId);
    this.prunePoles();
    return true;
  }

  // Poles only exist to hold wires, so drop any that end up with none.
  prunePoles() {
    for (const id of [...this.poles.keys()]) if (this.linesAt(id) === 0) this.poles.delete(id);
  }

  toJSON() {
    return { poles: [...this.poles.values()], cables: [...this.cables.values()] };
  }
}
