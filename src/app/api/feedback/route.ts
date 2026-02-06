import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { feedbackSchema } from '@/lib/validations';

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

    const feedback = await db.channelFeedback.create({
      data: {
        userId,
        channelId,
        channelName,
        channelUrl,
        channelSource: channelSource || 'iptv-org',
        issueType,
        description,
      },
    });

    // Update channel reliability if issue is "broken"
    if (issueType === 'broken') {
      await updateChannelReliability(channelId, channelName, channelUrl, channelSource || 'iptv-org', 'broken');
    }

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

// Helper function to update channel reliability
async function updateChannelReliability(
  channelId: string,
  channelName: string,
  channelUrl: string,
  channelSource: string,
  issue: string
) {
  try {
    const existing = await db.channelStats.findUnique({
      where: {
        channelId_channelSource: {
          channelId,
          channelSource: channelSource,
        },
      },
    });

    if (existing) {
      const newBrokenCount = issue === 'broken'
        ? existing.brokenCount + 1
        : existing.brokenCount;

      const newScore = calculateReliabilityScore(
        existing.viewCount,
        newBrokenCount,
        existing.favoriteCount
      );

      await db.channelStats.update({
        where: { id: existing.id },
        data: {
          brokenCount: newBrokenCount,
          reliabilityScore: newScore,
          lastBrokenReport: issue === 'broken' ? new Date() : existing.lastBrokenReport,
        },
      });
    } else {
      const newScore = calculateReliabilityScore(0, issue === 'broken' ? 1 : 0, 0);

      await db.channelStats.create({
        data: {
          channelId,
          channelName,
          channelSource,
          viewCount: 0,
          favoriteCount: 0,
          brokenCount: issue === 'broken' ? 1 : 0,
          reliabilityScore: newScore,
          lastBrokenReport: issue === 'broken' ? new Date() : null,
        },
      });
    }
  } catch (error) {
    console.error('Error updating reliability:', error);
  }
}

// Calculate reliability score
function calculateReliabilityScore(
  viewCount: number,
  brokenCount: number,
  favoriteCount: number
): number {
  let score = 100;
  const brokenPenalty = Math.min(brokenCount * 20, 80);
  score -= brokenPenalty;
  const viewBonus = Math.min(Math.floor(viewCount / 10), 10);
  score += viewBonus;
  const favoriteBonus = Math.min(favoriteCount * 2, 10);
  score += favoriteBonus;
  return Math.max(0, Math.min(100, score));
}
