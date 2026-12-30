import fs from 'fs';
import path from 'path';
import { db } from '../db';

const SEGMENTS_DIR = path.join(process.cwd(), 'data', 'recordings', 'segments');
const SEGMENT_FILE = /^(.+)-(\d+)-segments\.ts$/;

export type OrphanSegmentAction = 'delete' | 'keep';

export interface OrphanSegmentReport {
  file: string;
  path: string;
  scheduleId: string | null;
  sizeBytes: number;
  scheduleStatus: string | null;
  mediaStatuses: string[];
  action: OrphanSegmentAction;
  reason: string;
}

export interface OrphanSweepResult {
  dryRun: boolean;
  scanned: number;
  deleted: number;
  kept: number;
  releasedBytes: number;
  failures: number;
  files: OrphanSegmentReport[];
}

/**
 * Remove segment files left behind by failed/cancelled recordings that have no
 * final media file. Pending/active schedules and in-progress recordings are
 * never touched. Dry-run by default; pass { dryRun: false } to delete.
 */
export async function sweepOrphanSegments(options: { dryRun?: boolean } = {}): Promise<OrphanSweepResult> {
  const dryRun = options.dryRun ?? true;
  const files: OrphanSegmentReport[] = [];

  if (!fs.existsSync(SEGMENTS_DIR)) {
    return { dryRun, scanned: 0, deleted: 0, kept: 0, releasedBytes: 0, failures: 0, files };
  }

  const entries = fs
    .readdirSync(SEGMENTS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && SEGMENT_FILE.test(entry.name))
    .map((entry) => entry.name);

  const parsed = entries.map((file) => {
    const match = file.match(SEGMENT_FILE);
    return {
      file,
      scheduleId: match?.[1] ?? null,
      sizeBytes: fs.statSync(path.join(SEGMENTS_DIR, file)).size,
    };
  });

  const scheduleIds = [
    ...new Set(parsed.map((entry) => entry.scheduleId).filter((id): id is string => Boolean(id))),
  ];

  const schedules = scheduleIds.length
    ? await db.recordingSchedule.findMany({
        where: { id: { in: scheduleIds } },
        select: { id: true, status: true },
      })
    : [];

  const media = scheduleIds.length
    ? await db.recordedMedia.findMany({
        where: { scheduleId: { in: scheduleIds } },
        select: { id: true, scheduleId: true, status: true, filePath: true },
      })
    : [];

  const scheduleById = new Map(schedules.map((row) => [row.id, row.status]));
  const mediaBySchedule = new Map<string, { status: string; filePath: string }[]>();
  for (const row of media) {
    if (!row.scheduleId) continue;
    const list = mediaBySchedule.get(row.scheduleId) ?? [];
    list.push({ status: row.status, filePath: row.filePath });
    mediaBySchedule.set(row.scheduleId, list);
  }

  for (const entry of parsed) {
    const scheduleId = entry.scheduleId;
    const scheduleStatus = scheduleId ? scheduleById.get(scheduleId) ?? null : null;
    const mediaRows = scheduleId ? mediaBySchedule.get(scheduleId) ?? [] : [];
    const filePath = path.join(SEGMENTS_DIR, entry.file);

    let action: OrphanSegmentAction = 'keep';
    let reason: string;

    if (!scheduleId) {
      reason = 'unrecognized segment filename';
    } else if (!scheduleStatus) {
      action = 'delete';
      reason = 'no recording schedule record';
    } else if (scheduleStatus === 'pending' || scheduleStatus === 'active') {
      reason = `schedule is ${scheduleStatus}`;
    } else if (mediaRows.some((row) => row.status === 'recording')) {
      reason = 'recording in progress';
    } else if (
      mediaRows.some(
        (row) => row.status === 'completed' && row.filePath && fs.existsSync(row.filePath),
      )
    ) {
      reason = 'completed final file exists';
    } else if (
      (scheduleStatus === 'failed' || scheduleStatus === 'cancelled') &&
      mediaRows.every((row) => ['failed', 'expired', 'interrupted'].includes(row.status))
    ) {
      action = 'delete';
      reason = `failed/cancelled schedule with no final file (media: ${mediaRows.map((row) => row.status).join(', ') || 'none'})`;
    } else if (mediaRows.length === 0 && (scheduleStatus === 'failed' || scheduleStatus === 'cancelled')) {
      action = 'delete';
      reason = 'failed/cancelled schedule with no media record';
    } else {
      reason = `schedule is ${scheduleStatus} with media ${mediaRows.map((row) => row.status).join(', ') || 'none'}`;
    }

    files.push({
      file: entry.file,
      path: filePath,
      scheduleId,
      sizeBytes: entry.sizeBytes,
      scheduleStatus,
      mediaStatuses: mediaRows.map((row) => row.status),
      action,
      reason,
    });
  }

  let deleted = 0;
  let releasedBytes = 0;
  let failures = 0;

  if (!dryRun) {
    for (const item of files) {
      if (item.action !== 'delete') continue;
      try {
        fs.unlinkSync(item.path);
        deleted += 1;
        releasedBytes += item.sizeBytes;
      } catch (error) {
        failures += 1;
        item.action = 'keep';
        item.reason = `delete failed: ${error instanceof Error ? error.message : String(error)}`;
      }
    }
  }

  return {
    dryRun,
    scanned: files.length,
    deleted,
    kept: files.filter((file) => file.action === 'keep').length,
    releasedBytes,
    failures,
    files,
  };
}