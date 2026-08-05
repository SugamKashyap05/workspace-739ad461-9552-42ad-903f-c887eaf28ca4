# Design: Recording Feature Bug Fixes

**Date**: 2026-08-05
**Branch**: feature/task-36-cancel-recording-fix
**Status**: Draft — awaiting user review

## Problem Statement

The DVR recording feature has three bugs that degrade the user experience:

1. **`isRecording` never auto-clears** — When the user clicks the red recording dot to start recording, the video player permanently shows "Recording" with a Stop button even after FFmpeg finishes naturally (schedule end, manual stop, or failure). The Zustand store's `isRecording` flag is set to `true` on schedule creation but never transitions back to `false`.

2. **Channel list and video player indicators diverge** — The channel list uses `recordingChannelIds` (real-time FFmpeg process map from `/api/dvr/recording-status`) while the video player badge uses `isRecording` from the store (set manually on schedule creation). These two sources can drift out of sync — e.g., record from the channel list, switch channels, the previous video player still shows "Recording" for the wrong channel.

3. **Up to 60-second delay before recording starts** — The worker's `checkSchedules()` runs on a 60-second interval. After a schedule is created in the DB, the user waits up to 60 seconds for FFmpeg to actually start recording.

## Phase A: Bug Fixes

### A1 — Auto-clear `isRecording` when FFmpeg finishes

**Approach**: The `/api/dvr/recording-status` endpoint already returns `recordingChannelIds` (the set of channel IDs with active FFmpeg processes). The Zustand store compares the currently selected channel's ID against this set on each poll; when the channel ID drops out of `recordingChannelIds`, the store auto-clears `isRecording` to `false`. No new response fields needed.

**Files to modify**:
- `src/stores/recording-store.ts` — add auto-clear logic in the polling callback: if the current channel ID is no longer in `recordingChannelIds`, call `setRecording(false, null)`
- `src/lib/recorder/worker.ts` — ensure `activeRecordingChannelIds` set is cleaned up immediately when FFmpeg exits (process exit event handler)

**Data flow**: Worker detects FFmpeg process exit → removes channel from `activeRecordingChannelIds` → next poll `/api/dvr/recording-status` returns updated `recordingChannelIds` without the finished channel → store auto-clears `isRecording`

### A2 — Unify recording indicator sources

**Approach**: Make the `recordingChannelIds` from `/api/dvr/recording-status` the single source of truth for "which channels currently have active FFmpeg processes." The store exposes a derived `isChannelRecording(channelId)` selector. Both the video player badge and the channel list red dot consume this selector (or the set of active IDs).

The `isRecording` boolean in the store becomes a convenience flag for "the currently selected channel is recording" — derived from `isChannelRecording(selectedChannel.id)`.

**Files to modify**:
- `src/stores/recording-store.ts` — add `isChannelRecording(channelId: string): boolean` selector, derive `isRecording` from it
- `src/app/player/recording-control.tsx` — consume `isChannelRecording(selectedChannelId)` instead of raw `isRecording`
- `src/app/player/video-player.tsx` — consume `isChannelRecording(selectedChannelId)` for the badge
- `src/app/player/channel-list.tsx` — already uses `recordingChannelIds`, continue using it (authoritative source)

### A3 — Reduce recording start delay from 60s to 10s

**Approach**: Change the `checkSchedules()` interval in `worker.ts` from 60,000ms to 10,000ms. This reduces the worst-case scheduling-to-recording delay from 60 seconds to 10 seconds.

**Files to modify**:
- `src/lib/recorder/worker.ts` — change interval constant from `60_000` to `10_000`

## Phase B: Phase 2 Task Definitions

| ID | Task | Description | Scope |
|----|------|-------------|-------|
| 47 | Recording timeout | Auto-stop FFmpeg if it runs past the schedule end time | `worker.ts` — add end-time check in `checkSchedules()` |
| 48 | Recording start notification | Show a toast/indicator when a scheduled recording begins | Store + API route for recording start events |
| 49 | Recorded media with playback | List completed recordings on DVR page with video playback | New `GET /api/dvr/recordings` + DVR page playback tab |
| 50 | Concurrent recording limit | Show a limit indicator when max concurrent recordings is reached | Read `maxConcurrentRecordings` from SystemConfig + UI badge |
| 51 | Record Similar / series recording | Record all future episodes of a show from the channel list | Integrate with existing `recordSeries` API flow |
| 52 | Recording status persistence | Persist recording status across page refreshes | Store `recordingScheduleIds` in Zustand persist middleware |
| 53 | Recording cleanup on schedule cancel | Delete partial recording files when a pending schedule is cancelled | Enhance `cancelRecording()` to handle pending schedules |
| 54 | EPG integration for recording | Show EPG program info in recording schedule creation | Pass `programId` from EPG data when recording |
| 55 | Recording quality config | Allow per-channel or global recording quality settings | SystemConfig field + API route |
| 56 | Recording storage management | UI for viewing recording file sizes and storage usage | Storage stats endpoint + DVR page segment |
| 57 | Scheduled recording notifications | Notify user when a series recording captures a new episode | Notification system integration |

## Architecture Notes

- The `recording-status` polling endpoint is already the right integration point — no new WebSocket/SSR infrastructure needed for Phase A
- The Zustand store uses `persist` middleware — only `scheduleId` is persisted currently; adding `recordingScheduleIds` to the persist whitelist ensures recording state survives page refreshes (A2 side-effect)
- The worker's `checkSchedules()` is the single place where schedules transition from `pending` → `active`; modifying the interval is the only change needed for A3
- No new database tables or migrations needed for Phase A

## Success Criteria

1. After a recording finishes (FFmpeg exits naturally), the video player badge clears "Recording" within 10 seconds (one polling cycle)
2. The channel list red dot and video player badge always show consistent recording state
3. After scheduling a recording, FFmpeg starts within 10 seconds (worst case)
4. No regression in existing DVR page stop/cancel functionality
