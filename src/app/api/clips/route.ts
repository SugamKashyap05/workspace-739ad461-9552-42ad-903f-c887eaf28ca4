import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { createClip } from '@/lib/clip-service';

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { recordedMediaId, startTime, duration } = body;

    if (recordedMediaId === undefined || startTime === undefined || duration === undefined) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (startTime < 0 || duration <= 0) {
      return NextResponse.json({ error: 'Invalid start time or duration' }, { status: 400 });
    }

    const clip = await createClip(recordedMediaId, startTime, duration);

    return NextResponse.json({ success: true, clip });
  } catch (error) {
    console.error('Error creating clip:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}