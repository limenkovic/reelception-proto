# Reelception prototype

Quick slot game prototype. Node.js (Express) backend, plain JavaScript frontend, no build step.

The base game is a 5x3 slot with 10 paylines, left-to-right line pays and a substituting wild.
The screen is built on the base game layout art, with the reels and HUD values drawn over it.

## Free spins

BONUS is the scatter and counts anywhere on the reels.

- Base game: 3 / 4 / 5 scatters start level 1 with 10 / 12 / 15 spins.
- Level 1: 3 / 4 / 5 scatters start level 2 with 6 / 8 / 10 spins.
- Level 2: 3 scatters start level 3 with 3 spins (the only amount level 3 is entered with).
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

- Base game: free spins trigger on average once every 150 to 170 spins, so that the
  average feature is worth about 95x bet and buying it for 100x is a fair price.
- Base game: every spin is an independent draw, never a forced result. About 8% of
  spins (`RICH_REELS.chance` in the config) are drawn from scatter-rich reels
  (`baseRich`), the rest from the ordinary reels, whatever happened before. The ordinary
  reels start free spins about once in 1,200 spins; the rich reels bring most of the
  features and, far more often, two scatters with their anticipation.
- Base game reels: mostly low paying symbols, high paying at most a quarter of the reel.
- Base game returns 35%.
- Free spins return 60%.
- Level 2 is reached in about 40% of features, level 3 in 2 to 3%.
- Level 2: one multiplier symbol lands per spin on average.
- About 2 in 3 level 1 spins and a quarter of level 2 spins win (before any sticky wilds).
  Level 1 is the collector: it pays often and carries the multiplier and sticky wilds won above.
- Level 3: one wild lands per spin on average, before any are locked.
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
- Level 3 wilds are not on the reel strips: each reel lands one with a chance of 10%, 20%,
  20%, 25% and 25% (reels 1 to 5), less 5 points for every sticky wild already on that reel.
- Base game wilds sit mostly on reels 1 to 3, which makes up for the lower letter pays.

## Players and admin page

