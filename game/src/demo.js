// demo.js — one job: drive the game without a human, deterministically.
// Used to take real screenshots and to prove the match plays itself.
// `?demo=1&seed=7&warmup=75` fast-forwards 75 seconds of play at a fixed
// 60 Hz step, then lets the render loop take over live. Scenes stage a
// single moment instead: `scene=goal` (a goal just scored) or
// `scene=fulltime` (the final whistle just blown). The same seeded RNG
// and fixed step make two runs with the same parameters identical.

import { PHASE } from './match.js';
import { TEAMS } from './config.js';
import { carrierIntent, decidePlayerIntent } from './ai.js';

export function parseDemoParams(search) {
  const q = new URLSearchParams(search);
  return {
    enabled: q.get('demo') === '1',
    seed: Number.parseInt(q.get('seed') || '7', 10) || 7,
    warmup: Math.max(0, Number.parseFloat(q.get('warmup') || '0') || 0),
    scene: q.get('scene') || '',
  };
}

// The autopilot plays the human side with the very same brain as the CPU
// (see ai.js decidePlayerIntent), so a demo match is symmetric and stays
// competitive instead of one-sided. It only translates the AI's intent
// into the input snapshot the game loop reads.
export function autopilotInput(state) {
  const me = state.controlled;
  if (!me) return { moveX: 0, moveY: 0, aimX: 640, aimY: 360, sprint: false, pass: false, shoot: false, shootHeld: false, restart: false };
  const intent = decidePlayerIntent(state, me, state.rng);
  return {
    moveX: intent.x,
    moveY: intent.y,
    aimX: intent.pass ? intent.passX : intent.shoot ? intent.shootX : 1190,
    aimY: intent.pass ? intent.passY : intent.shoot ? intent.shootY : 360,
    sprint: intent.sprint,
    pass: intent.pass,
    shoot: intent.shoot,
    shootHeld: false,
    restart: false,
  };
}

// Run `seconds` of match time instantly, at a fixed 60 Hz step.
export function fastForward(state, stepMatch, sounds, seconds) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    stepMatch(state, autopilotInput(state), sounds, dt);
  }
}

// Stage a single moment for a screenshot, using the live match code.
export function stageScene(state, stepMatch, scene, warmup) {
  if (warmup > 0) fastForward(state, stepMatch, null, warmup);
  if (scene === 'goal') {
    // Let play run until a goal actually happens (cap: 3 more minutes),
    // then freeze one second into the celebration.
    const dt = 1 / 60;
    let guard = 0;
    while (state.phase !== PHASE.GOAL && guard < 60 * 180) {
      stepMatch(state, autopilotInput(state), null, dt);
      guard++;
    }
    if (state.phase === PHASE.GOAL) {
      for (let i = 0; i < 60; i++) stepMatch(state, autopilotInput(state), null, dt);
    }
  } else if (scene === 'fulltime') {
    // Run the clock to zero, then freeze on the full-time screen. The cap
    // allows for every goal's celebration + kickoff countdown on the way
    // (a lively match can add well over a minute past the 180s clock).
    const dt = 1 / 60;
    let guard = 0;
    while (state.phase !== PHASE.FULLTIME && guard < 60 * 420) {
      stepMatch(state, autopilotInput(state), null, dt);
      guard++;
    }
  }
  return state;
}
