'use client';

import React, { useCallback, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useSession } from 'next-auth/react';
import { Circle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function useRecordingControl() {
  const { toast } = useToast();
  const { status } = useSession();
  const [isRecording, setIsRecording] = useState(false);
  const [scheduleId, setScheduleId] = useState<string | null>(null);

  const handleRecordChannel = useCallback(async (channelId: string, channelName: string, channelUrl: string) => {
    if (status !== 'authenticated') {
      toast({ title: 'Authentication Required', description: 'Please sign in to record streams.', variant: 'destructive' });
      return;
    }

    try {
      const now = new Date();
      const end = new Date(now.getTime() + 2 * 60 * 60 * 1000); // default 2 hours
      const programId = `manual-${now.getTime()}`;

      const res = await fetch('/api/dvr/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId,
          channelUrl,
          programId,
          title: `${channelName} (Live Recording)`,
          start: now.toISOString(),
          end: end.toISOString(),
          concurrencyPolicy: 'prioritize_recording'
        })
      });

      const data = await res.json();

      if (res.ok && data.schedule) {
        setIsRecording(true);
        setScheduleId(data.schedule.id);
        toast({ title: 'Recording Scheduled', description: `Scheduled ${channelName} for 2 hours. It will begin shortly.` });
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to schedule recording.', variant: 'destructive' });
      }
    } catch(e) {
      console.error(e);
      toast({ title: 'Error', description: 'Failed to schedule recording.', variant: 'destructive' });
    }
  }, [status, toast]);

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
        setIsRecording(false);
        setScheduleId(null);
        toast({ title: 'Recording Stopped', description: 'The recording schedule has been cancelled.' });
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to stop recording.', variant: 'destructive' });
      }
    } catch(e) {
      console.error(e);
      toast({ title: 'Error', description: 'Failed to stop recording.', variant: 'destructive' });
    }
  }, [scheduleId, toast]);

  return { handleRecordChannel, handleStopRecording, isRecording, scheduleId };
}

function RecordingControl() {
  const { isRecording } = useRecordingControl();

  if (isRecording) {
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
