# Coach workflow simulation verification

Verified on November 28, 2026, against source commit
`759f854462299cb4420eb02e997244f56c68870e`.

All fixtures use synthetic players and tournaments. The run used an isolated
source copy, loopback HTTP, Miniflare D1, and the actual reader Worker in memory.
It made no production requests and changed no production schedules or results.

## Results

| Scope | Passed | Failed |
| --- | ---: | ---: |
| Admin contracts, isolated HTTP, and reader integration | 108 | 0 |
| Reader display, results, and standings | 67 | 0 |
| Local encouragement, tie-breaking, and tournament creation | 62 | 0 |
| Coach rules, encouragement, and advancement across JS/Python | 21 | 0 |
| Total | 258 | 0 |

The admin build and TypeScript check also passed.

The simulations verified these behaviors:

- Incomplete first-round results block encouragement draws. A completed division
  can proceed independently while another division still has missing results.
- Actual first-round losers, including seeds, qualify. Walkovers do not become
  played matches; retirements require review. Duplicate draws are rejected.
- A synthetic four-player division produced an encouragement final between its
  two first-round losers. The final result reached the isolated public reader
  while all existing main-draw results remained unchanged.
- Championship matches use best-of-five rules; other future matches use
  best-of-three rules. Started and completed matches retain their scoring rules.
- Tie-breaking uses results between tied entries, comparing game quotients
  before point quotients. Unresolved ties remain subject to manual review.
- Queue handling, result corrections, stale previews, and concurrent revisions
  pass their admin tests.
- A complete synthetic tournament exercised result entry, walkover,
  advancement, correction, backup restoration, public synchronization, and
  confirmed return to the local workspace with three completed results.
- PDF and Excel exports passed document QA; the generated PDF had five pages.

## Reproduce

Install the locked admin dependencies and the scheduler's development
dependencies. Use Python 3.13, Node 22 or later, a local CJK font no larger than
32 MiB, and a new output directory.

From the repository root:

```sh
python scripts/verify_full_workflow.py --font /path/to/font --output /path/to/new-output
```

Then, from `squash-scheduler`:

```sh
python -m pytest -q tests/test_coach_tiebreak.py tests/test_encouragement.py tests/test_encouragement_draws.py tests/test_local_workflow_rules.py tests/test_local_workflow_small_groups.py tests/test_coach_cloud.py tests/test_cloud_encouragement.py tests/test_cloud_advancement.py
```

The full workflow emits `cloud-receipt.json` and `local-finish-receipt.json` in
the selected output directory. Keep those generated files outside source control.

## Verification limits

This run verifies isolated application behavior, not production end-to-end
acceptance. Physical iOS 12.5 Safari, touch interaction, and device-specific login
behavior still require an actual iPad. GitHub Actions was intentionally skipped.
