// ai.js — one job: decide where every non-human player runs and when the
// CPU shoots or passes. Teammates hold formation spots and make support
// runs; opponents press the carrier and cover space; keepers guard the line.
// Returns a {x, y, sprint, pass, shoot} intent per player; match.js applies it.

import { PITCH, GOAL, BALL, TEAMS } from './config.js';
import { clamp, distance } from './physics.js';

// Formation slots as fractions of the pitch, from each team's own goal.
// [goalkeeper, defender, midfielder, winger, striker]
const FORMATION = [
  { x: 0.06, y: 0.50 },
  { x: 0.28, y: 0.30 },
  { x: 0.45, y: 0.55 },
  { x: 0.60, y: 0.78 },
  { x: 0.72, y: 0.42 },
];

function homeSpot(slot, team) {
  const f = FORMATION[slot];
  const x = team.attackDirection === 1
    ? PITCH.left + f.x * (PITCH.right - PITCH.left)
    : PITCH.right - f.x * (PITCH.right - PITCH.left);
  const y = PITCH.top + f.y * (PITCH.bottom - PITCH.top);
  return { x, y };
}

function moveToward(p, tx, ty, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { x: 0, y: 0, sprint: false };
  return { x: dx / d, y: dy / d, sprint: !!sprint && d > 120 };
}

function goalCentre(team) {
  const gx = team.attackDirection === 1 ? PITCH.right : PITCH.left;
  return { x: gx, y: (PITCH.top + PITCH.bottom) / 2 };
}

function ownGoalCentre(team) {
  const gx = team.attackDirection === 1 ? PITCH.left : PITCH.right;
  return { x: gx, y: (PITCH.top + PITCH.bottom) / 2 };
}

