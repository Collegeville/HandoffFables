'use strict';
// HandoffFables checks: the rules of the three rounds (rules.js, shared by the game and the
// builder), the builder's checks on the content (each catches the mistake it is meant to), the
// committed bank, the Lab page, the published site, and no email address or phone number anywhere.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, statSync, mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const Fables = require('../fables-core/fables.js');
const Rules = require('../rules.js');
const { build, loadContent, checkContent, checkDay, rounds, loadBank } = require('../tools/build-bank.js');

const ROOT = join(__dirname, '..');
const content = loadContent();
const fresh = () => JSON.parse(JSON.stringify(content));
const day = (c, id) => c.days.find((d) => d.id === id);
const roundsOf = (id) => rounds(day(content, id), content);

// ---------------------------------------------------------------- the content and the bank
test('the committed content passes every check', () => {
  assert.deepEqual(checkContent(content), []);
  for (const d of content.days) assert.deepEqual(checkDay(d, content), [], d.id);
});

test('the committed bank is what the builder makes, and the core accepts it', () => {
  const committed = loadBank();
  assert.deepEqual(committed, JSON.parse(JSON.stringify(build({ previous: committed }))));
  assert.ok(Fables.validateBank(committed, { ramp: false }).ok);
  assert.equal(committed.set.length, 21);
  assert.deepEqual(committed.set.map((p) => p.kind), Array.from({ length: 7 }, () => ['spec', 'chunk', 'eval']).flat());
  assert.deepEqual(committed.set.map((p) => p.day), [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7]);
  assert.equal(committed.set[0].id, 'hf-d-0001a');
  assert.equal(committed.set[20].id, 'hf-d-0007c');
  assert.equal(committed.unlimited.length, 21);
  assert.deepEqual([...new Set(committed.unlimited.map((p) => p.concept))], ['spec', 'chunk', 'eval']);
  assert.equal(committed.unlimited[0].id, 'hf-u-0001');
  for (const p of committed.unlimited) assert.equal(p.level, p.day);
});

test('the week follows the recipients cycle, with the library sample on Monday', () => {
  const order = [...content.days].sort((a, b) => a.day - b.day).map((d) => `${d.domain}/${d.recipient}`);
  assert.deepEqual(order, ['library/admin', 'thermostat/student', 'parking/agent', 'restaurant/contractor', 'grading/peer', 'library/volunteer', 'thermostat/future-self']);
  const library = content.domains.find((d) => d.id === 'library');
  assert.equal(library.reference, 'Books are due 14 days after checkout. Late fees are 25 cents per day. No fee is charged for days the library is closed. The fee is capped at $5 per book.');
  // The chunk size follows the recipient: smallest for the AI agent, largest for the contractor.
  assert.equal(roundsOf('parking-agent').chunk.maxSize, 2);
  assert.equal(roundsOf('restaurant-contractor').chunk.maxSize, 4);
});

test('difficulty climbs: one flaw and generous picks early, two flaws and tight picks by Friday', () => {
  const evals = [...content.days].sort((a, b) => a.day - b.day).map((d) => roundsOf(d.id).eval);
  assert.deepEqual(evals.map((e) => e.versions.filter((v) => v.flaw).length), [1, 1, 2, 2, 2, 2, 2]);
  assert.deepEqual(evals.map((e) => e.maxAttempts), [3, 3, 3, 3, 2, 2, 2]);
  assert.deepEqual(evals.map((e) => e.best), [1, 1, 2, 2, 2, 2, 1], 'Sunday capstone: one scenario catches both flaws');
});

