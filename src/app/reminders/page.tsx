'use client';

import React, { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Bell, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { formatDistanceToNow } from 'date-fns';

type Reminder = {
  id: string;
  userId: string;
  programId: string;
  channelId: string;
  channelName: string;
  programTitle: string;
  startTime: Date;
  notifiedAt: Date | null;
  createdAt: Date;
};

export default function RemindersPage() {
  const { data: session, status } = useSession();
  const { toast } = useToast();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);

  if (status === 'unauthenticated') {
    redirect('/login');
  }

  useEffect(() => {
    async function fetchData() {
      try {
        const res = await fetch('/api/reminders');
        if (res.ok) {
          const data = await res.json();
          setReminders(data);
        }
      } catch (e) {
        console.error('Failed to fetch reminders:', e);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch('/api/reminders', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        setReminders((prev) => prev.filter((r) => r.id !== id));
        toast({ title: 'Deleted', description: 'Reminder removed.' });
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <p className="text-center text-muted-foreground">Loading reminders...</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back to Home
          </Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tight">Reminders</h1>
      </div>

      {reminders.length === 0 ? (
        <Card className="p-8 text-center bg-muted/20">
          <Bell className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <p className="text-muted-foreground mb-4">No reminders set.</p>
          <Button asChild>
            <Link href="/">Browse TV Guide</Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {reminders.map((reminder) => (
            <Card key={reminder.id} className="p-4 flex items-center justify-between">
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{reminder.programTitle}</p>
                <p className="text-xs text-muted-foreground">
                  {reminder.channelName} — {new Date(reminder.startTime).toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {reminder.notifiedAt ? (
                    <span className="text-green-600">Notified {formatDistanceToNow(new Date(reminder.notifiedAt), { addSuffix: true })}</span>
                  ) : (
                    <span>Upcoming</span>
                  )}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDelete(reminder.id)}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                  <path d="M3 6h18"/>
                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                </svg>
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
