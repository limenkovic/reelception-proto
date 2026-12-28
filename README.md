# Reelception prototype

Quick slot game prototype. Node.js (Express) backend, plain JavaScript frontend, no build step.

The base game is a 5x3 slot with 10 paylines, left-to-right line pays and a substituting wild.
The screen is built on the base game layout art, with the reels and HUD values drawn over it.

## Free spins

BONUS is the scatter and counts anywhere on the reels.

- Base game: 3 / 4 / 5 scatters start level 1 with 10 / 12 / 15 spins.
- Level 1: 3 / 4 / 5 scatters start level 2 with 6 / 8 / 10 spins.
- Level 2: 3 scatters start level 3 with 4 spins (the only amount level 3 is entered with).
- Where the scatter can land: every reel in the base game and on level 1; reels 1, 3 and 5
  on level 2; reel 3 only on level 3.
- Retriggers:
  - Level 1: 2 scatters add 1 spin.
  - Level 2: 2 scatters add 1 spin to level 2 and 3 spins to level 1.
  - Level 3: 1 scatter adds 1 spin to level 3, 3 spins to level 2 and 9 spins to level 1.
- Levels are stacked, each with its own counter. Moving up pauses the current level; when
  the higher level's spins run out, the game returns to the level below and continues
  with the spins it had left. The feature ends when level 1 runs out.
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
be tuned without touching the others. Scatters are on every reel in `base` and `fs1`,
on reels 1, 3 and 5 in `fs2` and on reel 3 only in `fs3`; `base` has no multiplier symbols. The tests check
the rules the game relies on (known symbols, never two scatters in view on a reel).

## Design constraints

`scripts/constraints.js` lists the agreed game design constraints and measures each one
from the current reel sets and paytable. `npm run constraints` prints them all (about a
minute, because the free spins return is simulated); `npm test` checks the exact ones.

- Base game: free spins trigger on average once every 100 to 120 spins.
- Base game: gaps between features are even. The reels alone start free spins about once in
  270 spins; on top of that a dry spell guarantee forces three scatters on a spin drawn
  evenly between 90 and 210 paid spins after the last feature (`TRIGGER_GUARANTEE` in the
  config). No gap is longer than 210 spins and at most 10% are under 25.
- Base game reels: mostly low paying symbols, high paying at most a quarter of the reel.
- Base game returns 60%.
- Free spins return 35%.
- Level 2 is reached in about 40% of features, level 3 in 2 to 3%.
- Level 2: one multiplier symbol lands per spin on average.
- About 6 in 10 level 1 spins and a quarter of level 2 spins win (before any sticky wilds).
  Level 1 is the collector: it pays often and carries the multiplier and sticky wilds won above.
- Level 3: one wild lands per spin on average.
- A round (paid spin plus its free spins) pays at most 20,000 times the bet. When the free
  spins reach the cap they pay up to it and end at once with a "Max win" dialog.

## Tuning and measuring

- `scripts/build_reelsets.js` holds the symbol counts per reel for each mode and builds
  `server/game/reelsets.js` from them (`--write` to save). This is where the reels are tuned.
- `node scripts/simulate.js base [spins]` measures the base game only: free spins are counted
  when triggered but not played.
- `node scripts/simulate.js fs [features]` measures free spins only, over whole features.
- `node scripts/simulate.js [spins] [features]` does both and adds them up.
- `node scripts/rtp.js [base|fs1|fs2|fs3]` breaks the line return of one reel set down by win.

How the current design meets the constraints:

- Level 1 and level 2 reels 1 to 3 are packed with J and Q, so three of a kind comes up
  often, while reels 4 and 5 are an even mix, so longer wins stay rare. J, Q, K and A
  pay less than before (three of a kind 2, 2, 3, 3 line bets) to keep those frequent
  wins small.
- Level 3 wilds are on reels 3, 4 and 5 only. A line still needs a real pair on reels 1
  and 2, which keeps sticky wilds from paying on every line.
- Base game wilds sit mostly on reels 1 to 3, which makes up for the lower letter pays.

## Buy bonus

The Buy bonus button opens three cards, priced in bets (placeholder prices, not
calculated yet). Buying plays one spin on the previous base background that lands three
scatters and starts the feature.

1. Free spins (80x): starts level 1.
2. Level 2 guaranteed (200x): level 2 is triggered before half of level 1 is played.
3. Level 3 guaranteed (500x): as 2, and level 3 is triggered before half of level 2 is played.

A guaranteed level is forced on a spin drawn at random from the first half of the level
below, unless it comes by itself sooner.

## Autoplay

While autoplay is on, a counter next to the button shows how many spins it has played.


The Auto button next to the spin button spins without a limit until it is pressed again
(it reads Stop while on). A spin or feature in progress finishes first. During autoplay
each winning line is shown once before the next spin, and the click-to-continue dialogs
close by themselves after 2.5 s. Autoplay also stops when the balance no longer covers
the bet or a spin fails.

## Anticipation

When one more scatter would start free spins or the next level, each remaining reel
that carries a scatter in the current mode is held back (1.7 s for the first, 1 s for
each after it): it glows and spins faster, the scatters already in view pulse and the
spin sound speeds up. Level 3 has no level above it, so it has no anticipation.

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
- `npm run constraints` checks the design constraints; see Tuning and measuring below
- `npm run simulate` measures the base game and the free spins separately, then the total

To test free spins quickly, start the server with `--cheats=1`:

```
node server/index.js --cheats=1
npm start -- --cheats=1
```

Keys then set up the next spin (including the next automatic free spin) and can be combined:

- `1` to `5`: that many scatters, on random reels among those that carry one at the current
  level and on a random row. The number is capped at what the level allows: 5 in the base
  game and on level 1, 3 on level 2 (reels 1, 3, 5), 1 on level 3 (reel 3)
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
scripts/simulate.js     base game and free spins measured separately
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
