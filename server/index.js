'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const config = require('./game/config');
const engine = require('./game/engine');
const freeSpins = require('./game/freeSpins');
const mathVersions = require('./game/mathVersions');

// Testing aid, off unless the server is started with --cheats=1 (or the environment
// variable CHEATS=1): a spin request may then carry `force`, see forcedGrid below.
const CHEATS = process.argv.includes('--cheats=1') || process.env.CHEATS === '1';

const API_VERSION = 6; // keep in step with API_VERSION in public/main.js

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
    mathVersion: mathVersions.current().id, // version of the round last started
    createdAt: now,
    lastSeen: now,
    // Figures for the admin page; money in cents.
    stats: { rounds: 0, freeSpinsWon: 0, bought: 0, freeSpinsPlayed: 0, bet: 0, won: 0, toppedUp: 0 },
  };
  sessions.set(id, session);
  return session;
}

// A paid round starts: it is played on the math version current right now.
function startRound(session, cost) {
  session.mathVersion = mathVersions.current().id;
  session.balance -= cost;
  session.stats.rounds += 1;
  session.stats.bet += cost;
  session.lastSeen = Date.now();
}

function pay(session, amount) {
  session.balance += amount;
  session.stats.won += amount;
}

// The version a player is on: that of the feature in progress, else the current one.
function publicMath(session) {
  const inFeature = session && session.freeSpins && mathVersions.get(session.freeSpins.math);
  const { id, name } = inFeature || mathVersions.current();
  return { id, name, rev: mathVersions.revision(id) };
}

// `?math=id` gives the config as that math version plays it (default: the current one).
app.get('/api/config', (req, res) => {
  const version = mathVersions.get(req.query.math) || mathVersions.current();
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
    freeSpins: mathVersions.freeSpinsConfig(version.id),
    maxWin: config.MAX_WIN,
    buyBonus: mathVersions.buyBonus(version.id),
    // Raised whenever the client needs something new from the server, so that a page
    // talking to a server that was not restarted says so instead of misbehaving.
    apiVersion: API_VERSION,
    // Per mode, which reels carry a scatter (the client uses it for anticipation).
    scatterReels: Object.fromEntries(config.MODES.map((mode) =>
      [mode, mathVersions.stripsFor(version.id, config.MODES.indexOf(mode)).map((strip) => strip.some((symbol) => config.SCATTERS.includes(symbol)))])),
    cheats: CHEATS,
    math: { id: version.id, name: version.name, rev: mathVersions.revision(version.id) },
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
    math: publicMath(session),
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
    mathVersion: s.mathVersion,
    createdAt: s.createdAt,
    lastSeen: s.lastSeen,
  }));
  return { now: Date.now(), startBalance: config.START_BALANCE, sessions: rows, math: { current: mathVersions.current().id, versions: mathVersions.list() } };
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

// Switches the math version used for every round started from now on.
app.post('/api/admin/math', (req, res) => {
  if (!mathVersions.select(req.body && req.body.id)) return res.status(400).json({ error: 'Unknown math version' });
  res.json(adminState());
});

// Tuning screen: parameters on the left, simulated stats on the right.
const tuning = require('./tuning');

app.get('/api/tune/state', (req, res) => res.json({
  live: tuning.liveParams(),
  saved: tuning.listSaved(),
  versions: mathVersions.list(),
  symbols: Object.fromEntries(Object.keys(config.PAYTABLE).map((s) => [s, (config.SYMBOLS[s] || {}).name || s])),
}));

