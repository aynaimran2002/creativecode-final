import * as THREE from 'three';

// Painted shop signs with hand-drawn logos, and a chalkboard A-frame.

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Deterministic random numbers so every sign looks the same on each load.
export function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function thin(ctx, draw) {
  ctx.lineWidth *= 0.5;
  draw();
  ctx.lineWidth *= 2;
}

// Each logo draws inside a square of size s centred on (0, 0), in the current ink colour.
const LOGOS = {
  loaf(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(-0.46 * s, 0.2 * s);
    ctx.bezierCurveTo(-0.52 * s, -0.36 * s, 0.52 * s, -0.36 * s, 0.46 * s, 0.2 * s);
    ctx.closePath();
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    for (const k of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(k * 0.22 * s - 0.07 * s, -0.12 * s);
      ctx.lineTo(k * 0.22 * s + 0.07 * s, 0.06 * s);
      ctx.stroke();
    }
    // Two wheat ears underneath.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0.42 * s);
      ctx.quadraticCurveTo(side * 0.2 * s, 0.38 * s, side * 0.38 * s, 0.3 * s);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(side * (0.14 + i * 0.09) * s, (0.35 - i * 0.03) * s, 0.025 * s, 0.05 * s, side * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  book(ctx, s) {
    // An open book with a crescent moon and stars above it.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0.34 * s);
      ctx.quadraticCurveTo(side * 0.24 * s, 0.22 * s, side * 0.48 * s, 0.3 * s);
      ctx.lineTo(side * 0.48 * s, -0.02 * s);
      ctx.quadraticCurveTo(side * 0.24 * s, -0.1 * s, 0, 0.02 * s);
      ctx.closePath();
      ctx.globalAlpha = 0.16;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
      for (let i = 1; i <= 2; i++) {
        thin(ctx, () => {
          ctx.beginPath();
          ctx.moveTo(side * 0.09 * s, (0.05 + i * 0.09) * s);
          ctx.quadraticCurveTo(side * 0.25 * s, (-0.03 + i * 0.09) * s, side * 0.4 * s, (0.02 + i * 0.09) * s);
          ctx.stroke();
        });
      }
    }
    const r = 0.16 * s, mx = 0.02 * s, my = -0.32 * s;
    ctx.beginPath();
    ctx.arc(mx, my, r, Math.PI * 0.32, Math.PI * 1.68, false);
    ctx.arc(mx + r * 0.48, my - r * 0.08, r * 0.82, Math.PI * 1.6, Math.PI * 0.42, true);
    ctx.closePath();
    ctx.fill();
    for (const [x, y, k] of [[0.3, -0.42, 0.06], [0.4, -0.22, 0.04], [-0.3, -0.36, 0.045]]) {
      const cx = x * s, cy = y * s, a = k * s;
      ctx.beginPath();
      ctx.moveTo(cx, cy - a);
      ctx.quadraticCurveTo(cx, cy, cx + a, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy + a);
      ctx.quadraticCurveTo(cx, cy, cx - a, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy - a);
      ctx.fill();
    }
  },
  scissors(ctx, s) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 0.2 * s, 0.3 * s, 0.11 * s, 0.13 * s, side * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * 0.13 * s, 0.19 * s);
      ctx.lineTo(-side * 0.17 * s, -0.42 * s);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, -0.02 * s, 0.035 * s, 0, Math.PI * 2);
    ctx.fill();
    // A loose thread looping off to the side.
    thin(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(0.3 * s, 0.32 * s);
      ctx.bezierCurveTo(0.55 * s, 0.3 * s, 0.5 * s, -0.05 * s, 0.32 * s, -0.08 * s);
      ctx.bezierCurveTo(0.18 * s, -0.1 * s, 0.25 * s, -0.3 * s, 0.42 * s, -0.36 * s);
      ctx.stroke();
    });
  },
  cup(ctx, s) {
    // A steaming cup on a saucer, with a little crescent moon.
    ctx.beginPath();
    ctx.moveTo(-0.3 * s, -0.05 * s);
    ctx.lineTo(0.22 * s, -0.05 * s);
    ctx.quadraticCurveTo(0.22 * s, 0.3 * s, -0.04 * s, 0.3 * s);
    ctx.quadraticCurveTo(-0.3 * s, 0.3 * s, -0.3 * s, -0.05 * s);
    ctx.closePath();
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0.27 * s, 0.07 * s, 0.08 * s, 0.09 * s, 0, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-0.04 * s, 0.38 * s, 0.4 * s, 0.06 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    thin(ctx, () => {
      for (const x of [-0.14, 0.04]) {
        ctx.beginPath();
        ctx.moveTo(x * s, -0.14 * s);
        ctx.bezierCurveTo((x - 0.08) * s, -0.24 * s, (x + 0.08) * s, -0.3 * s, x * s, -0.42 * s);
        ctx.stroke();
      }
    });
    const r = 0.1 * s, mx = 0.3 * s, my = -0.36 * s;
    ctx.beginPath();
    ctx.arc(mx, my, r, Math.PI * 0.32, Math.PI * 1.68, false);
    ctx.arc(mx + r * 0.48, my - r * 0.08, r * 0.82, Math.PI * 1.6, Math.PI * 0.42, true);
    ctx.closePath();
    ctx.fill();
  },
  bolt(ctx, s) {
    ctx.beginPath();
    ctx.arc(0, 0, 0.44 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.06 * s, -0.36 * s);
    ctx.lineTo(-0.2 * s, 0.05 * s);
    ctx.lineTo(-0.01 * s, 0.05 * s);
    ctx.lineTo(-0.08 * s, 0.36 * s);
    ctx.lineTo(0.2 * s, -0.06 * s);
    ctx.lineTo(0.01 * s, -0.06 * s);
    ctx.closePath();
    ctx.fill();
  },
  lantern(ctx, s) {
    ctx.beginPath();
    ctx.arc(0, -0.42 * s, 0.06 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.2 * s, -0.22 * s);
    ctx.lineTo(-0.08 * s, -0.34 * s);
    ctx.lineTo(0.08 * s, -0.34 * s);
    ctx.lineTo(0.2 * s, -0.22 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeRect(-0.18 * s, -0.22 * s, 0.36 * s, 0.5 * s);
    for (const x of [-0.06, 0.06]) {
      thin(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(x * s, -0.22 * s);
        ctx.lineTo(x * s, 0.28 * s);
        ctx.stroke();
      });
    }
    ctx.fillRect(-0.24 * s, 0.28 * s, 0.48 * s, 0.07 * s);
    ctx.beginPath();
    ctx.moveTo(0, -0.1 * s);
    ctx.quadraticCurveTo(0.1 * s, 0.06 * s, 0, 0.14 * s);
    ctx.quadraticCurveTo(-0.1 * s, 0.06 * s, 0, -0.1 * s);
    ctx.fill();
  },
};

