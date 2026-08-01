# Recording Architecture Implementation Plan

## Context
The recording architecture audit identified 7 critical bugs and 14 improvement areas. This plan addresses all findings in phases ordered by priority: critical bugs first, then reliability/architecture improvements, then UX/features, then admin integration.

## Phase 1: Critical Bug Fixes

### Task 1.1 — Fix series recording broken from EPG tab (showId not passed)
**Files:** `src/app/player/channel-list.tsx`, `src/app/api/dvr/schedule/route.ts`
**Sub-tasks:**
1.1a — Add `showId` to the POST body in the "Record Series" button's inline fetch call in `channel-list.tsx`
1.1b — Verify `recordSeries` and `showId` branch in `/api/dvr/schedule` route works end-to-end
1.1c — Add test: clicking "Record Series" for an episode with a showId creates a `SeriesRecording` + per-episode `RecordingSchedule` records

### Task 1.2 — Fix schedule cancellation not stopping active FFmpeg processes
**Files:** `src/app/api/dvr/schedules/[id]/route.ts`, `src/lib/recorder/worker.ts`
**Sub-tasks:**
1.2a — Add `abortController` / process kill logic to the worker so cancelling a schedule terminates its FFmpeg child process
1.2b — Update DELETE handler to call worker's cancel method before updating DB status to `'cancelled'`
1.2c — Clean up any `RecordedMedia` record for the cancelled schedule (delete partial file or mark as `'failed'`)
1.2d — Add test: cancelling an active schedule kills the FFmpeg process and updates statuses correctly

### Task 1.3 — Make RecordingControl component functional (no-op fix)
**Files:** `src/app/player/recording-control.tsx`, `src/app/player/video-player.tsx`
**Sub-tasks:**
1.3a — Implement `RecordingControl` component to show a recording indicator (icon + status text) when a channel is being recorded
1.3b — Wire `useRecordingControl` hook to actually control recording state (start/stop quick-record)
1.3c — Add recording status indicator to `video-player.tsx` so users see if a channel is actively being recorded
1.3d — Add test: RecordingControl renders correctly when a schedule is active vs inactive

### Task 1.4 — Fill empty channelUrl in series-recording.ts
**Files:** `src/lib/series-recording.ts`, `src/lib/recorder/worker.ts`
**Sub-tasks:**
1.4a — In `ensureSeriesSchedules()`, look up the channel URL from the database (channel table or ChannelStats) before creating per-episode schedules
1.4b — Pass the resolved `channelUrl` when creating each `RecordingSchedule` for series episodes
1.4c — Add fallback in worker.ts: if `channelUrl` is empty for a series schedule, resolve it from the channel lookup before starting FFmpeg
1.4d — Add test: series schedules created by `ensureSeriesSchedules()` have non-empty `channelUrl`

### Task 1.5 — Deduplicate /api/dvr/schedule and /api/dvr/schedules endpoints
**Files:** `src/app/api/dvr/schedule/route.ts`, `src/app/api/dvr/schedules/route.ts`
**Sub-tasks:**
1.5a — Consolidate schedule creation into a single endpoint (`/api/dvr/schedule`) and remove the duplicate from `/api/dvr/schedules` POST handler
1.5b — Update any callers of the duplicate endpoint to use the canonical endpoint
1.5c — Add test: both old and new paths produce equivalent results

### Task 1.6 — Fix hardcoded Content-Type in playback route
**Files:** `src/app/api/dvr/playback/[id]/route.ts`
**Sub-tasks:**
1.6a — Detect actual file type from `RecordedMedia.filePath` extension or MIME type and set `Content-Type` dynamically
1.6b — Support common recording formats: `.mp4`, `.mkv`, `.ts`
1.6c — Add test: playback route returns correct Content-Type for different file extensions

### Task 1.7 — Implement clip creation (FFmpeg clipping)
**Files:** `src/app/api/clips/route.ts` (or appropriate path), new lib `src/lib/clip-service.ts`
**Sub-tasks:**
1.7a — Implement FFmpeg clip extraction: accept `startTime` and `duration`, run FFmpeg to produce a clip from a recorded file
1.7b — Store clip files in `data/clips/` with proper metadata in DB
1.7c — Add playback endpoint for clips (`/api/clips/[id]/playback`)
1.7d — Add test: creating a clip produces a valid MP4 file of the specified duration

## Phase 2: Core Reliability & Architecture

