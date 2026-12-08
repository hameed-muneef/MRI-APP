import { sortNearestFirst } from '../../lib/geo';
import { buildGridIndex, rankCountriesByCoordinates, searchGridIndex, type GridIndex } from './grid-index';
import type { WorkerRequest, WorkerResponse } from './mosques.worker';
import type { CountryMeta, FindNearbyResult, MosqueMeta, MosqueTuple, NearbyMosque } from './types';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type WorkerRequestPayload = DistributiveOmit<WorkerRequest, 'id'>;

const MAX_CACHED_COUNTRIES = 3;
/**
 * Maximum geographic span (degrees) for an overlapping bounding box to be considered
 * a true local neighbor rather than a transcontinental overseas-territory bbox (e.g. FR).
 */
const MAX_OVERLAP_BBOX_SPAN_DEG = 25;
const MAX_OVERLAP_CENTER_DIST_METERS = 1_200_000;

function bboxSpanDeg(bbox: readonly [number, number, number, number]): number {
  const [minLat, minLon, maxLat, maxLon] = bbox;
  return Math.max(Math.abs(maxLat - minLat), Math.abs(maxLon - minLon));
}

function shouldMergeNeighborCountry(
  candidate: { country: CountryMeta; edgeDistMeters: number; centerDistMeters: number },
  radiusMeters: number,
): boolean {
  if (candidate.edgeDistMeters > radiusMeters) return false;
  // Directly adjacent to this country's border (within search radius)
  if (candidate.edgeDistMeters > 0) return true;
  // Overlapping bounding box: only merge genuine regional neighbors, never distant overseas bboxes
  return (
    candidate.centerDistMeters <= MAX_OVERLAP_CENTER_DIST_METERS &&
    bboxSpanDeg(candidate.country.bbox) <= MAX_OVERLAP_BBOX_SPAN_DEG
  );
}

function mergeMosqueLists(lists: readonly (readonly NearbyMosque[])[], limit: number): NearbyMosque[] {
  const byId = new Map<string, NearbyMosque>();
  for (const list of lists) {
    for (const mosque of list) {
      const existing = byId.get(mosque.id);
      if (!existing || mosque.distanceMeters < existing.distanceMeters) {
        byId.set(mosque.id, mosque);
      }
    }
  }
  return sortNearestFirst(Array.from(byId.values())).slice(0, limit);
}

export interface MosqueProvider {
  getMeta(): Promise<MosqueMeta>;
  findNearby(
    lat: number,
    lng: number,
    radiusMeters: number,
    limit: number,
    countryOverride?: string,
  ): Promise<FindNearbyResult>;
  dispose(): void;
}

export class LocalFileProvider implements MosqueProvider {
  private readonly basePath: string;
  private metaPromise: Promise<MosqueMeta> | null = null;
  private worker: Worker | null = null;
  private workerDisabled = false;
  // خطأ عابر في الـ Worker (مثل خطأ تحميل لمرة واحدة) لا يعطّله للأبد: نعيد المحاولة بعدد محدود قبل الاستسلام
  private workerFailures = 0;
  private static readonly MAX_WORKER_FAILURES = 2;
  private nextReqId = 1;
  private pending = new Map<number, { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void }>();

  // Bounded LRU main-thread cache (used when Worker API is unavailable or on fallback)
  private fallbackCache = new Map<string, GridIndex>();

  constructor(basePath = '/data') {
    this.basePath = basePath.replace(/\/$/, '');
  }

  async getMeta(): Promise<MosqueMeta> {
    if (!this.metaPromise) {
      this.metaPromise = fetch(`${this.basePath}/meta.json`).then(async (res) => {
        if (!res.ok) throw new Error(`فشل تحميل بيانات المساجد (${res.status})`);
        return (await res.json()) as MosqueMeta;
      }).catch((err: unknown) => {
        this.metaPromise = null;
        throw err;
      });
    }
    return this.metaPromise;
  }

