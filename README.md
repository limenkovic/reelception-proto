# Reelception prototype

Quick slot game prototype. Node.js (Express) backend, plain JavaScript frontend, no build step.

The base game is a 5x3 slot with 10 paylines, left-to-right line pays and a substituting wild.
The screen is built on the base game layout art, with the reels and HUD values drawn over it.

## Free spins

BONUS is the scatter and counts anywhere on the reels.

- Base game: 3 / 4 / 5 scatters start level 1 with 15 / 20 / 25 spins.
- Level 1: 3 / 4 / 5 scatters start level 2 with 10 / 15 / 20 spins.
- Level 2: 3 / 4 / 5 scatters start level 3 with 5 / 10 / 15 spins.
- On any level, 2 scatters add 2 spins to that level.
- Levels are stacked, each with its own counter. Moving up pauses the current level; when
  the higher level's spins run out, the game returns to the level below and continues
  with the spins it had left. The feature ends when level 1 runs out.
- On level 3 the scatter appears only on reels 1, 3 and 5. Three scatters there currently
  just add 2 spins; that rule is still to be defined.
- Each level has its own layout and its own look for J, Q, K and A (from `symbols_lp.png`). Free spins play automatically at the bet that triggered
  them and resume after a page reload.

### Level mechanics

CASH is the multiplier symbol. It is on the reels in free spins only, pays nothing, does
not form lines, and lands with a value from x2 to x100 written on it.

- Level 1: wilds act normally. On a winning spin, all multipliers in view are added
  together and multiply that spin's win.
- Level 2: the same, and those multipliers are also added to a persistent multiplier
  that applies to every later spin of the feature.
- Level 3: every wild that lands becomes sticky and stays in place for the rest of the
  feature.
- Dropping back to a lower level restores that level's rules, but the persistent
  multiplier and the sticky wilds are kept.

The factor for a winning spin is the persistent multiplier plus the multipliers on that
spin. A sticky wild covers whatever lands under it, including scatters and multipliers.

## Reel sets

`server/game/reelsets.js` holds the reel strips as plain lists, one set of five reels
for each mode: `base`, `fs1`, `fs2`, `fs3`. They are separate copies, so one mode can
be tuned without touching the others. `fs1` and `fs2` start out identical; `fs3` has
scatters on reels 1, 3 and 5 only; `base` has no multiplier symbols. The tests check
the rules the game relies on (known symbols, never two scatters in view on a reel).

## Dialogs and sound

- The free spins trigger and each move up a level show a dialog that stays until the
  player clicks or presses space / enter. The +2 spins message, the return to a lower
  level and the final summary close by themselves.
- Typography is the same in every mode: Montserrat 600 for dialog headings, Manrope 400
  for dialog messages, Montserrat 800 for win amounts and multipliers, Montserrat 500 for
  other UI text. Only colour and glow change with the theme (see the theme block in
  `public/style.css`). The fonts are installed through npm and served from `/vendor/fonts`.

- Announcements use the dialog frame of the mode on screen (base game and each free
  spins level have their own).
- Each mode has its own looping theme, cross-faded on a mode change. A theme that is
  left is paused and picks up where it stopped when the game returns to it.
- Sound effects: reel start, reel spinning, reel stop, line win, and a scatter or
  multiplier symbol landing. They are CC0 placeholders, see
  `public/assets/audio/sfx/CREDITS.md`. The effects are `.ogg` files.
- Sound is played with [Howler](https://howlerjs.com), installed through npm and served
  from `/vendor/howler`. All sound code is in `public/audio.js`.
- Browsers only allow sound after the first click or key press, so the music starts then.
  The button in the top right corner turns sound on and off.

The wheel is not implemented yet; its layout, dialog and theme are prepared but unused.

## Run

```
npm install
npm start
```

Then open http://localhost:3000. Use the Spin button or the space bar.

- `npm run dev` restarts the server on file changes
- `npm test` runs the engine tests
- `npm run rtp` prints the exact RTP of the line pays and its breakdown for the base game reels;
  add a mode for another reel set, e.g. `node scripts/rtp.js fs2`
- `npm run simulate` simulates the whole game including free spins (total RTP, trigger rate, levels reached)

To test free spins quickly, start the server with `--cheats=1`:

```
node server/index.js --cheats=1
npm start -- --cheats=1
```

Keys then set up the next spin (including the next automatic free spin) and can be combined:

- `2` to `5`: that many scatters
- `K`: a guaranteed line win
- `M`: a line win plus one multiplier symbol (free spins only; press again for more)
- `W`: two wilds on the top row

## Layout

```
server/index.js         HTTP API and static file hosting
server/game/config.js   symbols, paytable, paylines, bets, free spins rules
server/game/reelsets.js reel strips: a separate set for base, fs1, fs2 and fs3
server/game/engine.js   spin and win evaluation
server/game/freeSpins.js free spins rules (levels, counters, multipliers, sticky wilds)
public/                 frontend (index.html, style.css, main.js, audio.js)
public/assets/          backgrounds, symbols, dialogs and themes, generated from inbox/
public/assets/audio/sfx sound effects (not generated; see CREDITS.md there)
inbox/                  source art as delivered (not in git)
scripts/build_assets.py cuts the source art into public/assets (needs Python with Pillow)
scripts/rtp.js          exact RTP of the line pays
scripts/simulate.js     simulation of the whole game
test/                   engine tests
```

The server decides every outcome. The client only sends the bet and renders the result.

## API

- `GET /api/config` game definition for rendering (symbols, paytable, paylines, bets)
- `POST /api/session` `{ sessionId? }` resumes or creates a session, returns `{ sessionId, balance, freeSpins }`
- `POST /api/spin` `{ sessionId, bet }` returns `{ grid, wins, baseWin, totalWin, scatters, multipliers, multiplier, stickyWilds, newStickyWilds, bet, balance, wasFreeSpin, level, feature, freeSpins }`

While free spins are active, a spin costs nothing and `bet` in the request is ignored.
`feature` is `null` or an event of type `trigger`, `retrigger`, `levelUp`, `levelDown` or `end`.
`freeSpins` is the state after the spin (`{ level, remaining, counters, multiplier, stickyWilds, totalWin, bet }`), or `null` in the base game.
`wins` and `baseWin` are before the multiplier, `totalWin` is after. `multipliers` lists the multiplier symbols in view with their values.
`counters` holds the spins left on each level in play; the last entry is the current level.

`grid` is indexed `grid[reel][row]`, row 0 at the top. All amounts are in cents.

## Prototype limits

- Balances and free spins state are kept in memory and reset when the server restarts.
- No authentication, persistence or round history.
