# Spectator reader source

The HTML/CSS/JavaScript reader and signed-sync Worker are included as source.
No real event snapshots, PDF files, deployment identity, or Worker bundle is tracked.

From this directory, with the scheduler installed:

```sh
../../squash-scheduler/.venv/bin/python build.py --scheduler ../../squash-scheduler --workspace ../../squash-scheduler/output/anonymous-demo/tournament
../../squash-scheduler/.venv/bin/python scripts/build-worker.py
node --test tests/reader-order.test.mjs tests/sync-worker.test.mjs
node scripts/preview-sync.mjs
```

Use the actual workspace printed by the demo. All output goes to ignored `dist/`.
An optional local `public-documents/manifest.json` can supply a PDF: `filename`,
`sha256`, `pages`, `exported_at`, `revision_id`, and `status`. Without it the build
omits PDF controls. Never commit that directory or production event data.
Set your own local `.openai/hosting.json` before deployment. macOS background sync
scripts are optional and require a local host setting and Keychain credential.

## Cloud court updates

The reader accepts `/sync/cloud-publish` only with the dedicated Sites runtime secret `CLOUD_PUBLISH_SECRET` and matching `PUBLISH_SOURCE_ID`. Messages are HMAC signed over timestamp, endpoint path, and exact JSON bytes. The cloud envelope contains an explicit public field allowlist and is merged into the existing public snapshot without replacing participant identities, bracket metadata, standings, or scores.

A monotonic source sequence and conditional R2 pointer prevent replay and concurrent overwrite. After the first accepted cloud message, legacy `/sync/update` and `/sync/heartbeat` requests cannot replace the cloud-controlled state. Deploying this code alone does not change the current published schedule or start matches.

The reader polls for published updates every ten seconds. If the connection fails, it keeps the last successfully loaded data and shows the connection status.

### Venue call board

Open `/court-board` on the venue display, then select `進入全螢幕`. Each court shows its current and next match in the published dispatch order, with original scheduled times in Asia/Taipei. An explicitly started match appears first on its active court. Completing a match advances the published queue. The page retains the last loaded board and its publication time if the connection drops.

Deploy the reader before the admin so it accepts the `court_queues` publication field. For a previously published event, an optional Site-local `court-board-bootstrap.json` can pair the acknowledged queues from `/api/court-board-queues` with the exact public snapshot `version`. The board uses this seed only for that version and sequence. Later updates carry the queues in the publication itself.

`node --test tests/*.test.mjs` checks the built Worker. Local preview supports `PORT` (default 8780) and an optional `PREVIEW_SNAPSHOT` file for matching synthetic integration fixtures. Preview secrets are test-only literals and are never used in production.

## Schedule, results, and group standings

- `預定時間` (`/schedule`) shows scheduled matches and supports search by player name or match number.
- `完賽成績` (`/results`) shows confirmed results, including individual game scores. Old `/live` links open this page.
- `各組賽程` (`/brackets`) shows matchups, results, and pool standings for the selected division. Old `/standings` links open this page.

The `/public/live-scores.json` endpoint remains available for compatibility. The reader displays scores from confirmed results.

Confirmed cloud results automatically update the affected pools' points and rankings. Incomplete pools show provisional ranks. For players tied on pool points, use only the matches between those players. Compare games won divided by games lost first, then points won divided by points lost. Players who remain tied share a rank, and the tournament staff determines their final order. Tournament staff also confirms who advances.

The build exports the workspace's stage rules for the Worker and reader. Repeated publications recalculate from the confirmed results and preserve manual decisions recorded outside the cloud workflow.

Run all reader checks with `node --test tests/*.test.mjs` after building.

The reader stores published snapshots in R2 under the bundled workspace ID. A replacement workspace starts with its own bundled schedule. The management console must publish matching workspace IDs, match IDs, and match codes to synchronize updates.
