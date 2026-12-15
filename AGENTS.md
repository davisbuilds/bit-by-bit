# Bit by Bit

A browser puzzle game that teaches data structures and algorithms: the player
acts out each algorithm against an adversary who always arranges the worst
case. It runs from the committed files with no build, no server and no runtime
dependencies. It started as a one-shot run (see the README's Origin section)
and is now developed here like any other project.

## Documentation map

- [README.md](README.md): what the game teaches, how to play, the curriculum
  (which owns the level list and count), and how to reproduce the checks.
- [docs/system/ARCHITECTURE.md](docs/system/ARCHITECTURE.md): script load order
  and the `file://` constraint, the logic/drawing split, the puzzle contract,
  star scoring, the saved-progress shape, test mode, and the verification map.
- [docs/project/BACKLOG.md](docs/project/BACKLOG.md): known gaps and future
  work.
- [docs/project/DECISIONS.md](docs/project/DECISIONS.md): settled decisions
  that the code cannot show.

## Command quickstart

```bash
open index.html                      # play
pnpm install --frozen-lockfile
pnpm check                           # the gate: comment ratchet + logic tests
pnpm verify                          # play every level in Chrome with real clicks
node tools/shoot.mjs out_dir "1-3:hh" map   # development screenshots
node tools/clip.mjs                  # re-record preview/clip.mp4 (needs ffmpeg with libx264)
```

## Implementation guardrails

- Keep direct execution: `index.html` loads classic scripts and one stylesheet
  in a fixed order and must keep working from `file://` with no build step. No
  ES modules and no `fetch`.
- The script lists in `index.html` and `src/node.js` are kept in the same order
  by hand; a new logic file goes in both.
- Level logic lives in `src/logic/` and `src/levels.js`; `src/node.js` exposes it
  to the Node tests. Keep logic and drawing separate, and keep puzzle state
  plain JSON.
- Level IDs are the keys of saved progress. Renaming, reordering or inserting
  levels changes what an existing save unlocks; read the saved-progress section
  of the architecture doc first.
- Progress stays in the browser's local storage; add no network calls.
- `scripts/browser.mjs` refuses Chrome older than `scripts/browser-policy.json`
  and never falls back to bundled Chromium. Raise the minimum, never lower it.
- Generated screenshots go in the ignored `output/`; committed previews stay in
  `preview/`.
- `preview/clip.mp4` is a silent 16:10 loop of real play for link cards. Re-record
  it with `tools/clip.mjs` when a change alters what those levels look like.

## Testing

- `pnpm check` is the gate: the comment ratchet, then `pnpm test`, the
  puzzle-logic tests (some run lesson-card listings under `python3`). Run it
  before pushing; CI (`.github/workflows/ci.yml`) runs the same command on
  every PR and on pushes to `main`.
- `pnpm verify` needs current Google Chrome or `CHROMIUM_PATH`. Run it for any
  change to HTML, CSS or interaction code, and say so when it was not run. CI
  runs it too, in a separate job, with the runner's preinstalled Chrome.
- `?test` mode zeroes delays, so timing-dependent behavior needs a check
  without it.
- A lesson-card listing that claims a result or a growth rate gets a test that
  runs it under `python3`.
- TDD: red/green for features, major refactors and large changes. The red test
  must fail on the behavior being fixed, not on a missing symbol. For smaller
  edits, run the relevant existing checks.

## Git

- History profile: merge + rebase, squash off, branches deleted on merge.
  Prefer a merge commit to keep the PR boundary; rebase when the commits are
  clean and linear history reads better. Check live settings with
  `gh api repos/davisbuilds/bit-by-bit --jq '{allow_merge_commit,allow_rebase_merge,allow_squash_merge,delete_branch_on_merge}'`.
- Work on a branch and open a PR; don't push directly to `main`.
- PR descriptions follow `.github/pull_request_template.md`.

## Working agreement

- **Clarify before building** when a request is vague, contradictory, or skips a
  key decision; clear, well-scoped requests need no interview.
- **Comments.** Don't add code comments. The one exception is a decision record
  that starts with `WHY:` and states a non-obvious reason the code can't
  express. `python3 scripts/check_comments.py` enforces a ratchet: after
  deleting comments run it with `--update`; never raise a count in
  `.comment-baseline.json`.
- **Fix small issues now; backlog the rest.** Fix simple, quick, or blocking
  issues in this repo as part of the current change and call them out. Record
  in `docs/project/BACKLOG.md` only what can't be finished now or needs the
  maintainer's decision; don't open a branch or PR just for a backlog entry.
- **Keep docs current** when a change makes a documented contract, boundary,
  procedure, or direction stale: the README for what the game teaches and how
  to play, `docs/system/` for how it works, `docs/project/` for gaps and
  decisions.
- **Plan and preserve continuity proportionately.** Reuse clear task context;
  save planning docs under `docs/` when decisions, acceptance, or coordination
  need persistence. Leave a brief handoff only when needed to resume unfinished
  work. Commit shared docs and keep their status current. When a plan is done,
  move its lasting decisions and open work into the maintained docs, repair
  links, and delete it; Git keeps the history.
- **Commit and push.** Commit coherent chunks, staging by explicit path. Push
  your task branch and open a PR once the work is complete and `pnpm check`
  passes.
- **Merge** only under the maintainer's standing merge rules in their workspace
  instructions, or when the maintainer asks. Without those in context, leave
  the PR for the maintainer.
- **Re-ground after compaction** in source, this file, the owning docs, and
  recent commits. A summary and your own earlier proposals are not user
  approval.