// ---------------------------------------------------------------- Spec
test('Spec: a clause rules out the behaviors it rejects; hit, near and miss', () => {
  const s = roundsOf('library-admin').spec;
  assert.equal(s.best, 3);
  assert.deepEqual(Rules.specMinimum(s).sets.map((x) => [...x].sort()), [['cap', 'closed', 'due']]);
  assert.deepEqual(Rules.checkSpec(s, ['due', 'closed', 'cap']), { correct: true, mark: 'hit', slipped: [], ruledOut: [] });
  const extra = Rules.checkSpec(s, ['due', 'closed', 'cap', 'judgment']);
  assert.equal(extra.mark, 'near', 'correct with an extra clause is still solved');
  assert.ok(extra.correct);
  const vague = Rules.checkSpec(s, ['judgment', 'daily']);
  assert.equal(vague.mark, 'miss');
  assert.deepEqual(vague.slipped.sort(), ['closed', 'early', 'visit']);
  const over = Rules.checkSpec(s, ['month']);
  assert.deepEqual(over.ruledOut, ['right']);
  assert.deepEqual(over.slipped, []);
  assert.deepEqual(Rules.admitted(s, ['closed']), Object.fromEntries(s.behaviors.map((b) => [b.id, b.id !== 'closed'])));
});

test('Spec: a compound clause makes a shorter spec (Wednesday)', () => {
  const s = roundsOf('parking-agent').spec;
  assert.equal(s.best, 2);
  assert.equal(Rules.checkSpec(s, ['both', 'overnight']).mark, 'hit');
  assert.equal(Rules.checkSpec(s, ['started', 'free', 'overnight']).mark, 'near');
  assert.equal(Rules.checkSpec(s, ['both', 'never20']).mark, 'miss');
});

test('Spec checks: clause kinds, a vague and an over-strict clause, and every wrong behavior can be ruled out', () => {
  let c = fresh();
  day(c, 'library-admin').spec.clauses.find((x) => x.id === 'judgment').kind = 'useful';
  assert.ok(checkContent(c).some((e) => /"judgment" is marked useful but is vague/.test(e)));
  c = fresh();
  day(c, 'library-admin').spec.clauses = day(c, 'library-admin').spec.clauses.filter((x) => x.kind !== 'vague');
  assert.ok(checkContent(c).some((e) => /at least one vague clause/.test(e)));
  c = fresh();
  day(c, 'library-admin').spec.clauses = day(c, 'library-admin').spec.clauses.filter((x) => x.kind !== 'over');
  assert.ok(checkContent(c).some((e) => /over-constraining clause/.test(e)));
  c = fresh();
  day(c, 'library-admin').spec.clauses.find((x) => x.id === 'cap').rejects = ['early'];
  assert.ok(checkContent(c).some((e) => /no useful clause rules out "visit"/.test(e)));
  c = fresh();
  day(c, 'library-admin').spec.clauses.find((x) => x.id === 'cap').rejects = ['ghost'];
  assert.ok(checkContent(c).some((e) => /unknown behavior "ghost"/.test(e)));
  c = fresh();
  day(c, 'library-admin').spec.clauses.find((x) => x.id === 'due').text = 'Books are due 21 days after checkout; fees start only after that.';
  assert.ok(checkContent(c).some((e) => /"due" says 21, which the client never gave/.test(e)));
});

