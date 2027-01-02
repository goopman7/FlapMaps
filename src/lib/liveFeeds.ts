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

export interface LiveMetarStation {
  icaoId: string;
  stationName: string;
  rawOb: string;
  flightCategory: 'VFR' | 'MVFR' | 'IFR' | 'LIFR' | 'UNKNOWN';
  tempC: number | null;
  dewpointC: number | null;
  windDirDeg: number | null;
  windSpeedKts: number | null;
  windGustKts: number | null;
  visibilitySm: number | null;
  altimeterInHg: number | null;
  ceilingFtAgl: number | null;
  reportTimeIso: string;
  distanceMi: number;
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
          'TYPE_CODE',
          'SOURCE_LAYER',
          'LOWER_CODE',
          'UPPER_CODE',
          'LOWER_UOM',
          'UPPER_UOM',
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
      `&hourly=wind_speed_80m,wind_direction_80m,wind_speed_120m,wind_direction_120m&forecast_hours=2` +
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
      hourly?: {
        wind_speed_80m?: number[];
        wind_direction_80m?: number[];
        wind_speed_120m?: number[];
        wind_direction_120m?: number[];
      };
    };

    const cur = json?.current;
    if (!cur) return null;

    const terrainElevationFt = Math.max(0, Math.round((json.elevation ?? 300) * 3.28084));
    const visMeters = typeof cur.visibility === 'number' ? cur.visibility : 16093;
    const visibilitySm = Math.max(1, Math.min(15, Math.round(visMeters / 1609.34)));

    const sfcSpd = Math.max(0, Math.round(cur.wind_speed_10m ?? 6));
    const sfcDir = Math.round((((cur.wind_direction_10m ?? 270) % 360) + 360) % 360);
    const w80Spd = json.hourly?.wind_speed_80m?.[0];
    const w80Dir = json.hourly?.wind_direction_80m?.[0];
    const w120Spd = json.hourly?.wind_speed_120m?.[0];
    const w120Dir = json.hourly?.wind_direction_120m?.[0];

    const weather: WeatherConditions = {
      tempC: Math.round(cur.temperature_2m ?? 18),
      dewpointC: Math.round(cur.dew_point_2m ?? 10),
      fieldElevationFt: terrainElevationFt,
      windSpeedKts: sfcSpd,
      windGustKts: Math.max(
        sfcSpd,
        Math.round(cur.wind_gusts_10m ?? cur.wind_speed_10m ?? 8)
      ),
      windDirectionDeg: sfcDir,
      visibilitySm,
      surfaceWindSpeedKts: sfcSpd,
      surfaceWindDirectionDeg: sfcDir,
      wind80mKts: typeof w80Spd === 'number' ? Math.max(0, Math.round(w80Spd)) : undefined,
      wind80mDirDeg:
        typeof w80Dir === 'number' ? Math.round(((w80Dir % 360) + 360) % 360) : undefined,
      wind120mKts: typeof w120Spd === 'number' ? Math.max(0, Math.round(w120Spd)) : undefined,
      wind120mDirDeg:
        typeof w120Dir === 'number' ? Math.round(((w120Dir % 360) + 360) % 360) : undefined,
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

  const filterVfrAirspace = (
    fc: GeoJSON.FeatureCollection | null
  ): GeoJSON.FeatureCollection | null => {
    if (!fc || !Array.isArray(fc.features)) return null;
    return {
      type: 'FeatureCollection',
      features: fc.features.filter((f) => {
        const cls = String((f.properties as Record<string, unknown> | null)?.CLASS ?? '').toUpperCase();
        // Exclude Class A (18,000 ft+ MSL) which covers the entire US and obscures VFR airspace
        return cls !== 'A';
      }),
    };
  };

  const [airRes, tfrRes] = await Promise.allSettled([
    fetchJsonWithTimeout(`/api/flight-data?type=airspace&${bbox}`, 12000),
    fetchJsonWithTimeout(`/api/flight-data?type=tfr&${bbox}`, 12000),
  ]);

  if (airRes.status === 'fulfilled') {
    const payload = airRes.value as { data?: GeoJSON.FeatureCollection };
    if (payload?.data && Array.isArray(payload.data.features)) {
      airspace = filterVfrAirspace(optimizeGeoJsonCollection(payload.data));
      airspaceOk = true;
    }
  }

  // Direct CORS fallback to FAA Public Domain Class Airspace ArcGIS FeatureServer if proxy hiccups
  if (!airspaceOk) {
    try {
      const params = new URLSearchParams({
        where: '1=1',
        geometry: `${(lon - 1.5).toFixed(3)},${(lat - 1.5).toFixed(3)},${(lon + 1.5).toFixed(3)},${(lat + 1.5).toFixed(3)}`,
        geometryType: 'esriGeometryEnvelope',
        inSR: '4326',
        spatialRel: 'esriSpatialRelIntersects',
        outFields: 'IDENT,NAME,CLASS,LOWER_VAL,LOWER_UOM,LOWER_CODE,UPPER_VAL,UPPER_UOM,UPPER_CODE',
        outSR: '4326',
        f: 'geojson',
      });
      const directAir = (await fetchJsonWithTimeout(
        `https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/Class_Airspace/FeatureServer/0/query?${params.toString()}`,
        10000
      )) as GeoJSON.FeatureCollection;
      if (directAir && Array.isArray(directAir.features)) {
        airspace = filterVfrAirspace(optimizeGeoJsonCollection(directAir));
        airspaceOk = true;
      }
    } catch {
      // keep airspaceOk = false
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
      : tfrOk
        ? 'TFR feed connected, but live FAA airspace feed unverified — check official FAA sectional charts.'
        : 'Live FAA airspace & TFR feeds unverified/unavailable — do NOT treat map as all clear.',
    fetchedAtIso: nowIso,
  };
}

/**
 * Fetch official nearest NOAA AviationWeather.gov METAR observation via our cached Vercel proxy.
 * Uses AviationWeather.gov bbox ordering: minLat,minLon,maxLat,maxLon.
 */
export async function fetchNearestLiveMetar(
  lat: number,
  lon: number
): Promise<LiveMetarStation | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  try {
    const minLat = (lat - 0.85).toFixed(3);
    const minLon = (lon - 0.95).toFixed(3);
    const maxLat = (lat + 0.85).toFixed(3);
    const maxLon = (lon + 0.95).toFixed(3);
    const bbox = `${minLat},${minLon},${maxLat},${maxLon}`;

    const payload = (await fetchJsonWithTimeout(
      `/api/flight-data?type=metar&bbox=${encodeURIComponent(bbox)}`,
      8500
    )) as { data?: Array<Record<string, unknown>> };

    const rows = Array.isArray(payload?.data) ? payload.data : [];
    if (rows.length === 0) return null;

    const distMi = (aLat: number, aLon: number, bLat: number, bLon: number): number => {
      const toRad = (d: number) => (d * Math.PI) / 180;
      const dLat = toRad(bLat - aLat);
      const dLon = toRad(bLon - aLon);
      const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
      return 2 * 3958.8 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    };

    let best: LiveMetarStation | null = null;

    for (const row of rows) {
      const rLat = Number(row.lat);
      const rLon = Number(row.lon);
      if (!Number.isFinite(rLat) || !Number.isFinite(rLon)) continue;
      const d = distMi(lat, lon, rLat, rLon);
      if (best && d >= best.distanceMi) continue;

      const rawOb = String(row.rawOb ?? '').trim();
      const icaoId = String(row.icaoId ?? '').trim().toUpperCase();
      if (!icaoId || !rawOb) continue;

      const rawCat = String(row.fltCat ?? '').toUpperCase();
      const flightCategory: LiveMetarStation['flightCategory'] =
        rawCat === 'VFR' || rawCat === 'MVFR' || rawCat === 'IFR' || rawCat === 'LIFR'
          ? rawCat
          : 'UNKNOWN';

      // Parse lowest BKN/OVC/VV cloud layer as official ceiling (feet AGL)
      let ceilingFtAgl: number | null = null;
      if (Array.isArray(row.clouds)) {
        for (const c of row.clouds as Array<{ cover?: string; base?: number }>) {
          const cov = String(c?.cover ?? '').toUpperCase();
          if ((cov === 'BKN' || cov === 'OVC' || cov === 'VV') && typeof c?.base === 'number') {
            if (ceilingFtAgl === null || c.base < ceilingFtAgl) ceilingFtAgl = c.base;
          }
        }
      }

      // AviationWeather.gov altim is reported in hPa (millibars); convert to inHg
      const rawAltim = Number(row.altim);
      const altimeterInHg =
        Number.isFinite(rawAltim) && rawAltim > 800
          ? Math.round(rawAltim * 0.02952998 * 100) / 100
          : Number.isFinite(rawAltim) && rawAltim > 25 && rawAltim < 33
            ? Math.round(rawAltim * 100) / 100
            : null;

      // Visibility can be number or string like "10+"
      const rawVis = String(row.visib ?? '').replace('+', '');
      const visNum = Number(rawVis);
      const visibilitySm = Number.isFinite(visNum) && visNum > 0 ? Math.round(visNum * 10) / 10 : null;

      const wdirNum = Number(row.wdir);
      const wspdNum = Number(row.wspd);
      const wgstNum = Number(row.wgst);
      const tempNum = Number(row.temp);
      const dewpNum = Number(row.dewp);

      best = {
        icaoId,
        stationName: String(row.name ?? icaoId).trim(),
        rawOb,
        flightCategory,
        tempC: Number.isFinite(tempNum) ? Math.round(tempNum) : null,
        dewpointC: Number.isFinite(dewpNum) ? Math.round(dewpNum) : null,
        windDirDeg: Number.isFinite(wdirNum) ? Math.round(((wdirNum % 360) + 360) % 360) : null,
        windSpeedKts: Number.isFinite(wspdNum) ? Math.max(0, Math.round(wspdNum)) : null,
        windGustKts: Number.isFinite(wgstNum) ? Math.max(0, Math.round(wgstNum)) : null,
        visibilitySm,
        altimeterInHg,
        ceilingFtAgl,
        reportTimeIso: String(row.reportTime ?? new Date().toISOString()),
        distanceMi: Math.round(d * 10) / 10,
      };
    }

    return best;
  } catch {
    return null;
  }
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

const FAA_AIRPORTS_QUERY_URL =
  'https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/US_Airport/FeatureServer/0/query';

// In-memory spatial tile cache so panning back over loaded regions costs 0 network calls
const faaTileCache = new Map<string, PitStop[]>();
const faaSearchCache = new Map<string, PitStop[]>();

function parseFaaAirportFeature(feat: {
  attributes?: Record<string, unknown>;
  properties?: Record<string, unknown>;
  geometry?: { x?: number; y?: number; coordinates?: [number, number] };
}): PitStop | null {
  const attrs = feat.attributes ?? feat.properties ?? {};
  const geom = feat.geometry;
  const lon =
    typeof geom?.x === 'number'
      ? geom.x
      : Array.isArray(geom?.coordinates)
      ? geom.coordinates[0]
      : undefined;
  const lat =
    typeof geom?.y === 'number'
      ? geom.y
      : Array.isArray(geom?.coordinates)
      ? geom.coordinates[1]
      : undefined;
  if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return null;
  }

  // Strictly exclude private-use & military fields so pilots aren't routed to private property
  const privRaw = attrs.PRIVATEUSE ?? attrs.PRIVATE_USE ?? attrs.USE_TYPE ?? '';
  const privStr = String(privRaw).trim().toUpperCase();
  if (privStr === '1' || privStr === 'Y' || privStr === 'YES' || privStr === 'PR' || privStr === 'PRIVATE') {
    return null;
  }
  const milStr = String(attrs.MIL_CODE ?? attrs.OWNERSHIP ?? '').trim().toUpperCase();
  if (milStr === 'MIL' || milStr === 'MA' || milStr === 'MN' || milStr === 'MR' || milStr.includes('MILITARY')) {
    return null;
  }

  const rawCode = String(
    attrs.ICAO_ID || attrs.IDENT || attrs.FAA_ID || attrs.LOC_ID || ''
  )
    .trim()
    .toUpperCase();
  const rawName = String(attrs.NAME || attrs.FAC_NAME || '').trim();
  if (!rawCode || !rawName) return null;

  const typeStr = String(attrs.TYPE_CODE || attrs.FACILITY || attrs.SITE_TYPE || 'AIRPORT')
    .trim()
    .toUpperCase();
  const city = String(attrs.SERVCITY || attrs.CITY || '').trim();
  const state = String(attrs.STATE || attrs.STATE_POST || '').trim();

  const isHeliport = typeStr.includes('HELI') || typeStr === 'HP';
  const isSeaplane = typeStr.includes('SEA') || typeStr === 'SP';
  const isUltralight = typeStr.includes('ULTRA') || typeStr === 'UL';
  const isGlider = typeStr.includes('GLID') || typeStr === 'GL';
  if (isSeaplane) return null;

  const nameLower = rawName.toLowerCase();
  const isMajorIntl =
    nameLower.includes('international') ||
    nameLower.includes('intl') ||
    nameLower.includes('afb') ||
    nameLower.includes('nas ');

  const elevNum = Number(attrs.ELEVATION ?? attrs.ELEV_FEET ?? attrs.ELEV);
  const elevationFt = Number.isFinite(elevNum) ? Math.round(elevNum) : 850;

  const surface: PitStop['surface'] = isHeliport
    ? 'Helipad / Turf'
    : isUltralight || isGlider || nameLower.includes('turf') || nameLower.includes('grass')
    ? 'Turf / Grass'
    : 'Paved';

  const suitableFor: PitStop['suitableFor'] = isHeliport
    ? ['helicopter']
    : isUltralight || isGlider
    ? ['part103', 'paramotor', 'helicopter', 'trike']
    : isMajorIntl
    ? ['helicopter', 'trike', 'lsa']
    : ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'];

  const locationSuffix = city && state ? ` (${city}, ${state})` : state ? ` (${state})` : '';

  return {
    code: rawCode,
    name: `${rawName}${locationSuffix}`,
    lat: Number(lat.toFixed(5)),
    lon: Number(lon.toFixed(5)),
    fuelType: isHeliport || isUltralight ? 'Verify fuel (Chart Supp)' : '100LL / Verify Chart Supp',
    ctafFreq: 'Verify CTAF / Chart Supp',
    elevationFt,
    runwayLengthFt: isHeliport ? 150 : isUltralight ? 1500 : 3400,
    surface,
    suitableFor,
    isFreeLanding: !isMajorIntl && !isHeliport,
    landingFeeNote: isMajorIntl
      ? 'FAA PUBLIC (Class B/C/D) — Check Fees & ATC'
      : isUltralight
      ? 'FAA PUBLIC ULTRALIGHT — Verify NOTAMs'
      : 'FAA PUBLIC-USE — Verify Chart Supp & NOTAMs',
    ultralightFriendly: !isMajorIntl && !isHeliport,
    safetyScore: isMajorIntl ? 6 : 8,
    dataSource: 'faa_public',
    notes: `Official FAA public-use ${typeStr.toLowerCase()}. Verify current CTAF, runway surface, & NOTAMs before landing.`,
  };
}

