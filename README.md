# Reelception prototype

Quick slot game prototype. Node.js (Express) backend, plain JavaScript frontend, no build step.

The base game is a 5x3 slot with 10 paylines, left-to-right line pays and a substituting wild.
The screen is built on the base game layout art, with the reels and HUD values drawn over it.

## Free spins

Three or more silver R scatters anywhere in the base game start free spins on level 1:
3, 4 or 5 scatters give 9, 12 or 15 spins. There are three levels, each with its own
spin counter. They stack: moving up pauses the level below, and when the upper level's
spins run out play drops back to the spins that were left.

- **Level 1**: wilds and multipliers work for the spin they land on.
- **Level 2** (4 spins): every wild that lands is frozen in place and the multiplier
  persists, for as long as level 2 is open, including any level 3 played from it. Frozen
  wilds carry a silver chain and padlock; the collected multiplier shows in the silver
  box left of the reels.
- **Level 3** (1 spin): plays with everything level 2 holds. Wilds that land are frozen
  with a gold lock and the multipliers of its winning spins go into the gold box. Both
  stay to the end of the feature, back on levels 2 and 1 as well.

Multipliers: on a winning spin the multiplier symbols in view and the collected
multipliers (silver and gold) are added together and multiply the win. A collected
multiplier grows only by the multipliers of winning spins. Values are x2 to x10 on
level 1, x5 to x20 on level 2 and x10 to x100 on level 3.

Moving up: a diamond R on reel 5 of level 1 opens level 2, an emerald R on reel 5 of
level 2 opens level 3, but only when the spin landed at least one multiplier or new
wild; wilds that are already frozen do not count.
The move transfers the board to level 2's silver lock: its wilds are frozen and its
multipliers are collected, win or no win.

The most a round can pay is 20,000 times the bet; free spins end when it is reached.

The rules are in `server/game/freeSpins.js`, the numbers in `server/game/config.js`.

## Reel sets

`server/game/reelsets.js` holds seven sets: three for the base game (`base`, `baseRich`,
`baseStacked`) and four for the free spins (`fsBase`, `fsWild`, `fsMult`, `fsStacked`).

Free spins: every free spin is an independent draw from one of the free spins sets,
picked by its weight on the level being played (`FS_REELS` in `server/game/config.js`;
now 50 / 15 / 15 / 20 on every level). They are built from the base sets, without
scatters: the base and the stacked set carry few wilds and multiplier symbols, the
wild-rich set many wilds, the multiplier-rich set many multiplier symbols. The R is
not on the strips: it lands on reel 5 on a set number of spins in 10,000, set per reel
set and level (`opens` in `FS_REELS`, now 1,200, and 600 on the stacked set, levels 1 and 2), clear of frozen wilds.
On level 3 an R adds one spin to level 3 (`FREE_SPINS.respin`; its weight is 0 for now).

Base game: every spin is an independent draw from one of the three base sets, picked by
weight (`BASE_REELS` in `server/game/config.js`):

- `base` (61.35%): the ordinary reels, with few scatters.
- `baseRich` (20.21%): more scatters on reels 1 to 4; brings most of the features and
  the anticipations. The weight is set so that free spins start once in 100 spins.
- `baseStacked` (18.44%): symbols and wilds in stacks of three, for wins on many lines
  at once. It wins less often but returns more, about 5% of the base game RTP.

The sets are generated from symbol counts: edit `scripts/build_reelsets.js`, then run
`node scripts/build_reelsets.js --write`.

## Measuring

The return is not calibrated yet; the mechanics come first.

- `node scripts/simulate.js [base|fs] [n]` measures the base game and the free spins
  separately, then the total.
- `node scripts/buy_value.js [n]` gives the average payout and fair price of each buy
  bonus option.

## Players and admin page

