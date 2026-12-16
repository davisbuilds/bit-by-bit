# Architecture

How Bit by Bit is put together, and the invariants that live in code but are
easy to break without noticing. Source owns the details; this file owns why the
pieces are shaped the way they are. The README owns what the game teaches and
how to play it.

## Direct execution from `file://`

The game is `index.html`, one stylesheet (`src/style.css`) and classic
`<script>` tags. There is no build step, no bundler, no server and no runtime
dependency. Opening `index.html` from disk must keep working, which rules out:

- ES modules (`<script type="module">`) and `import`: browsers refuse to load
  module scripts from `file://` origins.
- `fetch` or XHR for data files: also refused from `file://`, and the game
  makes no network requests at all (the verifier asserts this).
- Anything that needs a dev server, transpiler or package at runtime. The
  only package, Playwright, is a dev dependency for the verifier.

Every script attaches to one global namespace, `BB`, created by `src/core.js`.

### Script load order

`index.html` loads, in order:

1. `src/core.js`: the namespace, seeded randomness, the puzzle contract helpers
   and star scoring.
2. `src/logic/*.js` (search, sort, linear, hash, tree, graph, recur): the
   puzzle types.
3. `src/levels.js`: the curriculum, which refers to puzzle types by name.
4. `src/dom.js`, `src/draw.js`, `src/audio.js`: the keyed SVG renderer, shared
   shapes and synthesized sound.
5. `src/views/*.js`: one view per puzzle type.
6. `src/app.js`: the shell. It runs immediately and needs everything above.

`src/node.js` loads steps 1 to 3 into Node for the tests, in the same order.
**These two lists are maintained by hand and must agree.** When you add a logic
file, add it to both. The curriculum test fails if a level names a puzzle type
that Node did not load, but nothing checks that a browser-only script was added
to `index.html`; `pnpm verify` catches that by playing every level.

## Logic and drawing are separate

| Layer | Files | Runs in |
| --- | --- | --- |
| Puzzle logic | `src/core.js`, `src/logic/`, `src/levels.js` | browser and Node |
| Drawing and shell | `src/dom.js`, `src/draw.js`, `src/views/`, `src/app.js`, `src/audio.js` | browser only |

Logic files never touch the DOM, timers, storage or sound. Views read a state
and describe the stage as keyed SVG nodes; they change the game only through
the `act` callback the shell hands them. This is what lets the Node tests prove
things about every level without a browser, and lets the verifier ask the page
which of its own controls performs a given move (`BB.app.api.probe`).

`src/dom.js` keeps elements with the same key between renders, so a tile that
changes place slides there under a CSS transition instead of being redrawn.

Stage text is drawn in whatever font the system finds first in `--round`
(`src/style.css`), and on systems without any of the named fonts, such as many
Linux desktops, that is a wider fallback like DejaVu Sans. A long label passes a
width to `D.text`; after each render `D.fit` (`src/draw.js`) measures it and
shrinks its font size only if it would overflow that width, so the layout tuned
on macOS is unchanged there.

## The puzzle contract

Each puzzle type is an object on `BB.logic` (`src/logic/*.js`):

- `init(cfg, rng) -> state`: builds a fresh puzzle from the level's `cfg` and a
  seeded random source (`BB.rng(seed)`). The same seed gives the same puzzle.
- `act(state, action) -> result`: applies one player action by **mutating**
  the state. The result is `{ ok, ev, say }`: `ok` is false for a refused move,
  `ev` lists events the shell turns into sound and animation, `say` is an
  optional line for Bit or Murphy. Refusals come from `BB.no(text)` (no cost)
  or `BB.strike(s, text)` (costs a strike).
- `hint(state) -> { a, note, line } | { undo: true, note } | null`: the next
  move of the textbook algorithm, a sentence explaining it, and the 1-based line
  of the lesson-card code it corresponds to. `{ undo: true }` means "step back",
  and is only allowed where the type supports undo (a test enforces this).
- Optional `unit` (what `s.ops` counts, such as "peeks" or "swaps") and `undo`
  (true, or a function of the state).

Rules every type keeps:

- **State is plain JSON.** It is built on `BB.base(...)`, which adds `status`
  (`play`, `won` or `lost`), `s.ops`, `strikes`, `maxStrikes`, `par`, `par2`,
  `limit`, `round`, `rounds`, `prompt` and `why`. No functions, class
  instances, `Map`s or cycles. Undo is a stack of `JSON.stringify` snapshots,
  "New puzzle" is a new seed, and the tests check the state round-trips
  through JSON.
