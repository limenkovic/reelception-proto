# Reelception prototype

Quick slot game prototype. Node.js (Express) backend, plain JavaScript frontend, no build step.

The base game is a 5x3 slot with 10 paylines, left-to-right line pays and a substituting wild.
The screen is built on the base game layout art, with the reels and HUD values drawn over it.
No features (bonus, free spins, wheel) are implemented yet.

## Run

```
npm install
npm start
```

Then open http://localhost:3000. Use the Spin button or the space bar.

- `npm run dev` restarts the server on file changes
- `npm test` runs the engine tests
- `npm run rtp` prints the exact RTP and its breakdown for the current config

## Layout

```
server/index.js         HTTP API and static file hosting
server/game/config.js   symbols, paytable, reel strips, paylines, bets
server/game/engine.js   spin and win evaluation
public/                 frontend (index.html, style.css, main.js)
public/assets/          background and symbol images, generated from inbox/
inbox/                  source art as delivered (not in git)
scripts/build_assets.py cuts the source art into public/assets (needs Python with Pillow)
scripts/rtp.js          exact RTP calculation
test/                   engine tests
```

The server decides every outcome. The client only sends the bet and renders the result.

## API

- `GET /api/config` game definition for rendering (symbols, paytable, paylines, bets)
- `POST /api/session` `{ sessionId? }` resumes or creates a session, returns `{ sessionId, balance }`
- `POST /api/spin` `{ sessionId, bet }` returns `{ grid, wins, totalWin, bet, balance }`

`grid` is indexed `grid[reel][row]`, row 0 at the top. All amounts are in cents.

## Prototype limits

- Balances are kept in memory and reset when the server restarts.
- No authentication, persistence or round history.
