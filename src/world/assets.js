import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Loads each glTF model once, then hands out clones that share geometry and textures.
export const loadingManager = new THREE.LoadingManager();
const loader = new GLTFLoader(loadingManager);
const textureLoader = new THREE.TextureLoader(loadingManager);

const PACKS = {
  village: '/assets/medieval-village/glTF/',
  nature: '/assets/stylized-nature/glTF/',
  props: '/assets/fantasy-props/Exports/glTF/',
};

// Every kit model points at the same big texture files. Caching the downloads and
// sharing one material per name keeps memory (and loading time) sane.
THREE.Cache.enabled = true;
const sharedMaterials = new Map();

// The kits ship 2048px textures. From our camera distance 1024px looks the same and uses a quarter
// of the graphics memory, which matters on laptop GPUs.
const MAX_TEXTURE = 1024;
const smallVersions = new WeakMap(); // full-size image -> shrunk canvas (images are shared between files)
function shrinkTextures(material) {
  for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
    const texture = material[key];
    const image = texture?.image;
    if (!image || !image.width || Math.max(image.width, image.height) <= MAX_TEXTURE) continue;
    if (!smallVersions.has(image)) {
      const scale = MAX_TEXTURE / Math.max(image.width, image.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      smallVersions.set(image, canvas);
    }
    texture.image = smallVersions.get(image);
    texture.needsUpdate = true;
  }
}

const cache = new Map();

export function loadModel(pack, name) {
  const key = `${pack}/${name}`;
  if (!cache.has(key)) {
    const promise = loader.loadAsync(`${PACKS[pack]}${name}.gltf`).then(gltf => {
      gltf.scene.traverse(object => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
          const materialKey = `${pack}/${object.material.name}`;
          if (!sharedMaterials.has(materialKey)) {
            shrinkTextures(object.material);
            sharedMaterials.set(materialKey, object.material);
          }
          object.material = sharedMaterials.get(materialKey);
        }
      });
      return gltf.scene;
    });
    cache.set(key, promise);
  }
  return cache.get(key);
}

// Clone a model into `parent` with a position, rotation (about y) and uniform scale.
export async function place(parent, pack, name, { x = 0, y = 0, z = 0, ry = 0, s = 1 } = {}) {
  const source = await loadModel(pack, name);
  const object = source.clone(true);
  object.position.set(x, y, z);
  object.rotation.y = ry;
  object.scale.setScalar(s);
  parent.add(object);
  return object;
}

const textures = new Map();
export function loadTexture(path, { srgb = false, repeat = null } = {}) {
  const key = `${path}|${srgb}|${repeat}`;
  if (!textures.has(key)) {
    const texture = textureLoader.load(path, loaded => shrinkTextures({ map: loaded }));
    if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    if (repeat) texture.repeat.set(repeat[0], repeat[1]);
    texture.anisotropy = 8;
    textures.set(key, texture);
  }
  return textures.get(key);
}

const KIT_TEXTURES = '/assets/medieval-village/Textures/';
export function kitTexture(name, options) {
  return loadTexture(`${KIT_TEXTURES}${name}.png`, options);
}
