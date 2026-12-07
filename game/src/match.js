// match.js — one job: the match itself. Teams and players, the clock,
// goals and kickoffs, shots and possession stats, crowd excitement, and
// the phase machine (countdown -> play -> goal -> play -> full-time).

import { PITCH, GOAL, MATCH, PLAYER, BALL, TEAMS, CROWD } from './config.js';
import { mulberry32 } from './rng.js';
import { stepPlayer, stepBall, separatePlayers, kickBall, tryTrap, trySave, tryTackle, dribble } from './physics.js';
import { decideIntents, pickControlled } from './ai.js';

export const PHASE = {
  COUNTDOWN: 'countdown',
  PLAY: 'play',
  GOAL: 'goal',
  FULLTIME: 'fulltime',
};

function makePlayer(team, slot, role, rng) {
  return {
    team,
    slot,
    role,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: team.attackDirection === 1 ? 0 : Math.PI,
    stamina: PLAYER.staminaMax,
    number: role === 'keeper' ? 1 : [2, 6, 8, 10, 9][slot],
  };
}

export function createMatch(seed) {
  const rng = mulberry32(seed);
  const state = {
    rng,
    phase: PHASE.COUNTDOWN,
    phaseTime: 0,
    clock: MATCH.durationSeconds,
    score: { home: 0, away: 0 },
    shots: { home: 0, away: 0 },
    passes: { home: 0, away: 0 },
    goalScorer: null,
    goalMessage: '',
    crowdExcitement: 0.2,
    crowdWave: 0,
    players: [],
    ball: { x: 640, y: 360, vx: 0, vy: 0, lift: 0, owner: null, lastTouch: null, bounced: false, holdTime: 0, cooldown: 0 },
    controlled: null,
    kickoffTeam: TEAMS.home,
    events: [],
  };
  for (let slot = 0; slot < MATCH.teamSize; slot++) {
    state.players.push(makePlayer(TEAMS.home, slot, slot === 0 ? 'keeper' : 'outfield', rng));
    state.players.push(makePlayer(TEAMS.away, slot, slot === 0 ? 'keeper' : 'outfield', rng));
  }
  resetPositions(state, TEAMS.home);
  state.controlled = pickControlled(state.players, state.ball, null);
  return state;
}

// Line the teams up for a kickoff: kickoff team at the centre spot.
export function resetPositions(state, kickoffTeam) {
  const cx = (PITCH.left + PITCH.right) / 2;
  const cy = (PITCH.top + PITCH.bottom) / 2;
  const spots = [
    { x: 0.06, y: 0.50 },
    { x: 0.30, y: 0.28 },
    { x: 0.42, y: 0.62 },
    { x: 0.55, y: 0.22 },
    { x: 0.55, y: 0.72 },
  ];
  for (const p of state.players) {
    const f = spots[p.slot];
    const baseX = p.team.attackDirection === 1
      ? PITCH.left + f.x * (PITCH.right - PITCH.left)
      : PITCH.right - f.x * (PITCH.right - PITCH.left);
    p.x = baseX;
    p.y = PITCH.top + f.y * (PITCH.bottom - PITCH.top);
    p.vx = 0;
    p.vy = 0;
    p.stamina = PLAYER.staminaMax;
    p.facing = p.team.attackDirection === 1 ? 0 : Math.PI;
  }
  // The kickoff striker stands on the centre spot with the ball.
  const striker = state.players.find((p) => p.team === kickoffTeam && p.slot === 4);
  striker.x = cx;
  striker.y = cy;
  state.ball.x = cx;
  state.ball.y = cy;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.lift = 0;
  state.ball.owner = striker;
  state.ball.lastTouch = striker;
  state.ball.holdTime = 0;
  state.ball.cooldown = 0;
  state.controlled = pickControlled(state.players, state.ball, null);
}

function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatClock(state) {
  return clockText(state.clock);
}

function onGoal(state, scoringTeam, sounds) {
  const isHome = scoringTeam === TEAMS.home;
  if (isHome) state.score.home += 1; else state.score.away += 1;
  state.phase = PHASE.GOAL;
  state.phaseTime = 0;
  state.goalScorer = scoringTeam;
  state.goalMessage = isHome ? 'GOAL! NEON STRIKERS SCORE!' : 'GOAL! MAGENTA VIPERS SCORE!';
  state.crowdExcitement = 1;
  state.crowdWave = 1;
  state.events.push({ type: 'goal', team: scoringTeam.short, at: formatClock(state) });
  state.ball.owner = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  if (sounds) sounds.goalCheer();
}

// A pass goes to the teammate best aligned with the aim point.
// After any kick the ball needs a moment before it can be kicked again,
// so one frame can never fire a machine-gun of passes or shots.
function passBall(state, carrier, aimX, aimY, sounds) {
  if (state.ball.cooldown > 0) return;
  const mates = state.players.filter((p) => p.team === carrier.team && p !== carrier);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const d = Math.hypot(dx, dy) || 1;
    const ax = aimX - carrier.x;
    const ay = aimY - carrier.y;
    const ad = Math.hypot(ax, ay) || 1;
    const align = (dx * ax + dy * ay) / (d * ad);
    const score = align * 2 - d / 400;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  if (!best) return;
  kickBall(state.ball, carrier.x, carrier.y, best.x, best.y, BALL.passSpeed, 0);
  state.ball.cooldown = 0.6;
  // The kicker cannot trap their own kick for a moment, or the pass
  // is re-trapped on the spot and never travels.
  state.ball.trapBanPlayer = carrier;
  state.ball.trapBan = 0.35;
  state.ball.lastTouch = carrier;
  state.passes[carrier.team === TEAMS.home ? 'home' : 'away'] += 1;
  if (sounds) sounds.pass();
}

