# OTT Platform Enhancement Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the IPTV streaming project competitive with other OTT/live TV platforms (Pluto TV, YouTube TV, Sling TV, IPTV-org web player) by adding high-impact features in four phases.

**Architecture:** Phased rollout — each phase delivers independently valuable functionality. Reuses existing HLS player hook, Prisma models, Next.js App Router patterns, and API route conventions. New DB columns use nullable fields with sensible defaults to avoid migration-breaking changes.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Prisma + SQLite, HLS.js, Tailwind CSS v4, shadcn/ui, node-cron, FFmpeg

## Global Constraints

- All new API routes must follow existing auth patterns (public routes stay public, auth-required routes use `getServerSession`)
- New Prisma fields are nullable with defaults — no breaking schema pushes
- Player custom controls maintain the current CSS hover-based show/hide pattern
- All new UI components go in `src/app/player/` or new `src/app/[feature]/` pages
- TypeScript strict mode — no `any` types introduced
- FFmpeg recording concurrency stays capped at `MAX_CONCURRENT_FFMPEG = 3`

---

## Phase 1: Player UX Enhancements (Quick Wins)

**Why this phase:** These features are high-visibility, low-complexity improvements that immediately make the player feel more competitive with Pluto TV and similar platforms. They build on existing infrastructure without requiring schema changes.

### Task 1.1: Add Quality Selector to Player Overlay

**Files:**
- Modify: `src/app/player/video-player.tsx` (add quality dropdown to controls)
- Modify: `src/app/player/types.ts` (no new types needed — `QualityValue` already exists)
- Modify: `src/app/page.tsx` (pass `selectedQuality` and `setSelectedQuality` to VideoPlayer)
- No new files needed

**Interfaces:**
- VideoPlayer receives `selectedQuality: QualityValue` and `onQualityChange: (q: QualityValue) => void` as props
- Reuses the existing `QualityValue` type and the `selectedQuality` state already managed in `page.tsx`

**Implementation:**
- Add a quality Select dropdown to the VideoPlayer overlay controls bar (next to the Live/DVR toggle)
- Dropdown options: Auto, 360p, 480p, 720p, 1080p (matching the existing `QualityValue` union)
- When user changes quality, call `onQualityChange` which propagates up to `page.tsx`, which updates `selectedQuality` state
- The HLS player hook already handles quality changes on stream reload via `selectedQuality` prop
- Style: same translucent dark bg as other overlay controls, dropdown aligned right

**Verification:**
- Select each quality level from the dropdown and confirm the stream reloads at the correct resolution
- Verify "Auto" option reloads with auto-level selection
- Check that quality state persists across channel switches (it should reset to "auto" on new channel)

---

### Task 1.2: Add Playback Speed Control

**Files:**
- Modify: `src/app/player/video-player.tsx` (add speed toggle to controls)
- Modify: `src/app/page.tsx` (add `playbackSpeed` state, pass as prop)

**Interfaces:**
- VideoPlayer receives `playbackSpeed: number` and `onPlaybackSpeedChange: (speed: number) => void`
- `playbackSpeed` is a number (0.5, 0.75, 1, 1.25, 1.5, 2)

**Implementation:**
- Add a speed button to the player overlay (shows "1x" by default, cycling through speeds on click)
- Speeds: `[0.5, 0.75, 1, 1.25, 1.5, 2]`
- On click, cycle to next speed and call `onPlaybackSpeedChange`
- `page.tsx` manages `playbackSpeed` state and passes it to `<video>` as `playbackRate` attribute
- The HLS.js hook does not need modification — HLS.js respects the video element's `playbackRate`

**Verification:**
- Click speed button and confirm it cycles through 0.5x → 0.75x → 1x → 1.25x → 1.5x → 2x → 0.5x
- Verify playback rate changes are reflected in the video element
- Verify speed resets to 1x on channel change

---

### Task 1.3: Add Subtitle/Caption Toggle (Basic)

**Files:**
- Modify: `src/app/player/video-player.tsx` (add subtitle toggle button)
- Modify: `src/hooks/use-hls-player.ts` (expose textTracks from HLS.js)
- Modify: `src/app/page.tsx` (pass subtitle state)
- Modify: `src/app/player/types.ts` (add `SubtitleTrack` interface)

**Interfaces:**
- `SubtitleTrack` in types.ts: `{ kind: string; language: string; label: string; src: string }`
- VideoPlayer receives `subtitleTracks: SubtitleTrack[]`, `activeSubtitleTrack: string | null`, `onSubtitleToggle: (trackId: string | null) => void`