Every browser tab is its own player with its own balance (the player id is kept in the
tab's session storage, so a reload stays the same player). The game shows the player's
short name in the top left corner. Players live in memory and are gone when the server
restarts.

`http://localhost:3000/admin` is the admin page (prototype: no login):

- Players: name and id, state, balance, paid rounds, free spins won, features bought,
  bet, won, RTP, last activity. Refreshes by itself.
- Top up: adds an amount to a player's balance; the game picks it up within a few seconds.

### Tuning screen

`/tune` (linked from the admin page): parameters on the left, simulated stats on the right.

Parameters, one tab each:

- Paytable: payouts for 3, 4 and 5 of a kind.
- Base reels: the base game reel sets with a weight each (a spin is drawn from a set
  with a chance in proportion to its weight). Clicking a set shows how many of each
  symbol sit on each of its reels, to edit.
- Free spins: spins for 3, 4 and 5 scatters, and what levels 2 and 3 start with.

Apply runs a simulation of the edited values in child processes, without touching the
running game. The gear icon in the header opens the simulation settings: how many cores
to use (default: half of the machine's) and the sample size, 1M to 50M base game spins
(default 1M); free spins are always simulated on a tenth of that. The sample is split
evenly over the cores, each with its own seed. A reel
set whose symbol counts changed is reshuffled first; Shuffle reshuffles every base reel
set and runs the simulation.

Stats: total, base game and free spins RTP, how often free spins start and the base
game hit frequency in the header. Below, two tabs with a symbol by x3 / x4 / x5 matrix
and a bar chart: base game hit frequency (1 in x spins) and base game RTP per symbol.

A set of values can be saved and loaded by name (`data/tuning/*.json`, not in git) and
pushed to the server, which then uses it for every new round until it restarts. A push
is refused while a player is in free spins. The paytable the game starts with is the
saved set `pt1`, copied into `server/game/config.js`.

## Buy bonus

The Buy bonus button opens three cards: buy 3, 4 or 5 scatters (56.5, 78 and 101 bets;
the average payout divided by 0.95). Buying plays one spin on the previous base background that lands
exactly that many scatters, so the feature starts with the spins that number gives. No
level is guaranteed.

## Autoplay

The Auto button next to the spin button spins without a limit until it is pressed again
(it reads Stop while on). A spin or feature in progress finishes first. During autoplay
each winning line is shown once before the next spin, and the click-to-continue dialogs
close by themselves after 2.5 s. Autoplay also stops when the balance no longer covers
the bet or a spin fails.

## Anticipation

Base game: when one more scatter would start free spins, each remaining reel is held
back (1.7 s for the first, 1 s for each after it): it glows and spins faster, the
scatters already in view pulse and the spin sound speeds up. Not on the spin that buys
a feature.

Free spins, levels 1 and 2: when the first four reels show a multiplier or a wild that
is not frozen yet, reel 5 is held for 0.7 s, since an R on it would lock them.

## Dialogs and sound

- Only the free spins trigger shows a dialog that waits for a click or space / enter.
  Level changes show a short message in the middle of the reels ("Level 2 · +3 spins ·
  2 wilds locked · x5 collected") and the scene of the new level comes in over 0.5 s
  while the next spin is under way. The final summary closes by itself.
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
- `npm run simulate` measures the base game and the free spins separately, then the total

To test free spins quickly, start the server with `--cheats=1`:

```
node server/index.js --cheats=1
npm start -- --cheats=1
```

Keys then set up the next spin (including the next automatic free spin) and can be combined:

- `1` to `5`: base game: that many scatters on random reels. Free spins: any of them puts
  the R that opens the next level on reel 5 (it still needs a multiplier or a new wild on the board)
- `K`: a guaranteed line win
- `M`: a line win plus one multiplier symbol (free spins only; press again for more)
- `W`: two wilds on the top row

## Layout

```
server/index.js         HTTP API and static file hosting
server/game/config.js   symbols, paytable, paylines, bets, free spins rules
server/game/reelsets.js reel strips: three base game sets, four free spins sets
server/game/engine.js   spin and win evaluation
server/game/freeSpins.js free spins rules (levels, counters, silver and gold locks)
server/tuning.js        tuning screen backend
public/                 frontend (index.html, style.css, main.js, audio.js)
public/assets/          backgrounds, symbols, dialogs and themes, generated from inbox/
public/assets/audio/sfx sound effects (not generated; see CREDITS.md there)
inbox/                  source art as delivered (not in git)
scripts/build_assets.py cuts the source art into public/assets (needs Python with Pillow)
scripts/build_reelsets.js builds the reel sets from symbol counts
scripts/simulate.js     base game and free spins measured separately
test/                   engine tests
```

The server decides every outcome. The client only sends the bet and renders the result.

## API

- `GET /api/config` game definition for rendering (symbols, paytable, paylines, bets)
- `POST /api/session` `{ sessionId? }` resumes or creates a session, returns `{ sessionId, balance, freeSpins }`
- `POST /api/spin` `{ sessionId, bet }` returns `{ grid, wins, baseWin, totalWin, scatters, multipliers, multiplier, newWilds, locked, opened, bet, balance, wasFreeSpin, level, feature, freeSpins }`

While free spins are active, a spin costs nothing and `bet` in the request is ignored.
`feature` is `null` or an event of type `trigger`, `levelUp`, `levelDown` or `end`.
`freeSpins` is the state after the spin (`{ level, remaining, counters, silver, gold, totalWin, bet }`; `silver` and `gold` are `{ multiplier, wilds }`), or `null` in the base game.
`wins` and `baseWin` are before the multiplier, `totalWin` is after. `multipliers` lists the multiplier symbols in view with their values.
`counters` holds the spins left on each level in play; the last entry is the current level.

`grid` is indexed `grid[reel][row]`, row 0 at the top. All amounts are in cents.

## Prototype limits

- Balances and free spins state are kept in memory and reset when the server restarts.
- No authentication, persistence or round history.
