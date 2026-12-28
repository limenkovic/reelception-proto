'use strict';

// The client only renders. Outcomes, wins and balance all come from the server.

const SESSION_KEY = 'reelception.sessionId';
const MIN_SPIN_MS = 500; // reels keep spinning at least this long
const REEL_STOP_GAP_MS = 220; // delay between each reel stopping
const WIN_CYCLE_MS = 1400; // how long each winning line is shown

const el = {
  reels: document.getElementById('reels'),
  message: document.getElementById('message'),
  balance: document.getElementById('balance'),
  bet: document.getElementById('bet'),
  win: document.getElementById('win'),
  spin: document.getElementById('spin'),
  betDown: document.getElementById('bet-down'),
  betUp: document.getElementById('bet-up'),
  paytable: document.getElementById('paytable'),
};

const state = {
  config: null,
  sessionId: null,
  balance: 0,
  betIndex: 0,
  spinning: false,
  cells: [], // cells[reel][row] -> element
  winTimer: null,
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

function glyph(symbol) {
  return state.config.symbols[symbol].glyph;
}

function randomSymbol() {
  const keys = Object.keys(state.config.symbols);
  return keys[Math.floor(Math.random() * keys.length)];
}

function currentBet() {
  return state.config.bets[state.betIndex];
}

function setMessage(text, isError = false) {
  el.message.textContent = text || '\u00a0';
  el.message.classList.toggle('error', isError);
}

function renderHud() {
  el.balance.textContent = state.balance.toLocaleString();
  el.bet.textContent = currentBet().toLocaleString();
  el.betDown.disabled = state.spinning || state.betIndex === 0;
  el.betUp.disabled = state.spinning || state.betIndex === state.config.bets.length - 1;
  el.spin.disabled = state.spinning || state.balance < currentBet();
}

function buildReels() {
  el.reels.innerHTML = '';
  state.cells = [];
  for (let reel = 0; reel < state.config.reels; reel++) {
    const reelEl = document.createElement('div');
    reelEl.className = 'reel';
    const column = [];
    for (let row = 0; row < state.config.rows; row++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.textContent = glyph(randomSymbol());
      reelEl.appendChild(cell);
      column.push(cell);
    }
    el.reels.appendChild(reelEl);
    state.cells.push(column);
  }
}

function buildPaytable() {
  const rows = Object.entries(state.config.paytable)
    .sort((a, b) => b[1][5] - a[1][5])
    .map(([symbol, pays]) =>
      `<tr><td>${glyph(symbol)} ${state.config.symbols[symbol].name}</td>` +
      `<td>${pays[3]}</td><td>${pays[4]}</td><td>${pays[5]}</td></tr>`)
    .join('');
  el.paytable.innerHTML = `<tr><th>Symbol</th><th>×3</th><th>×4</th><th>×5</th></tr>${rows}`;
}

function clearWins() {
  clearInterval(state.winTimer);
  state.winTimer = null;
  for (const column of state.cells) {
    for (const cell of column) cell.classList.remove('win');
  }
}

function highlight(win) {
  for (const column of state.cells) {
    for (const cell of column) cell.classList.remove('win');
  }
  for (const [reel, row] of win.positions) state.cells[reel][row].classList.add('win');
}

// Cycles through winning lines until the next spin.
function showWins(wins) {
  if (wins.length === 0) return;
  let i = 0;
  highlight(wins[0]);
  if (wins.length > 1) {
    state.winTimer = setInterval(() => {
      i = (i + 1) % wins.length;
      highlight(wins[i]);
    }, WIN_CYCLE_MS);
  }
}

function startReelBlur(reel) {
  const reelEl = el.reels.children[reel];
  reelEl.classList.add('spinning');
  return setInterval(() => {
    for (const cell of state.cells[reel]) cell.textContent = glyph(randomSymbol());
  }, 70);
}

function stopReel(reel, timer, column) {
  clearInterval(timer);
  el.reels.children[reel].classList.remove('spinning');
  column.forEach((symbol, row) => {
    state.cells[reel][row].textContent = glyph(symbol);
  });
}

async function ensureSession() {
  const saved = localStorage.getItem(SESSION_KEY);
  const session = await api('/api/session', { sessionId: saved });
  state.sessionId = session.sessionId;
  state.balance = session.balance;
  localStorage.setItem(SESSION_KEY, session.sessionId);
}

async function requestSpin() {
  try {
    return await api('/api/spin', { sessionId: state.sessionId, bet: currentBet() });
  } catch (err) {
    // Server restarted and forgot the session: start a fresh one and retry once.
    if (err.status !== 404) throw err;
    await ensureSession();
    return api('/api/spin', { sessionId: state.sessionId, bet: currentBet() });
  }
}

async function spin() {
  if (state.spinning || state.balance < currentBet()) return;
  state.spinning = true;
  clearWins();
  setMessage('');
  el.win.textContent = '0';
  state.balance -= currentBet(); // shown immediately; server balance is authoritative
  renderHud();

  const timers = state.cells.map((_, reel) => startReelBlur(reel));

  try {
    const [result] = await Promise.all([requestSpin(), sleep(MIN_SPIN_MS)]);

    for (let reel = 0; reel < timers.length; reel++) {
      stopReel(reel, timers[reel], result.grid[reel]);
      await sleep(REEL_STOP_GAP_MS);
    }

    state.balance = result.balance;
    el.win.textContent = result.totalWin.toLocaleString();
    if (result.totalWin > 0) {
      const lines = result.wins.length;
      setMessage(`Win ${result.totalWin.toLocaleString()} on ${lines} line${lines > 1 ? 's' : ''}!`);
      showWins(result.wins);
    }
  } catch (err) {
    timers.forEach((timer, reel) => {
      clearInterval(timer);
      el.reels.children[reel].classList.remove('spinning');
    });
    setMessage(err.message, true);
    // Re-read the real balance, since the optimistic deduction may not have happened.
    await ensureSession().catch(() => {});
  } finally {
    state.spinning = false;
    renderHud();
  }
}

function changeBet(delta) {
  if (state.spinning) return;
  const next = state.betIndex + delta;
  if (next < 0 || next >= state.config.bets.length) return;
  state.betIndex = next;
  renderHud();
}

async function init() {
  try {
    state.config = await api('/api/config');
    state.betIndex = Math.max(0, state.config.bets.indexOf(state.config.defaultBet));
    await ensureSession();
    buildReels();
    buildPaytable();
    renderHud();
  } catch (err) {
    setMessage(`Could not start: ${err.message}`, true);
    return;
  }

  el.spin.addEventListener('click', spin);
  el.betDown.addEventListener('click', () => changeBet(-1));
  el.betUp.addEventListener('click', () => changeBet(1));
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat) return;
    e.preventDefault();
    spin();
  });
}

init();
