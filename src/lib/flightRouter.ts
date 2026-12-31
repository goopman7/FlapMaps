import type { AircraftProfile } from './flightPhysics';

export interface PitStop {
  code: string;
  name: string;
  lat: number;
  lon: number;
  fuelType: string;
  ctafFreq: string;
  elevationFt: number;
  notes: string;
  legMiles?: number;
  clearanceWarning?: string;
}

export interface HazardZone {
  id: string;
  name: string;
  lat: number;
  lon: number;
  radiusMiles: number;
  kind: 'class_b' | 'class_c' | 'class_d' | 'congested' | 'ridge_rotor';
  floorFt: string;
  ceilingFt: string;
  description: string;
}

export interface SafeRouteResult {
  waypoints: [number, number][];
  totalMiles: number;
  estimatedHours: number;
  selectedPitStops: PitStop[];
  avoidedHazards: string[];
}

export const STARTER_PIT_STOPS: PitStop[] = [
  {
    code: 'KAJR',
    name: 'Habersham County',
    lat: 34.4998,
    lon: -83.5567,
    fuelType: '100LL / Mogas nearby',
    ctafFreq: '122.8 MHz',
    elevationFt: 1448,
    notes: 'Friendly North GA uncontrolled field, open ramp access.',
  },
  {
    code: 'KGVL',
    name: 'Lee Gilmer Memorial',
    lat: 34.2726,
    lon: -83.8302,
    fuelType: '100LL / Jet-A',
    ctafFreq: '123.075 MHz',
    elevationFt: 1276,
    notes: 'Watch Lake Lanier weekend traffic and city congested area.',
  },
  {
    code: 'KTOC',
    name: 'Toccoa RG Letourneau',
    lat: 34.5929,
    lon: -83.2965,
    fuelType: '100LL / Ethanol-free Mogas 0.3 mi',
    ctafFreq: '122.8 MHz',
    elevationFt: 996,
    notes: 'Great ultralight-friendly uncontrolled stop.',
  },
  {
    code: 'KDZJ',
    name: 'Blairsville Airport',
    lat: 34.8543,
    lon: -84.0005,
    fuelType: '100LL',
    ctafFreq: '122.8 MHz',
    elevationFt: 1911,
    notes: 'Mountain valley airport — check ridge wind before crossing Blood Mtn.',
  },
  {
    code: 'KCEU',
    name: 'Oconee County Regional',
    lat: 34.672,
    lon: -82.8868,
    fuelType: '100LL / Self-Serve',
    ctafFreq: '122.7 MHz',
    elevationFt: 891,
    notes: 'Easy Piedmont fuel stop south of Blue Ridge escarpment.',
  },
  {
    code: 'KMRN',
    name: 'Foothills Regional',
    lat: 35.8202,
    lon: -81.6114,
    fuelType: '100LL',
    ctafFreq: '122.7 MHz',
    elevationFt: 1270,
    notes: 'Clear of Charlotte Class B; good foothills fuel stop.',
  },
  {
    code: 'KSVH',
    name: 'Statesville Regional',
    lat: 35.7651,
    lon: -80.9539,
    fuelType: '100LL / Self-Serve',
    ctafFreq: '122.725 MHz',
    elevationFt: 965,
    notes: 'Stay north of CLT Class B veil.',
  },
  {
    code: 'KSHD',
    name: 'Shenandoah Valley',
    lat: 38.2638,
    lon: -78.8964,
    fuelType: '100LL',
    ctafFreq: '123.0 MHz',
    elevationFt: 1201,
    notes: 'Scenic valley corridor away from DC SFRA.',
  },
  {
    code: 'N40',
    name: 'Sky Manor Airport',
    lat: 40.5659,
    lon: -74.9795,
    fuelType: '100LL / Mogas',
    ctafFreq: '122.8 MHz',
    elevationFt: 560,
    notes: 'Classic VFR light-sport gateway outside NYC Class B.',
  },
];

export const STARTER_HAZARD_ZONES: HazardZone[] = [
  {
    id: 'atl-class-b',
    name: 'Atlanta Class B Airspace',
    lat: 33.6407,
    lon: -84.4277,
    radiusMiles: 26,
    kind: 'class_b',
    floorFt: 'SFC / 2,500',
    ceilingFt: '12,500 MSL',
    description: 'Class B Mode C veil — Part 103 prohibited without prior ATC authorization.',
  },
  {
    id: 'gvl-congested',
    name: 'Gainesville Congested Area',
    lat: 34.2979,
    lon: -83.8241,
    radiusMiles: 4.5,
    kind: 'congested',
    floorFt: 'SFC',
    ceilingFt: '1,500 AGL',
    description: 'FAA Part 103.15 prohibits ultralight flight over congested city areas.',
  },
  {
    id: 'blood-mtn-rotor',
    name: 'Blood Mountain Ridge Rotor',
    lat: 34.7398,
    lon: -83.9369,
    radiusMiles: 5.5,
    kind: 'ridge_rotor',
    floorFt: 'SFC',
    ceilingFt: '5,500 MSL',
    description: '4,458 ft Appalachian ridge — strong updrafts windward and leeward sink in NW wind.',
  },
  {
    id: 'gsp-class-c',
    name: 'Greenville-Spartanburg Class C',
    lat: 34.8957,
    lon: -82.2189,
    radiusMiles: 10,
    kind: 'class_c',
    floorFt: 'SFC / 2,200',
    ceilingFt: '5,000 MSL',
    description: 'Class C controlled airspace — two-way radio or prior Part 103 ATC clearance required.',
  },
  {
    id: 'clt-class-b',
    name: 'Charlotte Class B Airspace',
    lat: 35.214,
    lon: -80.9431,
    radiusMiles: 22,
    kind: 'class_b',
    floorFt: 'SFC / 3,000',
    ceilingFt: '10,000 MSL',
    description: 'Class B airspace — stay north/west along foothills VFR corridor.',
  },
];

