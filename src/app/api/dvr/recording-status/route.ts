import { NextResponse } from 'next/server';
import { activeRecordingChannelIds } from '@/lib/recorder/worker';

export async function GET() {
  const channelIds = Array.from(activeRecordingChannelIds);
  return NextResponse.json({ recordingChannelIds: channelIds });
}
