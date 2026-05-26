'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ThemeToggle } from '@/components/theme-toggle';
import { UserMenu } from '@/components/auth/UserMenu';
import { f1RegionLabels, f1Sources, f1TypeLabels, type F1Region, type F1SourceType } from '@/lib/f1-sources';
import {
  Activity,
  BadgeCheck,
  CalendarDays,
  ExternalLink,
  Flag,
  Gauge,
  PlayCircle,
  RadioTower,
  SearchCheck,
  Tv,
} from 'lucide-react';

type RegionFilter = F1Region | 'ALL';
type TypeFilter = F1SourceType | 'all';

function accessLabel(access: string) {
  if (access === 'free') return 'Free';
  if (access === 'mixed') return 'Free / paid';
  return 'Subscription';
}

function typeIcon(type: F1SourceType) {
  if (type === 'timing') return <Gauge className="h-4 w-4" />;
  if (type === 'highlights') return <PlayCircle className="h-4 w-4" />;
  if (type === 'directory') return <SearchCheck className="h-4 w-4" />;
  return <RadioTower className="h-4 w-4" />;
}

export default function F1Page() {
  const [region, setRegion] = useState<RegionFilter>('IN');
  const [sourceType, setSourceType] = useState<TypeFilter>('all');

  const filteredSources = useMemo(() => {
    return f1Sources
      .filter((source) => region === 'ALL' || source.region === region || source.region === 'GLOBAL')
      .filter((source) => sourceType === 'all' || source.type === sourceType)
      .sort((a, b) => {
        if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
        if (a.region === region && b.region !== region) return -1;
        if (a.region !== region && b.region === region) return 1;
        return a.name.localeCompare(b.name);
      });
  }, [region, sourceType]);

  const primarySource = filteredSources[0] ?? f1Sources[0];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Flag className="h-6 w-6 text-primary" />
                <div>
                  <h1 className="text-2xl font-bold">Formula 1 Sources</h1>
                  <p className="text-sm text-muted-foreground">
                    Official F1 viewing paths for live race weekends, timing, highlights, and country lookup.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">India first</Badge>
                <Badge variant="outline">Official links only</Badge>
                <Badge variant="outline">No restreaming</Badge>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild variant="outline">
                <Link href="/">
                  <Tv className="h-4 w-4" />
                  Live TV
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/discover">
                  <PlayCircle className="h-4 w-4" />
                  Movies & Series
                </Link>
              </Button>
              <ThemeToggle />
              <UserMenu />
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <Select value={region} onValueChange={(value) => setRegion(value as RegionFilter)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Region" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(f1RegionLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sourceType} onValueChange={(value) => setSourceType(value as TypeFilter)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Source type" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(f1TypeLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {filteredSources.map((source) => (
                <Card key={source.id} className="h-full">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-lg">
                          {typeIcon(source.type)}
                          {source.name}
                        </CardTitle>
                        <CardDescription>{source.regionLabel}</CardDescription>
                      </div>
                      {source.recommended && (
                        <Badge>
                          <BadgeCheck className="h-3 w-3" />
                          Pick
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-muted-foreground">{source.description}</p>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="secondary">{f1TypeLabels[source.type]}</Badge>
                      <Badge variant="outline">{accessLabel(source.access)}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {source.coverage.map((item) => (
                        <span key={item} className="rounded-md border px-2 py-1 text-xs text-muted-foreground">
                          {item}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">{source.notes}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild size="sm">
                        <a href={source.url} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-4 w-4" />
                          Open source
                        </a>
                      </Button>
                      <Button asChild size="sm" variant="outline">
                        <a href={source.officialUrl} target="_blank" rel="noreferrer">
                          Official info
                        </a>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Activity className="h-5 w-5 text-primary" />
                  Best starting point
                </CardTitle>
                <CardDescription>{primarySource.regionLabel}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="font-semibold">{primarySource.name}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{primarySource.description}</p>
                </div>
                <Button asChild className="w-full">
                  <a href={primarySource.url} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" />
                    Watch on {primarySource.name}
                  </a>
                </Button>
              </CardContent>
            </Card>

            <div className="grid gap-4">
              <div className="rounded-lg border bg-muted/30 p-4">
                <div className="flex items-center gap-2 font-medium">
                  <CalendarDays className="h-4 w-4 text-primary" />
                  Race schedule
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  Use the official Formula 1 schedule and broadcaster directory for race-by-race local listings.
                </p>
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <a href="https://www.formula1.com/en/racing/2026" target="_blank" rel="noreferrer">
                    Open F1 schedule
                  </a>
                </Button>
              </div>

              <div className="rounded-lg border bg-muted/30 p-4">
                <div className="flex items-center gap-2 font-medium">
                  <SearchCheck className="h-4 w-4 text-primary" />
                  Source rule
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  This page links to official providers only. It does not expose M3U links or restream race video.
                </p>
              </div>
            </div>
          </aside>
        </section>
      </main>
    </div>
  );
}
