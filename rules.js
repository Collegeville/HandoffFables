// The rules of the three rounds, shared by the game (in the browser) and the builder and tests (in
// Node), so the answer the builder checks is the answer the game accepts.
//
//   Spec:  the player's answer is a list of clause ids. A behavior is admitted unless a chosen clause
//          rejects it. Correct when the right behavior is admitted and every wrong one is rejected:
//          'hit' with the fewest clauses possible, 'near' with more (still solved), else 'miss'.
//   Chunk: the answer is a list of chunks, each a list of card ids. Any grouping is accepted if it
//          has 2 to 4 chunks, no chunk is over the recipient's size, and every "needs" between two
//          cards stays inside one chunk. 'hit' if valid, 'miss' with the rules it breaks.
//   Eval:  the answer is every scenario picked so far, in order. A version is caught by a scenario
//          when its outcome differs from the spec's. Correct once every flawed version is caught;
//          'hit' if this pick caught a new flaw, else 'miss'.
// Code: MIT, (c) 2026 Michael A. Heroux.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HandoffRules = api;
}(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  // Every subset of a list, smallest first.
  function subsets(list) {
    const out = [];
    for (let mask = 0; mask < 1 << list.length; mask++) out.push(list.filter((_, i) => mask & (1 << i)));
    return out.sort((a, b) => a.length - b.length);
  }

  // ---------------------------------------------------------------- Spec
  // { behaviorId: true if the chosen clauses admit it }
  function admitted(round, picked) {
    const chosen = round.clauses.filter((c) => picked.includes(c.id));
    return Object.fromEntries(round.behaviors.map((b) => [b.id, !chosen.some((c) => c.rejects.includes(b.id))]));
  }

  // What the chosen clauses get wrong: wrong behaviors that slip through, right ones ruled out.
  function specProblems(round, picked) {
    const a = admitted(round, picked);
    return {
      slipped: round.behaviors.filter((b) => !b.right && a[b.id]).map((b) => b.id),
      ruledOut: round.behaviors.filter((b) => b.right && !a[b.id]).map((b) => b.id),
    };
  }

  // Every smallest set of clauses that works.
  function specMinimum(round) {
    const ok = subsets(round.clauses.map((c) => c.id)).filter((s) => {
      const p = specProblems(round, s);
      return !p.slipped.length && !p.ruledOut.length;
    });
    if (!ok.length) return { size: null, sets: [] };
    return { size: ok[0].length, sets: ok.filter((s) => s.length === ok[0].length) };
  }

  function checkSpec(round, picked) {
    const p = specProblems(round, picked);
    const correct = !p.slipped.length && !p.ruledOut.length;
    const best = round.best ?? specMinimum(round).size;
    return { correct, mark: correct ? (picked.length <= best ? 'hit' : 'near') : 'miss', ...p };
  }

  // ---------------------------------------------------------------- Chunk
  const MIN_CHUNKS = 2;
  const MAX_CHUNKS = 4;

  // Each broken rule, in plain words for the player: { rule, text }.
  function chunkProblems(round, groups) {
    const name = Object.fromEntries(round.cards.map((c) => [c.id, c.text]));
    const where = new Map();
    groups.forEach((g, i) => g.forEach((id) => where.set(id, i)));
    const problems = [];
    const missing = round.cards.filter((c) => !where.has(c.id));
    if (missing.length) problems.push({ rule: 'missing', text: `Every card needs a chunk: “${name[missing[0].id]}” has none.` });
    if (groups.length < MIN_CHUNKS) problems.push({ rule: 'count', text: 'Use at least two chunks: one chunk is the whole job, not a handoff.' });
    if (groups.length > MAX_CHUNKS) problems.push({ rule: 'count', text: 'Use at most four chunks.' });
    groups.forEach((g, i) => {
      if (g.length > round.maxSize) problems.push({ rule: 'size', chunk: i, text: `Chunk ${i + 1} has ${g.length} cards; for ${round.recipientName}, keep each chunk to ${round.maxSize} or fewer.` });
    });
    for (const c of round.cards) {
      const split = (c.needs ?? []).filter((n) => where.has(c.id) && where.has(n) && where.get(c.id) !== where.get(n));
      if (split.length) {
        const them = split.map((n) => `“${name[n]}”`).join(' and ');
        problems.push({ rule: 'needs', card: c.id, needs: split, text: `“${c.text}” needs ${them}, but ${split.length === 1 ? 'they’re' : 'they’re all'} not in one chunk. ${c.why}` });
      }
    }
    return problems;
  }

  function checkChunk(round, groups) {
    const problems = chunkProblems(round, groups);
    return { correct: !problems.length, mark: problems.length ? 'miss' : 'hit', problems };
  }

  // Every way to put the cards into 1 to `most` chunks (set partitions, as restricted growth strings).
  function allGroupings(ids, most = MAX_CHUNKS) {
    const out = [];
    const label = [];
    (function place(i, used) {
      if (i === ids.length) {
        const groups = Array.from({ length: used }, () => []);
        ids.forEach((id, k) => groups[label[k]].push(id));
        out.push(groups);
        return;
      }
      for (let g = 0; g <= Math.min(used, most - 1); g++) {
        label[i] = g;
        place(i + 1, Math.max(used, g + 1));
      }
    }(0, 0));
    return out;
  }

  function validGroupings(round) {
    return allGroupings(round.cards.map((c) => c.id)).filter((g) => !chunkProblems(round, g).length);
  }

  // ---------------------------------------------------------------- Eval
  // The versions a scenario catches: those whose outcome differs from the spec's.
  function catches(round, scenarioId) {
    const s = round.scenarios.find((x) => x.id === scenarioId);
    return s ? round.versions.filter((v) => s.outcomes[v.id] !== s.expected).map((v) => v.id) : [];
  }

  const flawed = (round) => round.versions.filter((v) => v.flaw).map((v) => v.id);

  function caughtBy(round, picks) {
    return new Set(picks.flatMap((id) => catches(round, id)));
  }

  function checkEval(round, picks) {
    const before = caughtBy(round, picks.slice(0, -1));
    const now = caughtBy(round, picks);
    const fresh = [...now].filter((v) => !before.has(v));
    const correct = flawed(round).every((v) => now.has(v));
    return { correct, mark: fresh.length ? 'hit' : 'miss', caught: [...now], fresh };
  }

  // The fewest scenarios that catch every flawed version (a minimum set cover).
  function evalMinimum(round) {
    const need = flawed(round);
    const ok = subsets(round.scenarios.map((s) => s.id)).filter((set) => {
      const c = caughtBy(round, set);
      return need.every((v) => c.has(v));
    });
    if (!ok.length) return { size: null, sets: [] };
    return { size: ok[0].length, sets: ok.filter((s) => s.length === ok[0].length) };
  }

  // After the round: which picks did the work (caught a flaw no earlier pick had) and which were
  // redundant, in the order picked.
  function evalReview(round, picks) {
    const seen = new Set();
    return picks.map((id) => {
      const fresh = catches(round, id).filter((v) => !seen.has(v));
      fresh.forEach((v) => seen.add(v));
      return { id, worked: fresh.length > 0, fresh };
    });
  }

  return {
    MIN_CHUNKS, MAX_CHUNKS, subsets,
    admitted, specProblems, specMinimum, checkSpec,
    chunkProblems, checkChunk, allGroupings, validGroupings,
    catches, flawed, caughtBy, checkEval, evalMinimum, evalReview,
  };
}));
