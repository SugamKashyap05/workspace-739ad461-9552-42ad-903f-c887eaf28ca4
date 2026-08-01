import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

const CLIPS_DIR = path.join(process.cwd(), 'data', 'clips');

if (!fs.existsSync(CLIPS_DIR)) {
  fs.mkdirSync(CLIPS_DIR, { recursive: true });
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { title, channelId, channelName, startTime, endTime } = body;

    if (!title || !channelId || !channelName || startTime === undefined || endTime === undefined) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (endTime <= startTime) {
      return NextResponse.json({ error: 'End time must be after start time' }, { status: 400 });
    }

    const duration = endTime - startTime;
    const clipId = `clip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const filePath = path.join(CLIPS_DIR, `${clipId}.mp4`);

    const clip = await db.clip.create({
      data: {
        userId: session.user.id,
        title,
        channelId,
        channelName,
        startTime,
        endTime,
        filePath,
        duration,
      },
    });

    return NextResponse.json({ success: true, clip });
  } catch (error) {
    console.error('Error creating clip:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