### Task 2.1 — Add recording status indicator to channel list while watching live TV
**Files:** `src/components/channel-list.tsx` (or wherever channel list renders), `src/lib/recorder/worker.ts`
**Sub-tasks:**
2.1a — Expose active recording channel IDs from worker via an API endpoint or shared state
2.1b — Add "Recording" badge/indicator next to channels that are currently being recorded
2.1c — Persist recording status in DB (`SystemConfig` or new `RecordingStatus` table) so it survives server restarts
2.1d — Add test: channel list shows recording indicator for active recordings

### Task 2.2 — Move FFmpeg concurrency config to SystemConfig (from hardcoded 3)
**Files:** `src/lib/config.ts`, `src/lib/recorder/worker.ts`, `prisma/schema.prisma`, `src/app/api/system/public-config/route.ts`
**Sub-tasks:**
2.2a — Add `maxConcurrentRecordings` field to SystemConfig (default 3)
2.2b — Update worker.ts to read concurrency limit from SystemConfig instead of hardcoded `MAX_CONCURRENT_FFMPEG`
2.2c — Add admin API to update `maxConcurrentRecordings` setting
2.2d — Add test: worker respects configured concurrency limit

### Task 2.3 — Add Prisma migration files (currently using db:push only)
**Files:** `prisma/migrations/` (new directory)
**Sub-tasks:**
2.3a — Create initial migration directory structure with `migration.sql` reflecting current schema
2.3b — Add migration for `SeriesRecording` model (if not already in initial migration)
2.3c — Add migration for any new fields added in Phase 1/2
2.3d — Add test: `prisma migrate deploy` applies cleanly from migration files

### Task 2.4 — Add proper Prisma @relation directives for FK fields
**Files:** `prisma/schema.prisma`
**Sub-tasks:**
2.4a — Add `@relation` to `RecordingSchedule.programId` → `EpgProgram.id`
2.4b — Add `@relation` to `RecordedMedia.scheduleId` → `RecordingSchedule.id`
2.4c — Run `prisma db push` and verify relations work (cascade delete, include queries)
2.4d — Add migration files reflecting the relation changes

### Task 2.5 — Add recording status to RecordedMedia and fix orphaned records
**Files:** `prisma/schema.prisma`, `src/lib/recorder/worker.ts`, `src/lib/series-recording.ts`
**Sub-tasks:**
2.5a — Add `startedAt` and `completedAt` fields to `RecordedMedia` for better lifecycle tracking
2.5b — Improve `reconcileStartup()` to also detect and clean up orphaned `RecordingSchedule` records (not just `RecordedMedia`)
2.5c — When a `RecordingSchedule` is cancelled before FFmpeg starts, ensure no orphaned `RecordedMedia` record is created
2.5d — Add test: server restart correctly identifies and reconciles in-progress recordings

## Phase 3: UX & Feature Enhancements

### Task 3.1 — Add schedule creation dialog/UI component
**Files:** New `src/components/dvr/schedule-dialog.tsx`, update `src/app/dvr/page.tsx`
**Sub-tasks:**
3.1a — Create a `ScheduleDialog` component with form fields: channel, start time, end time, quality, concurrency policy
3.1b — Integrate the dialog into the DVR page as a "New Schedule" button
3.1c — Add series recording support to the dialog (show/episode selection)
3.1d — Add test: dialog creates a valid RecordingSchedule via API

### Task 3.2 — Add webhook/notification support for recording completion
**Files:** `src/lib/recorder/worker.ts`, `src/app/api/webhooks/recording/route.ts` (new)
**Sub-tasks:**
3.2a — Add `WebhookConfig` to SystemConfig (URL, enabled/disabled)
3.2b — When a recording completes/fails, POST an event payload to the configured webhook URL
3.2c — Add in-app notification badge on the DVR page for completed/failed recordings
3.2d — Add test: webhook receives POST when recording status changes to completed

### Task 3.3 — Implement recording quality configuration (from SeriesRecording quality field)
**Files:** `prisma/schema.prisma`, `src/lib/series-recording.ts`, `src/lib/recorder/worker.ts`
**Sub-tasks:**
3.3a — Add `quality` field to `RecordingSchedule` model (values: `auto`, `1080p`, `720p`, `480p`, `360p`)
3.3b — When creating per-episode schedules for a series recording, inherit the `quality` setting
3.3c — Update FFmpeg worker to pass quality-related encoding parameters (e.g., `-vf scale=-2:1080` for 1080p)
3.3d — Add test: series recording with quality=720p creates schedules with quality field set

### Task 3.4 — Add recording pre-scheduling & conflict detection
**Files:** `src/lib/recorder/worker.ts`, `src/app/api/dvr/schedule/route.ts`
**Sub-tasks:**
3.4a — Before creating a schedule, check for overlapping recordings on the same channel
3.4b — If overlap detected, return an error or warning to the client
3.4c — Implement a simple priority system (manual > series > quick-record) for conflict resolution
3.4d — Add test: overlapping schedule creation is rejected with clear error message

