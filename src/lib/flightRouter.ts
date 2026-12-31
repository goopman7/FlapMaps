import type { AircraftProfile } from './flightPhysics';

export interface PitStop {
  code: string;
  name: string;
  lat: number;
  lon: number;
  fuelType: string;
  ctafFreq: string;
  elevationFt: number;
  surface: 'Paved' | 'Turf / Grass' | 'Open Field';
  isFreeLanding: boolean;
  landingFeeNote: string;
  ultralightFriendly: boolean;
  safetyScore: number;
  notes: string;
  legMiles?: number;
  clearanceWarning?: string;
}

export type HazardKind =
  | 'restricted'
  | 'class_b'
  | 'class_c'
  | 'class_d'
  | 'congested'
  | 'ridge_rotor';

export interface HazardZone {
  id: string;
  name: string;
  lat: number;
  lon: number;
  radiusMiles: number;
  kind: HazardKind;
  floorFt: string;
  ceilingFt: string;
  description: string;
}

export interface AirspacePermission {
  status: 'PROHIBITED' | 'CLEARANCE_REQ' | 'CAUTION';
  allowed: boolean;
  mustAvoidInRouter: boolean;
  shortVerdict: string;
  detailMessage: string;
  spokenVerdict: string;
}

export interface ProximityAlert {
  zone: HazardZone;
  distanceToEdgeMiles: number;
  inside: boolean;
  permission: AirspacePermission;
}

export interface SafeLandingSnapResult {
  snapped: boolean;
  lat: number;
  lon: number;
  landingZone: PitStop | null;
  snapDistanceMiles: number;
  reason: string;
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
    name: 'Habersham County Airport',
    lat: 34.4998,
    lon: -83.5567,
    fuelType: '100LL / Mogas nearby',
    ctafFreq: '122.8 MHz',
    elevationFt: 1448,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE public ramp & tie-down',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Uncontrolled North GA public field with open approaches.',
  },
  {
    code: 'KTOC',
    name: 'Toccoa RG Letourneau',
    lat: 34.5929,
    lon: -83.2965,
    fuelType: '100LL / Ethanol-free Mogas 0.3 mi',
    ctafFreq: '122.8 MHz',
    elevationFt: 996,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE public landing',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Ultralight-friendly uncontrolled stop clear of congested areas.',
  },
  {
    code: 'KDZJ',
    name: 'Blairsville Airport',
    lat: 34.8543,
    lon: -84.0005,
    fuelType: '100LL Self-Serve',
    ctafFreq: '122.8 MHz',
    elevationFt: 1911,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE public landing',
    ultralightFriendly: true,
    safetyScore: 8,
    notes: 'Mountain valley airport — watch ridge winds on Blood Mtn approach.',
  },
  {
    code: '9A0',
    name: 'Lumpkin County / Wimpy Field',
    lat: 34.5768,
    lon: -83.9912,
    fuelType: 'No fuel (Mogas 1 mi)',
    ctafFreq: '122.9 MHz',
    elevationFt: 1320,
    surface: 'Turf / Grass',
    isFreeLanding: true,
    landingFeeNote: 'FREE grass strip / ultralight LZ',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Quiet uncontrolled grass strip ideal for ultralights & paramotors.',
  },
  {
    code: 'KCEU',
    name: 'Oconee County Regional',
    lat: 34.672,
    lon: -82.8868,
    fuelType: '100LL / Self-Serve',
    ctafFreq: '122.7 MHz',
    elevationFt: 891,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE public ramp',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Wide Piedmont approaches south of the Blue Ridge escarpment.',
  },
  {
    code: 'KJCA',
    name: 'Jackson County Airport',
    lat: 34.175,
    lon: -83.5616,
    fuelType: '100LL Self-Serve',
    ctafFreq: '122.7 MHz',
    elevationFt: 951,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE public landing',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Clean rural uncontrolled airport south of Gainesville.',
  },
  {
    code: 'KGVL',
    name: 'Lee Gilmer Memorial',
    lat: 34.2726,
    lon: -83.8302,
    fuelType: '100LL / Jet-A',
    ctafFreq: '123.075 MHz',
    elevationFt: 1276,
    surface: 'Paved',
    isFreeLanding: false,
    landingFeeNote: 'FBO ramp fee may apply',
    ultralightFriendly: false,
    safetyScore: 6,
    notes: 'Busy Lake Lanier traffic and borders Gainesville congested area.',
  },
  {
    code: '24A',
    name: 'Jackson County / Sylva Field',
    lat: 35.3171,
    lon: -83.2098,
    fuelType: '100LL Self-Serve',
    ctafFreq: '122.8 MHz',
    elevationFt: 2857,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE public mountain ramp',
    ultralightFriendly: true,
    safetyScore: 8,
    notes: 'Scenic Western NC strip; check density altitude in summer.',
  },
  {
    code: 'KMRN',
    name: 'Foothills Regional',
    lat: 35.8202,
    lon: -81.6114,
    fuelType: '100LL',
    ctafFreq: '122.7 MHz',
    elevationFt: 1270,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE public landing',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Clear of Charlotte Class B; great foothills fuel stop.',
  },
  {
    code: 'KSVH',
    name: 'Statesville Regional',
    lat: 35.7651,
    lon: -80.9539,
    fuelType: '100LL / Self-Serve',
    ctafFreq: '122.725 MHz',
    elevationFt: 965,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE public transient ramp',
    ultralightFriendly: true,
    safetyScore: 8,
    notes: 'Stay north of Charlotte Class B veil.',
  },
  {
    code: 'KSHD',
    name: 'Shenandoah Valley',
    lat: 38.2638,
    lon: -78.8964,
    fuelType: '100LL',
    ctafFreq: '123.0 MHz',
    elevationFt: 1201,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE GA tie-down',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Valley corridor well clear of DC SFRA.',
  },
  {
    code: 'N40',
    name: 'Sky Manor Airport',
    lat: 40.5659,
    lon: -74.9795,
    fuelType: '100LL / Mogas',
    ctafFreq: '122.8 MHz',
    elevationFt: 560,
    surface: 'Paved',
    isFreeLanding: true,
    landingFeeNote: 'FREE public light-sport field',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Classic VFR gateway outside NYC Class B.',
  },
];