function paintBoard(ctx, w, h, board, ink, seed) {
  const random = seeded(seed);
  ctx.fillStyle = board;
  ctx.fillRect(0, 0, w, h);
  // Brush-like wood grain.
  for (let i = 0; i < 70; i++) {
    const y = random() * h;
    ctx.strokeStyle = random() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,240,220,0.05)';
    ctx.lineWidth = 1 + random() * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += w / 8) ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 3 + (random() - 0.5) * 2);
    ctx.stroke();
  }
  // Raised frame and a gilded pinstripe.
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, w - 14, h - 14);
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(20, 20, w - 40, h - 40, 10);
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Worn paint: a few lighter scuffs.
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.ellipse(random() * w, random() * h, 4 + random() * 20, 2 + random() * 5, random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// A painted wooden fascia board. Width and height are in metres.
export function makeShopSign({ title, subtitle = '', logo = null, board = '#5b2a26', ink = '#e9cf98', width = 3, height = 0.5 }) {
  const H = 200;
  const W = Math.round(H * width / height);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  paintBoard(ctx, W, H, board, ink, title.length * 97 + 13);

  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowOffsetX = ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 2;

  let textLeft = 40;
  if (logo && LOGOS[logo]) {
    const s = H * 0.62;
    ctx.save();
    ctx.translate(36 + s / 2, H / 2);
    ctx.lineWidth = s * 0.055;
    LOGOS[logo](ctx, s);
    ctx.restore();
    textLeft = 50 + s;
  }

  const area = W - textLeft - 40;
  const centre = textLeft + area / 2;
  let size = H * (subtitle ? 0.4 : 0.5);
  const titleFont = px => `italic 600 ${px}px Georgia, 'Times New Roman', serif`;
  ctx.font = titleFont(size);
  while (ctx.measureText(title).width > area && size > 20) ctx.font = titleFont(size -= 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, centre, subtitle ? H * 0.43 : H * 0.52);
  if (subtitle) {
    ctx.font = `600 ${H * 0.11}px Georgia, serif`;
    ctx.letterSpacing = `${H * 0.03}px`;
    ctx.globalAlpha = 0.85;
    ctx.fillText(subtitle, centre, H * 0.74);
    ctx.globalAlpha = 1;
    // Little rules either side of the subtitle.
    const half = ctx.measureText(subtitle).width / 2 + 16;
    ctx.fillRect(centre - half - 30, H * 0.74 - 1.5, 26, 3);
    ctx.fillRect(centre + half + 4, H * 0.74 - 1.5, 26, 3);
  }

  const edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(board).multiplyScalar(0.6), roughness: 0.8 });
  const face = new THREE.MeshStandardMaterial({ map: canvasTexture(canvas), roughness: 0.65 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.07), [edge, edge, edge, edge, face, edge]);
  sign.castShadow = sign.receiveShadow = true;
  return sign;
}

// A chalkboard A-frame. lines is a list of [text, fontSizePx].
export function makeChalkboard(lines) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5a3d2b';
  ctx.fillRect(0, 0, 256, 360);
  ctx.fillStyle = '#26302b';
  ctx.fillRect(18, 18, 220, 324);
  // Smudged chalk dust.
  const random = seeded(77);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(230,230,220,0.035)';
    ctx.beginPath();
    ctx.ellipse(18 + random() * 220, 18 + random() * 324, 10 + random() * 40, 4 + random() * 12, random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#eeeadc';
  ctx.textAlign = 'center';
  lines.forEach(([text, size], i) => {
    ctx.font = `italic ${size}px Georgia, serif`;
    ctx.fillText(text, 128, 84 + i * 62);
  });
  ctx.strokeStyle = '#eeeadc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(70, 300);
  ctx.quadraticCurveTo(128, 285, 186, 300);
  ctx.stroke();

  const face = new THREE.MeshStandardMaterial({ map: canvasTexture(canvas), roughness: 0.9 });
  const wood = new THREE.MeshStandardMaterial({ color: '#5a3d2b', roughness: 0.85 });
  const group = new THREE.Group();
  for (const side of [1, -1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.82, 0.04), [wood, wood, wood, wood, face, wood]);
    panel.castShadow = true;
    panel.position.set(0, 0.4, side * 0.15);
    panel.rotation.x = -side * 0.2; // tops lean in and meet
    if (side < 0) panel.rotation.y = Math.PI;
    group.add(panel);
  }
  return group;
}
