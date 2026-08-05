'use client';

import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { formatDistanceToNow } from 'date-fns';
import { Trash2, XCircle, Play, Circle, Square } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type Recording = {
  id: string;
  title: string;
  filePath: string;
  fileSize: bigint | null;
  duration: number | null;
  status: string;
  encoderUsed: string | null;
  createdAt: Date;
  channelName: string;
};

type Schedule = {
  id: string;
  title: string;
  channelId: string;
  programId: string | null;
  start: Date;
  end: Date;
  status: string;
  createdAt: Date;
};

export default function DVRPage() {
  const { data: session, status } = useSession();
  const { toast } = useToast();
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [activeTab, setActiveTab] = useState('recordings');
  const [loading, setLoading] = useState(true);

  if (status === 'unauthenticated') {
    redirect('/login');
  }

  useEffect(() => {
    async function fetchData() {
      try {
        const [recRes, schedRes] = await Promise.all([
          fetch('/api/dvr/recordings'),
          fetch('/api/dvr/schedule'),
        ]);
        if (recRes.ok) setRecordings(await recRes.json());
        if (schedRes.ok) setSchedules((await schedRes.json()).schedules || []);
      } catch (e) {
        console.error('Failed to fetch DVR data:', e);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const handleDeleteRecording = async (id: string) => {
    try {
      const res = await fetch(`/api/dvr/recordings/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setRecordings((prev) => prev.filter((r) => r.id !== id));
        toast({ title: 'Deleted', description: 'Recording removed.' });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCancelSchedule = async (id: string) => {
    try {
      const res = await fetch(`/api/dvr/schedules/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setSchedules((prev) => prev.filter((s) => s.id !== id));
        toast({ title: 'Cancelled', description: 'Schedule cancelled.' });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleStopRecording = async (id: string) => {
    try {
      const res = await fetch(`/api/dvr/schedules/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setSchedules((prev) => prev.filter((s) => s.id !== id));
        toast({ title: 'Stopped', description: 'Recording stopped and schedule removed.' });
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto p-4">
        <p className="text-center text-muted-foreground">Loading DVR...</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">My DVR</h1>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="recordings">Recordings</TabsTrigger>
          <TabsTrigger value="schedules">Schedules</TabsTrigger>
        </TabsList>

        <TabsContent value="recordings">
          {recordings.length === 0 ? (
            <Card className="p-8 text-center bg-muted/20">
              <p className="text-muted-foreground">No recordings yet.</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {recordings.map((rec) => (
                <Card key={rec.id} className="overflow-hidden flex flex-col">
                  <CardHeader className="bg-muted/50 pb-4">
                    <CardTitle className="text-lg line-clamp-1">{rec.title}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(rec.createdAt), { addSuffix: true })}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Status: <span className="font-semibold uppercase">{rec.status}</span>
                    </p>
                  </CardHeader>
                  <CardContent className="p-0 flex-grow flex items-center justify-center">
                    {rec.status === 'completed' ? (
                      <video
                        controls
                        preload="metadata"
                        className="w-full aspect-video bg-black"
                        src={`/api/dvr/playback/${rec.id}`}
                      />
                    ) : (
                      <div className="w-full aspect-video bg-secondary flex items-center justify-center p-4 text-center">
                        {rec.status === 'recording'
                          ? 'Recording in progress...'
                          : `Recording ${rec.status}.`}
                      </div>
                    )}
                  </CardContent>
                  <div className="p-2 flex justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteRecording(rec.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="schedules">
          {schedules.length === 0 ? (
            <Card className="p-8 text-center bg-muted/20">
              <p className="text-muted-foreground">No schedules yet. Record from the live TV guide!</p>
            </Card>
          ) : (
            <div className="space-y-2">
              {schedules.map((sched) => (
                <Card key={sched.id} className="p-4 flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{sched.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(sched.start).toLocaleString()} —{' '}
                      {sched.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {sched.status === 'pending' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleCancelSchedule(sched.id)}
                      >
                        <XCircle className="h-4 w-4 mr-1" />
                        Cancel
                      </Button>
                    )}
                    {sched.status === 'pending' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCancelSchedule(sched.id)}
                      >
                        <XCircle className="h-4 w-4" />
                      </Button>
                    )}
                    {sched.status === 'active' && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleStopRecording(sched.id)}
                      >
                        <Square className="h-4 w-4 mr-1" />
                        Stop Recording
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