export const STARTER_HAZARD_ZONES: HazardZone[] = [
  {
    id: 'atl-class-b',
    name: 'Atlanta Class B Airspace',
    lat: 33.6407,
    lon: -84.4277,
    radiusMiles: 24,
    kind: 'class_b',
    floorFt: 'SFC / 2,500',
    ceilingFt: '12,500 MSL',
    description: 'Class B Mode C veil — explicit ATC clearance required; Part 103 prohibited without prior auth.',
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
    description: 'FAA Part 103.15 forbids ultralight/paramotor flight over congested city areas.',
  },
  {
    id: 'merrill-restricted',
    name: 'Camp Merrill Military Ops / Restricted',
    lat: 34.6295,
    lon: -84.0885,
    radiusMiles: 3.8,
    kind: 'restricted',
    floorFt: 'SFC',
    ceilingFt: '6,000 MSL',
    description: 'Active military ranger training & parachute drop zone — forbidden fly area when hot.',
  },
  {
    id: 'blood-mtn-rotor',
    name: 'Blood Mountain Ridge Rotor',
    lat: 34.7398,
    lon: -83.9369,
    radiusMiles: 5.0,
    kind: 'ridge_rotor',
    floorFt: 'SFC',
    ceilingFt: '5,500 MSL',
    description: '4,458 ft Appalachian ridge — strong windward updrafts & severe leeward sink.',
  },
  {
    id: 'ahn-class-d',
    name: 'Athens Ben Epps Class D',
    lat: 33.9486,
    lon: -83.3263,
    radiusMiles: 4.6,
    kind: 'class_d',
    floorFt: 'SFC',
    ceilingFt: '3,300 MSL',
    description: 'Towered Class D airspace — two-way radio required; Part 103 needs prior ATC authorization.',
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
    description: 'Class C controlled airspace — two-way radio & Mode C required; Part 103 prohibited without prior auth.',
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

function destinationPoint(
  lat: number,
  lon: number,
  bearingDeg: number,
  distMiles: number
): [number, number] {
  const latDegPerMile = 1 / 69.0;
  const lonDegPerMile = 1 / (69.0 * Math.cos((lat * Math.PI) / 180));
  const rad = (bearingDeg * Math.PI) / 180;
  return [
    lat + Math.cos(rad) * distMiles * latDegPerMile,
    lon + Math.sin(rad) * distMiles * lonDegPerMile,
  ];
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

export function evaluateAirspacePermission(
  zone: HazardZone,
  aircraft: AircraftProfile
): AirspacePermission {
  const isPart103 = aircraft.category === 'part103' || aircraft.category === 'paramotor';
  const shortName = aircraft.name.split('(')[0].trim();

  if (zone.kind === 'restricted') {
    return {
      status: 'PROHIBITED',
      allowed: false,
      mustAvoidInRouter: true,
      shortVerdict: 'NOT ALLOWED (RESTRICTED)',
      detailMessage: `${shortName}: Prohibited without controlling agency clearance. Auto-routed around.`,
      spokenVerdict: `Not allowed in your ${shortName}. Stay clear.`,
    };
  }

  if (zone.kind === 'congested') {
    if (isPart103) {
      return {
        status: 'PROHIBITED',
        allowed: false,
        mustAvoidInRouter: true,
        shortVerdict: 'NOT ALLOWED (PART 103.15)',
        detailMessage: `${shortName}: FAA Part 103 forbids flight over congested areas. Auto-routed around.`,
        spokenVerdict: `Not allowed over congested areas in your ${shortName}.`,
      };
    }
    return {
      status: 'CAUTION',
      allowed: true,
      mustAvoidInRouter: false,
      shortVerdict: 'ALLOWED (MIN 1,000 FT AGL)',
      detailMessage: `${shortName}: Allowed above 1,000 ft over highest obstacle (14 CFR 91.119).`,
      spokenVerdict: `Allowed in your ${shortName} above 1,000 feet AGL.`,
    };
  }

  if (zone.kind === 'class_b') {
    if (isPart103) {
      return {
        status: 'PROHIBITED',
        allowed: false,
        mustAvoidInRouter: true,
        shortVerdict: 'NOT ALLOWED (NO PART 103)',
        detailMessage: `${shortName}: Forbidden in Class B without prior ATC authorization. Auto-routed around.`,
        spokenVerdict: `Not allowed in your ${shortName} without prior ATC authorization.`,
      };
    }
    return {
      status: 'CLEARANCE_REQ',
      allowed: true,
      mustAvoidInRouter: true,
      shortVerdict: 'ATC CLEARANCE + MODE C REQ',
      detailMessage: `${shortName}: Allowed ONLY with explicit "Cleared into Class B" + Mode C/ADS-B Out.`,
      spokenVerdict: `Explicit ATC clearance and transponder required in your ${shortName}.`,
    };
  }

  if (zone.kind === 'class_c') {
    if (isPart103) {
      return {
        status: 'PROHIBITED',
        allowed: false,
        mustAvoidInRouter: true,
        shortVerdict: 'NOT ALLOWED (PRIOR AUTH REQ)',
        detailMessage: `${shortName}: Class C forbidden without prior ATC authorization. Auto-routed around.`,
        spokenVerdict: `Not allowed in your ${shortName} without prior ATC authorization.`,
      };
    }
    return {
      status: 'CLEARANCE_REQ',
      allowed: true,
      mustAvoidInRouter: false,
      shortVerdict: 'ALLOWED W/ 2-WAY RADIO + ADS-B',
      detailMessage: `${shortName}: Allowed after establishing 2-way radio contact with Approach + Mode C.`,
      spokenVerdict: `Allowed in your ${shortName} with two-way radio and transponder.`,
    };
  }

  if (zone.kind === 'class_d') {
    if (isPart103) {
      return {
        status: 'PROHIBITED',
        allowed: false,
        mustAvoidInRouter: true,
        shortVerdict: 'NOT ALLOWED (PRIOR AUTH REQ)',
        detailMessage: `${shortName}: Towered Class D requires prior ATC authorization for Part 103.`,
        spokenVerdict: `Not allowed in your ${shortName} without prior tower authorization.`,
      };
    }
    return {
      status: 'CLEARANCE_REQ',
      allowed: true,
      mustAvoidInRouter: false,
      shortVerdict: 'ALLOWED W/ TOWER 2-WAY RADIO',
      detailMessage: `${shortName}: Allowed once 2-way radio communication is established with Tower.`,
      spokenVerdict: `Allowed in your ${shortName} after establishing two-way tower radio.`,
    };
  }

  return {
    status: 'CAUTION',
    allowed: true,
    mustAvoidInRouter: isPart103,
    shortVerdict: isPart103 ? 'SEVERE ROTOR — AVOID LEE SIDE' : 'MOUNTAIN TURBULENCE CAUTION',
    detailMessage: `${shortName}: Allowed, but expect strong windward updrafts & leeward sink. Cross at 45° (+1,000 ft).`,
    spokenVerdict: `Mountain wind caution for your ${shortName}. Cross ridges at 45 degrees with extra altitude.`,
  };
}

export function isPointInsideForbiddenZone(
  lat: number,
  lon: number,
  aircraft: AircraftProfile
): boolean {
  for (const hz of STARTER_HAZARD_ZONES) {
    const perm = evaluateAirspacePermission(hz, aircraft);
    if (!perm.mustAvoidInRouter) continue;
    if (haversineMiles(lat, lon, hz.lat, hz.lon) <= hz.radiusMiles + 0.5) {
      return true;
    }
  }
  return false;
}

export function snapToSafestFreeLanding(
  tappedLat: number,
  tappedLon: number,
  aircraft: AircraftProfile,
  autoSnapEnabled: boolean,
  maxSearchMiles = 38
): SafeLandingSnapResult {
  if (!autoSnapEnabled) {
    return {
      snapped: false,
      lat: tappedLat,
      lon: tappedLon,
      landingZone: null,
      snapDistanceMiles: 0,
      reason: 'Auto-Snap Landing is OFF — pin placed at exact coordinates.',
    };
  }

  const isUltralight = aircraft.category === 'part103' || aircraft.category === 'paramotor';

  const scored = STARTER_PIT_STOPS.map((stop) => {
    const dist = haversineMiles(tappedLat, tappedLon, stop.lat, stop.lon);
    const inForbidden = isPointInsideForbiddenZone(stop.lat, stop.lon, aircraft);
    let score = dist;
    if (!stop.isFreeLanding) score += 16;
    if (inForbidden) score += 28;
    if (isUltralight && !stop.ultralightFriendly) score += 14;
    score -= stop.safetyScore * 0.6;
    return { stop, dist, score };
  })
    .filter((item) => item.dist <= maxSearchMiles)
    .sort((a, b) => a.score - b.score);

  if (scored.length === 0) {
    return {
      snapped: false,
      lat: tappedLat,
      lon: tappedLon,
      landingZone: null,
      snapDistanceMiles: 0,
      reason: 'No public landing strip within 38 mi — kept exact coordinates.',
    };
  }

  const best = scored[0];
  return {
    snapped: true,
    lat: best.stop.lat,
    lon: best.stop.lon,
    landingZone: best.stop,
    snapDistanceMiles: Number(best.dist.toFixed(1)),
    reason: best.stop.isFreeLanding
      ? `Snapped to ${best.stop.code} (${best.stop.name}) — FREE safe landing (${best.dist.toFixed(1)} mi from tap).`
      : `Snapped to safest nearby field ${best.stop.code} (${best.stop.name}, ${best.dist.toFixed(1)} mi from tap).`,
  };
}

function routeSegmentAroundHazards(
  start: [number, number],
  end: [number, number],
  hazards: HazardZone[],
  avoidedNames: Set<string>,
  depth = 0
): [number, number][] {
  if (depth >= 4) return [start, end];

  let hitZone: HazardZone | null = null;
  let closestToStart = Infinity;

  for (const hz of hazards) {
    const bufferRadius = hz.radiusMiles + 1.2;
    const distSeg = pointToSegmentMiles(hz.lat, hz.lon, start[0], start[1], end[0], end[1]);
    const distA = haversineMiles(hz.lat, hz.lon, start[0], start[1]);
    const distB = haversineMiles(hz.lat, hz.lon, end[0], end[1]);

    if (distSeg < bufferRadius && distA > hz.radiusMiles * 0.85 && distB > hz.radiusMiles * 0.85) {
      if (distA < closestToStart) {
        closestToStart = distA;
        hitZone = hz;
      }
    }
  }

  if (!hitZone) return [start, end];

  avoidedNames.add(hitZone.name);

  const courseBearing = bearingDegrees(start[0], start[1], end[0], end[1]);
  const clearanceMiles = hitZone.radiusMiles + 2.2;

  const buildArc = (sideSign: 1 | -1): [number, number][] => {
    const p1 = destinationPoint(
      hitZone!.lat,
      hitZone!.lon,
      (courseBearing + sideSign * 120 + 360) % 360,
      clearanceMiles
    );
    const p2 = destinationPoint(
      hitZone!.lat,
      hitZone!.lon,
      (courseBearing + sideSign * 90 + 360) % 360,
      clearanceMiles
    );
    const p3 = destinationPoint(
      hitZone!.lat,
      hitZone!.lon,
      (courseBearing + sideSign * 60 + 360) % 360,
      clearanceMiles
    );
    return [p1, p2, p3];
  };

  const pathLength = (pts: [number, number][]) => {
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += haversineMiles(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    }
    return total;
  };

  const leftArc = buildArc(-1);
  const rightArc = buildArc(1);

  const leftFull: [number, number][] = [start, ...leftArc, end];
  const rightFull: [number, number][] = [start, ...rightArc, end];

  const chosenMid = pathLength(leftFull) <= pathLength(rightFull) ? leftArc : rightArc;

  const remainingHazards = hazards.filter((h) => h.id !== hitZone!.id);
  const entryLeg = routeSegmentAroundHazards(
    start,
    chosenMid[0],
    remainingHazards,
    avoidedNames,
    depth + 1
  );
  const exitLeg = routeSegmentAroundHazards(
    chosenMid[2],
    end,
    remainingHazards,
    avoidedNames,
    depth + 1
  );

  return [...entryLeg, chosenMid[1], ...exitLeg];
}

export function computeSafeVfrRoute(
  start: [number, number],
  dest: [number, number],
  aircraft: AircraftProfile,
  safeRangeMiles: number,
  avoidCongested: boolean
): SafeRouteResult {
  const activeForbidden = STARTER_HAZARD_ZONES.filter((hz) => {
    if (!avoidCongested && hz.kind === 'congested') return false;
    return evaluateAirspacePermission(hz, aircraft).mustAvoidInRouter;
  });

  const avoidedSet = new Set<string>();

  const directMiles = haversineMiles(start[0], start[1], dest[0], dest[1]);
  const selectedPitStops: PitStop[] = [];
  const maxLeg = Math.max(20, safeRangeMiles * 0.85);

  if (directMiles > maxLeg) {
    let cursor = start;
    const usedCodes = new Set<string>();

    for (let guard = 0; guard < 6; guard++) {
      const remaining = haversineMiles(cursor[0], cursor[1], dest[0], dest[1]);
      if (remaining <= maxLeg) break;

      const candidates = STARTER_PIT_STOPS.filter((s) => !usedCodes.has(s.code))
        .map((s) => {
          const legDist = haversineMiles(cursor[0], cursor[1], s.lat, s.lon);
          const toDest = haversineMiles(s.lat, s.lon, dest[0], dest[1]);
          const efficiencyScore = legDist + toDest + (s.isFreeLanding ? 0 : 12);
          return { stop: s, legDist, toDest, efficiencyScore };
        })
        .filter((c) => c.legDist <= maxLeg && c.toDest < remaining - 8)
        .sort((a, b) => a.efficiencyScore - b.efficiencyScore);

      if (candidates.length === 0) break;
      const chosen = candidates[0];
      usedCodes.add(chosen.stop.code);
      selectedPitStops.push({
        ...chosen.stop,
        legMiles: Math.round(chosen.legDist),
        clearanceWarning:
          (aircraft.category === 'part103' || aircraft.category === 'paramotor') &&
          chosen.stop.code === 'KGVL'
            ? 'Stay clear of Gainesville congested area south of field.'
            : undefined,
      });
      cursor = [chosen.stop.lat, chosen.stop.lon];
    }
  }

  const spine: [number, number][] = [
    start,
    ...selectedPitStops.map((s): [number, number] => [s.lat, s.lon]),
    dest,
  ];

  const finalWaypoints: [number, number][] = [];
  for (let i = 0; i < spine.length - 1; i++) {
    const legPoints = routeSegmentAroundHazards(
      spine[i],
      spine[i + 1],
      activeForbidden,
      avoidedSet,
      0
    );
    if (i === 0) {
      finalWaypoints.push(...legPoints);
    } else {
      finalWaypoints.push(...legPoints.slice(1));
    }
  }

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
    avoidedHazards: Array.from(avoidedSet),
  };
}

export function detectAirspaceProximity(
  lat: number,
  lon: number,
  aircraft: AircraftProfile,
  alertBufferMiles = 4.0
): ProximityAlert | null {
  let closest: ProximityAlert | null = null;

  for (const zone of STARTER_HAZARD_ZONES) {
    const distCenter = haversineMiles(lat, lon, zone.lat, zone.lon);
    const distEdge = Number((distCenter - zone.radiusMiles).toFixed(1));
    if (distEdge <= alertBufferMiles) {
      const permission = evaluateAirspacePermission(zone, aircraft);
      const alert: ProximityAlert = {
        zone,
        distanceToEdgeMiles: Math.max(0, distEdge),
        inside: distEdge <= 0,
        permission,
      };
      if (!closest || distEdge < closest.distanceToEdgeMiles) {
        closest = alert;
      }
    }
  }

  return closest;
}
