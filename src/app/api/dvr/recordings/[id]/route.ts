import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import fs from 'fs';

/**
 * DELETE /api/dvr/recordings/:id
 * Deletes a recorded media file from disk and removes its DB record.
 * Only the owning user may delete it.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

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
