'use strict';

const GameRules = require('../public/js/game-rules.js');

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findMentionedMoves(question, moves) {
  const found = [];
  const sorted = moves.slice().sort(function (a, b) { return b.length - a.length; });
  const lower = question.toLowerCase();

  sorted.forEach(function (name) {
    const escaped = escapeRegExp(name.toLowerCase());
    
    const pattern = new RegExp('(^|[^a-z0-9])' + escaped + '(?=$|[^a-z0-9])', 'i');
    if (pattern.test(lower)) {
      const alreadyCovered = found.some(function (f) {
        return f.name.toLowerCase().includes(name.toLowerCase());
      });
      if (!alreadyCovered) {
        found.push({ name: name, index: moves.indexOf(name) });
      }
    }
  });

  
  return found.sort(function (a, b) {
    return lower.indexOf(a.name.toLowerCase()) - lower.indexOf(b.name.toLowerCase());
  });
}

function namesList(names) {
  if (names.length === 1) return names[0];
  if (names.length === 2) return names[0] + ' and ' + names[1];
  return names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
}

function listNames(entries) {
  return entries.map(function (m) { return m.name; });
}


function answerQuestion(question, moves) {
  const q = String(question || '').trim().toLowerCase().replace(/[?!.,]+$/g, '');
  if (!q) {
    return 'Ask me something about the current rules, for example: "What move wins against ' + moves[0] + '?"';
  }

  const mentioned = findMentionedMoves(q, moves);

 
  if (/(best|optimal|winning|good)\s+(possible\s+)?strategy|how\s+to\s+win\s+the\s+game|is\s+any\s+move\s+better/.test(q)) {
    const half = GameRules.halfOf(moves.length);
    return 'With ' + moves.length + ' moves, the game is perfectly symmetric: every move beats exactly ' +
      half + ' move(s) and loses to exactly ' + half + ' move(s). No move is inherently stronger, so there ' +
      'is no "best" move. Against a random opponent, choosing uniformly at random is the optimal ' +
      '(Nash equilibrium) strategy, giving a 1 in ' + moves.length + ' chance of a win and the same ' +
      'chance of a loss. You can only gain an edge by predicting a pattern in your opponent.';
  }

  const hasComparisonVerb = /\b(beats?|defeats?|wins?\s+against|loses?\s+to|stronger than|weaker than)\b/.test(q);
  if (hasComparisonVerb && mentioned.length >= 2 && !/^\s*(what|which)\b/.test(q)) {
    const first = mentioned[0];
    const second = mentioned[1];
    const asksLose = /\b(loses?\s+to|weaker than)\b/.test(q);
    const outcome = GameRules.determineOutcome(moves, first.index, second.index);
    const claimTrue = asksLose ? outcome === 'LOSE' : outcome === 'WIN';

    if (outcome === 'DRAW') {
      return first.name + ' and ' + second.name + ' are the same move, so it is always a DRAW.';
    }
    if (claimTrue) {
      return 'Yes! ' + first.name + ' beats ' + second.name + '. In the current order, each move beats ' +
        'the ' + GameRules.halfOf(moves.length) + ' move(s) listed just before it (wrapping around).';
    }
    return 'No. ' + second.name + ' beats ' + first.name + ', not the other way around. ' +
      first.name + ' loses to ' + namesList(listNames(GameRules.getLosesTo(moves, first.index))) + '.';
  }

  
  if (mentioned.length >= 1 && /\b(beats?|defeats?|wins?\s+against|loses?\s+to|is\s+beaten\s+by)\b/.test(q)) {
    const target = mentioned[0];
    const targetPos = q.indexOf(target.name.toLowerCase());
    const verbMatch = q.match(/\b(beats?|defeats?|wins?\s+against|loses?\s+to|is\s+beaten\s+by)\b/);
    const verbBeforeTarget = verbMatch.index < targetPos;
    const isLoseVerb = /\b(loses?\s+to|is\s+beaten\s+by)\b/.test(verbMatch[1]);

    const wantsBeatenByTarget = isLoseVerb ? !verbBeforeTarget : verbBeforeTarget;
    const result = wantsBeatenByTarget
      ? listNames(GameRules.getLosesTo(moves, target.index))
      : listNames(GameRules.getBeats(moves, target.index));

    return wantsBeatenByTarget
      ? namesList(result) + ' beat(s) ' + target.name + '. ' + target.name + ' loses to ' + namesList(result) + '.'
      : target.name + ' beats ' + namesList(result) + '.';
  }

  
  if (/\brules?\b|how (does|do) (the|this) game work|relationships/.test(q)) {
    const lines = GameRules.describeRules(moves).map(function (r) {
      return '• ' + r.move + ' beats ' + namesList(r.beats);
    });
    return 'Current rules (order matters — reorder moves in Settings to change them):\n' + lines.join('\n');
  }

  
  if (/(how many|list|show|which moves|all moves|current moves)/.test(q)) {
    return 'There are ' + moves.length + ' moves in order: ' + moves.join(' → ') +
      '. Each move beats the ' + GameRules.halfOf(moves.length) +
      ' move(s) immediately before it in this list (wrapping around).';
  }

  if (/\b(help|hi|hello|hey|what can you|questions)\b/.test(q)) {
    return 'I answer questions using the current ' + moves.length + '-move rules. Try:\n' +
      '• "What move wins against ' + moves[0] + '?"\n' +
      '• "Does ' + moves[1] + ' beat ' + moves[0] + '?"\n' +
      '• "What moves can defeat ' + moves[moves.length - 1] + '?"\n' +
      '• "What is the best possible strategy?"\n' +
      '• "Show the rules"';
  }

  if (mentioned.length === 1) {
    const idx = mentioned[0].index;
    return mentioned[0].name + ' beats ' +
      namesList(listNames(GameRules.getBeats(moves, idx))) +
      ', and loses to ' +
      namesList(listNames(GameRules.getLosesTo(moves, idx))) + '.';
  }

  return 'I only answer questions about the current game rules and moves. Try asking ' +
    '"What move wins against ' + moves[0] + '?", "Does ' + moves[1] + ' beat ' + moves[0] +
    '?", or "What is the best possible strategy?".';
}

module.exports = { answerQuestion, findMentionedMoves };
