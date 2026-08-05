import { NextResponse } from 'next/server';
import { activeRecordingChannelIds, activeProcesses } from '@/lib/recorder/worker';

export async function GET() {
  const channelIds = Array.from(activeRecordingChannelIds);
  const scheduleIds = Array.from(activeProcesses.keys());
  return NextResponse.json({ recordingChannelIds: channelIds, recordingScheduleIds: scheduleIds });
}