// ---------------------------------------------------------------- Chunk
test('Chunk: every grouping is enumerated', () => {
  // Ways to split 4 cards into at most 4 chunks: the Bell number 15; into at most 2: 8.
  assert.equal(Rules.allGroupings(['a', 'b', 'c', 'd']).length, 15);
  assert.equal(Rules.allGroupings(['a', 'b', 'c', 'd'], 2).length, 8);
  assert.equal(Rules.allGroupings(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']).length, 1 + 511 + 9330 + 34105);
});

test('Chunk: any grouping that keeps dependencies together and fits the size is accepted', () => {
  const k = roundsOf('library-admin').chunk;
  assert.equal(k.valid, 3);
  for (const g of [[['due', 'calendar', 'count'], ['fee', 'cap'], ['pay']], [['due', 'calendar', 'count', 'pay'], ['fee', 'cap']], [['fee', 'cap', 'pay'], ['due', 'calendar', 'count']]]) {
    assert.deepEqual(Rules.checkChunk(k, g), { correct: true, mark: 'hit', problems: [] });
  }
  const split = Rules.checkChunk(k, [['due', 'pay'], ['calendar', 'count'], ['fee', 'cap']]);
  assert.equal(split.mark, 'miss');
  assert.equal(split.problems.length, 1);
  assert.match(split.problems[0].text, /“Count the chargeable late days” needs “Set each book's due date at checkout”/);
  const one = Rules.checkChunk(k, [['due', 'calendar', 'count', 'fee', 'cap', 'pay']]).problems.map((p) => p.text).join(' ');
  assert.match(one, /at least two chunks/);
  assert.match(one, /6 cards/);
  assert.ok(Rules.checkChunk(k, [['due', 'calendar', 'count', 'fee', 'cap'], ['pay']]).problems.some((p) => p.rule === 'size' && /keep each chunk to 4 or fewer/.test(p.text)));
  assert.ok(Rules.checkChunk(k, [['due', 'calendar', 'count'], ['fee', 'cap']]).problems.some((p) => p.rule === 'missing'));
  // Two dependencies of one card broken at once are named in one line.
  const both = Rules.checkChunk(k, [['due'], ['calendar'], ['count', 'fee', 'cap', 'pay']]).problems.filter((p) => p.rule === 'needs');
  assert.equal(both.length, 1);
  assert.deepEqual(both[0].needs, ['due', 'calendar']);
});

test('Chunk checks: the example must work, the tempting grouping must fail, and some grouping must fail', () => {
  let c = fresh();
  day(c, 'library-admin').chunk.example = [['due', 'pay'], ['calendar', 'count'], ['fee', 'cap']];
  assert.ok(checkContent(c).some((e) => /the example grouping breaks a rule/.test(e)));
  c = fresh();
  day(c, 'library-admin').chunk.tempting = [['due', 'calendar', 'count'], ['fee', 'cap'], ['pay']];
  assert.ok(checkContent(c).some((e) => /tempts nobody/.test(e)));
  c = fresh();
  day(c, 'library-admin').chunk.cards.find((x) => x.id === 'cap').needs = ['fee', 'due', 'pay'];
  assert.ok(checkContent(c).some((e) => /no grouping is valid/.test(e)));
  c = fresh();
  delete day(c, 'library-admin').chunk.cards.find((x) => x.id === 'cap').why;
  assert.ok(checkContent(c).some((e) => /"cap" needs others but has no why/.test(e)));
});

// ---------------------------------------------------------------- Eval
test('Eval: a pick catches the versions whose outcome differs from the spec', () => {
  const e = roundsOf('parking-agent').eval;
  assert.deepEqual(Rules.catches(e, 'twohalf'), ['A']);
  assert.deepEqual(Rules.catches(e, 'night'), ['C']);
  assert.deepEqual(Rules.catches(e, 'workday'), []);
  assert.deepEqual(Rules.checkEval(e, ['workday']), { correct: false, mark: 'miss', caught: [], fresh: [] });
  assert.deepEqual(Rules.checkEval(e, ['workday', 'twohalf']), { correct: false, mark: 'hit', caught: ['A'], fresh: ['A'] });
  assert.equal(Rules.checkEval(e, ['workday', 'twohalf', 'sixtyone']).mark, 'miss', 'catching A again is no new flaw');
  assert.ok(Rules.checkEval(e, ['twohalf', 'night']).correct);
  assert.deepEqual(Rules.evalReview(e, ['workday', 'twohalf', 'night']).map((r) => r.worked), [false, true, true]);
  assert.equal(e.best, 2);
  assert.deepEqual(e.bestSets.map((s) => [...s].sort().join()).sort(), ['night,sixtyone', 'night,twohalf']);
});

test('Eval: the Sunday capstone has one scenario that catches both flaws', () => {
  const e = roundsOf('thermostat-future-self').eval;
  assert.deepEqual(Rules.catches(e, 'jul1030'), ['A', 'B']);
  assert.deepEqual(e.bestSets, [['jul1030']]);
  assert.deepEqual(Rules.checkEval(e, ['jul1030']), { correct: true, mark: 'hit', caught: ['A', 'B'], fresh: ['A', 'B'] });
});

test('Eval checks: sound versions pass everything, flaws are catchable, and the best fits the limit', () => {
  let c = fresh();
  day(c, 'parking-agent').eval.scenarios.find((s) => s.id === 'short').outcomes.B = '$3';
  assert.ok(checkContent(c).some((e) => /version B has no flaw but differs from the spec in "short"/.test(e)));
  c = fresh();
  for (const s of day(c, 'parking-agent').eval.scenarios) s.outcomes.C = s.expected;
  assert.ok(checkContent(c).some((e) => /no scenario catches version C/.test(e)));
  c = fresh();
  day(c, 'grading-peer').eval.pick_limit = 1;
  assert.ok(checkContent(c).some((e) => /takes 2 picks, more than the limit of 1/.test(e)));
  c = fresh();
  delete day(c, 'grading-peer').eval.scenarios[0].outcomes.A;
  assert.ok(checkContent(c).some((e) => /no outcome for version A/.test(e)));
  c = fresh();
  day(c, 'library-admin').eval.scenarios = day(c, 'library-admin').eval.scenarios.filter((s) => s.id === 'holiday');
  assert.ok(checkContent(c).some((e) => /five to eight scenarios/.test(e)));
});

test('the builder refuses a week with a day missing', () => {
  const c = fresh();
  c.days = c.days.filter((d) => d.day !== 3);
  assert.ok(checkContent(c).some((e) => /one day each for 1 \(Monday\) to 7/.test(e)));
  assert.throws(() => build({ content: c, previous: null }), /Content problems/);
});

// ---------------------------------------------------------------- the page and the site
test('a Lab page: noindex, lab.js, rules.js before game.js, lab: true, the three name ideas and a stable id', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /fables-core\/lab\.js/);
  assert.doesNotMatch(html, /property="og:image"/);
  assert.ok(html.indexOf('rules.js') < html.indexOf('game.js'));
  const js = readFileSync(join(ROOT, 'game.js'), 'utf8');
  assert.match(js, /lab: true/);
  assert.match(js, /const GAME_ID = 'lab-handoff'/);
  assert.match(js, /id: GAME_ID/);
  assert.deepEqual(JSON.parse(js.match(/nameIdeas: (\[.*\])/)[1].replace(/'/g, '"')), ['HandoffFables', 'DelegateFables', 'BriefFables']);
  assert.match(js, /feedbackUrl: 'https:\/\/github\.com\/Collegeville\/HandoffFables\/issues\/new/);
});

test('the spoiler notice is in the README and next to the puzzle data', () => {
  const notice = '> **Spoiler notice:** the puzzles and their answers are open content, and you\'re welcome to browse them. Reading ahead will spoil your own fun, so play first: [play HandoffFables](https://collegeville.github.io/HandoffFables/).';
  for (const f of ['README.md', 'puzzles/README.md', 'content/README.md']) assert.ok(readFileSync(join(ROOT, f), 'utf8').includes(notice), f);
});

test('the published site holds the game and its rules, not the content files', () => {
  const { buildSite } = require('../tools/build-site.js');
  const out = mkdtempSync(join(tmpdir(), 'handofffables-'));
  try {
    buildSite('2026-12-15', out);
    const files = readdirSync(out);
    assert.ok(files.includes('rules.js'));
    assert.ok(!files.includes('content') && !files.includes('tools') && !files.includes('test'));
    const w = {};
    new Function('window', readFileSync(join(out, 'puzzles', 'bank.js'), 'utf8'))(w);
    assert.equal(w.HANDOFFFABLES_BANK.set.length, 21);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('no email address or phone number in any file', () => {
  const walk = (d) => readdirSync(d).flatMap((f) => (['node_modules', '.git', 'dist'].includes(f) ? [] : statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  for (const f of walk(ROOT)) {
    if (!/\.(js|html|css|md|json|yml|txt)$/.test(f)) continue;
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, `${f} has an email address`);
    assert.doesNotMatch(text, /(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/, `${f} has a phone number`);
  }
});
