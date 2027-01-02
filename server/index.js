'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const config = require('./game/config');
const engine = require('./game/engine');
const freeSpins = require('./game/freeSpins');
const tuning = require('./tuning');

// Testing aid, off unless the server is started with --cheats=1 (or the environment
// variable CHEATS=1): a spin request may then carry `force`, see forcedGrid below.
const CHEATS = process.argv.includes('--cheats=1') || process.env.CHEATS === '1';

const API_VERSION = 8; // keep in step with API_VERSION in public/main.js

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
// Browser libraries installed through npm are served from /vendor.
app.use('/vendor/howler', express.static(path.join(__dirname, '..', 'node_modules', 'howler', 'dist')));
for (const font of ['montserrat', 'manrope']) {
  app.use(`/vendor/fonts/${font}`, express.static(path.join(__dirname, '..', 'node_modules', '@fontsource', font)));
}

// Prototype wallet: players, their balances and free spins state live in memory and
// reset when the server restarts. Every browser tab is its own player.
const sessions = new Map();
let players = 0;

function createSession() {
  const id = crypto.randomUUID();
  const now = Date.now();
  const session = {
    id,
    player: `P${++players}`, // short name shown in the game and on the admin page
    balance: config.START_BALANCE,
    freeSpins: null,
    createdAt: now,
    lastSeen: now,
    // Figures for the admin page; money in cents.
    stats: { rounds: 0, freeSpinsWon: 0, bought: 0, freeSpinsPlayed: 0, bet: 0, won: 0, toppedUp: 0 },
  };
  sessions.set(id, session);
  return session;
}

function startRound(session, cost) {
  session.balance -= cost;
  session.stats.rounds += 1;
  session.stats.bet += cost;
  session.lastSeen = Date.now();
}

function pay(session, amount) {
  session.balance += amount;
  session.stats.won += amount;
}

// Buy bonus options with their texts, which follow the spins in force.
const buyBonus = () => config.BUY_BONUS.map((option) => ({
  ...option,
  name: `${option.scatters} scatters`,
  text: `Starts free spins with ${freeSpins.spinsFor(option.scatters)} spins.`,
}));

app.get('/api/config', (req, res) => {
  res.json({
    reels: config.REELS,
    rows: config.ROWS,
    symbols: config.SYMBOLS,
    paytable: config.PAYTABLE,
    paylines: config.PAYLINES,
    bets: config.BETS,
    defaultBet: config.DEFAULT_BET,
    scatter: config.SCATTER,
    scatters: config.SCATTERS, // every symbol that acts as a scatter
    multiplierSymbol: config.MULTIPLIER,
    multiplierValues: Object.fromEntries(Object.entries(config.MULTIPLIER_VALUES).map(([level, values]) =>
      [level, [values[0][0], values[values.length - 1][0]]])), // per level: smallest and largest
    freeSpins: config.FREE_SPINS,
    maxWin: config.MAX_WIN,
    buyBonus: buyBonus(),
    // Raised whenever the client needs something new from the server, so that a page
    // talking to a server that was not restarted says so instead of misbehaving.
    apiVersion: API_VERSION,
    // Per mode, which reels carry a scatter (the client uses it for anticipation).
    scatterReels: Object.fromEntries(config.MODES.map((mode, i) =>
      [mode, config.PAYLINES[0].map((_, reel) => (i
        ? reel === config.REELS - 1 && config.fsReels(i).some((set) => set.chance > 0 && set.rChance > 0)
        : config.baseReels().some((set) => set.chance > 0 && set.strips[reel].some((symbol) => config.SCATTERS.includes(symbol)))))])),
    cheats: CHEATS,
    // Goes up when the tuning screen changes the rules, so open games fetch them again.
    revision: tuning.revision(),
  });
});

// Resumes the given session if the server still knows it, otherwise starts a new one.
app.post('/api/session', (req, res) => {
  const existing = sessions.get(req.body && req.body.sessionId);
  const session = existing || createSession();
  // `peek` only reads the state (the game polls it to show a top-up).
  if (!(req.body && req.body.peek)) session.lastSeen = Date.now();
  res.json({
    sessionId: session.id,
    player: session.player,
    balance: session.balance,
    freeSpins: publicFreeSpins(session.freeSpins),
    revision: tuning.revision(),
  });
});

// ---- Admin (prototype: no login) -------------------------------------------------

function adminState() {
  const rows = [...sessions.values()].map((s) => ({
    id: s.id,
    player: s.player,
    balance: s.balance,
    rounds: s.stats.rounds,
    freeSpinsWon: s.stats.freeSpinsWon,
    bought: s.stats.bought,
    freeSpinsPlayed: s.stats.freeSpinsPlayed,
    bet: s.stats.bet,
    won: s.stats.won,
    rtp: s.stats.bet ? s.stats.won / s.stats.bet : null,
    toppedUp: s.stats.toppedUp,
    level: freeSpins.currentLevel(s.freeSpins), // 0 = base game
    createdAt: s.createdAt,
    lastSeen: s.lastSeen,
  }));
  return { now: Date.now(), startBalance: config.START_BALANCE, sessions: rows };
}

