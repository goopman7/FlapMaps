import type { WeatherConditions } from './flightPhysics';
import type { PitStop } from './flightRouter';

export type FeedVerificationStatus = 'VERIFIED_LIVE' | 'CACHED_OFFLINE' | 'UNVERIFIED_OFFLINE';

export interface LiveWeatherTerrainResult {
  weather: WeatherConditions;
  terrainElevationFt: number;
  fetchedAtIso: string;
  source: string;
}

export interface LiveAirspaceTfrResult {
  airspace: GeoJSON.FeatureCollection | null;
  tfrs: GeoJSON.FeatureCollection | null;
  status: FeedVerificationStatus;
  statusNote: string;
  fetchedAtIso: string;
}

/**
 * Round GeoJSON coordinates to 5 decimal places (~1.1m accuracy) and drop bulky unused properties
 * to improve MapLibre WebGL upload speed and shrink offline cache footprint.
 */
function roundCoordsDeep(coords: unknown): unknown {
  if (Array.isArray(coords)) {
    if (coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      return [Math.round(coords[0] * 1e5) / 1e5, Math.round(coords[1] * 1e5) / 1e5];
    }
    return coords.map(roundCoordsDeep);
  }
  return coords;
}

export function optimizeGeoJsonCollection(
  fc: GeoJSON.FeatureCollection | null
): GeoJSON.FeatureCollection | null {
  if (!fc || !Array.isArray(fc.features)) return null;
  return {
    type: 'FeatureCollection',
    features: fc.features
      .filter((f) => f && f.geometry)
      .map((f) => {
        const props = (f.properties ?? {}) as Record<string, unknown>;
        const keptProps: Record<string, unknown> = {};
        for (const k of [
          'id',
          'NAME',
          'name',
          'CLASS',
          'class',
          'NOTAM',
          'notam_id',
          'TYPE',
          'type',
          'LOWER_VAL',
          'UPPER_VAL',
          'floorFt',
          'ceilingFt',
          'DESCRIPTION',
          'description',
        ]) {
          if (props[k] !== undefined && props[k] !== null && props[k] !== '') {
            keptProps[k] = props[k];
          }
        }
        const geom = f.geometry as GeoJSON.Geometry;
        const optimizedGeom =
          'coordinates' in geom
            ? ({ ...geom, coordinates: roundCoordsDeep(geom.coordinates) } as GeoJSON.Geometry)
            : geom;
        return {
          type: 'Feature' as const,
          properties: keptProps,
          geometry: optimizedGeom,
        };
      }),
  };
}

/**
 * Lightweight WMM2025/2026 magnetic declination approximation (degrees).
 * Convention: Positive = East (subtract from True), Negative = West (add to True).
 */
export function getMagneticDeclinationDeg(lat: number, lon: number): number {
  if (lat >= 22 && lat <= 52 && lon >= -128 && lon <= -64) {
    const x1 = (lat - 38.0) / 10.0;
    const x2 = (lon + 95.0) / 10.0;
    const deg =
      0.9416 +
      0.1708 * x1 -
      5.8011 * x2 +
      0.7123 * x1 * x1 -
      0.1301 * x1 * x2 -
      0.3359 * x2 * x2;
    return Number(Math.max(-22, Math.min(22, deg)).toFixed(1));
  }
  const poleLat = (80.8 * Math.PI) / 180;
  const poleLon = (-72.8 * Math.PI) / 180;
  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180;
  const dLon = poleLon - lonRad;
  const y = Math.sin(dLon) * Math.cos(poleLat);
  const x =
    Math.cos(latRad) * Math.sin(poleLat) - Math.sin(latRad) * Math.cos(poleLat) * Math.cos(dLon);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return Number(Math.max(-30, Math.min(30, deg)).toFixed(1));
}

export function trueToMagneticDeg(trueDeg: number, lat: number, lon: number): number {
  const dec = getMagneticDeclinationDeg(lat, lon);
  return Math.round((((trueDeg - dec) % 360) + 360) % 360);
}

export function formatMagneticVariation(lat: number, lon: number): string {
  const dec = getMagneticDeclinationDeg(lat, lon);
  const abs = Math.abs(dec).toFixed(0);
  if (Math.abs(dec) < 0.5) return '0° VAR';
  return `${abs}°${dec < 0 ? 'W' : 'E'}`;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 5500): Promise<unknown> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    window.clearTimeout(id);
  }
}

