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

export const CURRENT_TERMS_VERSION = 'v2.1-2026-12';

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
  return removed;
}