/**
 * Fetches official FAA public-use US airports within the current map viewport (with tile caching).
 * Falls back to OpenStreetMap Overpass if the FAA ArcGIS service is temporarily unavailable.
 */
export async function fetchFaaAirportsInBounds(
  minLat: number,
  minLon: number,
  maxLat: number,
  maxLon: number
): Promise<PitStop[]> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];

  const tileKey = `${Math.floor(minLat / 0.75)}_${Math.floor(minLon / 0.75)}_${Math.ceil(
    maxLat / 0.75
  )}_${Math.ceil(maxLon / 0.75)}`;
  const cached = faaTileCache.get(tileKey);
  if (cached) return cached;

  const centerLat = (minLat + maxLat) / 2;
  const centerLon = (minLon + maxLon) / 2;
  const halfLat = Math.min(1.6, Math.max(0.35, (maxLat - minLat) / 2));
  const halfLon = Math.min(2.1, Math.max(0.45, (maxLon - minLon) / 2));

  const qMinLon = (centerLon - halfLon).toFixed(4);
  const qMinLat = (centerLat - halfLat).toFixed(4);
  const qMaxLon = (centerLon + halfLon).toFixed(4);
  const qMaxLat = (centerLat + halfLat).toFixed(4);

  const params = new URLSearchParams({
    where: "(PRIVATEUSE IS NULL OR PRIVATEUSE = 0) AND (MIL_CODE IS NULL OR MIL_CODE <> 'MIL')",
    geometry: `${qMinLon},${qMinLat},${qMaxLon},${qMaxLat}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'IDENT,ICAO_ID,NAME,TYPE_CODE,ELEVATION,SERVCITY,STATE,PRIVATEUSE,MIL_CODE',
    outSR: '4326',
    resultRecordCount: '180',
    f: 'json',
  });

  try {
    const json = (await fetchJsonWithTimeout(
      `${FAA_AIRPORTS_QUERY_URL}?${params.toString()}`,
      6500
    )) as {
      features?: Array<{
        attributes?: Record<string, unknown>;
        geometry?: { x?: number; y?: number };
      }>;
    };

    const stops: PitStop[] = [];
    const seen = new Set<string>();
    for (const feat of json?.features ?? []) {
      const parsed = parseFaaAirportFeature(feat);
      if (parsed && !seen.has(parsed.code)) {
        seen.add(parsed.code);
        stops.push(parsed);
      }
    }

    if (stops.length > 0) {
      if (faaTileCache.size > 40) {
        const oldestKey = faaTileCache.keys().next().value;
        if (oldestKey) faaTileCache.delete(oldestKey);
      }
      faaTileCache.set(tileKey, stops);
      return stops;
    }
  } catch {
    // Fall through to OSM backup below
  }

  return fetchNearbyAirportsNationwide(centerLat, centerLon, 45);
}

/**
 * Nationwide live FAA airport search by ICAO/FAA code, airport name, or city.
 */
export async function searchFaaAirportsNationwide(queryText: string): Promise<PitStop[]> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];
  const cleaned = queryText.trim().toUpperCase().replace(/[^A-Z0-9 -]/g, '');
  if (cleaned.length < 2) return [];

  const cached = faaSearchCache.get(cleaned);
  if (cached) return cached;

  const safeSql = cleaned.replace(/'/g, "''");
  const where = `(UPPER(IDENT) LIKE '%${safeSql}%' OR UPPER(ICAO_ID) LIKE '%${safeSql}%' OR UPPER(NAME) LIKE '%${safeSql}%' OR UPPER(SERVCITY) LIKE '%${safeSql}%') AND (PRIVATEUSE IS NULL OR PRIVATEUSE = 0)`;

  const params = new URLSearchParams({
    where,
    outFields: 'IDENT,ICAO_ID,NAME,TYPE_CODE,ELEVATION,SERVCITY,STATE,PRIVATEUSE,MIL_CODE',
    outSR: '4326',
    resultRecordCount: '12',
    f: 'json',
  });

  try {
    const json = (await fetchJsonWithTimeout(
      `${FAA_AIRPORTS_QUERY_URL}?${params.toString()}`,
      5000
    )) as {
      features?: Array<{
        attributes?: Record<string, unknown>;
        geometry?: { x?: number; y?: number };
      }>;
    };

    const stops: PitStop[] = [];
    const seen = new Set<string>();
    for (const feat of json?.features ?? []) {
      const parsed = parseFaaAirportFeature(feat);
      if (parsed && !seen.has(parsed.code)) {
        seen.add(parsed.code);
        stops.push(parsed);
      }
    }

    if (faaSearchCache.size > 30) {
      const oldestKey = faaSearchCache.keys().next().value;
      if (oldestKey) faaSearchCache.delete(oldestKey);
    }
    faaSearchCache.set(cleaned, stops);
    return stops;
  } catch {
    return [];
  }
}

export interface GeocodedPlaceResult {
  id: string;
  label: string;
  subtitle: string;
  lat: number;
  lon: number;
  source: 'gps' | 'photon' | 'nominatim';
}

const geocodeCache = new Map<string, GeocodedPlaceResult[]>();

/**
 * Parses decimal GPS ("34.5653, -83.5450"), hemisphere decimal ("34.5653N 83.5450W"),
 * DMS ("34°33'55.1\"N 83°32'42.0\"W"), or pasted Google/Apple Maps links.
 * Works 100% offline.
 */
export function parseDestinationCoordinates(
  raw: string
): { lat: number; lon: number; label: string } | null {
  const txt = raw.trim();
  if (!txt) return null;

  // 1. DMS format: 34°33'55.1"N 83°32'42.0"W
  const dmsRegex =
    /(\d{1,3})[°\s]+(\d{1,2})['′\s]+(\d{1,2}(?:\.\d+)?)["″\s]*([NSns])[\s,]+(\d{1,3})[°\s]+(\d{1,2})['′\s]+(\d{1,2}(?:\.\d+)?)["″\s]*([EWew])/;
  const dms = txt.match(dmsRegex);
  if (dms) {
    let lat = parseFloat(dms[1]) + parseFloat(dms[2]) / 60 + parseFloat(dms[3]) / 3600;
    let lon = parseFloat(dms[5]) + parseFloat(dms[6]) / 60 + parseFloat(dms[7]) / 3600;
    if (dms[4].toUpperCase() === 'S') lat = -lat;
    if (dms[8].toUpperCase() === 'W') lon = -lon;
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      const rLat = Number(lat.toFixed(5));
      const rLon = Number(lon.toFixed(5));
      return { lat: rLat, lon: rLon, label: `GPS ${rLat.toFixed(4)}, ${rLon.toFixed(4)}` };
    }
  }

  // 2. Google Maps / Apple Maps URL patterns (@lat,lon or ?q=lat,lon or ll=lat,lon or !3dlat!4dlon)
  const mapUrlMatch =
    txt.match(/(?:@|[?&](?:q|ll)=)(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/) ||
    txt.match(/!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (mapUrlMatch) {
    const lat = parseFloat(mapUrlMatch[1]);
    const lon = parseFloat(mapUrlMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      const rLat = Number(lat.toFixed(5));
      const rLon = Number(lon.toFixed(5));
      return { lat: rLat, lon: rLon, label: `GPS ${rLat.toFixed(4)}, ${rLon.toFixed(4)}` };
    }
  }

  // 3. Decimal with N/S & E/W suffixes: "34.5653N 83.5450W"
  const hemiMatch = txt.match(
    /^(-?\d{1,3}(?:\.\d+)?)\s*°?\s*([NSns])[\s,]+(-?\d{1,3}(?:\.\d+)?)\s*°?\s*([EWew])$/
  );
  if (hemiMatch) {
    let lat = Math.abs(parseFloat(hemiMatch[1]));
    let lon = Math.abs(parseFloat(hemiMatch[3]));
    if (hemiMatch[2].toUpperCase() === 'S') lat = -lat;
    if (hemiMatch[4].toUpperCase() === 'W') lon = -lon;
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      const rLat = Number(lat.toFixed(5));
      const rLon = Number(lon.toFixed(5));
      return { lat: rLat, lon: rLon, label: `GPS ${rLat.toFixed(4)}, ${rLon.toFixed(4)}` };
    }
  }

  // 4. Plain decimal pair: "34.5653, -83.5450" or "34.5653 -83.5450"
  // Require decimal point or comma so street numbers/zip codes are never misparsed as GPS
  const plainMatch = txt.match(/^(-?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (plainMatch && (txt.includes('.') || txt.includes(','))) {
    let lat = parseFloat(plainMatch[1]);
    let lon = parseFloat(plainMatch[2]);
    if (Math.abs(lat) > 90 && Math.abs(lon) <= 90) {
      const tmp = lat;
      lat = lon;
      lon = tmp;
    }
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      const rLat = Number(lat.toFixed(5));
      const rLon = Number(lon.toFixed(5));
      return { lat: rLat, lon: rLon, label: `GPS ${rLat.toFixed(4)}, ${rLon.toFixed(4)}` };
    }
  }

  return null;
}

/**
 * Geocodes a city, street address, landmark, or GPS coordinate into map coordinates.
 * Uses Komoot Photon first; optionally falls back to OSM Nominatim ONLY on explicit submit
 * (per OSMF Nominatim usage policy forbidding keystroke autocomplete).
 */
export async function geocodePlaceDestination(
  queryText: string,
  biasLat?: number,
  biasLon?: number,
  allowNominatimFallback = true
): Promise<GeocodedPlaceResult[]> {
  const cleaned = queryText.trim();
  if (cleaned.length < 2) return [];

  const directGps = parseDestinationCoordinates(cleaned);
  if (directGps) {
    return [
      {
        id: `gps-${directGps.lat}-${directGps.lon}`,
        label: directGps.label,
        subtitle: 'Exact GPS coordinates — will snap to nearest airport or landing zone',
        lat: directGps.lat,
        lon: directGps.lon,
        source: 'gps',
      },
    ];
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) return [];

  const cacheKey = `${cleaned.toLowerCase()}|${allowNominatimFallback ? 'sub' : 'auto'}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached) return cached;

  const results: GeocodedPlaceResult[] = [];
  const seenKeys = new Set<string>();

  // 1. Primary: Komoot Photon (OpenStreetMap-based, CORS-friendly)
  try {
    const pParams = new URLSearchParams({
      q: cleaned,
      limit: '6',
      lang: 'en',
    });
    if (
      typeof biasLat === 'number' &&
      typeof biasLon === 'number' &&
      Number.isFinite(biasLat) &&
      Number.isFinite(biasLon)
    ) {
      pParams.set('lat', biasLat.toFixed(3));
      pParams.set('lon', biasLon.toFixed(3));
    }

    const pJson = (await fetchJsonWithTimeout(
      `https://photon.komoot.io/api?${pParams.toString()}`,
      5000
    )) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: {
          osm_id?: number;
          name?: string;
          housenumber?: string;
          street?: string;
          city?: string;
          county?: string;
          state?: string;
          postcode?: string;
          country?: string;
          osm_value?: string;
        };
      }>;
    };

    for (const feat of pJson?.features ?? []) {
      const coords = feat?.geometry?.coordinates;
      if (!coords || coords.length < 2) continue;
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const p = feat.properties ?? {};
      const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ').trim();
      const label = (p.name || streetLine || p.city || cleaned).trim();
      const subParts = [
        streetLine && streetLine !== label ? streetLine : '',
        p.city && p.city !== label ? p.city : '',
        p.state || p.county || '',
        p.postcode || '',
        p.country || '',
      ].filter(Boolean);
      const key = `${lat.toFixed(3)},${lon.toFixed(3)}:${label.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      results.push({
        id: `photon-${p.osm_id ?? results.length}-${lat.toFixed(3)}`,
        label,
        subtitle: subParts.join(', ') || `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
        lat: Number(lat.toFixed(5)),
        lon: Number(lon.toFixed(5)),
        source: 'photon',
      });
    }
  } catch {
    // Fall through to Nominatim backup on explicit submit
  }

  // 2. Fallback on explicit submit only: OpenStreetMap Nominatim (jsonv2)
  if (results.length === 0 && allowNominatimFallback) {
    try {
      const nParams = new URLSearchParams({
        q: cleaned,
        format: 'jsonv2',
        limit: '5',
        addressdetails: '1',
      });
      const nJson = (await fetchJsonWithTimeout(
        `https://nominatim.openstreetmap.org/search?${nParams.toString()}`,
        5500
      )) as Array<{
        place_id?: number;
        display_name?: string;
        name?: string;
        lat?: string;
        lon?: string;
      }>;

      for (const item of Array.isArray(nJson) ? nJson : []) {
        const lat = Number(item.lat);
        const lon = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const display = (item.display_name ?? '').trim();
        const firstPart = display.split(',')[0]?.trim();
        const label = (item.name || firstPart || cleaned).trim();
        const rest = display.includes(',') ? display.slice(display.indexOf(',') + 1).trim() : '';
        const key = `${lat.toFixed(3)},${lon.toFixed(3)}:${label.toLowerCase()}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        results.push({
          id: `nom-${item.place_id ?? results.length}`,
          label,
          subtitle: rest || `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
          lat: Number(lat.toFixed(5)),
          lon: Number(lon.toFixed(5)),
          source: 'nominatim',
        });
      }
    } catch {
      // Offline or rate-limited
    }
  }

  if (geocodeCache.size > 40) {
    const oldest = geocodeCache.keys().next().value;
    if (oldest) geocodeCache.delete(oldest);
  }
  if (results.length > 0) {
    geocodeCache.set(cacheKey, results);
  }
  return results;
}


