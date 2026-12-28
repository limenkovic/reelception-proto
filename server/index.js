'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const config = require('./game/config');
const engine = require('./game/engine');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Prototype wallet: balances live in memory and reset when the server restarts.
const sessions = new Map();

function createSession() {
  const id = crypto.randomUUID();
  const session = { id, balance: config.START_BALANCE };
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
  });
});

// Resumes the given session if the server still knows it, otherwise starts a new one.
app.post('/api/session', (req, res) => {
  const existing = sessions.get(req.body && req.body.sessionId);
  const session = existing || createSession();
  res.json({ sessionId: session.id, balance: session.balance });
});

app.post('/api/spin', (req, res) => {
  const { sessionId, bet } = req.body || {};
  const session = sessions.get(sessionId);
  if (!session) return res.status(404).json({ error: 'Unknown session' });
  if (!config.BETS.includes(bet)) return res.status(400).json({ error: 'Invalid bet' });
  if (session.balance < bet) return res.status(400).json({ error: 'Insufficient balance' });

  session.balance -= bet;
  const round = engine.playRound(bet);
  session.balance += round.totalWin;

  res.json({
    grid: round.grid,
    wins: round.wins,
    totalWin: round.totalWin,
    bet,
    balance: session.balance,
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Reelception prototype running at http://localhost:${PORT}`);
});
