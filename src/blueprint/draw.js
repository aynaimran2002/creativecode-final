// Drawing the blueprint: an engineer's plan of the village on navy drafting paper.
// Everything is drawn in CSS pixels; `view` converts world metres to the screen.

export const INK = '#d3e5f5';
export const INK_DIM = 'rgba(211,229,245,0.5)';
export const INK_FAINT = 'rgba(211,229,245,0.18)';
export const AMBER = '#f2b65a';
export const RED = '#ff7466';
export const LIGHT_WIRE = '#8fd0ff';
export const HEAVY_WIRE = '#f2b65a';
export const MONO = '"IBM Plex Mono", Consolas, monospace';

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function label(ctx, text, x, y, { size = 10, color = INK, align = 'center', weight = 500, spacing = 1.2, baseline = 'middle' } = {}) {
  ctx.font = `${weight} ${size}px ${MONO}`;
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(text, x, y);
  ctx.letterSpacing = '0px';
}

function rectPath(ctx, view, r) {
  const a = view.toScreen(r.minX, r.minZ), b = view.toScreen(r.maxX, r.maxZ);
  ctx.beginPath();
  ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
  return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
}

function hatch(ctx, box, gap, color, angle = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let d = -box.h; d < box.w + box.h; d += gap) {
    ctx.moveTo(box.x + d, box.y + (angle > 0 ? 0 : box.h));
    ctx.lineTo(box.x + d + box.h, box.y + (angle > 0 ? box.h : 0));
  }
  ctx.stroke();
  ctx.restore();
}

// Cloud-like scalloped circle, the drafting symbol for a tree canopy.
function canopy(ctx, cx, cy, r, bumps = 9) {
  ctx.beginPath();
  for (let i = 0; i < bumps; i++) {
    const a0 = (i / bumps) * Math.PI * 2, a1 = ((i + 1) / bumps) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const p0 = [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r];
    const p1 = [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r];
    const c = [cx + Math.cos(am) * r * 1.22, cy + Math.sin(am) * r * 1.22];
    if (i === 0) ctx.moveTo(...p0);
    ctx.quadraticCurveTo(c[0], c[1], p1[0], p1[1]);
  }
  ctx.closePath();
}

// --- Paper and plan (drawn once per resize into a cached canvas) ----------------------

export function drawPaper(ctx, width, height, view) {
  const g = ctx.createRadialGradient(width * 0.5, height * 0.45, 50, width * 0.5, height * 0.5, Math.max(width, height) * 0.75);
  g.addColorStop(0, '#173b63');
  g.addColorStop(1, '#0b2140');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // Paper grain and the odd ink speck.
  const random = seeded(1234);
  for (let i = 0; i < width * height / 140; i++) {
    ctx.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(random() * width, random() * height, 1 + random() * 1.5, 1 + random() * 1.5);
  }

  // Fine background grid across the whole sheet, 1 m minor and 5 m major lines.
  const f = view.frame;
  for (const [step, color] of [[1, 'rgba(140,190,255,0.05)'], [5, 'rgba(140,190,255,0.1)']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(view.toWorld(0, 0).x); ; x += step) {
      const sx = Math.round(view.toScreen(x, 0).x) + 0.5;
      if (sx > width) break;
      ctx.moveTo(sx, 0); ctx.lineTo(sx, height);
    }
    for (let z = Math.floor(view.toWorld(0, 0).z); ; z += step) {
      const sy = Math.round(view.toScreen(0, z).y) + 0.5;
      if (sy > height) break;
      ctx.moveTo(0, sy); ctx.lineTo(width, sy);
    }
    ctx.stroke();
  }

  // Sheet frame: thick outer line, thin inner line.
  ctx.strokeStyle = INK_DIM;
  ctx.lineWidth = 2;
  ctx.strokeRect(f.x - 12, f.y - 12, f.w + 24, f.h + 24);
  ctx.lineWidth = 1;
  ctx.strokeRect(f.x - 6, f.y - 6, f.w + 12, f.h + 12);

  // Grid references along the frame: letters across, numbers down (every 4 m).
  const { bounds } = view;
  let index = 0;
  for (let x = bounds.minX; x < bounds.maxX; x += 4, index++) {
    const sx = view.toScreen(x + 2, 0).x;
    label(ctx, String.fromCharCode(65 + index), sx, f.y - 18, { size: 9, color: INK_DIM });
    ctx.fillStyle = INK_DIM;
    ctx.fillRect(Math.round(view.toScreen(x, 0).x), f.y - 12, 1, 6);
  }
  index = 1;
  for (let z = bounds.minZ; z < bounds.maxZ; z += 4, index++) {
    const sy = view.toScreen(0, z + 2).y;
    label(ctx, String(index), f.x - 20, sy, { size: 9, color: INK_DIM });
    ctx.fillStyle = INK_DIM;
    ctx.fillRect(f.x - 12, Math.round(view.toScreen(0, z).y), 6, 1);
  }
}

