'use strict';

// The client only renders. Outcomes, wins, balance and free spins state all come
// from the server.

const SESSION_KEY = 'reelception.sessionId';
const MIN_SPIN_MS = 700; // reels keep spinning at least this long
const REEL_START_GAP_MS = 70; // delay between each reel starting
const REEL_STOP_GAP_MS = 200; // delay between each reel stopping
const REEL_SPEED = 26; // symbols per second while spinning
const REEL_LAND_MS = 260; // settle animation when a reel stops
const WIN_CYCLE_MS = 1400; // how long each winning line and its amount are shown
const WIN_MULT_HOLD_MS = 500; // line win with the multiplier under it, before the count-up
const WIN_COUNT_MS = 1000; // count-up to the multiplied win, while the multiplier fades
const WIN_MULT_AFTER_MS = 600; // the multiplied win stays this long
const SCATTER_SHOW_MS = 1300; // scatters pulse this long before an announcement
const OVERLAY_MS = 2200; // how long a timed announcement stays up
const CONTINUE_GUARD_MS = 400; // a "click to continue" dialog ignores input for this long
const FREE_SPIN_GAP_MS = 600; // pause between automatic free spins

const el = {
  stage: document.getElementById('stage'),
  reels: document.getElementById('reels'),
  message: document.getElementById('message'),
  balance: document.getElementById('balance'),
  bet: document.getElementById('bet'),
  win: document.getElementById('win'),
  spin: document.getElementById('spin'),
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
};