function shootBall(state, carrier, aimX, aimY, sounds) {
  if (state.ball.cooldown > 0) return;
  kickBall(state.ball, carrier.x, carrier.y, aimX, aimY, BALL.shotSpeed, BALL.shotLift);
  state.ball.cooldown = 0.6;
  state.ball.trapBanPlayer = carrier;
  state.ball.trapBan = 0.35;
  state.ball.lastTouch = carrier;
  state.shots[carrier.team === TEAMS.home ? 'home' : 'away'] += 1;
  if (sounds) sounds.kick(1);
}

// One fixed step of the match. `human` is the input snapshot (or the
// autopilot's). `sounds` may be null in headless demo runs.
export function stepMatch(state, human, sounds, dt) {
  state.crowdExcitement = Math.max(0.15, state.crowdExcitement - CROWD.excitementDecayPerSecond * dt);
  state.crowdWave = Math.max(0, state.crowdWave - dt * 0.5);

  if (state.phase === PHASE.COUNTDOWN) {
    state.phaseTime += dt;
    if (state.phaseTime >= MATCH.kickoffCountdownSeconds) {
      state.phase = PHASE.PLAY;
      state.phaseTime = 0;
      if (sounds) sounds.whistle(false);
    }
    return;
  }

  if (state.phase === PHASE.GOAL) {
    state.phaseTime += dt;
    if (state.phaseTime >= 2.6) {
      state.kickoffTeam = state.goalScorer === TEAMS.home ? TEAMS.away : TEAMS.home;
      resetPositions(state, state.kickoffTeam);
      state.phase = PHASE.COUNTDOWN;
      state.phaseTime = 0;
      state.goalMessage = '';
    }
    return;
  }

  if (state.phase === PHASE.FULLTIME) {
    if (human && human.restart) restartMatch(state);
    return;
  }

  // PLAY
  state.phaseTime += dt;
  state.clock -= dt;
  state.ball.cooldown = Math.max(0, state.ball.cooldown - dt);
  if (state.clock <= 0) {
    state.clock = 0;
    state.phase = PHASE.FULLTIME;
    state.phaseTime = 0;
    state.ball.owner = null;
    if (sounds) sounds.whistle(true);
    state.events.push({ type: 'fulltime', score: `${state.score.home}-${state.score.away}` });
    return;
  }

  const intents = decideIntents(state, state.rng);
  const carrier = state.ball.owner;

  // Human-controlled player.
  const me = state.controlled;
  if (me) {
    const sprinting = human ? human.sprint : false;
    stepPlayer(me, dt, human ? human.moveX : 0, human ? human.moveY : 0, sprinting);
    if (carrier === me && human) {
      if (human.pass) passBall(state, me, human.aimX, human.aimY, sounds);
      else if (human.shoot) shootBall(state, me, human.aimX, human.aimY, sounds);
    }
  }

  // Everyone else follows their AI intent.
  for (const [p, intent] of intents) {
    stepPlayer(p, dt, intent.x, intent.y, intent.sprint);
    if (state.ball.owner === p) {
      if (intent.pass) passBall(state, p, intent.passX, intent.passY, sounds);
      else if (intent.shoot) shootBall(state, p, intent.shootX, intent.shootY, sounds);
    }
  }

  // A tight opponent can tackle the carrier and poke the ball loose.
  if (state.ball.owner) {
    const carrier = state.ball.owner;
    let nearestFoe = null;
    let nearestDist = Infinity;
    for (const f of state.players) {
      if (f.team === carrier.team || f.role === 'keeper') continue;
      const d = Math.hypot(f.x - carrier.x, f.y - carrier.y);
      if (d < nearestDist) { nearestDist = d; nearestFoe = f; }
    }
    if (nearestFoe) tryTackle(state.ball, carrier, nearestFoe, dt, state.rng);
  }

  // The ball: dribble with its carrier, or fly free and be trapped.
  if (state.ball.owner) {
    state.ball.holdTime += dt;
    dribble(state.ball, state.ball.owner);
  } else {
    const scored = stepBall(state.ball, dt);
    if (scored) {
      onGoal(state, scored === 'home' ? TEAMS.home : TEAMS.away, sounds);
      return;
    }
    if (state.ball.bounced && sounds) sounds.bounce();
    state.ball.bounced = false;
    state.ball.trapBan = Math.max(0, (state.ball.trapBan || 0) - dt);
    // A keeper parries a fast shot that reaches him.
    for (const p of state.players) {
      if (p.role === 'keeper' && trySave(state.ball, p)) {
        if (sounds) sounds.bounce();
        break;
      }
    }
    // Nearest player to a slow loose ball traps it (not the kicker,
    // while their just-kicked ball is still at their feet).
    let trapper = null;
    let trapDist = Infinity;
    for (const p of state.players) {
      if (state.ball.trapBan > 0 && p === state.ball.trapBanPlayer) continue;
      const d = Math.hypot(state.ball.x - p.x, state.ball.y - p.y);
      if (d < trapDist) { trapDist = d; trapper = p; }
    }
    if (trapper && tryTrap(state.ball, trapper)) {
      state.ball.lastTouch = trapper;
      state.ball.holdTime = 0;
    }
  }

  separatePlayers(state.players);
  state.controlled = pickControlled(state.players, state.ball, state.controlled);
}

export function restartMatch(state) {
  state.score = { home: 0, away: 0 };
  state.shots = { home: 0, away: 0 };
  state.passes = { home: 0, away: 0 };
  state.clock = MATCH.durationSeconds;
  state.events = [];
  state.goalMessage = '';
  state.crowdExcitement = 0.2;
  state.kickoffTeam = TEAMS.home;
  resetPositions(state, TEAMS.home);
  state.phase = PHASE.COUNTDOWN;
  state.phaseTime = 0;
}
