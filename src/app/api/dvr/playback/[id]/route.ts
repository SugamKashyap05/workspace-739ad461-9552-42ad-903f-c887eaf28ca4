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
      // Extract the first range only (ignore multi-range requests which are unsupported).
      const match = range.replace(/bytes=/, '').split(',')[0]?.split('-');
      if (!match || match.length < 2) {
        return new NextResponse('Invalid Range', { status: 400 });
      }
      const start = Math.max(0, parseInt(match[0], 10) || 0);
      const end = Math.min(fileSize - 1, parseInt(match[1], 10) || fileSize - 1);
      if (start > end || start >= fileSize) {
        return new NextResponse('Requested Range Not Satisfiable', { status: 416 });
      }
      const chunksize = end - start + 1;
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
