// Controls everything in the village that can light up.
// Each target has emissive materials (glass, bulbs) and real lights.
// Animations are short keyframe scripts so lights can stutter before they settle.

const ON_FLICKER = [[0, 0], [0.06, 0.55], [0.11, 0.05], [0.2, 0.8], [0.26, 0.2], [0.34, 0.25], [0.42, 1]];
const FAIL_FLICKER = [[0, 0], [0.07, 0.6], [0.13, 0.08], [0.25, 0.7], [0.32, 0.0], [0.6, 0.35], [0.66, 0]];

export class GlowController {
  constructor() {
    this.targets = new Map();
    this.time = 0;
  }

  register(id, { materials = [], lights = [], emissive = 2.6 }) {
    const target = { id, materials, lights, emissive, level: 0, script: null, start: 0, done: null };
    this.targets.set(id, target);
    this.apply(target, 0);
    return target;
  }

  apply(target, level) {
    target.level = level;
    for (const m of target.materials) m.emissiveIntensity = level * target.emissive;
    for (const l of target.lights) l.intensity = level * (l.userData.full ?? 1);
  }

  // Run a flicker script on one target after a delay (seconds). Resolves when finished.
  play(id, script, delay = 0) {
    const target = this.targets.get(id);
    if (!target) return Promise.resolve();
    return new Promise(resolve => {
      target.script = script;
      target.start = this.time + delay;
      target.done = resolve;
    });
  }

  turnOn(id, delay = 0) { return this.play(id, ON_FLICKER, delay); }
  fail(id, delay = 0) { return this.play(id, FAIL_FLICKER, delay); }

  allOff() {
    for (const target of this.targets.values()) {
      target.script = null;
      target.done = null;
      this.apply(target, 0);
    }
  }

  update(dt) {
    this.time += dt;
    for (const target of this.targets.values()) {
      if (!target.script) {
        // A gentle candle-like shimmer on anything that is fully lit.
        if (target.level > 0.9) {
          const wobble = 1 + Math.sin(this.time * 7.3 + target.id.length) * 0.015 + Math.sin(this.time * 2.1 + target.id.length * 3) * 0.02;
          for (const l of target.lights) l.intensity = (l.userData.full ?? 1) * wobble;
        }
        continue;
      }
      const t = this.time - target.start;
      if (t < 0) continue;
      const keys = target.script;
      let level = keys[keys.length - 1][1];
      for (let i = 0; i < keys.length - 1; i++) {
        if (t < keys[i + 1][0]) { level = keys[i][1]; break; }
      }
      this.apply(target, level);
      if (t >= keys[keys.length - 1][0]) {
        target.script = null;
        target.done?.();
        target.done = null;
      }
    }
  }
}
