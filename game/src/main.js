// main.js — one job: wire the game together. Boot the match, run the
// fixed-step loop, read input (or the autopilot in demo mode), and hand
// each frame to the renderer. No rules live here — see match.js.

import { createMatch, stepMatch, PHASE } from './match.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createSoundBank } from './audio.js';
import { parseDemoParams, autopilotInput, stageScene } from './demo.js';
import { mulberry32 } from './rng.js';

const canvas = document.getElementById('game');
const params = parseDemoParams(window.location.search);
if (params.enabled) {
  // Screenshots show the game only: hide the page's controls hint.
  const hint = document.getElementById('hint');
  if (hint) hint.style.display = 'none';
}
const seed = params.enabled ? params.seed : (Date.now() % 2147483647);
const state = createMatch(seed);
const renderer = createRenderer(canvas, mulberry32(seed ^ 0x9e3779b9));
const input = createInput(canvas);
const sounds = createSoundBank();

let time = 0;
let last = performance.now();
let demoReady = false;

if (params.enabled) {
  // Demo mode: stage the requested moment before the first painted frame,
  // so a headless screenshot catches the game mid-match, deterministically.
  stageScene(state, stepMatch, params.scene, params.warmup);
  demoReady = true;
  document.title = `Neon Street Strikers — demo seed=${params.seed} warmup=${params.warmup} scene=${params.scene || 'play'}`;
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (params.enabled) {
    // Demo mode: the staged moment is frozen and rendered at a fixed time,
    // so the same URL renders byte-identically on every run.
    renderer.render(state, 1.234);
    requestAnimationFrame(frame);
    return;
  }

  time += dt;
  const human = input.snapshot();
  state.aim = { x: human.aimX, y: human.aimY };
  stepMatch(state, human, sounds, dt);
  renderer.render(state, time);
  requestAnimationFrame(frame);
}

// Unlock audio on the first gesture; browsers block it before that.
window.addEventListener('pointerdown', () => sounds.unlock(), { once: true });
window.addEventListener('keydown', () => sounds.unlock(), { once: true });

requestAnimationFrame(frame);
