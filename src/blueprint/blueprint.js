import { Network } from './network.js';
import { simulate } from '../sim/simulate.js';
import {
  drawPaper, drawPlan, drawNodes, drawCable, drawPole, drawCallout, drawTag, drawPulse,
  RED, AMBER, LIGHT_WIRE, HEAVY_WIRE, INK, INK_FAINT,
} from './draw.js';

// The blueprint workspace: the player lays wires and poles on a plan of the village.
//
// Controls
//   Drag from the substation, a pole or a building to lay a wire. A pole goes up wherever a wire
//   ends on open ground (or starts there). Click a wire with the other wire tool to swap its type.
//   Erase tool or right-click removes a wire or pole. 1 / 2 / E pick tools, Ctrl+Z undoes, Enter tests.

const SNAP = 0.5; // metres
const fmt = n => Math.round(n).toLocaleString('en-GB');
const BOLT = '<i class="ic-bolt"></i>';
const COIN = '<i class="ic-coin"></i>';

export class Blueprint {
  constructor(root, map, { onTest }) {
    this.root = root;
    this.map = map;
    this.rules = map.rules;
    this.network = new Network(map);
    this.onTest = onTest;
    this.tool = 'light';
    this.drag = null;
    this.hover = null;
    this.message = null;
    this.lastResult = null;   // the last real test (shows burnt wires)
    this.live = simulate(this.network); // loads worked out after every edit
    this.showLoads = true;
    this.coachTarget = null;  // a node the tutorial is pointing at
    this.visible = false;
    this.ready = false;

    this.canvas = root.querySelector('#bp-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.cache = document.createElement('canvas');

    this.buildPanels();
    this.bindInput();
    window.addEventListener('resize', () => this.layout());
    document.fonts?.ready.then(() => this.layout());
  }

  get consumers() {
    return [...this.map.nodes.values()].filter(n => n.demand > 0);
  }

  // --- Panels -------------------------------------------------------------------------

  buildPanels() {
    const { wires, pole, maxSpan, budget, stars } = this.rules;
    const tools = this.root.querySelector('#bp-tools');
    const toolButton = (tool, swatch, name, detail, key) => `
      <button class="tool" data-tool="${tool}">
        <span class="swatch ${swatch}"></span>
        <span class="tool-text"><b>${name}</b><small>${detail}</small></span>
        <kbd>${key}</kbd>
      </button>`;
    tools.innerHTML = `
      <div class="panel-title">Tools</div>
      ${toolButton('light', 'light', wires.light.name, `Carries up to ${wires.light.capacity} ${BOLT}<br>${wires.light.costPerMetre} ${COIN} per metre`, '1')}
      ${toolButton('heavy', 'heavy', wires.heavy.name, `Carries up to ${wires.heavy.capacity} ${BOLT}<br>${wires.heavy.costPerMetre} ${COIN} per metre`, '2')}
      ${toolButton('erase', 'erase', 'Erase', 'Or right-click a wire', 'E')}
      <div class="tool-row">
        <button id="bp-undo" class="mini">Undo</button>
        <button id="bp-clear" class="mini">Clear all</button>
      </div>
      <div class="spec">
        <div><span>Each pole</span><b>${pole.cost} ${COIN}</b></div>
        <div><span>Longest wire</span><b>${maxSpan} m</b></div>
        <div><span>Wires per pole</span><b>${pole.maxLines}</b></div>
      </div>
      <label class="toggle"><input type="checkbox" id="bp-show-loads" checked> Show power on wires</label>`;
    tools.querySelectorAll('.tool').forEach(b => b.addEventListener('click', () => this.setTool(b.dataset.tool)));
    tools.querySelector('#bp-undo').addEventListener('click', () => this.undo());
    tools.querySelector('#bp-clear').addEventListener('click', () => this.edit(() => this.network.clear()));
    tools.querySelector('#bp-show-loads').addEventListener('change', e => { this.showLoads = e.target.checked; this.render(); });

    this.root.querySelector('#bp-budget').textContent = fmt(budget);
    this.root.querySelector('#bp-stars-note').innerHTML = `★★★ at ${fmt(stars[2])} or less`;
    this.meterMax = budget * 1.15;
    this.root.querySelector('#bp-mark-3').style.left = `${(stars[2] / this.meterMax) * 100}%`;
    this.root.querySelector('#bp-mark-2').style.left = `${(stars[1] / this.meterMax) * 100}%`;
    this.root.querySelector('#bp-mark-budget').style.left = `${(budget / this.meterMax) * 100}%`;

    const supply = this.map.nodes.get(this.map.level.substation.id).supply;
    this.root.querySelector('#bp-demand').innerHTML = `${this.consumers.reduce((t, n) => t + n.demand, 0)} ${BOLT}`;
    this.root.querySelector('#bp-supply').innerHTML = `${supply} ${BOLT}`;
    this.root.querySelector('#bp-goal-count').textContent = this.consumers.length;

    this.root.querySelector('#bp-switch').addEventListener('click', () => this.test());
    this.setTool('light');
    this.updatePanels();
  }

  setTool(tool) {
    this.tool = tool;
    this.root.querySelectorAll('.tool').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
    this.canvas.style.cursor = tool === 'erase' ? 'not-allowed' : 'crosshair';
    this.render();
  }

  // Which nodes have an unbroken path back to the substation (ignoring overloads).
  poweredSet() {
    const root = this.map.level.substation.id;
    const seen = new Set([root]);
    const queue = [root];
    while (queue.length) {
      const id = queue.shift();
      for (const c of this.network.cables.values()) {
        const next = c.a === id ? c.b : c.b === id ? c.a : null;
        if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
      }
    }
    return seen;
  }

  updatePanels() {
    const cost = this.network.cost();
    const { budget, stars } = this.rules;
    this.root.querySelector('#bp-cost-value').textContent = fmt(cost.total);
    const fill = this.root.querySelector('#bp-meter-fill');
    fill.style.width = `${Math.min(100, (cost.total / this.meterMax) * 100)}%`;
    fill.dataset.state = cost.total > budget ? 'over' : cost.total <= stars[2] ? 'great' : 'ok';
    this.root.querySelector('#bp-cost').classList.toggle('over', cost.total > budget);
    const metres = cost.metres.light + cost.metres.heavy;
    this.root.querySelector('#bp-counts').textContent = `${cost.poleCount} poles · ${metres.toFixed(0)} m wire`;

    // Power needed: buildings individually, lamps grouped.
    const powered = this.poweredSet();
    const rows = [];
    const lamps = [];
    for (const node of this.consumers) {
      if (node.kind === 'lamp') { lamps.push(node); continue; }
      rows.push(`<tr class="${powered.has(node.id) ? 'on' : ''}"><td class="dot"></td><td>${node.name}</td><td class="u">${node.demand} ${BOLT}</td></tr>`);
    }
    const lampsOn = lamps.filter(l => powered.has(l.id)).length;
    rows.push(`<tr class="${lampsOn === lamps.length ? 'on' : lampsOn ? 'part' : ''}"><td class="dot"></td><td>Street lamps <span class="dim">${lampsOn}/${lamps.length}</span></td><td class="u">1 ${BOLT} each</td></tr>`);
    this.root.querySelector('#bp-load-table').innerHTML = rows.join('');

    const connected = this.consumers.filter(n => powered.has(n.id)).length;
    this.root.querySelector('#bp-goal-done').textContent = connected;
    this.root.querySelector('.bp-goal').classList.toggle('complete', connected === this.consumers.length);
  }

  // --- Layout and drawing ------------------------------------------------------------------

  layout() {
    if (!this.visible) return;
    const width = window.innerWidth, height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [this.canvas, this.cache]) {
      c.width = Math.round(width * dpr);
      c.height = Math.round(height * dpr);
    }
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.dpr = dpr;

    // Fit the plan into the space the panels leave free, so nothing is ever hidden behind them.
    const rect = sel => this.root.querySelector(sel).getBoundingClientRect();
    const tools = rect('#bp-tools'), loads = rect('.bp-loads'), cost = rect('#bp-cost'), title = rect('.bp-title');
    const area = {
      left: tools.right + 34,
      right: loads.left - 30,
      top: Math.max(cost.bottom, title.bottom) + 34,
      bottom: height - 62,
    };
    const b = this.map.bounds;
    const availW = Math.max(100, area.right - area.left);
    const availH = Math.max(100, area.bottom - area.top);
    const scale = Math.max(6, Math.min(availW / (b.maxX - b.minX), availH / (b.maxZ - b.minZ)));
    const fw = (b.maxX - b.minX) * scale, fh = (b.maxZ - b.minZ) * scale;
    const frame = { x: area.left + (availW - fw) / 2, y: area.top + (availH - fh) / 2, w: fw, h: fh };
    this.view = {
      scale, frame, bounds: b,
      toScreen: (x, z) => ({ x: frame.x + (x - b.minX) * scale, y: frame.y + (z - b.minZ) * scale }),
      toWorld: (sx, sy) => ({ x: b.minX + (sx - frame.x) / scale, z: b.minZ + (sy - frame.y) / scale }),
    };

    const cctx = this.cache.getContext('2d');
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaper(cctx, width, height, this.view);
    drawPlan(cctx, this.map, this.view);
    this.render();
  }

