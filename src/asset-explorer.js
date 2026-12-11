import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Known exact filenames from the two model lists. Add more once you choose a style.
const sections = [
  { label: 'Stone & plaster walls', pack: 'medieval-village', names: [
    'Wall_UnevenBrick_Straight', 'Wall_UnevenBrick_Window_Wide_Flat',
    'Wall_UnevenBrick_Window_Wide_Round', 'Wall_UnevenBrick_Door_Round',
    'Wall_Plaster_Straight', 'Wall_Plaster_Window_Wide_Flat',
    'Wall_Plaster_WoodGrid', 'Wall_Plaster_Door_Round'] },
  { label: 'Roofs', pack: 'medieval-village', names: [
    'Roof_RoundTiles_4x4', 'Roof_RoundTiles_6x6',
    'Roof_Dormer_RoundTile', 'Roof_Front_Brick4', 'Roof_Log'] },
  { label: 'Details & stairs', pack: 'medieval-village', names: [
    'DoorFrame_Round_Brick','DoorFrame_Flat_WoodDark', 'Door_1_Round',
    'Window_Roof_Thin', 'Window_Roof_Wide',
    'Stairs_Exterior_Straight','Stairs_Exterior_Platform', 'Floor_UnevenBrick'] },
  { label: 'Trees', pack: 'stylized-nature', names: [
    'CommonTree_1','CommonTree_2','CommonTree_3',
    'CommonTree_4','CommonTree_5','TwistedTree_2'] },
  { label: 'Plants & decoration', pack: 'stylized-nature', names: [
    'Bush_Common','Bush_Common_Flowers','Flower_3_Group',
    'Flower_4_Group','Plant_1_Big','Plant_7_Big'] },
];

const canvas = document.querySelector('#preview');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#28344a');
scene.fog = new THREE.Fog('#28344a', 18, 32);
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 90);
camera.position.set(6, 4, 7);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.target.set(0, 1.15, 0);
controls.minDistance = 2;
controls.maxDistance = 18;
controls.update();

scene.add(new THREE.HemisphereLight(0xf2e6e8, 0x536273, 2.4));
const sun = new THREE.DirectionalLight(0xffd4a1, 3);
sun.position.set(-5, 9, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -8;
sun.shadow.camera.right = 8;
sun.shadow.camera.top = 8;
sun.shadow.camera.bottom = -8;
sun.shadow.bias = -0.0005;
scene.add(sun);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(70, 70),
  new THREE.MeshStandardMaterial({color:'#647075',roughness:0.96})
);
floor.rotation.x = -Math.PI/2;
floor.position.y = -0.015;
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(18, 36, '#7c9bad', '#445969');
grid.position.y = 0.004;
scene.add(grid);

const loader = new GLTFLoader();
const info = document.querySelector('#info');
const title = document.querySelector('#name');
const status = document.querySelector('#status');
const dimensions = document.querySelector('#dimensions');
let shown = null;
let request = 0;

const modelList = document.querySelector('#models');
const search = document.querySelector('#search');
const allEntries = sections.flatMap(section => section.names.map(name => ({ name, pack: section.pack, label: section.label })));

function drawMenu(filter = '') {
  modelList.replaceChildren();
  for (const section of sections) {
    const visible = allEntries.filter(item => item.label === section.label && item.name.toLowerCase().includes(filter.toLowerCase()));
    if (!visible.length) continue;
    const heading = document.createElement('div');
    heading.className = 'group';
    heading.textContent = section.label.toUpperCase();
    modelList.append(heading);
    for (const item of visible) {
      const btn = document.createElement('button');
      btn.className = 'model';
      btn.textContent = item.name;
      btn.onclick = () => select(item, btn);
      modelList.append(btn);
    }
  }
}
search.addEventListener('input', () => drawMenu(search.value));
drawMenu();

async function select(item, button) {
  const myRequest = ++request;
  document.querySelectorAll('.model').forEach(b => b.classList.remove('active'));
  button.classList.add('active');
  title.textContent = item.name;
  status.textContent = 'Loading original glTF, binary data and textures…';
  dimensions.textContent = '';

  const url = `/assets/${item.pack}/glTF/${item.name}.gltf`;
  try {
    const { scene: model } = await loader.loadAsync(url);
    if (myRequest !== request) return;
    if (shown) scene.remove(shown);
    shown = model;
    scene.add(model);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const originalSize = bounds.getSize(new THREE.Vector3());
    if (originalSize.length() < 0.0001) throw Error('Model has no geometry.');
    const maxDimension = Math.max(originalSize.x, originalSize.y, originalSize.z);
    model.scale.setScalar(3.8 / maxDimension);
    const scaledBounds = new THREE.Box3().setFromObject(model);
    const center = scaledBounds.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -scaledBounds.min.y, -center.z);
    model.traverse(object => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; } });

    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    controls.target.set(0, size.y * 0.48, 0);
    const distance = Math.max(6, size.length() * 1.55);
    camera.position.set(distance * 0.7, distance * 0.55, distance);
    camera.near = 0.05;
    camera.far = 90;
    camera.updateProjectionMatrix();
    controls.update();
    status.textContent = `Loaded from ${item.pack}/glTF. Texture detail depends on pack contents.`;
    dimensions.textContent = `Source dimensions: ${originalSize.x.toFixed(2)} × ${originalSize.y.toFixed(2)} × ${originalSize.z.toFixed(2)} units`;
  } catch (error) {
    if (myRequest !== request) return;
    status.textContent = `FAILED TO LOAD: ${url}. Check folders and browser console (F12).`;
    dimensions.textContent = String(error?.message ?? error);
    console.error(`Failed to load ${url}`, error);
  }
}

function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(canvas);
resize();
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
// Preview a detailed architectural piece immediately.
const startingButton = Array.from(document.querySelectorAll('.model')).find(button => button.textContent === 'Wall_UnevenBrick_Window_Wide_Flat');
if (startingButton) startingButton.click();
