// render.js — one job: draw everything. The pitch and its markings, the
// goals, the two teams in readable kits, the ball (with a rising-shot
// shadow), the crowd ring that jumps when excited, the scoreboard with
// score + clock + shots, and the goal / full-time banners.

import { PITCH, GOAL, MATCH, PLAYER, BALL, TEAMS, COLORS } from './config.js';
import { PHASE, formatClock } from './match.js';

// Crowd dots are laid out once, deterministically, around the pitch.
function buildCrowd(rng) {
  const dots = [];
  const palette = ['#ffd54a', '#ff8a65', '#4fc3f7', '#a5d6a7', '#ce93d8', '#fff59d', '#f4f7ff'];
  function row(x0, y0, x1, y1, count) {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      dots.push({
        x: x0 + (x1 - x0) * t + (rng() - 0.5) * 6,
        y: y0 + (y1 - y0) * t + (rng() - 0.5) * 6,
        color: palette[Math.floor(rng() * palette.length)],
        phase: rng() * Math.PI * 2,
        size: 2.5 + rng() * 2.5,
      });
    }
  }
  // Top and bottom stands, three rows each.
  for (let r = 0; r < 3; r++) {
    row(30, 18 + r * 16, 1250, 18 + r * 16, 96);
    row(30, 668 + r * 16, 1250, 668 + r * 16, 96);
  }
  // Left and right stands.
  for (let r = 0; r < 3; r++) {
    row(16 + r * 16, 100, 16 + r * 16, 620, 26);
    row(1248 - r * 16, 100, 1248 - r * 16, 620, 26);
  }
  return dots;
}