export function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function bearingDegrees(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

export function interpolatePoint(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  fraction: number
): [number, number] {
  const t = Math.max(0, Math.min(1, fraction));
  return [lat1 + (lat2 - lat1) * t, lon1 + (lon2 - lon1) * t];
}

function pointToSegmentMiles(
  pLat: number,
  pLon: number,
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number
): number {
  const dx = bLon - aLon;
  const dy = bLat - aLat;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return haversineMiles(pLat, pLon, aLat, aLon);
  let t = ((pLon - aLon) * dx + (pLat - aLat) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projLat = aLat + t * dy;
  const projLon = aLon + t * dx;
  return haversineMiles(pLat, pLon, projLat, projLon);
}

export function computeSafeVfrRoute(
  start: [number, number],
  dest: [number, number],
  aircraft: AircraftProfile,
  safeRangeMiles: number,
  avoidCongested: boolean
): SafeRouteResult {
  const avoidedHazards: string[] = [];
  const waypoints: [number, number][] = [start];

  // Check if direct leg clips a hazard zone and nudge around it
  for (const hz of STARTER_HAZARD_ZONES) {
    if (!avoidCongested && hz.kind === 'congested') continue;
    const dist = pointToSegmentMiles(hz.lat, hz.lon, start[0], start[1], dest[0], dest[1]);
    const distToStart = haversineMiles(hz.lat, hz.lon, start[0], start[1]);
    const distToDest = haversineMiles(hz.lat, hz.lon, dest[0], dest[1]);
    if (dist < hz.radiusMiles && distToStart > hz.radiusMiles && distToDest > hz.radiusMiles) {
      avoidedHazards.push(hz.name);
      // Offset waypoint north-west of hazard perimeter
      const offsetDeg = (hz.radiusMiles + 2.5) / 69;
      waypoints.push([hz.lat + offsetDeg * 0.75, hz.lon - offsetDeg * 0.65]);
    }
  }

  waypoints.push(dest);

  // Measure total route distance
  let totalMiles = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    totalMiles += haversineMiles(
      waypoints[i][0],
      waypoints[i][1],
      waypoints[i + 1][0],
      waypoints[i + 1][1]
    );
  }

  // Auto-slice fuel pit stops if trip exceeds safe range
  const selectedPitStops: PitStop[] = [];
  const maxLeg = Math.max(20, safeRangeMiles * 0.85);

  if (totalMiles > maxLeg) {
    let cursor = start;
    const usedCodes = new Set<string>();

    for (let guard = 0; guard < 6; guard++) {
      const remaining = haversineMiles(cursor[0], cursor[1], dest[0], dest[1]);
      if (remaining <= maxLeg) break;

      const candidates = STARTER_PIT_STOPS.filter((s) => !usedCodes.has(s.code))
        .map((s) => {
          const legDist = haversineMiles(cursor[0], cursor[1], s.lat, s.lon);
          const toDest = haversineMiles(s.lat, s.lon, dest[0], dest[1]);
          return { stop: s, legDist, toDest };
        })
        .filter((c) => c.legDist <= maxLeg && c.toDest < remaining - 8)
        .sort((a, b) => a.toDest - b.toDest);

      if (candidates.length === 0) break;
      const chosen = candidates[0];
      usedCodes.add(chosen.stop.code);
      selectedPitStops.push({
        ...chosen.stop,
        legMiles: Math.round(chosen.legDist),
        clearanceWarning:
          aircraft.category === 'part103' && chosen.stop.code === 'KGVL'
            ? 'Stay clear of Gainesville congested area south of field.'
            : undefined,
      });
      cursor = [chosen.stop.lat, chosen.stop.lon];
    }
  }

  // Rebuild ordered waypoints if pit stops were selected
  const finalWaypoints: [number, number][] =
    selectedPitStops.length > 0
      ? [start, ...selectedPitStops.map((s): [number, number] => [s.lat, s.lon]), dest]
      : waypoints;

  let finalMiles = 0;
  for (let i = 0; i < finalWaypoints.length - 1; i++) {
    finalMiles += haversineMiles(
      finalWaypoints[i][0],
      finalWaypoints[i][1],
      finalWaypoints[i + 1][0],
      finalWaypoints[i + 1][1]
    );
  }

  const speedMph = Math.max(18, aircraft.cruiseSpeedKts * 1.15078);
  const estimatedHours = Number((finalMiles / speedMph).toFixed(1));

  return {
    waypoints: finalWaypoints,
    totalMiles: Math.round(finalMiles),
    estimatedHours,
    selectedPitStops,
    avoidedHazards,
  };
}
