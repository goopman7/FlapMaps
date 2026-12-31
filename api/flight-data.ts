import type { VercelRequest, VercelResponse } from '@vercel/node';

const USER_AGENT = 'FlapMapsVFR/0.1 (contact@flapmaps.app)';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { type, lat, lon, minLon, minLat, maxLon, maxLat } = req.query;
  const fetchedAt = new Date().toISOString();

  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');

  try {
    if (type === 'airspace') {
      if (!minLon || !minLat || !maxLon || !maxLat) {
        return res.status(400).json({ error: 'Missing bbox parameters' });
      }
      const geometry = `${minLon},${minLat},${maxLon},${maxLat}`;
      const url =
        `https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/Class_Airspace/FeatureServer/0/query` +
        `?where=1%3D1&geometry=${encodeURIComponent(geometry)}&geometryType=esriGeometryEnvelope` +
        `&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=NAME,CLASS,LOWER_VAL,LOWER_CODE,UPPER_VAL,UPPER_CODE` +
        `&outSR=4326&f=geojson`;

      const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!r.ok) throw new Error(`FAA ADDS error: ${r.status}`);
      const geojson = await r.json();
      return res.status(200).json({ source: 'FAA ADDS (Public Domain)', fetchedAt, data: geojson });
    }

    if (type === 'tfr') {
      const url = 'https://raw.githubusercontent.com/Mattbusel/faa-tfr-geojson/data/tfr.geojson';
      const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!r.ok) throw new Error(`TFR feed error: ${r.status}`);
      const geojson = await r.json();
      return res.status(200).json({
        source: 'FAA TFRs via faa-tfr-geojson (CC BY 4.0)',
        fetchedAt,
        data: geojson,
      });
    }

    if (type === 'metar') {
      if (!minLat || !minLon || !maxLat || !maxLon) {
        return res.status(400).json({ error: 'Missing bbox parameters' });
      }
      const url = `https://aviationweather.gov/api/data/metar?bbox=${minLat},${minLon},${maxLat},${maxLon}&hours=2&format=json`;
      const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (r.status === 204) {
        return res.status(200).json({ source: 'NOAA AviationWeather.gov', fetchedAt, data: [] });
      }
      if (!r.ok) throw new Error(`AWC METAR error: ${r.status}`);
      const metars = await r.json();
      return res.status(200).json({ source: 'NOAA AviationWeather.gov', fetchedAt, data: metars });
    }

    if (type === 'nws') {
      if (!lat || !lon) return res.status(400).json({ error: 'Missing lat/lon' });
      const pointRes = await fetch(`https://api.weather.gov/points/${lat},${lon}`, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/geo+json' },
      });
      if (!pointRes.ok) throw new Error(`NWS points error: ${pointRes.status}`);
      const pointData = await pointRes.json();
      const gridUrl: string = pointData.properties.forecastGridData;

      const gridRes = await fetch(gridUrl, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/geo+json' },
      });
      if (!gridRes.ok) throw new Error(`NWS grid error: ${gridRes.status}`);
      const grid = await gridRes.json();
      const p = grid.properties;

      return res.status(200).json({
        source: 'NOAA National Weather Service',
        fetchedAt,
        data: {
          tempC: p.temperature?.values?.[0]?.value ?? null,
          dewpointC: p.dewpoint?.values?.[0]?.value ?? null,
          windDirectionDeg: p.windDirection?.values?.[0]?.value ?? null,
          windSpeedKmh: p.windSpeed?.values?.[0]?.value ?? null,
          windGustKmh: p.windGust?.values?.[0]?.value ?? null,
          skyCoverPct: p.skyCover?.values?.[0]?.value ?? null,
        },
      });
    }

    return res.status(400).json({ error: 'Invalid type. Use airspace | tfr | metar | nws' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown upstream error';
    return res.status(502).json({ error: message, fetchedAt });
  }
}
