# Backlog

Future-only gaps and opportunities worth revisiting. Capture recurring friction,
meaningful risk or cost, unresolved decisions, or concrete revisit triggers.
Fix simple, quick, or blocking issues in this repository inline, as part of the
current change.

## Conventions

- **Entry:** state **What** and **Why or evidence**. Add **Next** (a useful first
  action) or **Revisit when** (a concrete gate) where helpful; no fixed template
  is required. Optional labels include **Decision needed** for an unresolved
  owner choice and **Done when** for an ambiguous completion boundary in
  selected work.
- **Evidence:** date and source volatile claims. Support causal or performance
  claims with measurements, or label them **hypothesis, unmeasured**.
- **Delegation:** agents can execute entries directly. Recording a candidate does
  not expand the active task or select a roadmap priority. Use an issue when
  persistent discussion or coordination helps; there is no mandatory graduation
  step.
- **Closure:** reconcile affected entries as work lands. Remove resolved concerns,
  retain unresolved remainders, and preserve durable rationale in its owning
  reference. Git and PRs hold shipped history.

## Open

### Correctness and verification

#### Keep CI pins current and audited

- **What:** add Dependabot for GitHub Actions (and the one npm devDependency)
  with a cooldown that suits pnpm 11's minimum release age, and a workflow that
  audits `.github/workflows/` with zizmor.
- **Why or evidence (2026-12-15):** the CI workflow pins actions to full commit
  SHAs and Node to an exact patch release. Nothing updates those pins, and the
  workflow was audited with zizmor by hand only. The `pnpm verify` job uses
  the runner image's preinstalled Chrome, so raising the minimum in
  `scripts/browser-policy.json` above that version fails CI until the image
  catches up.
- **Decision needed:** whether the maintainer wants dependency automation in
  this repository.

#### Play every level with real clicks at phone and tablet size

- **What:** extend the verifier's real-click playthrough, which runs at
  1280x720, to a phone and a tablet viewport, with touch input.
- **Why or evidence (2026-12-16):** at 390x780 and 820x1100 the verifier checks
  only that nothing is drawn off the stage, not that every stage piece can be
  hit. Measured from fresh puzzles after two hinted moves at 390x780, 29 of 34
  levels draw some tappable piece under 44 px on its short side: cable price
  tags on 8-5 are 18 px, the variable labels on 4-2 and 4-3 21 px, bars on 2-5
  23 px, and boxes on 1-1 and 1-3 38 px. Only 4-1, 5-1, 5-2, 9-1 and 9-3 clear
  44 px. At 1280x720 only the 2-1 swap buttons (43 px), the 4-2 and 4-3
  variable labels (29 px) and the 8-5 price tags (26 px) fall short. The shell's
  own controls and the 1-4 marker are held to 44 px by `pnpm verify` since
  2026-12-16.
- **Next:** in portrait, size `D.flow` rows by screen pixels rather than stage
  units, and give small pieces invisible hit padding capped at half the gap to
  their neighbours, so a padded target never takes a tap meant for the next
  piece. Then run the click loop at 390x780 with touch.
- **Decision needed:** whether pieces may grow and wrap onto more rows on a
  phone, which changes how those levels look there.

#### Audit hints from off-path states

- **What:** check that each level's hint leads to a win without a strike from
  states the hint policy itself never reaches.
- **Why or evidence (2026-12-15):** the tests follow hints only from fresh
  puzzles, plus random play that does not check where hints lead. 1-5 once
  hinted a strike after the player overshot; that level now has a test, and the
  others were not audited.
- **Next:** for each type, play k random legal moves, then follow hints, and
  require a win with no new strikes (or an explicit `undo` hint where undo
  exists).

#### Check the game outside Chrome

- **What:** play the game in Firefox and Safari, at least once by hand.
- **Why or evidence (2026-12-15):** only Chrome has run it. Moving lines animate
  through the CSS `d` property; in a browser without it they jump while the
  tiles slide (hypothesis for current Firefox and Safari, unmeasured).

