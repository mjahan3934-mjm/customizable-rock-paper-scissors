'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const GameRules = require('../public/js/game-rules.js');
const { createApp, computeHmac } = require('../server.js');
const { pickRandomName } = require('../server/move-names.js');
const { answerQuestion } = require('../server/help-bot.js');

// Pure game logic 

function assertBalancedRules(moves) {
  const n = moves.length;
  const half = (n - 1) / 2;
  for (let i = 0; i < n; i++) {
    const beats = GameRules.getBeats(moves, i);
    const losesTo = GameRules.getLosesTo(moves, i);
    assert.equal(beats.length, half, moves[i] + ' should beat ' + half + ' moves');
    assert.equal(losesTo.length, half, moves[i] + ' should lose to ' + half + ' moves');
    assert.ok(!beats.some(function (m) { return m.index === i; }), 'cannot beat itself');
    assert.ok(!losesTo.some(function (m) { return m.index === i; }), 'cannot lose to itself');
    beats.forEach(function (b) {
      assert.equal(GameRules.determineOutcome(moves, i, b.index), 'WIN');
      assert.equal(GameRules.determineOutcome(moves, b.index, i), 'LOSE');
    });
    losesTo.forEach(function (l) {
      assert.equal(GameRules.determineOutcome(moves, i, l.index), 'LOSE');
      assert.equal(GameRules.determineOutcome(moves, l.index, i), 'WIN');
    });
    assert.equal(GameRules.determineOutcome(moves, i, i), 'DRAW');
  }
}

test('Default Rock/Paper/Scissors rules and WIN/LOSE/DRAW', function () {
  const moves = GameRules.DEFAULT_MOVES;
  assert.equal(GameRules.determineOutcome(moves, 0, 2), 'WIN');  
  assert.equal(GameRules.determineOutcome(moves, 1, 0), 'WIN');  
  assert.equal(GameRules.determineOutcome(moves, 2, 1), 'WIN');  
  assert.equal(GameRules.determineOutcome(moves, 0, 1), 'LOSE'); 
  assert.equal(GameRules.determineOutcome(moves, 0, 0), 'DRAW');
  assertBalancedRules(moves);
});

test('Five-move and seven-move games have balanced dynamic rules', function () {
  const five = ['Rock', 'Paper', 'Scissors', 'Lizard', 'Spock'];
  const seven = ['Rock', 'Paper', 'Scissors', 'Fire', 'Water', 'Dragon', 'Shadow'];
  assertBalancedRules(five);
  assertBalancedRules(seven);
});

test('Reordering moves changes winning relationships', function () {
  const before = ['Rock', 'Paper', 'Scissors'];
  const after = ['Rock', 'Scissors', 'Paper']; 
  assert.equal(GameRules.determineOutcome(before, 0, 1), 'LOSE'); 
  assert.equal(GameRules.determineOutcome(before, 0, 2), 'WIN');  
  assert.equal(GameRules.determineOutcome(after, 0, 2), 'WIN');  
  assert.equal(GameRules.determineOutcome(after, 0, 1), 'LOSE');  
  assertBalancedRules(after);
});

test('Move list validation blocks even counts, fewer than 3, duplicates and blanks', function () {
  assert.equal(GameRules.validateMoves(['Rock', 'Paper']).valid, false);
  assert.equal(GameRules.validateMoves(['Rock', 'Paper', 'Scissors', 'Lizard']).valid, false);
  assert.equal(GameRules.validateMoves(['Rock']).valid, false);
  assert.equal(GameRules.validateMoves([]).valid, false);
  assert.equal(GameRules.validateMoves(['Rock', 'Paper', '']).valid, false);
  assert.equal(GameRules.validateMoves(['Rock', 'Paper', 'rock']).valid, false);
  assert.equal(GameRules.validateMoves(['Rock', 'Paper', 'Scissors']).valid, true);
  assert.deepEqual(GameRules.validateMoves([' Rock ', 'Paper', 'Scissors']).moves,
    ['Rock', 'Paper', 'Scissors']);
});

test('Random names are meaningful and never undefined or Untitled', function () {
  const used = [];
  for (let i = 0; i < 40; i++) {
    const name = pickRandomName(used);
    assert.equal(typeof name, 'string');
    assert.ok(name.trim().length > 0);
    assert.ok(!/undefined|untitled/i.test(name), 'bad generated name: ' + name);
    assert.ok(!used.some(function (u) { return u.toLowerCase() === name.toLowerCase(); }));
    used.push(name);
  }
});

// HTTP API + HMAC commit-reveal

async function startServer() {
  const server = createApp().listen(0);
  await new Promise(function (resolve) { server.once('listening', resolve); });
  const base = 'http://127.0.0.1:' + server.address().port;
  return {
    base: base,
    close: function () { return new Promise(function (resolve) { server.close(resolve); }); }
  };
}

async function post(base, path, body) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: await res.json() };
}