- **Callers go through `BB.act` and `BB.hint`, not the type's own.** `BB.act`
  refuses moves once the puzzle is over, fills in `ok` and `ev`, and ends the
  game on `maxStrikes` strikes or when `s.ops` reaches `limit`. `BB.hint`
  returns `null` once the puzzle is over; a type's `hint` assumes a state still
  in play and may throw on a finished one.
- **One policy, four uses.** The hint button shows one `hint` move; "Watch it
  run" plays them all; `BB.solve` follows them in the tests to prove every
  level can earn three stars; the verifier clicks them with a real mouse. A
  rule change that breaks the hint path fails all four.
- **Murphy is computed, not scripted.** Where the game has an adversary (the
  search, number-guessing and weighing levels), nothing is fixed in advance.
  The logic keeps the set of answers still consistent with what the player has
  seen and answers each probe with whichever choice leaves that set largest.
  The tests check by exhaustive search that no strategy beats the stated par,
  so lesson text such as "you cannot beat four peeks" is a tested claim.
- **Every lesson-card listing is real code.** `tests/logic.test.js` runs the
  Python listings that make a claim about behavior or cost under `python3`
  against reference results and timing bounds. When you add or change a
  listing that claims a result or a growth rate, add or update its test.

### Star scoring

`BB.stars(state, hintsUsed)` in `src/core.js`: a win earns 3 stars at or under
`par` ops, 2 at or under `par2`, otherwise 1; each strike caps it lower
(`3 - strikes`); using any hint caps it at 2; a win is never below 1. Undo pops
a snapshot, so it deliberately refunds `s.ops` (the verifier asserts this on
2-2), but strikes survive undo: the shell carries the strike count forward
(`src/app.js`, `undo`), and "Take that back" after a loss adds one (asserted on
4-2).

## Saved progress

Progress lives only in the browser's `localStorage`, under the key
`bit-by-bit/v1`, as JSON:

```json
{
  "stars": { "1-1": 3, "1-2": 2 },
  "best": { "1-1": 4 },
  "seen": {},
  "opts": { "sound": true, "theme": "auto", "unlock": false }
}
```

- Level IDs (`1-1`, `2-B`, ...) are the keys. A level is unlocked when the
  previous non-bonus level in `BB.levels` order has stars, so renaming,
  reordering or inserting levels changes what an existing save unlocks.
- The loader accepts any stored object with a `stars` key and fills missing
  fields from defaults. There is no schema version beyond the key name.
- `best` is written but not read, and `seen` is never used. See the Backlog
  entry on versioning the save format before changing this shape.
- Stars are recorded and saved the moment a level is won, before the result
  card opens. The card waits 750 ms (600 ms after a loss); in that pause the
  shell is finishing (`G.ending` in `src/app.js`): undo, restart and hint are
  disabled and their keys ignored, while going back to the map still works.
- If storage is unavailable (private browsing), the game plays without saving.

## Test mode

`index.html?test` sets `BB.still` and changes the shell so the verifier can run
fast and deterministically: every level is unlocked, sound is off, animations
and the result-card delay are zero, and the demo player does not wait between
steps. It does not change puzzle logic. Anything that depends on timing, such
as input during the result-card delay, is invisible in test mode; the verifier
checks that delay in its own pass without `?test`.

`BB.app.api` exposes the shell's own entry points (open a level, act, hint,
undo, demo, probe, saved state) so tools drive the same paths as a click.

## Verification map

| Command | Exercises | Needs |
| --- | --- | --- |
| `pnpm check` | The comment ratchet, then `pnpm test`. The repository's gate; CI runs it on every PR and push to `main`. | Node 24, pnpm, `python3` |
| `pnpm test` | `node --test tests/*.test.js`: the curriculum is well formed; every level is won for three stars by its hint policy on 40 seeds; random play never throws, ends, and leaves state that round-trips through JSON; exhaustive adversary and par proofs; lesson-card listings run under `python3`; `tests/rules.test.js` asserts every puzzle type's win and illegal-move rules against independent reference checks. | Node 24, `python3` |
| `pnpm verify` | `verify.mjs` in headless Chrome from `file://`: a fresh visitor's first levels with real clicks (strikes, losing, the demo, progress across a reload, locking); Map, R, Z and H pressed in the pause before the result card, without `?test`; pointer drag, keyboard play and undo on selected levels; tap feedback without `?test`, with and without reduced motion (see below); every level won with real mouse clicks on the page's own controls; nothing drawn off the stage at 1280x720, 390x780 and 820x1100, in the stylesheet's fonts and again with `--round` replaced by a wide stack (DejaVu Sans, else Verdana); no network requests and no page errors. Screenshots go to `output/playwright/`. | Google Chrome at or above `scripts/browser-policy.json`, or `CHROMIUM_PATH` |
| `python3 scripts/check_comments.py` | The comment ratchet against `.comment-baseline.json`. | `python3` |
| `node tools/shoot.mjs out_dir "1-3:hh" map` | Development screenshots of chosen levels and screens (script letters are listed at the top of the file). `FONT` replaces the `--round` stack and `FONT_FILE` draws all text from a font file, to see the layout in a fallback font the machine lacks. Not a check. | Chrome, as for verify |
| `node tools/clip.mjs` | Re-records `preview/clip.mp4`. Not a check. | Chrome, ffmpeg with libx264 |