**Implementation:**
- In `use-hls-player.ts`, listen to `hls.on(Hls.Events.SUBTITLE_TRACKS_FOUND)` to capture available subtitle tracks
- Expose subtitle tracks via a ref or callback to the parent
- Add a subtitle icon button (🗨️ or "CC") to the player overlay
- When clicked, show a dropdown of available subtitle tracks plus "Off" option
- When a track is selected, enable the corresponding `TextTrack` on the video element
- If HLS.js provides `hls.subtitleTrack`, set `video.textTracks` accordingly

**Verification:**
- Load a stream with embedded subtitles (some IPTV streams have VTT in HLS manifests)
- Confirm subtitle toggle button appears when tracks are available
- Confirm toggling shows/hides subtitles
- Confirm "Off" option hides subtitles

---

### Task 1.4: Add Keyboard Shortcut Overlay/Help Modal

**Files:**
- Modify: `src/app/player/video-player.tsx` (add help modal component)
- Modify: `src/app/page.tsx` (add `showShortcutsHelp` state, handle `?` key)

**Interfaces:**
- Add `HelpModal` component in `src/app/player/` that displays available keyboard shortcuts
- `page.tsx` adds `?` key handler that toggles the help modal

**Implementation:**
- Create `src/app/player/help-modal.tsx` — a simple overlay modal listing all shortcuts
- Add `onSetShowShortcutsHelp` callback prop to VideoPlayer (or manage in page.tsx)
- Add `?` key handler in page.tsx's keyboard shortcut useEffect
- Modal shows: Space/K (play/pause), F (fullscreen), M (mute), arrows (seek/volume), L (low-latency), ? (help)

**Verification:**
- Press `?` during playback and confirm help modal appears
- Confirm all shortcuts listed match actual behavior
- Press `?` again or Escape to dismiss

---

## Phase 2: Advanced DVR & EPG (Core IPTV Differentiators)

**Why this phase:** Series recording, auto-scheduling from EPG, and a grid EPG view are the features that differentiate an IPTV app from a basic channel list. These require schema changes and new API routes.

### Task 2.1: Add Show/Series Model to Prisma Schema

**Files:**
- Modify: `prisma/schema.prisma` (add `Show` and `Episode` models)
- Run: `bun run db:push` (or `npx prisma db push`)

**Schema additions:**
```prisma
model Show {
  id          String   @id @default(cuid())
  tvgId       String?  @unique // from EPG tvg-id if available
  name        String
  description String?
  genre       String[]
  network     String?
  logo        String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  programs    EpgProgram[]
  seriesRecordings SeriesRecording[]
}

model Episode {
  id          String   @id @default(cuid())
  showId      String
  show        Show     @relation(fields: [showId], references: [id], onDelete: Cascade)
  title       String
  description String?
  season      Int?
  episode     Int?
  airDate     DateTime
  duration    Int?     // seconds
  tvgId       String?
  createdAt   DateTime @default(now())
}

model SeriesRecording {
  id          String   @id @default(cuid())
  userId      String
  showId      String
  show        Show     @relation(fields: [showId], references: [id], onDelete: Cascade)
  status      String   @default("active") // active | paused | completed | cancelled
  maxEpisodes Int      @default(0) // 0 = unlimited
  quality     String   @default("auto")
  createdAt   DateTime @default(now())
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, showId])
}
```

**Verification:**
- Run `bun run db:push` — confirm no migration errors
- Run `bun run db:generate` — confirm Prisma client regenerates
- Verify new models appear in Prisma Studio (optional check)

---

### Task 2.2: Fix EPG Tab Record Button (Bug Fix)

**Files:**
- Modify: `src/app/player/channel-list.tsx` (fix Record button in EPG tab)
- Modify: `src/app/page.tsx` (ensure fetchEpisodes passes channel info)

**What's wrong:** The EPG tab "Record" button calls `POST /api/dvr/schedule` with only `{ programId, concurrencyPolicy }` — missing required fields `channelId`, `channelUrl`, `title`, `start`, `end`.

**Fix:** When the user clicks "Record" on an EPG program, the call should include all required fields by looking up the program's channel from `selectedChannel`:

```typescript
// In channel-list.tsx EPG tab Record button onClick:
onClick={async () => {
  if (!selectedChannel) return;
  const res = await fetch('/api/dvr/schedule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      channelId: selectedChannel.id,
      channelUrl: selectedChannel.url,
      programId: episode.id,
      title: episode.title,
      start: episode.start,
      end: episode.stop || episode.end,
      concurrencyPolicy: 'prioritize_recording',
    }),
  });
  // ... existing toast logic
}}
```

