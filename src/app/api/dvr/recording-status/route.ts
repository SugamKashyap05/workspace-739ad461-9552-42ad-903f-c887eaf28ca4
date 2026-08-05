import { NextResponse } from 'next/server';
import { activeRecordingChannelIds, activeProcesses, getStorageStats } from '@/lib/recorder/worker';

export async function GET() {
  const channelIds = Array.from(activeRecordingChannelIds);
  const scheduleIds = Array.from(activeProcesses.keys());
  const storageStats = await getStorageStats();
  return NextResponse.json({ recordingChannelIds: channelIds, recordingScheduleIds: scheduleIds, storageStats });
}
