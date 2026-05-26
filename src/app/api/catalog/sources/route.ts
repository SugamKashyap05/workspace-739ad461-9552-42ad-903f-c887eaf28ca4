import { NextRequest, NextResponse } from 'next/server';
import { getCatalogFilterOptions, getFreeCatalogSources } from '@/lib/free-catalog/catalog';

export async function GET(req: NextRequest) {
  const region = req.nextUrl.searchParams.get('region') || 'all';
  const sources = [...getFreeCatalogSources()].sort((a, b) => {
    const aMatches = region === 'all' || a.regions.includes(region as any) || a.regions.includes('GLOBAL');
    const bMatches = region === 'all' || b.regions.includes(region as any) || b.regions.includes('GLOBAL');

    if (aMatches !== bMatches) {
      return aMatches ? -1 : 1;
    }

    return a.name.localeCompare(b.name);
  });

  return NextResponse.json({
    sources,
    summary: {
      totalSources: sources.length,
      contentTypes: getCatalogFilterOptions().kinds,
      regions: getCatalogFilterOptions().regions,
      playbackModes: getCatalogFilterOptions().playbackModes,
    },
  });
}