### Interface feel

Candidates from a UI-motion audit on 2026-12-16 that change how a level looks
or behaves under the finger, so they wait for a decision rather than landing
as polish.

#### Rubber-band the 1-4 marker past the ends of the range

- **What:** let the marker travel a little past either end of the track with
  growing resistance, and spring back on release, instead of stopping dead.
- **Why or evidence:** the drag clamps at the range ends (`setFromX` in
  `src/views/search.js`), which reads as the control sticking. The snap to the
  centre notch already gives the drag some feel; resistance would match it.
- **Decision needed:** whether the one drag control in the game should gain
  this motion.

#### Reveal opened boxes with a mask

- **What:** when a locker or box opens, wipe its value in (a `clip-path` inset
  from the top) instead of swapping the text in one frame.
- **Why or evidence:** opening a box is the core move of World 1, and its
  feedback is a colour change and a sound. Hypothesis, unmeasured: a reveal
  would make each peek feel like opening something.

#### Open the lesson card from the level it belongs to

- **What:** grow the intro card from the tapped map chip, or from the level
  title on the play bar when reopened, instead of rising from below.
- **Why or evidence:** the card is about the chip just tapped; a shared-element
  transition says so. Needs a FLIP measurement in `openModal`.

#### Dim the rest of the stage while a hint shows

- **What:** fade pieces the hint does not point at while a hint is on screen.
- **Why or evidence:** the hinted piece glows, but on busy levels (8-5, 2-5) it
  competes with everything else. Several levels already use dimming to mean
  "ruled out" (binary search), so the two meanings would need to stay distinct.
- **Decision needed:** whether hint dimming can share the stage's existing
  `dim` vocabulary.

#### The 8-2 stack overlaps its Backtrack button on a phone

- **What:** at the end of the 8-2 demo at 390x780 the last stack tile is
  drawn over the Backtrack button.
- **Why or evidence (2026-12-16):** seen in a `tools/shoot.mjs` capture of
  `8-2:d` at `W=390 H=780`. The layout check does not catch it because both
  pieces stay inside the stage.

### Save format

#### Version the saved-progress format

- **What:** remove the unused `seen` field, decide whether `best` is shown or
  dropped, and add a version so later level renames or insertions can migrate
  old saves.
- **Why or evidence (2026-12-15):** `seen` is never used and `best` is written but
  never read. Level IDs are the save keys, and unlocking depends on the previous
  level's stars (see `docs/system/ARCHITECTURE.md`, Saved progress).
- **Decision needed:** show a best score on the map, or drop `best`.
- **Revisit when:** levels are renamed, reordered or inserted.

### Play and curriculum

#### Play-test at human speed, with sound

- **What:** have a person play through at normal speed with sound on, and revise
  pacing, difficulty and lesson texts from what they hit.
- **Why or evidence (2026-12-15):** nobody has played it at human speed. The
  lesson texts were written once, and the synthesized sounds have never been
  listened to.

#### Make the drill-like levels into puzzles

- **What:** give the heap (7-1, 7-2), traversal (6-3) and bracket (3-2) levels a
  choice to make, not only a rule to apply.
- **Why or evidence (2026-12-15):** these levels tell the player the rule and
  then ask them to apply it, unlike the levels where the textbook algorithm is
  the strategy that fits the budget.

#### Vary the graphs in the graph levels

- **What:** deal fresh graphs for the Dijkstra and topological-order levels, as
  the two searches and the spanning tree already do.
- **Why or evidence (2026-12-15):** those levels use one fixed graph each, so a
  replay is a repeat.

#### Fill curriculum gaps

- **What:** consider levels on tries, union-find, balanced-tree insertion and
  backtracking, and a short formal definition of big-O alongside the growth-rate
  ladder.
- **Why or evidence (2026-12-15):** none of these is covered; big-O is taught by
  feel and one table.
- **Revisit when:** choosing what the next world should be.
