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
const ANTICIPATION_FREEZE_MS = 700; // free spins: the last reel, when an R on it would have something to lock
const ANTICIPATION_SPEED = 1.5; // a held-back reel spins this much faster
const AUTO_GAP_MS = 350; // pause between autoplay spins
const AUTO_DIALOG_MS = 2500; // during autoplay a click-to-continue dialog closes by itself after this
const WIN_CYCLE_MS = 1400; // how long each winning line and its amount are shown
const WIN_MULT_HOLD_MS = 500; // line win with the multiplier under it, before the count-up
const WIN_COUNT_MS = 1000; // count-up to the multiplied win, while the multiplier fades
const WIN_MULT_AFTER_MS = 600; // the multiplied win stays this long
const API_VERSION = 8; // what this page expects from the server (see server/index.js)
const SCATTER_SHOW_MS = 1300; // scatters pulse this long before an announcement
const OVERLAY_MS = 2200; // how long a timed announcement stays up
const CONTINUE_GUARD_MS = 400; // a "click to continue" dialog ignores input for this long
const SKIP_GUARD_MS = 200; // a timed dialog ignores input for this long, so one click skips one thing
const FREE_SPIN_GAP_MS = 600; // pause between automatic free spins
const GEM_SPIN_GAP_MS = 250; // pause between automatic free spins
const GEM_MESSAGE_MS = 1000; // how long the game waits on a level change message
const MULT_FLY_MS = 650; // a collected multiplier flying from its symbol to its lock box
const MODE_SWITCH_MS = 500; // the scene change to another level, during the spin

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
  silverBox: document.getElementById('silver-box'),
  silverValue: document.getElementById('silver-value'),
  goldBox: document.getElementById('gold-box'),
  goldValue: document.getElementById('gold-value'),
  mute: document.getElementById('mute'),
  fullscreen: document.getElementById('fullscreen'),
  info: document.getElementById('info'),
  infoPanel: document.getElementById('info-panel'),
  infoBody: document.getElementById('info-body'),
  infoClose: document.getElementById('info-close'),
};

