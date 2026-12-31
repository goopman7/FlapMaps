export interface FlightLogEntry {
  id: string;
  dateIso: string;
  aircraftId: string;
  aircraftName: string;
  wasSimFlight: boolean;
  departureCode: string;
  departureName: string;
  arrivalCode: string;
  arrivalName: string;
  visitedStops: string[];
  distanceMiles: number;
  durationMinutes: number;
  startFuelGal: number;
  estimatedBurnGal: number;
  actualBurnGal: number | null;
  actualMpg: number | null;
  actualGph: number | null;
  notes: string;
}

export interface LogbookLocationStat {
  code: string;
  visits: number;
}

export interface LogbookSummary {
  flightCount: number;
  totalMiles: number;
  totalMinutes: number;
  avgActualMpg: number | null;
  avgActualGph: number | null;
  locations: LogbookLocationStat[];
}

const LOGBOOK_STORAGE_KEY = 'flapmaps_logbook_v1';

export function loadFlightLogbook(): FlightLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOGBOOK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FlightLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveFlightLogbook(entries: FlightLogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOGBOOK_STORAGE_KEY, JSON.stringify(entries.slice(0, 300)));
  } catch {
    // Ignore storage quota issues
  }
}

export function createFlightLogEntry(params: {
  aircraftId: string;
  aircraftName: string;
  wasSimFlight: boolean;
  departureCode: string;
  departureName: string;
  arrivalCode: string;
  arrivalName: string;
  visitedStops: string[];
  distanceMiles: number;
  durationMinutes: number;
  startFuelGal: number;
  estimatedBurnGal: number;
  actualBurnGal: number | null;
  notes?: string;
}): FlightLogEntry {
  const dist = Math.max(0, Number(params.distanceMiles.toFixed(1)));
  const durMin = Math.max(1, Math.round(params.durationMinutes));
  const actualBurn =
    params.actualBurnGal !== null && Number.isFinite(params.actualBurnGal) && params.actualBurnGal > 0.01
      ? Number(params.actualBurnGal.toFixed(2))
      : null;

  const actualMpg =
    actualBurn && dist >= 0.2 ? Number((dist / actualBurn).toFixed(1)) : null;
  const actualGph =
    actualBurn && durMin >= 2 ? Number((actualBurn / (durMin / 60)).toFixed(2)) : null;

  const uniqueStops = Array.from(
    new Set(
      [params.departureCode, ...params.visitedStops, params.arrivalCode]
        .map((c) => c.trim().toUpperCase())
        .filter((c) => c.length > 0 && c !== 'GPS')
    )
  );

  return {
    id: `flt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dateIso: new Date().toISOString(),
    aircraftId: params.aircraftId,
    aircraftName: params.aircraftName,
    wasSimFlight: params.wasSimFlight,
    departureCode: params.departureCode || 'GPS',
    departureName: params.departureName || 'Start Position',
    arrivalCode: params.arrivalCode || 'GPS',
    arrivalName: params.arrivalName || 'Landing Point',
    visitedStops: uniqueStops,
    distanceMiles: dist,
    durationMinutes: durMin,
    startFuelGal: Number(params.startFuelGal.toFixed(2)),
    estimatedBurnGal: Number(params.estimatedBurnGal.toFixed(2)),
    actualBurnGal: actualBurn,
    actualMpg,
    actualGph,
    notes: (params.notes ?? '').trim(),
  };
}

export function summarizeLogbook(entries: FlightLogEntry[], includeSim: boolean): LogbookSummary {
  const filtered = includeSim ? entries : entries.filter((e) => !e.wasSimFlight);
  let totalMiles = 0;
  let totalMinutes = 0;
  let fuelMilesSum = 0;
  let fuelBurnSum = 0;
  let gphSum = 0;
  let gphCount = 0;
  const locCounts: Record<string, number> = {};

  for (const e of filtered) {
    totalMiles += e.distanceMiles;
    totalMinutes += e.durationMinutes;
    if (e.actualBurnGal && e.actualBurnGal > 0.02 && e.distanceMiles >= 0.2) {
      fuelMilesSum += e.distanceMiles;
      fuelBurnSum += e.actualBurnGal;
    }
    if (e.actualGph && e.actualGph > 0.05) {
      gphSum += e.actualGph;
      gphCount += 1;
    }
    for (const code of e.visitedStops) {
      if (!code || code === 'GPS') continue;
      locCounts[code] = (locCounts[code] ?? 0) + 1;
    }
  }

  const locations = Object.entries(locCounts)
    .map(([code, visits]) => ({ code, visits }))
    .sort((a, b) => b.visits - a.visits || a.code.localeCompare(b.code));

  return {
    flightCount: filtered.length,
    totalMiles: Number(totalMiles.toFixed(1)),
    totalMinutes,
    avgActualMpg: fuelBurnSum > 0.02 ? Number((fuelMilesSum / fuelBurnSum).toFixed(1)) : null,
    avgActualGph: gphCount > 0 ? Number((gphSum / gphCount).toFixed(2)) : null,
    locations,
  };
}

export function exportLogbookCsv(entries: FlightLogEntry[]): string {
  const header = [
    'Date',
    'Mode',
    'Aircraft',
    'From',
    'To',
    'Visited Stops',
    'Distance (MI)',
    'Duration (MIN)',
    'Predicted Burn (GAL)',
    'Actual Burn (GAL)',
    'Actual MPG',
    'Actual GPH',
    'Notes',
  ].join(',');

  const esc = (v: string | number | null) => {
    const s = v === null || v === undefined ? '' : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };

  const rows = entries.map((e) =>
    [
      esc(e.dateIso),
      esc(e.wasSimFlight ? 'SIM' : 'REAL'),
      esc(e.aircraftName),
      esc(`${e.departureCode} (${e.departureName})`),
      esc(`${e.arrivalCode} (${e.arrivalName})`),
      esc(e.visitedStops.join(' / ')),
      esc(e.distanceMiles),
      esc(e.durationMinutes),
      esc(e.estimatedBurnGal),
      esc(e.actualBurnGal),
      esc(e.actualMpg),
      esc(e.actualGph),
      esc(e.notes),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}
