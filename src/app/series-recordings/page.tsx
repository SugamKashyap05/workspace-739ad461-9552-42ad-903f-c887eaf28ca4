'use client';

import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { Tv2, Play, Pause, Trash2, ArrowLeft } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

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

export default function SeriesRecordingsPage() {
  const { data: session, status } = useSession();
  const { toast } = useToast();
  const [series, setSeries] = useState<SeriesRecording[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  if (status === 'unauthenticated') {
    redirect('/login');
  }

  useEffect(() => {
    async function fetchData() {
      try {
        const res = await fetch('/api/dvr/series-recordings');
        if (res.ok) {
          const data = await res.json();
          setSeries(data.seriesRecordings || []);
        }
      } catch (e) {
        console.error('Failed to fetch series recordings:', e);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const handlePause = async (id: string) => {
    setActionLoading(id);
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
    } finally {
      setActionLoading(null);
    }
  };

  const handleResume = async (id: string) => {
    setActionLoading(id);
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
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancel = async (id: string) => {
    setActionLoading(id);
    try {
      const res = await fetch(`/api/dvr/series-recordings/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setSeries((prev) => prev.filter((s) => s.id !== id));
        toast({ title: 'Cancelled', description: 'Series recording cancelled.' });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setActionLoading(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge variant="default">Active</Badge>;
      case 'paused':
        return <Badge variant="secondary">Paused</Badge>;
      case 'cancelled':
        return <Badge variant="destructive">Cancelled</Badge>;
      case 'completed':
        return <Badge variant="outline">Completed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <p className="text-center text-muted-foreground">Loading series recordings...</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dvr">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back to DVR
          </Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tight">Series Recordings</h1>
      </div>

      {series.length === 0 ? (
        <Card className="p-8 text-center bg-muted/20">
          <Tv2 className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <p className="text-muted-foreground mb-4">No series recordings yet.</p>
          <Button asChild>
            <Link href="/dvr">Go to DVR</Link>
          </Button>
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
                  {getStatusBadge(item.status)}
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
                    onClick={() => handlePause(item.id)}
                    disabled={actionLoading === item.id}
                  >
                    <Pause className="h-4 w-4 mr-1" />
                    Pause
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => handleResume(item.id)}
                    disabled={actionLoading === item.id}
                  >
                    <Play className="h-4 w-4 mr-1" />
                    Resume
                  </Button>
                )}
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={actionLoading === item.id || item.status === 'cancelled'}
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Cancel
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Cancel series recording?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will cancel the series recording for "{item.show.name}" and mark all pending
                        schedules as cancelled. This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep Recording</AlertDialogCancel>
                      <AlertDialogAction onClick={() => handleCancel(item.id)}>
                        Cancel Series
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
