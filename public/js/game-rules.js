(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GameRules = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULT_MOVES = ['Rock', 'Paper', 'Scissors'];
  const MIN_MOVES = 3;
  const MAX_MOVES = 31;
  const MAX_NAME_LENGTH = 40;

  
  function halfOf(moveCount) {
    return (moveCount - 1) / 2;
  }

  function isValidMoveCount(count) {
    return Number.isInteger(count) && count >= MIN_MOVES && count <= MAX_MOVES && count % 2 === 1;
  }

  function validateMoves(input) {
    if (!Array.isArray(input)) {
      return { valid: false, error: 'Moves must be provided as a list.' };
    }

    const moves = input.map(function (m) {
      return typeof m === 'string' ? m.trim().replace(/\s+/g, ' ') : '';
    });

    if (moves.length < MIN_MOVES) {
      return { valid: false, error: 'You need at least 3 moves to play.' };
    }
    if (moves.length % 2 === 0) {
      return { valid: false, error: 'The number of moves must be odd (3, 5, 7, ...).' };
    }
    if (moves.length > MAX_MOVES) {
      return { valid: false, error: 'Maximum ' + MAX_MOVES + ' moves allowed.' };
    }

    for (let i = 0; i < moves.length; i++) {
      if (!moves[i]) {
        return { valid: false, error: 'Move #' + (i + 1) + ' cannot be empty.' };
      }
      if (moves[i].length > MAX_NAME_LENGTH) {
        return { valid: false, error: 'Move "' + moves[i].slice(0, 20) + '..." is too long (max ' + MAX_NAME_LENGTH + ' characters).' };
      }
      const duplicateAt = moves.findIndex(function (m, j) {
        return j !== i && m.toLowerCase() === moves[i].toLowerCase();
      });
      if (duplicateAt !== -1) {
        return { valid: false, error: 'Duplicate move name: "' + moves[i] + '".' };
      }
    }

    return { valid: true, moves: moves };
  }

  function getBeats(moves, index) {
    const n = moves.length;
    const half = halfOf(n);
    const result = [];
    for (let k = 1; k <= half; k++) {
      const target = ((index - k) % n + n) % n;
      result.push({ index: target, name: moves[target] });
    }
    return result;
  }

  function getLosesTo(moves, index) {
    const n = moves.length;
    const half = halfOf(n);
    const result = [];
    for (let k = 1; k <= half; k++) {
      const target = ((index + k) % n + n) % n;
      result.push({ index: target, name: moves[target] });
    }
    return result;
  }

  
  function determineOutcome(moves, playerIndex, computerIndex) {
    const validation = validateMoves(moves);
    if (!validation.valid) {
      throw new Error(validation.error);
    }
    if (!Number.isInteger(playerIndex) || !Number.isInteger(computerIndex) ||
        playerIndex < 0 || playerIndex >= moves.length ||
        computerIndex < 0 || computerIndex >= moves.length) {
      throw new Error('Invalid move index.');
    }

    const n = moves.length;
    const distance = ((playerIndex - computerIndex) % n + n) % n;
    if (distance === 0) return 'DRAW';
    if (distance <= halfOf(n)) return 'WIN';
    return 'LOSE';
  }

  
  function describeRules(moves) {
    return moves.map(function (name, i) {
      return {
        move: name,
        beats: getBeats(moves, i).map(function (m) { return m.name; }),
        losesTo: getLosesTo(moves, i).map(function (m) { return m.name; })
      };
    });
  }

  return {
    DEFAULT_MOVES: DEFAULT_MOVES,
    MIN_MOVES: MIN_MOVES,
    MAX_MOVES: MAX_MOVES,
    MAX_NAME_LENGTH: MAX_NAME_LENGTH,
    halfOf: halfOf,
    isValidMoveCount: isValidMoveCount,
    validateMoves: validateMoves,
    getBeats: getBeats,
    getLosesTo: getLosesTo,
    determineOutcome: determineOutcome,
    describeRules: describeRules
  };
});