export function createRenderer(canvas, rng) {
  const ctx = canvas.getContext('2d');
  const crowd = buildCrowd(rng);
  const W = PITCH.width;
  const H = PITCH.height;
  const cx = (PITCH.left + PITCH.right) / 2;
  const cy = (PITCH.top + PITCH.bottom) / 2;

  function drawPitch() {
    // Mow stripes.
    const stripes = 10;
    const sw = (PITCH.right - PITCH.left) / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? COLORS.pitchA : COLORS.pitchB;
      ctx.fillRect(PITCH.left + i * sw, PITCH.top, sw + 1, PITCH.bottom - PITCH.top);
    }
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle + spot.
    ctx.beginPath();
    ctx.moveTo(cx, PITCH.top);
    ctx.lineTo(cx, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.line;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and penalty spots, both ends.
    for (const dir of [1, -1]) {
      const edge = dir === 1 ? PITCH.left : PITCH.right;
      const bx = dir === 1 ? edge : edge - 150;
      ctx.strokeRect(bx, cy - 150, 150, 300);
      const sx = dir === 1 ? edge : edge - 62;
      ctx.strokeRect(sx, cy - 78, 62, 156);
      const spotX = dir === 1 ? edge + 104 : edge - 104;
      ctx.beginPath();
      ctx.arc(spotX, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(edge, cy, 62, dir === 1 ? -Math.PI / 3 : Math.PI - Math.PI / 3, dir === 1 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [x, y, a0] of [
      [PITCH.left, PITCH.top, 0], [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI], [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 14, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const dir of [1, -1]) {
      const gx = dir === 1 ? PITCH.left : PITCH.right;
      const top = cy - GOAL.mouth / 2;
      // Net box behind the line.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(dir === 1 ? gx - GOAL.depth : gx, top, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(dir === 1 ? gx - GOAL.depth : gx + GOAL.depth, top);
      ctx.lineTo(dir === 1 ? gx - GOAL.depth : gx + GOAL.depth, top + GOAL.mouth);
      ctx.lineTo(gx, top + GOAL.mouth);
      ctx.stroke();
      // Net mesh.
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const y = top + (GOAL.mouth / 4) * i;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(dir === 1 ? gx - GOAL.depth : gx + GOAL.depth, y);
        ctx.stroke();
      }
      for (let i = 1; i < 3; i++) {
        const x = dir === 1 ? gx - (GOAL.depth / 3) * i : gx + (GOAL.depth / 3) * i;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + GOAL.mouth);
        ctx.stroke();
      }
    }
  }

  function drawCrowd(state, time) {
    const excite = state.crowdExcitement;
    const wave = state.crowdWave;
    for (const dot of crowd) {
      const jump = excite > 0.6
        ? Math.abs(Math.sin(time * 9 + dot.phase)) * 9 * excite
        : Math.sin(time * 2 + dot.phase) * 1.2;
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump - wave * 4, dot.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(p, isControlled, time) {
    const team = p.team;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER.radius * 0.8, PLAYER.radius * 0.95, PLAYER.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // Control ring under the human player.
    if (isControlled) {
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 7 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body: shirt circle with a darker ring, head dot on top.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtDark;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Direction tick: where the player faces.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.facing) * (PLAYER.radius + 4), p.y + Math.sin(p.facing) * (PLAYER.radius + 4));
    ctx.stroke();
    // Head.
    ctx.fillStyle = team.skin;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 3, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 7);
    // Stamina bar above tired players.
    if (p.stamina < 45) {
      const w = 30;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(p.x - w / 2, p.y - PLAYER.radius - 12, w, 5);
      ctx.fillStyle = p.stamina < 25 ? '#ff5252' : COLORS.gold;
      ctx.fillRect(p.x - w / 2, p.y - PLAYER.radius - 12, w * (p.stamina / 100), 5);
    }
  }

  function drawBall(ball) {
    const lift = ball.lift || 0;
    const by = ball.y - lift;
    // Shadow stays on the ground, shrinking as the ball rises.
    const shadowScale = Math.max(0.4, 1 - lift / 60);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + BALL.radius * 0.7, BALL.radius * shadowScale, BALL.radius * 0.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Ball: white with black pentagons, plus a speed trail.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 380) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / speed) * 34, by - (ball.vy / speed) * 34);
      ctx.lineTo(ball.x, by);
      ctx.stroke();
    }
    const r = BALL.radius + lift * 0.12;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(ball.x, by, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - r * 0.7, by - r * 0.45, r * 0.22, 0, Math.PI * 2);
    ctx.arc(ball.x + r * 0.7, by - r * 0.45, r * 0.22, 0, Math.PI * 2);
    ctx.arc(ball.x, by + r * 0.75, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const bw = 460;
    const bh = 78;
    const bx = (W - bw) / 2;
    const by = 8;
    ctx.fillStyle = COLORS.board;
    ctx.strokeStyle = COLORS.boardEdge;
    ctx.lineWidth = 2;
    roundRect(bx, by, bw, bh, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    // Row 1: team names + score.
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.fillText(TEAMS.home.short, bx + 78, by + 24);
    ctx.fillStyle = COLORS.white;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${state.score.home}  -  ${state.score.away}`, bx + bw / 2, by + 24);
    ctx.fillStyle = TEAMS.away.shirt;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(TEAMS.away.short, bx + bw - 78, by + 24);
    // Row 2: clock in the middle, shots and passes at the ends.
    ctx.fillStyle = COLORS.white;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(formatClock(state), bx + bw / 2, by + 58);
    ctx.fillStyle = 'rgba(244,247,255,0.75)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Shots  ${state.shots.home} - ${state.shots.away}`, bx + 12, by + 58);
    ctx.textAlign = 'right';
    ctx.fillText(`Passes  ${state.passes.home} - ${state.passes.away}`, bx + bw - 12, by + 58);
  }

  function banner(text, sub, color) {
    ctx.fillStyle = 'rgba(7,11,22,0.72)';
    ctx.fillRect(0, H / 2 - 78, W, 156);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(text, W / 2, H / 2 - 18);
    if (sub) {
      ctx.fillStyle = COLORS.white;
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(sub, W / 2, H / 2 + 44);
    }
  }

  function drawFullTime(state) {
    ctx.fillStyle = 'rgba(7,11,22,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.gold;
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('FULL TIME', W / 2, H / 2 - 110);
    ctx.fillStyle = COLORS.white;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`${TEAMS.home.short}  ${state.score.home}  -  ${state.score.away}  ${TEAMS.away.short}`, W / 2, H / 2 - 40);
    const result = state.score.home > state.score.away
      ? 'NEON STRIKERS WIN THE STREET!'
      : state.score.home < state.score.away
        ? 'MAGENTA VIPERS TAKE IT — REMATCH?'
        : 'DEAD LEVEL — A STREET CLASSIC';
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(result, W / 2, H / 2 + 24);
    ctx.fillStyle = 'rgba(244,247,255,0.8)';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`Shots ${state.shots.home} - ${state.shots.away}    Passes ${state.passes.home} - ${state.passes.away}`, W / 2, H / 2 + 72);
    ctx.fillStyle = COLORS.gold;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press R to play again', W / 2, H / 2 + 118);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  return {
    render(state, time) {
      ctx.fillStyle = COLORS.night;
      ctx.fillRect(0, 0, W, H);
      drawCrowd(state, time);
      drawPitch();
      drawGoals();
      // Aim line from the controlled carrier toward the mouse.
      const carrier = state.ball.owner;
      if (carrier && carrier === state.controlled && state.phase === PHASE.PLAY) {
        const aim = state.aim || { x: carrier.x + 100, y: carrier.y };
        ctx.strokeStyle = 'rgba(255,213,74,0.75)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(carrier.x, carrier.y);
        ctx.lineTo(aim.x, aim.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = COLORS.gold;
        ctx.beginPath();
        ctx.arc(aim.x, aim.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Ball first, then players sorted so lower ones overlap higher ones.
      drawBall(state.ball);
      const sorted = [...state.players].sort((a, b) => a.y - b.y);
      for (const p of sorted) drawPlayer(p, p === state.controlled, time);
      drawScoreboard(state);
      if (state.phase === PHASE.COUNTDOWN) {
        const n = Math.max(1, Math.ceil(MATCH.kickoffCountdownSeconds - state.phaseTime));
        banner(String(n), state.phaseTime < 0.4 ? 'Get ready…' : `${state.kickoffTeam.short} kick off`, COLORS.white);
      } else if (state.phase === PHASE.GOAL) {
        banner('GOAL!', state.goalMessage, COLORS.gold);
      } else if (state.phase === PHASE.FULLTIME) {
        drawFullTime(state);
      }
    },
  };
}