  render() {
    if (this.frameRequested || !this.visible || !this.view) return;
    this.frameRequested = true;
    requestAnimationFrame(() => {
      this.frameRequested = false;
      this.draw();
    });
  }

  draw() {
    const { ctx, view, network } = this;
    const now = performance.now() / 1000;
    let animating = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.cache, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const tested = this.lastResult;
    const flagged = new Set(tested ? tested.failed : []);
    drawNodes(ctx, this.map, view, { powered: this.poweredSet(), hover: this.hover?.node, flagged });

    // Cables. Loads come from the live simulation; a real test also marks burnt wires.
    const loads = this.live.loads;
    for (const cable of network.cables.values()) {
      const [pa, pb] = network.ends(cable.a, cable.b).map(p => view.toScreen(p.x, p.z));
      const info = loads.get(cable.id);
      const overloaded = info && info.load > info.capacity;
      const burnt = tested?.overloaded.has(cable.id);
      const hovered = this.hover?.cable === cable.id;
      const showRed = burnt || (this.showLoads && overloaded) || (hovered && this.tool === 'erase');
      drawCable(ctx, pa, pb, cable.type, { color: showRed ? RED : undefined, glow: hovered });
      // A small dot where the wire meets a building wall.
      for (const [id, p] of [[cable.a, pa], [cable.b, pb]]) {
        if (network.node(id).rect) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
          ctx.fillStyle = cable.type === 'heavy' ? HEAVY_WIRE : LIGHT_WIRE;
          ctx.fill();
        }
      }
      if (info && (this.showLoads || burnt || hovered)) {
        const color = overloaded ? RED : info.load === info.capacity ? AMBER : '#9fd8b0';
        drawTag(ctx, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2, overloaded ? `${info.load}/${info.capacity} TOO MUCH` : `${info.load}/${info.capacity}`, color, { bolt: !overloaded });
      }
    }
    for (const pole of network.poles.values()) {
      const p = view.toScreen(pole.x, pole.z);
      const hovered = this.hover?.node === pole.id;
      drawPole(ctx, p, { hover: hovered, color: hovered && this.tool === 'erase' ? RED : INK });
    }

