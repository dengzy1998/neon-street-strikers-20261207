// config.js — every tunable number for Neon Street Strikers lives here.
// One job: constants. Nothing here moves, draws, or decides anything.

export const PITCH = {
  width: 1280,
  height: 720,
  // Playable field inside the canvas (the crowd ring sits outside it).
  left: 90,
  top: 84,
  right: 1190,
  bottom: 636,
};

export const GOAL = {
  // Goal mouth height on each end line, centred vertically.
  mouth: 150,
  depth: 26,
};

export const MATCH = {
  // A 3-minute match, counted down in seconds.
  durationSeconds: 180,
  teamSize: 5,
  kickoffCountdownSeconds: 3,
};

export const PLAYER = {
  radius: 15,
  // Base run speed in px per second; sprint multiplies it, fatigue cuts it.
  walkSpeed: 235,
  sprintSpeed: 330,
  accel: 2600,
  friction: 6.5,
  // Stamina: 100 full. Sprint drains, resting refills.
  staminaMax: 100,
  sprintDrainPerSecond: 34,
  staminaRegenPerSecond: 16,
  // A tired player (stamina under this) cannot sprint and runs slower.
  tiredBelow: 25,
  tiredSpeedFactor: 0.72,
};

export const BALL = {
  radius: 9,
  friction: 1.35,
  maxSpeed: 980,
  // How hard a pass / shot launches the ball.
  passSpeed: 520,
  shotSpeed: 780,
  // The ball sticks to a dribbling carrier only inside this range.
  trapRadius: 24,
  // A shot rises: the ball's drawn size grows with its height.
  shotLift: 26,
};

export const TEAMS = {
  home: {
    name: 'NEON STRIKERS',
    short: 'NEON',
    shirt: '#00e5ff',
    shirtDark: '#0097a7',
    shorts: '#0b2233',
    skin: '#f2c89b',
    attackDirection: 1, // attacks the right-hand goal
  },
  away: {
    name: 'MAGENTA VIPERS',
    short: 'VIPERS',
    shirt: '#ff2e88',
    shirtDark: '#a3135a',
    shorts: '#2b0a1e',
    skin: '#e8b98a',
    attackDirection: -1, // attacks the left-hand goal
  },
};

export const CROWD = {
  rows: 3,
  // Crowd dots ring the pitch on all four sides.
  excitementDecayPerSecond: 0.25,
};

export const COLORS = {
  pitchA: '#0d5c33',
  pitchB: '#0a4a29',
  line: 'rgba(255,255,255,0.85)',
  night: '#070b16',
  board: '#0b1220',
  boardEdge: '#1e2c4a',
  gold: '#ffd54a',
  white: '#f4f7ff',
};
