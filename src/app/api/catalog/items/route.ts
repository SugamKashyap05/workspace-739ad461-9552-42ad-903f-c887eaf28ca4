import { NextRequest, NextResponse } from 'next/server';
import { getCatalogFilterOptions, getFreeCatalogItems } from '@/lib/free-catalog/catalog';
import { ContentKind, PlaybackMode, RegionCode } from '@/lib/free-catalog/types';

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const items = getFreeCatalogItems({
    kind: (searchParams.get('kind') || 'all') as ContentKind | 'all',
    source: searchParams.get('source') || 'all',
    region: (searchParams.get('region') || 'all') as RegionCode | 'all',
    language: searchParams.get('language') || 'all',
    genre: searchParams.get('genre') || 'all',
    playbackMode: (searchParams.get('playbackMode') || 'all') as PlaybackMode | 'all',
    q: searchParams.get('q') || '',
  });

  return NextResponse.json({
    items,
    total: items.length,
    filters: getCatalogFilterOptions(items),
  });
}