    // Before the first wire, point at the substation.
    const sub = this.map.nodes.get(this.map.level.substation.id);
    if (!network.cables.size && !this.drag?.moved && !this.root.classList.contains('coaching')) {
      const c = view.toScreen(sub.x, sub.z);
      drawPulse(ctx, c.x, c.y, (sub.rect.maxX - sub.rect.minX) * view.scale * 0.55, now);
      drawCallout(ctx, { x: c.x + (sub.rect.maxX - sub.x) * view.scale, y: c.y - 10 }, 'Start here: drag from the substation', 1, AMBER);
      animating = true;
    }
    // Tutorial highlight.
    if (this.coachTarget) {
      const node = this.map.nodes.get(this.coachTarget);
      if (node) {
        const c = view.toScreen(node.x, node.z);
        const r = node.rect ? Math.max(node.rect.maxX - node.rect.minX, node.rect.maxZ - node.rect.minZ) * view.scale * 0.6 : 12;
        drawPulse(ctx, c.x, c.y, r, now);
        animating = true;
      }
    }

    // The wire being dragged out, with its reach circle and length.
    if (this.drag?.moved) {
      const { check, startPoint, endPoint } = this.drag;
      const pa = view.toScreen(startPoint.x, startPoint.z);
      const pb = view.toScreen(endPoint.x, endPoint.z);
      ctx.save();
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = INK_FAINT;
      ctx.beginPath();
      ctx.arc(pa.x, pa.y, this.rules.maxSpan * view.scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      const bad = Boolean(check.problem);
      drawCable(ctx, pa, pb, this.tool, { color: bad ? RED : undefined, dashed: true });
      if (!this.drag.end.id) drawPole(ctx, pb, { color: bad ? RED : INK });
      const length = Math.hypot(endPoint.x - startPoint.x, endPoint.z - startPoint.z);
      const cost = length * this.rules.wires[this.tool].costPerMetre + (this.drag.end.id ? 0 : this.rules.pole.cost);
      drawTag(ctx, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2 - 14, `${length.toFixed(1)} m · ${fmt(cost)} coins`, bad ? RED : INK);
      if (bad) drawCallout(ctx, pb, check.problem, 0.95);
    }

    // A rule message that fades out after a moment.
    if (this.message) {
      const age = (performance.now() - this.message.time) / 1000;
      if (age > 2.8) this.message = null;
      else {
        drawCallout(ctx, this.message.at, this.message.text, Math.min(1, (2.8 - age) * 2));
        animating = true;
      }
    }
    if (animating) this.render();
  }

