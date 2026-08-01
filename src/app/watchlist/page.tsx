'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tv, Plus, Trash2, Play } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface WatchlistItem {
  id: string;
  userId: string;
  channelId: string;
  channelName: string;
  channelUrl: string;
  addedAt: string;
}

export default function WatchlistPage() {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchWatchlist();
  }, []);

  const fetchWatchlist = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/watchlist');
      if (response.ok) {
        const data = await response.json();
        setWatchlist(data);
      }
    } catch (error) {
      console.error('Error fetching watchlist:', error);
    } finally {
      setLoading(false);
    }
  };

  const removeFromWatchlist = async (itemId: string) => {
    try {
      const response = await fetch(`/api/watchlist/${itemId}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        toast({ title: 'Removed from My List', duration: 2000 });
        fetchWatchlist();
      }
    } catch (error) {
      console.error('Error removing from watchlist:', error);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <div className="flex items-center gap-2 mb-6">
          <Tv className="h-6 w-6" />
          <h1 className="text-2xl font-bold">My List</h1>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-4 h-24 bg-muted/30 rounded-lg" />
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="flex items-center gap-2 mb-6">
        <Tv className="h-6 w-6" />
        <h1 className="text-2xl font-bold">My List</h1>
        <Badge variant="secondary" className="ml-2">
          {watchlist.length} channel{watchlist.length !== 1 ? 's' : ''}
        </Badge>
      </div>

      {watchlist.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Tv className="mx-auto mb-4 h-12 w-12 opacity-40" />
          <h2 className="text-lg font-semibold mb-2">No channels in your list yet</h2>
          <p className="text-sm mb-4">Add channels from the channel list using the + icon</p>
          <Link href="/">
            <Button variant="outline">Browse Channels</Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {watchlist.map((item) => (
            <Card key={item.id} className="group hover:bg-accent/50 transition-colors">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <h3 className="font-medium truncate text-sm">{item.channelName}</h3>
                  <p className="text-xs text-muted-foreground mt-1">Added {new Date(item.addedAt).toLocaleDateString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                    <a href={`/player?channelId=${item.channelId}`}>
                      <Play className="h-4 w-4" />
                    </a>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                    onClick={() => removeFromWatchlist(item.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