app.get('/api/admin/state', (req, res) => res.json(adminState()));

// Adds `amount` cents to a player's balance (negative takes away, not below zero).
app.post('/api/admin/topup', (req, res) => {
  const { sessionId, amount } = req.body || {};
  const session = sessions.get(sessionId);
  if (!session) return res.status(404).json({ error: 'Unknown player' });
  if (!Number.isInteger(amount) || amount === 0) return res.status(400).json({ error: 'Amount must be a whole number of cents, not zero' });
  const change = Math.max(amount, -session.balance);
  session.balance += change;
  session.stats.toppedUp += change;
  res.json(adminState());
});

// Tuning screen: parameters on the left, simulated stats on the right.

app.get('/api/tune/state', (req, res) => res.json({
  live: tuning.liveParams(),
  saved: tuning.listSaved(),
  symbols: Object.fromEntries(Object.keys(config.PAYTABLE).map((s) => [s, (config.SYMBOLS[s] || {}).name || s])),
  reelSymbols: Object.fromEntries(tuning.BASE_SYMBOLS.map((s) => [s, (config.SYMBOLS[s] || {}).name || s])),
  fsSymbols: Object.fromEntries(tuning.FS_SYMBOLS.map((s) => [s, (config.SYMBOLS[s] || {}).name || s])),
  multiplierValues: tuning.MULTIPLIER_ROWS, // the values the multiplier weights table lists
  machine: tuning.machine(), // cores and the simulation sizes on offer
}));

app.post('/api/tune/simulate', async (req, res) => {
  const params = tuning.cleanParams(req.body);
  if (!params) return res.status(400).json({ error: 'These parameters are not valid.' });
  try {
    // `sim` may hold { cores, baseSpins }: how many processes to run and the sample size.
    return res.json(await tuning.simulate(params, req.body.sim));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/tune/save', (req, res) => {
  const params = tuning.cleanParams(req.body && req.body.params);
  const name = tuning.cleanName(req.body && req.body.name);
  if (!params || !name) return res.status(400).json({ error: 'A name and valid parameters are needed.' });
  tuning.save(name, params);
  return res.json({ name, saved: tuning.listSaved() });
});

app.get('/api/tune/load', (req, res) => {
  const params = tuning.load(tuning.cleanName(req.query.name));
  if (!params) return res.status(404).json({ error: 'No such saved set.' });
  return res.json(params);
});

app.post('/api/tune/push', (req, res) => {
  const params = tuning.cleanParams(req.body);
  if (!params) return res.status(400).json({ error: 'These parameters are not valid.' });
  if ([...sessions.values()].some((s) => s.freeSpins)) {
    return res.status(409).json({ error: 'A player is in free spins. Push again when the feature is over.' });
  }
  tuning.push(params);
  return res.json({ live: tuning.liveParams() });
});

app.get('/tune', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'tune.html')));

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'admin.html')));

// What the client gets: the state plus the current level and its counter for convenience.
function publicFreeSpins(state) {
  return state && {
    level: freeSpins.currentLevel(state),
    remaining: state.counters[state.counters.length - 1],
    counters: state.counters,
    silver: state.silver, // { multiplier, wilds }: held while level 2 is open
    gold: state.gold, // { multiplier, wilds }: held to the end of the feature
    totalWin: state.totalWin,
    bet: state.bet,
  };
}

// Cheats. `force` may hold:
//   scatters: n  base game: n scatters on random reels. Free spins: any number puts
//                the R on reel 5 (it opens the next level; on level 3 it adds a spin).
//   win: true    three kings on the bottom row (a guaranteed line win)
//   cash: n      n multiplier symbols on the top row, from the right
//   wilds: n     n wilds on the top row, from the left
// Returns a function that rewrites the grid in place. `frozen` are the frozen wild
// positions; the R is kept off them, since a frozen wild would cover it.
function forcedGrid(force, level, frozen = []) {
  const pick = (n) => Math.floor(Math.random() * n);
  const freeRow = (reel) => {
    const rows = [...Array(config.ROWS).keys()];
    const free = rows.filter((row) => !frozen.some(([r, w]) => r === reel && w === row));
    const from = free.length ? free : rows;
    return from[pick(from.length)];
  };
  return (grid) => {
    if (force.win) for (let reel = 0; reel < 3; reel++) grid[reel][2] = 'K';
    for (let i = 0; i < Math.min(force.cash || 0, config.REELS - 1); i++) grid[config.REELS - 2 - i][0] = config.MULTIPLIER;
    for (let i = 0; i < Math.min(force.wilds || 0, config.REELS); i++) grid[i][0] = config.WILD;
    if (!Number.isInteger(force.scatters)) return;
    grid.forEach((column) => column.forEach((s, row) => { if (config.SCATTERS.includes(s)) column[row] = 'J'; }));
    if (level > 0) {
      const opener = config.FREE_SPINS.opens[level] || (config.FREE_SPINS.respin.level === level ? config.FREE_SPINS.respin.symbol : null);
      const reel = config.REELS - 1;
      if (opener) grid[reel][freeRow(reel)] = opener;
      return;
    }
    const reels = [...Array(config.REELS).keys()];
    const count = Math.min(Math.max(force.scatters, 0), reels.length);
    for (let i = 0; i < count; i++) {
      const [reel] = reels.splice(pick(reels.length), 1);
      grid[reel][pick(config.ROWS)] = config.SCATTER;
    }
  };
}

