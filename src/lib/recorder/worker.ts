import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { db } from '@/lib/db';
import { ensureSeriesSchedules } from '@/lib/series-recording';
import { getSystemConfig } from '@/lib/config';
import { validateStreamUrl } from '@/lib/validate-url';
import { RecordingSchedule } from '@prisma/client';

const RECORDINGS_DIR = path.join(process.cwd(), 'data', 'recordings');
const SEGMENTS_DIR = path.join(process.cwd(), 'data', 'recordings', 'segments');
const MAX_RETRIES = 3;
const RETRY_DELAYS_MS = [10_000, 30_000, 60_000];
const activeProcesses = new Map<string, ChildProcess>();
const activeRecordingChannelIds = new Set<string>();
const activeChannelProcesses = new Map<string, ChildProcess>(); // channelId -> process
const inFlightSchedules = new Set<string>();

if (!fs.existsSync(RECORDINGS_DIR)) {
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
}

if (!fs.existsSync(SEGMENTS_DIR)) {
  fs.mkdirSync(SEGMENTS_DIR, { recursive: true });
}

function isTransientFailure(exitCode: number | null, stderr: string): boolean {
  // Explicit kill signals are not transient
  if (exitCode === 130 || exitCode === 143) return false;
  if (exitCode === null) return true; // process killed/timeout without explicit signal
  const transientPatterns = [
    'Connection reset',
    'Connection timed out',
    'Network is unreachable',
    'Temporary failure in name resolution',
    'ENOENT',
    'ECONNRESET',
    'ETIMEDOUT',
    'ECONNREFUSED',
    'Connreset',
  ];
  return transientPatterns.some(p => stderr.includes(p));
}

async function checkFfmpegRunning(filePath: string): Promise<boolean> {
  for (const [, proc] of activeProcesses) {
    if (proc.exitCode === null) {
      return true;
    }
  }
  // Fallback: heuristic — file exists and is non-zero size suggests a recent write
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    return stat.size > 0;
  } catch {
    return false;
  }
}

async function reconcileStartup() {
  console.log('[Recorder Worker] Reconciling startup state...');

  // Reconcile orphaned RecordedMedia records (status: 'recording' but no running FFmpeg process)
  const orphanedMedia = await db.recordedMedia.findMany({
    where: { status: 'recording' },
  });

  for (const media of orphanedMedia) {
    const isAlive = await checkFfmpegRunning(media.filePath);
    if (!isAlive) {
      console.log(`[Recorder Worker] Orphaned recording detected for ${media.id}, marking as failed.`);
      await db.recordedMedia.update({
        where: { id: media.id },
        data: { status: 'failed', completedAt: new Date() },
      });

      // Also mark the parent schedule as failed if it's still 'active'
      if (media.scheduleId) {
        await db.recordingSchedule.update({
          where: { id: media.scheduleId },
          data: { status: 'failed', updatedAt: new Date() },
        });
      }
    } else {
      console.log(`[Recorder Worker] Found active detached ffmpeg for ${media.id}.`);
    }
  }

  // Reconcile orphaned RecordingSchedule records (status: 'active' but no running FFmpeg process)
  const activeSchedules = await db.recordingSchedule.findMany({
    where: { status: 'active' },
  });

  for (const schedule of activeSchedules) {
    const proc = activeProcesses.get(schedule.id);
    if (!proc) {
      // Also check if there's a RecordedMedia record with status 'recording' for this schedule
      const activeMedia = schedule.id
        ? await db.recordedMedia.findFirst({
            where: { scheduleId: schedule.id, status: 'recording' },
          })
        : null;

      const hasActiveMedia = activeMedia
        ? await checkFfmpegRunning(activeMedia.filePath)
        : false;

      if (!proc && !hasActiveMedia) {
        console.log(`[Recorder Worker] Orphaned schedule detected for ${schedule.id}, marking as failed.`);
        await db.recordingSchedule.update({
          where: { id: schedule.id },
          data: { status: 'failed', updatedAt: new Date() },
        });

        // Also update any related RecordedMedia that's still 'recording'
        if (activeMedia) {
          await db.recordedMedia.update({
            where: { id: activeMedia.id },
            data: { status: 'failed', completedAt: new Date() },
          });
        }
      } else {
        console.log(`[Recorder Worker] Found active schedule ${schedule.id} with active media or process.`);
      }
    } else {
      console.log(`[Recorder Worker] Found active schedule ${schedule.id} with running process.`);
    }
  }
}