**Verification:**
- Go to the EPG tab, click "Record" on a program
- Confirm the schedule is created in the DB (check `RecordingSchedule` table)
- Verify no 400 error is returned

---

### Task 2.3: Add Series Recording (Record All Episodes of a Show)

**Files:**
- Modify: `src/app/api/dvr/schedule/route.ts` (add series recording support)
- Modify: `src/lib/recorder/worker.ts` (handle series recording auto-creation)
- Modify: `src/app/dvr/page.tsx` (show series recordings)
- Modify: `src/app/player/channel-list.tsx` (add "Record Series" option in EPG tab)
- New: `src/lib/series-recording.ts` (utility to find upcoming episodes for a show and auto-create schedules)

**Implementation:**
- Add a `recordSeries` boolean field to `POST /api/dvr/schedule` body
- When `recordSeries` is true, create a `SeriesRecording` record instead of a single `RecordingSchedule`
- In `series-recording.ts`, implement `createSeriesRecording(showId, userId)` which queries all `EpgProgram` entries for the show and creates `RecordingSchedule` records for future episodes
- In the worker's `checkSchedules()`, also process schedules linked to `SeriesRecording` (via a new relation or by querying `SeriesRecording` for active ones and generating schedules)
- Add a "Record Series" button in the EPG tab per-show (when multiple episodes exist)

**Verification:**
- Click "Record Series" for a show with 3 upcoming episodes
- Confirm 3 `RecordingSchedule` records are created with status `pending`
- Confirm the worker picks them up and starts recording as their start times arrive

---

### Task 2.4: Build EPG Grid View

**Files:**
- New: `src/app/epg-grid/page.tsx` — full-screen grid EPG view
- Modify: `src/app/layout.tsx` (add nav link to EPG Grid)
- Modify: `src/lib/epg.ts` or create `src/lib/epg-grid.ts` (fetch EPG data for multiple channels across a time range)

**Implementation:**
- EPG grid page shows channels as rows and time slots as columns (24-hour view)
- Fetches EPG programs for all channels in the selected country via `/api/iptv/epg?country=XX` or the per-channel `/api/epg/[channelId]` endpoint
- Renders a scrollable grid: Y-axis = channels, X-axis = time columns (2-hour blocks)
- Each program cell shows title (truncated), colored by channel/category, clickable to tune
- Today's date header, with scroll to current time marker
- Controls: country selector, channel filter, time range (today/tomorrow)

**Verification:**
- Navigate to `/epg-grid` from the header
- Confirm grid renders with channel rows and time columns
- Confirm programs appear in correct time slots
- Confirm clicking a program card sets the channel as active (navigates to player with that channel)

---

### Task 2.5: Add Recording Management (Cancel, Delete, List)

**Files:**
- New: `src/app/api/dvr/schedules/route.ts` — `GET /api/dvr/schedules` (list schedules for current user)
- New: `src/app/api/dvr/schedules/[id]/route.ts` — `DELETE /api/dvr/schedules/[id]` (cancel a pending schedule)
- Modify: `src/app/dvr/page.tsx` — add schedule tab alongside recordings tab
- Modify: `src/app/player/recording-control.tsx` — expose recording status/progress

**Implementation:**
- `GET /api/dvr/schedules` queries `RecordingSchedule` for current user, returns all with status, progress (based on start/end times)
- `DELETE /api/dvr/schedules/[id]` sets status to `cancelled` or deletes the record, also kills any active FFmpeg process if the schedule is currently recording
- DVR page gets a tab switcher: "Recordings" (existing) and "Schedules" (new)
- Schedules tab shows: program title, channel, start/end time, status, action buttons (cancel for pending, delete for completed/failed)

**Verification:**
- Create a pending schedule, then cancel it via the UI
- Confirm schedule status changes to `cancelled` in DB
- Confirm FFmpeg process is killed (no orphaned recording)
- Verify completed recordings are still accessible for playback

---

## Phase 3: Accessibility & Personalization

**Why this phase:** Accessibility and personalization broaden the user base and improve engagement. These features are medium-effort but have high user impact.

### Task 3.1: Add Multiple User Profiles

**Files:**
- Modify: `prisma/schema.prisma` (no new models needed — reuse `User` with `role` field)
- Modify: `src/lib/auth.ts` (add profile switching support)
- New: `src/app/profiles/page.tsx` — profile management page
- New: `src/app/profiles/switch/page.tsx` — profile switcher (simple UI)
- Modify: `src/app/layout.tsx` — add profile switcher to UserMenu