export function drawPlan(ctx, map, view) {
  const s = view.scale;
  const { bounds } = map;

  // Paved square outline.
  ctx.setLineDash([]);
  ctx.strokeStyle = INK_FAINT;
  ctx.lineWidth = 1;
  rectPath(ctx, view, bounds);
  ctx.stroke();

  // Raised terrace and its retaining wall.
  const terrace = rectPath(ctx, view, { minX: bounds.minX, maxX: bounds.maxX, minZ: bounds.minZ, maxZ: map.terraceEdge });
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  ctx.fill();
  const wallY = view.toScreen(0, map.terraceEdge).y;
  ctx.strokeStyle = INK_DIM;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(terrace.x, wallY); ctx.lineTo(terrace.x + terrace.w, wallY);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(terrace.x, wallY - 4); ctx.lineTo(terrace.x + terrace.w, wallY - 4);
  ctx.stroke();
  label(ctx, 'TERRACE  +1.00', terrace.x + 8, wallY - 14, { size: 9, color: INK_DIM, align: 'left' });
  label(ctx, 'SQUARE  ±0.00', terrace.x + 8, wallY + 14, { size: 9, color: INK_DIM, align: 'left' });

  // Canal with wave strokes and a footbridge.
  const canal = rectPath(ctx, view, { minX: map.canal.minX, maxX: map.canal.maxX, minZ: map.terraceEdge, maxZ: bounds.maxZ });
  ctx.fillStyle = 'rgba(70,130,210,0.16)';
  ctx.fill();
  ctx.strokeStyle = INK_DIM;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(canal.x, canal.y); ctx.lineTo(canal.x, canal.y + canal.h);
  ctx.moveTo(canal.x + canal.w, canal.y); ctx.lineTo(canal.x + canal.w, canal.y + canal.h);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(canal.x, canal.y, canal.w, canal.h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(160,205,255,0.28)';
  ctx.lineWidth = 1;
  for (let y = canal.y + 10; y < canal.y + canal.h; y += 14) {
    ctx.beginPath();
    for (let x = canal.x + 4; x < canal.x + canal.w - 4; x += 2) {
      const yy = y + Math.sin((x + y * 0.7) * 0.25) * 2;
      if (x === canal.x + 4) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();
  const bridgeY = view.toScreen(0, map.footbridgeZ).y;
  ctx.fillStyle = '#123257';
  ctx.fillRect(canal.x - 4, bridgeY - s * 1.1, canal.w + 8, s * 2.2);
  ctx.strokeStyle = INK_DIM;
  ctx.strokeRect(canal.x - 4, bridgeY - s * 1.1, canal.w + 8, s * 2.2);
  hatch(ctx, { x: canal.x - 4, y: bridgeY - s * 1.1, w: canal.w + 8, h: s * 2.2 }, 5, INK_FAINT);
  ctx.save();
  ctx.translate(canal.x + canal.w / 2, view.toScreen(0, bounds.maxZ - 3).y);
  ctx.rotate(-Math.PI / 2);
  label(ctx, 'CANAL · NO POLES', 0, 0, { size: 9, color: 'rgba(170,210,255,0.75)', spacing: 2 });
  ctx.restore();

  // Stairs: treads with an arrow pointing up.
  const st = rectPath(ctx, view, map.stairs);
  ctx.fillStyle = '#0f2a4a';
  ctx.fill();
  ctx.strokeStyle = INK_DIM;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 1; i < 6; i++) {
    const y = st.y + (st.h / 6) * i;
    ctx.moveTo(st.x, y); ctx.lineTo(st.x + st.w, y);
  }
  ctx.strokeStyle = INK_FAINT;
  ctx.stroke();
  ctx.strokeStyle = INK_DIM;
  ctx.beginPath();
  ctx.moveTo(st.x + st.w / 2, st.y + st.h - 4);
  ctx.lineTo(st.x + st.w / 2, st.y + 5);
  ctx.moveTo(st.x + st.w / 2 - 4, st.y + 10);
  ctx.lineTo(st.x + st.w / 2, st.y + 5);
  ctx.lineTo(st.x + st.w / 2 + 4, st.y + 10);
  ctx.stroke();
  label(ctx, 'UP', st.x + st.w / 2 + 14, st.y + st.h / 2, { size: 8, color: INK_DIM });

  // Transformer yard behind its fence.
  const yard = map.noPole.find(z => z.kind === 'yard');
  const yb = rectPath(ctx, view, yard.rect);
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = INK_DIM;
  ctx.stroke();
  ctx.setLineDash([]);
  hatch(ctx, yb, 6, INK_FAINT);
  label(ctx, 'XFMR', yb.x + yb.w / 2, yb.y + yb.h / 2, { size: 8, color: INK_DIM });

  // Trees: faint canopies, with the cable-blocking ones marked in red.
  for (const tree of map.trees) {
    const c = view.toScreen(tree.x, tree.z);
    if (tree.canopy) {
      canopy(ctx, c.x, c.y, tree.canopy * s * 0.86, 10);
      ctx.fillStyle = 'rgba(255,116,102,0.07)';
      ctx.fill();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(255,140,120,0.75)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
      label(ctx, tree.label.toUpperCase(), c.x, c.y - 6, { size: 8.5, color: 'rgba(255,170,150,0.9)' });
      label(ctx, 'NO WIRES', c.x, c.y + 7, { size: 7.5, color: 'rgba(255,170,150,0.7)' });
    } else {
      canopy(ctx, c.x, c.y, s * 1.3, 8);
      ctx.strokeStyle = INK_FAINT;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2, s * 0.25), 0, Math.PI * 2);
    ctx.fillStyle = INK_DIM;
    ctx.fill();
  }

  // North arrow and scale bar just below the frame's bottom-left corner.
  const f = view.frame;
  const nx = f.x + 4, ny = f.y + f.h + 36;
  ctx.strokeStyle = INK_DIM;
  ctx.fillStyle = INK_DIM;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(nx, ny, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(nx, ny - 11); ctx.lineTo(nx + 5, ny + 6); ctx.lineTo(nx, ny + 2); ctx.closePath();
  ctx.fill();
  label(ctx, 'N', nx + 21, ny, { size: 9, color: INK_DIM });
  const sx = f.x + 48, sy = f.y + f.h + 40;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(211,229,245,0.15)' : INK_DIM;
    ctx.fillRect(sx + i * s, sy - 3, s, 5);
  }
  ctx.strokeStyle = INK_DIM;
  ctx.strokeRect(sx, sy - 3, s * 5, 5);
  label(ctx, '0', sx, sy - 11, { size: 8, color: INK_DIM });
  label(ctx, '5 m', sx + s * 5, sy - 11, { size: 8, color: INK_DIM });
}

// --- Power nodes -----------------------------------------------------------------------

// A little lightning bolt: the game's symbol for one unit of power.
export function drawBolt(ctx, x, y, h, color) {
  const w = h * 0.62;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.18, y - h / 2);
  ctx.lineTo(x - w * 0.45, y + h * 0.08);
  ctx.lineTo(x - w * 0.02, y + h * 0.08);
  ctx.lineTo(x - w * 0.18, y + h / 2);
  ctx.lineTo(x + w * 0.45, y - h * 0.1);
  ctx.lineTo(x + w * 0.02, y - h * 0.1);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// Fit a label inside a box: prefer the biggest font, wrapping onto up to `maxLines` lines,
// and only shrink the font when wrapping isn't enough.
function fitLabel(ctx, text, maxWidth, { maxLines = 2, sizes = [8.5, 8, 7.5, 7, 6.5, 6], spacing = 0.6 } = {}) {
  const words = text.split(' ');
  const width = line => ctx.measureText(line).width;
  const splits = n => {
    if (n === 1 || words.length < n) return [[text]];
    const options = [];
    for (let i = 1; i < words.length; i++) options.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
    return options;
  };
  for (const size of sizes) {
    ctx.font = `600 ${size}px ${MONO}`;
    ctx.letterSpacing = `${spacing}px`;
    for (let n = 1; n <= maxLines; n++) {
      const best = splits(n)
        .map(lines => ({ lines, widest: Math.max(...lines.map(width)) }))
        .sort((a, b) => a.widest - b.widest)[0];
      if (best.widest <= maxWidth) return { size, lines: best.lines };
    }
  }
  return { size: sizes[sizes.length - 1], lines: [text] };
}

function drawFittedLabel(ctx, text, cx, top, maxWidth, color, options) {
  const { size, lines } = fitLabel(ctx, text, maxWidth, options);
  const lineHeight = size * 1.2;
  lines.forEach((line, i) => label(ctx, line, cx, top + lineHeight * (i + 0.5), { size, color, weight: 600, spacing: options?.spacing ?? 0.6 }));
  return lines.length * lineHeight;
}

// One bolt per unit of power a building needs.
function demandPips(ctx, x, y, count, color) {
  const gap = 8;
  const start = x - ((count - 1) * gap) / 2;
  for (let i = 0; i < count; i++) drawBolt(ctx, start + i * gap, y, 9, color);
}

// Expanding rings, used to point at something ("start here", tutorial highlights).
export function drawPulse(ctx, x, y, radius, time, color = AMBER) {
  for (let i = 0; i < 2; i++) {
    const t = (time * 0.7 + i * 0.5) % 1;
    ctx.beginPath();
    ctx.arc(x, y, radius + t * 22, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 1 - t;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// The standard electrical symbol for a lamp: a circle with a cross through it.
function lampSymbol(ctx, x, y, r, color, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const d = r * 0.7;
  ctx.beginPath();
  ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d);
  ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d);
  ctx.stroke();
}

export function drawNodes(ctx, map, view, { powered, hover, flagged }) {
  for (const node of map.nodes.values()) {
    const isPowered = powered.has(node.id);
    const isHover = hover === node.id;
    const isFlagged = flagged.has(node.id);
    const color = isFlagged ? RED : isPowered ? AMBER : INK;
    if (node.rect) {
      const box = rectPath(ctx, view, node.rect);
      ctx.fillStyle = node.kind === 'substation' ? '#14385f' : '#10304f';
      ctx.fill();
      hatch(ctx, box, 7, isPowered ? 'rgba(242,182,90,0.16)' : 'rgba(211,229,245,0.09)');
      rectPath(ctx, view, node.rect);
      ctx.setLineDash(node.kind === 'market' ? [5, 3] : []);
      ctx.strokeStyle = color;
      ctx.lineWidth = isHover ? 3 : node.kind === 'substation' ? 2.5 : 1.8;
      ctx.stroke();
      ctx.setLineDash([]);
      const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
      const inner = box.w - 10; // keep text clear of the outline
      if (node.kind === 'substation') {
        // Transformer symbol: two interlocking coils, sized to the box.
        const r = Math.min(9, box.h * 0.13);
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 1.6;
        for (const dx of [-r * 0.66, r * 0.66]) {
          ctx.beginPath();
          ctx.arc(cx + dx, cy - r * 1.1, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        const used = drawFittedLabel(ctx, 'SUBSTATION', cx, cy + 2, inner, INK, { maxLines: 1, sizes: [9, 8, 7, 6.5, 6], spacing: 0.4 });
        drawFittedLabel(ctx, 'POWER SOURCE', cx, cy + 3 + used, inner, AMBER, { maxLines: 1, sizes: [7.5, 7, 6.5, 6, 5.5], spacing: 0.3 });
      } else {
        // Name (wrapped to two lines if needed) with one bolt per unit of power underneath.
        const name = node.name.replace(/^The /, '').toUpperCase();
        const { size, lines } = fitLabel(ctx, name, inner, { spacing: 0.6 });
        const textHeight = lines.length * size * 1.2;
        const blockHeight = textHeight + 12;
        const top = cy - blockHeight / 2;
        drawFittedLabel(ctx, name, cx, top, inner, color, { spacing: 0.6 });
        demandPips(ctx, cx, top + textHeight + 7, node.demand, color);
      }
    } else {
      const p = view.toScreen(node.x, node.z);
      lampSymbol(ctx, p.x, p.y, isHover ? 8.5 : 7, color, '#10304f');
    }
  }
}

// --- The player's network ---------------------------------------------------------------

export function drawCable(ctx, pa, pb, type, { color, dashed = false, width = null, glow = false } = {}) {
  const heavy = type === 'heavy';
  ctx.save();
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
  }
  ctx.setLineDash(dashed ? [7, 5] : []);
  ctx.lineCap = 'round';
  ctx.strokeStyle = color ?? (heavy ? HEAVY_WIRE : LIGHT_WIRE);
  ctx.lineWidth = width ?? (heavy ? 4.5 : 2);
  ctx.beginPath();
  ctx.moveTo(pa.x, pa.y);
  ctx.lineTo(pb.x, pb.y);
  ctx.stroke();
  if (heavy && !dashed) {
    // A dark core makes the heavy cable read as a double line.
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#0d2744';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPole(ctx, p, { hover = false, color = INK } = {}) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, hover ? 7.5 : 6, 0, Math.PI * 2);
  ctx.fillStyle = '#0d2744';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

// A red callout tag with a leader line, for rule messages.
export function drawCallout(ctx, at, text, alpha = 1, color = RED) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 10px ${MONO}`;
  ctx.letterSpacing = '1px';
  const t = text.toUpperCase();
  const w = ctx.measureText(t).width + 18;
  const bx = Math.min(Math.max(at.x + 26, 10), ctx.canvas.width / (window.devicePixelRatio || 1) - w - 10);
  const by = at.y - 40;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(at.x, at.y);
  ctx.lineTo(bx, by + 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(at.x, at.y, 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(60,18,20,0.92)';
  ctx.fillRect(bx, by, w, 20);
  ctx.strokeRect(bx + 0.5, by + 0.5, w - 1, 19);
  ctx.fillStyle = '#ffd9d3';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(t, bx + 9, by + 10.5);
  ctx.restore();
}

// A small boxed label. With bolt: true a power bolt follows the text.
export function drawTag(ctx, x, y, text, color, { bolt = false } = {}) {
  ctx.save();
  ctx.font = `600 9px ${MONO}`;
  ctx.letterSpacing = '0.6px';
  const textWidth = ctx.measureText(text).width;
  const w = textWidth + (bolt ? 18 : 10);
  ctx.fillStyle = 'rgba(11,33,64,0.92)';
  ctx.fillRect(x - w / 2, y - 8, w, 16);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - w / 2 + 0.5, y - 7.5, w - 1, 15);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x - w / 2 + 5, y + 0.5);
  if (bolt) drawBolt(ctx, x + w / 2 - 7, y, 9, color);
  ctx.restore();
}
