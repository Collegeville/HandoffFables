#!/usr/bin/env node
// Builds the published site into dist/: node tools/build-site.js. A Lab game publishes its whole set.
// content/ (the puzzles as data) is not published; puzzles/bank.js, built from it, is.
'use strict';
const { join } = require('node:path');
const { siteBuilder } = require('../fables-core/build-site.js');

module.exports = siteBuilder({
  root: join(__dirname, '..'),
  bank: 'HANDOFFFABLES_BANK',
  files: ['index.html', 'game.js', 'game.css', 'rules.js', 'fables-core', 'icons'],
});

if (require.main === module) {
  const r = module.exports.buildSite(process.argv[2]);
  console.log(`dist/ built for ${r.today}: ${r.unlimited} Unlimited.`);
}