## Phase 4: Admin Dashboard Integration

### Task 4.1 — Add recording models to admin-dashboard Prisma schema
**Files:** `admin-dashboard/prisma/schema.prisma` (or link to main DB)
**Sub-tasks:**
4.1a — Add `RecordingSchedule`, `RecordedMedia`, `SeriesRecording` models to admin-dashboard schema
4.1b — Ensure admin-dashboard connects to the same SQLite database or establishes a read-only connection
4.1c — Run `prisma db push` on admin-dashboard to sync schema
4.1d — Add test: admin-dashboard can query recording data

### Task 4.2 — Create admin API routes for recording management
**Files:** `admin-dashboard/src/app/api/recordings/` (new routes)
**Sub-tasks:**
4.2a — `GET /api/recordings` — list all recordings with status, file size, duration, encoder
4.2b — `GET /api/recordings/[id]` — get detailed recording info with EPG data
4.2c — `POST /api/recordings/[id]/cancel` — cancel an active recording (triggers FFmpeg kill)
4.2d — `DELETE /api/recordings/[id]` — delete recording and file
4.2e — Add test: admin API returns correct recording data and can cancel recordings

### Task 4.3 — Build admin UI for viewing/managing recordings
**Files:** `admin-dashboard/src/app/admin/recordings/page.tsx` (new)
**Sub-tasks:**
4.3a — Create recordings table with columns: channel, title, status, duration, file size, encoder, start/end time
4.3b — Add filters: by status (recording/completed/failed), by channel, by date range
4.3c — Add action buttons: View playback, Cancel recording, Delete recording
4.3d — Add recording stats dashboard (total recordings, active recordings, storage used)
4.3e — Add test: admin recordings page renders and all actions work

## Phase 5: Maintenance & Operations

### Task 5.1 — Add disk usage monitoring & quota management
**Files:** `src/lib/config.ts`, `src/lib/recorder/worker.ts`, `prisma/schema.prisma`, `src/app/api/system/public-config/route.ts`
**Sub-tasks:**
5.1a — Add `maxDiskUsageGB` to SystemConfig (default: unlimited)
5.1b — Implement disk usage check in the recorder worker before starting a new recording
5.1c — If disk quota exceeded, pause new recordings and mark as `'failed'` with reason
5.1d — Add admin API endpoint to get current disk usage and quota status
5.1e — Add test: recording is rejected when disk quota is exceeded

### Task 5.2 — Add recording pre-scheduling & conflict detection (also needs indexes)
**Files:** `prisma/schema.prisma`
**Sub-tasks:**
5.2a — Add composite DB index on `RecordingSchedule(status, start, end)` for faster polling queries
5.2b — Add index on `RecordedMedia(userId, status)` for user recording listings
5.2c — Add index on `SeriesRecording(userId, status)` for series recording management
5.2d — Add test: polling query uses index (EXPLAIN or query plan verification)

### Task 5.3 — Add proper shutdown handling (kill FFmpeg on SIGTERM)
**Files:** `server.ts`, `src/lib/recorder/worker.ts`
**Sub-tasks:**
5.3a — Add SIGTERM/SIGINT handler in `server.ts` that gracefully stops all active FFmpeg processes
5.3b — Worker should mark in-progress recordings as `'interrupted'` on shutdown
5.3c — On next boot, `reconcileStartup()` should properly handle `'interrupted'` recordings
5.3d — Add test: SIGTERM terminates FFmpeg and updates statuses correctly

### Task 5.4 — Add indexes on RecordingSchedule for polling performance
**Files:** `prisma/schema.prisma`
**Sub-tasks:**
5.4a — Add `@@index([status, start])` on `RecordingSchedule`
5.4b — Add `@@index([userId, status])` on `RecordingSchedule`
5.4c — Add `@@index([channelId, start, end])` on `RecordingSchedule`
5.4d — Add test: polling query performance is acceptable with 1000+ schedules

## Verification Steps
1. Run `bun run dev` and verify all recording functionality works end-to-end
2. Run Playwright E2E tests for recording UI flows
3. Run `bun run test` for unit tests of recording module
4. Verify FFmpeg recordings complete successfully with all quality settings
5. Verify admin dashboard can view and manage all recordings
6. Verify disk quota enforcement works correctly
7. Verify series recording from EPG tab creates proper schedules
8. Verify schedule cancellation kills FFmpeg processes
