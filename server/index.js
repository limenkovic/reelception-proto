'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const config = require('./game/config');
const engine = require('./game/engine');
const freeSpins = require('./game/freeSpins');

// Testing aid, off unless the server is started with --cheats=1 (or the environment
// variable CHEATS=1): a spin request may then carry `force`, see forcedGrid below.
const CHEATS = process.argv.includes('--cheats=1') || process.env.CHEATS === '1';

const API_VERSION = 3; // keep in step with API_VERSION in public/main.js

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
// Browser libraries installed through npm are served from /vendor.
app.use('/vendor/howler', express.static(path.join(__dirname, '..', 'node_modules', 'howler', 'dist')));
for (const font of ['montserrat', 'manrope']) {
  app.use(`/vendor/fonts/${font}`, express.static(path.join(__dirname, '..', 'node_modules', '@fontsource', font)));
}

// Prototype wallet: balances and free spins state live in memory and reset when the
// server restarts.
const sessions = new Map();

// A feature has started: count paid spins from zero and draw the next guarantee limit.
function startNewGap(session) {
  session.sinceFeature = 0;
  session.triggerLimit = freeSpins.drawTriggerLimit();
}

function createSession() {
  const id = crypto.randomUUID();
  // sinceFeature counts paid spins since the last feature; at triggerLimit the dry
  // spell guarantee forces one.
  const session = { id, balance: config.START_BALANCE, freeSpins: null, sinceFeature: 0, triggerLimit: freeSpins.drawTriggerLimit() };
  sessions.set(id, session);
  return session;
}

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
    multiplierSymbol: config.MULTIPLIER,
    freeSpins: config.FREE_SPINS,
    maxWin: config.MAX_WIN,
    buyBonus: config.BUY_BONUS,
    // Raised whenever the client needs something new from the server, so that a page
    // talking to a server that was not restarted says so instead of misbehaving.
    apiVersion: API_VERSION,
    // Per mode, which reels carry a scatter (the client uses it for anticipation).
    scatterReels: Object.fromEntries(config.MODES.map((mode) =>
      [mode, config.REEL_SETS[mode].map((strip) => strip.includes(config.SCATTER))])),
    cheats: CHEATS,
  });
});

// Resumes the given session if the server still knows it, otherwise starts a new one.
app.post('/api/session', (req, res) => {
  const existing = sessions.get(req.body && req.body.sessionId);
  const session = existing || createSession();
  res.json({
    sessionId: session.id,
    balance: session.balance,
    freeSpins: publicFreeSpins(session.freeSpins),
  });
});

// What the client gets: the state plus the current level and its counter for convenience.
function publicFreeSpins(state) {
  return state && {
    level: freeSpins.currentLevel(state),
    remaining: state.counters[state.counters.length - 1],
    counters: state.counters,
    multiplier: state.multiplier,
    stickyWilds: state.stickyWilds,
    totalWin: state.totalWin,
    bet: state.bet,
  };
}

// Cheats. `force` may hold:
//   scatters: n  n scatters, on reels picked at random from those that carry one at
//                this level and on a random row; n is capped at the number of such
//                reels (5 in the base game and on level 1, 3 on level 2, 1 on level 3)
//   win: true    three kings on the bottom row (a guaranteed line win)
//   cash: n      n multiplier symbols on the top row, from the right
//   wilds: n     n wilds on the top row, from the left
// Returns a function that rewrites the grid in place.
// `stickyWilds` are the locked wild positions; a scatter is kept off them where it
// can be, since a sticky wild would cover it.
function forcedGrid(force, strips, stickyWilds = []) {
  const pick = (n) => Math.floor(Math.random() * n);
  return (grid) => {
    if (Number.isInteger(force.scatters)) {
      grid.forEach((column) => column.forEach((s, row) => { if (s === config.SCATTER) column[row] = 'J'; }));
      const reels = strips.map((strip, reel) => (strip.includes(config.SCATTER) ? reel : -1)).filter((r) => r >= 0);
      const count = Math.min(Math.max(force.scatters, 0), reels.length);
      for (let i = 0; i < count; i++) {
        const [reel] = reels.splice(pick(reels.length), 1);
        const rows = [...Array(config.ROWS).keys()];
        const free = rows.filter((row) => !stickyWilds.some(([r, w]) => r === reel && w === row));
        const from = free.length ? free : rows;
        grid[reel][from[pick(from.length)]] = config.SCATTER;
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
  const tweak = force ? forcedGrid(force, config.stripsFor(level), sticky) : null;

  // A free spin costs nothing and always plays at the bet that triggered the feature.
  if (session.freeSpins) {
    const spin = freeSpins.playFreeSpin(session.freeSpins, undefined, tweak);
    session.balance += spin.totalWin;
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
      bet: session.freeSpins ? session.freeSpins.bet : body.bet,
      balance: session.balance,
      wasFreeSpin: true,
      level: spin.level, // level this spin was played on
      feature: spin.feature, // retrigger | levelUp | levelDown | end, or null
      freeSpins: publicFreeSpins(session.freeSpins), // state after this spin, null once over
    });
  }

  const bet = body.bet;
  if (!config.BETS.includes(bet)) return res.status(400).json({ error: 'Invalid bet' });

  // Buy bonus: the spin costs the option's price and lands three scatters.
  if (body.buy !== undefined) {
    const option = config.BUY_BONUS.find((o) => o.id === body.buy);
    if (!option) return res.status(400).json({ error: 'Unknown buy bonus option' });
    const cost = option.price * bet;
    if (session.balance < cost) return res.status(400).json({ error: 'Insufficient balance' });
    session.balance -= cost;
    const round = engine.playRound(bet, undefined, config.stripsFor(0), (grid) => {
      forcedGrid({ scatters: 3 }, config.stripsFor(0))(grid);
    });
    session.balance += round.totalWin;
    const outcome = freeSpins.afterBaseSpin(round.scatters.count, bet, round.totalWin, option.guarantee);
    session.freeSpins = outcome.freeSpins;
    startNewGap(session); // a bought feature also starts the count again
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
    });
  }

  if (session.balance < bet) return res.status(400).json({ error: 'Insufficient balance' });
  session.balance -= bet;

  // Dry spell guarantee: this spin lands three scatters if the limit has been reached.
  session.sinceFeature += 1;
  const guaranteed = session.sinceFeature >= session.triggerLimit;
  const round = engine.playRound(bet, undefined, config.stripsFor(0), (grid) => {
    if (guaranteed && engine.findScatters(grid).count < 3) forcedGrid({ scatters: 3 }, config.stripsFor(0))(grid);
    if (tweak) tweak(grid);
  });
  session.balance += round.totalWin;
  const outcome = freeSpins.afterBaseSpin(round.scatters.count, bet, round.totalWin);
  session.freeSpins = outcome.freeSpins;
  if (outcome.freeSpins) startNewGap(session);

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
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Reelception prototype running at http://localhost:${PORT}`);
  if (CHEATS) console.log('Cheats are ON: keys 1-5 force that many scatters on the next spin.');
});
