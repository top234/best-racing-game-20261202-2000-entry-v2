# best-racing-game-20261202-2000-entry-v2

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/top234/best-racing-game-20261202-2000-entry-v2/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/top234/best-racing-game-20261202-2000-entry-v2/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Coast GP II — a top-down sunset coastal circuit racer. Eight cars (you as EMBER #1 against seven rivals with different top speed, acceleration and handling), three laps around a beach circuit with named corners — Beach Straight, Sunset Sweeper, Anchor Hairpin, Chicane Pasar, Bay Bridge and Terowongan Tebing — plus boost pads, drift with tyre smoke and skid marks, a start-light sequence, live positions, lap and best-lap timing, a minimap, and synthesised WebAudio engine sound. The AI follows the racing line and brakes before the hairpin, so the pack stays close for the whole race. Original art, names and code; no libraries, no network requests — plain static files.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 and press ENTER (or click START RACE). Arrow keys / WASD to drive, SPACE to drift, M to mute, R to restart.

## Shots

```sh
node serve.ts
# http://localhost:8080/?shot=cover   — player leading in P1 at 240 km/h, finish line ahead
# http://localhost:8080/?shot=race    — drifting through the Sunset Sweeper
# http://localhost:8080/?shot=bridge  — the pack bunched on Bay Bridge
# http://localhost:8080/?shot=finish  — results after winning the GP
```

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