  // --- Input ------------------------------------------------------------------------------

  pointerWorld(event) {
    const rect = this.canvas.getBoundingClientRect();
    return this.view.toWorld(event.clientX - rect.left, event.clientY - rect.top);
  }

  snap(p) {
    return { x: Math.round(p.x / SNAP) * SNAP, z: Math.round(p.z / SNAP) * SNAP };
  }

  say(text, worldPoint) {
    if (!this.view) return;
    this.message = { text, at: this.view.toScreen(worldPoint.x, worldPoint.z), time: performance.now() };
    this.render();
  }

  // Run an edit, then refresh. Any edit clears the last test's marks and reworks the live loads.
  edit(fn) {
    const changed = fn();
    if (changed === false) return;
    this.lastResult = null;
    this.live = simulate(this.network);
    this.updatePanels();
    this.render();
  }

  undo() {
    this.edit(() => this.network.undo());
  }

  bindInput() {
    const c = this.canvas;
    c.addEventListener('contextmenu', e => e.preventDefault());

    c.addEventListener('pointerdown', event => {
      const p = this.pointerWorld(event);
      if (event.button === 2) { this.eraseAt(p); return; }
      if (event.button !== 0) return;
      if (this.tool === 'erase') { this.eraseAt(p); return; }
      const nodeId = this.network.nodeAt(p);
      const start = nodeId ? { id: nodeId } : this.snap(p);
      const startPoint = nodeId ? this.network.node(nodeId) : start;
      c.setPointerCapture(event.pointerId);
      this.drag = { start, startPoint, endPoint: startPoint, end: start, origin: p, moved: false, check: {} };
    });

    c.addEventListener('pointermove', event => {
      const p = this.pointerWorld(event);
      if (!this.drag) {
        const node = this.network.nodeAt(p);
        const cable = node ? null : this.network.cableAt(p);
        if (node !== this.hover?.node || cable !== this.hover?.cable) {
          this.hover = { node, cable };
          this.render();
        }
        return;
      }
      const drag = this.drag;
      if (!drag.moved && Math.hypot(p.x - drag.origin.x, p.z - drag.origin.z) < 0.3) return;
      drag.moved = true;
      const nodeId = this.network.nodeAt(p);
      drag.end = nodeId && nodeId !== drag.start.id ? { id: nodeId } : this.snap(p);
      drag.check = this.network.check(drag.start, drag.end);
      // Draw from the real touch points when we know them.
      if (drag.check.pa) {
        drag.startPoint = drag.check.pa;
        drag.endPoint = drag.check.pb;
      } else {
        const target = drag.end.id ? this.network.node(drag.end.id) : drag.end;
        drag.startPoint = drag.start.id ? this.network.endsToPoint(drag.start.id, target)[0] : drag.start;
        drag.endPoint = target;
      }
      this.render();
    });

    const finish = event => {
      const drag = this.drag;
      if (!drag) return;
      this.drag = null;
      if (!drag.moved) {
        // A click: swap a wire's type if one is under the pointer.
        const cableId = this.network.cableAt(this.pointerWorld(event));
        if (cableId) this.edit(() => this.network.setType(cableId, this.tool));
        this.render();
        return;
      }
      const result = this.network.add(drag.start, drag.end, this.tool);
      if (result.problem) this.say(result.problem, result.at ?? drag.endPoint);
      else this.edit(() => true);
    };
    c.addEventListener('pointerup', finish);
    c.addEventListener('pointercancel', () => { this.drag = null; this.render(); });

    window.addEventListener('keydown', event => {
      if (!this.visible || event.target.closest?.('input, textarea')) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); this.undo(); return; }
      if (event.key === '1') this.setTool('light');
      if (event.key === '2') this.setTool('heavy');
      if (event.key.toLowerCase() === 'e') this.setTool('erase');
      if (event.key === 'Escape' && this.drag) { this.drag = null; this.render(); }
      if (event.key === 'Enter') this.test();
    });
  }

  eraseAt(p) {
    const nodeId = this.network.nodeAt(p);
    if (nodeId && this.network.isPole(nodeId)) { this.edit(() => this.network.removePole(nodeId)); return; }
    const cableId = this.network.cableAt(p);
    if (cableId) this.edit(() => this.network.removeCable(cableId));
  }

  // --- Showing, hiding and testing ------------------------------------------------------------

  setReady(ready) {
    this.ready = ready;
    const button = this.root.querySelector('#bp-switch');
    button.disabled = !ready;
    button.querySelector('.label').textContent = ready ? 'Throw the switch' : 'Building the village…';
  }

  setCoachTarget(id) {
    this.coachTarget = id;
    this.render();
  }

  test() {
    if (!this.ready || !this.visible || this.root.classList.contains('coaching')) return;
    if (!this.network.cables.size) {
      this.say('Lay some wire first', this.map.nodes.get(this.map.level.substation.id));
      return;
    }
    // Throw the lever, let it land, then switch over to the village.
    const button = this.root.querySelector('#bp-switch');
    if (button.classList.contains('thrown')) return;
    button.classList.add('thrown');
    setTimeout(() => {
      const result = simulate(this.network);
      this.lastResult = result;
      this.onTest(result, this.network);
    }, 650);
  }

  show() {
    this.visible = true;
    this.root.querySelector('#bp-switch').classList.remove('thrown');
    this.root.classList.remove('hidden');
    this.updatePanels();
    this.layout();
  }

  hide() {
    this.visible = false;
    this.root.classList.add('hidden');
  }
}
