import { NextRequest, NextResponse } from 'next/server';
import { runChannelHealthProbe } from '@/lib/channel-health-service';

function isAuthorized(req: NextRequest) {
  const expected = process.env.HEALTH_PROBE_SECRET;
  const provided = req.headers.get('x-health-probe-secret');

  if (!expected || expected.length < 32 || !provided) {
    return false;
  }

  return provided === expected;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const limit = Number.parseInt(req.nextUrl.searchParams.get('limit') || '200', 10);
  const summary = await runChannelHealthProbe(Number.isFinite(limit) ? limit : 200);

  return NextResponse.json(summary);
}
