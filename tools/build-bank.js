#!/usr/bin/env node
// Builds the HandoffFables puzzles from content/: node tools/build-bank.js
//
// content/ holds the puzzles as data (see content/README.md): the recipients, the domains with
// their reference specs, and one file per day of the week, each a domain handed to one recipient,
// with its Spec, Chunk and Eval rounds. This builder checks every day mechanically and stops on any
// problem (see checkDay), then writes puzzles/bank.js:
//
//   set        the Fables Lab set: the seven days in order, Monday to Sunday, each day's Spec,
//              Chunk and Eval rounds as three consecutive parts (21 in all), labeled Spec 1,
//              Chunk 1, Eval 1, Spec 2 and so on. In the Lab they are handoffs 1 to 7.
//   unlimited  every round of every day again, on its own, for practice (concepts spec, chunk and
//              eval; the level is the day of the week, 1 Monday to 7 Sunday).
//
// The rules themselves (what counts as a right answer) are in rules.js, which the game also uses.
'use strict';
const { existsSync, readFileSync, readdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const Fables = require('../fables-core/fables.js');
const Rules = require('../rules.js');
const { parseYaml } = require('./yaml.js');

const ROOT = join(__dirname, '..');
const VARIABLE = 'HANDOFFFABLES_BANK';
const BANK_FILE = join(ROOT, 'puzzles', 'bank.js');
const SEED = 'handofffables';
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// The same small seeded shuffle as the other games, so menus aren't always "right answer first".
function shuffled(items, seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------- reading the content
function loadContent(root = ROOT) {
  const read = (file) => parseYaml(readFileSync(join(root, 'content', file), 'utf8'), `content/${file}`);
  const recipients = read('recipients.yml');
  const domains = read('domains.yml');
  const dir = join(root, 'content', 'days');
  const days = readdirSync(dir).filter((f) => f.endsWith('.yml')).sort().map((f) => ({ ...read(`days/${f}`), file: `content/days/${f}` }));
  return { recipients, domains, days };
}

// ---------------------------------------------------------------- the rounds as the game plays them
// The three rounds of one day, each a puzzle the game's render and check can draw.
function rounds(day, content) {
  const domain = content.domains.find((d) => d.id === day.domain);
  const who = content.recipients.find((r) => r.id === day.recipient);
  const common = {
    day: day.day,
    dayName: DAYS[day.day - 1],
    domain: domain.name,
    recipient: { title: who.title, name: who.name, need: who.need },
    request: day.request,
    reference: domain.reference,
    heading: `${domain.name}, for ${who.name}`,
    source: day.id,
  };
  const spec = {
    kind: 'spec',
    ...common,
    behaviors: shuffled(day.spec.behaviors.map((b) => ({ id: b.id, text: b.text, right: b.right === true })), `${SEED}:${day.id}:behaviors`),
    clauses: shuffled(day.spec.clauses.map((c) => ({ id: c.id, text: c.text, kind: c.kind, rejects: c.rejects, ...(c.note && { note: c.note }) })), `${SEED}:${day.id}:clauses`),
    maxAttempts: 3,
    moral: day.spec.moral,
  };
  const min = Rules.specMinimum(spec);
  spec.best = min.size;
  spec.bestSet = min.sets[0] ?? null;
  const chunk = {
    kind: 'chunk',
    ...common,
    cards: shuffled(day.chunk.cards.map((c) => ({ id: c.id, text: c.text, needs: c.needs ?? [], ...(c.why && { why: c.why }) })), `${SEED}:${day.id}:cards`),
    maxSize: who.chunk_max,
    sizeWhy: who.chunk_why,
    recipientName: who.name,
    example: day.chunk.example,
    maxAttempts: 3,
    moral: day.chunk.moral,
  };
  chunk.valid = Rules.validGroupings(chunk).length;
  const evalRound = {
    kind: 'eval',
    ...common,
    versions: day.eval.versions.map((v) => ({ id: v.id, text: v.text, ...(v.flaw && { flaw: v.flaw }) })),
    scenarios: day.eval.scenarios.map((s) => ({
      id: s.id, text: s.text, expected: String(s.expected),
      outcomes: Object.fromEntries(Object.entries(s.outcomes ?? {}).map(([k, v]) => [k, String(v)])),
    })),
    maxAttempts: day.eval.pick_limit,
    moral: day.eval.moral,
  };
  const best = Rules.evalMinimum(evalRound);
  evalRound.best = best.size;
  evalRound.bestSets = best.sets;
  return { spec, chunk, eval: evalRound };
}

// ---------------------------------------------------------------- the checks
// Every problem with one day, as plain sentences. An empty list means the day is sound.
function checkDay(day, content) {
  const errors = [];
  const at = day.file ?? day.id;
  const fail = (msg) => errors.push(`${at}: ${msg}`);
  const domain = content.domains.find((d) => d.id === day.domain);
  const who = content.recipients.find((r) => r.id === day.recipient);
  if (!Number.isInteger(day.day) || day.day < 1 || day.day > 7) fail('day must be 1 (Monday) to 7 (Sunday)');
  if (!domain) fail(`unknown domain "${day.domain}"`);
  if (!who) fail(`unknown recipient "${day.recipient}"`);
  if (!day.request) fail('no request');
  for (const part of ['spec', 'chunk', 'eval']) if (!day[part]) fail(`no ${part} round`);
  if (errors.length) return errors;
  const unique = (list, what) => {
    const ids = list.map((x) => x.id);
    const dup = ids.find((id, i) => ids.indexOf(id) !== i);
    if (dup) fail(`${what} id "${dup}" is used twice`);
    if (ids.some((id) => typeof id !== 'string' || !id)) fail(`a ${what} has no id`);
  };

  // Spec: one right behavior among three to five; every clause's kind matches what it rejects; at
  // least one vague clause and one that over-constrains; every wrong behavior can be ruled out by
  // a useful clause; and some set of clauses solves it (its smallest size is worked out).
  const s = day.spec;
  unique(s.behaviors ?? [], 'behavior');
  unique(s.clauses ?? [], 'clause');
  const right = (s.behaviors ?? []).filter((b) => b.right === true);
  if ((s.behaviors ?? []).length < 3 || s.behaviors.length > 5) fail('Spec: needs three to five candidate behaviors');
  if (right.length !== 1) fail('Spec: exactly one behavior must be the right one');
  if ((s.clauses ?? []).length < 5 || s.clauses.length > 8) fail('Spec: needs five to eight clauses');
  const behaviorIds = new Set((s.behaviors ?? []).map((b) => b.id));
  for (const c of s.clauses ?? []) {
    if (!Array.isArray(c.rejects)) { fail(`Spec: clause "${c.id}" needs a rejects list`); continue; }
    for (const r of c.rejects) if (!behaviorIds.has(r)) fail(`Spec: clause "${c.id}" rejects unknown behavior "${r}"`);
    // A useful clause may only state numbers the client gave: in the request or the right behavior (issue #3).
    if (c.kind === 'useful' && right.length === 1) {
      const given = `${day.request} ${right[0].text}`;
      for (const n of String(c.text).match(/\$?\d+(?:\.\d+)?/g) ?? []) if (!given.includes(n)) fail(`Spec: clause "${c.id}" says ${n}, which the client never gave (not in the request or the right behavior)`);
    }
    const kind = !c.rejects.length ? 'vague' : right[0] && c.rejects.includes(right[0].id) ? 'over' : 'useful';
    if (c.kind !== kind) fail(`Spec: clause "${c.id}" is marked ${c.kind} but is ${kind} (it rejects ${c.rejects.length ? c.rejects.join(', ') : 'nothing'})`);
    if (c.kind !== 'useful' && !c.note) fail(`Spec: ${c.kind} clause "${c.id}" needs a note saying why`);
  }
  if (!(s.clauses ?? []).some((c) => c.kind === 'vague')) fail('Spec: needs at least one vague clause (it rejects nothing)');
  if (!(s.clauses ?? []).some((c) => c.kind === 'over')) fail('Spec: needs at least one over-constraining clause (it rejects the right behavior)');
  if (!s.moral) fail('Spec: no moral');
  if (errors.length) return errors;
  for (const b of s.behaviors) if (!b.right && !s.clauses.some((c) => c.kind === 'useful' && c.rejects.includes(b.id))) fail(`Spec: no useful clause rules out "${b.id}"`);
  if (errors.length) return errors;
  const r = rounds(day, content);
  if (r.spec.best == null) fail('Spec: no set of clauses admits the right behavior and rejects every wrong one');

  // Chunk: six to ten cards; needs name real cards, with a reason; the example grouping is valid;
  // the tempting grouping places every card and fails; and some groupings fail.
  const k = day.chunk;
  unique(k.cards ?? [], 'card');
  if ((k.cards ?? []).length < 6 || k.cards.length > 10) fail('Chunk: needs six to ten cards');
  const cardIds = new Set((k.cards ?? []).map((c) => c.id));
  for (const c of k.cards ?? []) {
    for (const n of c.needs ?? []) if (!cardIds.has(n)) fail(`Chunk: card "${c.id}" needs unknown card "${n}"`);
    if ((c.needs ?? []).length && !c.why) fail(`Chunk: card "${c.id}" needs others but has no why`);
  }
  const placesAll = (g) => Array.isArray(g) && g.flat().length === cardIds.size && [...cardIds].every((id) => g.flat().includes(id));
  if (!placesAll(k.example)) fail('Chunk: the example must place every card exactly once');
  else {
    const p = Rules.chunkProblems(r.chunk, k.example);
    if (p.length) fail(`Chunk: the example grouping breaks a rule: ${p[0].text}`);
  }
  if (!placesAll(k.tempting)) fail('Chunk: the tempting grouping must place every card exactly once');
  else if (!Rules.chunkProblems(r.chunk, k.tempting).length) fail('Chunk: the tempting grouping is valid, so it tempts nobody');
  const tries = Rules.allGroupings([...cardIds]).filter((g) => g.length >= Rules.MIN_CHUNKS).length;
  if (!r.chunk.valid) fail('Chunk: no grouping is valid');
  else if (r.chunk.valid === tries) fail('Chunk: every grouping is valid');
  if (!k.moral) fail('Chunk: no moral');

  // Eval: three versions, one or two flawed (each names its flaw); five to eight scenarios with an
  // outcome for every version; the sound versions pass every scenario; every flawed version is
  // caught by some scenario; at least one scenario catches nothing; and the fewest picks that
  // catch every flaw (a minimum set cover) fit within the pick limit.
  const e = day.eval;
  unique(e.versions ?? [], 'version');
  unique(e.scenarios ?? [], 'scenario');
  if ((e.versions ?? []).length !== 3) fail('Eval: needs three versions');
  const flawed = (e.versions ?? []).filter((v) => v.flaw);
  if (flawed.length < 1 || flawed.length > 2) fail('Eval: one or two versions must be flawed');
  if ((e.scenarios ?? []).length < 5 || e.scenarios.length > 8) fail('Eval: needs five to eight scenarios');
  for (const sc of e.scenarios ?? []) {
    if (sc.expected == null) fail(`Eval: scenario "${sc.id}" has no expected outcome`);
    for (const v of e.versions ?? []) if (sc.outcomes?.[v.id] == null) fail(`Eval: scenario "${sc.id}" has no outcome for version ${v.id}`);
    for (const key of Object.keys(sc.outcomes ?? {})) if (!(e.versions ?? []).some((v) => v.id === key)) fail(`Eval: scenario "${sc.id}" has an outcome for unknown version ${key}`);
  }
  if (errors.length) return errors;
  for (const v of e.versions.filter((x) => !x.flaw)) {
    const off = e.scenarios.filter((sc) => String(sc.outcomes[v.id]) !== String(sc.expected));
    if (off.length) fail(`Eval: version ${v.id} has no flaw but differs from the spec in "${off[0].id}"`);
  }
  for (const v of flawed) if (!e.scenarios.some((sc) => Rules.catches(r.eval, sc.id).includes(v.id))) fail(`Eval: no scenario catches version ${v.id}`);
  if (!e.scenarios.some((sc) => !Rules.catches(r.eval, sc.id).length)) fail('Eval: at least one scenario should catch nothing, so the round can show a redundant check');
  if (!Number.isInteger(e.pick_limit) || e.pick_limit < 1) fail('Eval: pick_limit must be a whole number');
  else if (r.eval.best != null && r.eval.best > e.pick_limit) fail(`Eval: catching every flaw takes ${r.eval.best} picks, more than the limit of ${e.pick_limit}`);
  if (!e.moral) fail('Eval: no moral');
  return errors;
}

// Every problem with the content as a whole.
function checkContent(content) {
  const errors = [];
  for (const d of content.domains) if (!d.id || !d.name || !d.reference) errors.push(`content/domains.yml: domain "${d.id}" needs an id, a name and a reference spec`);
  for (const p of content.recipients) if (!p.id || !p.name || !p.need || !Number.isInteger(p.chunk_max) || !p.chunk_why) errors.push(`content/recipients.yml: recipient "${p.id}" needs an id, a name, a need, chunk_max and chunk_why`);
  for (const d of content.days) errors.push(...checkDay(d, content));
  const numbers = content.days.map((d) => d.day).sort();
  if (numbers.join() !== '1,2,3,4,5,6,7') errors.push(`content/days: the week needs one day each for 1 (Monday) to 7 (Sunday); found ${numbers.join(', ')}`);
  const ids = content.days.map((d) => d.id);
  if (new Set(ids).size !== ids.length) errors.push('content/days: two days share an id');
  return errors;
}

// ---------------------------------------------------------------- the bank
const ROUNDS = [['spec', 'Spec', 'a'], ['chunk', 'Chunk', 'b'], ['eval', 'Eval', 'c']];

function loadBank(file = BANK_FILE) {
  if (!existsSync(file)) return null;
  const sandbox = {};
  new Function('window', readFileSync(file, 'utf8'))(sandbox);
  return sandbox[VARIABLE] ?? null;
}

function build({ content = loadContent(), previous = loadBank() } = {}) {
  const errors = checkContent(content);
  if (errors.length) throw new Error(`Content problems:\n- ${errors.join('\n- ')}`);
  const days = [...content.days].sort((a, b) => a.day - b.day);
  const set = [];
  const unlimited = [];
  days.forEach((day) => {
    const r = rounds(day, content);
    const n = String(day.day).padStart(4, '0');
    for (const [key, label, letter] of ROUNDS) {
      set.push({ id: `hf-d-${n}${letter}`, label: `${label} ${day.day}`, ...r[key] });
      unlimited.push({
        id: `hf-u-${String(unlimited.length + 1).padStart(4, '0')}`, serial: unlimited.length + 1,
        concept: key, level: day.day, difficulty: day.day, label, ...r[key],
      });
    }
  });
  // Puzzle versions: 1 for a new puzzle, up by one whenever a puzzle's content changes.
  const versioned = Fables.versionPuzzles({ daily: set, unlimited }, { daily: previous?.set, unlimited: previous?.unlimited });
  const bank = { game: 'HandoffFables', seed: SEED, generator: 'build-bank.js v1', set: versioned.daily, daily: [], unlimited: versioned.unlimited };
  const { ok, errors: bankErrors } = Fables.validateBank(bank, { ramp: false });
  if (!ok) throw new Error(`Puzzle bank problems:\n- ${bankErrors.join('\n- ')}`);
  return bank;
}

// One line per day, for the build's summary and the pull request.
function summary(bank) {
  const lines = [];
  for (let i = 0; i < bank.set.length; i += 3) {
    const [s, c, e] = bank.set.slice(i, i + 3);
    const flaws = e.versions.filter((v) => v.flaw).length;
    lines.push(`${s.day} ${s.dayName}: ${s.domain}, for ${s.recipient.name}. Spec: ${s.behaviors.length} behaviors, ${s.clauses.length} clauses, best ${s.best}. `
      + `Chunk: ${c.cards.length} cards, chunks of ${c.maxSize} or fewer, ${c.valid} valid grouping${c.valid === 1 ? '' : 's'}. `
      + `Eval: ${flaws} flawed of 3, ${e.scenarios.length} scenarios, best ${e.best} of ${e.maxAttempts} picks.`);
  }
  return lines;
}

module.exports = { build, loadContent, checkContent, checkDay, rounds, loadBank, summary, shuffled, VARIABLE, BANK_FILE, DAYS };

if (require.main === module) {
  try {
    const bank = build();
    writeFileSync(BANK_FILE, `// Generated by tools/build-bank.js from content/. Do not edit by hand.\nwindow.${VARIABLE} = ${JSON.stringify(bank, null, 1)};\n`);
    console.log(`puzzles/bank.js: a set of ${bank.set.length} rounds (7 days of 3) and ${bank.unlimited.length} Unlimited.`);
    for (const line of summary(bank)) console.log(`  ${line}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
