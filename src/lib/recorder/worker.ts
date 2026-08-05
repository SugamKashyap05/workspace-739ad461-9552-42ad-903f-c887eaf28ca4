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
const activeProcesses = new Map<string, ChildProcess>();
const activeRecordingChannelIds = new Set<string>();
const inFlightSchedules = new Set<string>();

if (!fs.existsSync(RECORDINGS_DIR)) {
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
}

if (!fs.existsSync(SEGMENTS_DIR)) {
  fs.mkdirSync(SEGMENTS_DIR, { recursive: true });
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

  const channelName = sanitizeFilename(schedule.channelId || 'unknown');
  const programTitle = sanitizeFilename(schedule.title || 'unknown');
  const startISO = new Date(schedule.start).toISOString().replace(/[:.]/g, '-').substring(0, 19);
  const fileName = `${channelName}-${programTitle}-${startISO}.mp4`;
  const filePath = path.join(RECORDINGS_DIR, fileName);

  const media = await db.recordedMedia.create({
    data: {
      userId: schedule.userId,
      channelId: schedule.channelId,
      scheduleId: schedule.id,
      title: schedule.title,
      filePath: filePath,
      status: 'recording',
    },
  });

  await db.recordingSchedule.update({
    where: { id: schedule.id },
    data: { status: 'active' },
  });

  const segmentsFile = path.join(SEGMENTS_DIR, `${schedule.id}-segments.ts`);

  // Phase 1: Download HLS segments to a temporary .ts file
  const downloadSuccess = await new Promise<boolean>((resolve) => {
    console.log(`[Recorder Worker] Phase 1: Downloading HLS segments for schedule ${schedule.id}`);
    console.log(`[Recorder Worker] Stream URL: ${channelUrl}`);
    console.log(`[Recorder Worker] Temp segments file: ${segmentsFile}`);

    const downloadArgs = [
      '-y',
      '-reconnect', '1',
      '-reconnect_streamed', '1',
      '-reconnect_delay_max', '5',
      '-i', channelUrl,
      '-c', 'copy',
      '-f', 'mpegts',
      segmentsFile,
    ];

    console.log(`[Recorder Worker] Download FFmpeg command: ffmpeg ${downloadArgs.join(' ')}`);

    const child = spawn('ffmpeg', downloadArgs);

    child.stderr.on('data', (data) => {
      console.log(`[Recorder Worker] Download stderr: ${data.toString().trim()}`);
    });

    child.stdout.on('data', (data) => {
      console.log(`[Recorder Worker] Download stdout: ${data.toString().trim()}`);
    });

    child.on('error', (err) => {
      console.error(`[Recorder Worker] Download FFmpeg process error: ${err.message}`);
      activeProcesses.delete(schedule.id);
      resolve(false);
    });

    child.on('close', async (code) => {
      activeProcesses.delete(schedule.id);
      activeRecordingChannelIds.delete(schedule.channelId);

      if (code !== 0 && code !== 255) {
        console.error(`[Recorder Worker] Download FFmpeg exited with code ${code} for schedule ${schedule.id}`);
        // Clean up temp file on download failure
        if (fs.existsSync(segmentsFile)) {
          try {
            fs.unlinkSync(segmentsFile);
          } catch (cleanupErr) {
            console.error(`[Recorder Worker] Error deleting temp segments file:`, cleanupErr);
          }
        }
      }

      resolve(code === 0 || code === 255);
    });

    activeProcesses.set(schedule.id, child);
    activeRecordingChannelIds.add(schedule.channelId);
    console.log(`[Recorder Worker] Download phase started for schedule ${schedule.id}`);
  });

  if (!downloadSuccess) {
    console.error(`[Recorder Worker] Download phase failed for schedule ${schedule.id}. Marking as failed.`);
    await db.recordedMedia.update({
      where: { id: media.id },
      data: { status: 'failed', completedAt: new Date() },
    });
    await db.recordingSchedule.update({
      where: { id: schedule.id },
      data: { status: 'failed' },
    });
    return;
  }

  // Verify segments file exists and has content before remuxing
  if (!fs.existsSync(segmentsFile) || fs.statSync(segmentsFile).size === 0) {
    console.error(`[Recorder Worker] Segments file missing or empty for schedule ${schedule.id}. Marking as failed.`);
    if (fs.existsSync(segmentsFile)) {
      try { fs.unlinkSync(segmentsFile); } catch { /* ignore */ }
    }
    await db.recordedMedia.update({
      where: { id: media.id },
      data: { status: 'failed', completedAt: new Date() },
    });
    await db.recordingSchedule.update({
      where: { id: schedule.id },
      data: { status: 'failed' },
    });
    return;
  }

  console.log(`[Recorder Worker] Phase 1 complete. Starting Phase 2: Remux to MP4 for schedule ${schedule.id}`);

  // Phase 2: Remux the downloaded .ts segments into a final MP4
  const remuxSuccess = await new Promise<boolean>((resolve) => {
    const remuxArgs = [
      '-y',
      '-i', segmentsFile,
      '-metadata', `title=${schedule.title || ''}`,
      '-metadata', `artist=${schedule.channelId || ''}`,
      '-metadata', `show_name=${schedule.title || ''}`,
      '-c', 'copy',
      '-movflags', '+faststart',
      filePath,
    ];

    console.log(`[Recorder Worker] Remux FFmpeg command: ffmpeg ${remuxArgs.join(' ')}`);

    const child = spawn('ffmpeg', remuxArgs);

    child.stderr.on('data', (data) => {
      console.log(`[Recorder Worker] Remux stderr: ${data.toString().trim()}`);
    });

    child.stdout.on('data', (data) => {
      console.log(`[Recorder Worker] Remux stdout: ${data.toString().trim()}`);
    });

    child.on('error', (err) => {
      console.error(`[Recorder Worker] Remux FFmpeg process error: ${err.message}`);
      activeProcesses.delete(schedule.id);
      resolve(false);
    });

    activeProcesses.set(schedule.id, child);

    child.on('close', async (code) => {
      activeProcesses.delete(schedule.id);
      activeRecordingChannelIds.delete(schedule.channelId);
      inFlightSchedules.delete(schedule.id);

      // Clean up temp segments file regardless of outcome
      if (fs.existsSync(segmentsFile)) {
        try {
          fs.unlinkSync(segmentsFile);
        } catch (cleanupErr) {
          console.error(`[Recorder Worker] Error deleting temp segments file during cleanup:`, cleanupErr);
        }
      }

      if (code !== 0 && code !== 255) {
        console.error(`[Recorder Worker] Remux FFmpeg exited with code ${code} for schedule ${schedule.id}`);
        // Clean up partial output file on remux failure
        if (fs.existsSync(filePath)) {
          try {
            fs.unlinkSync(filePath);
          } catch (cleanupErr) {
            console.error(`[Recorder Worker] Error deleting partial output file:`, cleanupErr);
          }
        }
      }

      resolve(code === 0 || code === 255);
    });
  });

  if (!remuxSuccess) {
    console.error(`[Recorder Worker] Remux phase failed for schedule ${schedule.id}. Marking as failed.`);
    await db.recordedMedia.update({
      where: { id: media.id },
      data: { status: 'failed', completedAt: new Date() },
    });
    await db.recordingSchedule.update({
      where: { id: schedule.id },
      data: { status: 'failed' },
    });
    return;
  }

  // Verify the final output file exists and has content
  let fileSize = BigInt(0);
  if (fs.existsSync(filePath)) {
    fileSize = BigInt(fs.statSync(filePath).size);
  }

  if (fileSize === BigInt(0)) {
    console.error(`[Recorder Worker] Remux output file is empty for schedule ${schedule.id}. Marking as failed.`);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch { /* ignore */ }
    }
    await db.recordedMedia.update({
      where: { id: media.id },
      data: { status: 'failed', completedAt: new Date() },
    });
    await db.recordingSchedule.update({
      where: { id: schedule.id },
      data: { status: 'failed' },
    });
    return;
  }

  console.log(`[Recorder Worker] Recording finished for schedule ${schedule.id} — completed successfully.`);
  await db.recordedMedia.update({
    where: { id: media.id },
    data: { status: 'completed', fileSize, completedAt: new Date() },
  });
  await db.recordingSchedule.update({
    where: { id: schedule.id },
    data: { status: 'completed' },
  });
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

  try {
    proc?.kill('SIGTERM');
  } catch (err) {
    console.error(`[Recorder Worker] Error killing process for ${scheduleId}:`, err);
  }

  activeProcesses.delete(scheduleId);
  inFlightSchedules.delete(scheduleId);
  // Remove from channel IDs set — will be cleaned up by the close handler as well,
  // but we do it here for immediacy.
  const mediaRecords = await db.recordedMedia.findMany({
    where: { scheduleId },
  });
  for (const media of mediaRecords) {
    activeRecordingChannelIds.delete(media.channelId);
  }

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
    for (const [, proc] of activeProcesses) {
      try {
        proc.kill('SIGINT');
      } catch {
        // Process may already be dead
      }
    }
    activeProcesses.clear();
    console.log('[Recorder Worker] Stopped.');
  };
}

export { activeProcesses, activeRecordingChannelIds };

export function stopRecorderWorker() {
  if (recorderInterval !== null) {
    clearInterval(recorderInterval);
    recorderInterval = null;
  }
  for (const [, proc] of activeProcesses) {
    try {
      proc.kill('SIGINT');
    } catch {
      // Process may already be dead
    }
  }
  activeProcesses.clear();
  activeRecordingChannelIds.clear();
  console.log('[Recorder Worker] Stopped.');
}
