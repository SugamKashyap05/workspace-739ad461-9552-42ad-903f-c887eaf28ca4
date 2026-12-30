# Orphan Segment Cleanup — 2026-12-30

## Result

Deleted 3 failed-recording segment files, freeing **3491.5 MB** (3,661,103,104 bytes).
`data/recordings` is 8 KB; 45 GB free.

## Audit source

`db/custom.db` — the application database. (`prisma/dev.db` is a stale auth-only database and was not used.)

| Segment file | Bytes | Schedule ID | Schedule | Media | Final MP4 | Decision |
|---|---:|---|---|---|---|---|
| `cmulgdn6k001as578yt9u858e-0-segments.ts` | 872,677,376 | `cmulgdn6k001as578yt9u858e` | failed | failed | absent | delete |
| `cmy1l1xhe0014s528yw7svjss-0-segments.ts` | 986,447,872 | `cmy1l1xhe0014s528yw7svjss` | failed | failed | absent | delete |
| `cmy1mnvbz001fs528z1hdsmes-0-segments.ts` | 1,801,977,856 | `cmy1mnvbz001fs528z1hdsmes` | failed | failed | absent | delete |

All three schedules are `failed`; each has one `failed` `RecordedMedia` row pointing at a final MP4 that is not present. No schedule is pending/active, and no media has status `recording`. The segments are failed-attempt leftovers; deleting them cannot affect playback or an active recording.

## Commands

Dry run (default):

```bash
npx tsx scripts/orphan-sweep.ts
```

Result: 3 scanned, 0 deleted, every file `action: delete`.

Apply:

```bash
npx tsx scripts/orphan-sweep.ts --apply
```

Result: `Deleted 3 file(s); freed 3491.5 MB.`

Post-apply dry run: 0 files.

## Sweep behavior

`src/lib/recorder/orphan-sweep.ts`

- Dry-run by default; `--apply` to delete.
- Deletes failed/cancelled schedules with no final file (or no media record), or schedules with no record.
- Keeps pending/active schedules, in-progress recordings (`status = 'recording'`), and completed finals that exist.
- Runs from `cleanupOldRecordings` in the recorder worker (hourly) and logs a summary.

## Cap fix

`getTotalRecordingsSizeMB` now recurses through `data/recordings`, including `segments/`.
Previously it read only top-level files, so the 3.5 GB of segments was invisible to the 50 GB cap.
After cleanup the worker reports `Current storage: 0.00MB`.

## Verification

- Build: exit 0
- Lint: exit 0
- Worker integration: `Orphan sweep: 0 scanned, 0 deleted, 0 kept, 0.0 MB released.` and `Cleanup finished. Current storage: 0.00MB.`
- Note: the first dry-run had a query bug (the media select omitted `scheduleId`, so media looked empty). Fixed before applying, then re-ran the dry run and confirmed `media: failed` for all three.