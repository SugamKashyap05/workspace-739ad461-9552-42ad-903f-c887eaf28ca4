import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const recordings = await db.recordedMedia.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: 'desc' },
      include: { schedule: true },
    });

    const serialized = recordings.map((r) => ({
      ...r,
      channelUrl: r.schedule?.channelUrl || '',
      fileSize: r.fileSize !== null && r.fileSize !== undefined ? Number(r.fileSize) : null,
    }));

    return NextResponse.json(serialized);
  } catch (error) {
    console.error('Error fetching recordings:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
): Promise<NextResponse> {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // This route (api/dvr/recordings) is not a dynamic segment; specific
    // recording deletion is served by api/dvr/recordings/[id]/route.ts. Accept
    // the id via query string for callers that target the parent route.
    const id = new URL(request.url).searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Recording ID is required' }, { status: 400 });
    }

    const recording = await db.recordedMedia.findUnique({
      where: { id },
    });

    if (!recording) {
      return NextResponse.json({ error: 'Recording not found' }, { status: 404 });
    }

    if (recording.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Remove file from disk if it exists
    if (recording.filePath) {
      const fs = await import('fs');
      if (fs.existsSync(recording.filePath)) {
        fs.unlinkSync(recording.filePath);
      }
    }

    await db.recordedMedia.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Recording deleted' });
  } catch (error) {
    console.error('Error deleting recording:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
