import type { WeatherConditions } from './flightPhysics';
import type { PitStop } from './flightRouter';

export interface OfflineRouteCacheBundle {
  cachedAtIso: string;
  aircraftId: string;
  origin: [number, number];
  destination: [number, number];
  destinationStop: PitStop | null;
  waypoints: [number, number][];
  manualPitStops: PitStop[];
  airports: PitStop[];
  weather: WeatherConditions;
  terrainElevationFt: number;
  airspaceGeoJson: GeoJSON.FeatureCollection | null;
  tfrGeoJson: GeoJSON.FeatureCollection | null;
}

const OFFLINE_CACHE_KEY = 'flapmaps_offline_corridor_v1';
const HIDDEN_PINS_KEY = 'flapmaps_hidden_pins_v1';
const DEVICE_ID_KEY = 'flapmaps_device_id_v1';
const TERMS_RECORD_KEY = 'flapmaps_terms_acceptance_v2';

export interface TermsAcceptanceRecord {
  version: string;
  acceptedAtIso: string;
  deviceId: string;
}

export const CURRENT_TERMS_VERSION = 'v2.2-2027-01';

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 6) return existing;
    const generated = `fm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `fm-temp-${Date.now().toString(36)}`;
  }
}

export function loadTermsAcceptance(): TermsAcceptanceRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TERMS_RECORD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TermsAcceptanceRecord;
    if (parsed && parsed.version === CURRENT_TERMS_VERSION && parsed.acceptedAtIso) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTermsAcceptance(record: TermsAcceptanceRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TERMS_RECORD_KEY, JSON.stringify(record));
    window.localStorage.setItem('flapmaps_legal', '1');
  } catch {
    // Ignore storage error
  }
}

export function loadHiddenPinIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HIDDEN_PINS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function addHiddenPinId(pinId: string): string[] {
  const existing = loadHiddenPinIds();
  const next = existing.includes(pinId) ? existing : [...existing, pinId];
  try {
    window.localStorage.setItem(HIDDEN_PINS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}

export function saveOfflineRouteCache(bundle: OfflineRouteCacheBundle): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const safeBundle: OfflineRouteCacheBundle = {
      ...bundle,
      airspaceGeoJson:
        bundle.airspaceGeoJson && bundle.airspaceGeoJson.features.length > 80
          ? {
              type: 'FeatureCollection',
              features: bundle.airspaceGeoJson.features.slice(0, 80),
            }
          : bundle.airspaceGeoJson,
    };
    window.localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(safeBundle));
    return true;
  } catch {
    try {
      window.localStorage.setItem(
        OFFLINE_CACHE_KEY,
        JSON.stringify({ ...bundle, airspaceGeoJson: null, tfrGeoJson: null })
      );
      return true;
    } catch {
      return false;
    }
  }
}

export function loadOfflineRouteCache(): OfflineRouteCacheBundle | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineRouteCacheBundle;
    return parsed && Array.isArray(parsed.waypoints) ? parsed : null;
  } catch {
    return null;
  }
}

export function formatCacheAgeLabel(cachedAtIso: string): string {
  const ms = Date.now() - new Date(cachedAtIso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'JUST NOW';
  const mins = Math.round(ms / 60000);
  if (mins < 1) return 'JUST NOW';
  if (mins < 60) return `${mins}M AGO`;
  const hrs = Math.round(mins / 60);
  return `${hrs}H AGO`;
}

export function clearAllLocalFlapMapsData(): number {
  if (typeof window === 'undefined') return 0;
  let removed = 0;
  try {
    Object.keys(window.localStorage).forEach((key) => {
      if (key.startsWith('flapmaps_')) {
        window.localStorage.removeItem(key);
        removed += 1;
      }
    });
  } catch {
    // Ignore storage error
  }
  if ('caches' in window) {
    window.caches.delete(VFR_TILE_CACHE_NAME).catch(() => {});
  }
  return removed;
}


export const VFR_TILE_CACHE_NAME = 'flapmaps-vfr-tiles-v1';
const VFR_TILE_PACK_META_KEY = 'flapmaps_vfr_tile_pack_meta_v1';
const FAA_SECTIONAL_TILE_BASE =
  'https://tiles.arcgis.com/tiles/ssFJjBXIUyZDrSYZ/arcgis/rest/services/VFR_Sectional/MapServer/tile';

export interface FaaChartCycleInfo {
  effectiveIso: string;
  expiresIso: string;
  effectiveLabel: string;
  expiresLabel: string;
  daysRemaining: number;
  isExpiringSoon: boolean;
}

export interface OfflineVfrTilePackMeta {
  downloadedAtIso: string;
  cycleEffectiveIso: string;
  cycleExpiresIso: string;
  tileCount: number;
  approxMb: number;
}

/**
 * Computes the current official FAA 56-day VFR Sectional chart cycle.
 * Anchored directly to the published FAA edition effective December 24, 2026 (next: Feb 18, 2027).
 */
export function getCurrentFaaChartCycle(nowMs = Date.now()): FaaChartCycleInfo {
  const ANCHOR_MS = Date.UTC(2026, 11, 24, 9, 1, 0); // Dec 24, 2026 09:01Z
  const CYCLE_MS = 56 * 86400 * 1000;
  const cycleIndex = Math.floor((nowMs - ANCHOR_MS) / CYCLE_MS);
  const effMs = ANCHOR_MS + cycleIndex * CYCLE_MS;
  const expMs = effMs + CYCLE_MS;
  const daysRemaining = Math.max(0, Math.ceil((expMs - nowMs) / (86400 * 1000)));

  const fmt = (ms: number) =>
    new Date(ms).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });

  return {
    effectiveIso: new Date(effMs).toISOString(),
    expiresIso: new Date(expMs).toISOString(),
    effectiveLabel: fmt(effMs),
    expiresLabel: fmt(expMs),
    daysRemaining,
    isExpiringSoon: daysRemaining <= 5,
  };
}

export function loadOfflineVfrTilePackMeta(): OfflineVfrTilePackMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(VFR_TILE_PACK_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineVfrTilePackMeta;
    return parsed && typeof parsed.tileCount === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

export function isOfflineVfrTilePackExpired(
  meta: OfflineVfrTilePackMeta | null,
  nowMs = Date.now()
): boolean {
  if (!meta?.cycleExpiresIso) return false;
  const expMs = new Date(meta.cycleExpiresIso).getTime();
  return Number.isFinite(expMs) && nowMs >= expMs;
}

function latLonToTileXY(lat: number, lon: number, zoom: number): [number, number] {
  const latRad = (lat * Math.PI) / 180;
  const n = 2 ** zoom;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return [Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, y))];
}

/**
 * Downloads official FAA VFR Sectional raster tiles (zooms 8-12) along the planned flight corridor
 * into the browser's on-device Cache Storage API (hundreds of MB capacity, never clogs 5 MB localStorage).
 */
export async function downloadCorridorVfrSectionalTiles(
  waypoints: [number, number][],
  onProgress?: (done: number, total: number) => void
): Promise<OfflineVfrTilePackMeta | null> {
  if (typeof window === 'undefined' || !('caches' in window) || waypoints.length === 0) {
    return null;
  }

  const urls = new Set<string>();
  const addPointTiles = (lat: number, lon: number, zoom: number, pad: number) => {
    const [cx, cy] = latLonToTileXY(lat, lon, zoom);
    const maxIdx = 2 ** zoom - 1;
    for (let dx = -pad; dx <= pad; dx++) {
      for (let dy = -pad; dy <= pad; dy++) {
        const tx = Math.max(0, Math.min(maxIdx, cx + dx));
        const ty = Math.max(0, Math.min(maxIdx, cy + dy));
        urls.add(`${FAA_SECTIONAL_TILE_BASE}/${zoom}/${ty}/${tx}`);
      }
    }
  };

  // Sample route points across zooms 8, 9, 10, 11 plus zoom 12 around endpoints
  const step = Math.max(1, Math.floor(waypoints.length / 18));
  waypoints.forEach(([lat, lon], idx) => {
    const isEndpoint = idx === 0 || idx === waypoints.length - 1;
    if (!isEndpoint && idx % step !== 0) return;
    addPointTiles(lat, lon, 8, 1);
    addPointTiles(lat, lon, 9, 1);
    addPointTiles(lat, lon, 10, 1);
    addPointTiles(lat, lon, 11, isEndpoint ? 1 : 0);
    if (isEndpoint) {
      addPointTiles(lat, lon, 12, 1);
    }
  });

  // Cap single corridor batch at 240 tiles (~12-20 MB on-device) for fast mobile downloads
  const tileList = Array.from(urls).slice(0, 240);
  if (tileList.length === 0) return null;

  try {
    const cache = await window.caches.open(VFR_TILE_CACHE_NAME);
    let completed = 0;
    let saved = 0;
    const concurrency = 6;

    for (let i = 0; i < tileList.length; i += concurrency) {
      const batch = tileList.slice(i, i + concurrency);
      await Promise.all(
        batch.map(async (tileUrl) => {
          try {
            const existing = await cache.match(tileUrl);
            if (existing) {
              saved += 1;
            } else {
              const resp = await fetch(tileUrl, { mode: 'cors' });
              if (resp.ok) {
                await cache.put(tileUrl, resp.clone());
                saved += 1;
              }
            }
          } catch {
            // Skip individual tile failure without aborting pack
          } finally {
            completed += 1;
            onProgress?.(completed, tileList.length);
          }
        })
      );
    }

    const cycle = getCurrentFaaChartCycle();
    const meta: OfflineVfrTilePackMeta = {
      downloadedAtIso: new Date().toISOString(),
      cycleEffectiveIso: cycle.effectiveIso,
      cycleExpiresIso: cycle.expiresIso,
      tileCount: saved,
      approxMb: Math.max(0.5, Math.round((saved * 65) / 1024 * 10) / 10),
    };
    try {
      window.localStorage.setItem(VFR_TILE_PACK_META_KEY, JSON.stringify(meta));
    } catch {
      // Ignore metadata write error
    }
    return meta;
  } catch {
    return null;
  }
}

export async function clearOfflineVfrTilePack(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(VFR_TILE_PACK_META_KEY);
    if ('caches' in window) {
      await window.caches.delete(VFR_TILE_CACHE_NAME);
    }
  } catch {
    // Ignore cache clear failure
  }
}