export interface LivePirepReport {
  id: string;
  reportType: 'UA' | 'UUA';
  rawOb: string;
  aircraftType: string;
  altitudeFt: number | null;
  turbulence: string;
  icing: string;
  distanceMi: number;
  obsTimeIso: string;
}

export interface LiveWeatherAdvisory {
  id: string;
  kind: 'SIGMET' | 'G-AIRMET';
  hazard: string;
  severity: string;
  altitudeLabel: string;
  summary: string;
}

export interface LivePirepAdvisoryResult {
  pireps: LivePirepReport[];
  advisories: LiveWeatherAdvisory[];
  fetchedAtIso: string;
}

/**
 * Fetches live NOAA AviationWeather.gov PIREPs & active CONUS G-AIRMETs / SIGMETs near (lat, lon).
 */
export async function fetchLivePirepsAndAdvisories(
  lat: number,
  lon: number
): Promise<LivePirepAdvisoryResult | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const distMi = (aLat: number, aLon: number, bLat: number, bLon: number): number => {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(bLat - aLat);
    const dLon = toRad(bLon - aLon);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
    return 2 * 3958.8 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  };

  const minLat = (lat - 1.4).toFixed(3);
  const minLon = (lon - 1.6).toFixed(3);
  const maxLat = (lat + 1.4).toFixed(3);
  const maxLon = (lon + 1.6).toFixed(3);
  const bbox = `${minLat},${minLon},${maxLat},${maxLon}`;

  const [pirepRes, advRes] = await Promise.allSettled([
    fetchJsonWithTimeout(`/api/flight-data?type=pirep&bbox=${encodeURIComponent(bbox)}`, 8000),
    fetchJsonWithTimeout('/api/flight-data?type=advisory', 8500),
  ]);

  const pireps: LivePirepReport[] = [];
  const advisories: LiveWeatherAdvisory[] = [];

  if (pirepRes.status === 'fulfilled') {
    const payload = pirepRes.value as { data?: Array<Record<string, unknown>> };
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rLat = Number(r.lat);
      const rLon = Number(r.lon);
      const rawOb = String(r.rawOb ?? '').trim();
      if (!rawOb || !Number.isFinite(rLat) || !Number.isFinite(rLon)) continue;
      const d = distMi(lat, lon, rLat, rLon);
      if (d > 120) continue;
      const rawType = String(r.pirepType ?? r.reportType ?? 'UA').toUpperCase();
      const fl = Number(r.fltLvl);
      const turb = [r.tbInt1, r.tbType1].filter(Boolean).join(' ').trim();
      const icg = [r.icgInt1, r.icgType1].filter(Boolean).join(' ').trim();

      pireps.push({
        id: String(r.airepId ?? `pirep-${i}`),
        reportType: rawType.includes('UUA') ? 'UUA' : 'UA',
        rawOb,
        aircraftType: String(r.acType ?? 'ACFT').trim(),
        altitudeFt: Number.isFinite(fl) ? Math.round(fl * 100) : null,
        turbulence: turb,
        icing: icg,
        distanceMi: Math.round(d * 10) / 10,
        obsTimeIso: String(r.obsTime ?? new Date().toISOString()),
      });
    }
    pireps.sort((a, b) => {
      if (a.reportType !== b.reportType) return a.reportType === 'UUA' ? -1 : 1;
      return a.distanceMi - b.distanceMi;
    });
  }

  const coordsNearPoint = (coords: unknown): boolean => {
    if (!Array.isArray(coords) || coords.length === 0) return false;
    let cMinLat = Infinity;
    let cMaxLat = -Infinity;
    let cMinLon = Infinity;
    let cMaxLon = -Infinity;
    for (const pt of coords as Array<Record<string, unknown>>) {
      const pLat = Number(pt?.lat);
      const pLon = Number(pt?.lon);
      if (Number.isFinite(pLat) && Number.isFinite(pLon)) {
        if (pLat < cMinLat) cMinLat = pLat;
        if (pLat > cMaxLat) cMaxLat = pLat;
        if (pLon < cMinLon) cMinLon = pLon;
        if (pLon > cMaxLon) cMaxLon = pLon;
      }
    }
    if (!Number.isFinite(cMinLat)) return false;
    return lat >= cMinLat - 0.6 && lat <= cMaxLat + 0.6 && lon >= cMinLon - 0.6 && lon <= cMaxLon + 0.6;
  };

  if (advRes.status === 'fulfilled') {
    const payload = advRes.value as {
      data?: {
        gairmets?: Array<Record<string, unknown>>;
        sigmets?: Array<Record<string, unknown>>;
      };
    };

    const sigmets = Array.isArray(payload?.data?.sigmets) ? payload.data.sigmets : [];
    const seen = new Set<string>();

    for (let i = 0; i < sigmets.length; i++) {
      const s = sigmets[i];
      if (!coordsNearPoint(s.coords)) continue;
      const hazard = String(s.hazard ?? s.airSigmetType ?? 'SIGMET').toUpperCase();
      const key = `SIG-${hazard}-${String(s.altitudeLow1 ?? '')}-${String(s.altitudeHi1 ?? '')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const low = s.altitudeLow1 != null ? `${s.altitudeLow1} FT` : 'SFC';
      const hi = s.altitudeHi1 != null ? `${s.altitudeHi1} FT` : 'TOP';
      advisories.push({
        id: `sig-${i}`,
        kind: 'SIGMET',
        hazard,
        severity: String(s.severity ?? 'SEVERE').toUpperCase(),
        altitudeLabel: `${low}–${hi}`,
        summary: String(s.rawAirSigmet ?? `${hazard} SIGMET active in corridor`).slice(0, 140),
      });
    }

    const gairmets = Array.isArray(payload?.data?.gairmets) ? payload.data.gairmets : [];
    for (let i = 0; i < gairmets.length; i++) {
      const g = gairmets[i];
      const fHour = Number(g.forecastHour ?? 0);
      if (Number.isFinite(fHour) && fHour > 3) continue;
      if (!coordsNearPoint(g.coords)) continue;
      const hazard = String(g.hazard ?? g.product ?? 'G-AIRMET').toUpperCase();
      const product = String(g.product ?? '').toUpperCase();
      const low = g.base != null && g.base !== '' ? `FL${g.base}` : 'SFC';
      const hi = g.top != null && g.top !== '' ? `FL${g.top}` : 'VERIFY';
      const key = `GA-${product}-${hazard}-${low}-${hi}`;
      if (seen.has(key)) continue;
      seen.add(key);
      advisories.push({
        id: `ga-${i}`,
        kind: 'G-AIRMET',
        hazard: product ? `${product} · ${hazard}` : hazard,
        severity: String(g.severity ?? 'ADVISORY').toUpperCase(),
        altitudeLabel: `${low}–${hi}`,
        summary: String(g.due_to ?? `${hazard} advisory near corridor (fcst +${fHour}h)`),
      });
    }
  }

  return {
    pireps: pireps.slice(0, 6),
    advisories: advisories.slice(0, 6),
    fetchedAtIso: new Date().toISOString(),
  };
}
