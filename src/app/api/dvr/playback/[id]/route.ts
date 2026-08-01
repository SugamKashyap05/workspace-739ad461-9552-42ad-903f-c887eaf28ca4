import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import fs from 'fs';
import path from 'path';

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

    // Secure path resolution: look up by ID only
    const media = await db.recordedMedia.findUnique({
      where: { id: mediaId }
    });

    if (!media || media.userId !== session.user.id) {
      return new NextResponse('Not Found or Unauthorized', { status: 404 });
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
      const chunksize = (end - start) + 1;
      const file = fs.createReadStream(filePath, { start, end });
      
      const head = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': getContentType(filePath),
      };

      return new NextResponse(file as any, { status: 206, headers: head as any });
    } else {
      const head = {
        'Content-Length': fileSize,
        'Content-Type': getContentType(filePath),
      };
      const file = fs.createReadStream(filePath);
      return new NextResponse(file as any, { status: 200, headers: head as any });
    }
  } catch (error) {
    console.error('Error in playback route:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