  private getWorker(): Worker | null {
    if (this.workerDisabled || typeof Worker === 'undefined') return null;
    if (!this.worker) {
      try {
        this.worker = new Worker(new URL('./mosques.worker.ts', import.meta.url), { type: 'module' });
        this.worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
          const entry = this.pending.get(event.data.id);
          if (!entry) return;
          this.pending.delete(event.data.id);
          entry.resolve(event.data);
        });
        this.worker.addEventListener('error', () => {
          this.workerFailures += 1;
          // بعد تكرار الفشل نتوقف عن إنشاء Workers جديدة ونتحول للمسار على الخيط الرئيسي
          this.workerDisabled = this.workerFailures >= LocalFileProvider.MAX_WORKER_FAILURES;
          for (const entry of this.pending.values()) {
            entry.reject(new Error('worker-unavailable'));
          }
          this.pending.clear();
          this.worker?.terminate();
          this.worker = null;
        });
      } catch {
        this.workerDisabled = true;
        this.worker = null;
      }
    }
    return this.worker;
  }

  private runInWorker(req: WorkerRequestPayload): Promise<WorkerResponse> {
    const worker = this.getWorker();
    if (!worker) {
      return Promise.reject(new Error('worker-unavailable'));
    }
    const id = this.nextReqId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ ...req, id } as WorkerRequest);
    });
  }

  private async runOnMainThread(
    countryCode: string,
    fileUrl: string,
    lat: number,
    lng: number,
    radiusMeters: number,
    limit: number,
  ): Promise<{
    mosques: FindNearbyResult['mosques'];
    widenedBeyondRadius: boolean;
    totalWithinRadius: number;
    farthestMeters: number;
    parseMs: number;
    searchMs: number;
  }> {
    let parseMs = 0;
    let index = this.fallbackCache.get(countryCode);
    if (index) {
      // Refresh LRU position
      this.fallbackCache.delete(countryCode);
      this.fallbackCache.set(countryCode, index);
    } else {
      const res = await fetch(fileUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const t0 = performance.now();
      const tuples = JSON.parse(text) as MosqueTuple[];
      index = buildGridIndex(tuples);
      parseMs = Math.round((performance.now() - t0) * 10) / 10;
      if (this.fallbackCache.size >= MAX_CACHED_COUNTRIES) {
        const oldestKey = this.fallbackCache.keys().next().value;
        if (oldestKey !== undefined) this.fallbackCache.delete(oldestKey);
      }
      this.fallbackCache.set(countryCode, index);
    }

    const t1 = performance.now();
    const { items, widenedBeyondRadius, totalWithinRadius, farthestMeters } = searchGridIndex(
      index,
      lat,
      lng,
      radiusMeters,
      limit,
    );
    const searchMs = Math.round((performance.now() - t1) * 10) / 10;
    return { mosques: items, widenedBeyondRadius, totalWithinRadius, farthestMeters, parseMs, searchMs };
  }

  private async queryCountry(
    countryCode: string,
    countryNameAr: string,
    fileUrl: string,
    lat: number,
    lng: number,
    radiusMeters: number,
    limit: number,
  ): Promise<FindNearbyResult> {
    try {
      const reply = await this.runInWorker({
        type: 'findNearby',
        countryCode,
        fileUrl,
        lat,
        lng,
        radiusMeters,
        limit,
      });
      if (!reply.ok) {
        throw new Error(reply.error);
      }
      return {
        mosques: sortNearestFirst(reply.mosques),
        countryCode,
        countryNameAr,
        outsideCoveredRegion: false,
        widenedBeyondRadius: reply.widenedBeyondRadius,
        totalWithinRadius: reply.totalWithinRadius,
        farthestMeters: reply.farthestMeters,
        parseMs: reply.parseMs,
        searchMs: reply.searchMs,
      };
    } catch (err) {
      if (err instanceof Error && err.message === 'worker-unavailable') {
        const res = await this.runOnMainThread(countryCode, fileUrl, lat, lng, radiusMeters, limit);
        return {
          ...res,
          mosques: sortNearestFirst(res.mosques),
          countryCode,
          countryNameAr,
          outsideCoveredRegion: false,
        };
      }
      throw err;
    }
  }

  async findNearby(
    lat: number,
    lng: number,
    radiusMeters: number,
    limit: number,
    countryOverride?: string,
  ): Promise<FindNearbyResult> {
    const meta = await this.getMeta();
    const candidates = countryOverride
      ? (() => {
          const explicit = meta.countries[countryOverride.toUpperCase()];
          return explicit ? [{ country: explicit, edgeDistMeters: 0, centerDistMeters: 0 }] : [];
        })()
      : rankCountriesByCoordinates(meta, lat, lng);

    if (!candidates.length) {
      return {
        mosques: [],
        countryCode: '',
        countryNameAr: '',
        outsideCoveredRegion: true,
        widenedBeyondRadius: false,
        totalWithinRadius: 0,
        farthestMeters: 0,
        parseMs: 0,
        searchMs: 0,
      };
    }

    const primary = candidates[0].country;
    const primaryResult = await this.queryCountry(
      primary.code,
      primary.nameAr,
      `${this.basePath}/${primary.file}`,
      lat,
      lng,
      radiusMeters,
      limit,
    );

    if (countryOverride) {
      return primaryResult;
    }

    // Check genuine border/overlapping neighbors whose bounding box intersects the search radius
    // (or fallback neighbors up to 15 km if primary returned 0 mosques).
    const secondaryCandidates = candidates.slice(1, 4).filter((c) => {
      if (shouldMergeNeighborCountry(c, radiusMeters)) return true;
      return primaryResult.mosques.length === 0 && c.edgeDistMeters <= Math.max(radiusMeters, 15_000);
    });

    if (secondaryCandidates.length === 0) {
      return primaryResult;
    }

    const allLists: NearbyMosque[][] = [primaryResult.mosques];
    let totalParseMs = primaryResult.parseMs;
    let totalSearchMs = primaryResult.searchMs;
    let bestCountryCode = primaryResult.countryCode;
    let bestCountryNameAr = primaryResult.countryNameAr;
    let bestClosestDist = primaryResult.mosques[0]?.distanceMeters ?? Infinity;
    let totalWithinRadius = primaryResult.totalWithinRadius;
    let farthestMeters = primaryResult.farthestMeters;

    for (const candidate of secondaryCandidates.slice(0, 2)) {
      const alt = candidate.country;
      try {
        const altResult = await this.queryCountry(
          alt.code,
          alt.nameAr,
          `${this.basePath}/${alt.file}`,
          lat,
          lng,
          radiusMeters,
          limit,
        );
        totalParseMs += altResult.parseMs;
        totalSearchMs += altResult.searchMs;
        if (altResult.mosques.length > 0) {
          allLists.push(altResult.mosques);
          totalWithinRadius += altResult.totalWithinRadius;
          farthestMeters = Math.max(farthestMeters, altResult.farthestMeters);
          if (altResult.mosques[0].distanceMeters < bestClosestDist) {
            bestClosestDist = altResult.mosques[0].distanceMeters;
            bestCountryCode = altResult.countryCode;
            bestCountryNameAr = altResult.countryNameAr;
          }
        }
      } catch {
        /* ignore single-neighbor load failure so primary results still display */
      }
    }

    return {
      mosques: mergeMosqueLists(allLists, limit),
      countryCode: bestCountryCode,
      countryNameAr: bestCountryNameAr,
      outsideCoveredRegion: false,
      widenedBeyondRadius: primaryResult.widenedBeyondRadius,
      totalWithinRadius,
      farthestMeters,
      parseMs: Math.round(totalParseMs * 10) / 10,
      searchMs: Math.round(totalSearchMs * 10) / 10,
    };
  }

  dispose(): void {
    for (const entry of this.pending.values()) {
      entry.reject(new Error('disposed'));
    }
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.fallbackCache.clear();
  }
}
