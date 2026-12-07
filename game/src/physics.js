// physics.js — one job: how things move. Ball flight and friction,
// player acceleration and stamina, trapping, tackles, and the goal-line
// test. No decisions here — match.js and ai.js call these helpers.

import { PITCH, GOAL, PLAYER, BALL } from './config.js';

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Advance one player for dt seconds toward a desired velocity.
// Sprinting drains stamina; a tired player runs slower and cannot sprint.
export function stepPlayer(p, dt, wantX, wantY, sprinting) {
  const tired = p.stamina < PLAYER.tiredBelow;
  let top = PLAYER.walkSpeed;
  if (sprinting && !tired && p.stamina > 0) {
    // Keepers dive: a short burst well above a sprint, so a well-placed
    // shot can still be saved when the keeper reads it.
    top = p.role === 'keeper' ? 430 : PLAYER.sprintSpeed;
    p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrainPerSecond * dt);
  } else {
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegenPerSecond * dt);
  }
  if (tired) top *= PLAYER.tiredSpeedFactor;

  const tx = wantX * top;
  const ty = wantY * top;
  p.vx += clamp(tx - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  p.vy += clamp(ty - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.left + PLAYER.radius, PITCH.right - PLAYER.radius);
  p.y = clamp(p.y, PITCH.top + PLAYER.radius, PITCH.bottom - PLAYER.radius);
  if (Math.hypot(p.vx, p.vy) > 20) p.facing = Math.atan2(p.vy, p.vx);
}

// Advance the ball: friction, wall bounces, and the goal-mouth test.
// Returns 'home' | 'away' | null — which team just scored, if any.
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = Math.max(0, 1 - BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
  // The ball's visual lift: a hard shot rises, then settles.
  ball.lift = Math.max(0, (ball.lift || 0) - 34 * dt);

  const cy = (PITCH.top + PITCH.bottom) / 2;
  const inMouth = Math.abs(ball.y - cy) < GOAL.mouth / 2 - BALL.radius;

  // End lines: through the mouth is a goal, anywhere else is a bounce.
  if (ball.x < PITCH.left + BALL.radius) {
    if (inMouth && ball.vx < 0) return 'away';
    ball.x = PITCH.left + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.55;
    ball.bounced = true;
  } else if (ball.x > PITCH.right - BALL.radius) {
    if (inMouth && ball.vx > 0) return 'home';
    ball.x = PITCH.right - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.55;
    ball.bounced = true;
  }
  if (ball.y < PITCH.top + BALL.radius) {
    ball.y = PITCH.top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.55;
    ball.bounced = true;
  } else if (ball.y > PITCH.bottom - BALL.radius) {
    ball.y = PITCH.bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.55;
    ball.bounced = true;
  }
  return null;
}

// Push two overlapping players apart so they cannot stack.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 1;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// Launch the ball from a player toward a point. `power` 0..1 scales the kick.
export function kickBall(ball, fromX, fromY, toX, toY, speed, lift) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.lift = lift || 0;
  ball.owner = null;
  ball.lastTouch = null;
}

// A goalkeeper parries a fast shot: a ball too hot to trap (over 500 px/s)
// that reaches the keeper is batted back out of the danger zone instead
// of flying through. Returns true when a save happened.
export function trySave(ball, keeper) {
  if (ball.owner) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 500) return false;
  if (distance(ball.x, ball.y, keeper.x, keeper.y) > PLAYER.radius + BALL.radius + 14) return false;
  // Only balls heading for this keeper's own goal can be saved.
  const towardGoal = keeper.team.attackDirection === 1 ? ball.vx < 0 : ball.vx > 0;
  if (!towardGoal) return false;
  const out = keeper.team.attackDirection; // away from the keeper's own goal
  ball.vx = out * (300 + Math.abs(ball.vx) * 0.3);
  ball.vy = (ball.y - keeper.y) * 8 + ball.vy * 0.3;
  ball.lift = 0;
  return true;
}

// A tackle: an opponent tight on the carrier can poke the ball loose.
// Chance per second while in range, only after the carrier has held the
// ball a moment — so dribbling through pressure is a risk, not a given.
export function tryTackle(ball, carrier, tackler, dt, rng) {
  if (!ball.owner || ball.owner !== carrier) return false;
  if ((ball.holdTime || 0) < 0.5) return false;
  if (distance(tackler.x, tackler.y, carrier.x, carrier.y) > 30) return false;
  if (rng() >= dt * 1.1) return false;
  const dx = ball.x - tackler.x;
  const dy = ball.y - tackler.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * 200;
  ball.vy = (dy / d) * 200;
  ball.lastTouch = tackler;
  return true;
}

// A loose ball close to a player is trapped: it follows the carrier.
export function tryTrap(ball, player) {
  if (ball.owner) return false;
  if (distance(ball.x, ball.y, player.x, player.y) > BALL.trapRadius + PLAYER.radius) return false;
  if (Math.hypot(ball.vx, ball.vy) > 620) return false; // too hot to control
  ball.owner = player;
  ball.vx = 0;
  ball.vy = 0;
  return true;
}

// The carrier dribbles: the ball rides just ahead of the player's facing.
export function dribble(ball, carrier) {
  const ahead = 20;
  ball.x = carrier.x + Math.cos(carrier.facing) * ahead;
  ball.y = carrier.y + Math.sin(carrier.facing) * ahead;
  ball.vx = carrier.vx * 0.9;
  ball.vy = carrier.vy * 0.9;
}
