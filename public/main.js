'use strict';

// The client only renders. Outcomes, wins, balance and free spins state all come
// from the server.

const SESSION_KEY = 'reelception.sessionId';
const TURBO_KEY = 'reelception.turbo';
const BALANCE_POLL_MS = 3000; // how often an idle game checks its balance (admin top-ups)
const MIN_SPIN_MS = 700; // reels keep spinning at least this long
const REEL_START_GAP_MS = 70; // delay between each reel starting
const REEL_STOP_GAP_MS = 200; // delay between each reel stopping
const REEL_SPEED = 26; // symbols per second while spinning
const REEL_LAND_MS = 260; // settle animation when a reel stops
const ANTICIPATION_MS = 1700; // extra spin time for the first reel that could land the deciding scatter
const ANTICIPATION_NEXT_MS = 1000; // and for each reel after it
const ANTICIPATION_FREEZE_MS = 700; // freeze versions: the last reel, when a gem on it would have something to freeze
const ANTICIPATION_SPEED = 1.5; // a held-back reel spins this much faster
const AUTO_GAP_MS = 350; // pause between autoplay spins
const AUTO_DIALOG_MS = 2500; // during autoplay a click-to-continue dialog closes by itself after this
const WIN_CYCLE_MS = 1400; // how long each winning line and its amount are shown
const WIN_MULT_HOLD_MS = 500; // line win with the multiplier under it, before the count-up
const WIN_COUNT_MS = 1000; // count-up to the multiplied win, while the multiplier fades
const WIN_MULT_AFTER_MS = 600; // the multiplied win stays this long
const API_VERSION = 6; // what this page expects from the server (see server/index.js)
const SCATTER_SHOW_MS = 1300; // scatters pulse this long before an announcement
const OVERLAY_MS = 2200; // how long a timed announcement stays up
const CONTINUE_GUARD_MS = 400; // a "click to continue" dialog ignores input for this long
const SKIP_GUARD_MS = 200; // a timed dialog ignores input for this long, so one click skips one thing
const FREE_SPIN_GAP_MS = 600; // pause between automatic free spins
const GEM_SPIN_GAP_MS = 250; // gem versions: pause between automatic free spins
const GEM_MESSAGE_MS = 1000; // gem versions: how long the game waits on a gem's message
const MODE_SWITCH_MS = 500; // gem versions: the scene change to another level, during the spin

const el = {
  stage: document.getElementById('stage'),
  reels: document.getElementById('reels'),
  message: document.getElementById('message'),
  balance: document.getElementById('balance'),
  bet: document.getElementById('bet'),
  win: document.getElementById('win'),
  spin: document.getElementById('spin'),
  auto: document.getElementById('auto'),
  autoCount: document.getElementById('auto-count'),
  turbo: document.getElementById('turbo'),
  player: document.getElementById('player'),
  flash: document.getElementById('flash'),
  buy: document.getElementById('buy'),
  buyPanel: document.getElementById('buy-panel'),
  buyCards: document.getElementById('buy-cards'),
  buyClose: document.getElementById('buy-close'),
  betDown: document.getElementById('bet-down'),
  betUp: document.getElementById('bet-up'),
  fsBanner: document.getElementById('fs-banner'),
  overlay: document.getElementById('overlay'),
  overlayTitle: document.getElementById('overlay-title'),
  overlayText: document.getElementById('overlay-text'),
  overlayHint: document.getElementById('overlay-hint'),
  multiplier: document.getElementById('multiplier'),
  multiplierValue: document.getElementById('multiplier-value'),
  mute: document.getElementById('mute'),
  fullscreen: document.getElementById('fullscreen'),
  info: document.getElementById('info'),
  infoPanel: document.getElementById('info-panel'),
  infoBody: document.getElementById('info-body'),
  infoClose: document.getElementById('info-close'),
};