// The CPU carrier picks: shoot when close and central, pass when pressed,
// otherwise dribble toward the goal. Exported so the demo autopilot can
// play the human side with the same brain — a symmetric match.
export function carrierIntent(p, ball, teammates, opponents, rng) {
  const target = goalCentre(p.team);
  const distGoal = distance(p.x, p.y, target.x, target.y);
  const nearestFoe = Math.min(...opponents.map((o) => distance(p.x, p.y, o.x, o.y)));
  const intent = { x: 0, y: 0, sprint: false, pass: false, shoot: false };

  if (distGoal < 320 && Math.abs(p.y - target.y) < 210 && ball.holdTime > 0.35) {
    // Shoot: aim at the far post, with a little error — kept inside the
    // mouth with margin, so a shot on target stays on target.
    const post = target.y + (p.y < target.y ? -1 : 1) * (GOAL.mouth / 2 - 26);
    intent.shoot = true;
    intent.shootX = target.x;
    intent.shootY = post + (rng() - 0.5) * 16;
    return intent;
  }
  if (nearestFoe < 45 && ball.holdTime > 0.8 && rng() < 0.75) {
    // Pressed: pass to the most open teammate upfield.
    let best = null;
    let bestScore = -Infinity;
    for (const mate of teammates) {
      if (mate === p) continue;
      const forward = (mate.x - p.x) * p.team.attackDirection;
      const foeNear = Math.min(...opponents.map((o) => distance(mate.x, mate.y, o.x, o.y)));
      const score = forward * 0.6 + foeNear;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    if (best) {
      intent.pass = true;
      intent.passX = best.x;
      intent.passY = best.y;
      return intent;
    }
  }
  // Dribble: toward goal, veering away from the nearest opponent.
  const foe = opponents.reduce((a, b) => (distance(p.x, p.y, a.x, a.y) < distance(p.x, p.y, b.x, b.y) ? a : b));
  let mx = target.x - p.x;
  let my = target.y - p.y;
  const md = Math.hypot(mx, my) || 1;
  mx /= md; my /= md;
  if (distance(p.x, p.y, foe.x, foe.y) < 90) {
    const dodge = Math.atan2(p.y - foe.y, p.x - foe.x);
    mx = mx * 0.5 + Math.cos(dodge) * 0.5;
    my = my * 0.5 + Math.sin(dodge) * 0.5;
  }
  const ml = Math.hypot(mx, my) || 1;
  intent.x = mx / ml;
  intent.y = my / ml;
  intent.sprint = distGoal > 320;
  return intent;
}

// Goalkeeper: stay on the line between ball and goal centre, dive out for
// loose balls near the box, and sprint to cut off a fast shot's line.
function keeperIntent(p, ball) {
  const goal = ownGoalCentre(p.team);
  const cy = (PITCH.top + PITCH.bottom) / 2;
  // A fast ball heading for our goal: intercept where it crosses the line.
  const towardGoal = p.team.attackDirection === 1 ? ball.vx < 0 : ball.vx > 0;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (!ball.owner && towardGoal && speed > 480 && Math.abs(ball.x - goal.x) < 460) {
    const t = (goal.x - ball.x) / (ball.vx || 1);
    const interceptY = clamp(ball.y + ball.vy * t, cy - GOAL.mouth / 2, cy + GOAL.mouth / 2);
    return moveToward(p, goal.x + p.team.attackDirection * 18, interceptY, true);
  }
  if (!ball.owner && distance(ball.x, ball.y, p.x, p.y) < 130 && Math.abs(ball.x - goal.x) < 220) {
    return moveToward(p, ball.x, ball.y, true);
  }
  const guardX = goal.x + p.team.attackDirection * 34;
  const guardY = cy + (ball.y - cy) * 0.4;
  return moveToward(p, guardX, guardY, false);
}

// One AI decision for one player, per frame. Exported so the demo
// autopilot can drive the human-controlled player with the very same
// brain — a demo match is then fully symmetric.
export function decidePlayerIntent(state, p, rng) {
  const { ball, players } = state;
  const team = p.team;
  const mates = players.filter((q) => q.team === team && q !== p);
  const foes = players.filter((q) => q.team !== team);
  const carrier = ball.owner;

  // A keeper who catches the ball distributes it: pick the most open
  // teammate upfield and pass, instead of standing on it.
  if (carrier === p && p.role === 'keeper') {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const forward = (mate.x - p.x) * p.team.attackDirection;
      const foeNear = Math.min(...foes.map((o) => distance(mate.x, mate.y, o.x, o.y)));
      const score = forward * 0.6 + foeNear;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    const intent = { x: 0, y: 0, sprint: false, pass: false, shoot: false };
    if (best) {
      intent.pass = true;
      intent.passX = best.x;
      intent.passY = best.y;
    }
    return intent;
  }

  if (p.role === 'keeper') {
    return { ...keeperIntent(p, ball), pass: false, shoot: false };
  }

  if (carrier === p) {
    return carrierIntent(p, ball, mates, foes, rng);
  }

  if (!carrier) {
    // Loose ball: the closest outfield player of each team chases it;
    // the rest hold a shifted formation.
    const chasers = foes.concat(mates, p);
    const closest = chasers.reduce((a, b) =>
      distance(ball.x, ball.y, a.x, a.y) < distance(ball.x, ball.y, b.x, b.y) ? a : b);
    if (closest === p) {
      return { ...moveToward(p, ball.x, ball.y, true), pass: false, shoot: false };
    }
  }

  if (carrier && carrier.team === team) {
    // Our team has it: push up, offer a lane, stay onside of the ball.
    const spot = homeSpot(p.slot, team);
    const push = clamp((ball.x - (PITCH.left + PITCH.right) / 2) * 0.12, -60, 60) * team.attackDirection;
    const tx = clamp(spot.x + push, PITCH.left + 30, PITCH.right - 30);
    const ty = clamp(spot.y + (ball.y - (PITCH.top + PITCH.bottom) / 2) * 0.18, PITCH.top + 30, PITCH.bottom - 30);
    return { ...moveToward(p, tx, ty, false), pass: false, shoot: false };
  }

  // Opponents have it: press the carrier, others goal-side.
  if (carrier) {
    const isPresser = p === mates.concat(p).reduce((a, b) =>
      distance(carrier.x, carrier.y, a.x, a.y) < distance(carrier.x, carrier.y, b.x, b.y) ? a : b);
    if (isPresser) {
      return { ...moveToward(p, carrier.x, carrier.y, true), pass: false, shoot: false };
    }
    const spot = homeSpot(p.slot, team);
    const goal = ownGoalCentre(team);
    const tx = (spot.x + goal.x) / 2 + (carrier.x - spot.x) * 0.15;
    const ty = (spot.y + goal.y) / 2 + (carrier.y - spot.y) * 0.15;
    return { ...moveToward(p, tx, ty, false), pass: false, shoot: false };
  }

  // Nobody has it and we are not chasing: hold formation.
  const spot = homeSpot(p.slot, team);
  return { ...moveToward(p, spot.x, spot.y, false), pass: false, shoot: false };
}

// One AI decision per player, per frame. `controlled` is the human player.
export function decideIntents(state, rng) {
  const { players, controlled } = state;
  const intents = new Map();
  for (const p of players) {
    if (p === controlled) continue;
    intents.set(p, decidePlayerIntent(state, p, rng));
  }
  return intents;
}

// Who does the human control? The outfield teammate nearest the ball,
// re-picked when possession changes or the ball gets far away.
export function pickControlled(players, ball, current) {
  const candidates = players.filter((p) => p.team === TEAMS.home && p.role !== 'keeper');
  if (!ball.owner || ball.owner.team !== TEAMS.home) {
    return candidates.reduce((a, b) =>
      distance(ball.x, ball.y, a.x, a.y) < distance(ball.x, ball.y, b.x, b.y) ? a : b);
  }
  if (ball.owner.team === TEAMS.home && current && ball.owner !== current) {
    // Possession changed hands on our team: control the carrier.
    return ball.owner;
  }
  return current || candidates[0];
}
