import { type AircraftProfile, checkStripClearance } from './flightPhysics';

export interface PitStop {
  code: string;
  name: string;
  lat: number;
  lon: number;
  surface: 'TURF' | 'ASPHALT';
  runwayWidthFt: number;
  runwayLengthFt: number;
  fuelTypes: ('mogas_e0' | '100ll' | 'jet_a' | 'electric')[];
  freePublic: boolean;
  notes: string;
}

export interface HazardCircle {
  id: string;
  name: string;
  kind: 'CLASS_B' | 'CLASS_C' | 'CONGESTED' | 'MOUNTAIN_RIDGE';
  lat: number;
  lon: number;
  radiusMi: number;
  ridgeOrientationDeg?: number;
}

// Starter public-use & ultralight-friendly corridor strips (GA -> Appalachian/Piedmont -> NY)
export const STARTER_PIT_STOPS: PitStop[] = [
  { code: 'KAJR', name: 'Habersham County (Cornelia, GA)', lat: 34.4998, lon: -83.5567, surface: 'ASPHALT', runwayWidthFt: 100, runwayLengthFt: 5500, fuelTypes: ['100ll', 'jet_a', 'mogas_e0'], freePublic: true, notes: 'Untowered public field • Mogas 0.6 mi walk' },
  { code: 'KGVL', name: 'Lee Gilmer Memorial (Gainesville, GA)', lat: 34.2726, lon: -83.8302, surface: 'ASPHALT', runwayWidthFt: 100, runwayLengthFt: 5500, fuelTypes: ['100ll', 'jet_a'], freePublic: true, notes: 'Untowered • Self-serve 100LL' },
  { code: 'KTOC', name: 'Toccoa RG Letourneau (GA)', lat: 34.5929, lon: -83.2965, surface: 'ASPHALT', runwayWidthFt: 100, runwayLengthFt: 5008, fuelTypes: ['100ll', 'mogas_e0'], freePublic: true, notes: 'Friendly light-sport field • Near gas station' },
  { code: '24A', name: 'Jackson County (Sylva, NC)', lat: 35.3172, lon: -83.2096, surface: 'ASPHALT', runwayWidthFt: 60, runwayLengthFt: 3212, fuelTypes: ['100ll'], freePublic: true, notes: 'Mountain ridge field — watch cross-ridge winds!' },
  { code: '0A7', name: 'Hendersonville Turf/Paved (NC)', lat: 35.3075, lon: -82.4332, surface: 'ASPHALT', runwayWidthFt: 50, runwayLengthFt: 3075, fuelTypes: ['100ll', 'mogas_e0'], freePublic: true, notes: 'Popular ultralight/LSA stop' },
  { code: 'KMWK', name: 'Mount Airy / Surry County (NC)', lat: 36.4597, lon: -80.5530, surface: 'ASPHALT', runwayWidthFt: 75, runwayLengthFt: 4301, fuelTypes: ['100ll', 'jet_a'], freePublic: true, notes: 'Piedmont corridor refueling stop' },
  { code: 'KW13', name: 'Eagle Nest (Waynesboro, VA)', lat: 38.0770, lon: -78.9445, surface: 'ASPHALT', runwayWidthFt: 50, runwayLengthFt: 2004, fuelTypes: ['100ll', 'mogas_e0'], freePublic: true, notes: 'Shenandoah Valley stop — check Blue Ridge rotor' },
  { code: 'W29', name: 'Bay Bridge (Stevensville, MD)', lat: 38.9765, lon: -76.3300, surface: 'ASPHALT', runwayWidthFt: 60, runwayLengthFt: 2713, fuelTypes: ['100ll'], freePublic: true, notes: 'Outside DC SFRA — verify TFRs before departing' },
  { code: 'N40', name: 'Sky Manor (Pittstown, NJ)', lat: 40.5659, lon: -74.9795, surface: 'ASPHALT', runwayWidthFt: 50, runwayLengthFt: 2900, fuelTypes: ['100ll', 'mogas_e0'], freePublic: true, notes: 'Classic grass-edge GA/LSA pit stop west of NYC Class B' },
  { code: '1B1', name: 'Columbia County (Hudson, NY)', lat: 42.2913, lon: -73.7103, surface: 'ASPHALT', runwayWidthFt: 100, runwayLengthFt: 5350, fuelTypes: ['100ll', 'jet_a'], freePublic: true, notes: 'Hudson Valley gateway north of NYC' },
];