app.post('/api/tune/simulate', async (req, res) => {
  const params = tuning.cleanParams(req.body);
  if (!params) return res.status(400).json({ error: 'These parameters are not valid.' });
  try {
    return res.json(await tuning.simulate(params));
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
    multiplier: state.multiplier,
    stickyWilds: state.stickyWilds,
    lockedCash: state.lockedCash || [],
    totalWin: state.totalWin,
    bet: state.bet,
  };
}

// Cheats. `force` may hold:
//   scatters: n  gem versions, in free spins: the gem for level n (1 gold, 2 diamond,
//                3 emerald) on a reel that carries it at this level, nothing if none
//                does. Otherwise (the scatter is silver in a gem version's base game):
//                n scatters, on reels picked at random from those that carry one at
//                this level and on a random row; n is capped at the number of such
//                reels (5 in the base game and on level 1, 3 on level 2, 1 on level 3)
//   win: true    three kings on the bottom row (a guaranteed line win)
//   cash: n      n multiplier symbols on the top row, from the right
//   wilds: n     n wilds on the top row, from the left
// Returns a function that rewrites the grid in place.
// `stickyWilds` are the locked wild positions; a scatter is kept off them where it
// can be, since a sticky wild would cover it.
function forcedGrid(force, strips, stickyWilds = [], gems = null, level = 0) {
  const pick = (n) => Math.floor(Math.random() * n);
  return (grid) => {
    const scatter = gems ? gems.start.symbol : config.SCATTER;
    if (Number.isInteger(force.scatters) && gems && level > 0) {
      // A gem that opens the next level, whichever it is, answers to keys 2 and 3.
      const symbol = Object.keys(gems.symbols).find((gem) => (gems.symbols[gem].next
        ? force.scatters >= 2 : (gems.symbols[gem].level || 1) === force.scatters));
      const reels = strips.map((strip, reel) => (strip.includes(symbol) ? reel : -1)).filter((r) => r >= 0);
      if (symbol && reels.length) {
        grid.forEach((column) => column.forEach((s, row) => { if (config.SCATTERS.includes(s)) column[row] = 'J'; }));
        const reel = reels[pick(reels.length)];
        const rows = [...Array(config.ROWS).keys()];
        const free = rows.filter((row) => !stickyWilds.some(([r, w]) => r === reel && w === row));
        const from = free.length ? free : rows;
        grid[reel][from[pick(from.length)]] = symbol;
      }
    } else if (Number.isInteger(force.scatters)) {
      grid.forEach((column) => column.forEach((s, row) => { if (config.SCATTERS.includes(s)) column[row] = 'J'; }));
      const reels = strips.map((strip, reel) => (strip.includes(scatter) ? reel : -1)).filter((r) => r >= 0);
      const count = Math.min(Math.max(force.scatters, 0), reels.length);
      for (let i = 0; i < count; i++) {
        const [reel] = reels.splice(pick(reels.length), 1);
        const rows = [...Array(config.ROWS).keys()];
        const free = rows.filter((row) => !stickyWilds.some(([r, w]) => r === reel && w === row));
        const from = free.length ? free : rows;
        grid[reel][from[pick(from.length)]] = scatter;
      }
    }
    if (force.win) for (let reel = 0; reel < 3; reel++) grid[reel][2] = 'K';
    for (let i = 0; i < Math.min(force.cash || 0, config.REELS); i++) grid[config.REELS - 1 - i][0] = config.MULTIPLIER;
    for (let i = 0; i < Math.min(force.wilds || 0, config.REELS); i++) grid[i][0] = config.WILD;
  };
}

app.post('/api/spin', (req, res) => {
  const body = req.body || {};
  const session = sessions.get(body.sessionId);
  if (!session) return res.status(404).json({ error: 'Unknown session' });

  const level = freeSpins.currentLevel(session.freeSpins);
  const force = CHEATS && body.force && typeof body.force === 'object' ? body.force : null;
  const sticky = session.freeSpins ? session.freeSpins.stickyWilds : [];
  // A feature plays on its own version; a paid round on the one current right now.
  const math = session.freeSpins ? session.freeSpins.math : mathVersions.current().id;
  const base = mathVersions.baseGame(math);
  // In the base game a forced scatter goes where the scatter-rich reels carry one.
  const forceStrips = level ? mathVersions.stripsFor(math, level) : base.richStrips;
  const tweak = force ? forcedGrid(force, forceStrips, sticky, mathVersions.gemsFor(math), level) : null;

  // A free spin costs nothing and always plays at the bet that triggered the feature.
  if (session.freeSpins) {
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
      stickyWilds: spin.stickyWilds,
      newStickyWilds: spin.newStickyWilds,
      lockedCash: spin.lockedCash,
      gem: spin.gem, // gem versions: { symbol, level, spins } or null
      bet: session.freeSpins ? session.freeSpins.bet : body.bet,
      balance: session.balance,
      wasFreeSpin: true,
      level: spin.level, // level this spin was played on
      feature: spin.feature, // retrigger | levelUp | levelDown | end, or null
      freeSpins: publicFreeSpins(session.freeSpins), // state after this spin, null once over
      math: publicMath(session),
    });
  }

  const bet = body.bet;
  if (!config.BETS.includes(bet)) return res.status(400).json({ error: 'Invalid bet' });

  // Buy bonus: the spin costs the option's price and lands a trigger (in some versions
  // exactly the number of scatters bought).
  if (body.buy !== undefined) {
    const option = mathVersions.buyBonus(math).find((o) => o.id === body.buy);
    if (!option) return res.status(400).json({ error: 'Unknown buy bonus option' });
    const cost = option.price * bet;
    if (session.balance < cost) return res.status(400).json({ error: 'Insufficient balance' });
    startRound(session, cost);
    session.stats.bought += 1;
    const round = freeSpins.triggerRound(bet, undefined, math, option.scatters);
    pay(session, round.totalWin);
    const outcome = freeSpins.afterBaseSpin(round.scatters.count, bet, round.totalWin, option.guarantee, undefined, math);
    session.freeSpins = outcome.freeSpins;
    return res.json({
      grid: round.grid,
      wins: round.wins,
      baseWin: round.totalWin,
      totalWin: round.totalWin,
      scatters: round.scatters,
      multipliers: [],
      stickyWilds: [],
      newStickyWilds: [],
      bet,
      balance: session.balance,
      wasFreeSpin: false,
      level: 0,
      bought: option.id,
      feature: outcome.feature,
      freeSpins: publicFreeSpins(session.freeSpins),
      math: publicMath(session),
    });
  }

  if (session.balance < bet) return res.status(400).json({ error: 'Insufficient balance' });
  startRound(session, bet);

  // The spin is drawn from the ordinary base reels or, now and then, from the
  // scatter-rich ones; the choice does not depend on earlier spins.
  const rich = Math.random() < base.richChance;
  const round = engine.playRound(bet, undefined, rich ? base.richStrips : base.strips, tweak);
  pay(session, round.totalWin);
  const outcome = freeSpins.afterBaseSpin(round.scatters.count, bet, round.totalWin, [], undefined, math);
  session.freeSpins = outcome.freeSpins;
  if (outcome.freeSpins) session.stats.freeSpinsWon += 1;

  res.json({
    grid: round.grid,
    wins: round.wins,
    baseWin: round.totalWin,
    totalWin: round.totalWin,
    scatters: round.scatters,
    multipliers: [],
    stickyWilds: [],
    newStickyWilds: [],
    bet,
    balance: session.balance,
    wasFreeSpin: false,
    level: 0,
    feature: outcome.feature, // trigger, or null
    freeSpins: publicFreeSpins(session.freeSpins),
    math: publicMath(session),
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Reelception prototype running at http://localhost:${PORT}`);
  console.log(`Admin page at http://localhost:${PORT}/admin`);
  if (CHEATS) console.log('Cheats are ON: keys 1-5 force that many scatters on the next spin.');
});
