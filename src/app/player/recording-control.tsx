'use client';

import React, { useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useSession } from 'next-auth/react';
import { useRecordingStore } from '@/stores/recording-store';
import { Circle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function useRecordingControl() {
  const { toast } = useToast();
  const { status } = useSession();
  const isRecording = useRecordingStore((state) => state.isRecording);
  const scheduleId = useRecordingStore((state) => state.scheduleId);
  const recordingChannelIds = useRecordingStore((state) => state.recordingChannelIds);
  const setRecording = useRecordingStore((state) => state.setRecording);

  const handleRecordChannel = useCallback(async (channelId: string, channelName: string, channelUrl: string) => {
    if (status !== 'authenticated') {
      toast({ title: 'Authentication Required', description: 'Please sign in to record streams.', variant: 'destructive' });
      return;
    }

    try {
      const now = new Date();
      const end = new Date(now.getTime() + 2 * 60 * 60 * 1000); // default 2 hours

      const res = await fetch('/api/dvr/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId,
          channelUrl,
          title: `${channelName} (Live Recording)`,
          start: now.toISOString(),
          end: end.toISOString(),
          concurrencyPolicy: 'prioritize_recording'
        })
      });

      const data = await res.json();

      if (res.ok && data.schedule) {
        setRecording(true, data.schedule.id);
        toast({ title: 'Recording Scheduled', description: `Scheduled ${channelName} for 2 hours. It will begin shortly.` });
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to schedule recording.', variant: 'destructive' });
      }
    } catch(e) {
      console.error(e);
      toast({ title: 'Error', description: 'Failed to schedule recording.', variant: 'destructive' });
    }
  }, [status, toast, setRecording]);

  const handleStopRecording = useCallback(async (scheduleIdToCancel?: string) => {
    const id = scheduleIdToCancel || scheduleId;
    if (!id) {
      toast({ title: 'No Active Recording', description: 'There is no active recording to stop.', variant: 'destructive' });
      return;
    }

    try {
      const res = await fetch(`/api/dvr/schedules/${id}`, {
        method: 'DELETE',
      });

      const data = await res.json();

      if (res.ok) {
        setRecording(false);
        toast({ title: 'Recording Stopped', description: 'The recording schedule has been cancelled.' });
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to stop recording.', variant: 'destructive' });
      }
    } catch(e) {
      console.error(e);
      toast({ title: 'Error', description: 'Failed to stop recording.', variant: 'destructive' });
    }
  }, [scheduleId, toast, setRecording]);

  return { handleRecordChannel, handleStopRecording, isRecording, scheduleId };
}

interface RecordingControlProps {
  channelId?: string;
}

function RecordingControl({ channelId }: RecordingControlProps) {
  const isRecording = useRecordingStore((state) => state.isRecording);
  const recordingChannelIds = useRecordingStore((state) => state.recordingChannelIds);
  const isActive = isRecording || (channelId ? recordingChannelIds.includes(channelId) : false);

  if (isActive) {
    return (
      <Badge variant="destructive" className="flex items-center gap-1">
        <Circle className="h-2 w-2 animate-pulse" />
        Recording
      </Badge>
    );
  }

  return (
    <span className="text-muted-foreground text-xs">No recording</span>
  );
}

export default RecordingControl;
