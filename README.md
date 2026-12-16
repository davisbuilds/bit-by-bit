# Bit by Bit

**You are the algorithm.** A browser game that teaches data structures and
algorithms by putting them in your hands: 34 small puzzles, from the first
array to dynamic programming. Each one gives you a structure, a rule and a
budget. The strategy that fits the budget is the textbook algorithm, and the
game only tells you its name, its cost and its code after you have found it.

Your opponent is **Murphy**, who makes whatever can go wrong go wrong. He has
not hidden the number in any box until he sees where you look, so the only
way to find it in four peeks is to halve the row every time. That is what
"worst case" means, and the game lets you feel it before it says so.

![Six levels: binary search against Murphy, sorting five crates in seven weighings, reversing a linked list with the code alongside, Dijkstra's algorithm, a memoised Fibonacci call tree, and a railway siding used as a stack](preview/hero.webp)

More views: [the map](preview/map.webp) · [a lesson card](preview/detail-lesson-card.webp) ·
[watching an algorithm run](preview/detail-demo.webp) · [phone](preview/phone.webp).

| | |
| :--- | :--- |
| **Play it** | open [`index.html`](index.html): no install, no server, no network, about 245 KiB |
| **How it works** | [`docs/system/ARCHITECTURE.md`](docs/system/ARCHITECTURE.md) |
| **What's next** | [`docs/project/BACKLOG.md`](docs/project/BACKLOG.md) |

## Play

Open `index.html` in a current browser. Everything is tap or click; a
keyboard works too (<kbd>Tab</kbd> and <kbd>Enter</kbd> on the stage,
<kbd>H</kbd> hint, <kbd>Z</kbd> undo, <kbd>R</kbd> restart). Progress is
kept in the browser's local storage and nowhere else.

- **Three stars** for solving a level within its par, with no mistakes and
  no hints. Any finish unlocks the next level. Settings can unlock
  everything, switch the light and dark sheets, and mute the sound.
- **Hint** shows the next move of the textbook algorithm and why.
- **Watch it run**, on any win or loss card, replays the whole algorithm on
  your puzzle with each step explained and the matching line of code lit.
- **New puzzle** deals a fresh instance of most levels.
- **Notebook** collects every idea you have met, with its code, and a ladder
  of growth rates from O(1) to O(2ⁿ).

## The curriculum

| | World | Levels | What you do, and what it turns out to be |
| :-- | :-- | :-- | :-- |
| 1 | The Lockers | 5 | open lockers by number (indexing, O(1)); hunt through unsorted boxes (linear search); halve a sorted row in four peeks (binary search); corner one number in a million in twenty guesses (logarithms); slide tiles to make room (array insertion, O(n)) |
| 2 | The Sorting Floor | 5 + 1 | swap neighbours and count inversions (bubble sort); swap anything in the fewest moves (selection sort); find the heaviest of eight crates in seven weighings (a lower bound); merge runs (merge sort); choose pivots to stay under 34 comparisons (quicksort); optional: sort five crates in seven weighings |
| 3 | The Siding | 3 | reorder trains with dead-end sidings (stacks); be a bracket matcher; serve a café queue from two stacks at one flip per order (amortized cost) |
| 4 | The Chain | 3 | follow addresses through scattered memory (list traversal); splice and delete by rewiring arrows, where anything nothing points to is garbage collected; reverse a list with two bookmarks |
| 5 | The Coat Check | 3 | hang coats by last digit and find them in the dark (hashing); resolve collisions by walking right (linear probing); be Murphy and build a table that takes six looks (worst-case input) |
| 6 | The Orchard | 4 | route keys left and right (search-tree insert); choose an insertion order that keeps the tree short (balance); walk it three ways (traversals); fix a lopsided tree with rotations |
| 7 | The Pecking Order | 2 | let a new value climb a heap; empty a heap by sinking, and get heapsort |
| 8 | The Map Room | 5 | explore in rings with a queue (BFS) and down rabbit holes with a stack (DFS); settle the closest node first (Dijkstra); make breakfast in a valid order (topological sort); wire eight towns as cheaply as possible (minimum spanning tree) |
| 9 | The Hall of Mirrors | 3 | the tower puzzle (recursion, 2ⁿ); a Fibonacci call tree with and without a notebook (memoization); the richest path through a grid, by instinct and then by table (dynamic programming) |

## How it is made

No build and no dependencies: classic scripts and one stylesheet, about
3,300 lines.

| File | What it is |
| :-- | :-- |
| [`src/core.js`](src/core.js) | the contract every puzzle follows, seeded randomness, star scoring |
| [`src/logic/`](src/logic/) | the 22 puzzle types as pure state machines: `init`, `act`, `hint` |
| [`src/levels.js`](src/levels.js) | the curriculum: every lesson, tip, lesson card and code listing |
| [`src/dom.js`](src/dom.js), [`src/draw.js`](src/draw.js) | a small keyed SVG renderer and the shapes views are built from |
| [`src/views/`](src/views/) | one function per puzzle type, from state to stage |
| [`src/app.js`](src/app.js) | map, play screen, cards, hints, the demo player, notebook, saved progress |
| [`src/audio.js`](src/audio.js) | synthesized sounds; pitch follows value, so a sorted row is a rising scale |

Every puzzle is a pure state machine (`init`, `act`, `hint`) over plain JSON,
and the same hint policy drives the hint button, "Watch it run", the tests and
the browser verifier. Murphy is computed rather than scripted, so claims such
as "you cannot beat four peeks" are checked exhaustively by the tests. The
details and invariants are in
[`docs/system/ARCHITECTURE.md`](docs/system/ARCHITECTURE.md).

## Reproduce

```bash
pnpm install --frozen-lockfile
pnpm check      # comment ratchet, then the puzzle-logic tests (one runs listings in python3)
pnpm verify     # plays every level in Chrome with real clicks
```

`pnpm verify` needs current Google Chrome, version
`scripts/browser-policy.json` names or newer, or an explicit `CHROMIUM_PATH`;
the bundled Playwright Chromium is never used. It opens the page from disk, plays every level to its
lesson card with real mouse clicks on the page's own controls, and checks
hints, undo, losing, the demo, saved progress, tap feedback with and without
reduced motion, and that nothing is drawn off
the stage at desktop, phone and tablet sizes, also in a wider fallback font. `node tools/shoot.mjs out_dir
"1-3:hh" map` takes development screenshots. `node tools/clip.mjs` re-records
`preview/clip.mp4`, a silent 16-second loop of three levels being played, for
link cards; it needs ffmpeg with libx264. The
[verification map](docs/system/ARCHITECTURE.md#verification-map) says what
each command covers, and known gaps are in the
[Backlog](docs/project/BACKLOG.md).

## Origin

Bit by Bit began as a one-shot run: Claude Fable 5.2 (medium reasoning, in a
Claude Code cloud session) built the game from a single open-ended prompt in
about 60 working minutes. That run, with its brief, build log, snapshots and
the review corrections made after delivery, is preserved unchanged in the
[oneshots collection](https://github.com/davisbuilds/oneshots/tree/main/runs/bit-by-bit).
This repository is where the game is developed from here on.
