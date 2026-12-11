import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

// Renderer, camera and post-processing for the 3D village.
// The camera is fixed: an elevated three-quarter view like a miniature diorama.

const TILT_BLUR = 2.2; // strength of the miniature-style blur at the top and bottom of the frame

export function createStage(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 260);

  // Where the camera looks from, as angles around a target point.
  const view = {
    target: new THREE.Vector3(0, 1.6, 0.6),
    azimuth: 0.18,   // radians, positive swings the camera to the right
    elevation: 0.47, // radians above the horizon (about 27°, a lower, street-level feel)
    distance: 43,
  };
  function applyView() {
    const aspect = camera.aspect || 16 / 9;
    // Narrow windows need the camera further back so the whole square still fits.
    const fit = Math.max(1, 1.7 / aspect);
    const d = view.distance * fit;
    camera.position.set(
      view.target.x + d * Math.cos(view.elevation) * Math.sin(view.azimuth),
      view.target.y + d * Math.sin(view.elevation),
      view.target.z + d * Math.cos(view.elevation) * Math.cos(view.azimuth),
    );
    camera.lookAt(view.target);
  }

  // Post-processing chain, rendered in HDR so bright windows can bloom.
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, 1, 1);
  ao.blendIntensity = 0.85;
  ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.2, scale: 1.1 });
  composer.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.55, 0.92);
  composer.addPass(bloom);
  const tiltH = new ShaderPass(HorizontalTiltShiftShader);
  const tiltV = new ShaderPass(VerticalTiltShiftShader);
  tiltH.uniforms.r.value = tiltV.uniforms.r.value = 0.48;
  composer.addPass(tiltH);
  composer.addPass(tiltV);
  const vignette = new ShaderPass(VignetteShader);
  // darkness above 1 pushes colours negative, so keep it at or below 1.
  vignette.uniforms.offset.value = 1.05;
  vignette.uniforms.darkness.value = 0.95;
  composer.addPass(vignette);
  composer.addPass(new OutputPass());

  function resize() {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    applyView();
    renderer.setSize(width, height);
    composer.setSize(width, height);
    const pr = renderer.getPixelRatio();
    tiltH.uniforms.h.value = TILT_BLUR / (width * pr);
    tiltV.uniforms.v.value = TILT_BLUR / (height * pr);
  }
  window.addEventListener('resize', resize);
  resize();

  const updaters = [];
  const clock = new THREE.Clock();
  let paused = false; // skip rendering while the blueprint covers the screen
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (paused) return;
    for (const fn of updaters) fn(dt, clock.elapsedTime);
    composer.render(dt);
  });

  return {
    renderer, scene, camera, composer, view,
    passes: { ao, bloom, tiltH, tiltV, vignette },
    applyView,
    onUpdate: fn => updaters.push(fn),
    setPaused: value => { paused = value; },
  };
}
