# Decisions

Settled decisions that the code cannot show, with the reason and what would
reopen them. Newest first.

## Develop the game here; keep the original run elsewhere (2026-12-15)

- **Decision:** this repository is an actively developed game, not a record of
  the one-shot run that produced it. The run's brief, build log, snapshots and
  manifest were removed from this repository. The run is preserved unchanged
  in the public
  [oneshots collection](https://github.com/davisbuilds/oneshots/tree/main/runs/bit-by-bit).
- **Why:** the repository was split out of that collection on 2026-12-11. Keeping
  the run files here meant treating them as frozen while the game changed
  around them, and the collection already holds the original.
- **Consequences:** change any file here as the game needs. Don't re-add run
  records; link to the collection for provenance. Docs follow the usual
  `docs/system/` and `docs/project/` layout.
- **Revisit when:** the oneshots collection stops preserving the run, or the
  link above stops resolving.
