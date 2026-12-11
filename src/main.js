import './style.css';
import { createStage } from './core/stage.js';
import { buildVillage } from './world/village.js';
import { GlowController } from './world/glow.js';
import { level1 } from './data/level1.js';
import { buildMap } from './blueprint/map.js';
import { Blueprint } from './blueprint/blueprint.js';
import { Tutorial } from './blueprint/tutorial.js';

// Lights of Emberwick — entry point.
// Flow: loading → intro letter over the dark village → blueprint (with a short tutorial)
//       → throw the switch → the 3D village plays out the result → report card → back to blueprint.

// If the browser can't give us WebGL, the blueprint still works; only the 3D parts are skipped.
let stage = null;
try {
  stage = createStage(document.querySelector('#scene'));
} catch (error) {
  console.error('3D view unavailable:', error);
}
const glow = new GlowController();
stage?.onUpdate(dt => glow.update(dt));

const $ = selector => document.querySelector(selector);
const hud = $('#test-hud');
const status = $('#status');
const resultPanel = $('#result');
const intro = $('#intro');

const map = buildMap(level1);
const blueprint = new Blueprint($('#blueprint'), map, { onTest: runTest });
const tutorial = new Tutorial(blueprint, $('#blueprint'));

let mode = 'loading';
let run = 0; // bumps whenever a test is abandoned, so stale timers do nothing

// --- Camera: a slow drift behind the intro, the fixed view for tests ---------------------

const homeView = stage && { azimuth: stage.view.azimuth, elevation: stage.view.elevation, distance: stage.view.distance };
let introTime = 0;
stage?.onUpdate(dt => {
  if (mode !== 'intro') return;
  introTime += dt;
  stage.view.azimuth = homeView.azimuth + Math.sin(introTime * 0.12) * 0.09;
  stage.view.elevation = homeView.elevation + 0.04 + Math.sin(introTime * 0.08) * 0.015;
  stage.view.distance = homeView.distance - 3;
  stage.applyView();
});
function resetCamera() {
  if (!stage) return;
  Object.assign(stage.view, homeView);
  stage.applyView();
}

// --- Modes ---------------------------------------------------------------------------

function showIntro() {
  mode = 'intro';
  stage.setPaused(false);
  glow.allOff();
  intro.classList.remove('hidden');
  requestAnimationFrame(() => requestAnimationFrame(() => intro.classList.add('open')));
}

function leaveIntro() {
  if (mode !== 'intro') return;
  intro.classList.add('leaving');
  setTimeout(() => {
    intro.classList.add('hidden');
    showBlueprint();
    tutorial.start();
  }, 900);
}
intro.querySelector('.scroll').addEventListener('click', event => {
  if (event.target.id !== 'intro-accept') intro.classList.add('revealed');
});
$('#intro-accept').addEventListener('click', leaveIntro);

function showBlueprint() {
  mode = 'blueprint';
  run++;
  hud.classList.add('hidden');
  resultPanel.classList.add('hidden');
  stage?.setPaused(true);
  blueprint.show();
}

function runTest(result) {
  mode = 'test';
  const myRun = ++run;
  blueprint.hide();
  resultPanel.classList.add('hidden');
  hud.classList.remove('hidden');
  resetCamera();
  stage.setPaused(false);
  glow.allOff();

  const START = 0.9; // a beat of darkness before the switch is thrown
  let lit = 0;
  const total = result.total;
  status.textContent = `POWER OFF · 0 / ${total} LIT`;
  const steps = [];
  for (const event of result.events) {
    if (event.type === 'on') {
      steps.push(glow.turnOn(event.id, START + event.t).then(() => {
        if (myRun !== run || event.id === level1.substation.id) return;
        lit++;
        status.textContent = `RESTORING POWER · ${lit} / ${total} LIT`;
      }));
    } else if (event.type === 'fail') {
      steps.push(glow.fail(event.id, START + event.t));
    }
    // 'burn' events will show sparks on the 3D wires once those exist.
  }
  // Let the player enjoy the result before the report appears: a long pause when the whole
  // village is lit (villagers step out, lamps shimmer), a shorter one when something failed.
  const linger = result.allLit ? 6000 : 3000;
  Promise.all(steps).then(() => {
    if (myRun !== run) return;
    setTimeout(() => { if (myRun === run) showReport(result); }, linger);
  });
}

function showReport(result) {
  const fmt = n => Math.round(n).toLocaleString('en-GB');
  const lines = [];
  let title;
  if (result.allLit && !result.overBudget) {
    title = 'The village is lit!';
    lines.push(`Every window and lamp is glowing, for ${fmt(result.cost)} coins.`);
    if (result.stars < 3) lines.push(`Can you do it for ${fmt(level1.puzzle.stars[result.stars])} coins or less? That earns the next star.`);
  } else if (result.allLit) {
    title = 'Lit, but over budget';
    lines.push(`It works, but it cost ${fmt(result.cost)} coins. The council can only pay ${fmt(level1.puzzle.budget)}.`);
    lines.push('Try shorter routes, fewer poles, or light wire where the load is small.');
  } else {
    title = `${result.lit.length} of ${result.total} lit`;
    if (result.overloaded.size) {
      const n = result.overloaded.size;
      lines.push(`${n} ${n === 1 ? 'wire' : 'wires'} burned out from carrying too much power. Use heavy cable there, or split the load across another wire.`);
    }
    if (result.unconnected.length) {
      const names = result.unconnected.map(id => map.nodes.get(id)).filter(n => n.kind !== 'lamp').map(n => n.name);
      const lamps = result.unconnected.filter(id => map.nodes.get(id).kind === 'lamp').length;
      if (names.length) lines.push(`Not connected yet: ${names.join(', ')}.`);
      if (lamps) lines.push(`${lamps} street ${lamps === 1 ? 'lamp has' : 'lamps have'} no wire.`);
    }
  }
  status.textContent = result.allLit ? 'POWER RESTORED · THE VILLAGE IS LIT' : `POWER CUT · ${result.lit.length} / ${result.total} LIT`;
  $('#result-title').textContent = title;
  $('#result-stars').innerHTML = result.allLit && !result.overBudget
    ? [1, 2, 3].map(i => `<span class="${i <= result.stars ? '' : 'off'}">★</span>`).join('')
    : '';
  $('#result-lines').innerHTML = lines.map(line => `<li>${line}</li>`).join('');
  resultPanel.classList.remove('hidden');
}

$('#back-to-blueprint').addEventListener('click', showBlueprint);
$('#result-back').addEventListener('click', showBlueprint);
// Closing the report leaves you in the village to look around; "Back to blueprint" stays in the corner.
$('#result-close').addEventListener('click', () => resultPanel.classList.add('hidden'));
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !resultPanel.classList.contains('hidden')) resultPanel.classList.add('hidden');
});

// --- Start up --------------------------------------------------------------------------

function finishLoading() {
  $('#loading').classList.add('done');
}

if (stage) {
  stage.setPaused(true);
  buildVillage(stage.scene, level1, glow, stage.renderer)
    .then(village => {
      stage.onUpdate(village.update);
      blueprint.setReady(true);
      finishLoading();
      showIntro();
    })
    .catch(error => {
      console.error(error);
      finishLoading();
      showBlueprint();
      blueprint.say('The village failed to load. Check the console (F12).', map.nodes.get(level1.substation.id));
    });
} else {
  finishLoading();
  showBlueprint();
  $('#bp-switch .label').textContent = '3D view unavailable';
}

// Handy for tuning from the browser console.
window.lv = { stage, glow, blueprint, map, tutorial, runTest, showBlueprint };
