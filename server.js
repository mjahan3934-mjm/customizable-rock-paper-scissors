'use strict';

const express = require('express');
const crypto = require('crypto');
const path = require('path');

const GameRules = require('./public/js/game-rules.js');
const { pickRandomName } = require('./server/move-names.js');
const { answerQuestion } = require('./server/help-bot.js');

const PORT = Number(process.env.PORT) || 3000;
const ROUND_TTL_MS = 15 * 60 * 1000; // rounds expire after 15 minutes.

function computeHmac(computerMove, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(String(computerMove), 'utf8')
    .digest('hex');
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function createApp() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  
  let moves = GameRules.DEFAULT_MOVES.slice();
  const pendingRounds = new Map();

  function pruneRounds() {
    const now = Date.now();
    for (const [id, round] of pendingRounds.entries()) {
      if (now - round.createdAt > ROUND_TTL_MS) pendingRounds.delete(id);
    }
  }

 
  function createRound() {
    pruneRounds();
    const roundId = crypto.randomUUID();
    const movesSnapshot = moves.slice();
    const computerIndex = crypto.randomInt(movesSnapshot.length);
    const secret = crypto.randomBytes(32).toString('hex');
    const computerMove = movesSnapshot[computerIndex];
    const hmac = computeHmac(computerMove, secret);

    pendingRounds.set(roundId, {
      computerIndex: computerIndex,
      secret: secret,
      hmac: hmac,
      movesSnapshot: movesSnapshot,
      createdAt: Date.now()
    });

   
    return {
      roundId: roundId,
      hmac: hmac,
      moves: movesSnapshot,
      moveCount: movesSnapshot.length,
      algorithm: 'HMAC-SHA256',
      formula: 'HMAC-SHA256(key = secret, message = computerMove)'
    };
  }

  //Game endpoints 

  app.get('/api/game', function (req, res) {
    res.json(createRound());
  });

  app.post('/api/play', function (req, res) {
    const roundId = req.body && req.body.roundId;
    const playerMove = req.body && req.body.playerMove;

    const round = pendingRounds.get(roundId);
    if (!round) {
      return res.status(400).json({
        error: 'This round has expired or was already played. Start a new round.'
      });
    }

    const playerIndex = round.movesSnapshot.indexOf(playerMove);
    if (playerIndex === -1) {
      return res.status(400).json({ error: 'Please select a valid move from the current list.' });
    }

    
    pendingRounds.delete(roundId);

    const computerMove = round.movesSnapshot[round.computerIndex];
    const outcome = GameRules.determineOutcome(round.movesSnapshot, playerIndex, round.computerIndex);
    const recomputed = computeHmac(computerMove, round.secret);

    res.json({
      roundId: roundId,
      playerMove: playerMove,
      computerMove: computerMove,
      outcome: outcome,
      hmac: round.hmac,
      secret: round.secret,
      verified: safeEqualHex(recomputed, round.hmac),
      moves: round.movesSnapshot,
      beats: GameRules.getBeats(round.movesSnapshot, playerIndex).map(function (m) { return m.name; }),
      losesTo: GameRules.getLosesTo(round.movesSnapshot, playerIndex).map(function (m) { return m.name; }),
      formula: 'HMAC-SHA256(key = secret, message = computerMove)'
    });
  });

  
  app.post('/api/verify', function (req, res) {
    const body = req.body || {};
    const hmac = body.hmac;
    const secret = body.secret;
    const computerMove = body.computerMove;

    if (typeof hmac !== 'string' || typeof secret !== 'string' || typeof computerMove !== 'string') {
      return res.status(400).json({ error: 'hmac, secret and computerMove must all be strings.' });
    }

    const computed = computeHmac(computerMove, secret);
    res.json({
      valid: safeEqualHex(computed, hmac),
      computed: computed,
      provided: hmac,
      formula: 'HMAC-SHA256(key = secret, message = computerMove)'
    });
  });

  // Settings endpoints 

  app.get('/api/settings', function (req, res) {
    res.json({ moves: moves.slice(), rules: GameRules.describeRules(moves) });
  });

  app.post('/api/settings', function (req, res) {
    const validation = GameRules.validateMoves(req.body && req.body.moves);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    moves = validation.moves;
    
    pendingRounds.clear();

    res.json({
      success: true,
      message: 'Settings saved! The new rules are active with ' + moves.length + ' moves.',
      moves: moves.slice(),
      rules: GameRules.describeRules(moves),
      game: createRound()
    });
  });

  app.post('/api/random-name', function (req, res) {
    const exclude = (req.body && req.body.exclude) || [];
    res.json({ name: pickRandomName(exclude) });
  });

  // Optional AI help bot 

  app.post('/api/help', function (req, res) {
    const question = req.body && req.body.question;
    if (typeof question !== 'string') {
      return res.status(400).json({ error: 'Please provide a question.' });
    }
    res.json({ answer: answerQuestion(question, moves) });
  });

  // error handler
  app.use(function (err, req, res, next) {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body.' });
    }
    next(err);
  });

  return app;
}

const app = createApp();

if (require.main === module) {
  app.listen(PORT, function () {
    console.log('Customizable RPS running at http://localhost:' + PORT);
  });
}

module.exports = { app, createApp, computeHmac, safeEqualHex };
