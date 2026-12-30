import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { getSystemConfig } from '@/lib/config';
import fs from 'fs';
import path from 'path';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // 1. Get Recording Stats
    const activeRecordings = await db.recordingSchedule.count({
      where: { status: 'active' }
    });
    
    const recentFailures = await db.recordingSchedule.count({
      where: {
        status: 'failed',
        updatedAt: { gte: oneDayAgo }
      }
    });

    const recentSuccess = await db.recordingSchedule.count({
      where: {
        status: 'completed',
        updatedAt: { gte: oneDayAgo }
      }
    });

    // 2. Get EPG Stats
    const totalEpgPrograms = await db.epgProgram.count();
    const lastEpgSync = await db.systemLog.findFirst({
      where: { 
        message: { contains: 'Successfully processed' },
        source: 'main'
      },
      orderBy: { timestamp: 'desc' }
    });

    // 3. Get Storage Stats
    const recordingsDir = path.join(process.cwd(), 'data', 'recordings');
    let totalSize = 0;
    let fileCount = 0;
    try {
      if (fs.existsSync(recordingsDir)) {
        const files = fs.readdirSync(recordingsDir);
        for (const file of files) {
          const stats = fs.statSync(path.join(recordingsDir, file));
          if (stats.isFile()) {
            totalSize += stats.size;
            fileCount++;
          }
        }
      }
    } catch (err) {
      console.error('Error reading recordings dir:', err);
    }

    const config = await getSystemConfig().catch(() => ({}));

    return NextResponse.json({
      status: 'healthy',
      timestamp: now.toISOString(),
      dvr: {
        activeRecordings,
        recentSuccess,
        recentFailures,
        storage: {
          fileCount,
          totalSizeMB: Math.round(totalSize / (1024 * 1024)),
          maxStorageGB: 50 // Matching the constant in worker.ts
        },
        config: {
          maxConcurrent: (config as any).maxConcurrentRecordings || 3,
          retentionDays: (config as any).retentionDays || 14
        }
      },
      epg: {
        totalPrograms: totalEpgPrograms,
        lastSync: lastEpgSync?.timestamp || null,
        lastSyncMessage: lastEpgSync?.message || 'Never'
      }
    });
  } catch (error) {
    console.error('Worker Health API Error:', error);
    return NextResponse.json({ status: 'error', message: 'Internal Server Error' }, { status: 500 });
  }
}
