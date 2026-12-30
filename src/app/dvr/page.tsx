'use client';

import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { redirect } from 'next/navigation';
// Removed server-side db import from client component
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDistanceToNow } from 'date-fns';
import { Trash2, XCircle, Play, Circle, Square, Tv2, Pause, Scissors, Maximize2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';

type Recording = {
  id: string;
  title: string;
  channelId: string;
  channelUrl?: string;
  filePath: string;
  fileSize: number | null;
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

type SeriesRecording = {
  id: string;
  showId: string;
  channelId: string;
  status: string;
  maxEpisodes: number;
  quality: string;
  createdAt: Date;
  show: {
    id: string;
    name: string;
    genre: string;
    logo: string | null;
  };
  upcomingCount: number;
  activeCount: number;
  completedCount: number;
};

type Clip = {
  id: string;
  title: string;
  channelId: string;
  channelName: string;
  startTime: number;
  endTime: number;
  duration: number;
  filePath: string;
  createdAt: Date;
};

export default function DVRPage() {
  const { data: session, status } = useSession();
  const { toast } = useToast();
  const router = useRouter();
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [series, setSeries] = useState<SeriesRecording[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [activeTab, setActiveTab] = useState('recordings');
  const [loading, setLoading] = useState(true);
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const playId = params.get('play');
      setPlayingId(playId);
    }
  }, []);

  const closePlayer = () => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      params.delete('play');
      router.push(`/dvr?${params.toString()}`);
      setPlayingId(null);
    }
  };

  const openPlayer = (id: string) => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      params.set('play', id);
      router.push(`/dvr?${params.toString()}`);
      setPlayingId(id);
    }
  };

  if (status === 'unauthenticated') {
    redirect('/login');
  }

  const fetchData = async () => {
    try {
      const [recRes, schedRes, seriesRes, clipsRes] = await Promise.all([
        fetch('/api/dvr/recordings'),
        fetch('/api/dvr/schedule'),
        fetch('/api/dvr/series-recordings'),
        fetch('/api/clips'),
      ]);
      if (recRes.ok) setRecordings(await recRes.json());
      if (schedRes.ok) setSchedules((await schedRes.json()).schedules || []);
      if (seriesRes.ok) setSeries((await seriesRes.json()).seriesRecordings || []);
      if (clipsRes.ok) setClips((await clipsRes.json()).clips || []);
    } catch (e) {
      console.error('Failed to fetch DVR data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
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

  const handlePauseSeries = async (id: string) => {
    try {
      const res = await fetch(`/api/dvr/series-recordings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'paused' }),
      });
      if (res.ok) {
        setSeries((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'paused' } : s)));
        toast({ title: 'Paused', description: 'Series recording paused.' });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleResumeSeries = async (id: string) => {
    try {
      const res = await fetch(`/api/dvr/series-recordings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'active' }),
      });
      if (res.ok) {
        setSeries((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'active' } : s)));
        toast({ title: 'Resumed', description: 'Series recording resumed.' });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCancelSeries = async (id: string) => {
    try {
      const res = await fetch(`/api/dvr/series-recordings/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setSeries((prev) => prev.filter((s) => s.id !== id));
        toast({ title: 'Cancelled', description: 'Series recording cancelled.' });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const [clipDialogOpen, setClipDialogOpen] = useState(false);
  const [clipRecordingId, setClipRecordingId] = useState<string | null>(null);
  const [clipTitle, setClipTitle] = useState('');
  const [clipStartTime, setClipStartTime] = useState(0);
  const [clipDuration, setClipDuration] = useState(60);
  const [clipLoading, setClipLoading] = useState(false);

  const openClipDialog = (recording: Recording) => {
    setClipRecordingId(recording.id);
    setClipTitle(recording.title);
    setClipStartTime(0);
    setClipDuration(Math.min(60, recording.duration || 60));
    setClipDialogOpen(true);
  };

  const handleCreateClip = async () => {
    if (!clipRecordingId) return;

    const recording = recordings.find((r) => r.id === clipRecordingId);
    if (!recording || recording.duration === null) {
      toast({ title: 'Error', description: 'Recording duration unknown', variant: 'destructive' });
      return;
    }

    if (clipStartTime < 0 || clipStartTime >= recording.duration) {
      toast({ title: 'Error', description: `Start time must be between 0 and ${recording.duration - 1}`, variant: 'destructive' });
      return;
    }

    if (clipDuration <= 0 || clipStartTime + clipDuration > recording.duration) {
      toast({ title: 'Error', description: `Clip exceeds recording length (max ${recording.duration - clipStartTime}s)`, variant: 'destructive' });
      return;
    }

    setClipLoading(true);
    try {
      const res = await fetch('/api/clips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recordedMediaId: clipRecordingId,
          startTime: clipStartTime,
          duration: clipDuration,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setClips((prev) => [data.clip, ...prev]);
        toast({ title: 'Clip Created', description: 'Your clip has been created.' });
        setClipDialogOpen(false);
      } else {
        const err = await res.json();
        toast({ title: 'Error', description: err.error || 'Failed to create clip', variant: 'destructive' });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setClipLoading(false);
    }
  };

  const handleDeleteClip = async (id: string) => {
    try {
      const res = await fetch(`/api/clips/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setClips((prev) => prev.filter((c) => c.id !== id));
        toast({ title: 'Deleted', description: 'Clip removed.' });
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
          <TabsTrigger value="series">Series</TabsTrigger>
          <TabsTrigger value="clips">Clips</TabsTrigger>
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
                      <div 
                        className="relative w-full aspect-video bg-black cursor-pointer group"
                        onClick={() => openPlayer(rec.id)}
                      >
                        <video
                          preload="metadata"
                          className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                          src={`/api/dvr/playback/${rec.id}`}
                        />
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <Play className="h-12 w-12 text-white fill-white shadow-xl" />
                        </div>
                      </div>
                    ) : (
                      <div className="w-full aspect-video bg-secondary flex flex-col items-center justify-center p-4 text-center gap-2">
                        <span>
                          {rec.status === 'recording'
                            ? 'Recording in progress...'
                            : `Recording ${rec.status}.`}
                        </span>
                        {rec.status === 'failed' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              try {
                                const res = await fetch(`/api/dvr/schedule`, {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    channelId: rec.channelId,
                                    channelUrl: rec.channelUrl || '',
                                    title: `${rec.title} (Retry)`,
                                    start: new Date().toISOString(),
                                    end: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
                                  }),
                                });
                                if (res.ok) {
                                  toast({ title: "Retry schedule created successfully" });
                                  fetchData();
                                } else {
                                  toast({ title: "Failed to create retry schedule", variant: "destructive" });
                                }
                              } catch {
                                toast({ title: "Error scheduling retry", variant: "destructive" });
                              }
                            }}
                          >
                            Schedule Retry (30m)
                          </Button>
                        )}
                      </div>
                    )}
                  </CardContent>
                    <div className="p-2 flex justify-end gap-1">
                    {rec.status === 'completed' && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openPlayer(rec.id)}
                          title="Play Fullscreen"
                        >
                          <Maximize2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openClipDialog(rec)}
                          title="Create Clip"
                        >
                          <Scissors className="h-4 w-4" />
                        </Button>
                      </>
                    )}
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

        <TabsContent value="series">
          {series.length === 0 ? (
            <Card className="p-8 text-center bg-muted/20">
              <Tv2 className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No series recordings yet.</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {series.map((item) => (
                <Card key={item.id} className="overflow-hidden flex flex-col">
                  <CardHeader className="bg-muted/50 pb-4">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-lg line-clamp-1 flex-1">
                        {item.show.name}
                      </CardTitle>
                      <Badge variant={item.status === 'active' ? 'default' : item.status === 'paused' ? 'secondary' : 'destructive'}>
                        {item.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{item.show.genre}</p>
                    <p className="text-xs text-muted-foreground">
                      Channel: {item.channelId}
                    </p>
                  </CardHeader>
                  <CardContent className="p-4 flex-grow space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-md bg-muted/50 p-2">
                        <p className="text-xs text-muted-foreground">Upcoming</p>
                        <p className="text-lg font-semibold">{item.upcomingCount}</p>
                      </div>
                      <div className="rounded-md bg-muted/50 p-2">
                        <p className="text-xs text-muted-foreground">Active</p>
                        <p className="text-lg font-semibold">{item.activeCount}</p>
                      </div>
                      <div className="rounded-md bg-muted/50 p-2">
                        <p className="text-xs text-muted-foreground">Completed</p>
                        <p className="text-lg font-semibold">{item.completedCount}</p>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Created {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Max episodes: {item.maxEpisodes === 0 ? 'Unlimited' : item.maxEpisodes}
                    </p>
                  </CardContent>
                  <div className="p-4 pt-0 flex items-center gap-2">
                    {item.status === 'active' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => handlePauseSeries(item.id)}
                      >
                        <Pause className="h-4 w-4 mr-1" />
                        Pause
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => handleResumeSeries(item.id)}
                      >
                        <Play className="h-4 w-4 mr-1" />
                        Resume
                      </Button>
                    )}
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleCancelSeries(item.id)}
                      disabled={item.status === 'cancelled'}
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Cancel
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="clips">
          {clips.length === 0 ? (
            <Card className="p-8 text-center bg-muted/20">
              <Scissors className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No clips yet. Create clips from your completed recordings.</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {clips.map((clip) => (
                <Card key={clip.id} className="overflow-hidden flex flex-col">
                  <CardHeader className="bg-muted/50 pb-4">
                    <CardTitle className="text-lg line-clamp-1">{clip.title}</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {clip.duration}s clip starting at {clip.startTime}s
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Channel: {clip.channelName}
                    </p>
                  </CardHeader>
                  <CardContent className="p-0 flex-grow flex items-center justify-center">
                    <div 
                      className="relative w-full aspect-video bg-black cursor-pointer group"
                      onClick={() => openPlayer(clip.id)}
                    >
                      <video
                        preload="metadata"
                        className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                        src={`/api/clips/${clip.id}`}
                      />
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Play className="h-12 w-12 text-white fill-white shadow-xl" />
                      </div>
                    </div>
                  </CardContent>
                  <div className="p-2 flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openPlayer(clip.id)}
                      title="Play Fullscreen"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteClip(clip.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={!!playingId} onOpenChange={(open) => !open && closePlayer()}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden bg-black border-none">
          <DialogHeader className="sr-only">
            <DialogTitle>Video Player</DialogTitle>
          </DialogHeader>
          {playingId && (
            <div className="aspect-video w-full bg-black flex items-center justify-center">
              {recordings.find(r => r.id === playingId) ? (
                <video
                  autoPlay
                  controls
                  className="w-full h-full"
                  src={`/api/dvr/playback/${playingId}`}
                />
              ) : clips.find(c => c.id === playingId) ? (
                <video
                  autoPlay
                  controls
                  className="w-full h-full"
                  src={`/api/clips/${playingId}`}
                />
              ) : (
                <div className="text-white">Recording not found</div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={clipDialogOpen} onOpenChange={setClipDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Clip</DialogTitle>
            <DialogDescription>
              Set the start time and duration for your clip. Max duration cannot exceed the recording length.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="clip-title">Title</Label>
              <Input
                id="clip-title"
                value={clipTitle}
                onChange={(e) => setClipTitle(e.target.value)}
                placeholder="Clip title"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="clip-start">Start Time (seconds)</Label>
              <Input
                id="clip-start"
                type="number"
                min={0}
                value={clipStartTime}
                onChange={(e) => setClipStartTime(Math.max(0, Number(e.target.value)))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="clip-duration">Duration (seconds)</Label>
              <Input
                id="clip-duration"
                type="number"
                min={1}
                value={clipDuration}
                onChange={(e) => setClipDuration(Math.max(1, Number(e.target.value)))}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setClipDialogOpen(false)} disabled={clipLoading}>
                Cancel
              </Button>
              <Button onClick={handleCreateClip} disabled={clipLoading}>
                {clipLoading ? 'Creating...' : 'Create Clip'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