// Built-in fallback hazard circles (augmented live by FAA ADDS GeoJSON on map)
export const STARTER_HAZARDS: HazardCircle[] = [
  { id: 'atl-b', name: 'Atlanta Class B Core', kind: 'CLASS_B', lat: 33.6407, lon: -84.4277, radiusMi: 26 },
  { id: 'clt-b', name: 'Charlotte Class B Core', kind: 'CLASS_B', lat: 35.2140, lon: -80.9431, radiusMi: 22 },
  { id: 'dc-sfra', name: 'Washington DC SFRA / Class B', kind: 'CLASS_B', lat: 38.8951, lon: -77.0364, radiusMi: 32 },
  { id: 'nyc-b', name: 'New York Class B Core', kind: 'CLASS_B', lat: 40.6895, lon: -74.1745, radiusMi: 24 },
  { id: 'blood-mtn', name: 'Blue Ridge / Blood Mtn Ridge', kind: 'MOUNTAIN_RIDGE', lat: 34.7398, lon: -83.9369, radiusMi: 12, ridgeOrientationDeg: 55 },
  { id: 'shen-ridge', name: 'Blue Ridge Escarpment (VA)', kind: 'MOUNTAIN_RIDGE', lat: 38.15, lon: -78.75, radiusMi: 18, ridgeOrientationDeg: 40 },
  { id: 'gvl-town', name: 'Gainesville Congested Area', kind: 'CONGESTED', lat: 34.2979, lon: -83.8241, radiusMi: 4.5 },
  { id: 'avl-c', name: 'Asheville Class C', kind: 'CLASS_C', lat: 35.4362, lon: -82.5418, radiusMi: 11 },
];

