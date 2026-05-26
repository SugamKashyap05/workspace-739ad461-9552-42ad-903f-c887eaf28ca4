import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { feedbackSchema } from '@/lib/validations';
import { isKnownWritableChannel, recordBrokenReport } from '@/lib/channel-stats-service';

// Submit channel feedback
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.user.id;

    const json = await req.json();

    // Validate request body
    const validation = feedbackSchema.safeParse(json);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid request data', details: validation.error.format() },
        { status: 400 }
      );
    }

    const { channelId, channelName, channelUrl, channelSource, issueType, description } = validation.data;

    const normalizedSource = channelSource || 'iptv-org';
    const known = await isKnownWritableChannel({
      channelId,
      channelName,
      channelUrl,
      channelSource: normalizedSource,
    });

    if (!known) {
      return NextResponse.json(
        { error: 'Unknown channel. Feedback is only accepted for configured sources.' },
        { status: 400 }
      );
    }

    const { feedback } = await recordBrokenReport({
      userId,
      reporterType: 'USER_MANUAL',
      channelId,
      channelName,
      channelUrl,
      channelSource: normalizedSource,
      issueType,
      description,
    });

    return NextResponse.json(feedback);
  } catch (error) {
    console.error('Error submitting feedback:', error);
    return NextResponse.json(
      { error: 'Failed to submit feedback' },
      { status: 500 }
    );
  }
}

// Get feedback for a channel (admin view)
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const channelId = searchParams.get('channelId');
    const channelSource = searchParams.get('source');

    const feedback = await db.channelFeedback.findMany({
      where: {
        ...(channelId ? { channelId } : {}),
        ...(channelSource ? { channelSource } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return NextResponse.json(feedback);
  } catch (error) {
    console.error('Error fetching feedback:', error);
    return NextResponse.json(
      { error: 'Failed to fetch feedback' },
      { status: 500 }
    );
  }
}

