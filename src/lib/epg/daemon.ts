import cron from 'node-cron';
import { XMLParser } from 'fast-xml-parser';
import { unzipSync } from 'zlib';
import fs from 'fs';
import path from 'path';
import { db } from '@/lib/db';
import { checkReminders } from '@/lib/reminder-check';

const XMLTV_URL = process.env.EPG_XMLTV_URL || 'https://i.mjh.nz/PlutoTV/us.xml.gz';
let cronTask: ReturnType<typeof cron.schedule> | null = null;
const RETENTION_DAYS = parseInt(process.env.RECORDING_RETENTION_DAYS || '14', 10);
const RECORDINGS_DIR = path.join(process.cwd(), 'data', 'recordings');

async function syncEpg() {
  console.log('[EPG Sync Worker] Starting EPG download from', XMLTV_URL);
  try {
    // Load shows for fuzzy title matching
    const shows = await db.show.findMany();
    const showNameMap = new Map<string, string>();
    for (const show of shows) {
      showNameMap.set(show.name.toLowerCase(), show.id);
    }

    const findShowId = (title: string): string | null => {
      const lower = title.toLowerCase();
      // Exact match first
      if (showNameMap.has(lower)) return showNameMap.get(lower)!;
      // Substring match - find the first show whose name appears in the title or vice-versa
      for (const [name, id] of showNameMap) {
        if (lower.includes(name) || name.includes(lower)) return id;
      }
      return null;
    };

    const response = await fetch(XMLTV_URL);
    if (!response.ok) throw new Error(`Failed to fetch XMLTV: ${response.statusText}`);

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let xmlText = '';
    if (XMLTV_URL.endsWith('.gz')) {
      xmlText = unzipSync(buffer).toString('utf-8');
    } else {
      xmlText = buffer.toString('utf-8');
    }

    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
    const parsed = parser.parse(xmlText);

    if (!parsed.tv || !parsed.tv.programme) {
      console.log('[EPG Sync Worker] No program data found in XMLTV.');
      return;
    }

    const programmes = Array.isArray(parsed.tv.programme) ? parsed.tv.programme : [parsed.tv.programme];
    console.log(`[EPG Sync Worker] Parsed ${programmes.length} programs. Updating database...`);

    // Clear old EPG data to avoid unbounded growth
    await db.epgProgram.deleteMany({
      where: { end: { lt: new Date() } },
    });

    let count = 0;
    for (const prog of programmes) {
      const channelId = prog['@_channel'];
      const titleObj = prog.title;
      const descObj = prog.desc;

      const title = String(
        Array.isArray(titleObj) ? titleObj[0]['#text'] : titleObj?.['#text'] || titleObj || 'Unknown Title'
      );
      const description = String(
        Array.isArray(descObj) ? descObj[0]['#text'] : descObj?.['#text'] || descObj || ''
      );

      const ratingObj = prog.rating;
      let rating: string | null = null;
      if (ratingObj) {
        const ratingValues = Array.isArray(ratingObj.value) ? ratingObj.value : [ratingObj.value];
        for (const v of ratingValues) {
          if (v && typeof v === 'object' && v['#text']) {
            rating = String(v['#text']);
            break;
          }
          if (typeof v === 'string') { rating = v; break; }
        }
      }

      const parseXmlDate = (dateStr: string) => {
        if (!dateStr) return new Date();
        const y = dateStr.substring(0, 4);
        const m = dateStr.substring(4, 6);
        const d = dateStr.substring(6, 8);
        const h = dateStr.substring(8, 10);
        const min = dateStr.substring(10, 12);
        const s = dateStr.substring(12, 14);
        const tz = dateStr.substring(15);
        return new Date(`${y}-${m}-${d}T${h}:${min}:${s}${tz || 'Z'}`);
      };

      const start = parseXmlDate(prog['@_start']);
      const end = parseXmlDate(prog['@_stop']);

      if (isNaN(start.getTime()) || isNaN(end.getTime())) continue;

      const showId = findShowId(title);

      await db.epgProgram.create({
        data: { channelId, title, description, start, end, rating: rating ?? null, showId },
      });
      count++;
    }

    console.log(`[EPG Sync Worker] Successfully inserted ${count} programs.`);
  } catch (err) {
    console.error('[EPG Sync Worker] Error syncing EPG:', err);
  }
}

async function cleanupOldRecordings() {
  console.log(`[EPG Sync Worker] Checking for recordings older than ${RETENTION_DAYS} days...`);
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - RETENTION_DAYS);

  try {
    const oldMedia = await db.recordedMedia.findMany({
      where: { createdAt: { lt: cutoffDate } },
    });

    if (oldMedia.length === 0) {
      console.log('[EPG Sync Worker] No old recordings found to delete.');
      return;
    }

    let deletedFiles = 0;
    for (const media of oldMedia) {
      if (fs.existsSync(media.filePath)) {
        try {
          fs.unlinkSync(media.filePath);
          deletedFiles++;
        } catch (e) {
          console.error(`[EPG Sync Worker] Failed to delete file ${media.filePath}:`, e);
        }
      }

      await db.recordedMedia.delete({ where: { id: media.id } });
    }

    console.log(`[EPG Sync Worker] Cleaned up ${oldMedia.length} DB records and ${deletedFiles} files.`);
  } catch (err) {
    console.error('[EPG Sync Worker] Error during cleanup:', err);
  }
}

export function startEpgSync(): () => void {
  console.log('[EPG Sync Worker] Starting...');

  // Run immediately on startup
  syncEpg().catch(console.error);
  cleanupOldRecordings().catch(console.error);

  // Schedule nightly at 3 AM
  cronTask = cron.schedule('0 3 * * *', async () => {
    await syncEpg();
    await cleanupOldRecordings();
  });

  // Check reminders every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    await checkReminders();
  });

  console.log('[EPG Sync Worker] Started (nightly at 3 AM)');

  return () => {
    if (cronTask) {
      cronTask.stop();
      cronTask = null;
    }
    console.log('[EPG Sync Worker] Stopped.');
  };
}

export function stopEpgSync() {
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
  }
  console.log('[EPG Sync Worker] Stopped.');
}