const state = {
  auto: false, // autoplay is on
  autoBuy: null, // the buy bonus option autoplay buys on every round, or null for ordinary spins
  turbo: localStorage.getItem(TURBO_KEY) === '1', // every spin lands as if fast-stopped; anticipation stays
  autoCount: 0, // spins autoplay has started since it was switched on or free spins last started
  autoRunning: false,
  config: null,
  sessionId: null,
  balance: 0,
  betIndex: 0,
  busy: false, // a spin or a whole free spins feature is in progress
  // While the feature is being played: { level, remaining, counters, silver, gold,
  // totalWin, bet }. counters holds the spins left per level; the last entry is the
  // current level.
  freeSpins: null,
  // The two locks, as shown: { multiplier, wilds: [[reel, row]] }. Silver is held
  // while level 2 is open, gold (level 3) to the end of the feature.
  silver: { multiplier: 0, wilds: [] },
  gold: { multiplier: 0, wilds: [] },
  reels: [], // one object per reel, see createReel
  cells: [], // cells[reel][row] -> element currently showing in that position
  winRun: null,
  heldMode: null, // the mode still on screen while a level change waits for the next spin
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
const GEM_SYMBOLS = ['SILVER', 'DIAMOND', 'EMERALD']; // the scatters
const PER_LEVEL_SYMBOLS = [...LOW_SYMBOLS, ...GEM_SYMBOLS]; // drawn in a different look on each level
const FREE_SPIN_LEVELS = [1, 2, 3];
// Portraits in an octagonal frame. They are drawn larger than other symbols, see style.css.
const CHARACTER_SYMBOLS = ['AGENT', 'HACKER', 'ARCHITECT', 'SOLDIER', 'BOSS'];

// level 0 = base game.
function symbolSrc(symbol, level = 0) {
  const folder = level > 0 && PER_LEVEL_SYMBOLS.includes(symbol) ? `fs${level}/` : '';
  return `assets/symbols/${folder}${symbol.toLowerCase()}.png`;
}

// The level whose scene is showing. A level change is held back
// until the next spin is under way (state.heldMode), so this can trail the server.
function currentLevel() {
  if (state.heldMode) return state.heldMode === 'base' ? 0 : Number(state.heldMode.slice(2));
  return state.freeSpins ? state.freeSpins.level : 0;
}

const emptyLock = () => ({ multiplier: 0, wilds: [] });
const copyLock = (lock) => ({ multiplier: lock.multiplier, wilds: lock.wilds.slice() });
// Takes the locks from the server's free spins state (none once the feature is over).
function syncLocks(fs) {
  state.lockEpoch = (state.lockEpoch || 0) + 1; // flights still in the air no longer write
  state.silver = fs ? copyLock(fs.silver) : emptyLock();
  state.gold = fs ? copyLock(fs.gold) : emptyLock();
}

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
    ['assets/lock_silver.png', 'assets/lock_gold.png'],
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
    syncLocks(null);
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

// Collected multipliers: each value flies from its symbol to the lock box it goes
// into, and the box counts it in on arrival. Runs alongside the win animation.
const flying = { silver: 0, gold: 0 };
function flyMultipliers(multipliers, kind) {
  const box = el[`${kind}Box`];
  const epoch = state.lockEpoch;
  flying[kind] += multipliers.length;
  renderBonuses(); // the box shows, even at x0, so the numbers have somewhere to go
  const stage = el.stage.getBoundingClientRect();
  const centre = (node) => {
    const r = node.getBoundingClientRect();
    return [r.left + r.width / 2 - stage.left, r.top + r.height / 2 - stage.top];
  };
  const [toX, toY] = centre(box);
  multipliers.forEach((m, i) => {
    const [fromX, fromY] = centre(state.cells[m.reel][m.row]);
    const fly = document.createElement('div');
    fly.className = 'mult-fly';
    fly.dataset.lock = kind;
    fly.textContent = `x${m.value}`;
    fly.style.left = `${fromX}px`;
    fly.style.top = `${fromY}px`;
    el.stage.appendChild(fly);
    const move = fly.animate([
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      { transform: 'translate(-50%, -50%) scale(1.5)', opacity: 1, offset: 0.25 },
      { transform: `translate(calc(-50% + ${toX - fromX}px), calc(-50% + ${toY - fromY}px)) scale(0.8)`, opacity: 0.9 },
    ], { duration: MULT_FLY_MS, delay: i * 120, easing: 'ease-in', fill: 'both' });
    move.onfinish = () => {
      fly.remove();
      flying[kind] -= 1;
      if (epoch === state.lockEpoch) state[kind].multiplier += m.value;
      renderBonuses();
      box.classList.remove('bump');
      void box.offsetWidth; // restart the animation
      box.classList.add('bump');
    };
  });
}

// The two multiplier boxes and the frozen wilds. A frozen wild is marked on its cell
// with its lock (silver or gold), and also gets a copy pinned over the reel that shows
// while the reel spins underneath it.
function renderBonuses() {
  for (const kind of ['silver', 'gold']) {
    el[`${kind}Box`].hidden = state[kind].multiplier <= 0 && !flying[kind];
    el[`${kind}Value`].textContent = `x${state[kind].multiplier}`;
  }
  const lockOf = new Map();
  for (const kind of ['silver', 'gold']) for (const [reel, row] of state[kind].wilds) lockOf.set(`${reel},${row}`, kind);
  state.cells.forEach((column, reel) => {
    const reelEl = state.reels[reel].el;
    reelEl.querySelectorAll('.sticky-pin').forEach((pin) => pin.remove());
    // The spare cell above the window never carries a lock.
    const spare = state.reels[reel].cells[0];
    spare.classList.remove('sticky');
    delete spare.dataset.lock;
    column.forEach((cell, row) => {
      const kind = lockOf.get(`${reel},${row}`);
      if (kind && cell.dataset.symbol !== 'WILD') setSymbol(cell, 'WILD');
      cell.classList.toggle('sticky', Boolean(kind));
      if (kind) cell.dataset.lock = kind; else delete cell.dataset.lock;
      if (kind) {
        const pin = document.createElement('div');
        pin.className = 'sticky-pin';
        pin.dataset.lock = kind;
        pin.style.top = `${(row * 100) / state.config.rows}%`;
        pin.appendChild(document.createElement('img')).src = symbolSrc('WILD');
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
  // Auto buy buttons: the running one stops it; the others wait until it has stopped.
  for (const button of document.querySelectorAll('.auto-buy')) {
    const option = (state.config.buyBonus || []).find((o) => String(o.id) === button.dataset.buy);
    const running = Boolean(state.auto && state.autoBuy && option && state.autoBuy.id === option.id);
    button.hidden = !option;
    button.disabled = !option || (!running && locked);
    button.setAttribute('aria-pressed', String(running));
    button.textContent = running ? `Stop buy ${button.dataset.buy}` : `Auto buy ${button.dataset.buy}`;
  }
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
  renderBonuses(); // the cells changed rows while spinning: put the locks on the right ones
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
  renderBonuses();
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

// `wait` false only marks the scatters and returns at once (the message carries the
// pause).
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
// A short message in the middle of the reels that does not stop the game. Resolves after GEM_MESSAGE_MS or on a click; the message fades by itself.
function flashMessage(text) {
  el.flash.textContent = text;
  el.flash.hidden = false;
  el.flash.classList.remove('show');
  void el.flash.offsetWidth; // restart the animation
  el.flash.classList.add('show');
  return orSkip(sleep(GEM_MESSAGE_MS));
}

// What the R that opened a level did: "Level 2 · +3 spins · 2 wilds locked · x5 collected".
function openedText(opened) {
  const parts = [`Level ${opened.level}`, `+${opened.spins} ${opened.spins === 1 ? 'spin' : 'spins'}`];
  if (opened.wilds) parts.push(`${opened.wilds} ${opened.wilds === 1 ? 'wild' : 'wilds'} locked`);
  if (opened.multiplier) parts.push(`x${opened.multiplier} collected`);
  return parts.join(' · ');
}

// The scene of a new level is held back and comes in over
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
  useRevision(session.revision);
  return session;
}

function showPlayer(session) {
  if (session.player) state.player = session.player;
  if (el.player && state.player) el.player.textContent = `Player ${state.player}`;
}

// The server says which revision of the rules is live. When it is not the one the
// config was loaded for (the tuning screen pushed a change), the config is loaded again.
async function useRevision(revision) {
  if (!revision || !state.config || revision === state.config.revision || state.loadingConfig) return;
  state.loadingConfig = true;
  try {
    state.config = await api('/api/config');
  } catch (err) {
    // Keep the old config; the next answer from the server tries again.
  } finally {
    state.loadingConfig = false;
  }
}

// While nothing is being played, picks up a balance changed from the admin page.
async function pollBalance() {
  if (state.busy || state.auto || !state.sessionId) return;
  const session = await api('/api/session', { sessionId: state.sessionId, peek: true }).catch(() => null);
  if (!session || state.busy || state.auto || session.sessionId !== state.sessionId) return;
  showPlayer(session);
  useRevision(session.revision);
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

// Scatters needed in view to start free spins from the base game. In free spins a
// single R on the last reel opens the next level, so there is nothing to count.
function scattersToAdvance() {
  if (currentLevel() > 0) return 0;
  return Math.min(...Object.keys(state.config.freeSpins.awards).map(Number));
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

// Free spins, levels 1 and 2: the cells on the first four reels that an R landing on
// the last reel would lock - multipliers, and wilds that are not frozen yet.
function freezeTargets(result) {
  if (!result.wasFreeSpin || !state.config.freeSpins.opens[result.level]) return [];
  const frozen = new Set([...state.silver.wilds, ...state.gold.wilds].map(([reel, row]) => `${reel},${row}`));
  const cells = [];
  result.grid.slice(0, -1).forEach((column, reel) => column.forEach((symbol, row) => {
    const hit = symbol === state.config.multiplierSymbol || (symbol === 'WILD' && !frozen.has(`${reel},${row}`));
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
    useRevision(result.revision);
    // After a fast stop: a reel can only be given its result once it has started.
    await sleep(state.reels.length * REEL_START_GAP_MS - (performance.now() - started));
    // Anticipation: once enough scatters have landed that one more starts free spins
    // or the next level, every reel that can still bring it spins on for a while.
    // No anticipation on the spin that buys a feature: it is certain to trigger.
    const need = buy ? 0 : scattersToAdvance();
    const landedScatters = [];
    let targets = [];
    for (const reel of state.reels) {
      const column = result.grid[reel.index];
      if (need && landedScatters.length === need - 1 && canShowScatter(reel.index)) {
        await anticipate(reel, landedScatters);
      } else if (reel.index === state.reels.length - 1) {
        // Something to lock is in view, so the reel that can bring the R is held briefly.
        // Looked up only now: the cells of a reel are known once it has landed.
        targets = freezeTargets(result);
        if (targets.length) await anticipate(reel, targets, ANTICIPATION_FREEZE_MS);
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
    await sleep(GEM_SPIN_GAP_MS);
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

    // Wilds that were just frozen get their lock at once.
    if (result.locked) {
      state[result.locked].wilds.push(...result.newWilds);
      renderBonuses();
      for (const [reel, row] of result.newWilds) popCell(state.cells[reel][row], 'sticky-new');
    }

    if (result.collected && result.multipliers.length) flyMultipliers(result.multipliers, result.collected);

    if (result.totalWin > 0 && result.multiplier.applied > 1) {
      // Each line shows its own win counting up to the multiplied amount; the total
      // in the HUD follows once all lines have been shown.
      el.win.textContent = money(total - result.totalWin + result.baseWin);
      for (const m of result.multipliers) state.cells[m.reel][m.row].classList.add('mult-hit');
      await showWins(result.wins, result.multiplier.applied);
      el.win.textContent = money(total);
    } else {
      el.win.textContent = money(total);
      await showWins(result.wins);
    }

    if (feature && feature.type === 'end') {
      await sleep(FREE_SPIN_GAP_MS * 2);
      clearHighlights();
      state.freeSpins = null;
      renderMode(); // back to the base game first, so the summary uses its dialog and music
      await announce(feature.capped ? 'Max win' : 'Free spins complete', 'Total win', { ms: feature.capped ? 4500 : 3000, amount: money(feature.totalWin) });
      continue;
    }
    // No dialog between levels. The R shows what it did, the counters and the locks
    // update, and a change of level waits for the next spin to bring the new scene in.
    if (result.respins) {
      showScatters(result.scatters, false);
      flashMessage(`+${result.respins} ${result.respins === 1 ? 'spin' : 'spins'}`);
    }
    if (result.opened) {
      showScatters(result.scatters, false);
      flashMessage(openedText(result.opened));
    }
    if (result.freeSpins.level !== result.level) state.heldMode = `fs${result.level}`;
    state.freeSpins = result.freeSpins;
    syncLocks(result.freeSpins); // a level that ended takes its locks with it
    renderMode();
    if (result.opened) {
      bumpBanner();
      await orSkip(sleep(GEM_MESSAGE_MS));
      clearHighlights();
    } else if (feature && feature.type === 'levelDown') {
      flashMessage(`Back to level ${feature.level}`);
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
      await showScatters(result.scatters);
      clearHighlights();
      state.autoCount = 0; // the autoplay counter starts again with every feature
      state.freeSpins = result.freeSpins;
      syncLocks(result.freeSpins);
      el.win.textContent = money(0);
      renderMode(); // switch to level 1 first, so the announcement uses its dialog and music
      renderHud();
      await announce('Free spins', `${result.feature.awarded} spins`, { wait: true });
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
  special('WILD', 'Wild', 'Stands in for every symbol except the R symbols and the multiplier, and pays on its own line.');
  const fs = cfg.freeSpins;
  const spinsText = (n) => `${n} ${n === 1 ? 'spin' : 'spins'}`;
  const values = (lv) => `x${cfg.multiplierValues[lv][0]} to x${cfg.multiplierValues[lv][1]}`;
  special(cfg.scatter, 'Silver R', `Base game. Counts anywhere on the reels; ${Object.entries(fs.awards).map(([count, spins]) => `${count} give ${spins}`).join(', ')} free spins. Pays nothing itself.`);
  special(fs.opens[1], 'Diamond R', `Free spins level 1, reel 5 only. With at least one multiplier or newly landed wild on the board it opens level 2 with ${spinsText(fs.levelSpins[2])}.`);
  special(fs.opens[2], 'Emerald R', `Free spins level 2, reel 5 only. With at least one multiplier or newly landed wild on the board it opens level 3 with ${spinsText(fs.levelSpins[3])}.`);
  special(cfg.multiplierSymbol, 'Multiplier', `Free spins only: ${values(1)} on level 1, ${values(2)} on level 2, ${values(3)} on level 3. On a winning spin all multipliers in view and the collected ones are added together and multiply the win.`);
  body.push(specials);

  body.push(html('h3', '', 'Free spins'));
  body.push(list([
    'Level 1: wilds and multipliers count for the spin they land on.',
    'Level 2: every wild that lands is frozen in place (silver lock) and the multipliers of every winning spin are collected into the silver multiplier. Both last as long as level 2 is open.',
    'Level 3: plays with everything level 2 holds. Wilds that land are frozen with a gold lock and the multipliers of its winning spins go into the gold multiplier; both stay to the end of the feature, back on levels 2 and 1 as well.',
    'When an R opens the next level, the wilds on the board are frozen and the multipliers on the board are collected for level 2, win or no win.',
    'Each level has its own spin counter. When a level runs out, play returns to the level below with the spins it had left. Levels change without a dialog, while the next spin is under way.',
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
    card.dataset.level = option.id; // picks the card's background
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
    card.append(part('buy-card-level', String(option.scatters)), part('buy-card-name', option.name), part('buy-card-text', option.text), price);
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
    syncLocks(state.freeSpins);
  }
  renderMode();
  renderBonuses();
  renderHud();
}

// Autoplay: spins until the button is pressed again. It also stops when the balance
// no longer covers the bet or a spin fails. With `buy` (a buy bonus option) every
// round buys that bonus instead of spinning.
function toggleAutoplay(buy = null) {
  state.auto = !state.auto;
  state.autoBuy = state.auto ? buy : null;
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
      const buy = state.autoBuy;
      if (state.balance < (buy ? buy.price : 1) * currentBet()) {
        setMessage('Autoplay stopped: balance too low');
        break;
      }
      state.autoCount += 1;
      renderHud();
      if (!(await spin(true, buy))) break;
      if (state.auto) await sleep(AUTO_GAP_MS);
    }
  } finally {
    state.auto = false;
    state.autoBuy = null;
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
      syncLocks(state.freeSpins);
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
  el.auto.addEventListener('click', () => toggleAutoplay());
  for (const button of document.querySelectorAll('.auto-buy')) {
    button.addEventListener('click', () => {
      const option = (state.config.buyBonus || []).find((o) => String(o.id) === button.dataset.buy);
      if (state.auto) toggleAutoplay(); // stop
      else if (option && !state.busy && !state.freeSpins) toggleAutoplay(option);
    });
  }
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
    //   1-5  that many scatters (in free spins: the R that opens the next level)
    //   K    a guaranteed line win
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
