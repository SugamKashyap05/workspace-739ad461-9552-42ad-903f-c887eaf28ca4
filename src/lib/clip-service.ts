import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { db } from './db';

const CLIPS_DIR = path.join(process.cwd(), 'data', 'clips');

if (!fs.existsSync(CLIPS_DIR)) {
  fs.mkdirSync(CLIPS_DIR, { recursive: true });
}

export async function createClip(
  recordedMediaId: string,
  startTime: number,
  duration: number
) {
  const recordedMedia = await db.recordedMedia.findUnique({
    where: { id: recordedMediaId },
  });

  if (!recordedMedia) {
    throw new Error('RecordedMedia not found');
  }

  if (recordedMedia.status !== 'completed') {
    throw new Error('Recorded media is not completed');
  }

  const sourceFile = recordedMedia.filePath;

  if (!fs.existsSync(sourceFile)) {
    throw new Error('Source file not found');
  }

  const clipId = `clip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const outputFile = path.join(CLIPS_DIR, `${clipId}.mp4`);
  const endTime = startTime + duration;

  await new Promise<void>((resolve, reject) => {
    const ffmpegArgs = [
      '-y',
      '-ss', String(startTime),
      '-t', String(duration),
      '-i', sourceFile,
      '-c', 'copy',
      outputFile,
    ];

    const child = spawn('ffmpeg', ffmpegArgs);

    let stderr = '';

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('error', (err) => {
      reject(err);
    });

    child.on('close', (code) => {
      if (code !== 0 && code !== 255) {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-500)}`));
        return;
      }
      resolve();
    });
  });

  // Look up the channel name from ChannelAlternative, falling back to channelId
  const channelAlternative = await db.channelAlternative.findFirst({
    where: { channelId: recordedMedia.channelId },
  });
  const channelName = channelAlternative?.channelName ?? recordedMedia.channelId;

  const clip = await db.clip.create({
    data: {
      userId: recordedMedia.userId,
      title: recordedMedia.title,
      channelId: recordedMedia.channelId,
      channelName,
      startTime,
      endTime,
      filePath: outputFile,
      duration,
    },
  });

  return clip;
}
