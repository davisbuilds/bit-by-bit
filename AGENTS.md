# Bit by Bit

A browser puzzle game that teaches data structures and algorithms: 34 levels in
nine worlds, where the player acts out each algorithm against an adversary who
always arranges the worst case. It runs from the committed files with no build,
no server and no runtime dependencies.

## Documentation map

- [README.md](README.md): what the game teaches, how to play, how it is made,
  how to reproduce the checks, and known limitations.
- [brief.md](brief.md), [process/PROGRESS.md](process/PROGRESS.md) and
  `process/snapshots/`: the original brief and the agent's build log. They are
  historical records; preserve them verbatim.
- [run.toml](run.toml): the game's manifest from the oneshots collection it was
  first published in, updated only where its commands changed.

## Command quickstart

```bash
open index.html                      # play
pnpm install --frozen-lockfile
pnpm check                           # comment ratchet + logic tests
pnpm verify                          # play every level in Chrome with real clicks
node tools/shoot.mjs out_dir "1-3:hh" map   # development screenshots
node tools/clip.mjs                  # re-record preview/clip.mp4 (needs ffmpeg with libx264)
```

## Implementation guardrails

- Keep direct execution: `index.html` loads classic scripts and one stylesheet
  in a fixed order and must keep working from `file://` with no build step.
- Level logic lives in `src/logic/` and `src/levels.js`; `src/node.js` exposes it
  to the Node tests. Keep logic and drawing separate.
- Progress stays in the browser's local storage; add no network calls.
- `scripts/browser.mjs` refuses Chrome older than `scripts/browser-policy.json`
  and never falls back to bundled Chromium. Raise the minimum, never lower it.
- Generated screenshots go in the ignored `output/`; committed previews stay in
  `preview/`.
- `preview/clip.mp4` is a silent 16:10 loop of real play for link cards. Re-record
  it with `tools/clip.mjs` when a change alters what those levels look like.

## Testing

- `pnpm test` runs the puzzle-logic tests (one also runs `python3`).
- `pnpm verify` needs current Google Chrome or `CHROMIUM_PATH`. Run it for any
  change to HTML, CSS or interaction code, and say so when it was not run.
- TDD: red/green for features and large changes. The red step must fail on the
  behavior being fixed, not on a missing symbol. For smaller edits, run the
  existing checks.

## Working agreement

- **Clarify before building** when a request is vague, contradictory, or skips a
  key decision.
- **Comments.** Don't add code comments. The one exception is a decision record
  that starts with `WHY:` and states a non-obvious reason the code can't
  express. `python3 scripts/check_comments.py` enforces a ratchet: after
  deleting comments run it with `--update`; never raise a count in
  `.comment-baseline.json`.
- **Fix small issues now; record the rest** in the PR or the README's
  limitations.
- **Keep docs current** when a change makes the README's description, controls,
  curriculum or limitations stale.
- **Plan and hand off proportionately.** Save a plan only when coordination
  needs it, and leave a short handoff when unfinished work moves between
  sessions.
- **Commit logically**, staging by explicit path.