app.post('/api/spin', (req, res) => {
  const body = req.body || {};
  const session = sessions.get(body.sessionId);
  if (!session) return res.status(404).json({ error: 'Unknown session' });

  const level = freeSpins.currentLevel(session.freeSpins);
  const force = CHEATS && body.force && typeof body.force === 'object' ? body.force : null;
  const frozen = session.freeSpins ? [...session.freeSpins.silver.wilds, ...session.freeSpins.gold.wilds] : [];
  const tweak = force ? forcedGrid(force, level, frozen) : null;

  // A free spin costs nothing and always plays at the bet that triggered the feature.
  if (session.freeSpins) {
    const bet = session.freeSpins.bet;
    const spin = freeSpins.playFreeSpin(session.freeSpins, undefined, tweak);
    pay(session, spin.totalWin);
    session.stats.freeSpinsPlayed += 1;
    session.lastSeen = Date.now();
    session.freeSpins = spin.freeSpins;
    return res.json({
      grid: spin.grid,
      wins: spin.wins, // line payouts before the multiplier
      baseWin: spin.baseWin,
      totalWin: spin.totalWin, // after the multiplier
      scatters: spin.scatters,
      multipliers: spin.multipliers,
      multiplier: spin.multiplier,
      newWilds: spin.newWilds,
      locked: spin.locked, // 'silver' | 'gold' | null: the lock the new wilds went into
      opened: spin.opened, // the R that opened the next level, or null
      respins: spin.respins, // spins the R added to level 3
      collected: spin.collected, // 'silver' | 'gold' | null: the lock this spin's multipliers went into
      bet,
      balance: session.balance,
      wasFreeSpin: true,
      level: spin.level, // level this spin was played on
      feature: spin.feature, // levelUp | levelDown | end, or null
      freeSpins: publicFreeSpins(session.freeSpins), // state after this spin, null once over
      revision: tuning.revision(),
    });
  }

  const bet = body.bet;
  if (!config.BETS.includes(bet)) return res.status(400).json({ error: 'Invalid bet' });

  // A paid spin: either a buy bonus (costs the option's price and lands exactly the
  // scatters bought) or an ordinary spin, on a base reel set drawn by weight; that
  // choice does not depend on earlier spins.
  const option = body.buy === undefined ? null : config.BUY_BONUS.find((o) => o.id === body.buy);
  if (body.buy !== undefined && !option) return res.status(400).json({ error: 'Unknown buy bonus option' });
  const cost = option ? option.price * bet : bet;
  if (session.balance < cost) return res.status(400).json({ error: 'Insufficient balance' });
  startRound(session, cost);

  let round;
  if (option) {
    session.stats.bought += 1;
    round = freeSpins.triggerRound(bet, undefined, option.scatters);
  } else {
    round = engine.playRound(bet, undefined, config.drawBaseReels().strips, tweak);
  }
  pay(session, round.totalWin);
  const outcome = freeSpins.afterBaseSpin(round.scatters.count, bet, round.totalWin);
  session.freeSpins = outcome.freeSpins;
  if (outcome.freeSpins && !option) session.stats.freeSpinsWon += 1;

  return res.json({
    grid: round.grid,
    wins: round.wins,
    baseWin: round.totalWin,
    totalWin: round.totalWin,
    scatters: round.scatters,
    multipliers: [],
    newWilds: [],
    bet,
    balance: session.balance,
    wasFreeSpin: false,
    level: 0,
    ...(option ? { bought: option.id } : {}),
    feature: outcome.feature, // trigger, or null
    freeSpins: publicFreeSpins(session.freeSpins),
    revision: tuning.revision(),
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Reelception prototype running at http://localhost:${PORT}`);
  console.log(`Admin page at http://localhost:${PORT}/admin`);
  if (CHEATS) console.log('Cheats are ON: keys 1-5 force that many scatters on the next spin.');
});