export function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function bearingDegrees(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const y = Math.sin(((lon2 - lon1) * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.cos(((lon2 - lon1) * Math.PI) / 180);
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

export interface PlannedRouteResult {
  waypoints: [number, number][]; // [lon, lat]
  totalMiles: number;
  estimatedHours: number;
  selectedPitStops: (PitStop & { legMiles: number; clearanceWarning: string | null })[];
  avoidedHazards: string[];
}

// Grid-based A* pathfinder avoiding restricted airspace, congested zones & severe mountain ridges
export function computeSafeVfrRoute(
  start: [number, number], // [lat, lon]
  end: [number, number],   // [lat, lon]
  profile: AircraftProfile,
  safeRangeMiles: number,
  avoidMountainRidges: boolean
): PlannedRouteResult {
  const avoidControlled =
    profile.category === 'part103_ultralight' ||
    profile.category === 'paramotor' ||
    !profile.hasRadioTransponder;
  const avoidCongested =
    profile.category === 'part103_ultralight' || profile.category === 'paramotor';

  const pad = 1.2;
  const minLat = Math.min(start[0], end[0]) - pad;
  const maxLat = Math.max(start[0], end[0]) + pad;
  const minLon = Math.min(start[1], end[1]) - pad;
  const maxLon = Math.max(start[1], end[1]) + pad;

  const cols = 38;
  const rows = 38;
  const dLat = (maxLat - minLat) / rows;
  const dLon = (maxLon - minLon) / cols;

  const toGrid = (lat: number, lon: number): [number, number] => [
    Math.max(0, Math.min(rows - 1, Math.round((lat - minLat) / dLat))),
    Math.max(0, Math.min(cols - 1, Math.round((lon - minLon) / dLon))),
  ];
  const toCoord = (r: number, c: number): [number, number] => [minLat + r * dLat, minLon + c * dLon];

  const [sr, sc] = toGrid(start[0], start[1]);
  const [er, ec] = toGrid(end[0], end[1]);
  const key = (r: number, c: number) => `${r},${c}`;

  const avoidedSet = new Set<string>();

  const cellPenalty = (r: number, c: number): number => {
    const [lat, lon] = toCoord(r, c);
    let penalty = 1;
    for (const h of STARTER_HAZARDS) {
      const dist = haversineMiles(lat, lon, h.lat, h.lon);
      if (dist <= h.radiusMi) {
        if ((h.kind === 'CLASS_B' || h.kind === 'CLASS_C') && avoidControlled) {
          avoidedSet.add(h.name);
          return Infinity;
        }
        if (h.kind === 'CONGESTED' && avoidCongested) {
          avoidedSet.add(h.name);
          penalty += 18;
        }
        if (h.kind === 'MOUNTAIN_RIDGE' && avoidMountainRidges) {
          avoidedSet.add(h.name);
          penalty += 10;
        }
      }
    }
    return penalty;
  };

  const open: [number, number][] = [[sr, sc]];
  const cameFrom = new Map<string, [number, number]>();
  const gScore = new Map<string, number>([[key(sr, sc), 0]]);
  const fScore = new Map<string, number>([[key(sr, sc), Math.hypot(er - sr, ec - sc)]]);
  const closed = new Set<string>();

  const dirs = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ];

  let reached = false;
  while (open.length > 0) {
    open.sort((a, b) => (fScore.get(key(a[0], a[1])) ?? 1e9) - (fScore.get(key(b[0], b[1])) ?? 1e9));
    const [cr, cc] = open.shift()!;
    const ck = key(cr, cc);
    if (cr === er && cc === ec) {
      reached = true;
      break;
    }
    closed.add(ck);

    for (const [dr, dc] of dirs) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const nk = key(nr, nc);
      if (closed.has(nk)) continue;

      const pen = nr === er && nc === ec ? 1 : cellPenalty(nr, nc);
      if (!Number.isFinite(pen)) continue;

      const stepCost = Math.hypot(dr, dc) * pen;
      const tentativeG = (gScore.get(ck) ?? 1e9) + stepCost;
      if (tentativeG < (gScore.get(nk) ?? 1e9)) {
        cameFrom.set(nk, [cr, cc]);
        gScore.set(nk, tentativeG);
        fScore.set(nk, tentativeG + Math.hypot(er - nr, ec - nc));
        if (!open.some(([r, c]) => r === nr && c === nc)) {
          open.push([nr, nc]);
        }
      }
    }
  }

  const rawCoords: [number, number][] = [];
  if (reached) {
    let curr: [number, number] | undefined = [er, ec];
    while (curr) {
      const [lat, lon] = toCoord(curr[0], curr[1]);
      rawCoords.push([lon, lat]);
      curr = cameFrom.get(key(curr[0], curr[1]));
    }
    rawCoords.reverse();
    rawCoords[0] = [start[1], start[0]];
    rawCoords[rawCoords.length - 1] = [end[1], end[0]];
  } else {
    rawCoords.push([start[1], start[0]], [end[1], end[0]]);
  }

  let totalMiles = 0;
  for (let i = 1; i < rawCoords.length; i++) {
    totalMiles += haversineMiles(rawCoords[i - 1][1], rawCoords[i - 1][0], rawCoords[i][1], rawCoords[i][0]);
  }

  // Automatic Pit-Stop Slicer based on aircraft fuel range
  const legMax = Math.max(25, safeRangeMiles * 0.85);
  const selectedPitStops: (PitStop & { legMiles: number; clearanceWarning: string | null })[] = [];
  let accumMi = 0;
  const usedCodes = new Set<string>();

  for (let i = 1; i < rawCoords.length; i++) {
    accumMi += haversineMiles(rawCoords[i - 1][1], rawCoords[i - 1][0], rawCoords[i][1], rawCoords[i][0]);
    if (accumMi >= legMax) {
      const [lon, lat] = rawCoords[i];
      let best: PitStop | null = null;
      let bestDist = Infinity;
      for (const stop of STARTER_PIT_STOPS) {
        if (usedCodes.has(stop.code)) continue;
        const d = haversineMiles(lat, lon, stop.lat, stop.lon);
        if (d < bestDist && d < 95) {
          bestDist = d;
          best = stop;
        }
      }
      if (best) {
        usedCodes.add(best.code);
        const clearance = checkStripClearance(profile.wingspanFt, best.runwayWidthFt);
        selectedPitStops.push({
          ...best,
          legMiles: Math.round(accumMi),
          clearanceWarning: clearance.badge,
        });
        accumMi = 0;
      }
    }
  }

  const cruiseMph = Math.max(15, profile.cruiseSpeedKts * 1.15078);
  return {
    waypoints: rawCoords,
    totalMiles: Math.round(totalMiles),
    estimatedHours: Number((totalMiles / cruiseMph).toFixed(1)),
    selectedPitStops,
    avoidedHazards: Array.from(avoidedSet),
  };
}
