# KOPI TETES — Indonesian Coffee Pinball

A coffee-themed pinball game for desktop Chrome. Pure HTML5 canvas + ES modules,
static files, no network requests, no libraries.

## Play

Open `game/index.html` served from any static server (e.g. `node serve.ts`, then
http://localhost:8080). Node 22 needed only for the submission program `main.ts`.

- **SPACE** (hold & release): plunger launch — longer hold = stronger shot
- **← / →** or **A / D**: left / right flippers
- Mouse: click (hold & release) also works for the plunger

## Table features

- Kopi tubruk **cup** bumpers (500), coffee **bean** bumpers (300), palm-sugar
  **gula** cone bumpers (400) — all with flash/pulse feedback
- **Bandung-pink ramp** along the top arc: +1000 when caught from below
- **Pandan spinner** (+150) that spins with ball speed
- **Cendol drop-target bank** (left): 800 each, +3000 for clearing all three
- **Kopi rollover lanes** (right): 200 each, +1500 for lighting all three
- Slingshot kicks, drain with 3 balls (bean icons), in-memory high score
- Juice: crema ball trail, score popups, screen shakes-free flashes, WebAudio chirps

## Build entry

`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes `out/` with the game,
screenshots and dossier.json (validated against make.fun caps).
