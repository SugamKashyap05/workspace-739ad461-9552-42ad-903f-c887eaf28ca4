'use client';

import React from 'react';
import { useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useSession } from 'next-auth/react';

export function useRecordingControl() {
  const { toast } = useToast();
  const { status } = useSession();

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

      if (res.ok) {
        toast({ title: 'Recording Scheduled', description: `Scheduled ${channelName} for 2 hours. It will begin shortly.` });
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to schedule recording.', variant: 'destructive' });
      }
    } catch(e) {
      console.error(e);
      toast({ title: 'Error', description: 'Failed to schedule recording.', variant: 'destructive' });
    }
  }, [status, toast]);

  return { handleRecordChannel };
}

function RecordingControl() {
  return null;
}

export default RecordingControl;
