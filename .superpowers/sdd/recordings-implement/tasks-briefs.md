## Phase B Task Briefs — Recording Feature Enhancements

### Task 47 — Recording Timeout
Auto-stop FFmpeg if it runs past the schedule end time. In `worker.ts`'s `checkSchedules()`, find active schedules where `end <= now` with a running process and send SIGINT.

### Task 48 — Recording Start Notification
Show a toast when a scheduled recording begins. The polling endpoint should return a `recentlyStarted` field that the client consumes to trigger a toast.

### Task 49 — Recorded Media with Playback
List completed recordings on the DVR page with video playback. Add `GET /api/dvr/recordings` endpoint with status filtering, and add a playback tab to the DVR page.

### Task 50 — Concurrent Recording Limit Indicator
Show a UI badge when the max concurrent recording limit is reached. Read `maxConcurrentRecordings` from `SystemConfig`, expose via the recording-status endpoint, show count in the video player toolbar.

### Task 51 — Record Similar / Series Recording from Channel List
Allow recording all future episodes of a show from the channel list or video player, using the existing `recordSeries` API flow (`POST /api/dvr/schedule` with `recordSeries: true`).

### Task 52 — Recording Status Persistence
Add `recordingScheduleIds` to the Zustand persist middleware whitelist so recording state survives page refreshes.

### Task 53 — Recording Cleanup on Schedule Cancel
When a pending schedule is cancelled via `cancelRecording()`, also delete any partial recording files that may have been created before the schedule transitioned to `active`.

### Task 54 — EPG Integration for Recording
Pass EPG program metadata (`programId`, `category`, `description`) when creating a recording schedule from the EPG guide rather than just channel info.

### Task 55 — Recording Quality Config
Allow per-channel or global recording quality settings. Store `recordingQuality` in `SystemConfig`, read from the status endpoint, and pass to FFmpeg via `-crf` flag.

### Task 56 — Recording Storage Management
UI for viewing recording file sizes and storage usage on the DVR page. Add a storage stats endpoint and display total/used storage with per-recording size.

### Task 57 — Scheduled Recording Notifications
Notify the user when a series recording captures a new episode and the recording is complete. Integrate with the notification system or use toast to announce new episodes.