**Interfaces:**
- Reuse existing `User` model — add optional `profileName` and `profileAvatar` fields (nullable, optional)
- Each user can have one active profile; switching is just updating `profileName` on the User record

**Implementation:**
- Add a profile dropdown in UserMenu allowing users to set a display name and avatar emoji/color
- The profile name is shown in the header and used in "Welcome back, {profileName}" messages
- Profile switching stays within the same auth session (same user, different display name)
- No child profiles or PIN protection in this phase (that's Phase 4 — parental controls)

**Verification:**
- Set a profile name and confirm it appears in the header
- Clear profile name and confirm it reverts to "User" or email

---

### Task 3.2: Add Personalized Recommendations

**Files:**
- New: `src/lib/recommendations.ts` — recommendation engine
- New: `src/app/api/recommendations/route.ts` — `GET /api/recommendations`
- Modify: `src/app/page.tsx` — add "Because You Watched" row

**Implementation:**
- `getRecommendations(userId)` takes a user's watch history + favorites and returns:
  - Channels from the same category as frequently watched channels
  - Programs from the EPG for favorite channels
  - Trending channels weighted by the user's past viewing
- Simple heuristic-based algorithm (no ML needed):
  - Get user's top 3 watched categories (from watch history + channel categories)
  - Get user's top 3 favorited channels
  - Return trending channels in those categories + EPG programs from favorite channels
  - Deduplicate and limit to 10 results
- API returns array of recommendation items (`{ type: 'channel' | 'program', ... }`)
- Home page adds a "Recommended For You" row below "Trending Now"

**Verification:**
- Watch/favorite channels from 2+ categories, then load home page
- Confirm recommendations reflect those categories/channels
- For new users with no history, fall back to generic trending

---

### Task 3.3: Add Continue Watching Row

**Files:**
- Modify: `src/app/page.tsx` — add "Continue Watching" row
- Modify: `src/lib/history.ts` or existing history tracking to store `lastPosition` (ms offset)
- Modify: `src/app/api/history/route.ts` — accept and store `lastPosition`

**Implementation:**
- When a user switches channels or navigates away, store the current playback position
- On home page, show "Continue Watching" row with channels the user was last watching
- Each card shows channel logo, name, and a "Resume" button that jumps to the last position
- For live streams, "Resume" meaning is "return to this channel" — no actual position seek needed
- For DVR playback, "Resume" seeks to the saved position within the recording

**Verification:**
- Start watching a channel, then navigate away
- Confirm "Continue Watching" row appears on home page
- Click "Resume" and confirm the channel loads (live or DVR)

---

### Task 3.4: Add Content Ratings & Age Indicators

**Files:**
- Modify: `src/types/iptv.ts` (add `rating` field to `EPGProgram`)
- Modify: `src/lib/free-catalog/types.ts` (add `rating` field to `FreeContentItem`)
- Modify: `src/app/player/video-player.tsx` (show rating badge)
- No DB schema changes needed (add as optional fields or derive from existing data)

**Implementation:**
- Add `rating?: string` to `EPGProgram` type (e.g., "G", "PG", "TV-14", "TV-MA", "NR")
- Show rating badge next to channel name or in EPG program cards
- In the discover page, show age-appropriate labels on content cards
- Add a content filter toggle in the header (hide mature content) — stored in `SystemConfig` or localStorage

**Verification:**
- Confirm rating badges appear on EPG programs and content cards
- Toggle "Hide Mature Content" and confirm TV-MA/NC-17 content is filtered

---

## Phase 4: Community & Social Features

**Why this phase:** These features transform the app from a solo viewing tool into a community platform. They are longer-term investments.

### Task 4.1: Add Clip Creation & Sharing

**Files:**
- New: `src/app/api/clips/route.ts` — `POST /api/clips` (create clip)
- New: `src/app/api/clips/[id]/route.ts` — `GET /api/clips/[id]` (get clip URL)
- Modify: `src/app/player/video-player.tsx` (add clip creation UI — start/stop buttons)
- Modify: `prisma/schema.prisma` (add `Clip` model)

**Schema addition:**
```prisma
model Clip {
  id          String   @id @default(cuid())
  userId      String
  title       String
  channelId   String
  channelName String
  startTime   Int      // seconds into the recording/stream
  endTime     Int      // seconds into the recording/stream
  filePath    String   // generated clip file path
  duration    Int      // seconds
  createdAt   DateTime @default(now())
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

**Implementation:**
- Add a "Clip" button to the player overlay
- When active, the user sets in/out points via the DVR timeline slider
- On save, FFmpeg creates a short clip from the recording/stream buffer
- Clip file stored in `data/clips/` alongside recordings
- CLI/shareable link generated and shown to user

**Verification:**
- Start a clip, set start/end times, save
- Confirm clip file is created in `data/clips/`
- Confirm clip is playable via `/api/clips/[id]`

---

### Task 4.2: Add Watchlist / My List

**Files:**
- Modify: `prisma/schema.prisma` — add `watchlist` relation to User or a separate `WatchlistItem` model
- New: `src/app/api/watchlist/route.ts` — CRUD for watchlist
- Modify: `src/app/player/channel-list.tsx` — add "Add to My List" button
- New: `src/app/watchlist/page.tsx` — dedicated watchlist page

**Implementation:**
- `WatchlistItem` model: `id`, `userId`, `channelId`, `channelName`, `channelUrl`, addedAt
- API endpoints: `GET /api/watchlist`, `POST /api/watchlist`, `DELETE /api/watchlist/[id]`
- In channel list, each row gets a "+" button to add to watchlist
- Watchlist page shows a grid of channels ready to watch

**Verification:**
- Add channels to watchlist from the channel list
- Navigate to watchlist page — confirm added channels appear
- Click a channel — navigates to live player
- Remove from watchlist — confirm it disappears

---

### Task 4.3: Add Background Audio Mode

**Files:**
- Modify: `src/app/page.tsx` — addMediaSession API integration, handle page visibility
- Modify: `src/hooks/use-hls-player.ts` — add page visibility listener that pauses video but keeps audio

**Implementation:**
- Use the Media Session API (`navigator.mediaSession.setActionHandler`) to show now-playing info on lock screen
- Add `document.addEventListener('visibilitychange')` — when page becomes hidden, switch video to `display: none` but keep `video.play()` for audio-only playback
- Add an audio-only toggle in the player controls (icon: headphones / audio wave)
- When audio-only mode is active, reduce HLS.js buffer size to save bandwidth

**Verification:**
- Switch to another tab — confirm audio continues playing
- Confirm lock screen metadata shows current channel name
- Toggle audio-only mode — confirm video is hidden but audio plays

---

### Task 4.4: Add EPG Program Reminders

**Files:**
- Modify: `prisma/schema.prisma` — add `Reminder` model
- New: `src/app/api/reminders/route.ts` — CRUD for reminders
- Modify: `src/app/player/channel-list.tsx` (EPG tab) — add "Set Reminder" button
- New: `src/lib/reminder-check.ts` — scheduled check (runs on server) that notifies users of upcoming reminders

**Schema addition:**
```prisma
model Reminder {
  id          String   @id @default(cuid())
  userId      String
  programId   String
  channelId   String
  channelName String
  programTitle String
  startTime   DateTime
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, programId])
}
```

**Implementation:**
- User clicks "Set Reminder" on an EPG program → creates `Reminder` record
- A cron job (in the EPG daemon or a new reminder daemon) checks every 5 minutes for reminders where `startTime - now() <= 10 minutes` and creates a `Notification` record
- Notifications are displayed in a toast when the user next loads the page or via in-app notification badge

**Verification:**
- Set a reminder for a program 30 minutes from now
- Confirm reminder appears in the EPG tab with a bell icon
- 10 minutes before the program, verify a notification is generated

---

## Verification Summary

### Phase 1 Verification (run after each task)
```bash
npm run dev               # Start dev server
# Open browser to http://localhost:1919
# Test each feature manually
```

### Phase 2 Verification
```bash
npm run dev
# 1. Confirm DB schema pushes work: bun run db:push
# 2. Test series recording from EPG tab
# 3. Navigate to /epg-grid and confirm grid renders
# 4. Create, cancel, and delete schedules via DVR page
```

### Phase 3 Verification
```bash
npm run dev
# 1. Set a profile name and confirm it appears in header
# 2. Watch channels from different categories, then check recommendations
# 3. Navigate away and back — confirm "Continue Watching" appears
# 4. Toggle content rating filter and confirm mature content is hidden
```

### Phase 4 Verification
```bash
npm run dev
# 1. Create a clip and confirm it's playable
# 2. Add channels to watchlist, navigate to watchlist page
# 3. Switch browser tab — confirm audio continues
# 4. Set a reminder, confirm notification appears
```

### Full Integration Test
```bash
npm run build
npm start   # Test production build
# Repeat all Phase verification steps on production build
```
