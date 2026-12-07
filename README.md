# Neon Street Strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/dengzy1998/neon-street-strikers-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/dengzy1998/neon-street-strikers-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A top-down 2D arcade soccer game — 5v5, one 3-minute match against the CPU — built for the [make.fun "Make the best soccer game" bounty](https://make.fun/c/best-soccer-game-20261207-1600).

## Play it

Serve `game/` with any static server and open `game/index.html` in desktop Chrome:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

No build step, no network requests, no libraries — plain canvas + ES modules.

## How it plays

- **WASD / arrows** — move the active player (gold ring). The game auto-switches control to the teammate nearest the ball.
- **Mouse** — aim. A dotted gold line shows where a pass or shot will go.
- **Click** — pass to the teammate best aligned with your aim.
- **Space** (or right-click) — shoot toward the mouse. Shots rise and leave a speed trail.
- **Shift** — sprint. Sprinting drains stamina; tired players run slower and show a stamina bar.
- **R** — restart after full time.

The match: 3:00 on the clock, counting down. Kickoff countdown, goals freeze the game for a 2.6-second celebration while the crowd jumps and roars, then a fresh kickoff. Full-time screen shows the result, shots and passes, and restarts with R.

## What's inside

- **Passing, pressing, shooting and stamina** that reward shaping a move: defenders press the carrier, teammates make support runs, the keeper guards the line and dives out for loose balls.
- **Feel and polish**: passes travel, shots rise off the ground with a shrinking shadow, the crowd ring reacts to goals, and every kick, whistle and goal cheer is synthesized live with WebAudio.
- **Look**: a striped pitch with marked areas (penalty boxes, centre circle, corner arcs), two goals with net mesh, readable cyan-vs-magenta kits with numbers, a ball that reads at speed, and a scoreboard with score, clock, shots and passes.

## Files

| File | Job |
| --- | --- |
| `game/index.html` | Page shell: canvas + controls hint |
| `game/src/config.js` | Every tunable number (pitch, teams, speeds, stamina) |
| `game/src/rng.js` | Seeded random generator (deterministic replays) |
| `game/src/audio.js` | Synthesized sounds — kick, whistle, goal cheer |
| `game/src/input.js` | Keyboard + mouse, one snapshot per frame |
| `game/src/physics.js` | Ball flight, player movement, traps, tackles, goals |
| `game/src/ai.js` | CPU opponents, teammate runs, goalkeeper, control switching |
| `game/src/match.js` | Match state: clock, goals, kickoffs, stats, phases |
| `game/src/render.js` | All canvas drawing: pitch, crowd, players, scoreboard |
| `game/src/demo.js` | Autopilot driver + scene staging for screenshots |
| `game/src/main.js` | Boot + fixed-step game loop |
| `main.ts` | Hand-in program: copies `game/` + `screenshots/` to `/output`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's dossier library, unchanged |

## Deterministic demo

Screenshots are taken with the autopilot, so any run replays identically:

```
game/index.html?demo=1&seed=7&warmup=75            # 75 seconds into the match
game/index.html?demo=1&seed=7&scene=goal           # frozen mid goal celebration
game/index.html?demo=1&seed=7&scene=fulltime       # the full-time screen
```

## License

MIT — see [LICENSE](LICENSE).

---

Built for the make.fun bounty — [make.fun/?ref=01wh7qnm](https://make.fun/?ref=01wh7qnm)
