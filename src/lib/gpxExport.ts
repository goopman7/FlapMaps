import type { FlightLogEntry } from './flightLogbook';
import type { PitStop } from './flightRouter';

function escXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function triggerGpxDownload(xml: string, filename: string): void {
  const blob = new Blob([xml], { type: 'application/gpx+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportRouteToGpx(params: {
  aircraftName: string;
  origin: [number, number];
  destination: [number, number];
  destinationLabel: string;
  waypoints: [number, number][];
  pitStops: PitStop[];
  totalMiles: number;
}): void {
  const nowIso = new Date().toISOString();
  const routeName = `FlapMaps VFR Route to ${params.destinationLabel} (${params.totalMiles} MI)`;

  const wptsXml: string[] = [
    `  <wpt lat="${params.origin[0].toFixed(5)}" lon="${params.origin[1].toFixed(5)}"><name>DEP</name><desc>Departure Point (${escXml(params.aircraftName)})</desc></wpt>`,
  ];

  params.pitStops.forEach((s, idx) => {
    wptsXml.push(
      `  <wpt lat="${s.lat.toFixed(5)}" lon="${s.lon.toFixed(5)}"><name>${escXml(s.code || `STOP${idx + 1}`)}</name><desc>${escXml(`${s.name} | ${s.surface} ${s.runwayLengthFt}ft | CTAF ${s.ctafFreq}`)}</desc></wpt>`
    );
  });

  wptsXml.push(
    `  <wpt lat="${params.destination[0].toFixed(5)}" lon="${params.destination[1].toFixed(5)}"><name>DEST</name><desc>${escXml(params.destinationLabel)}</desc></wpt>`
  );

  const rteptsXml = params.waypoints
    .map(
      ([lat, lon], idx) =>
        `    <rtept lat="${lat.toFixed(5)}" lon="${lon.toFixed(5)}"><name>WP${idx + 1}</name></rtept>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="FlapMaps VFR Companion" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escXml(routeName)}</name>
    <desc>Supplemental VFR planning route exported from FlapMaps. Verify FAA charts, TFRs, and NOTAMs prior to flight.</desc>
    <time>${nowIso}</time>
  </metadata>
${wptsXml.join('\n')}
  <rte>
    <name>${escXml(routeName)}</name>
${rteptsXml}
  </rte>
</gpx>
`;

  const slug =
    params.destinationLabel
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28) || 'route';
  triggerGpxDownload(xml, `flapmaps-${slug.toLowerCase()}.gpx`);
}

export function exportLogbookSummaryToGpx(entries: FlightLogEntry[]): void {
  const nowIso = new Date().toISOString();
  const wpts = entries
    .map(
      (e, idx) =>
        `  <!-- Flight ${idx + 1}: ${escXml(e.dateIso.slice(0, 10))} | ${escXml(e.aircraftName)} | ${escXml(e.departureCode)} -> ${escXml(e.arrivalCode)} | ${e.distanceMiles} mi | ${e.durationMinutes} min | ${e.fuelUsedGal} gal -->`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="FlapMaps Flight Logbook" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>FlapMaps Flight Logbook Archive (${entries.length} flights)</name>
    <time>${nowIso}</time>
  </metadata>
${wpts}
</gpx>
`;
  triggerGpxDownload(xml, `flapmaps-logbook-${nowIso.slice(0, 10)}.gpx`);
}
