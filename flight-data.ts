// FlapMaps — Vercel Serverless Aviation Data Proxy (api/flight-data.ts)
// Proxies and edge-caches public-domain FAA & NOAA feeds: airspace | tfr | metar | nws

interface ApiRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

const USER_AGENT = 'FlapMaps-VFR/1.0 (https://flapmaps.vercel.app)';

function getParam(
  query: Record<string, string | string[] | undefined>,
  key: string
): string {
  const raw = query?.[key];
  return Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? '');
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 7000,
  extraHeaders: Record<string, string> = {}
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
        ...extraHeaders,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function geometryIntersectsBbox(
  coords: unknown,
  minLon: number,
  minLat: number,
  maxLon: number,
  maxLat: number
): boolean {
  if (!Array.isArray(coords)) return false;
  if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    return (
      coords[0] >= minLon &&
      coords[0] <= maxLon &&
      coords[1] >= minLat &&
      coords[1] <= maxLat
    );
  }
  return coords.some((child) =>
    geometryIntersectsBbox(child, minLon, minLat, maxLon, maxLat)
  );
}

function normalizeTfrFeature(
  feature: { geometry?: unknown; properties?: Record<string, unknown> },
  idx: number
) {
  const p = feature?.properties ?? {};
  const notam = String(
    p.NOTAM_KEY || p.notam_id || p.NOTAM || p.IDENT || p.GLOBAL_ID || `TFR-${idx + 1}`
  );
  const title = String(
    p.TITLE || p.NAME || p.type || p.TYPE || p.LEGAL || `Active FAA TFR (${notam})`
  );
  const desc = String(
    p.DESCRIPTION ||
      p.area ||
      p.TXT_NAME ||
      p.LEGAL ||
      'Verify official TFR NOTAM boundaries & times at tfr.faa.gov.'
  );
  const upperVal = String(
    p.UPPER_VAL ||
      p.UPPER_DESC ||
      (p.ceiling_ft != null ? `${p.ceiling_ft} FT` : 'VERIFY NOTAM')
  );

  return {
    type: 'Feature',
    geometry: feature.geometry,
    properties: {
      ...p,
      NOTAM: notam,
      NAME: title,
      DESCRIPTION: desc,
      UPPER_VAL: upperVal,
    },
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const type = getParam(req.query, 'type').trim().toLowerCase();
  const fetchedAt = new Date().toISOString();

  try {
    // -------------------------------------------------------------------------
    // 1. FAA Class Airspace Polygons (Public Domain ArcGIS FeatureServer)
    // -------------------------------------------------------------------------
    if (type === 'airspace') {
      const minLon = Number(getParam(req.query, 'minLon'));
      const minLat = Number(getParam(req.query, 'minLat'));
      const maxLon = Number(getParam(req.query, 'maxLon'));
      const maxLat = Number(getParam(req.query, 'maxLat'));

      if (
        !getParam(req.query, 'minLon') ||
        !getParam(req.query, 'minLat') ||
        !getParam(req.query, 'maxLon') ||
        !getParam(req.query, 'maxLat') ||
        ![minLon, minLat, maxLon, maxLat].every(Number.isFinite)
      ) {
        return res.status(400).json({ error: 'Missing bbox parameters' });
      }

      const params = new URLSearchParams({
        where: '1=1',
        geometry: `${minLon},${minLat},${maxLon},${maxLat}`,
        geometryType: 'esriGeometryEnvelope',
        inSR: '4326',
        spatialRel: 'esriSpatialRelIntersects',
        outFields: 'IDENT,NAME,CLASS,LOWER_VAL,LOWER_UOM,LOWER_CODE,UPPER_VAL,UPPER_UOM,UPPER_CODE',
        outSR: '4326',
        f: 'geojson',
      });

      const url = `https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/Class_Airspace/FeatureServer/0/query?${params.toString()}`;
      const upstream = await fetchWithTimeout(url, 8000);

      if (!upstream.ok) {
        return res.status(502).json({
          error: `Airspace feed error: ${upstream.status}`,
          fetchedAt,
        });
      }

      const data = await upstream.json();
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      return res.status(200).json({
        source: 'FAA ADDS (Public Domain)',
        fetchedAt,
        data,
      });
    }

    // -------------------------------------------------------------------------
    // 2. FAA Live TFR Polygons (GeoServer WFS + GeoJSON Mirror + ArcGIS Backup)
    // -------------------------------------------------------------------------
    if (type === 'tfr') {
      const hasRawBbox =
        Boolean(getParam(req.query, 'minLon')) &&
        Boolean(getParam(req.query, 'minLat')) &&
        Boolean(getParam(req.query, 'maxLon')) &&
        Boolean(getParam(req.query, 'maxLat'));

      const minLon = Number(getParam(req.query, 'minLon'));
      const minLat = Number(getParam(req.query, 'minLat'));
      const maxLon = Number(getParam(req.query, 'maxLon'));
      const maxLat = Number(getParam(req.query, 'maxLat'));
      const hasBbox =
        hasRawBbox && [minLon, minLat, maxLon, maxLat].every(Number.isFinite);

      const tfrSources = [
        {
          name: 'FAA GeoServer WFS (TFR:V_TFR_LOC)',
          url: 'https://tfr.faa.gov/geoserver/TFR/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=TFR:V_TFR_LOC&outputFormat=json',
        },
        {
          name: 'FAA TFR GeoJSON Feed (Public Domain FAA Data)',
          url: 'https://raw.githubusercontent.com/Mattbusel/faa-tfr-geojson/data/tfr.geojson',
        },
        {
          name: 'FAA AIS ArcGIS (National Defense Airspace TFR Areas)',
          url: 'https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/National_Defense_Airspace_TFR_Areas/FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',
        },
      ];

      let normalizedFeatures: ReturnType<typeof normalizeTfrFeature>[] | null = null;
      let activeSource = '';
      let lastStatus = 502;

      for (const src of tfrSources) {
        try {
          const upstream = await fetchWithTimeout(src.url, 6500);
          lastStatus = upstream.status;
          if (!upstream.ok) continue;

          const json = (await upstream.json()) as {
            features?: Array<{
              geometry?: { coordinates?: unknown };
              properties?: Record<string, unknown>;
            }>;
          };

          if (Array.isArray(json?.features)) {
            normalizedFeatures = json.features
              .filter((f) => {
                if (!f?.geometry) return false;
                if (f.properties && f.properties.active_now === false) return false;
                if (!hasBbox) return true;
                return geometryIntersectsBbox(
                  f.geometry.coordinates,
                  minLon,
                  minLat,
                  maxLon,
                  maxLat
                );
              })
              .map(normalizeTfrFeature);
            activeSource = src.name;
            break;
          }
        } catch {
          // Try next backup source
        }
      }

      if (normalizedFeatures === null) {
        return res.status(502).json({
          error: `TFR feed error: ${lastStatus}`,
          fetchedAt,
        });
      }

      res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=300');
      return res.status(200).json({
        source: activeSource,
        fetchedAt,
        data: {
          type: 'FeatureCollection',
          features: normalizedFeatures,
        },
      });
    }

    // -------------------------------------------------------------------------
    // 3. NOAA AviationWeather.gov METAR Feed
    // -------------------------------------------------------------------------
    if (type === 'metar') {
      const ids = getParam(req.query, 'ids').trim();
      const bbox = getParam(req.query, 'bbox').trim();

      if (!ids && !bbox) {
        return res.status(400).json({ error: 'Missing ids or bbox parameter' });
      }

      const params = new URLSearchParams({ format: 'json' });
      if (ids) params.set('ids', ids);
      if (bbox) params.set('bbox', bbox);

      const url = `https://aviationweather.gov/api/data/metar?${params.toString()}`;
      const upstream = await fetchWithTimeout(url, 7000);

      if (upstream.status === 204) {
        res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=300');
        return res.status(200).json({
          source: 'NOAA AviationWeather.gov (Public Domain)',
          fetchedAt,
          data: [],
        });
      }

      if (!upstream.ok) {
        return res.status(502).json({
          error: `METAR feed error: ${upstream.status}`,
          fetchedAt,
        });
      }

      const data = await upstream.json();
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      return res.status(200).json({
        source: 'NOAA AviationWeather.gov (Public Domain)',
        fetchedAt,
        data,
      });
    }

    // -------------------------------------------------------------------------
    // 4. NOAA National Weather Service (NWS) Point Forecast
    // -------------------------------------------------------------------------
    if (type === 'nws') {
      const lat = Number(getParam(req.query, 'lat'));
      const lon = Number(getParam(req.query, 'lon'));

      if (
        !getParam(req.query, 'lat') ||
        !getParam(req.query, 'lon') ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lon)
      ) {
        return res.status(400).json({ error: 'Missing lat/lon parameters' });
      }

      const pointUrl = `https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`;
      const pointRes = await fetchWithTimeout(pointUrl, 7000, {
        Accept: 'application/geo+json',
      });

      if (!pointRes.ok) {
        return res.status(502).json({
          error: `NWS point error: ${pointRes.status}`,
          fetchedAt,
        });
      }

      const pointJson = (await pointRes.json()) as {
        properties?: { forecastHourly?: string; forecast?: string };
      };
      const forecastUrl =
        pointJson?.properties?.forecastHourly || pointJson?.properties?.forecast;

      if (!forecastUrl) {
        return res.status(502).json({
          error: 'NWS forecast URL unavailable for coordinates',
          fetchedAt,
        });
      }

      const fcRes = await fetchWithTimeout(forecastUrl, 7000, {
        Accept: 'application/geo+json',
      });

      if (!fcRes.ok) {
        return res.status(502).json({
          error: `NWS forecast error: ${fcRes.status}`,
          fetchedAt,
        });
      }

      const data = await fcRes.json();
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      return res.status(200).json({
        source: 'NOAA NWS (Public Domain)',
        fetchedAt,
        data,
      });
    }

    return res.status(400).json({
      error: 'Invalid type. Use airspace | tfr | metar | nws',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream proxy error';
    return res.status(502).json({ error: message, fetchedAt });
  }
}
