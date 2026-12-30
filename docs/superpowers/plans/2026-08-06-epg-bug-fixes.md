# EPG Bug Fixes Plan

## Context

 six bugs were identified in the EPG (Electronic Program Guide) system of the IPTV streaming platform. These bugs span the EPG Grid page, the runtime XMLTV parser, the nightly daemon, the recording service, and the content filter system. This plan provides a phased approach to fixing them.

## Global Constraints

- All changes must be TypeScript-compliant with no type errors
- No breaking changes to existing API contracts
- Database schema changes require `npm run db:push` or `npm run db:migrate`
- All new code must follow existing patterns in the codebase
- The subagent-driven-development process must be followed (implementer → task reviewer → fix loop)

---

## Task 1: Fix EPG Grid `getProgramsForSlot` key mismatch (Bug 1)

**File:** `src/app/epg-grid/page.tsx` line 221
**Problem:** `getProgramsForSlot(channel.id, hour)` uses the composite channel ID (e.g., `iptv-org-cnn`) but `epgData` is keyed by `tvgId` (e.g., `cnn`). This makes all time-slot cells permanently empty.
**Fix:** Change `channel.id` to `channel.tvgId || ''` on line 221.
**Risk:** None — this is a one-line fix.

## Task 2: Fix EPG Grid date navigation refetch (Bug 6)

**File:** `src/app/epg-grid/page.tsx` line 80
**Problem:** `navigateDay(-1/+1)` changes `selectedDate` but the `useEffect` only depends on `[selectedCountry]`, so date changes don't trigger a data refetch.
**Fix:** Add `selectedDate` to the `useEffect` dependency array.
**Risk:** Low — may cause extra fetches when date changes; acceptable since the grid already supports date-based filtering via `getProgramsForSlot` using `selectedDate`.

## Task 3: Fix `createSeriesSchedules` showId filter (Bug 4)

**File:** `src/lib/recording-service.ts` lines 34-41
**Problem:** `createSeriesSchedules` accepts `showId` parameter but the `epgProgram.findMany` query only filters by `channelId` and `start >= now`. It should also filter by `showId` to only schedule episodes belonging to the specific show.
**Fix:** Add `showId` to the where clause: `where: { channelId, showId, start: { gte: now } }`.
**Risk:** None — straightforward where-clause addition.

## Task 4: Fix rating field — add XMLTV rating parsing (Bug 2)

**Files:** `src/lib/epg.ts`, `src/lib/epg/daemon.ts`, `src/app/api/iptv/epg/route.ts`, `src/app/api/epg/[channelId]/route.ts`
**Problem:** `EPGProgram` type has `rating?: string` but neither parser (runtime `fetchEPG` or daemon `syncEpg`) extracts the `<rating>` element from XMLTV. The content filter in `page.tsx` and the rating badge in `video-player.tsx` are dead code.
**Fix:**
1. Add rating extraction to `src/lib/epg.ts` — parse `prog.rating` (XMLTV `<rating>` element, typically `rating.system="MPAA".rating`)
2. Add rating extraction to `src/lib/epg/daemon.ts` — similar parsing with `@_` prefix
3. Propagate `rating` through both API route transformations
4. Add `rating` column to `EpgProgram` Prisma model and run migration

**Risk:** Medium — requires DB schema change and Prisma migration.

## Task 5: Refactor EPG Grid to use bulk endpoint (Bug 5)

**File:** `src/app/epg-grid/page.tsx` lines 54-71
**Problem:** Grid fires N individual `GET /api/epg/:channelId` calls (up to 30) instead of using the existing bulk `GET /api/iptv/epg` endpoint.
**Fix:** Replace the N+1 fetch loop with a single call to `GET /api/iptv/epg?country=XX`, then map the results into the same `epgMap` shape.
**Risk:** Low — the bulk endpoint returns "now playing" data (single current program per channel) not upcoming programs, so it provides less data than the per-channel endpoint. Need to verify if the bulk endpoint provides enough data for the grid display.

## Task 6: Implement showId population in daemon EPG sync (Bug 3)

**Files:** `src/lib/epg/daemon.ts`, Prisma schema
**Problem:** Daemon syncs EPG programs but never sets `showId` on the `EpgProgram` records, even though the schema supports it. The `show` relation is dead for daemon-synced data.
**Fix:** Implement show-matching logic in the daemon:
1. Query all `Show` records from the database
2. For each EPG program, fuzzy-match `program.title` against `show.name`
3. Set `showId` on the created `EpgProgram` record
4. This is an approximation — exact mapping requires user input or a proper mapping table

**Risk:** Medium — fuzzy matching may produce false positives; this is best-effort.

---

## Phasing

**Phase 1 (quick wins, independent):** Tasks 1, 2, 3 — one-line fixes with no test dependencies
**Phase 2 (medium effort):** Task 5 (bulk endpoint refactor) — depends on verifying bulk endpoint data shape
**Phase 3 (higher effort):** Tasks 4, 6 — require DB schema changes and multi-file coordination
