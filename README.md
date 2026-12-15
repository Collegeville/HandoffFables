# HandoffFables? DelegateFables? BriefFables?

> **Fables Lab experiment.** A first try at a new game idea, with just a few puzzles. It may change, move or disappear, and progress may reset. Working names: HandoffFables, DelegateFables, BriefFables; the name is picked later. See [Fables Lab](https://collegeville.github.io/lab/).

Learn to direct work: write a clear spec, break the work into chunks, and check the result, whether the work goes to an AI tool or to a person. Play it at https://collegeville.github.io/HandoffFables/ once it is published. Part of the Fables family, built on [FablesCore](https://github.com/Collegeville/FablesCore), from Mike's starter spec of 2026-12-10.

> **Spoiler notice:** the puzzles and their answers are open content, and you're welcome to browse them. Reading ahead will spoil your own fun, so play first: [play HandoffFables](https://collegeville.github.io/HandoffFables/).

## What this is

A small first version to try with a few invited testers before deciding whether to build a full game. It is for college students, especially computer science students learning to build with AI tools, and anyone who hands off work. No programming is needed: every system is described in plain words.

What we want to learn: do the three rounds teach directing work; is each round about a minute on a phone; is the Chunk round's tap flow clear; and which name works.

Testers send feedback themselves with the game's **Give feedback** panel, which writes a message for them to send to the person who invited them; the site itself sends nothing. Progress is kept on the player's device under the stable id `lab-handoff`, which stays the same if the game is promoted and renamed.

## How it plays

The Lab set is seven handoffs, one for each day of the recipient cycle, each played in three short rounds on the same everyday job (21 parts in all, played in order, with **Play again** at the end):

| # | Job | Handed to | What they need |
| --- | --- | --- | --- |
| 1 | Library late fees | Admin | The goal and the judgment calls |
| 2 | Thermostat schedule | Research student | The goal, milestones and check-ins |
| 3 | Parking garage rates | AI agent | Every edge case, and how results are checked |
| 4 | Splitting a restaurant bill | Contractor | Scope and acceptance |
| 5 | Grading with a dropped quiz | Peer colleague | The why |
| 6 | Library late fees | Volunteer | Plain language and simple checks |
| 7 | Thermostat schedule (capstone) | Future self | Context and decisions |

1. **Spec:** turn a vague request into a spec. Tap clauses from a menu; each candidate behavior shows a live ✓ or ✗. Win by admitting only the behavior the client wants: 🟩 with the fewest clauses, 🟨 with extras. Some clauses are vague (they rule out nothing) and some are too strict (they rule out the right one). Three tries.
2. **Chunk:** tap a card, then tap a chunk (dragging works on a computer too). Any grouping counts if it has 2 to 4 chunks, no chunk is larger than the recipient can take, and every hidden dependency stays inside one chunk. A wrong try names the dependency or rule it breaks. Three tries.
3. **Eval:** three versions were built from the spec; one or two are quietly wrong. Each scenario you pick shows how every version behaves, and a version that differs from the spec is caught. Catch every flaw within the pick limit; afterwards the game shows which picks did the work, which were redundant, and the best possible number.

Each round starts from the reference spec, so one weak round never spoils the next. Difficulty rises from handoff 1 (one obvious flaw, three picks) to 5 and 6 (two subtle flaws, two picks); 7 is a capstone where one well-chosen scenario catches both flaws. Every round is also in **Unlimited** on its own, as practice (Spec, Chunk and Eval; copy may call them SpecFables, ChunkFables and EvalFables).

## How the puzzles are made and checked

The puzzles are data, not code: `content/` (see [content/README.md](content/README.md)). `node tools/build-bank.js` checks every handoff mechanically and writes `puzzles/bank.js`; it stops on any problem. It works out the fewest clauses for each Spec round, tries every grouping of the cards in each Chunk round, and finds the fewest scenarios that catch every flaw in each Eval round. The rules that decide a right answer are in `rules.js`, shared by the game and the builder.

`npm test` (Node 20 or later) rebuilds the bank and confirms the committed file matches, plants mistakes in the content to prove each check catches them, tests the rules of all three rounds, and checks the Lab page settings, the published site, and that no email address or phone number appears anywhere.

## Trying it (GitHub Desktop)

1. In GitHub Desktop, choose the **HandoffFables** repository, **Fetch origin**, and choose the branch you were told (for the first version, `first-version`).
2. Choose **Repository > Show in Finder** and double-click **`index.html`**. It plays from the file, with its own progress.
3. To start the set over, finish it and choose **Play again**.

## Publishing and FablesCore

Merging to `main` publishes the game with the repository's **Publish** workflow (Pages from GitHub Actions), once Pages is turned on: on github.com, **Settings > Pages > Build and deployment > Source: GitHub Actions**. A one-time setting lets FablesCore updates arrive as pull requests: **Settings > Actions > General > Workflow permissions**, tick **Allow GitHub Actions to create and approve pull requests**. The `fables-core` folder is FablesCore, kept current by the **Update FablesCore** workflow. `content/`, `tools/` and `test/` are not published.

## License

Code is under the [MIT License](LICENSE). Puzzles, text and pictures are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [LICENSE-CONTENT](LICENSE-CONTENT). © 2026 Michael A. Heroux.

## Image policy

No photos or likenesses of any real person, living or dead. The icon (two cards and an arrow) is an original made with Claude, licensed CC BY 4.0. Every person, place and business in the puzzles is invented.

## Privacy

Nothing leaves the device: no accounts, no forms, no analytics. A feedback message leaves only when a tester shares it themselves.