### Reach and forgiving-input checks

`pnpm verify` checks these in its `?test` pass, after every level is won:

| Behavior | Interaction | Expected outcome | Source |
| --- | --- | --- | --- |
| Shell controls are big enough to tap | At 390x780: the map, settings, the notebook with a card open, a lesson card, the play bar, a result card, and the demo bar of every level | Every visible button, settings row and select, and notebook card header is at least 44 px each way and inside the viewport | phone rules in `src/style.css` |
| The 1-4 marker has a finger-sized grip | At 390x780, press beside the marker, off the track, and drag right | The guess moves; the marker's role="slider" box is at least 44 px | the `hit` rect in `V.zoom`, `src/views/search.js` |
| Shortcuts ignore case | On 2-2, press `Z`, `H` and `R` as capitals | Undo, hint and restart work as with lower case | the `keydown` handler in `src/app.js` |
| Level links ignore case | Open `#play-2-b`, `#PLAY-1-1`, `#/Play-9-3` | The level opens and the address is rewritten to `#play-<id>` | `route` in `src/app.js` |

Puzzle pieces on the stage are not held to 44 px; at phone size most levels
draw them smaller. The Backlog entry on phone-size play has the measurements.

CI runs `pnpm check` and, in a second job, `pnpm verify` with the hosted
runner's preinstalled Google Chrome, which the version guard below checks like
any other. What none of these cover today is also in the Backlog: real-click
play at phone and tablet size, other browsers, sound, and play at human speed.

### Progress checks

`pnpm verify` checks the map's progress display with the fresh visitor and
the pause-before-the-card passes, and once more with reduced motion:

| Behavior | Interaction | Expected outcome | Source |
| --- | --- | --- | --- |
| Each world counts its levels | Open the map as a new player, then after three wins and a real reload | `0 / 5`, `0 / 5`, `0 / 3`, ... then `3 / 5` for World 1; bonus levels are not counted | `renderMap` in `src/app.js` |
| The map says what is left | The same | Nothing for a new player; `3 / 33 levels · 30 to go` after three wins; no count once all are done | `renderMap` |
| The bar shows real progress | After the reload | The fill is the bar's full height and ends at 3/33 of its width; nothing animates on load | `.progress .bar` in `src/style.css` |
| A new level grows the bar | Win 1-1 and leave for the map at once | The fill's transform transition starts under 100 ms after the press, lasts 300 to 700 ms, and stops at 1/33 | `renderMap`; `go` routes once per in-app navigation so the second `hashchange` render cannot cancel it |
| Reduced motion | The same, with `reduce` | The fill shows 1/33 at once with no transition | the `prefers-reduced-motion` rule |

`scripts/browser.mjs` launches the system Chrome and refuses anything older
than the minimum in `scripts/browser-policy.json`; it never falls back to
Playwright's bundled Chromium. Raise that minimum, never lower it.

### Feedback and motion checks

`pnpm verify` checks these on level 1-1 in a fresh context without `?test`,
once with `prefers-reduced-motion: no-preference` and once with `reduce`. A
capture-phase listener records the press, and each check reads the page's own
running animations, so a missing animation or a late one fails.

| Behavior | Interaction | Expected outcome | Source |
| --- | --- | --- | --- |
| Accepted move confirms | Click, or Enter on, a box the level asks for | The box opens and its face runs `confirm` (scale .94 then 1.05, 300 ms) starting under 100 ms after the press | `confirmTap` in `src/app.js`, `.face.ok` in `src/style.css` |
| Refused move does not confirm | Click a wrong box | A strike; the stage runs `shake` under 100 ms after the press, and the box does not pulse | `dispatch` in `src/app.js` |
| Sound toggle crossfades | Click the sound button | `aria-pressed` and the saved option flip; both icons stay and cross-fade opacity, blur and scale in 150 to 250 ms; only the new state's icon ends visible | `render` in `src/app.js`, `#sound` in `src/style.css` |
| Reduced motion | The same, with `reduce` | The same state changes with no pulse, shake or icon transition | the `prefers-reduced-motion` rule in `src/style.css` |

The run prints the measured delays (`feedback: ...`). Test mode turns all of
this off, like other animation, so these checks cannot move into the `?test`
pass.
