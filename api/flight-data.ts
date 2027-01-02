// FlapMaps — Vercel Serverless Aviation Data Proxy (api/flight-data.ts) [v20.0]
// Proxies and edge-caches public-domain FAA & NOAA feeds: airspace | tfr | metar | pirep | advisory | nws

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

const PROXY_VERSION = 'v20.0';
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
      redirect: 'follow',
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
    p.NOTAM_KEY ||
      p.notam_id ||
      p.NOTAM ||
      p.IDENT ||
      p.SiteName ||
      p.GLOBAL_ID ||
      `TFR-${idx + 1}`
  );
  const title = String(
    p.TITLE ||
      p.NAME ||
      p.Proponent ||
      p.type ||
      p.TYPE ||
      p.LEGAL ||
      `Active FAA TFR (${notam})`
  );
  const desc = String(
    p.DESCRIPTION ||
      p.area ||
      p.Reason ||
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
        return res.status(400).json({ error: 'Missing bbox parameters', proxyVersion: PROXY_VERSION });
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

      const classUrl = `https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/Class_Airspace/FeatureServer/0/query?${params.toString()}`;
      const suaParams = new URLSearchParams({
        where: '1=1',
        geometry: `${minLon},${minLat},${maxLon},${maxLat}`,
        geometryType: 'esriGeometryEnvelope',
        inSR: '4326',
        spatialRel: 'esriSpatialRelIntersects',
        outFields: 'NAME,TYPE_CODE,CLASS,LOWER_VAL,LOWER_UOM,LOWER_CODE,UPPER_VAL,UPPER_UOM,UPPER_CODE',
        outSR: '4326',
        f: 'geojson',
      });
      const suaUrl = `https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/Special_Use_Airspace/FeatureServer/0/query?${suaParams.toString()}`;

      const [classRes, suaRes] = await Promise.allSettled([
        fetchWithTimeout(classUrl, 8000),
        fetchWithTimeout(suaUrl, 8000),
      ]);

      let mergedFeatures: Array<{ type: string; geometry: unknown; properties: Record<string, unknown> }> = [];
      let classOk = false;
      let suaOk = false;
      let lastErrStatus = 502;

      if (classRes.status === 'fulfilled') {
        lastErrStatus = classRes.value.status;
        if (classRes.value.ok) {
          const classJson = (await classRes.value.json()) as {
            features?: Array<{ geometry?: unknown; properties?: Record<string, unknown> }>;
          };
          if (Array.isArray(classJson?.features)) {
            classOk = true;
            for (const f of classJson.features) {
              if (!f?.geometry) continue;
              const props = f.properties ?? {};
              if (String(props.CLASS ?? '').toUpperCase() === 'A') continue;
              mergedFeatures.push({
                type: 'Feature',
                geometry: f.geometry,
                properties: { ...props, SOURCE_LAYER: 'CLASS' },
              });
            }
          }
        }
      }

      if (suaRes.status === 'fulfilled' && suaRes.value.ok) {
        try {
          const suaJson = (await suaRes.value.json()) as {
            features?: Array<{ geometry?: unknown; properties?: Record<string, unknown> }>;
          };
          if (Array.isArray(suaJson?.features)) {
            suaOk = true;
            for (const f of suaJson.features) {
              if (!f?.geometry) continue;
              const props = f.properties ?? {};
              mergedFeatures.push({
                type: 'Feature',
                geometry: f.geometry,
                properties: { ...props, SOURCE_LAYER: 'SUA' },
              });
            }
          }
        } catch {
          // SUA parse optional if Class Airspace succeeded
        }
      }

      if (!classOk && !suaOk) {
        return res.status(502).json({
          error: `Airspace feed error: ${lastErrStatus}`,
          proxyVersion: PROXY_VERSION,
          fetchedAt,
        });
      }

      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      return res.status(200).json({
        proxyVersion: PROXY_VERSION,
        source: suaOk
          ? 'FAA AIS Class Airspace + Special Use Airspace (Public Domain)'
          : 'FAA AIS Class Airspace (Public Domain)',
        fetchedAt,
        data: { type: 'FeatureCollection', features: mergedFeatures },
      });
    }

    // -------------------------------------------------------------------------
    // 2. FAA Live TFR Polygons (GeoServer WFS + faa-tfr-geojson + FAA ArcGIS)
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
          name: 'FAA TFR GeoJSON Release (faa-tfr-geojson)',
          url: 'https://github.com/Mattbusel/faa-tfr-geojson/releases/latest/download/tfr.geojson',
        },
        {
          name: 'FAA TFR GeoJSON Data Branch (faa-tfr-geojson)',
          url: 'https://raw.githubusercontent.com/Mattbusel/faa-tfr-geojson/data/tfr.geojson',
        },
        {
          name: 'FAA AIS ArcGIS (National Security Flight Restrictions)',
          url: 'https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/DoD_Mar_13/FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson',
        },
      ];

      let normalizedFeatures: ReturnType<typeof normalizeTfrFeature>[] | null = null;
      let activeSource = '';
      const attempts: Array<{ source: string; status: number | string }> = [];

      for (const src of tfrSources) {
        try {
          const upstream = await fetchWithTimeout(src.url, src.url.includes('tfr.faa.gov') ? 3200 : 5000);
          attempts.push({ source: src.name, status: upstream.status });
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
        } catch (err) {
          attempts.push({
            source: src.name,
            status: err instanceof Error ? err.message : 'fetch_error',
          });
        }
      }

      if (normalizedFeatures === null) {
        return res.status(502).json({
          error: 'All upstream TFR feeds failed',
          proxyVersion: PROXY_VERSION,
          attempts,
          fetchedAt,
        });
      }

      res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=300');
      return res.status(200).json({
        proxyVersion: PROXY_VERSION,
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
        return res.status(400).json({ error: 'Missing ids or bbox parameter', proxyVersion: PROXY_VERSION });
      }

      const params = new URLSearchParams({ format: 'json' });
      if (ids) params.set('ids', ids);
      if (bbox) params.set('bbox', bbox);

      const url = `https://aviationweather.gov/api/data/metar?${params.toString()}`;
      const upstream = await fetchWithTimeout(url, 7000);

      if (upstream.status === 204) {
        res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=300');
        return res.status(200).json({
          proxyVersion: PROXY_VERSION,
          source: 'NOAA AviationWeather.gov (Public Domain)',
          fetchedAt,
          data: [],
        });
      }

      if (!upstream.ok) {
        return res.status(502).json({
          error: `METAR feed error: ${upstream.status}`,
          proxyVersion: PROXY_VERSION,
          fetchedAt,
        });
      }

      const data = await upstream.json();
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      return res.status(200).json({
        proxyVersion: PROXY_VERSION,
        source: 'NOAA AviationWeather.gov (Public Domain)',
        fetchedAt,
        data,
      });
    }


    // -------------------------------------------------------------------------
    // 3B. NOAA AviationWeather.gov Live Pilot Reports (PIREPs)
    // -------------------------------------------------------------------------
    if (type === 'pirep') {
      const bbox = getParam(req.query, 'bbox').trim();
      const params = new URLSearchParams({ format: 'json', age: '3' });
      if (bbox) params.set('bbox', bbox);

      const url = `https://aviationweather.gov/api/data/pirep?${params.toString()}`;
      const upstream = await fetchWithTimeout(url, 7000);

      if (upstream.status === 204) {
        res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=300');
        return res.status(200).json({
          proxyVersion: PROXY_VERSION,
          source: 'NOAA AviationWeather.gov PIREPs (Public Domain)',
          fetchedAt,
          data: [],
        });
      }

      if (!upstream.ok) {
        return res.status(502).json({
          error: `PIREP feed error: ${upstream.status}`,
          proxyVersion: PROXY_VERSION,
          fetchedAt,
        });
      }

      const data = await upstream.json();
      res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=300');
      return res.status(200).json({
        proxyVersion: PROXY_VERSION,
        source: 'NOAA AviationWeather.gov PIREPs (Public Domain)',
        fetchedAt,
        data: Array.isArray(data) ? data : [],
      });
    }

    // -------------------------------------------------------------------------
    // 3C. NOAA AviationWeather.gov G-AIRMETs & CONUS SIGMETs
    // -------------------------------------------------------------------------
    if (type === 'advisory') {
      const [gairRes, sigRes] = await Promise.allSettled([
        fetchWithTimeout('https://aviationweather.gov/api/data/gairmet?format=json', 7500),
        fetchWithTimeout('https://aviationweather.gov/api/data/airsigmet?format=json', 7500),
      ]);

      let gairmets: unknown[] = [];
      let sigmets: unknown[] = [];
      let anyOk = false;

      if (gairRes.status === 'fulfilled') {
        if (gairRes.value.status === 204) {
          anyOk = true;
        } else if (gairRes.value.ok) {
          const parsed = await gairRes.value.json();
          if (Array.isArray(parsed)) gairmets = parsed;
          anyOk = true;
        }
      }

      if (sigRes.status === 'fulfilled') {
        if (sigRes.value.status === 204) {
          anyOk = true;
        } else if (sigRes.value.ok) {
          const parsed = await sigRes.value.json();
          if (Array.isArray(parsed)) sigmets = parsed;
          anyOk = true;
        }
      }

      if (!anyOk) {
        return res.status(502).json({
          error: 'Weather advisory feed unavailable',
          proxyVersion: PROXY_VERSION,
          fetchedAt,
        });
      }

      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      return res.status(200).json({
        proxyVersion: PROXY_VERSION,
        source: 'NOAA AviationWeather.gov G-AIRMET / SIGMET (Public Domain)',
        fetchedAt,
        data: { gairmets, sigmets },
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
        return res.status(400).json({ error: 'Missing lat/lon parameters', proxyVersion: PROXY_VERSION });
      }

      const pointUrl = `https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`;
      const pointRes = await fetchWithTimeout(pointUrl, 7000, {
        Accept: 'application/geo+json',
      });

      if (!pointRes.ok) {
        return res.status(502).json({
          error: `NWS point error: ${pointRes.status}`,
          proxyVersion: PROXY_VERSION,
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
          proxyVersion: PROXY_VERSION,
          fetchedAt,
        });
      }

      const fcRes = await fetchWithTimeout(forecastUrl, 7000, {
        Accept: 'application/geo+json',
      });

      if (!fcRes.ok) {
        return res.status(502).json({
          error: `NWS forecast error: ${fcRes.status}`,
          proxyVersion: PROXY_VERSION,
          fetchedAt,
        });
      }

      const data = await fcRes.json();
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
      return res.status(200).json({
        proxyVersion: PROXY_VERSION,
        source: 'NOAA NWS (Public Domain)',
        fetchedAt,
        data,
      });
    }

    return res.status(400).json({
      error: 'Invalid type. Use airspace | tfr | metar | pirep | advisory | nws',
      proxyVersion: PROXY_VERSION,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstream proxy error';
    return res.status(502).json({ error: message, proxyVersion: PROXY_VERSION, fetchedAt });
  }
}
