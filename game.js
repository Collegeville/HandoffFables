// HandoffFables (working names: HandoffFables, DelegateFables, BriefFables): a Fables Lab experiment
// in directing work. Built on FablesCore, which does the page shell, the Lab set played part by part
// with Play again, Give feedback, sharing, Unlimited, Stats and Help. This file draws the three
// rounds and checks them with rules.js (the same rules the builder checks the puzzles with):
//
//   Spec   toggle clauses; each candidate behavior shows a live tick or cross; "Check my spec".
//   Chunk  tap a card, then tap a chunk (dragging works too); "Check my chunks".
//   Eval   each scenario pick shows how every version behaves; the pick limit is the part's tries.
//
// Progress is kept under the stable id lab-handoff, which never changes, even if the game is
// promoted and renamed. Code: MIT, © 2026 Michael A. Heroux.
(function () {
  'use strict';
  const bank = window.HANDOFFFABLES_BANK;
  const Rules = window.HandoffRules;
  const GAME_ID = 'lab-handoff';
  const ROUND_NAMES = { spec: 'Spec', chunk: 'Chunk', eval: 'Eval' };

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...children.flat().filter((c) => c != null && c !== false));
    return node;
  }
  const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

  // The player's answers for a finished puzzle, for the results screen and the share note: the
  // answers seen by check this visit, or the core's saved state from an earlier one.
  const seen = new Map();
  function answersFor(puzzle) {
    try {
      const saved = JSON.parse(window.localStorage.getItem(`fables:${GAME_ID}:state:${puzzle.id}`) ?? 'null');
      if (saved?.answers?.length) return saved.answers;
    } catch { /* storage blocked: use what this visit saw */ }
    return seen.get(puzzle.id) ?? [];
  }

  // Local, unsubmitted choices (selected clauses, card places), kept across the core's redraws.
  const ui = new Map();

  // ---------------------------------------------------------------- shared pieces
  function header(p) {
    return el('section', { class: 'hf-brief', 'aria-label': 'The handoff' },
      el('p', { class: 'hf-meta' }, el('span', { class: 'hf-round' }, ROUND_NAMES[p.kind]), ` Handoff ${p.day} of 7 · ${p.heading}`),
      el('p', { class: 'hf-who' }, el('strong', {}, `${p.recipient.title}: `), p.recipient.need),
      el('p', { class: 'hf-request' }, el('span', { class: 'hf-label' }, 'The request: '), `“${p.request}”`));
  }
  const specBox = (p, open = false) => el('details', { class: 'hf-spec', open },
    el('summary', {}, 'The spec'), el('p', {}, p.reference));
  const afterBox = (...children) => el('section', { class: 'hf-after', 'aria-label': 'How it went' }, ...children);
  const textOf = (list, id) => list.find((x) => x.id === id)?.text ?? id;

  // ---------------------------------------------------------------- Spec
  function renderSpec(p, area, play) {
    const last = play.answers[play.answers.length - 1];
    let state = ui.get(p.id);
    if (!state || state.after !== play.answers.length) {
      state = { picked: new Set(last ?? []), after: play.answers.length };
      ui.set(p.id, state);
    }
    const picked = play.done ? new Set(last ?? []) : state.picked;
    const admitted = Rules.admitted(p, [...picked]);
    const redraw = () => { area.replaceChildren(); renderSpec(p, area, play); };

    const behaviors = el('ul', { class: 'hf-behaviors', 'aria-label': 'Candidate behaviors' }, p.behaviors.map((b) => {
      const fits = admitted[b.id];
      const good = fits === b.right;
      return el('li', { class: `hf-behavior ${good ? 'is-good' : 'is-off'}`, 'aria-label': `${b.text} ${b.right ? 'The client wants this.' : 'The client would reject this.'} ${fits ? 'Your spec allows it.' : 'Your spec rules it out.'}` },
        el('span', { class: `hf-fit ${fits ? 'yes' : 'no'}`, 'aria-hidden': 'true' }, fits ? '✓' : '✗'),
        el('span', { class: 'hf-btext', 'aria-hidden': 'true' }, b.text,
          ' ', el('span', { class: `hf-client ${b.right ? 'want' : 'reject'}` }, b.right ? 'Client wants this' : 'Client rejects')));
    }));

    const kindNote = { useful: 'Rules something out', vague: 'Vague: rules nothing out', over: 'Too strict: rules out the right one' };
    const clauses = el('ul', { class: 'hf-clauses', 'aria-label': 'Clauses you can add' }, p.clauses.map((c) => {
      const on = picked.has(c.id);
      return el('li', {},
        el('button', {
          type: 'button', class: `hf-clause${on ? ' on' : ''}`, 'aria-pressed': on ? 'true' : 'false', disabled: play.done,
          onclick: () => { if (on) state.picked.delete(c.id); else state.picked.add(c.id); redraw(); },
        }, el('span', { class: 'hf-tick', 'aria-hidden': 'true' }, on ? '☑' : '☐'), el('span', {}, c.text)),
        play.done ? el('p', { class: `hf-kind ${c.kind}` }, kindNote[c.kind], c.note ? `. ${c.note}` : '.') : null);
    }));

    const out = [header(p), el('p', { class: 'hf-ask' }, 'Add clauses until only the behavior the client wants fits.'), behaviors,
      el('p', { class: 'hf-sub' }, 'Clauses'), clauses];

    if (play.answers.length && !play.done) out.push(specFeedback(p, last, play));
    if (!play.done) {
      out.push(el('p', { class: 'hf-actions' }, el('button', {
        type: 'button', class: 'fables-button hf-check', disabled: !picked.size,
        onclick: () => play.submit([...state.picked].sort()),
      }, picked.size ? `Check my spec (${plural(picked.size, 'clause')})` : 'Pick a clause to start')));
    } else out.push(specDone(p, last, play.solved));
    area.append(...out);
  }

  function specFeedback(p, answer) {
    const r = Rules.checkSpec(p, answer);
    return el('div', { class: 'hf-feedback', role: 'status' },
      el('p', {}, el('strong', {}, 'Your last spec: ')),
      r.slipped.length ? el('p', {}, 'Slipped through: ', r.slipped.map((id) => `“${textOf(p.behaviors, id)}”`).join(' ')) : null,
      r.ruledOut.length ? el('p', {}, 'Wrongly ruled out: ', r.ruledOut.map((id) => `“${textOf(p.behaviors, id)}”`).join(' ')) : null);
  }

  function specDone(p, answer = [], solved) {
    const r = Rules.checkSpec(p, answer);
    return afterBox(
      solved
        ? el('p', {}, r.mark === 'hit' ? `You used ${plural(answer.length, 'clause')}, the fewest possible.` : `It works, with ${plural(answer.length, 'clause')}; ${p.best} would do.`)
        : el('p', {}, 'Your spec didn’t quite pin it down.'),
      el('p', {}, `A shortest spec (${plural(p.best, 'clause')}): `, p.bestSet.map((id) => `“${textOf(p.clauses, id)}”`).join(' ')),
      el('p', { class: 'hf-reference' }, el('strong', {}, 'The reference spec: '), p.reference));
  }

  // ---------------------------------------------------------------- Chunk
  const SLOTS = Rules.MAX_CHUNKS;

  function renderChunk(p, area, play) {
    const last = play.answers[play.answers.length - 1];
    let state = ui.get(p.id);
    if (!state || state.after !== play.answers.length) {
      const where = {};
      (last ?? []).forEach((g, i) => g.forEach((id) => { where[id] = i; }));
      state = { where, selected: null, after: play.answers.length };
      ui.set(p.id, state);
    }
    const redraw = () => { area.replaceChildren(); renderChunk(p, area, play); };
    const place = (id, slot) => {
      if (slot < 0) delete state.where[id]; else state.where[id] = slot;
      state.selected = null;
      redraw();
    };
    const broken = play.done ? new Set() : new Set(last ? Rules.chunkProblems(p, last).filter((x) => x.rule === 'needs').flatMap((x) => [x.card, ...x.needs]) : []);

    const card = (c) => el('li', {}, el('button', {
      type: 'button',
      class: `hf-card${state.selected === c.id ? ' selected' : ''}${broken.has(c.id) ? ' broken' : ''}`,
      'aria-pressed': state.selected === c.id ? 'true' : 'false',
      disabled: play.done,
      draggable: play.done ? null : 'true',
      ondragstart: (ev) => { ev.dataTransfer.setData('text/plain', c.id); state.selected = c.id; },
      onclick: () => { state.selected = state.selected === c.id ? null : c.id; redraw(); },
    }, c.text));

    const target = (slot, title, count) => el('button', {
      type: 'button', class: 'hf-target', disabled: play.done || !state.selected,
      'aria-label': state.selected ? `Move “${textOf(p.cards, state.selected)}” to ${title}` : `${title}, ${plural(count, 'card')}`,
      onclick: () => place(state.selected, slot),
    }, el('span', {}, title), el('span', { class: 'hf-count' }, state.selected ? 'Put here' : plural(count, 'card')));

    const dropZone = (node, slot) => {
      if (play.done) return node;
      node.addEventListener('dragover', (ev) => ev.preventDefault());
      node.addEventListener('drop', (ev) => { ev.preventDefault(); const id = ev.dataTransfer.getData('text/plain'); if (id) place(id, slot); });
      return node;
    };

    const inSlot = (slot) => p.cards.filter((c) => (state.where[c.id] ?? -1) === slot);
    const tray = inSlot(-1);
    const boxes = Array.from({ length: SLOTS }, (_, i) => {
      const cards = inSlot(i);
      const over = cards.length > p.maxSize;
      return dropZone(el('section', { class: `hf-chunk${over ? ' over' : ''}`, 'aria-label': `Chunk ${i + 1}` },
        target(i, `Chunk ${i + 1}`, cards.length),
        el('ul', { class: 'hf-cards' }, cards.map(card))), i);
    });

    const out = [header(p), specBox(p),
      el('p', { class: 'hf-ask' }, `Group the cards into 2 to 4 chunks that can each be handed off and checked alone. For ${p.recipientName}, at most ${plural(p.maxSize, 'card')} a chunk.`),
      el('p', { class: 'hf-why-size' }, p.sizeWhy)];
    if (!play.done) {
      out.push(dropZone(el('section', { class: 'hf-tray', 'aria-label': 'Cards not placed yet' },
        tray.length || state.selected ? target(-1, 'Not placed yet', tray.length) : null,
        tray.length ? el('ul', { class: 'hf-cards' }, tray.map(card)) : null,
        !tray.length && !state.selected ? el('p', { class: 'hf-hint' }, 'Every card is placed. Tap one to move it.') : null), -1));
      out.push(el('p', { class: 'hf-hint' }, state.selected ? 'Now tap a chunk to put the card there.' : 'Tap a card, then tap a chunk.'));
    }
    out.push(el('div', { class: 'hf-chunks' }, boxes));
    const groups = () => Array.from({ length: SLOTS }, (_, i) => inSlot(i).map((c) => c.id)).filter((g) => g.length);

    if (play.answers.length && !play.done) {
      out.push(el('div', { class: 'hf-feedback', role: 'status' },
        el('p', {}, el('strong', {}, 'Your last grouping: ')),
        el('ul', {}, Rules.chunkProblems(p, last).map((x) => el('li', {}, x.text)))));
    }
    if (!play.done) {
      const ready = !tray.length;
      out.push(el('p', { class: 'hf-actions' }, el('button', {
        type: 'button', class: 'fables-button hf-check', disabled: !ready,
        onclick: () => play.submit(groups()),
      }, ready ? 'Check my chunks' : `Place every card (${tray.length} left)`)));
    } else out.push(chunkDone(p, play.solved));
    area.append(...out);
  }

  function chunkDone(p, solved) {
    const needs = p.cards.flatMap((c) => c.needs.map((n) => ({ c, n })));
    return afterBox(
      el('p', {}, solved ? 'Your chunks hold up: each can be handed off and checked on its own.' : 'Here is a grouping that holds up.'),
      solved ? null : el('ol', { class: 'hf-example' }, p.example.map((g) => el('li', {}, g.map((id) => textOf(p.cards, id)).join(' · ')))),
      el('p', {}, `${plural(p.valid, 'grouping')} ${p.valid === 1 ? 'works' : 'work'} here. The hidden dependencies:`),
      el('ul', { class: 'hf-needs' }, needs.map(({ c, n }) => el('li', {}, `“${c.text}” needs “${textOf(p.cards, n)}”. `, c.why))));
  }

  // ---------------------------------------------------------------- Eval
  function renderEval(p, area, play) {
    const picks = play.answers[play.answers.length - 1] ?? [];
    const caught = Rules.caughtBy(p, picks);
    const versions = el('ul', { class: 'hf-versions', 'aria-label': 'Versions of the system' }, p.versions.map((v) => {
      const got = caught.has(v.id);
      return el('li', { class: `hf-version${got ? ' caught' : ''}` },
        el('span', { class: 'hf-vid' }, v.id),
        el('span', {}, v.text, got ? el('strong', { class: 'hf-caught' }, ' Caught: it differs from the spec.') : null,
          play.done && v.flaw ? el('span', { class: 'hf-flaw' }, ` Its flaw: ${v.flaw}`) : null,
          play.done && !v.flaw ? el('span', { class: 'hf-sound' }, ' Sound: it follows the spec.') : null));
    }));

    const results = picks.length ? el('ol', { class: 'hf-results', 'aria-label': 'What your picks showed' }, picks.map((id) => {
      const s = p.scenarios.find((x) => x.id === id);
      return el('li', {},
        el('p', { class: 'hf-stext' }, s.text),
        el('p', { class: 'hf-row' },
          el('span', { class: 'hf-expect' }, `Spec: ${s.expected}`),
          p.versions.map((v) => {
            const off = s.outcomes[v.id] !== s.expected;
            return el('span', { class: `hf-out${off ? ' off' : ''}` }, `${v.id}: ${s.outcomes[v.id]}${off ? ' ✗' : ''}`);
          })));
    })) : null;

    const left = play.attemptsLeft;
    const menu = el('ul', { class: 'hf-scenarios', 'aria-label': 'Scenarios to try' }, p.scenarios.map((s) => el('li', {},
      el('button', {
        type: 'button', class: `hf-scenario${picks.includes(s.id) ? ' picked' : ''}`, disabled: play.done || picks.includes(s.id),
        onclick: () => play.submit([...picks, s.id]),
      }, s.text))));

    const out = [header(p), specBox(p),
      el('p', { class: 'hf-ask' }, 'Three versions were built from this spec, and some may be quietly wrong. Pick scenarios to catch every flawed version.'),
      versions];
    if (results) out.push(el('p', { class: 'hf-sub' }, 'What your picks showed'), results);
    if (!play.done) out.push(el('p', { class: 'hf-sub' }, `Pick a scenario (${plural(left, 'pick')} left)`), menu);
    else out.push(evalDone(p, picks, play.solved));
    area.append(...out);
  }

  function evalDone(p, picks, solved) {
    const review = Rules.evalReview(p, picks);
    const missed = Rules.flawed(p).filter((v) => !Rules.caughtBy(p, picks).has(v));
    const example = p.bestSets[0].map((id) => `“${textOf(p.scenarios, id)}”`).join(' and ');
    return afterBox(
      el('p', {}, solved ? `Every flaw caught, in ${plural(picks.length, 'pick')}.` : `Not caught: version ${missed.join(' and ')}.`),
      el('ul', { class: 'hf-review' }, review.map((r) => el('li', { class: r.worked ? 'worked' : 'redundant' },
        el('strong', {}, r.worked ? 'Did the work: ' : 'Redundant: '), textOf(p.scenarios, r.id),
        r.worked ? ` (caught ${r.fresh.join(' and ')})` : ''))),
      el('p', {}, `Best possible: ${plural(p.best, 'pick')}, such as ${example}`));
  }

  // ---------------------------------------------------------------- the results screen
  // The board can be reopened from the results screen; this repeats its "how it went" summary.
  function doneSummary(p) {
    const answers = answersFor(p);
    const last = answers[answers.length - 1];
    if (!last) return [];
    if (p.kind === 'spec') return [specDone(p, last, Rules.checkSpec(p, last).correct)];
    if (p.kind === 'chunk') return [chunkDone(p, Rules.checkChunk(p, last).correct)];
    return [evalDone(p, last, Rules.checkEval(p, last).correct)];
  }

  // Keep the 21 part buttons on one scrolling row with the current one in view.
  function scrollSteps() {
    window.requestAnimationFrame(() => {
      const row = document.querySelector('.fables-steps');
      const now = row?.querySelector('.fables-step.viewing');
      if (row && now) row.scrollLeft = now.offsetLeft - row.offsetLeft - (row.clientWidth - now.offsetWidth) / 2;
    });
  }

  // After any finished round: a quiet way to send feedback without finishing the whole set.
  // The panel opens with "About handoff N, Round: " in its comment box, so each note says which round it is about.
  function feedbackRow(p) {
    const open = () => {
      window.FablesLab.feedback({ games: [{ id: GAME_ID, names: ['HandoffFables', 'DelegateFables', 'BriefFables'] }], game: GAME_ID });
      const box = document.querySelector('.fables-lab-sheet textarea[aria-label="Anything else?"]');
      if (box && !box.value) {
        box.value = `About handoff ${p.day} (${p.heading}), ${ROUND_NAMES[p.kind]}: `;
        box.dispatchEvent(new Event('input'));
      }
    };
    return el('p', { class: 'hf-feedback' }, 'Thoughts on this round? ',
      el('button', { type: 'button', class: 'fables-button secondary', onclick: open }, 'Give feedback'));
  }

  Fables.start({
    game: {
      id: GAME_ID, // stable: storage keys use it; never change it
      name: 'HandoffFables',
      nameIdeas: ['HandoffFables', 'DelegateFables', 'BriefFables'],
      lab: true,
      tagline: 'Learn to direct work: spec it, chunk it, check it',
      icon: 'icons/icon.svg',
      color: '#57534e',
      colorDark: '#7dd3fc',
      year: 2026,
      maxAttempts: 3,
      url: 'https://collegeville.github.io/HandoffFables/',
      version: bank.version,
      feedbackUrl: 'https://github.com/Collegeville/HandoffFables/issues/new?title=Puzzle%20{id}%20({serial})',
      conceptLabels: { spec: 'Spec (SpecFables)', chunk: 'Chunk (ChunkFables)', eval: 'Eval (EvalFables)' },
      levelLabels: { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday', 7: 'Sunday' },
      messages: {
        solved: ['Spec it, chunk it, check it: you directed the work.', 'Clear handoffs, every one.'],
        some: ['Some handoffs landed. The others are worth a second look.', 'Every round you missed is a lesson in directing work.'],
        missed: ['Directing work is a skill; this is where it starts.', 'Look back at each round: the lesson is in what slipped through.'],
      },
      help: `
        <h2>How to play</h2>
        <p>Each day, one everyday job is handed to someone: an admin, a research student, an AI
        agent, a contractor, a colleague, a volunteer or your future self. Who gets the work
        changes what they need from you. You play three short rounds on the same job.</p>
        <p><strong>Spec.</strong> Turn a vague request into a clear spec. Tap clauses to add them;
        each candidate behavior shows ✓ if your spec allows it and ✗ if it rules it out. The client
        says which one they want. Win by allowing only that one, with as few clauses as you can.
        Some clauses are vague and rule out nothing; some are too strict and rule out the right one.
        A green square means the fewest clauses, yellow means it works with extra ones.</p>
        <p><strong>Chunk.</strong> Break the job into 2 to 4 chunks that could each be handed off and
        checked on their own. Tap a card, then tap a chunk. Some cards secretly depend on others; a
        chunk that splits them can't be checked alone. Each recipient also has a largest chunk they
        can take.</p>
        <p><strong>Eval.</strong> Three versions were built from the spec, and some are quietly
        wrong. Pick scenarios: each shows how every version behaves. A version that differs from the
        spec is caught. Catch every flawed one before your picks run out, and afterwards see which
        picks did the work.</p>
        <p>Each round starts fresh from the right spec, so one mistake never spoils the day. Every
        round is in <strong>Unlimited</strong> too, to practice one skill at a time.</p>
        <p>This is a <strong>Fables Lab</strong> experiment: a first try at a new game idea. Its
        puzzles may change or reset. After any round, or when you finish, <strong>Give feedback</strong>
        helps you write a note to the person who invited you.</p>`,
      about: `
        <h2>Learn to direct work</h2>
        <p>More and more work is done by someone else: an AI tool, a teammate, a contractor. The
        skill that matters is directing it well: saying clearly what you want, breaking it into
        pieces someone can take on, and checking what comes back. HandoffFables practices those
        three moves, a few minutes a day, with AI as one practice partner among several.</p>
        <h2>What you'll learn</h2>
        <ol>
          <li><strong>Spec:</strong> every clause should rule something out. Vague wishes rule out
          nothing, and over-strict rules rule out what you wanted.</li>
          <li><strong>Chunk:</strong> keep together what shares a rule; hand off the rest, in
          pieces the person can manage.</li>
          <li><strong>Eval:</strong> a good check goes straight to an edge case. The best checks do
          real work; the rest are redundant.</li>
        </ol>
        <p>Everything is in plain words, no programming needed. Every place and person in the
        puzzles is invented.</p>`,
    },

    bank,

    render(p, area, play) {
      if (p.kind === 'spec') renderSpec(p, area, play);
      else if (p.kind === 'chunk') renderChunk(p, area, play);
      else renderEval(p, area, play);
      if (play.done && window.FablesLab) area.append(feedbackRow(p));
      scrollSteps();
    },

    check(p, answer) {
      seen.set(p.id, [...(seen.get(p.id) ?? []), answer]);
      if (p.kind === 'spec') return Rules.checkSpec(p, answer);
      if (p.kind === 'chunk') return Rules.checkChunk(p, answer);
      return Rules.checkEval(p, answer);
    },

    conceptOf: (p) => p.kind,

    resultNote(p, { screen }) {
      return screen === 'results' ? doneSummary(p) : [];
    },

    // A spoiler-free note on the shared result of one Unlimited round.
    shareNote(p, { set }) {
      if (set) return null;
      const answers = answersFor(p);
      const last = answers[answers.length - 1];
      if (!last) return null;
      if (p.kind === 'spec') return `Spec: ${plural(last.length, 'clause')}`;
      if (p.kind === 'chunk') return `Chunk: ${Rules.checkChunk(p, last).correct ? 'chunks held up' : 'chunks broke'}`;
      return `Eval: ${plural(last.length, 'pick')}`;
    },
  });
})();
