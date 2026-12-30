import cron from 'node-cron';
import { XMLParser } from 'fast-xml-parser';
import { unzipSync } from 'zlib';
import { db } from '@/lib/db';
import { checkReminders } from '@/lib/reminder-check';
import { normalizeChannelName, similarity } from '@/lib/string-utils';

const EPG_URLS = (process.env.EPG_XMLTV_URL || 'https://i.mjh.nz/PlutoTV/all.xml.gz').split(',').map(url => url.trim());
const MAX_RETRIES = 3;
const RETRY_DELAY = 60000; // 1 minute

let cronTask: ReturnType<typeof cron.schedule> | null = null;

async function fetchWithRetry(url: string, retries = MAX_RETRIES): Promise<Response> {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
      console.warn(`[EPG Sync Worker] Fetch failed (attempt ${i + 1}/${retries}): ${response.statusText}`);
    } catch (err) {
      console.warn(`[EPG Sync Worker] Fetch error (attempt ${i + 1}/${retries}):`, err);
    }
    if (i < retries - 1) await new Promise(r => setTimeout(r, RETRY_DELAY));
  }
  throw new Error(`Failed to fetch XMLTV after ${retries} attempts`);
}

export async function syncEpg() {
  console.log('[EPG Sync Worker] Starting EPG sync for', EPG_URLS.length, 'sources');
  
  try {
    // Load shows for fuzzy title matching
    const shows = await db.show.findMany();
    const showList = shows.map(s => ({ id: s.id, name: s.name.toLowerCase() }));

    const findShowId = (title: string): string | null => {
      const lower = title.toLowerCase();
      const exact = showList.find(s => s.name === lower);
      if (exact) return exact.id;
      const substring = showList.find(s => lower.includes(s.name) || s.name.includes(lower));
      if (substring) return substring.id;
      let bestMatch: { id: string; score: number } | null = null;
      for (const show of showList) {
        const score = similarity(lower, show.name);
        if (score > 0.8 && (!bestMatch || score > bestMatch.score)) {
          bestMatch = { id: show.id, score };
        }
      }
      return bestMatch?.id || null;
    };

    // Clear old EPG data once at the start
    const now = new Date();
    await db.epgProgram.deleteMany({
      where: { end: { lt: now } },
    });

    let totalProcessed = 0;

    for (const url of EPG_URLS) {
      try {
        console.log(`[EPG Sync Worker] Processing source: ${url}`);
        await db.systemLog.create({
          data: {
            level: 'info',
            message: `EPG Sync Started from ${url}`,
            source: 'main',
            timestamp: new Date(),
          }
        }).catch(() => {});

        const response = await fetchWithRetry(url);
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        let xmlText = '';
        if (url.includes('.gz') || url.endsWith('.gz')) {
          xmlText = unzipSync(buffer).toString('utf-8');
        } else {
          xmlText = buffer.toString('utf-8');
        }

        const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
        const parsed = parser.parse(xmlText);

        if (!parsed.tv || !parsed.tv.programme) {
          console.log(`[EPG Sync Worker] No program data found in XMLTV from ${url}.`);
          continue;
        }

        const xmltvChannels = parsed.tv.channel
          ? (Array.isArray(parsed.tv.channel) ? parsed.tv.channel : [parsed.tv.channel])
          : [];
        const channelRecords = xmltvChannels
          .map((channel: any) => {
            const displayNameValue = channel['display-name'];
            const firstDisplayName = Array.isArray(displayNameValue) ? displayNameValue[0] : displayNameValue;
            const displayName = String(firstDisplayName?.['#text'] || firstDisplayName || channel['@_id'] || '').trim();
            const externalId = String(channel['@_id'] || '').trim();
            const iconValue = channel.icon?.['@_src'] || (Array.isArray(channel.icon) ? channel.icon[0]?.['@_src'] : null);
            return {
              externalId,
              displayName,
              normalizedName: normalizeChannelName(displayName),
              icon: iconValue ? String(iconValue) : null,
            };
          })
          .filter((channel: { externalId: string; displayName: string }) => channel.externalId && channel.displayName);

        if (channelRecords.length > 0) {
          const CHUNK_SIZE = 50;
          for (let j = 0; j < channelRecords.length; j += CHUNK_SIZE) {
            const chunk = channelRecords.slice(j, j + CHUNK_SIZE);
            await db.$transaction(
              chunk.map((channel) => db.epgChannel.upsert({
                where: {
                  provider_externalId: {
                    provider: 'xmltv',
                    externalId: channel.externalId,
                  },
                },
                update: {
                  displayName: channel.displayName,
                  normalizedName: channel.normalizedName,
                  icon: channel.icon,
                },
                create: {
                  provider: 'xmltv',
                  externalId: channel.externalId,
                  displayName: channel.displayName,
                  normalizedName: channel.normalizedName,
                  icon: channel.icon,
                },
              })),
            );
          }
          console.log(`[EPG Sync Worker] Indexed ${channelRecords.length} channels from ${url}.`);
        }

        const programmes = Array.isArray(parsed.tv.programme) ? parsed.tv.programme : [parsed.tv.programme];
        console.log(`[EPG Sync Worker] Parsed ${programmes.length} programs from ${url}. Updating database...`);

        const BATCH_SIZE = 100;
        for (let i = 0; i < programmes.length; i += BATCH_SIZE) {
          const batch = programmes.slice(i, i + BATCH_SIZE);
          const dataToInsert: Array<{
            channelId: string;
            title: string;
            description: string;
            icon: string | null;
            genre: string | null;
            lang: string | null;
            start: Date;
            end: Date;
            rating: string | null;
            showId: string | null;
          }> = [];

          for (const prog of batch) {
            const channelId = prog['@_channel'];
            const titleObj = prog.title;
            const descObj = prog.desc;
            const iconObj = prog.icon;
            const categoryObj = prog.category;

            const title = String(
              Array.isArray(titleObj) ? titleObj[0]?.['#text'] || titleObj[0] : titleObj?.['#text'] || titleObj || 'Unknown Title'
            );
            const description = String(
              Array.isArray(descObj) ? descObj[0]?.['#text'] || descObj[0] : descObj?.['#text'] || descObj || ''
            );
            const icon = String(
              Array.isArray(iconObj) ? iconObj[0]?.['@_src'] : iconObj?.['@_src'] || ''
            );
            const genre = String(
              Array.isArray(categoryObj) ? categoryObj[0]?.['#text'] || categoryObj[0] : categoryObj?.['#text'] || categoryObj || ''
            );
            const lang = String(prog['@_lang'] || '');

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
              const tz = dateStr.substring(15).trim();
              if (tz) {
                // XMLTV offset like "+0000" or "-0500" -> "+00:00" / "-05:00"
                const sign = tz[0];
                const hh = tz.substring(1, 3);
                const mm = tz.substring(3, 5);
                return new Date(`${y}-${m}-${d}T${h}:${min}:${s}${sign}${hh}:${mm}`);
              }
              return new Date(`${y}-${m}-${d}T${h}:${min}:${s}Z`);
            };

            const start = parseXmlDate(prog['@_start']);
            const end = parseXmlDate(prog['@_stop']);
            if (isNaN(start.getTime()) || isNaN(end.getTime())) continue;

            const showId = findShowId(title);
            dataToInsert.push({
              channelId,
              title,
              description,
              icon: icon || null,
              genre: genre || null,
              lang: lang || null,
              start,
              end,
              rating: rating ?? null,
              showId
            });
          }

          if (dataToInsert.length > 0) {
            await db.$transaction(
              dataToInsert.map((item) =>
                db.epgProgram.upsert({
                  where: {
                    channelId_start_end: {
                      channelId: item.channelId,
                      start: item.start,
                      end: item.end,
                    },
                  },
                  update: {
                    title: item.title,
                    description: item.description,
                    icon: item.icon,
                    genre: item.genre,
                    lang: item.lang,
                    rating: item.rating,
                    showId: item.showId,
                  },
                  create: item,
                })
              )
            );
            totalProcessed += dataToInsert.length;
            await new Promise(resolve => setTimeout(resolve, 50));
          }
        }
      } catch (err) {
        console.error(`[EPG Sync Worker] Error syncing EPG from ${url}:`, err);
      }
    }

    console.log(`[EPG Sync Worker] Successfully processed ${totalProcessed} programs total.`);
  } catch (err) {
    console.error('[EPG Sync Worker] Critical error in EPG sync:', err);
    await db.systemLog.create({
      data: {
        level: 'error',
        message: `EPG Sync Critical Failure: ${err instanceof Error ? err.message : String(err)}`,
        source: 'main',
        timestamp: new Date(),
      }
    }).catch(() => {});
  }
}

export function startEpgSync(): () => void {
  console.log('[EPG Sync Worker] Starting...');
  syncEpg().catch(console.error);
  cronTask = cron.schedule('0 3 * * *', async () => {
    await syncEpg();
  });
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