test('HMAC commit-reveal: no secret/move leak before play, exact verification after play', async function () {
  const srv = await startServer();
  try {
    const gameRes = await fetch(srv.base + '/api/game');
    const game = await gameRes.json();
    assert.equal(game.hmac.length, 64);
    assert.match(game.hmac, /^[0-9a-f]{64}$/);
    assert.deepEqual(game.moves, ['Rock', 'Paper', 'Scissors']);
    assert.equal('secret' in game, false, 'secret must not be exposed before play');
    assert.equal('computerMove' in game, false, 'computer move must not be exposed before play');
    assert.equal('computerIndex' in game, false, 'computer index must not be exposed before play');

    const play = await post(srv.base, '/api/play', { roundId: game.roundId, playerMove: 'Rock' });
    assert.equal(play.status, 200);
    assert.equal(play.data.verified, true);
    assert.equal(play.data.hmac, game.hmac);
    assert.ok(['Rock', 'Paper', 'Scissors'].includes(play.data.computerMove));
    assert.match(play.data.secret, /^[0-9a-f]{64}$/);

    const recomputed = computeHmac(play.data.computerMove, play.data.secret);
    assert.equal(recomputed, game.hmac);
    assert.equal(crypto.createHmac('sha256', play.data.secret)
      .update(play.data.computerMove, 'utf8').digest('hex'), game.hmac);

    
    const verify = await post(srv.base, '/api/verify', {
      hmac: game.hmac, secret: play.data.secret, computerMove: play.data.computerMove
    });
    assert.equal(verify.status, 200);
    assert.equal(verify.data.valid, true);

   
    const tampered = await post(srv.base, '/api/verify', {
      hmac: game.hmac, secret: play.data.secret,
      computerMove: play.data.computerMove === 'Rock' ? 'Paper' : 'Rock'
    });
    assert.equal(tampered.data.valid, false);

    const replay = await post(srv.base, '/api/play', { roundId: game.roundId, playerMove: 'Rock' });
    assert.equal(replay.status, 400);
  } finally {
    await srv.close();
  }
});

test('Settings API: 5 and 7 moves, add/remove/edit/reorder, invalid settings rejected', async function () {
  const srv = await startServer();
  try {
    const five = await post(srv.base, '/api/settings', {
      moves: ['Rock', 'Paper', 'Scissors', 'Fire', 'Water']
    });
    assert.equal(five.status, 200);
    assert.equal(five.data.success, true);
    assert.equal(five.data.game.moveCount, 5);
    assert.equal(five.data.game.hmac.length, 64);

    
    const seven = await post(srv.base, '/api/settings', {
      moves: ['Rock', 'Paper', 'Scissors', 'Fire', 'Water', 'Dragon', 'Shadow']
    });
    assert.equal(seven.status, 200);
    assert.equal(seven.data.game.moveCount, 7);

   
    const reordered = await post(srv.base, '/api/settings', {
      moves: ['Osiris', 'Paper', 'Scissors', 'Fire', 'Water', 'Dragon', 'Shadow']
    });
    assert.equal(reordered.status, 200);
    assert.equal(reordered.data.moves[0], 'Osiris');

    const before = GameRules.determineOutcome(['Rock', 'Paper', 'Scissors'],
      0, ['Rock', 'Paper', 'Scissors'].indexOf('Paper'));
    const after = GameRules.determineOutcome(['Rock', 'Scissors', 'Paper'],
      0, ['Rock', 'Scissors', 'Paper'].indexOf('Paper'));
    assert.notEqual(before, after);

   
    const three = await post(srv.base, '/api/settings', { moves: ['Osiris', 'Fire', 'Borg'] });
    assert.equal(three.status, 200);
    assert.equal(three.data.moves.length, 3);

  
    const even = await post(srv.base, '/api/settings', { moves: ['Rock', 'Paper', 'Scissors', 'Fire'] });
    assert.equal(even.status, 400);
    assert.match(even.data.error, /odd/i);

    const tooFew = await post(srv.base, '/api/settings', { moves: ['Rock', 'Paper'] });
    assert.equal(tooFew.status, 400);

    const current = await (await fetch(srv.base + '/api/settings')).json();
    assert.deepEqual(current.moves, ['Osiris', 'Fire', 'Borg']);

    const rand = await post(srv.base, '/api/random-name', { exclude: current.moves });
    assert.equal(rand.status, 200);
    assert.ok(!current.moves.includes(rand.data.name));
    assert.ok(!/undefined|untitled/i.test(rand.data.name));
  } finally {
    await srv.close();
  }
});

test('Play outcomes WIN, LOSE and DRAW through the API', async function () {
  const srv = await startServer();
  try {
    const outcomes = new Set();
   
    for (let i = 0; i < 60 && outcomes.size < 3; i++) {
      const game = await (await fetch(srv.base + '/api/game')).json();
      const playerMove = game.moves[i % game.moves.length];
      const res = await post(srv.base, '/api/play', { roundId: game.roundId, playerMove: playerMove });
      assert.equal(res.status, 200);
      assert.equal(res.data.verified, true);
      assert.equal(computeHmac(res.data.computerMove, res.data.secret), game.hmac);
      const expected = GameRules.determineOutcome(game.moves,
        game.moves.indexOf(playerMove), game.moves.indexOf(res.data.computerMove));
      assert.equal(res.data.outcome, expected);
      outcomes.add(expected);
    }
    assert.deepEqual([...outcomes].sort(), ['DRAW', 'LOSE', 'WIN']);
  } finally {
    await srv.close();
  }
});

test('AI help bot answers using current rules only', function () {
  const moves = ['Rock', 'Paper', 'Scissors', 'Osiris', 'Fire'];
  assert.match(answerQuestion('What move wins against Osiris?', moves), /Water|Fire|Scissors|Paper|Rock/);
  const beatsOsiris = GameRules.getLosesTo(moves, moves.indexOf('Osiris')).map(function (m) { return m.name; });
  beatsOsiris.forEach(function (name) {
    assert.ok(answerQuestion('What move wins against Osiris?', moves).includes(name));
  });
  assert.match(answerQuestion('Does Paper beat Rock?', moves), /^Yes!/);
  assert.match(answerQuestion('Does Rock beat Paper?', moves), /^No\./);
  assert.match(answerQuestion('What moves can defeat Fire?', moves), /beat/);
  assert.match(answerQuestion('What is the best possible strategy?', moves), /random/i);
  assert.match(answerQuestion('Tell me a joke', moves), /only answer questions/i);
});