const state = {
  auto: false, // autoplay is on
  turbo: localStorage.getItem(TURBO_KEY) === '1', // every spin lands as if fast-stopped; anticipation stays
  autoCount: 0, // spins autoplay has started since it was switched on
  autoRunning: false,
  config: null,
  sessionId: null,
  balance: 0,
  betIndex: 0,
  busy: false, // a spin or a whole free spins feature is in progress
  // While the feature is being played: { level, remaining, counters, multiplier,
  // stickyWilds, totalWin, bet }. counters holds the spins left per level; the last
  // entry is the current level.
  freeSpins: null,
  persistent: 0, // persistent multiplier as last reported by the server (0 = none)
  sticky: [], // [reel, row] of wilds locked in place
  lockedCash: [], // [reel, row, value] of multiplier symbols locked in place
  reels: [], // one object per reel, see createReel
  cells: [], // cells[reel][row] -> element currently showing in that position
  winRun: null,
  heldMode: null, // gem versions: the mode still on screen while a level change waits for the next spin
  force: null, // testing aid, only sent when the server allows cheats
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Fast stop of the reels. While a spin's reels are turning `fastStop` is
// { on, wake }; a click on the spin button (or space) sets `on`, which ends the
// waits made with spinPause, so every reel lands as soon as the result is in.
let fastStop = null;

function requestFastStop() {
  if (!fastStop || fastStop.on) return;
  fastStop.on = true;
  for (const wake of fastStop.wake) wake();
  renderHud();
}

// A wait during the spin that a fast stop cuts short.
function spinPause(ms) {
  return new Promise((resolve) => {
    if (!fastStop || fastStop.on) return resolve();
    const timer = setTimeout(resolve, ms);
    fastStop.wake.push(() => { clearTimeout(timer); resolve(); });
  });
}

async function api(path, body) {
  const res = await fetch(path, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// J, Q, K and A have a different look on each free spins level (assets/symbols/fs1..3).
const LOW_SYMBOLS = ['J', 'Q', 'K', 'A'];
const GEM_SYMBOLS = ['SILVER', 'GOLD', 'DIAMOND', 'EMERALD']; // scatters of the gem math versions
const PER_LEVEL_SYMBOLS = [...LOW_SYMBOLS, ...GEM_SYMBOLS]; // drawn in a different look on each level
const FREE_SPIN_LEVELS = [1, 2, 3];
// Portraits in an octagonal frame. They are drawn larger than other symbols, see style.css.
const CHARACTER_SYMBOLS = ['AGENT', 'HACKER', 'ARCHITECT', 'SOLDIER', 'BOSS'];

// level 0 = base game.
function symbolSrc(symbol, level = 0) {
  const folder = level > 0 && PER_LEVEL_SYMBOLS.includes(symbol) ? `fs${level}/` : '';
  return `assets/symbols/${folder}${symbol.toLowerCase()}.png`;
}

// The level whose scene is showing. In the gem versions a level change is held back
// until the next spin is under way (state.heldMode), so this can trail the server.
function currentLevel() {
  if (state.heldMode) return state.heldMode === 'base' ? 0 : Number(state.heldMode.slice(2));
  return state.freeSpins ? state.freeSpins.level : 0;
}

// Gem math versions: a single scatter acts by itself and levels change without a dialog.
const isGemGame = () => Boolean(state.config && state.config.freeSpins.gems);

const isScatter = (symbol) => (state.config.scatters || [state.config.scatter]).includes(symbol);

// `value` is the multiplier written on a multiplier symbol, if it has one.
function setSymbol(cell, symbol, value) {
  const img = cell.firstChild;
  cell.dataset.symbol = symbol;
  cell.dataset.value = value || '';
  cell.classList.toggle('character', CHARACTER_SYMBOLS.includes(symbol));
  img.src = symbolSrc(symbol, currentLevel());
  img.alt = state.config.symbols[symbol].name;
  cell.lastChild.textContent = value ? `x${value}` : '';
}

// Amounts arrive from the server in cents.
function money(cents) {
  return (cents / 100).toFixed(2);
}

function preloadImages() {
  const urls = Object.keys(state.config.symbols).map((symbol) => symbolSrc(symbol)).concat(
    FREE_SPIN_LEVELS.flatMap((level) => PER_LEVEL_SYMBOLS.map((symbol) => symbolSrc(symbol, level))),
    ['base_game', 'base_game_buy', 'freespins_lvl1', 'freespins_lvl2', 'freespins_lvl3'].map((n) => `assets/${n}.jpg`),
  );
  // Fonts load only when first used; fetch the dialog ones now so the first dialog
  // does not appear in a fallback font.
  const fonts = ['600 1em Montserrat', '800 1em Montserrat', '400 1em Manrope']
    .map((font) => document.fonts.load(font).catch(() => {}));
  return Promise.all(fonts.concat(urls.map((url) => new Promise((resolve) => {
    const img = new Image();
    img.onload = img.onerror = resolve;
    img.src = url;
  }))));
}

// Filler shown while the reels blur. Multiplier symbols only exist in free spins.
function randomSymbol() {
  const keys = Object.keys(state.config.symbols)
    .filter((symbol) => state.freeSpins || symbol !== state.config.multiplierSymbol);
  return keys[Math.floor(Math.random() * keys.length)];
}

function currentBet() {
  return state.freeSpins ? state.freeSpins.bet : state.config.bets[state.betIndex];
}

// Only used for errors; wins are shown in the WIN field and on the reels.
function setMessage(text) {
  el.message.textContent = text || '';
  el.message.hidden = !text;
}

// Background and free spins counters follow state.freeSpins. Every level in play
// gets its own counter; the paused ones are dimmed.
function renderMode() {
  const fs = state.freeSpins;
  const mode = state.heldMode || (fs ? `fs${fs.level}` : 'base');
  if (fs && !state.heldMode) delete el.stage.dataset.buy; // the buy background is only for the buying spin
  Sound.setTheme(mode);
  if (el.stage.dataset.mode !== mode) {
    el.stage.dataset.mode = mode;
    // Symbols already on the reels switch to the new level's look.
    for (const column of state.cells) {
      for (const cell of column) setSymbol(cell, cell.dataset.symbol, Number(cell.dataset.value) || undefined);
    }
    for (const reel of state.reels) setSymbol(reel.cells[0], reel.cells[0].dataset.symbol);
  }
  el.fsBanner.hidden = !fs;
  if (!fs) {
    // Feature over: what was built up goes with it.
    state.persistent = 0;
    state.sticky = [];
    state.lockedCash = [];
  }
  renderBonuses();
  if (!fs) return;
  el.fsBanner.innerHTML = '<span class="fs-label">Free spins</span>' + fs.counters
    .map((left, i) => {
      const current = i === fs.counters.length - 1;
      return `<span class="fs-counter${current ? ' current' : ''}">Level ${i + 1} <b>${left}</b></span>`;
    })
    .join('<span class="fs-sep">›</span>');
}

// Persistent multiplier badge and the locked wilds. A locked wild is marked on its
// cell, and also gets a copy pinned over the reel that shows while the reel spins
// underneath it.
function renderBonuses() {
  el.multiplier.hidden = state.persistent <= 0;
  el.multiplierValue.textContent = `x${state.persistent}`;
  const locked = new Set(state.sticky.map(([reel, row]) => `${reel},${row}`));
  state.cells.forEach((column, reel) => {
    const reelEl = state.reels[reel].el;
    reelEl.querySelectorAll('.sticky-pin').forEach((pin) => pin.remove());
    column.forEach((cell, row) => {
      const cash = state.lockedCash.find(([r, w]) => r === reel && w === row);
      const isSticky = Boolean(cash) || locked.has(`${reel},${row}`);
      const symbol = cash ? state.config.multiplierSymbol : 'WILD';
      if (cash) setSymbol(cell, symbol, cash[2]);
      else if (isSticky && cell.dataset.symbol !== 'WILD') setSymbol(cell, 'WILD');
      cell.classList.toggle('sticky', isSticky);
      if (isSticky) {
        const pin = document.createElement('div');
        pin.className = 'sticky-pin';
        pin.style.top = `${(row * 100) / state.config.rows}%`;
        pin.appendChild(document.createElement('img')).src = symbolSrc(symbol);
        if (cash) {
          const value = pin.appendChild(document.createElement('span'));
          value.className = cell.lastChild.className;
          value.textContent = `x${cash[2]}`;
        }
        reelEl.appendChild(pin);
      }
    });
  });
}

function renderHud() {
  el.balance.textContent = money(state.balance);
  el.bet.textContent = money(currentBet());
  const locked = state.busy || state.auto || Boolean(state.freeSpins);
  el.auto.disabled = false;
  el.auto.setAttribute('aria-pressed', String(state.auto));
  el.auto.textContent = state.auto ? 'Stop' : 'Auto';
  el.turbo.setAttribute('aria-pressed', String(state.turbo));
  el.autoCount.hidden = !state.auto;
  el.autoCount.textContent = state.autoCount;
  el.buy.disabled = locked || !state.config.buyBonus;
  el.betDown.disabled = locked || state.betIndex === 0;
  el.betUp.disabled = locked || state.betIndex === state.config.bets.length - 1;
  // While the reels turn the spin button is the fast stop button.
  el.spin.disabled = fastStop ? fastStop.on : locked || state.balance < currentBet();
}

function createCell(symbol) {
  const cell = document.createElement('div');
  cell.className = 'cell';
  cell.appendChild(document.createElement('img'));
  cell.appendChild(document.createElement('span')).className = 'mult';
  setSymbol(cell, symbol);
  return cell;
}

// A reel is one strip of symbols that scrolls downwards as a whole. The strip holds
// the visible rows plus one spare symbol above them. As it scrolls, the symbol that
// drops out at the bottom is moved to the top with a new face, so it loops forever.
function createReel(index) {
  const reelEl = document.createElement('div');
  reelEl.className = 'reel';
  const strip = document.createElement('div');
  strip.className = 'strip';
  reelEl.appendChild(strip);
  const cells = [];
  for (let i = 0; i < state.config.rows + 1; i++) {
    cells.push(strip.appendChild(createCell(randomSymbol())));
  }
  return {
    index,
    el: reelEl,
    strip,
    cells, // top to bottom; cells[0] is the spare one above the window
    offset: 0, // how far the strip has moved down, in symbols (0 to 1)
    spinning: false,
    queue: null, // symbols still to feed in once the reel has been told to stop
    onLanded: null,
  };
}

function buildReels() {
  el.reels.innerHTML = '';
  state.reels = [];
  state.cells = [];
  for (let i = 0; i < state.config.reels; i++) {
    const reel = createReel(i);
    el.reels.appendChild(reel.el);
    state.reels.push(reel);
    state.cells.push(reel.cells.slice(1));
  }
}

function placeStrip(reel) {
  reel.strip.style.transform = `translateY(${(reel.offset * 100) / reel.cells.length}%)`;
}

// Moves the bottom symbol to the top of the strip and gives it its next face: the
// next queued result symbol if the reel is stopping, otherwise a random filler.
// Returns true when the result is fully in view and the reel should stop.
function recycleSymbol(reel) {
  const cell = reel.cells.pop();
  reel.cells.unshift(cell);
  reel.strip.insertBefore(cell, reel.strip.firstChild);
  if (reel.queue && reel.queue.length) {
    const next = reel.queue.shift();
    setSymbol(cell, next.symbol, next.value);
    return false;
  }
  setSymbol(cell, randomSymbol());
  return Boolean(reel.queue);
}

let lastFrame = 0;

function animateReels(now) {
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;
  let active = false;
  for (const reel of state.reels) {
    if (!reel.spinning) continue;
    reel.offset += REEL_SPEED * (reel.boost || 1) * dt;
    let landed = false;
    while (reel.offset >= 1 && !landed) {
      reel.offset -= 1;
      landed = recycleSymbol(reel);
    }
    if (landed) landReel(reel);
    else {
      placeStrip(reel);
      active = true;
    }
  }
  if (active) requestAnimationFrame(animateReels);
}

function startReel(reel) {
  reel.queue = null;
  reel.spinning = true;
  reel.el.classList.add('spinning');
  if (!state.reels.some((r) => r !== reel && r.spinning)) {
    lastFrame = performance.now();
    requestAnimationFrame(animateReels);
  }
}

// The result is now in the window: settle from wherever the strip is, with a small
// overshoot, and report back.
function landReel(reel) {
  const from = (reel.offset * 100) / reel.cells.length;
  const overshoot = 100 / reel.cells.length / 7;
  reel.spinning = false;
  reel.offset = 0;
  reel.queue = null;
  reel.el.classList.remove('spinning');
  // Stay clipped to the window until the bounce is over.
  reel.el.classList.add('settling');
  setTimeout(() => reel.el.classList.remove('settling'), REEL_LAND_MS);
  placeStrip(reel);
  reel.strip.animate(
    [
      { transform: `translateY(${Math.max(from, overshoot)}%)` },
      { transform: `translateY(${overshoot}%)`, offset: 0.45 },
      { transform: 'translateY(0)' },
    ],
    { duration: REEL_LAND_MS, easing: 'ease-out' },
  );
  state.cells[reel.index] = reel.cells.slice(1);
  if (reel.onLanded) reel.onLanded();
}

// Tells a spinning reel what to stop on. `column` is top to bottom and `values` maps
// row -> multiplier value for the multiplier symbols on this reel. Resolves once the
// result is in the window.
function stopReel(reel, column, values) {
  return new Promise((resolve) => {
    reel.onLanded = () => {
      reel.onLanded = null;
      // Scatters and multiplier symbols announce themselves when they land.
      const special = column.some((symbol) => isScatter(symbol) || symbol === state.config.multiplierSymbol);
      Sound.play(special ? 'specialLand' : 'reelStop');
      resolve();
    };
    // Symbols enter from the top, so the bottom row has to go in first.
    reel.queue = column.map((symbol, row) => ({ symbol, value: values[row] })).reverse();
  });
}

// Stops a reel straight away without a result (used when a spin request fails).
function haltReel(reel) {
  reel.spinning = false;
  reel.offset = 0;
  reel.queue = null;
  reel.onLanded = null;
  reel.el.classList.remove('spinning');
  placeStrip(reel);
  state.cells[reel.index] = reel.cells.slice(1);
}

function clearHighlights() {
  if (state.winRun) state.winRun.cancelled = true;
  state.winRun = null;
  for (const label of el.reels.querySelectorAll('.win-label')) label.remove();
  el.reels.classList.remove('showing-win');
  for (const column of state.cells) {
    for (const cell of column) cell.classList.remove('win', 'scatter-hit', 'mult-hit');
  }
}

function highlight(win) {
  for (const column of state.cells) {
    for (const cell of column) cell.classList.remove('win');
  }
  for (const [reel, row] of win.positions) state.cells[reel][row].classList.add('win');
}

// Puts a win amount over the middle of a winning line. Returns its parts.
function createWinLabel(win) {
  const box = el.reels.getBoundingClientRect();
  const rects = win.positions.map(([reel, row]) => state.cells[reel][row].getBoundingClientRect());
  const centreX = rects.reduce((sum, r) => sum + r.left + r.width / 2, 0) / rects.length;
  const middle = rects[Math.floor((rects.length - 1) / 2)];
  const label = document.createElement('div');
  label.className = 'win-label';
  label.style.left = `${((centreX - box.left) / box.width) * 100}%`;
  label.style.top = `${((middle.top + middle.height / 2 - box.top) / box.height) * 100}%`;
  const amount = document.createElement('div');
  amount.className = 'win-label-amount';
  const mult = document.createElement('div');
  mult.className = 'win-label-mult';
  label.append(amount, mult);
  el.reels.append(label);
  return { label, amount, mult };
}

// Counts the text of an element up from one amount to another.
function countUp(target, from, to, ms, run) {
  return new Promise((resolve) => {
    const started = performance.now();
    function frame(now) {
      if (run.cancelled) return resolve();
      const t = Math.min(1, (now - started) / ms);
      const eased = 1 - (1 - t) ** 3;
      target.textContent = money(Math.round(from + (to - from) * eased));
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

// Shows one winning line with its amount. With a multiplier, the first time round the
// line win appears with the multiplier under it, then counts up to the multiplied win
// while the multiplier fades away.
async function showLine(win, multiplier, first, run) {
  highlight(win);
  const { label, amount, mult } = createWinLabel(win);
  const final = win.payout * multiplier;
  if (first && multiplier > 1) {
    amount.textContent = money(win.payout);
    mult.textContent = `x${multiplier}`;
    await sleep(WIN_MULT_HOLD_MS);
    if (run.cancelled) return;
    mult.classList.add('fading');
    await countUp(amount, win.payout, final, WIN_COUNT_MS, run);
    if (run.cancelled) return;
    label.classList.add('landed');
    await sleep(WIN_MULT_AFTER_MS);
  } else {
    amount.textContent = money(final);
    await sleep(WIN_CYCLE_MS);
  }
  if (!run.cancelled) label.remove();
}

// Shows each winning line in turn with its amount, then keeps cycling through them
// until the next spin. `multiplier` is what the spin's win was multiplied by. The
// promise resolves once every line has been shown once, or at once on a click (fast
// stop): the lines then keep taking turns on screen while the game moves on.
function showWins(wins, multiplier = 1) {
  if (wins.length === 0) return Promise.resolve();
  const run = { cancelled: false };
  state.winRun = run;
  Sound.play('win');
  el.reels.classList.add('showing-win');
  const pass = async (first) => {
    for (const win of wins) {
      if (run.cancelled) return;
      await showLine(win, multiplier, first, run);
    }
  };
  const firstPass = pass(true);
  firstPass.then(async () => {
    // A single line just stays highlighted; several keep taking turns.
    while (!run.cancelled && wins.length > 1) await pass(false);
  });
  return orSkip(firstPass);
}

// `wait` false only marks the scatters and returns at once (gem versions, where the
// message carries the pause).
async function showScatters(scatters, wait = true) {
  clearHighlights();
  el.reels.classList.add('showing-win'); // dims everything that is not a scatter
  for (const [reel, row] of scatters.positions) state.cells[reel][row].classList.add('scatter-hit');
  if (wait) await orSkip(sleep(SCATTER_SHOW_MS));
}

// Fast stop: resolves when `promise` does, or earlier on a click on the game or a
// press of space / enter. Clicks on the corner buttons, autoplay and the panels do
// not count.
function orSkip(promise) {
  return new Promise((resolve) => {
    const onPointer = (e) => {
      if (!e.target.closest('.mute, .auto, .info-panel, .buy-panel')) done();
    };
    const onKey = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') done();
    };
    function done() {
      el.stage.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      resolve();
    }
    el.stage.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    promise.then(done);
  });
}

// Resolves on the next click on the game or press of space / enter.
function waitForContinue() {
  return orSkip(new Promise(() => {}));
}

// Shows a dialog in the frame of the current mode. Options:
//   ms      how long it stays up (default OVERLAY_MS)
//   wait    stay up until the player clicks or presses space / enter instead
//   amount  a win amount or multiplier shown after the text, in the amount style
async function announce(title, text, options = {}) {
  const { ms = OVERLAY_MS, wait = false, amount = null } = options;
  el.overlayTitle.textContent = title;
  el.overlayText.textContent = text;
  if (amount !== null) {
    const span = document.createElement('span');
    span.className = 'amount';
    span.textContent = amount;
    el.overlayText.append(' ', span);
  }
  el.overlayHint.hidden = !wait || state.auto;
  el.overlay.hidden = false;
  if (wait) {
    await sleep(CONTINUE_GUARD_MS);
    // Autoplay does not wait for the player: the dialog closes by itself.
    await Promise.race([waitForContinue(), state.auto ? sleep(AUTO_DIALOG_MS) : new Promise(() => {})]);
    el.overlay.hidden = true;
    return;
  }
  // A timed dialog closes early on a click.
  await sleep(Math.min(SKIP_GUARD_MS, ms));
  await orSkip(sleep(ms - SKIP_GUARD_MS));
  el.overlay.hidden = true;
}

// Plays a one-off CSS animation on a cell.
// A short message in the middle of the reels that does not stop the game (gem
// versions). Resolves after GEM_MESSAGE_MS or on a click; the message fades by itself.
function flashMessage(text) {
  el.flash.textContent = text;
  el.flash.hidden = false;
  el.flash.classList.remove('show');
  void el.flash.offsetWidth; // restart the animation
  el.flash.classList.add('show');
  return orSkip(sleep(GEM_MESSAGE_MS));
}

function gemText(gem) {
  const parts = [];
  if (gem.spins) parts.push(`+${gem.spins} level ${gem.level} ${gem.spins === 1 ? 'spin' : 'spins'}`);
  // Freeze versions: what the gem froze from the board.
  if (gem.freeze === 'both' && gem.frozenMultiplier) parts.push(`x${gem.frozenMultiplier} frozen`);
  if (gem.freeze === 'both' && gem.frozenWilds) parts.push(`${gem.frozenWilds} ${gem.frozenWilds === 1 ? 'wild' : 'wilds'} frozen`);
  if (gem.freeze === 'multipliers') parts.push(gem.frozen ? `x${gem.frozen} frozen` : 'No multiplier to freeze');
  if (gem.freeze === 'wilds') parts.push(gem.frozen ? `${gem.frozen} ${gem.frozen === 1 ? 'wild' : 'wilds'} frozen` : 'No wild to freeze');
  return parts.join(' · ');
}

// Gem versions: the scene of a new level is held back and comes in over
// MODE_SWITCH_MS once the next spin has started. Returns a promise for the switch, or
// null if nothing was held.
function releaseHeldMode() {
  if (!state.heldMode) return null;
  state.heldMode = null;
  el.stage.classList.add('quick-switch');
  renderMode();
  return sleep(MODE_SWITCH_MS).then(() => el.stage.classList.remove('quick-switch'));
}

function popCell(cell, className) {
  cell.classList.add(className);
  cell.addEventListener('animationend', () => cell.classList.remove(className), { once: true });
}

function bumpBanner() {
  el.fsBanner.classList.remove('bump');
  void el.fsBanner.offsetWidth; // restart the animation
  el.fsBanner.classList.add('bump');
}

async function ensureSession() {
  // The player id is kept per tab: a new tab is a new player with its own balance,
  // a reload of the same tab stays the same player.
  const saved = sessionStorage.getItem(SESSION_KEY);
  const session = await api('/api/session', { sessionId: saved });
  state.sessionId = session.sessionId;
  state.balance = session.balance;
  sessionStorage.setItem(SESSION_KEY, session.sessionId);
  showPlayer(session);
  useMath(session.math);
  return session;
}

function showPlayer(session) {
  if (session.player) state.player = session.player;
  if (el.player && session.math) el.player.textContent = `Player ${state.player} · ${session.math.name}`;
}

// The server says which math version this player is on. When it is not the one the
// config was loaded for (the admin switched it), the config is loaded again: the
// level rules and the reels that carry scatters can differ between versions.
async function useMath(math) {
  // Same version and same revision of its rules: nothing to fetch.
  const same = math && state.config && math.id === state.config.math.id && (math.rev || 0) === (state.config.math.rev || 0);
  if (!math || !state.config || same || state.loadingMath === math.id) return;
  state.loadingMath = math.id;
  try {
    const cfg = await api(`/api/config?math=${encodeURIComponent(math.id)}`);
    if (state.loadingMath === math.id) state.config = cfg;
    if (el.player && state.player) el.player.textContent = `Player ${state.player} · ${cfg.math.name}`;
  } catch (err) {
    // Keep the old config; the next answer from the server tries again.
  } finally {
    if (state.loadingMath === math.id) state.loadingMath = null;
  }
}

// While nothing is being played, picks up a balance changed from the admin page.
async function pollBalance() {
  if (state.busy || state.auto || !state.sessionId) return;
  const session = await api('/api/session', { sessionId: state.sessionId, peek: true }).catch(() => null);
  if (!session || state.busy || state.auto || session.sessionId !== state.sessionId) return;
  showPlayer(session);
  useMath(session.math);
  if (session.balance !== state.balance) {
    state.balance = session.balance;
    renderHud();
  }
}

// `buy` is a buy bonus option id, for the spin that buys a feature.
async function requestSpin(buy) {
  const body = () => {
    const b = { sessionId: state.sessionId, bet: currentBet() };
    if (buy) b.buy = buy;
    if (state.force) b.force = state.force;
    return b;
  };
  try {
    return await api('/api/spin', body());
  } catch (err) {
    // Server restarted and forgot the session: start a fresh one and retry once.
    if (err.status !== 404) throw err;
    await ensureSession();
    state.freeSpins = null;
    return api('/api/spin', body());
  } finally {
    state.force = null;
  }
}

// Scatters needed in view to start free spins (base game) or the next level, or 0 if
// the current level has nothing above it.
function scattersToAdvance() {
  if (isGemGame() && currentLevel() > 0) return 0; // one gem on the last reel: nothing to wait for
  const awards = state.config.freeSpins.awards[currentLevel() + 1];
  return awards ? Math.min(...Object.keys(awards).map(Number)) : 0;
}

function canShowScatter(reelIndex) {
  const mode = currentLevel() ? `fs${currentLevel()}` : 'base';
  const reels = state.config.scatterReels && state.config.scatterReels[mode];
  return reels ? Boolean(reels[reelIndex]) : true;
}

// Holds a reel back: it glows and spins faster, the landed scatters pulse.
async function anticipate(reel, landedScatters, ms = 0) {
  for (const cell of landedScatters) cell.classList.add('scatter-wait');
  reel.el.classList.add('anticipating');
  reel.boost = ANTICIPATION_SPEED;
  const first = !el.reels.classList.contains('anticipation');
  el.reels.classList.add('anticipation');
  Sound.setAnticipation(true);
  await spinPause(ms || (first ? ANTICIPATION_MS : ANTICIPATION_NEXT_MS));
  reel.boost = 1;
  reel.el.classList.remove('anticipating');
}

function endAnticipation(landedScatters) {
  el.reels.classList.remove('anticipation');
  for (const cell of landedScatters) cell.classList.remove('scatter-wait');
  Sound.setAnticipation(false);
}

// Freeze versions, free spins: the cells on the first four reels that a gem landing on
// the last reel could freeze - multipliers, or wilds that are not sticky yet,
// whichever the gems of this level freeze.
function freezeTargets(result) {
  const gems = state.config.freeSpins.gems;
  if (!gems || !gems.freeze || !result.wasFreeSpin) return [];
  if (gems.anticipate) return freezeCells(result, new Set(gems.anticipate[result.level] || []));
  const kinds = new Set(Object.values(gems.symbols)
    .filter((gem) => (gem.next ? gems.freeze[result.level + 1]
      : gem.level && gem.level <= result.level + 1 && (gem.level > 2 ? result.level >= 2 : true)))
    .flatMap((gem) => { const what = gems.freeze[gem.next ? result.level + 1 : gem.level]; return gems.gemKinds || (what === 'both' ? ['multipliers', 'wilds'] : [what]); }));
  return freezeCells(result, kinds);
}

// The cells on the first four reels showing one of these kinds.
function freezeCells(result, kinds) {
  const sticky = new Set(state.sticky.map(([reel, row]) => `${reel},${row}`));
  const cells = [];
  result.grid.slice(0, -1).forEach((column, reel) => column.forEach((symbol, row) => {
    const hit = (kinds.has('multipliers') && symbol === state.config.multiplierSymbol)
      || (kinds.has('wilds') && symbol === 'WILD' && !sticky.has(`${reel},${row}`));
    if (hit) cells.push(state.cells[reel][row]);
  }));
  return cells;
}

// Spins the reels once and lands the server's result. Returns the result, or null if
// the request failed. Works for paid spins and free spins alike.
async function playSpin(buy = null) {
  clearHighlights();
  setMessage('');
  if (state.freeSpins) {
    state.freeSpins.remaining -= 1;
    state.freeSpins.counters[state.freeSpins.counters.length - 1] -= 1;
    renderMode();
  } else {
    el.win.textContent = money(0);
    state.balance -= buy ? buy.price * currentBet() : currentBet(); // shown immediately; server balance is authoritative
  }
  fastStop = { on: false, wake: [] };
  renderHud();

  Sound.play('reelStart');
  Sound.startSpin();
  const started = performance.now();
  state.reels.forEach((reel, i) => setTimeout(() => startReel(reel), i * REEL_START_GAP_MS));

  try {
    // Turbo: no minimum spin time and no gaps between reels. Reels held back for
    // anticipation still take their time.
    const turbo = state.turbo;
    // A held level change comes in now, while the reels turn, and is over before they stop.
    const switching = sleep(REEL_START_GAP_MS).then(releaseHeldMode);
    const [result] = await Promise.all([requestSpin(buy && buy.id), spinPause(turbo ? 0 : MIN_SPIN_MS), switching]);
    if (result.math) { showPlayer(result); useMath(result.math); }
    // After a fast stop: a reel can only be given its result once it has started.
    await sleep(state.reels.length * REEL_START_GAP_MS - (performance.now() - started));
    // Anticipation: once enough scatters have landed that one more starts free spins
    // or the next level, every reel that can still bring it spins on for a while.
    // No anticipation on the spin that buys a feature: it is certain to trigger.
    const need = buy ? 0 : scattersToAdvance();
    const landedScatters = [];
    const targets = freezeTargets(result);
    for (const reel of state.reels) {
      const column = result.grid[reel.index];
      if (need && landedScatters.length === need - 1 && canShowScatter(reel.index)) {
        await anticipate(reel, landedScatters);
      } else if (reel.index === state.reels.length - 1 && targets.length) {
        // Freeze versions: something to freeze is in view, so the gem reel is held briefly.
        await anticipate(reel, targets, ANTICIPATION_FREEZE_MS);
      }
      const values = {};
      for (const m of result.multipliers) if (m.reel === reel.index) values[m.row] = m.value;
      await stopReel(reel, column, values);
      column.forEach((symbol, row) => {
        if (isScatter(symbol)) landedScatters.push(state.cells[reel.index][row]);
      });
      if (reel.index === state.reels.length - 1) Sound.stopSpin();
      else if (!turbo) await spinPause(REEL_STOP_GAP_MS);
    }
    endAnticipation([...landedScatters, ...targets]);
    fastStop = null;
    await sleep(REEL_LAND_MS); // let the last reel settle before anything is shown on it
    state.balance = result.balance;
    renderHud();
    return result;
  } catch (err) {
    fastStop = null;
    state.heldMode = null;
    Sound.stopSpin();
    endAnticipation([...el.reels.querySelectorAll('.scatter-wait')]);
    for (const reel of state.reels) {
      reel.boost = 1;
      reel.el.classList.remove('anticipating');
    }
    await sleep(state.reels.length * REEL_START_GAP_MS); // every reel has started by now
    state.reels.forEach(haltReel);
    setMessage(err.message);
    // Re-read the real state, since the optimistic changes may not have happened.
    const session = await ensureSession().catch(() => null);
    if (session) state.freeSpins = session.freeSpins;
    renderMode();
    renderHud();
    return null;
  }
}

// Plays free spins automatically until the server says the feature is over.
async function runFreeSpins() {
  while (state.freeSpins) {
    await sleep(isGemGame() ? GEM_SPIN_GAP_MS : FREE_SPIN_GAP_MS);
    const result = await playSpin();
    if (!result) return;
    if (!result.wasFreeSpin) {
      // The server had lost the feature (restart), so this was an ordinary paid spin.
      state.freeSpins = null;
      el.win.textContent = money(result.totalWin);
      showWins(result.wins);
      renderMode();
      return;
    }

    const feature = result.feature;
    const total = result.freeSpins ? result.freeSpins.totalWin : feature.totalWin;

    // Wilds that just locked in place (level 3).
    state.sticky = result.stickyWilds;
    state.lockedCash = result.lockedCash || [];
    renderBonuses();
    for (const [reel, row] of result.newStickyWilds) popCell(state.cells[reel][row], 'sticky-new');

    if (result.totalWin > 0 && result.multiplier.applied > 1) {
      // Each line shows its own win counting up to the multiplied amount; the total
      // in the HUD follows once all lines have been shown.
      el.win.textContent = money(total - result.totalWin + result.baseWin);
      for (const m of result.multipliers) state.cells[m.reel][m.row].classList.add('mult-hit');
      await showWins(result.wins, result.multiplier.applied);
      el.win.textContent = money(total);
      state.persistent = result.multiplier.persistent;
      renderBonuses();
    } else {
      el.win.textContent = money(total);
      await showWins(result.wins);
    }

    if (isGemGame() && !(feature && feature.type === 'end')) {
      // Gem versions: no dialog. The gem shows what it gave, the counters update, and
      // a change of level waits for the next spin to bring the new scene in.
      if (result.gem) {
        showScatters(result.scatters, false);
        flashMessage(gemText(result.gem));
      }
      if (result.freeSpins.level !== result.level) state.heldMode = `fs${result.level}`;
      state.freeSpins = result.freeSpins;
      if (state.config.freeSpins.gems.freeze) {
        // Freeze versions: what was frozen shows now; a level that ended takes its
        // freezes with it.
        state.persistent = result.freeSpins.multiplier;
        state.sticky = result.freeSpins.stickyWilds;
        state.lockedCash = result.freeSpins.lockedCash || [];
        renderBonuses();
      }
      renderMode();
      if (result.gem) {
        bumpBanner();
        await orSkip(sleep(GEM_MESSAGE_MS));
        clearHighlights();
      }
    } else if (feature && feature.type === 'retrigger') {
      await showScatters(result.scatters);
      state.freeSpins = result.freeSpins;
      renderMode();
      bumpBanner();
      // Spins for the current level in the heading, for the levels below in the message.
      const below = (feature.added || []).slice(0, -1)
        .map((spins, i) => `Level ${i + 1} +${spins}`).reverse().join('  ·  ');
      await announce(`+${feature.awarded} free ${feature.awarded === 1 ? 'spin' : 'spins'}`, below, { ms: below ? 2000 : 1300 });
    } else if (feature && feature.type === 'levelUp') {
      await showScatters(result.scatters);
      state.freeSpins = result.freeSpins;
      renderMode();
      await announce(`Level ${feature.level}`, `+${feature.awarded} free spins`, { wait: true });
    } else if (feature && feature.type === 'levelDown') {
      // The level ran out: back to the one below, which still has spins left.
      await sleep(FREE_SPIN_GAP_MS);
      state.freeSpins = result.freeSpins;
      renderMode();
      await announce(`Back to level ${feature.level}`, `${feature.remaining} free spins left`);
    } else if (feature && feature.type === 'end') {
      await sleep(FREE_SPIN_GAP_MS * 2);
      clearHighlights();
      state.freeSpins = null;
      renderMode(); // back to the base game first, so the summary uses its dialog and music
      await announce(feature.capped ? 'Max win' : 'Free spins complete', 'Total win', { ms: feature.capped ? 4500 : 3000, amount: money(feature.totalWin) });
    } else {
      state.freeSpins = result.freeSpins;
      renderMode();
    }
  }
}

// A paid spin, plus the whole free spins feature if it triggers one. Returns false
// if no spin was played. `showAll` waits until every winning line has been shown once
// (autoplay); otherwise the player can spin again straight away.
async function spin(showAll = false, buy = null) {
  const cost = buy ? buy.price * currentBet() : currentBet();
  if (state.busy || state.freeSpins || state.balance < cost) return false;
  state.busy = true;
  if (buy) el.stage.dataset.buy = buy.id;
  try {
    const result = await playSpin(buy);
    if (!result) {
      // The spin may still have happened on the server and started free spins.
      if (state.freeSpins) await runFreeSpins();
      return false;
    }
    el.win.textContent = money(result.totalWin);
    const shown = showWins(result.wins);
    if (showAll) await shown;

    if (result.feature && result.feature.type === 'trigger') {
      await shown;
      // Gem versions take free spins in their stride; some still show the dialog for it.
      const gems = isGemGame() && !state.config.freeSpins.gems.triggerDialog;
      await showScatters(result.scatters, !gems);
      if (gems) {
        // No dialog: the message shows, and level 1 comes in when the first free spin starts.
        state.heldMode = 'base';
        flashMessage(`+${result.feature.awarded} free spins`);
        await orSkip(sleep(GEM_MESSAGE_MS));
      }
      clearHighlights();
      state.freeSpins = result.freeSpins;
      state.persistent = 0;
      state.sticky = [];
      state.lockedCash = [];
      el.win.textContent = money(0);
      renderMode(); // switch to level 1 first, so the announcement uses its dialog and music
      renderHud();
      if (!gems) await announce('Free spins', `${result.feature.awarded} spins`, { wait: true });
      await runFreeSpins();
    }
    return true;
  } catch (err) {
    await recover(err);
    // Free spins that are still owed are played out; a second failure stops there.
    if (state.freeSpins) await runFreeSpins().catch(recover);
    return false;
  } finally {
    delete el.stage.dataset.buy;
    state.busy = false;
    renderHud();
  }
}

// Paytable and rules, built from the game config so it always shows what is played.
// Pays are shown in money at the current bet.
function openInfoPanel() {
  const cfg = state.config;
  const level = currentLevel();
  const lineBet = currentBet() / cfg.paylines.length;
  const html = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const icon = (symbol) => {
    const img = document.createElement('img');
    img.src = symbolSrc(symbol, level);
    img.alt = cfg.symbols[symbol].name || symbol;
    return img;
  };
  const list = (items) => {
    const ul = html('ul');
    for (const item of items) ul.append(html('li', '', item));
    return ul;
  };
  const range = (awards) => Object.entries(awards).map(([scatters, spins]) => `${scatters} = ${spins}`).join(', ');
  const body = [];

  body.push(html('h3', '', 'Symbol pays'));
  const grid = html('div', 'pay-grid');
  const paying = Object.keys(cfg.paytable).sort((a, b) => cfg.paytable[b][5] - cfg.paytable[a][5]);
  for (const symbol of paying) {
    const item = html('div', 'pay-item');
    const rows = html('div', 'pay-rows');
    for (const count of [5, 4, 3]) {
      rows.append(html('span', '', `${count}x`), html('span', '', money(cfg.paytable[symbol][count] * lineBet)));
    }
    item.append(icon(symbol), rows);
    grid.append(item);
  }
  body.push(grid, html('p', 'info-note', `Pays shown at the current bet of ${money(currentBet())}. Wins pay left to right on ${cfg.paylines.length} lines, from 3 of a kind; only the best win per line is paid.`));

  body.push(html('h3', '', 'Special symbols'));
  const specials = html('div', 'special-list');
  const special = (symbol, name, text) => {
    const item = html('div', 'pay-item');
    const words = html('div');
    words.append(html('b', '', name), document.createTextNode(text));
    item.append(icon(symbol), words);
    specials.append(item);
  };
  special('WILD', 'Wild', 'Stands in for every symbol except Bonus and the multiplier, and pays on its own line.');
  const gemRules = cfg.freeSpins.gems;
  if (gemRules && gemRules.describe) {
    special(gemRules.start.symbol, 'Silver', `Base game. Counts anywhere on the reels; ${range(cfg.freeSpins.awards[1])} spins start free spins on level 1. Pays nothing itself.`);
    for (const [symbol, text] of Object.entries(gemRules.describe.symbols)) special(symbol, cfg.symbols[symbol].name, text);
  } else if (gemRules) {
    special(gemRules.start.symbol, 'Silver', `Base game. Counts anywhere on the reels; ${range(cfg.freeSpins.awards[1])} spins start free spins on level 1. Pays nothing itself.`);
    const frozen = { multipliers: 'adds the multipliers in view to a multiplier that stays', wilds: 'makes the wilds in view sticky', both: 'adds the multipliers in view to a multiplier that stays and makes the wilds in view sticky' };
    const spinsOf = (gem, lv) => (typeof gem.spins === 'object' ? gem.spins[lv] : gem.spins);
    for (const [symbol, gem] of Object.entries(gemRules.freeze ? gemRules.symbols : {})) {
      special(symbol, cfg.symbols[symbol].name, gem.next
        ? `Free spins, reel 5 only, on levels 1 and 2. Starts level 2 with ${spinsOf(gem, 2)} spins or level 3 with ${spinsOf(gem, 3)} and freezes from the board: for level 2 it ${frozen[gemRules.gemKinds ? gemRules.gemKinds[0] : gemRules.freeze[2]]}, for level 3 it ${frozen[gemRules.gemKinds ? gemRules.gemKinds[0] : gemRules.freeze[3]]}.${gemRules.always ? '' : ' With nothing to freeze it does nothing.'}${gemRules.multipliersNeedWin ? ' A multiplier is collected only from a winning spin.' : ''}`
        : !gem.level
        ? `Free spins, reel 5 only. Adds ${gem.spins} spins to the level being played.`
        : `Free spins, reel 5 only${gem.level === 3 ? ', on levels 2 and 3' : ''}. On level ${gem.level - 1} it starts level ${gem.level} with ${gem.spins} spins. Wherever it lands it ${frozen[gemRules.freeze[gem.level]]} until level ${gem.level} ends.`);
    }
    for (const [symbol, gem] of Object.entries(gemRules.freeze ? {} : gemRules.symbols)) {
      special(symbol, cfg.symbols[symbol].name, `Free spins, reel 5 only${gem.level === 3 ? ', on levels 2 and 3' : ''}. Adds ${gem.spins} ${gem.spins === 1 ? 'spin' : 'spins'} to level ${gem.level}${gem.level > 1 ? ' and moves the game up to it from the level below' : ''}.`);
    }
  } else {
    special(cfg.scatter, 'Bonus', 'Counts anywhere on the reels and starts free spins or the next level. Pays nothing itself.');
  }
  special(cfg.multiplierSymbol, 'Multiplier', 'Free spins only. Shows x2 to x100. On a winning spin all multipliers in view are added together and multiply the win.');
  body.push(specials);

  body.push(html('h3', '', 'Free spins'));
  const fs = cfg.freeSpins;
  // What a level adds, from its rules (they differ between math versions).
  const mechanic = (lv) => {
    const rule = fs.rules[lv] || {};
    if (rule.persistMultipliers) return 'Multipliers on a winning spin are also added to a multiplier that stays for the rest of the feature.';
    if (rule.stickyWilds) return 'Every wild that lands stays in place for the rest of the feature.';
    return 'Multipliers multiply the win of the spin they land on.';
  };
  body.push(list([
    ...(gemRules && gemRules.describe ? gemRules.describe.notes : gemRules ? [
      'In free spins one gem on reel 5 is enough: it acts the moment it lands, and levels change without a dialog while the next spin is under way.',
      ...(gemRules.staged ? [
        'Level 1: wilds and multipliers count for the spin they land on.',
        'Level 2: every wild that lands stays and the multipliers of a winning spin are collected, for as long as level 2 lasts.',
        'Level 3: one spin, with level 2\'s wilds and multiplier. Wilds and multiplier symbols that land on it are locked in place for the rest of the feature, on every level; a locked multiplier counts on every winning spin.',
      ] : []),
      ...(gemRules.collect ? ['The emerald freezes only the wilds, into the level above. On levels 2 and 3 the multipliers of every winning spin join a multiplier that stays to the end of the feature, also back on the lower levels.'] : []),
      ...(gemRules.auto ? ['While a level is open its feature freezes by itself on every spin; on level 3 both do.'] : []),
      ...(gemRules.freeze ? [
        'Multipliers multiply the win of the spin they land on, together with the frozen multiplier.',
        'What a level froze is reset when that level ends; coming back from level 3, the level 2 freezes stay.',
      ] : [
        'Level 1: multipliers multiply the win of the spin they land on.',
        `Level 2: ${mechanic(2)}`,
        `Level 3: ${mechanic(3)}`,
      ]),
    ] : [
      `Base game: Bonus symbols start level 1 (${range(fs.awards[1])} spins).`,
      `Level 1: Bonus on every reel. ${fs.retrigger[1].scatters} add ${fs.retrigger[1].spins[0]} spin; ${range(fs.awards[2])} spins start level 2. Multipliers multiply the win of the spin they land on.`,
      `Level 2: Bonus on reels 1, 3 and 5. ${fs.retrigger[2].scatters} add ${fs.retrigger[2].spins[1]} spin here and ${fs.retrigger[2].spins[0]} on level 1; 3 start level 3 with ${fs.awards[3][3]} spins. ${mechanic(2)}`,
      `Level 3: Bonus on reel 3 only; one adds ${fs.retrigger[3].spins[2]} spin here, ${fs.retrigger[3].spins[1]} on level 2 and ${fs.retrigger[3].spins[0]} on level 1. ${mechanic(3)}`,
    ]),
    'Each level has its own spin counter. When a level runs out, play returns to the level below with the spins it had left, keeping the multiplier and sticky wilds.',
    `The most a round can pay is ${cfg.maxWin.toLocaleString('en')} times the bet; free spins end when it is reached.`,
  ]));

  if (cfg.buyBonus) {
    body.push(html('h3', '', 'Buy bonus'));
    body.push(list(cfg.buyBonus.map((o) => `${o.name} (${o.price} x bet): ${o.text}`)));
  }

  body.push(html('h3', '', 'Paylines'));
  const lines = html('div', 'line-grid');
  cfg.paylines.forEach((line, index) => {
    const box = html('div', 'line');
    const dots = html('div', 'line-dots');
    for (let row = 0; row < cfg.rows; row++) {
      for (let reel = 0; reel < cfg.reels; reel++) dots.append(html('i', line[reel] === row ? 'on' : ''));
    }
    box.append(dots, document.createTextNode(String(index + 1)));
    lines.append(box);
  });
  body.push(lines);

  el.infoBody.replaceChildren(...body);
  el.infoBody.scrollTop = 0;
  el.infoPanel.hidden = false;
}

// Buy bonus: three cards, priced at the current bet. Choosing one plays a spin that
// costs the price and starts the feature.
function openBuyPanel() {
  if (state.busy || state.auto || state.freeSpins) return;
  el.buyCards.replaceChildren(...state.config.buyBonus.map((option) => {
    const card = document.createElement('button');
    card.className = 'buy-card';
    card.dataset.level = Math.max(1, ...option.guarantee); // picks the card's background
    card.disabled = state.balance < option.price * currentBet();
    const part = (className, text) => {
      const div = document.createElement('div');
      div.className = className;
      div.textContent = text;
      return div;
    };
    const price = part('buy-card-price', money(option.price * currentBet()));
    const times = document.createElement('small');
    times.textContent = `${option.price} x bet`;
    price.append(times);
    card.append(part('buy-card-level', String(option.scatters || option.id)), part('buy-card-name', option.name), part('buy-card-text', option.text), price);
    card.addEventListener('click', () => {
      el.buyPanel.hidden = true;
      spin(false, option);
    });
    return card;
  }));
  el.buyPanel.hidden = false;
}

// Something unexpected broke while showing a result. Say so, put the reels back in
// order and carry on from what the server says the state is, so the game never
// just stops.
async function recover(err) {
  console.error(err);
  Sound.stopSpin();
  endAnticipation([...el.reels.querySelectorAll('.scatter-wait')]);
  clearHighlights();
  el.overlay.hidden = true;
  for (const reel of state.reels) {
    reel.boost = 1;
    reel.el.classList.remove('anticipating');
    if (reel.spinning) haltReel(reel);
  }
  setMessage(`Something went wrong: ${err.message}`);
  const session = await ensureSession().catch(() => null);
  if (session) {
    state.balance = session.balance;
    state.freeSpins = session.freeSpins;
    if (state.freeSpins) {
      state.persistent = state.freeSpins.multiplier;
      state.sticky = state.freeSpins.stickyWilds;
      state.lockedCash = state.freeSpins.lockedCash || [];
    }
  }
  renderMode();
  renderBonuses();
  renderHud();
}

// Autoplay: spins until the button is pressed again. It also stops when the balance
// no longer covers the bet or a spin fails.
function toggleAutoplay() {
  state.auto = !state.auto;
  if (state.auto) state.autoCount = 0;
  renderHud();
  if (state.auto && !state.autoRunning) runAutoplay();
}

async function runAutoplay() {
  state.autoRunning = true;
  try {
    while (state.auto) {
      // Whatever is going on (a spin, free spins) finishes first.
      if (state.busy) {
        await sleep(100);
        continue;
      }
      if (state.balance < currentBet()) {
        setMessage('Autoplay stopped: balance too low');
        break;
      }
      state.autoCount += 1;
      renderHud();
      if (!(await spin(true))) break;
      if (state.auto) await sleep(AUTO_GAP_MS);
    }
  } finally {
    state.auto = false;
    state.autoRunning = false;
    renderHud();
  }
}

// Picks up a feature that was in progress when the page was closed or reloaded.
async function resumeFreeSpins() {
  state.busy = true;
  el.win.textContent = money(state.freeSpins.totalWin);
  renderHud();
  try {
    await runFreeSpins();
  } catch (err) {
    await recover(err);
    if (state.freeSpins) await runFreeSpins().catch(recover);
  } finally {
    state.busy = false;
    renderHud();
  }
}

function changeBet(delta) {
  if (state.busy || state.freeSpins) return;
  const next = state.betIndex + delta;
  if (next < 0 || next >= state.config.bets.length) return;
  state.betIndex = next;
  renderHud();
}

async function init() {
  try {
    state.config = await api('/api/config');
    if (state.config.apiVersion !== API_VERSION) {
      throw new Error('the game server is running an older version. Stop it and start it again.');
    }
    state.betIndex = Math.max(0, state.config.bets.indexOf(state.config.defaultBet));
    const [session] = await Promise.all([ensureSession(), preloadImages()]);
    state.freeSpins = session.freeSpins;
    if (state.freeSpins) {
      state.betIndex = Math.max(0, state.config.bets.indexOf(state.freeSpins.bet));
      state.persistent = state.freeSpins.multiplier;
      state.sticky = state.freeSpins.stickyWilds;
      state.lockedCash = state.freeSpins.lockedCash || [];
    }
    buildReels();
    el.win.textContent = money(0);
    renderMode();
    renderHud();
  } catch (err) {
    setMessage(`Could not start: ${err.message}`);
    return;
  }

  el.spin.addEventListener('click', () => (fastStop ? requestFastStop() : spin()));
  el.auto.addEventListener('click', toggleAutoplay);
  el.turbo.addEventListener('click', () => {
    state.turbo = !state.turbo;
    localStorage.setItem(TURBO_KEY, state.turbo ? '1' : '0');
    renderHud();
  });
  el.buy.addEventListener('click', openBuyPanel);
  el.info.addEventListener('click', openInfoPanel);
  el.infoClose.addEventListener('click', () => { el.infoPanel.hidden = true; });
  el.infoPanel.addEventListener('click', (e) => { if (e.target === el.infoPanel) el.infoPanel.hidden = true; });
  el.buyClose.addEventListener('click', () => { el.buyPanel.hidden = true; });
  el.betDown.addEventListener('click', () => changeBet(-1));
  el.betUp.addEventListener('click', () => changeBet(1));
  const showMute = () => el.mute.setAttribute('aria-pressed', String(Sound.isMuted()));
  el.mute.addEventListener('click', () => {
    Sound.setMuted(!Sound.isMuted());
    showMute();
  });
  showMute();

  // Full screen, where the browser allows it (not on iPhone).
  const root = document.documentElement;
  const enter = root.requestFullscreen || root.webkitRequestFullscreen;
  const leave = document.exitFullscreen || document.webkitExitFullscreen;
  const isFull = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  if (enter && leave) {
    el.fullscreen.hidden = false;
    el.fullscreen.addEventListener('click', () => {
      const done = isFull() ? leave.call(document) : enter.call(root);
      if (done && done.catch) done.catch(() => {});
    });
    const showFull = () => el.fullscreen.setAttribute('aria-pressed', String(isFull()));
    document.addEventListener('fullscreenchange', showFull);
    document.addEventListener('webkitfullscreenchange', showFull);
  }

  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      if (fastStop) requestFastStop();
      else if (!state.auto) spin();
    }
    // Testing aid (server started with --cheats=1). Keys set up the next spin,
    // including the next automatic free spin, and can be combined:
    //   1-5  that many scatters        K  a guaranteed line win
    //   M    a win plus one multiplier symbol (press again for more)
    //   W    two wilds on the top row
    if (state.config.cheats) {
      const force = state.force || {};
      const key = e.key.toLowerCase();
      if (/^[1-5]$/.test(key)) force.scatters = Number(key);
      else if (key === 'k') force.win = true;
      else if (key === 'm') Object.assign(force, { win: true, cash: (force.cash || 0) + 1 });
      else if (key === 'w') force.wilds = 2;
      else return;
      state.force = force;
    }
  });

  setInterval(pollBalance, BALANCE_POLL_MS);
  if (state.freeSpins) resumeFreeSpins();
}

init();