Every browser tab is its own player with its own balance (the player id is kept in the
tab's session storage, so a reload stays the same player). The game shows the player's
short name and the math version in the top left corner. Players live in memory and are
gone when the server restarts.

`http://localhost:3000/admin` is the admin page (prototype: no login):

- Players: name and id, state, balance, paid rounds, free spins won, features bought,
  bet, won, RTP, math version of the last round, last activity. Refreshes by itself.
- Top up: adds an amount to a player's balance; the game picks it up within a few seconds.
- Math version: picks the version used for every round started from now on. Versions are
  listed in `server/game/mathVersions.js`. A feature in progress finishes on the version it
  started with.

Math versions:

- `v1`: level 2 builds the persistent multiplier, level 3 collects sticky wilds.
- `v2`: the two swapped. Level 2 collects sticky wilds (reel set `fs2b`), level 3 builds the
  persistent multiplier (`fs3b`). About 0.6 wilds land per level 2 spin and 0.85 multiplier
  symbols per level 3 spin. Awards, retriggers, scatter reels, paytable and base game are
  the same. Not calibrated yet.

- `v3`: fast gems, level mechanics as `v1`. The base game works as in `v1` (scatters on
  all five reels, 3 / 4 / 5 start level 1 with 10 / 12 / 15 spins), with the silver gem as
  the scatter. In free spins the gems are on reel 5 only and one is enough: gold adds 5
  spins to level 1, diamond 3 to level 2, emerald 1 to level 3 (emerald only on levels 2
  and 3). A gem
  for the level above moves the game up; otherwise its spins go on that level's counter.
  No level dialogs: the gem shows a message in the middle of the reels and the new scene
  comes in over 0.5 s while the next spin is under way. Reel sets `baseG`, `baseRichG`,
  `fs1g`, `fs2g`, `fs3g`. Not calibrated yet.
- `v4`: fast gems with the level mechanics of `v2` (`fs2gb`, `fs3gb`). Not calibrated yet.

- `v5`: freeze gems. Base game and fast flow as `v3`. The levels add nothing by
  themselves; features build up only when a gem freezes what is on the board. Gold adds 3
  spins to the level being played. Diamond on level 1 starts level 2 with 3 spins, and
  wherever it lands it adds the multipliers in view to the persistent multiplier. Emerald
  (levels 2 and 3 only) on level 2 starts level 3 with 3 spins, and wherever it lands it
  makes the wilds in view sticky. What a level froze is reset when that level ends (back
  from level 3 the level 2 freezes stay). A diamond or emerald with nothing new to freeze
  in view does nothing. Freezing again on its own level (diamond on 2, emerald on 3) also
  adds 1 spin there. Free spins start 1 spin in 125 and a feature is worth about 95x (buy
  price 100x). Reel sets `fs1h`, `fs2h`, `fs3h`.
- `v6`: as `v5` with the features swapped: diamond freezes wilds, emerald multipliers.
  Reel sets `fs1i`, `fs2i`, `fs3i`.

- `v7`: automatic freeze. As `v5`, but while a level is open its feature freezes by
  itself on every spin (level 2: multipliers in view join the persistent multiplier;
  level 3: wilds also stick). Gems: gold (+3 spins on the level played) and one emerald
  on levels 1 and 2, which starts the next level with 3 spins and freezes that level's
  feature from the board (nothing to freeze: it does nothing). Level 3 has only gold.
  Reel sets `fs1j`, `fs2j`, `fs3j`. Not calibrated.
- `v8`: as `v7` with the features swapped (`fs1k`, `fs2k`, `fs3k`). Not calibrated.

- `v9`: one R. The base game gives 10 / 15 / 20 free spins. The levels have no feature of
  their own and there is no gold: one emerald (levels 1 and 2) starts level 2 with 5
  spins, then level 3 with 3, each time freezing the multipliers and the wilds in view.
  Nothing freezes in between, and a level takes its freezes with it when it ends. Reel
  sets `fs1l`, `fs2l`, `fs3l`. Not calibrated.

- `v10`: as `v9`, but the emerald freezes only the wilds in view into the level above.
  The multiplier is collected instead: on levels 2 and 3 the multipliers of every winning
  spin join the persistent multiplier. Level 3 carries on from level 2's, and it is never
  reset, also back on the lower levels. Uses the `v9` reels. Not calibrated.

- `v11`: staged. The base game gives 9 / 12 / 15 free spins. Level 1 plays plainly. The
  emerald (always acts) opens level 2 with 3 spins, carrying the wilds in view; on level
  2 every wild sticks and the multipliers of a winning spin are collected, while level 2
  lasts. The emerald there opens level 3 with 1 spin, which keeps level 2's wilds and
  multiplier; wilds and multiplier symbols that land on it are locked in place to the end
  of the feature, on every level (a locked multiplier symbol keeps its cell and counts on
  every winning spin). The buy bonus sells 3, 4 or 5 scatters, as in `v10`. Uses the `v9`
  reels. Not calibrated.

In `v7` to `v11` a multiplier is collected only from a winning spin.

In `v10` the buy bonus sells scatters instead of levels: the buying spin lands exactly 3,
4 or 5 (10, 15 or 20 free spins) and nothing is guaranteed after that. Its prices are
placeholders.

- `custom`: the free spins mechanics are a set of choices made on the tuning screen
  (`server/game/mechanics.js`): which levels carry a gold R, what the diamond R (level 1,
  opens level 2) and the emerald R (level 2, opens level 3) carry from the board, whether
  the diamond needs something to carry and what it does on level 2, whether levels 2 and
  3 freeze wilds and persist the multiplier on every spin, what is kept when a level
  ends, and the spins each symbol awards. Winning free spins shows the dialog; level
  changes show a message only. The buy bonus sells 3, 4 or 5 scatters. It uses the `v9`
  reels with the gems its choices call for on reel 5.

The server starts on `custom`.

### Tuning screen

`/tune` (linked from the admin page): parameters on the left, simulated stats on the
right. The parameters are the paytable and the free spins mechanics (two tabs); the
stats are total, base game and free spins RTP, how often free spins start, and the base
game hit frequency. Apply runs a simulation of the edited values in a child process
(1,000,000 base game spins and 100,000 features, a few seconds) without touching the
running game. A set of values can be saved and loaded by name (`data/tuning/*.json`,
not in git) and pushed to the server, which then plays the `custom` version with that
paytable and those mechanics for every new round until it restarts. A push is refused
while a player is in free spins. The paytable is shared by all math versions.

The gem art is cut from `inbox/symbol_reelception.png` (four materials, one look per
mode). With cheats on, keys 1, 2 and 3 force gold, diamond and emerald in free spins of a
gem version; in its base game keys 1 to 5 force that many silver, as usual.

`node scripts/simulate.js fs --math=v2` and `node scripts/buy_value.js --math=v2` measure a
version; the design constraints check `v1`.

## Buy bonus

The Buy bonus button opens three cards, priced in bets at about 95% return (measure
with `node scripts/buy_value.js`). Buying plays one spin on the previous base background,
drawn from the scatter-rich base reels until it shows a trigger, so it starts with 3, 4
or 5 scatters like a feature won on those reels.

1. Free spins (100x): starts level 1. Worth about 95x on average.
2. Level 2 guaranteed (245x): level 2 is triggered during level 1.
3. Level 3 guaranteed (775x): as 2, and level 3 is triggered during level 2.

A guaranteed level comes by itself or is forced. The chance that a spin is forced rises
in a straight line from 0 on the first spin of the level below to certain on its last
spin, so the level-up can come at any point and is never missed.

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
