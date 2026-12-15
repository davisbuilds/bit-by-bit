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

#### Save a win before the result-card delay

- **What:** record stars synchronously when a level ends, and make restart, undo
  and hint ignore input while the result card is pending.
- **Why or evidence (2026-12-15):** `finish()` in `src/app.js` records stars and
  saves inside the 750 ms timer that opens the win card (600 ms after a loss).
  Restart (R or the toolbar button), going back to the map, or opening another
  level in that window cancels the timer, so the win is never saved and the next
  level can stay locked. The keyboard handler checks only that the modal is
  hidden, so Z and H act on the finished puzzle; H right after winning 8-5 threw
  a page error in headless Chrome. The verifier's `?test` mode zeroes the delay,
  so it cannot see this.
- **Next:** make the playing / finishing / card-open states explicit in the
  shell; disable the toolbar buttons while finishing; have hints return nothing
  once `status !== 'play'`.
- **Done when:** a verifier step without `?test` wins, restarts at once, and
  finds the stars saved with no page errors.

#### Fit two stage labels with wider fonts, then run the verifier in CI

- **What:** keep the 1-5 instruction line ("Tap a tile beside the gap...") and
  the 3-3 label "hands over the top of OUT" inside the stage when the system
  font is wider than the ones the stylesheet names; then add a `pnpm verify`
  job to `.github/workflows/ci.yml`.
- **Why or evidence (2026-12-15):** CI runs only `pnpm check`. A trial
  `pnpm verify` job on hosted `ubuntu-24.04` (Chrome 158.0.8127.88, which meets
  the browser floor) finished in about a minute and won all 34 levels with 465
  real clicks, but the layout check failed: at 820x1100 both labels extend past
  the stage, before and after three moves. None of the fonts in `--round` is
  installed there, so text falls back to DejaVu Sans, which is wider than the
  macOS fonts the layout was tuned on. Linux desktops without those fonts
  would see the same overflow. Locally on macOS with Chrome 159 the verifier
  passes.
- **Next:** shrink or wrap those two labels (or size them from measured text
  width), confirm `pnpm verify` passes in a trial CI job, then add the job.

#### Keep CI pins current and audited

- **What:** add Dependabot for GitHub Actions (and the one npm devDependency)
  with a cooldown that suits pnpm 11's minimum release age, and a workflow that
  audits `.github/workflows/` with zizmor.
- **Why or evidence (2026-12-15):** the CI workflow pins actions to full commit
  SHAs and Node to an exact patch release. Nothing updates those pins, and the
  workflow was audited with zizmor by hand only.
- **Decision needed:** whether the maintainer wants dependency automation in
  this repository.

#### Play every level with real clicks at phone and tablet size

- **What:** extend the verifier's real-click playthrough, which runs at
  1280x720, to a phone and a tablet viewport, with touch input.
- **Why or evidence (2026-12-15):** at 390x780 and 820x1100 the verifier checks
  only that nothing is drawn off the stage, not that every control can be hit.
  Rows of fifteen tiles (1-3) are small on a narrow phone.
- **Next:** run the existing click loop at 390x780 and list the controls it
  cannot hit or that fall below a reasonable touch-target size.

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

### Repository

#### Apply the recorded merge profile to GitHub

- **What:** set the repository to the merge-and-rebase profile recorded in
  `AGENTS.md`: squash off, delete branches on merge.
- **Why or evidence (2026-12-15):** the live settings allow merge, rebase and
  squash, and keep branches after merge
  (`gh api repos/davisbuilds/bit-by-bit --jq '{allow_merge_commit,allow_rebase_merge,allow_squash_merge,delete_branch_on_merge}'`).
- **Decision needed:** the maintainer applies or declines the settings change.
