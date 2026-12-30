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
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    const resolvedParams = await params;
    const clipId = resolvedParams.id;

    const clip = await db.clip.findUnique({
      where: { id: clipId },
    });

    if (!clip || clip.userId !== session.user.id) {
      return new NextResponse('Not Found or Unauthorized', { status: 404 });
    }

    const filePath = clip.filePath;

    if (!fs.existsSync(filePath)) {
      return new NextResponse('Clip file not found', { status: 404 });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const range = request.headers.get('range');
    const contentType = getContentType(filePath);

    if (range) {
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
      const webStream = Readable.toWeb(file);

      const headers = new Headers({
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize.toString(),
        'Content-Type': contentType,
      });

      return new NextResponse(webStream as any, { status: 206, headers });
    }

    const headers = new Headers({
      'Content-Length': fileSize.toString(),
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
    });
    const file = fs.createReadStream(filePath);
    const webStream = Readable.toWeb(file);
    return new NextResponse(webStream as any, { status: 200, headers });
  } catch (error) {
    console.error('Error serving clip:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}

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

    const clip = await db.clip.findUnique({
      where: { id },
    });

    if (!clip) {
      return NextResponse.json({ error: 'Clip not found' }, { status: 404 });
    }

    if (clip.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (clip.filePath && fs.existsSync(clip.filePath)) {
      fs.unlinkSync(clip.filePath);
    }

    await db.clip.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Clip deleted' });
  } catch (error) {
    console.error('Error deleting clip:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
