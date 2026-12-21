import { buildGridIndex, searchGridIndex, type GridIndex } from './grid-index';
import type { MosqueTuple, NearbyMosque } from './types';

export type WorkerRequest =
  | {
      id: number;
      type: 'findNearby';
      countryCode: string;
      fileUrl: string;
      lat: number;
      lng: number;
      radiusMeters: number;
      limit: number;
    }
  | {
      id: number;
      type: 'dispose';
    };

export type WorkerResponse =
  | {
      id: number;
      ok: true;
      mosques: NearbyMosque[];
      widenedBeyondRadius: boolean;
      totalWithinRadius: number;
      farthestMeters: number;
      parseMs: number;
      searchMs: number;
    }
  | {
      id: number;
      ok: false;
      error: string;
    };

const MAX_CACHED_COUNTRIES = 3;
const indexCache = new Map<string, GridIndex>();

async function ensureCountryIndex(countryCode: string, fileUrl: string): Promise<{ index: GridIndex; parseMs: number }> {
  const existing = indexCache.get(countryCode);
  if (existing) {
    indexCache.delete(countryCode);
    indexCache.set(countryCode, existing);
    return { index: existing, parseMs: 0 };
  }

  const res = await fetch(fileUrl);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const text = await res.text();
  const t0 = performance.now();
  const tuples = JSON.parse(text) as MosqueTuple[];
  const index = buildGridIndex(tuples);
  const parseMs = Math.round((performance.now() - t0) * 10) / 10;

  if (indexCache.size >= MAX_CACHED_COUNTRIES) {
    const oldest = indexCache.keys().next().value;
    if (oldest !== undefined) indexCache.delete(oldest);
  }
  indexCache.set(countryCode, index);
  return { index, parseMs };
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'dispose') {
    indexCache.clear();
    const reply: WorkerResponse = {
      id: msg.id,
      ok: true,
      mosques: [],
      widenedBeyondRadius: false,
      totalWithinRadius: 0,
      farthestMeters: 0,
      parseMs: 0,
      searchMs: 0,
    };
    self.postMessage(reply);
    return;
  }

  try {
    const { index, parseMs } = await ensureCountryIndex(msg.countryCode, msg.fileUrl);
    const tSearch = performance.now();
    const { items, widenedBeyondRadius, totalWithinRadius, farthestMeters } = searchGridIndex(
      index,
      msg.lat,
      msg.lng,
      msg.radiusMeters,
      msg.limit,
    );
    const searchMs = Math.round((performance.now() - tSearch) * 10) / 10;

    const reply: WorkerResponse = {
      id: msg.id,
      ok: true,
      mosques: items,
      widenedBeyondRadius,
      totalWithinRadius,
      farthestMeters,
      parseMs,
      searchMs,
    };
    self.postMessage(reply);
  } catch (err) {
    const reply: WorkerResponse = {
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Worker failure',
    };
    self.postMessage(reply);
  }
});
