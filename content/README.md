# The puzzles, as data

> **Spoiler notice:** the puzzles and their answers are open content, and you're welcome to browse them. Reading ahead will spoil your own fun, so play first: [play HandoffFables](https://collegeville.github.io/HandoffFables/).

Every HandoffFables puzzle is written here by hand, as data rather than code. `tools/build-bank.js` reads these files, checks every one mechanically, and writes `puzzles/bank.js`. Any problem stops the build with a sentence that names the file.

- `recipients.yml`: the seven people the work is handed to, one a day, with the one-line need shown on every round and the largest chunk each can take.
- `domains.yml`: the everyday domains, each with its reference spec. Every round starts from it, so a weak Spec round never carries forward.
- `days/`: one file per day of the week (`day: 1` is Monday, `7` the Sunday capstone). Each is a domain handed to a recipient, with:
  - **spec:** the candidate `behaviors` (one marked `right: true`) and the `clauses` on the menu. Each clause lists the behaviors it `rejects` and its `kind`: `useful`, `vague` (rejects nothing) or `over` (rejects the right behavior). Vague and over clauses have a `note` saying why.
  - **chunk:** the `cards`, each with the cards it `needs` (they must share a chunk) and `why`; an `example` grouping that works; and a `tempting` grouping that looks reasonable but fails.
  - **eval:** the `pick_limit`, three `versions` (a flawed one names its `flaw`), and the `scenarios`, each with the spec's `expected` outcome and every version's `outcomes`.

## What the build checks

- **Spec:** three to five behaviors, exactly one right; five to eight clauses; each clause's kind matches what it rejects; at least one vague and one over-strict clause; every wrong behavior can be ruled out; and a solution exists. The fewest clauses that work is worked out and becomes the target for a green square.
- **Chunk:** six to ten cards; every dependency names a real card and gives a reason. Every way of grouping the cards into one to four chunks is tried: at least one must be valid and some must fail; the example must be valid and the tempting grouping must fail. A grouping is valid when it has 2 to 4 chunks, no chunk is larger than the recipient's size, and every dependency stays inside one chunk.
- **Eval:** three versions, one or two flawed; five to eight scenarios with an outcome for every version; the sound versions match the spec in every scenario; every flawed version is caught by some scenario; at least one scenario catches nothing; and the fewest picks that catch every flaw (worked out by trying every set) fit within the pick limit.

The rules that decide a right answer are in `rules.js`, which the game uses too, so the builder checks exactly what the game accepts. The outcomes themselves (each fee, temperature, charge or grade) are worked out by hand; recheck the arithmetic when you edit a scenario.
