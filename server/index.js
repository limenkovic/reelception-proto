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

function createSession() {
  const id = crypto.randomUUID();
  const session = { id, balance: config.START_BALANCE, freeSpins: null };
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
//   scatters: n  n scatters on the middle row, on reels that can show one at this level
//   win: true    three kings on the bottom row (a guaranteed line win)
//   cash: n      n multiplier symbols on the top row, from the right
//   wilds: n     n wilds on the top row, from the left
// Returns a function that rewrites the grid in place.
function forcedGrid(force, strips) {
  return (grid) => {
    if (Number.isInteger(force.scatters)) {
      grid.forEach((column) => column.forEach((s, row) => { if (s === config.SCATTER) column[row] = 'J'; }));
      const reels = strips.map((strip, reel) => (strip.includes(config.SCATTER) ? reel : -1)).filter((r) => r >= 0);
      for (const reel of reels.slice(0, force.scatters)) grid[reel][1] = config.SCATTER;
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
  const tweak = force ? forcedGrid(force, config.stripsFor(level)) : null;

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
  if (session.balance < bet) return res.status(400).json({ error: 'Insufficient balance' });
  session.balance -= bet;

  const round = engine.playRound(bet, undefined, config.stripsFor(0), tweak);
  session.balance += round.totalWin;
  const outcome = freeSpins.afterBaseSpin(round.scatters.count, bet);
  session.freeSpins = outcome.freeSpins;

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
  if (CHEATS) console.log('Cheats are ON: keys 2-5 force that many scatters on the next spin.');
});