async function resolveChannelUrlFallback(channelId: string): Promise<string> {
  // 1. Try ChannelAlternative where channelId matches
  const alternative = await db.channelAlternative.findFirst({
    where: { channelId },
  });

  if (alternative?.channelUrl) {
    return alternative.channelUrl;
  }

  // 2. Try existing RecordingSchedule with same channelId and non-empty channelUrl
  const existingSchedule = await db.recordingSchedule.findFirst({
    where: {
      channelId,
      channelUrl: { not: '' },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (existingSchedule?.channelUrl) {
    return existingSchedule.channelUrl;
  }

  return '';
}

async function probeStream(channelUrl: string, timeoutMs: number = 5000): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = spawn('ffmpeg', [
      '-y',
      '-timeout', String(timeoutMs * 1000),
      '-i', channelUrl,
      '-f', 'null',
      '-'
    ]);

    let stderr = '';
    probe.stderr.on('data', (d) => { stderr += d.toString(); });

    const timer = setTimeout(() => {
      probe.kill('SIGTERM');
      resolve(false);
    }, timeoutMs + 1000);

    probe.on('close', (code) => {
      clearTimeout(timer);
      const hasStreamInfo = stderr.includes('Duration:') || stderr.includes('Stream:');
      const hasNoInputError = !stderr.includes('Invalid data found when processing input');
      resolve(hasStreamInfo && hasNoInputError);
    });

    probe.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

function sanitizeFilename(str: string): string {
  return str
    .replace(/[^a-zA-Z0-9_\- .]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .substring(0, 60);
}

interface FfmpegPhaseResult {
  success: boolean;
  exitCode: number | null;
  stderr: string;
}

function runFfmpegPhase(scheduleId: string, channelId: string, args: string[], label: string): Promise<FfmpegPhaseResult> {
  return new Promise((resolve) => {
    const child = spawn('ffmpeg', args);
    let stderr = '';

    // Register in activeProcesses and activeChannelProcesses once spawn succeeds and process is running.
    if (child.exitCode === null) {
      activeProcesses.set(scheduleId, child);
      activeRecordingChannelIds.add(channelId);
      activeChannelProcesses.set(channelId, child);
    }

    child.stderr.on('data', (data) => {
      stderr += data.toString();
      console.log(`[Recorder Worker] ${label} stderr: ${data.toString().trim()}`);
    });

    child.stdout.on('data', (data) => {
      console.log(`[Recorder Worker] ${label} stdout: ${data.toString().trim()}`);
    });

    child.on('error', (err) => {
      console.error(`[Recorder Worker] ${label} FFmpeg process error: ${err.message}`);
      activeProcesses.delete(scheduleId);
      activeRecordingChannelIds.delete(channelId);
      activeChannelProcesses.delete(channelId);
      resolve({ success: false, exitCode: null, stderr });
    });

    child.on('close', (code) => {
      activeProcesses.delete(scheduleId);
      activeRecordingChannelIds.delete(channelId);
      activeChannelProcesses.delete(channelId);
      if (code !== 0 && code !== 255) {
        console.error(`[Recorder Worker] ${label} FFmpeg exited with code ${code}`);
      }
      resolve({ success: code === 0 || code === 255, exitCode: code, stderr });
    });
  });
}

async function startRecording(schedule: RecordingSchedule) {
  console.log(`[Recorder Worker] Starting recording for schedule ${schedule.id} (${schedule.title})`);

  // Guard against duplicate recording: if already in-flight or active, skip.
  if (inFlightSchedules.has(schedule.id) || activeProcesses.has(schedule.id)) {
    console.log(`[Recorder Worker] Schedule ${schedule.id} is already in-flight or active — skipping.`);
    return;
  }
  inFlightSchedules.add(schedule.id);

  // Re-check schedule status before creating any RecordedMedia record.
  // If the schedule was cancelled (or otherwise changed) while waiting in the queue,
  // skip creating the record to prevent orphans.
  const currentSchedule = await db.recordingSchedule.findUnique({
    where: { id: schedule.id },
  });

  if (currentSchedule?.status !== 'pending') {
    console.log(`[Recorder Worker] Schedule ${schedule.id} status is '${currentSchedule?.status}' — skipping recording start.`);
    inFlightSchedules.delete(schedule.id);
    return;
  }

  // Guard against duplicate channel recording: if another process is already
  // recording this channel, defer this schedule (it will be picked up on the
  // next check cycle when the channel is no longer recording).
  const existingChannelProc = activeChannelProcesses.get(schedule.channelId);
  if (existingChannelProc && existingChannelProc.exitCode === null) {
    console.log(`[Recorder Worker] Channel ${schedule.channelId} already recording — deferring schedule ${schedule.id}.`);
    inFlightSchedules.delete(schedule.id);
    return;
  }

  let channelUrl = schedule.channelUrl;

  if (!channelUrl) {
    console.warn(`[Recorder Worker] Schedule ${schedule.id} has empty channelUrl, attempting fallback resolution.`);
    channelUrl = await resolveChannelUrlFallback(schedule.channelId);

    if (!channelUrl) {
      console.warn(`[Recorder Worker] Could not resolve channelUrl for schedule ${schedule.id} (channelId: ${schedule.channelId}). Marking as failed.`);
      inFlightSchedules.delete(schedule.id);
      await db.recordingSchedule.update({
        where: { id: schedule.id },
        data: { status: 'failed', updatedAt: new Date() },
      });
      return;
    }
  }

  // Validate the channel URL before passing it to FFmpeg.
  // Block file://, data:, javascript: URIs and private/internal IPs to mitigate SSRF.
  const urlCheck = validateStreamUrl(channelUrl);
  if (!urlCheck.valid) {
    console.warn(`[Recorder Worker] Schedule ${schedule.id} has blocked channelUrl (${urlCheck.reason}). Marking as failed.`);
    inFlightSchedules.delete(schedule.id);
    await db.recordingSchedule.update({
      where: { id: schedule.id },
      data: { status: 'failed', updatedAt: new Date() },
    });
    return;
  }

  console.log(`[Recorder Worker] Probing stream for schedule ${schedule.id}...`);
  const probeResult = await probeStream(channelUrl);
  if (!probeResult) {
    console.warn(`[Recorder Worker] Stream probe failed for schedule ${schedule.id} — marking as failed.`);
    inFlightSchedules.delete(schedule.id);
    await db.recordingSchedule.update({
      where: { id: schedule.id },
      data: { status: 'failed', updatedAt: new Date() },
    });
    return;
  }

  // --- Catchup/startover support (Task 2.4): seek backward if schedule started in the past ---
  const now = new Date();
  const scheduledStart = new Date(schedule.start);
  const seekBackMs = now.getTime() - scheduledStart.getTime();
  const seekBackSec = Math.min(Math.floor(seekBackMs / 1000), 3600); // max 1 hour seek back

  if (seekBackSec > 0) {
    console.log(`[Recorder Worker] Schedule ${schedule.id}: seeking back ${seekBackSec}s to scheduled start time.`);
  }

  const channelName = sanitizeFilename(schedule.channelId || 'unknown');
  const programTitle = sanitizeFilename(schedule.title || 'unknown');
  const startISO = new Date(schedule.start).toISOString().replace(/[:.]/g, '-').substring(0, 19);

  await db.recordingSchedule.update({
    where: { id: schedule.id },
    data: { status: 'active' },
  });

  let lastExitCode: number | null = null;
  let lastStderr = '';

  const firstFilePath = path.join(RECORDINGS_DIR, `${channelName}-${programTitle}-${startISO}.mp4`);

  const media = await db.recordedMedia.create({
    data: {
      userId: schedule.userId,
      channelId: schedule.channelId,
      scheduleId: schedule.id,
      title: schedule.title,
      filePath: firstFilePath,
      status: 'recording',
    },
  });

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const attemptNum = attempt + 1;

    // Fresh temp file names for each attempt to avoid conflicts.
    const attemptSegmentsFile = path.join(SEGMENTS_DIR, `${schedule.id}-${attempt}-segments.ts`);
    const attemptFileName = `${channelName}-${programTitle}-${startISO}${attempt > 0 ? `-retry${attempt}` : ''}.mp4`;
    const attemptFilePath = path.join(RECORDINGS_DIR, attemptFileName);

    if (attempt > 0) {
      const delayMs = RETRY_DELAYS_MS[attempt - 1] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1];
      console.log(`[Recorder Worker] Retry attempt ${attemptNum}/${MAX_RETRIES + 1} for schedule ${schedule.id} after ${delayMs}ms backoff.`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));

      // Clean up leftover segments file from a prior failed run of this attempt.
      if (fs.existsSync(attemptSegmentsFile)) {
        try { fs.unlinkSync(attemptSegmentsFile); } catch { /* ignore */ }
      }
      // Also clean up any leftover segments from prior attempts with different indices.
      // (The remux cleanup in the loop body handles the current attempt's segments.)
    }

    // Update RecordedMedia filePath to this attempt's output path.
    if (attempt > 0) {
      await db.recordedMedia.update({
        where: { id: media.id },
        data: { filePath: attemptFilePath },
      });
    }

    // Track attempt count in console for this schedule.
    console.log(`[Recorder Worker] Attempt ${attemptNum} for schedule ${schedule.id}: downloading segments to temporary file.`);

    // --- Phase 1: Download HLS segments to a temporary .ts file ---
    const downloadArgs = [
      '-y',
      '-reconnect', '1',
      '-reconnect_streamed', '1',
      '-reconnect_delay_max', '5',
    ];

    if (seekBackSec > 0) {
      downloadArgs.push('-ss', `-${seekBackSec}`);
    }

    downloadArgs.push(
      '-i', channelUrl,
      '-c', 'copy',
      '-f', 'mpegts',
      attemptSegmentsFile,
    );

    console.log(`[Recorder Worker] Download FFmpeg command: ffmpeg ${downloadArgs.join(' ')}`);

    const downloadResult = await runFfmpegPhase(schedule.id, schedule.channelId, downloadArgs, 'Download');

    if (!downloadResult.success) {
      lastExitCode = downloadResult.exitCode;
      lastStderr = downloadResult.stderr;

      // Clean up temp file on download failure.
      if (fs.existsSync(attemptSegmentsFile)) {
        try { fs.unlinkSync(attemptSegmentsFile); } catch { /* ignore */ }
      }

      if (!isTransientFailure(downloadResult.exitCode, downloadResult.stderr)) {
        console.error(`[Recorder Worker] Download phase failed permanently for schedule ${schedule.id}. Marking as failed.`);
        await db.recordedMedia.update({
          where: { id: media.id },
          data: { status: 'failed', completedAt: new Date() },
        });
        await db.recordingSchedule.update({
          where: { id: schedule.id },
          data: { status: 'failed' },
        });
        inFlightSchedules.delete(schedule.id);
        return;
      }

      console.warn(`[Recorder Worker] Download phase failed transiently for schedule ${schedule.id} (exitCode=${downloadResult.exitCode}). Will retry.`);
      continue; // retry from beginning of loop
    }

    // Verify segments file exists and has content before remuxing.
    if (!fs.existsSync(attemptSegmentsFile) || fs.statSync(attemptSegmentsFile).size === 0) {
      console.error(`[Recorder Worker] Segments file missing or empty for schedule ${schedule.id}. Marking as failed.`);
      if (fs.existsSync(attemptSegmentsFile)) {
        try { fs.unlinkSync(attemptSegmentsFile); } catch { /* ignore */ }
      }
      await db.recordedMedia.update({
        where: { id: media.id },
        data: { status: 'failed', completedAt: new Date() },
      });
      await db.recordingSchedule.update({
        where: { id: schedule.id },
        data: { status: 'failed' },
      });
      inFlightSchedules.delete(schedule.id);
      return;
    }

    console.log(`[Recorder Worker] Phase 1 complete. Starting Phase 2: Remux to MP4 for schedule ${schedule.id}`);

    // --- Phase 2: Remux the downloaded .ts segments into a final MP4 ---
    // Read recording quality profile from system config (defaults: CRF 23, preset fast, 1080p max).
    const qualityConfig = await getSystemConfig().catch(() => null);
    const quality = qualityConfig?.recordingQuality ?? { crf: 23, preset: 'fast', maxResolution: '1080p' };

    const remuxArgs: string[] = [
      '-y',
      '-i', attemptSegmentsFile,
      '-metadata', `title=${schedule.title || ''}`,
      '-metadata', `artist=${schedule.channelId || ''}`,
      '-metadata', `show_name=${schedule.title || ''}`,
      '-c:v', 'libx264',
      '-crf', String(quality.crf ?? 23),
      '-preset', quality.preset ?? 'fast',
      '-c:a', 'copy',
      '-movflags', '+faststart',
    ];

    // Apply resolution scaling when maxResolution is set and not 'source'.
    const maxRes = quality.maxResolution ?? '1080p';
    if (maxRes !== 'source') {
      const resMap: Record<string, [string, string]> = {
        '720p': ['1280', '720'],
        '1080p': ['1920', '1080'],
        '4K': ['3840', '2160'],
      };
      const [width, height] = resMap[maxRes] ?? ['1920', '1080'];
      remuxArgs.push('-vf', `scale='min(${width},iw)':'min(${height},ih)':force_original_aspect_ratio=decrease`);
    }

    remuxArgs.push(attemptFilePath);

    console.log(`[Recorder Worker] Remux FFmpeg command: ffmpeg ${remuxArgs.join(' ')}`);

    const remuxResult = await runFfmpegPhase(schedule.id, schedule.channelId, remuxArgs, 'Remux');

    // Always try to clean up temp segments file after remux (regardless of outcome).
    if (fs.existsSync(attemptSegmentsFile)) {
      try { fs.unlinkSync(attemptSegmentsFile); } catch { /* ignore */ }
    }

    if (!remuxResult.success) {
      lastExitCode = remuxResult.exitCode;
      lastStderr = remuxResult.stderr;

      // Clean up partial output file on remux failure.
      if (fs.existsSync(attemptFilePath)) {
        try { fs.unlinkSync(attemptFilePath); } catch { /* ignore */ }
      }

      if (!isTransientFailure(remuxResult.exitCode, remuxResult.stderr)) {
        console.error(`[Recorder Worker] Remux phase failed permanently for schedule ${schedule.id}. Marking as failed.`);
        await db.recordedMedia.update({
          where: { id: media.id },
          data: { status: 'failed', completedAt: new Date() },
        });
        await db.recordingSchedule.update({
          where: { id: schedule.id },
          data: { status: 'failed' },
        });
        inFlightSchedules.delete(schedule.id);
        return;
      }

      console.warn(`[Recorder Worker] Remux phase failed transiently for schedule ${schedule.id} (exitCode=${remuxResult.exitCode}). Will retry.`);
      continue; // retry from beginning of loop
    }

    // Verify the final output file exists and has content.
    let fileSize = BigInt(0);
    if (fs.existsSync(attemptFilePath)) {
      fileSize = BigInt(fs.statSync(attemptFilePath).size);
    }

    if (fileSize === BigInt(0)) {
      console.error(`[Recorder Worker] Remux output file is empty for schedule ${schedule.id}. Marking as failed.`);
      if (fs.existsSync(attemptFilePath)) {
        try { fs.unlinkSync(attemptFilePath); } catch { /* ignore */ }
      }
      await db.recordedMedia.update({
        where: { id: media.id },
        data: { status: 'failed', completedAt: new Date() },
      });
      await db.recordingSchedule.update({
        where: { id: schedule.id },
        data: { status: 'failed' },
      });
      inFlightSchedules.delete(schedule.id);
      return;
    }

    // Success — break out of retry loop.
    console.log(`[Recorder Worker] Recording finished for schedule ${schedule.id} — completed successfully on attempt ${attemptNum}.`);
    await db.recordedMedia.update({
      where: { id: media.id },
      data: { status: 'completed', fileSize, completedAt: new Date() },
    });
    await db.recordingSchedule.update({
      where: { id: schedule.id },
      data: { status: 'completed' },
    });
    inFlightSchedules.delete(schedule.id);
    return;
  }

  // All retries exhausted.
  console.error(`[Recorder Worker] All ${MAX_RETRIES + 1} attempts exhausted for schedule ${schedule.id}. Marking as failed.`);
  await db.recordedMedia.update({
    where: { id: media.id },
    data: { status: 'failed', completedAt: new Date() },
  });
  await db.recordingSchedule.update({
    where: { id: schedule.id },
    data: { status: 'failed' },
  });
  inFlightSchedules.delete(schedule.id);
}

async function getMaxConcurrentFFmpeg(): Promise<number> {
  try {
    const config = await getSystemConfig();
    return config.maxConcurrentRecordings ?? 3;
  } catch {
    return 3;
  }
}

async function checkSchedules() {
  const now = new Date();
  console.log(`[Recorder Worker] [${now.toISOString()}] Checking schedules...`);

  const pendingSchedules = await db.recordingSchedule.findMany({
    where: {
      status: 'pending',
      start: { lte: now },
      end: { gt: now },
    },
  });

  if (pendingSchedules.length > 0) {
    console.log(`[Recorder Worker] Found ${pendingSchedules.length} pending schedules to start.`);
  }

  const maxConcurrent = await getMaxConcurrentFFmpeg();

  for (const schedule of pendingSchedules) {
    if (activeProcesses.size >= maxConcurrent) {
      console.log(`[Recorder Worker] Max concurrent FFmpeg processes reached (${maxConcurrent}). Deferring schedule ${schedule.id}.`);
      break;
    }

    // Check if this channel already has a recording in progress
    const channelProc = activeChannelProcesses.get(schedule.channelId);
    if (channelProc && channelProc.exitCode === null) {
      console.log(`[Recorder Worker] Channel ${schedule.channelId} already recording — deferring schedule ${schedule.id}.`);
      continue;
    }

    if (!activeProcesses.has(schedule.id) && !inFlightSchedules.has(schedule.id)) {
      try {
        await startRecording(schedule);
      } catch (err) {
        console.error(`[Recorder Worker] Failed to start recording for ${schedule.id}:`, err);
      }
    } else {
      console.log(`[Recorder Worker] Schedule ${schedule.id} is already active or in-flight.`);
    }
  }

  const activeJobs = await db.recordingSchedule.findMany({
    where: {
      status: 'active',
      end: { lte: now },
    },
  });

  if (activeJobs.length > 0) {
    console.log(`[Recorder Worker] Found ${activeJobs.length} active jobs to check for completion.`);
  }

  for (const job of activeJobs) {
    const proc = activeProcesses.get(job.id);
    if (proc) {
      // Clean up activeChannelProcesses for the process being stopped
      for (const [channelId, channelProc] of activeChannelProcesses) {
        if (channelProc === proc) {
          activeChannelProcesses.delete(channelId);
          break;
        }
      }
      console.log(`[Recorder Worker] Stopping recording for ${job.id} (Scheduled end time reached).`);
      proc.kill('SIGINT');
      activeProcesses.delete(job.id);
    } else {
      console.log(`[Recorder Worker] Job ${job.id} is active in DB but no local process found (might have finished).`);
    }
  }
}

export async function cancelRecording(scheduleId: string): Promise<boolean> {
  const proc = activeProcesses.get(scheduleId);
  const inFlight = inFlightSchedules.has(scheduleId);

  if (!proc && !inFlight) {
    return false;
  }

  console.log(`[Recorder Worker] Cancelling recording for schedule ${scheduleId}`);

  const killedProc = proc;
  try {
    killedProc?.kill('SIGTERM');
  } catch (err) {
    console.error(`[Recorder Worker] Error killing process for ${scheduleId}:`, err);
  }

  // Clean up activeChannelProcesses for the killed process
  if (killedProc) {
    for (const [channelId, channelProc] of activeChannelProcesses) {
      if (channelProc === killedProc) {
        activeChannelProcesses.delete(channelId);
        break;
      }
    }
  }

  activeProcesses.delete(scheduleId);
  inFlightSchedules.delete(scheduleId);

  // Fetch media records for partial file cleanup.
  // activeRecordingChannelIds cleanup is now handled by runFfmpegPhase() close/error handlers.
  const mediaRecords = await db.recordedMedia.findMany({
    where: { scheduleId },
  });

  // Clean up partial files before updating status
  await Promise.all(
    mediaRecords.map(async (media) => {
      if (media.filePath) {
        try {
          await fs.promises.unlink(media.filePath);
          console.log(`[Recorder Worker] Deleted partial file for media ${media.id}`);
        } catch (err) {
          console.error(`[Recorder Worker] Error deleting partial file for media ${media.id}:`, err);
        }
      }
    })
  );

  // Update all related RecordedMedia records to 'failed'
  await db.recordedMedia.updateMany({
    where: { scheduleId },
    data: { status: 'failed', error: 'Recording cancelled by user' },
  });

  // Mark the schedule as cancelled so it stays consistent in the DB
  await db.recordingSchedule.update({
    where: { id: scheduleId },
    data: { status: 'cancelled', updatedAt: new Date() },
  });

  return true;
}

let recorderInterval: ReturnType<typeof setInterval> | null = null;
let cleanupInterval: ReturnType<typeof setInterval> | null = null;

export function startRecorderWorker(): () => void {
  console.log('[Recorder Worker] Starting...');
  reconcileStartup().catch((err) => {
    console.error('[Recorder Worker] Error during startup reconciliation:', err);
  });

  // Ensure series recording schedules are created for active series recordings
  ensureSeriesSchedules().catch((err) => {
    console.error('[Recorder Worker] Error ensuring series schedules:', err);
  });

  recorderInterval = setInterval(checkSchedules, 10_000);
  checkSchedules().catch((err) => {
    console.error('[Recorder Worker] Error checking schedules:', err);
  });

  // Run cleanup on startup (non-blocking)
  cleanupOldRecordings().catch((err) => {
    console.error('[Recorder Worker] Error during cleanup on startup:', err);
  });

  // Run cleanup every hour
  cleanupInterval = setInterval(cleanupOldRecordings, 60 * 60 * 1000);

  // Fire-and-forget: log the configured max concurrency on startup
  getMaxConcurrentFFmpeg().then((maxConcurrent) => {
    console.log(`[Recorder Worker] Started (max concurrent: ${maxConcurrent})`);
  }).catch(() => {
    console.log('[Recorder Worker] Started (max concurrent: 3)');
  });

  return () => {
    if (recorderInterval !== null) {
      clearInterval(recorderInterval);
      recorderInterval = null;
    }
    if (cleanupInterval !== null) {
      clearInterval(cleanupInterval);
      cleanupInterval = null;
    }
    for (const [, proc] of activeProcesses) {
      try {
        proc.kill('SIGINT');
      } catch {
        // Process may already be dead
      }
    }
    for (const [, proc] of activeChannelProcesses) {
      try {
        proc.kill('SIGINT');
      } catch {
        // Process may already be dead
      }
    }
    activeProcesses.clear();
    activeChannelProcesses.clear();
    console.log('[Recorder Worker] Stopped.');
  };
}

async function cleanupOldRecordings(): Promise<void> {
  const config = await getSystemConfig().catch(() => null);
  const retentionDays = config?.retentionDays ?? parseInt(process.env.RECORDING_RETENTION_DAYS || '14', 10);
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  const oldRecords = await db.recordedMedia.findMany({
    where: {
      status: 'completed',
      completedAt: { lte: cutoff },
    },
    select: { id: true, filePath: true, fileSize: true },
  });

  for (const record of oldRecords) {
    if (record.filePath && fs.existsSync(record.filePath)) {
      try {
        const size = fs.statSync(record.filePath).size;
        fs.unlinkSync(record.filePath);
        console.log(`[Recorder Worker] Deleted old recording ${record.id} (${(size / 1024 / 1024).toFixed(1)} MB)`);
      } catch (err) {
        console.error(`[Recorder Worker] Failed to delete old recording ${record.id}:`, err);
      }
    }

    await db.recordedMedia.update({
      where: { id: record.id },
      data: { status: 'expired' },
    });
  }

  console.log(`[Recorder Worker] Cleanup: expired ${oldRecords.length} recordings older than ${retentionDays} days.`);
}

async function getStorageStats(): Promise<{
  totalBytes: bigint;
  recordingCount: number;
  completedCount: number;
  averageSizeBytes: bigint;
}> {
  const records = await db.recordedMedia.findMany({
    where: { status: { in: ['completed', 'recording'] } },
    select: { fileSize: true },
  });

  let totalBytes = BigInt(0);
  let completedCount = 0;

  for (const record of records) {
    if (record.fileSize && record.fileSize > BigInt(0)) {
      totalBytes += record.fileSize;
      completedCount++;
    }
  }

  return {
    totalBytes,
    recordingCount: records.length,
    completedCount,
    averageSizeBytes: completedCount > 0 ? totalBytes / BigInt(completedCount) : BigInt(0),
  };
}

export { activeProcesses, activeRecordingChannelIds, activeChannelProcesses, getStorageStats, cleanupOldRecordings };

export function stopRecorderWorker() {
  if (recorderInterval !== null) {
    clearInterval(recorderInterval);
    recorderInterval = null;
  }
  if (cleanupInterval !== null) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
  for (const [, proc] of activeProcesses) {
    try {
      proc.kill('SIGINT');
    } catch {
      // Process may already be dead
    }
  }
  for (const [, proc] of activeChannelProcesses) {
    try {
      proc.kill('SIGINT');
    } catch {
      // Process may already be dead
    }
  }
  activeProcesses.clear();
  activeChannelProcesses.clear();
  activeRecordingChannelIds.clear();
  console.log('[Recorder Worker] Stopped.');
}
