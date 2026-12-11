import * as THREE from 'three';
import { seeded } from './signs.js';

// The canal's rippling water and a little moored rowboat.

// A tileable ripple normal map, built from sine waves with whole-number frequencies.
function rippleNormalMap(size = 256) {
  const waves = [[3, 1, 0.9, 0.3], [-2, 5, 0.6, 1.7], [7, -3, 0.35, 2.4], [1, 9, 0.25, 0.9], [-11, 4, 0.15, 4.1], [13, 12, 0.1, 5.2]];
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let h = 0;
    for (const [kx, ky, a, p] of waves) h += a * Math.sin(2 * Math.PI * (kx * x + ky * y) / size + p);
    height[y * size + x] = h;
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2;
    const dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
    const len = Math.hypot(dx, dy, 1);
    const i = (y * size + x) * 4;
    image.data[i] = (-dx / len * 0.5 + 0.5) * 255;
    image.data[i + 1] = (-dy / len * 0.5 + 0.5) * 255;
    image.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// A soft dusk sky, used only for reflections in the water.
export function makeSkyReflection(renderer) {
  const sky = new THREE.Scene();
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 top = vec3(0.08, 0.09, 0.2);
        vec3 horizon = vec3(0.55, 0.36, 0.42);
        vec3 low = vec3(0.05, 0.05, 0.09);
        vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.45)) : mix(horizon, low, pow(-h, 0.4));
        gl_FragColor = vec4(c, 1.0);
      }`,
  })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(sky, 0.02).texture;
  pmrem.dispose();
  return env;
}

// Rippling, slowly flowing water with twinkling glints. Call update(dt) every frame.
export function makeCanalWater({ width, length, envMap }) {
  const normalMap = rippleNormalMap();
  normalMap.repeat.set(width / 3, length / 3);
  const detail = rippleNormalMap(128);
  const material = new THREE.MeshStandardMaterial({
    color: '#132238', roughness: 0.09, metalness: 0.15,
    normalMap, normalScale: new THREE.Vector2(0.32, 0.32),
    envMap, envMapIntensity: 0.85,
  });
  // Blend in a second, finer ripple layer that drifts in another direction.
  material.onBeforeCompile = shader => {
    shader.uniforms.detailMap = { value: detail };
    shader.uniforms.detailOffset = { value: new THREE.Vector2() };
    material.userData.shader = shader;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normalmap_pars_fragment>', '#include <normalmap_pars_fragment>\nuniform sampler2D detailMap;\nuniform vec2 detailOffset;')
      .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
        'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\n\tvec3 detailN = texture2D( detailMap, vNormalMapUv * 2.7 + detailOffset ).xyz * 2.0 - 1.0;\n\tmapN = normalize( vec3( mapN.xy + detailN.xy * 0.6, mapN.z ) );');
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(width, length), material);
  water.rotation.x = -Math.PI / 2;
  water.receiveShadow = true;

  // Glints: tiny points of reflected light that sparkle on and off as they drift downstream.
  const count = 28;
  const random = seeded(911);
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  const phases = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (random() - 0.5) * width * 0.85;
    positions[i * 3 + 1] = 0.02;
    positions[i * 3 + 2] = (random() - 0.5) * length;
    phases.push([random() * 10, 0.6 + random() * 1.6]);
  }
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  points.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const glints = new THREE.Points(points, new THREE.PointsMaterial({
    size: 0.07, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const group = new THREE.Group();
  group.add(water, glints);

  let time = 0;
  function update(dt) {
    time += dt;
    // Flow towards the camera (out of the arch), with a slight sideways sway.
    normalMap.offset.set(Math.sin(time * 0.3) * 0.03, normalMap.offset.y + dt * 0.05);
    material.userData.shader?.uniforms.detailOffset.value.set(time * 0.021, time * 0.06);
    for (let i = 0; i < count; i++) {
      const [phase, speed] = phases[i];
      const twinkle = Math.max(0, Math.sin(time * speed * 2.2 + phase)) ** 6;
      colours[i * 3] = 0.28 * twinkle;
      colours[i * 3 + 1] = 0.3 * twinkle;
      colours[i * 3 + 2] = 0.38 * twinkle;
      positions[i * 3 + 2] += dt * 0.25;
      if (positions[i * 3 + 2] > length / 2) positions[i * 3 + 2] -= length;
    }
    points.attributes.color.needsUpdate = true;
    points.attributes.position.needsUpdate = true;
  }
  return { group, update };
}

// A small painted rowboat with oars and a bow lantern.
export function makeRowboat() {
  const length = 2.3, width = 0.92;
  const outline = scale => {
    const s = new THREE.Shape();
    const hw = (width / 2) * scale, hl = (length / 2) * scale;
    s.moveTo(-hw * 0.62, -hl);
    s.lineTo(hw * 0.62, -hl);
    s.bezierCurveTo(hw * 1.1, -hl * 0.4, hw * 1.05, hl * 0.35, 0, hl);
    s.bezierCurveTo(-hw * 1.05, hl * 0.35, -hw * 1.1, -hl * 0.4, -hw * 0.62, -hl);
    return s;
  };
  const shape = outline(1);
  shape.holes.push(outline(0.86));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false, curveSegments: 16 });
  geometry.rotateX(-Math.PI / 2);
  // Taper the bottom so the hull curves in like a real boat.
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0.01) pos.setXYZ(i, pos.getX(i) * 0.55, pos.getY(i), pos.getZ(i) * 0.9);
  }
  geometry.computeVertexNormals();

  const rim = new THREE.MeshStandardMaterial({ color: '#8a6040', roughness: 0.8 });
  const paint = new THREE.MeshStandardMaterial({ color: '#2f5859', roughness: 0.7 });
  const plank = new THREE.MeshStandardMaterial({ color: '#6d4a30', roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: '#25272e', roughness: 0.5, metalness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: '#2a2a30', emissive: new THREE.Color('#ffbf6b'), emissiveIntensity: 0 });
  const part = (g, m, x, y, z) => {
    const p = new THREE.Mesh(g, m);
    p.position.set(x, y, z);
    p.castShadow = p.receiveShadow = true;
    return p;
  };

  const group = new THREE.Group();
  const hull = new THREE.Mesh(geometry, [rim, paint]);
  hull.castShadow = hull.receiveShadow = true;
  group.add(hull);
  const floor = part(new THREE.ShapeGeometry(outline(0.84)).rotateX(-Math.PI / 2), plank, 0, 0.1, 0);
  floor.scale.set(0.7, 1, 0.92);
  group.add(floor);
  group.add(part(new THREE.BoxGeometry(width * 0.82, 0.05, 0.22), plank, 0, 0.26, -0.3));
  group.add(part(new THREE.BoxGeometry(width * 0.7, 0.05, 0.2), plank, 0, 0.26, 0.45));
  for (const side of [-1, 1]) {
    const oar = part(new THREE.CylinderGeometry(0.02, 0.02, 1.7, 6), plank, side * 0.18, 0.2, 0.05);
    oar.rotation.x = Math.PI / 2;
    oar.rotation.z = side * 0.08;
    group.add(oar);
  }
  // A little lantern on a pole at the bow; it lights with the canal lamp.
  group.add(part(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 5), iron, 0, 0.55, 0.85));
  group.add(part(new THREE.BoxGeometry(0.11, 0.15, 0.11), glass, 0, 0.9, 0.85));
  group.add(part(new THREE.ConeGeometry(0.1, 0.08, 4).rotateY(Math.PI / 4), iron, 0, 1.01, 0.85));
  return { group, materials: [glass] };
}