const state = {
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
  reels: [], // one object per reel, see createReel
  cells: [], // cells[reel][row] -> element currently showing in that position
  winRun: null,
  force: null, // testing aid, only sent when the server allows cheats
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
const FREE_SPIN_LEVELS = [1, 2, 3];
// Portraits in an octagonal frame. They are drawn larger than other symbols, see style.css.
const CHARACTER_SYMBOLS = ['AGENT', 'HACKER', 'ARCHITECT', 'SOLDIER', 'BOSS'];

// level 0 = base game.
function symbolSrc(symbol, level = 0) {
  const folder = level > 0 && LOW_SYMBOLS.includes(symbol) ? `fs${level}/` : '';
  return `assets/symbols/${folder}${symbol.toLowerCase()}.png`;
}

function currentLevel() {
  return state.freeSpins ? state.freeSpins.level : 0;
}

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
    FREE_SPIN_LEVELS.flatMap((level) => LOW_SYMBOLS.map((symbol) => symbolSrc(symbol, level))),
    ['base_game', 'freespins_lvl1', 'freespins_lvl2', 'freespins_lvl3'].map((n) => `assets/${n}.jpg`),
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
  const mode = fs ? `fs${fs.level}` : 'base';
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
      const isSticky = locked.has(`${reel},${row}`);
      if (isSticky && cell.dataset.symbol !== 'WILD') setSymbol(cell, 'WILD');
      cell.classList.toggle('sticky', isSticky);
      if (isSticky) {
        const pin = document.createElement('div');
        pin.className = 'sticky-pin';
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
  const locked = state.busy || Boolean(state.freeSpins);
  el.betDown.disabled = locked || state.betIndex === 0;
  el.betUp.disabled = locked || state.betIndex === state.config.bets.length - 1;
  el.spin.disabled = locked || state.balance < currentBet();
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
    reel.offset += REEL_SPEED * dt;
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
      const special = column.some((symbol) => symbol === state.config.scatter || symbol === state.config.multiplierSymbol);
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
// promise resolves once every line has been shown once.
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
  return firstPass;
}

async function showScatters(scatters) {
  clearHighlights();
  el.reels.classList.add('showing-win'); // dims everything that is not a scatter
  for (const [reel, row] of scatters.positions) state.cells[reel][row].classList.add('scatter-hit');
  await sleep(SCATTER_SHOW_MS);
}

// Resolves on the next click on the game or press of space / enter.
function waitForContinue() {
  return new Promise((resolve) => {
    const onPointer = (e) => {
      if (e.target !== el.mute) done();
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
  });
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
  el.overlayHint.hidden = !wait;
  el.overlay.hidden = false;
  if (wait) {
    await sleep(CONTINUE_GUARD_MS);
    await waitForContinue();
    el.overlay.hidden = true;
    return;
  }
  await sleep(ms);
  el.overlay.hidden = true;
}

// Plays a one-off CSS animation on a cell.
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
  const saved = localStorage.getItem(SESSION_KEY);
  const session = await api('/api/session', { sessionId: saved });
  state.sessionId = session.sessionId;
  state.balance = session.balance;
  localStorage.setItem(SESSION_KEY, session.sessionId);
  return session;
}

async function requestSpin() {
  const body = () => {
    const b = { sessionId: state.sessionId, bet: currentBet() };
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

// Spins the reels once and lands the server's result. Returns the result, or null if
// the request failed. Works for paid spins and free spins alike.
async function playSpin() {
  clearHighlights();
  setMessage('');
  if (state.freeSpins) {
    state.freeSpins.remaining -= 1;
    state.freeSpins.counters[state.freeSpins.counters.length - 1] -= 1;
    renderMode();
  } else {
    el.win.textContent = money(0);
    state.balance -= currentBet(); // shown immediately; server balance is authoritative
  }
  renderHud();

  Sound.play('reelStart');
  Sound.startSpin();
  state.reels.forEach((reel, i) => setTimeout(() => startReel(reel), i * REEL_START_GAP_MS));

  try {
    const [result] = await Promise.all([requestSpin(), sleep(MIN_SPIN_MS)]);
    for (const reel of state.reels) {
      const values = {};
      for (const m of result.multipliers) if (m.reel === reel.index) values[m.row] = m.value;
      await stopReel(reel, result.grid[reel.index], values);
      if (reel.index === state.reels.length - 1) Sound.stopSpin();
      else await sleep(REEL_STOP_GAP_MS);
    }
    await sleep(REEL_LAND_MS); // let the last reel settle before anything is shown on it
    state.balance = result.balance;
    renderHud();
    return result;
  } catch (err) {
    Sound.stopSpin();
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
    await sleep(FREE_SPIN_GAP_MS);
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

    if (feature && feature.type === 'retrigger') {
      await showScatters(result.scatters);
      state.freeSpins = result.freeSpins;
      renderMode();
      bumpBanner();
      await announce(`+${feature.awarded} free spins`, '', { ms: 1300 });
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
      await announce('Free spins complete', 'Total win', { ms: 3000, amount: money(feature.totalWin) });
    } else {
      state.freeSpins = result.freeSpins;
      renderMode();
    }
  }
}

// A paid spin, plus the whole free spins feature if it triggers one.
async function spin() {
  if (state.busy || state.freeSpins || state.balance < currentBet()) return;
  state.busy = true;
  try {
    const result = await playSpin();
    if (!result) return;
    el.win.textContent = money(result.totalWin);
    const shown = showWins(result.wins);

    if (result.feature && result.feature.type === 'trigger') {
      await shown;
      await showScatters(result.scatters);
      clearHighlights();
      state.freeSpins = result.freeSpins;
      state.persistent = 0;
      state.sticky = [];
      el.win.textContent = money(0);
      renderMode(); // switch to level 1 first, so the announcement uses its dialog and music
      renderHud();
      await announce('Free spins', `${result.feature.awarded} spins`, { wait: true });
      await runFreeSpins();
    }
  } finally {
    state.busy = false;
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
    state.betIndex = Math.max(0, state.config.bets.indexOf(state.config.defaultBet));
    const [session] = await Promise.all([ensureSession(), preloadImages()]);
    state.freeSpins = session.freeSpins;
    if (state.freeSpins) {
      state.betIndex = Math.max(0, state.config.bets.indexOf(state.freeSpins.bet));
      state.persistent = state.freeSpins.multiplier;
      state.sticky = state.freeSpins.stickyWilds;
    }
    buildReels();
    el.win.textContent = money(0);
    renderMode();
    renderHud();
  } catch (err) {
    setMessage(`Could not start: ${err.message}`);
    return;
  }

  el.spin.addEventListener('click', spin);
  el.betDown.addEventListener('click', () => changeBet(-1));
  el.betUp.addEventListener('click', () => changeBet(1));
  const showMute = () => el.mute.setAttribute('aria-pressed', String(Sound.isMuted()));
  el.mute.addEventListener('click', () => {
    Sound.setMuted(!Sound.isMuted());
    showMute();
  });
  showMute();
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      spin();
    }
    // Testing aid (server started with --cheats=1). Keys set up the next spin,
    // including the next automatic free spin, and can be combined:
    //   2-5  that many scatters        K  a guaranteed line win
    //   M    a win plus one multiplier symbol (press again for more)
    //   W    two wilds on the top row
    if (state.config.cheats) {
      const force = state.force || {};
      const key = e.key.toLowerCase();
      if (/^[2-5]$/.test(key)) force.scatters = Number(key);
      else if (key === 'k') force.win = true;
      else if (key === 'm') Object.assign(force, { win: true, cash: (force.cash || 0) + 1 });
      else if (key === 'w') force.wilds = 2;
      else return;
      state.force = force;
    }
  });

  if (state.freeSpins) resumeFreeSpins();
}

init();
