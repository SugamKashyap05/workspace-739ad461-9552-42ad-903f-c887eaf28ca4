import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';

function getContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mp4':
      return 'video/mp4';
    case '.mkv':
      return 'video/x-matroska';
    case '.ts':
      return 'video/mp2t';
    default:
      return 'video/mp4';
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> } // In Next.js 15+ params is a promise
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    // Await params if it's a promise (Next.js 15+)
    const resolvedParams = await params;
    const mediaId = resolvedParams.id;

    // Look up by ID only
    const media = await db.recordedMedia.findUnique({
      where: { id: mediaId }
    });

    if (!media) {
      console.error(`[Playback API] Media ${mediaId} not found in database`);
      return new NextResponse('Not Found', { status: 404 });
    }

    if (media.userId !== session.user.id) {
      console.error(`[Playback API] Media ${mediaId} belongs to user ${media.userId}, but session is for ${session.user.id}`);
      // For debugging, we might want to allow this if the user is an admin, but for now let's keep it strict
      return new NextResponse('Unauthorized', { status: 401 });
    }

    if (media.status !== 'completed') {
      return new NextResponse('Media is not ready for playback', { status: 400 });
    }

    const filePath = media.filePath;
    
    if (!fs.existsSync(filePath)) {
      return new NextResponse('File missing on disk', { status: 404 });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = request.headers.get('range');

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      
      if (start >= fileSize) {
        return new NextResponse(null, {
          status: 416,
          headers: { 'Content-Range': `bytes */${fileSize}` }
        });
      }

      const chunksize = (end - start) + 1;
      const file = fs.createReadStream(filePath, { start, end });
      
      // Using Readable.toWeb and explicit casting to any to satisfy Next.js types
      const stream = Readable.toWeb(file) as any;

      return new NextResponse(stream, {
        status: 206,
        headers: {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunksize.toString(),
          'Content-Type': getContentType(filePath),
        },
      });
    } else {
      const file = fs.createReadStream(filePath);
      const stream = Readable.toWeb(file) as any;

      return new NextResponse(stream, {
        status: 200,
        headers: {
          'Content-Length': fileSize.toString(),
          'Content-Type': getContentType(filePath),
          'Accept-Ranges': 'bytes',
        },
      });
    }
  } catch (error) {
    console.error('Error in playback route:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
