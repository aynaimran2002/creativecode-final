// Works out what happens when the switch is thrown.
//
// Power spreads outward from the substation along the cables (the network is always a tree,
// because the blueprint refuses loops). Each cable carries the total demand of everything
// beyond it. If that is more than the cable is rated for, it burns out and everything past
// it goes dark. The result is a timeline of events for the 3D scene to play back.

const SPEED = 7;       // metres per second the "pulse" of power travels, for the animation
const HOP_DELAY = 0.18; // a short pause at each pole or building so lights come on one by one

export function simulate(network) {
  const { map, rules } = network;
  const rootId = map.level.substation.id;

  // Adjacency list.
  const links = new Map();
  for (const cable of network.cables.values()) {
    for (const [from, to] of [[cable.a, cable.b], [cable.b, cable.a]]) {
      if (!links.has(from)) links.set(from, []);
      links.get(from).push({ to, cable });
    }
  }

  // Walk outward from the substation, recording each node's parent cable and arrival time.
  const parent = new Map([[rootId, null]]);
  const arrival = new Map([[rootId, 0]]);
  const order = [rootId];
  for (let i = 0; i < order.length; i++) {
    const id = order[i];
    for (const { to, cable } of links.get(id) ?? []) {
      if (parent.has(to)) continue;
      parent.set(to, cable);
      arrival.set(to, arrival.get(id) + network.cableLength(cable) / SPEED + HOP_DELAY);
      order.push(to);
    }
  }

  // Add up demand from the leaves back towards the substation.
  const demandBeyond = new Map();
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    let total = network.node(id).demand ?? 0;
    for (const { to, cable } of links.get(id) ?? []) {
      if (parent.get(to) === cable) total += demandBeyond.get(to);
    }
    demandBeyond.set(id, total);
  }

  const loads = new Map();
  const overloaded = new Set();
  for (const id of order) {
    const cable = parent.get(id);
    if (!cable) continue;
    const load = demandBeyond.get(id);
    loads.set(cable.id, { load, capacity: rules.wires[cable.type].capacity });
    if (load > rules.wires[cable.type].capacity) overloaded.add(cable.id);
  }

  // Build the timeline. A node is cut off if any cable between it and the substation burned out.
  const events = [{ t: 0, type: 'on', id: rootId }];
  const cutOff = new Map([[rootId, false]]);
  for (const id of order.slice(1)) {
    const cable = parent.get(id);
    const from = cable.a === id ? cable.b : cable.a;
    const burns = overloaded.has(cable.id);
    cutOff.set(id, cutOff.get(from) || burns);
    if (burns && !cutOff.get(from)) {
      events.push({ t: arrival.get(from) + (arrival.get(id) - arrival.get(from)) * 0.6, type: 'burn', cable: cable.id });
    }
  }

  const consumers = [...map.nodes.values()].filter(n => n.demand > 0);
  const lit = [], failed = [], unconnected = [];
  for (const node of consumers) {
    if (!parent.has(node.id)) { unconnected.push(node.id); continue; }
    if (cutOff.get(node.id)) {
      failed.push(node.id);
      events.push({ t: arrival.get(node.id), type: 'fail', id: node.id });
    } else {
      lit.push(node.id);
      events.push({ t: arrival.get(node.id), type: 'on', id: node.id });
    }
  }
  events.sort((a, b) => a.t - b.t);

  const cost = network.cost().total;
  const allLit = lit.length === consumers.length;
  const stars = !allLit ? 0 : rules.stars.filter(limit => cost <= limit).length;
  return {
    events, loads, overloaded, arrival, lit, failed, unconnected,
    total: consumers.length, cost, allLit, overBudget: cost > rules.budget, stars,
    duration: events.length ? events[events.length - 1].t : 0,
  };
}
