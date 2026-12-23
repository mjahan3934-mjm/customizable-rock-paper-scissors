'use strict';

const NAME_POOL = [
  'Osiris', 'Fire', 'Borg', 'Thunder', 'Water', 'Dragon', 'Shadow', 'Phoenix',
  'Ice', 'Storm', 'Wolf', 'Titan', 'Lightning', 'Crystal', 'Void', 'Atlas',
  'Nova', 'Blade', 'Comet', 'Hydra', 'Vortex', 'Ember', 'Gaia', 'Kronos',
  'Prism', 'Falcon', 'Meteor', 'Sphinx', 'Aurora', 'Tornado', 'Obsidian'
];

const PREFIXES = ['Ancient', 'Solar', 'Frost', 'Crimson', 'Silver', 'Arcane', 'Wild', 'Cosmic'];
const SUFFIXES = ['Fury', 'Spirit', 'Guardian', 'Reaper', 'Flame', 'Tide', 'Knight', 'Serpent'];

function pickRandomName(exclude) {
  const used = new Set(
    (Array.isArray(exclude) ? exclude : [])
      .filter(function (n) { return typeof n === 'string'; })
      .map(function (n) { return n.trim().toLowerCase(); })
  );

  const available = NAME_POOL.filter(function (name) {
    return !used.has(name.toLowerCase());
  });

  if (available.length > 0) {
    return available[Math.floor(Math.random() * available.length)];
  }

  for (let attempt = 0; attempt < 200; attempt++) {
    const prefix = PREFIXES[Math.floor(Math.random() * PREFIXES.length)];
    const suffix = SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)];
    const candidate = prefix + ' ' + suffix;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }

  let n = 1;
  while (used.has('Mystic Champion ' + n)) n++;
  return 'Mystic Champion ' + n;
}

module.exports = { NAME_POOL, pickRandomName };