export async function fetchLiveWeatherAndTerrain(
  lat: number,
  lon: number
): Promise<LiveWeatherTerrainResult | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&current=temperature_2m,dew_point_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility` +
      `&wind_speed_unit=kn&timezone=auto`;

    const json = (await fetchJsonWithTimeout(url, 5500)) as {
      elevation?: number;
      current?: {
        temperature_2m?: number;
        dew_point_2m?: number;
        wind_speed_10m?: number;
        wind_direction_10m?: number;
        wind_gusts_10m?: number;
        visibility?: number;
      };
    };

    const cur = json?.current;
    if (!cur) return null;

    const terrainElevationFt = Math.max(0, Math.round((json.elevation ?? 300) * 3.28084));
    const visMeters = typeof cur.visibility === 'number' ? cur.visibility : 16093;
    const visibilitySm = Math.max(1, Math.min(15, Math.round(visMeters / 1609.34)));

    const weather: WeatherConditions = {
      tempC: Math.round(cur.temperature_2m ?? 18),
      dewpointC: Math.round(cur.dew_point_2m ?? 10),
      fieldElevationFt: terrainElevationFt,
      windSpeedKts: Math.max(0, Math.round(cur.wind_speed_10m ?? 6)),
      windGustKts: Math.max(
        Math.round(cur.wind_speed_10m ?? 6),
        Math.round(cur.wind_gusts_10m ?? cur.wind_speed_10m ?? 8)
      ),
      windDirectionDeg: Math.round((((cur.wind_direction_10m ?? 270) % 360) + 360) % 360),
      visibilitySm,
    };

    return {
      weather,
      terrainElevationFt,
      fetchedAtIso: new Date().toISOString(),
      source: 'Open-Meteo Live Weather & Terrain',
    };
  } catch {
    return null;
  }
}

export async function fetchLiveAirspaceAndTfrs(
  lat: number,
  lon: number
): Promise<LiveAirspaceTfrResult> {
  const nowIso = new Date().toISOString();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      airspace: null,
      tfrs: null,
      status: 'UNVERIFIED_OFFLINE',
      statusNote: 'Offline — live FAA airspace & TFR feeds unavailable. Check official NOTAMs.',
      fetchedAtIso: nowIso,
    };
  }

  const bbox = `minLon=${(lon - 1.5).toFixed(3)}&minLat=${(lat - 1.5).toFixed(3)}&maxLon=${(
    lon + 1.5
  ).toFixed(3)}&maxLat=${(lat + 1.5).toFixed(3)}`;

  let airspace: GeoJSON.FeatureCollection | null = null;
  let tfrs: GeoJSON.FeatureCollection | null = null;
  let airspaceOk = false;
  let tfrOk = false;

  const [airRes, tfrRes] = await Promise.allSettled([
    fetchJsonWithTimeout(`/api/flight-data?type=airspace&${bbox}`, 5500),
    fetchJsonWithTimeout(`/api/flight-data?type=tfr&${bbox}`, 5500),
  ]);

  if (airRes.status === 'fulfilled') {
    const payload = airRes.value as { data?: GeoJSON.FeatureCollection };
    if (payload?.data && Array.isArray(payload.data.features)) {
      airspace = optimizeGeoJsonCollection(payload.data);
      airspaceOk = (airspace?.features.length ?? 0) > 0;
    }
  }

  if (tfrRes.status === 'fulfilled') {
    const payload = tfrRes.value as { data?: GeoJSON.FeatureCollection };
    if (payload?.data && Array.isArray(payload.data.features)) {
      tfrs = optimizeGeoJsonCollection(payload.data);
      tfrOk = true;
    }
  }

  if (airspaceOk && tfrOk) {
    return {
      airspace,
      tfrs,
      status: 'VERIFIED_LIVE',
      statusNote: 'Live FAA airspace & TFR proxy connected — still verify official FDC NOTAMs.',
      fetchedAtIso: nowIso,
    };
  }

  return {
    airspace,
    tfrs,
    status: 'UNVERIFIED_OFFLINE',
    statusNote: airspaceOk
      ? 'Airspace loaded, but live FAA TFR feed unverified — check 1800wxbrief.com / tfr.faa.gov before flight.'
      : 'Live FAA airspace & TFR feeds unverified/unavailable — do NOT treat map as all clear.',
    fetchedAtIso: nowIso,
  };
}

/**
 * Nationwide airfield discovery via OpenStreetMap Overpass.
 * SAFETY GUARD: Never assumes OSM fields are free, public, or ultralight-legal;
 * strictly excludes private/military/closed fields and tags all results as 'osm_unverified'.
 */
export async function fetchNearbyAirportsNationwide(
  lat: number,
  lon: number,
  radiusMiles = 45
): Promise<PitStop[]> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];
  const radiusMeters = Math.round(radiusMiles * 1609.34);

  const query = `[out:json][timeout:6];(node["aeroway"="aerodrome"](around:${radiusMeters},${lat.toFixed(
    4
  )},${lon.toFixed(4)});way["aeroway"="aerodrome"](around:${radiusMeters},${lat.toFixed(
    4
  )},${lon.toFixed(4)}););out center 25;`;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 6000);
    const resp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!resp.ok) return [];

    const json = (await resp.json()) as {
      elements?: Array<{
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };

    const stops: PitStop[] = [];
    const seen = new Set<string>();

    for (const el of json.elements ?? []) {
      const tags = el.tags ?? {};
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (typeof elLat !== 'number' || typeof elLon !== 'number') continue;

      const access = (tags.access ?? '').toLowerCase();
      const aerodrome = (tags.aerodrome ?? '').toLowerCase();
      const aerodromeType = (tags['aerodrome:type'] ?? '').toLowerCase();
      const military = (tags.military ?? '').toLowerCase();
      const abandoned = Boolean(tags.abandoned || tags.disused || tags['disused:aeroway']);

      if (
        abandoned ||
        access === 'private' ||
        access === 'no' ||
        aerodrome === 'private' ||
        aerodromeType.includes('private') ||
        aerodromeType.includes('military') ||
        military.length > 0
      ) {
        continue;
      }

      const rawCode = (tags.icao || tags.faa || tags.ref || tags.iata || '').trim().toUpperCase();
      const name = (tags.name || '').trim();
      if (!name && !rawCode) continue;

      // Require an official ICAO/FAA/ref code OR explicit public access tag to avoid random private farm strips
      const explicitlyPublic =
        access === 'yes' ||
        access === 'public' ||
        aerodrome === 'public' ||
        aerodromeType.includes('public') ||
        aerodromeType.includes('regional') ||
        aerodromeType.includes('international');

      if (!rawCode && !explicitlyPublic) continue;

      const code = rawCode || `OSM${String(el.id).slice(-3)}`;
      if (seen.has(code)) continue;
      seen.add(code);

      const isHeliport =
        aerodrome === 'heliport' || aerodromeType.includes('heli') || name.toLowerCase().includes('heliport');
      const isInternationalOrTowered =
        aerodrome === 'international' || aerodromeType.includes('international');

      const surfaceTag = (tags.surface ?? '').toLowerCase();
      const isGrass =
        surfaceTag.includes('grass') || surfaceTag.includes('turf') || surfaceTag.includes('unpaved');
      const surface: PitStop['surface'] = isHeliport
        ? 'Helipad / Turf'
        : isGrass
        ? 'Turf / Grass'
        : 'Paved';

      const elevMeters = Number(tags.ele);
      const elevationFt = Number.isFinite(elevMeters) ? Math.round(elevMeters * 3.28084) : 1000;

      stops.push({
        code,
        name: name || `${code} Airfield`,
        lat: Number(elLat.toFixed(5)),
        lon: Number(elLon.toFixed(5)),
        fuelType: tags.fuel === 'yes' ? 'Verify fuel (Chart Supp)' : 'No fuel listed (Verify)',
        ctafFreq: tags.frequency || 'Verify CTAF / Chart Supp',
        elevationFt,
        runwayLengthFt: isHeliport ? 200 : isGrass ? 2200 : 3500,
        surface,
        suitableFor: isHeliport
          ? ['helicopter']
          : isInternationalOrTowered
          ? ['helicopter', 'trike', 'lsa']
          : ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
        isFreeLanding: false, // Never assume free landing on unverified OSM entries
        landingFeeNote: 'UNVERIFIED — Check FAA Chart & Permission',
        ultralightFriendly: !isHeliport && !isInternationalOrTowered,
        safetyScore: 5,
        dataSource: 'osm_unverified',
        notes:
          'Unverified OpenStreetMap airfield — confirm public access, CTAF, runway condition, & NOTAMs in official FAA Chart Supplement before landing.',
      });
    }

    return stops;
  } catch {
    return [];
  }
}
