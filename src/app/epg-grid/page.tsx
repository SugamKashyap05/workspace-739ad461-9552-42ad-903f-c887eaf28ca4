'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Clock, Tv, ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ExtendedChannel } from '@/app/player/types';

type TimeBlock = {
  hour: number;
  label: string;
};

const HOURS_24: TimeBlock[] = Array.from({ length: 24 }, (_, i) => ({
  hour: i,
  label: `${i.toString().padStart(2, '0')}:00`,
}));

const COUNTRIES = [
  { code: 'us', name: 'United States' },
  { code: 'gb', name: 'United Kingdom' },
  { code: 'ca', name: 'Canada' },
  { code: 'de', name: 'Germany' },
  { code: 'fr', name: 'France' },
  { code: 'es', name: 'Spain' },
  { code: 'in', name: 'India' },
];

export default function EPGGridPage() {
  const [channels, setChannels] = useState<ExtendedChannel[]>([]);
  const [epgData, setEpgData] = useState<Record<string, any[]>>({});
  const [selectedCountry, setSelectedCountry] = useState('us');
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [currentHour, setCurrentHour] = useState(new Date().getHours());

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const playlistRes = await fetch(
          `/api/iptv/channels?country=${selectedCountry}&source=iptv-org`
        );
        if (!playlistRes.ok) {
          throw new Error(`Failed to fetch channels: ${playlistRes.status}`);
        }
        const data = await playlistRes.json();
        setChannels(data.channels || []);

        // Fetch EPG data for all channels
        const epgPromises = (data.channels || []).slice(0, 30).map(async (ch: ExtendedChannel) => {
          if (!ch.tvgId) return null;
          try {
            const res = await fetch(`/api/epg/${ch.id}`);
            if (res.ok) return { channelId: ch.id, tvgId: ch.tvgId, programs: await res.json() };
          } catch {
            return null;
          }
          return null;
        });

        const results = (await Promise.all(epgPromises)).filter(Boolean) as any[];
        const epgMap: Record<string, any[]> = {};
        for (const result of results) {
          epgMap[result.channelId] = result.programs;
        }
        setEpgData(epgMap);
      } catch (err) {
        console.error('Failed to fetch EPG data:', err);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [selectedCountry]);

  const now = new Date();

  const getProgramsForSlot = (channelId: string, hour: number) => {
    const programs = epgData[channelId] || [];
    const dayStart = new Date(selectedDate);
    dayStart.setHours(hour, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setHours(hour + 1, 0, 0, 0);

    return programs.filter(
      (p: any) =>
        new Date(p.start) >= dayStart &&
        new Date(p.start) < dayEnd
    );
  };

  const navigateDay = (direction: 1 | -1) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + direction);
    setSelectedDate(d);
  };

  if (loading) {
    return (
      <div className="container mx-auto p-6">
        <p className="text-center text-muted-foreground">Loading EPG grid...</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" asChild>
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Tv className="h-6 w-6" /> EPG Grid View
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigateDay(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Badge variant="secondary" className="text-sm px-3">
            {selectedDate.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
          </Badge>
          <Button variant="outline" size="sm" onClick={() => navigateDay(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>

          {/* Country Selector */}
          <Select value={selectedCountry} onValueChange={setSelectedCountry}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COUNTRIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Current Time Indicator */}
      <div className="text-xs text-muted-foreground flex items-center gap-2">
        <Clock className="h-3 w-3" />
        Current time: {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        {now.toLocaleDateString() === selectedDate.toLocaleDateString() && (
          <Badge variant="outline" className="ml-2">Now</Badge>
        )}
      </div>

      {/* Grid */}
      <ScrollArea className="h-[calc(100vh-200px)] rounded-lg border">
        <div className="relative" style={{ minWidth: 1200 }}>
          {/* Time Column Header */}
          <div className="flex border-b bg-muted/50 sticky top-0 z-10">
            <div className="w-48 flex-shrink-0 p-2 text-xs font-semibold text-muted-foreground">
              Channel
            </div>
            {HOURS_24.map(({ hour, label }) => {
              const isCurrentHour =
                now.toLocaleDateString() === selectedDate.toLocaleDateString() &&
                hour === now.getHours();
              return (
                <div
                  key={hour}
                  className={`flex-1 text-center text-xs py-2 border-l min-w-[40px] ${
                    isCurrentHour
                      ? 'bg-primary/10 text-primary font-bold'
                      : 'text-muted-foreground'
                  }`}
                >
                  {label}
                </div>
              );
            })}
          </div>

          {/* Channel Rows */}
          {channels.length > 0 ? (
            channels.map((channel) => {
              const epgPrograms = epgData[channel.id] || [];
              return (
                <div
                  key={channel.id}
                  className="flex border-b hover:bg-accent/50 cursor-pointer group"
                  onClick={() => {
                    window.location.href = `/stream/${channel.id}`;
                  }}
                >
                  {/* Channel Name */}
                  <div className="w-48 flex-shrink-0 p-2 flex items-center gap-2">
                    {channel.logo && (
                      <img
                        src={channel.logo}
                        alt={channel.name}
                        className="w-6 h-6 object-contain rounded flex-shrink-0"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    )}
                    <span className="text-xs font-medium truncate group-hover:text-primary transition-colors">
                      {channel.name}
                    </span>
                  </div>

                  {/* Time Slots */}
                  {HOURS_24.map(({ hour }) => {
                    const programs = getProgramsForSlot(channel.id, hour);
                    return (
                      <div
                        key={hour}
                        className="flex-1 border-l p-1 min-w-[40px] relative"
                      >
                        {programs.slice(0, 2).map((program: any) => (
                          <div
                            key={program.id || program.title}
                            className="text-[10px] px-1 py-0.5 rounded bg-primary/10 text-primary truncate mb-0.5"
                            title={program.title}
                          >
                            {program.title}
                          </div>
                        ))}
                        {programs.length > 2 && (
                          <div className="text-[10px] text-muted-foreground px-1">
                            +{programs.length - 2} more
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center text-muted-foreground">
              No channels found for {COUNTRIES.find((c) => c.code === selectedCountry)?.name || selectedCountry}
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Legend */}
      <div className="text-xs text-muted-foreground flex items-center gap-4">
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded bg-primary/10 inline-block" /> Current hour highlight
        </span>
        <span>Click any row to tune to that channel</span>
        <span>Showing {channels.length} channels</span>
      </div>
    </div>
  );
}
