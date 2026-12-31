import type { AircraftProfile } from './flightPhysics';

export interface PitStop {
  code: string;
  name: string;
  lat: number;
  lon: number;
  fuelType: string;
  ctafFreq: string;
  elevationFt: number;
  runwayLengthFt: number;
  surface: 'Paved' | 'Turf / Grass' | 'Open Field' | 'Helipad / Turf';
  suitableFor: AircraftProfile['category'][];
  isFreeLanding: boolean;
  landingFeeNote: string;
  ultralightFriendly: boolean;
  safetyScore: number;
  dataSource?: 'curated' | 'faa_public' | 'crowdsourced_public' | 'osm_unverified' | 'backcountry_public' | 'personal_lz';
  notes: string;
  legMiles?: number;
  isManualPitStop?: boolean;
  clearanceWarning?: string;
}

export type HazardKind =
  | 'restricted'
  | 'tfr'
  | 'class_b'
  | 'class_c'
  | 'class_d'
  | 'class_e_sfc'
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
  emergencyDirections: string;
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

export interface PolylineSample {
  position: [number, number];
  headingDeg: number;
  segmentIndex: number;
  remainingWaypoints: [number, number][];
  remainingMiles: number;
  finished: boolean;
}

export interface NearbyPitStopOption {
  stop: PitStop;
  distanceMiles: number;
  headingDeg: number;
  hasFuel: boolean;
  fitsCraft: boolean;
  inForbiddenAirspace: boolean;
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
    runwayLengthFt: 5500,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 5008,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 5006,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 3000,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'FREE grass strip / ultralight LZ',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Quiet uncontrolled grass strip ideal for ultralights, trikes, & paramotors.',
  },
  {
    code: 'PPG1',
    name: 'Soque Valley Open Meadow LZ',
    lat: 34.6425,
    lon: -83.595,
    fuelType: 'No fuel (Mogas 1.2 mi)',
    ctafFreq: '122.9 MHz',
    elevationFt: 1490,
    runwayLengthFt: 850,
    surface: 'Open Field',
    suitableFor: ['paramotor', 'helicopter', 'part103'],
    isFreeLanding: true,
    landingFeeNote: 'FREE open meadow LZ (PPG / Heli / UL)',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Flat clear river-valley meadow suited for paramotors, ultralights, & light helicopters — too short for fixed-wing LSA.',
  },
  {
    code: 'KCEU',
    name: 'Oconee County Regional',
    lat: 34.672,
    lon: -82.8868,
    fuelType: '100LL / Self-Serve',
    ctafFreq: '122.7 MHz',
    elevationFt: 891,
    runwayLengthFt: 5000,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 5002,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 5500,
    surface: 'Paved',
    suitableFor: ['helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 3212,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 5500,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 7003,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 6002,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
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
    runwayLengthFt: 2900,
    surface: 'Paved',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'FREE public light-sport field',
    ultralightFriendly: true,
    safetyScore: 9,
    notes: 'Classic VFR gateway outside NYC Class B.',
  },
];

/**
 * Opt-in officially designated USFS / BLM / public backcountry landing strips
 * (strictly excludes National Parks, USFWS Refuges, Wilderness Areas, and State Parks).
 * Pilots must always inspect surfaces from the air and verify current agency / RAF advisories.
 */

// Crowdsourced Pilot-Recommended Public Grass Strips & Free-Flight LZs Across the US
export const CROWDSOURCED_PUBLIC_LZS: PitStop[] = [
  {
    code: 'LMFP',
    name: 'Lookout Mountain Flight Park LZ (GA)',
    lat: 34.7775,
    lon: -85.4792,
    fuelType: 'Nearby Mogas (Rising Fawn)',
    ctafFreq: '122.900',
    elevationFt: 820,
    runwayLengthFt: 1800,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED LZ — Verify Site Rules',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'crowdsourced_public',
    notes: 'Famous Southeast ridge-soaring & ultralight landing meadow. Check local site briefing & wind direction before landing.',
  },
  {
    code: '1B2',
    name: "Katama Airpark (Martha's Vineyard, MA)",
    lat: 41.3583,
    lon: -70.5244,
    fuelType: '100LL at KMVY (3 mi)',
    ctafFreq: '122.800',
    elevationFt: 20,
    runwayLengthFt: 3700,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED PUBLIC TURF — Verify NOTAMs',
    ultralightFriendly: true,
    safetyScore: 9,
    dataSource: 'crowdsourced_public',
    notes: 'Iconic public-use coastal grass airfield recommended by taildragger & light-sport pilots. Walk to South Beach.',
  },
  {
    code: '12N',
    name: 'Aeroflex-Andover Airport (NJ)',
    lat: 41.0089,
    lon: -74.7381,
    fuelType: '100LL Self-Serve',
    ctafFreq: '122.800',
    elevationFt: 583,
    runwayLengthFt: 1981,
    surface: 'Paved',
    suitableFor: ['part103', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED PUBLIC — State Park Strip',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'crowdsourced_public',
    notes: 'Popular public strip nestled in Kittatinny Valley State Park with active taildragger & light aircraft community.',
  },
  {
    code: 'N51',
    name: 'Solberg-Hunterdon Airport (NJ)',
    lat: 40.5831,
    lon: -74.7364,
    fuelType: '100LL / Mogas nearby',
    ctafFreq: '122.800',
    elevationFt: 195,
    runwayLengthFt: 3735,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED PUBLIC TURF — Verify NOTAMs',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'crowdsourced_public',
    notes: 'Public-use airport featuring multiple wide grass runways alongside paved runway. Popular Northeast light-flying hub.',
  },
  {
    code: '40I',
    name: 'Red Stewart Airfield (Waynesville, OH)',
    lat: 39.5036,
    lon: -84.1225,
    fuelType: '100LL / Mogas',
    ctafFreq: '122.900',
    elevationFt: 945,
    runwayLengthFt: 3000,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED PUBLIC TURF — Free Landing',
    ultralightFriendly: true,
    safetyScore: 9,
    dataSource: 'crowdsourced_public',
    notes: 'Beloved Midwest public grass airfield active with Cubs, gliders, ultralights, and vintage biplanes.',
  },
  {
    code: '3M0',
    name: "Gaston's Airport (Lakeview, AR)",
    lat: 36.3519,
    lon: -92.5597,
    fuelType: 'No fuel on field (KBPK 9 mi)',
    ctafFreq: '122.900',
    elevationFt: 479,
    runwayLengthFt: 3200,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED PUBLIC TURF — River Strip',
    ultralightFriendly: true,
    safetyScore: 9,
    dataSource: 'crowdsourced_public',
    notes: 'Famous 3,200 ft manicured grass strip right along the White River in northern Arkansas. Watch for valley winds.',
  },
  {
    code: 'O22',
    name: 'Columbia Airport (CA)',
    lat: 38.0303,
    lon: -120.4144,
    fuelType: '100LL / Self-Serve',
    ctafFreq: '122.975',
    elevationFt: 2118,
    runwayLengthFt: 2600,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED PUBLIC — Grass & Paved',
    ultralightFriendly: true,
    safetyScore: 9,
    dataSource: 'crowdsourced_public',
    notes: 'Sierra foothills public airport with dedicated grass runway and fly-in campground.',
  },
  {
    code: '1C9',
    name: 'Frazier Lake Airpark (Hollister, CA)',
    lat: 36.9533,
    lon: -121.4628,
    fuelType: 'Nearby at KCVH (4 mi)',
    ctafFreq: '122.900',
    elevationFt: 151,
    runwayLengthFt: 2500,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED PUBLIC TURF — Free Landing',
    ultralightFriendly: true,
    safetyScore: 9,
    dataSource: 'crowdsourced_public',
    notes: 'Public-use manicured grass strip & seaplane waterway popular with ultralights and taildraggers.',
  },
  {
    code: '1Q5',
    name: 'Gravelly Valley (Mendocino NF, CA)',
    lat: 39.4525,
    lon: -122.9522,
    fuelType: 'No fuel on field',
    ctafFreq: '122.900',
    elevationFt: 1900,
    runwayLengthFt: 3700,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED PUBLIC USFS — Inspect Strip',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'crowdsourced_public',
    notes: 'Public National Forest gravel/grass strip near Lake Pillsbury favored for fly-in camping. Check density altitude.',
  },
  {
    code: 'POTM',
    name: 'Point of the Mountain Flight Park (Draper, UT)',
    lat: 40.4536,
    lon: -111.9022,
    fuelType: 'Nearby Mogas',
    ctafFreq: '122.900',
    elevationFt: 4850,
    runwayLengthFt: 1500,
    surface: 'Open Field',
    suitableFor: ['part103', 'paramotor', 'helicopter'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED PUBLIC LZ — Check Park Rules',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'crowdsourced_public',
    notes: 'World-renowned public flight park between Salt Lake City & Lehi for foot-launch & light soaring. Respect local site rules.',
  },
  {
    code: 'TPGP',
    name: 'Torrey Pines Gliderport (La Jolla, CA)',
    lat: 32.8903,
    lon: -117.2511,
    fuelType: 'No fuel on field',
    ctafFreq: '122.900',
    elevationFt: 365,
    runwayLengthFt: 1400,
    surface: 'Open Field',
    suitableFor: ['part103', 'paramotor'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED SOARING LZ — Briefing Req',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'crowdsourced_public',
    notes: 'Historic coastal cliff soaring site. Check site rules, Class B/D shelf nearby, and local flight director briefing.',
  },
  {
    code: 'MSFP',
    name: 'Morningside Flight Park (Charlestown, NH)',
    lat: 43.2939,
    lon: -72.3931,
    fuelType: 'Nearby Mogas',
    ctafFreq: '122.900',
    elevationFt: 450,
    runwayLengthFt: 1600,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'trike'],
    isFreeLanding: true,
    landingFeeNote: 'CROWDSOURCED FLIGHT PARK — Verify Site Rules',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'crowdsourced_public',
    notes: 'Well-known New England public training & ultralight/PPG landing meadow. Check wind sock and active student traffic.',
  },
  {
    code: 'KOSH',
    name: 'Wittman Regional / Ultralight Field (Oshkosh, WI)',
    lat: 43.9844,
    lon: -88.557,
    fuelType: '100LL / Mogas nearby',
    ctafFreq: '118.500',
    elevationFt: 808,
    runwayLengthFt: 6179,
    surface: 'Paved',
    suitableFor: ['helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'PUBLIC TOWERED (Class D) — Check NOTAMs',
    ultralightFriendly: false,
    safetyScore: 8,
    dataSource: 'crowdsourced_public',
    notes: 'Home of EAA AirVenture. Class D towered airspace (Part 103 requires special event NOTAM/waiver).',
  },
];

export const BACKCOUNTRY_PUBLIC_LZS: PitStop[] = [
  {
    code: '3U2',
    name: 'Johnson Creek (USFS / ID)',
    lat: 44.9125,
    lon: -115.4858,
    fuelType: 'No fuel on field',
    ctafFreq: '122.9 MHz',
    elevationFt: 4960,
    runwayLengthFt: 3400,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'BACKCOUNTRY — Verify Agency Rules & Inspect',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'backcountry_public',
    notes: 'Classic public mountain turf strip in Boise National Forest (high DA — verify Idaho Aviation advisories).',
  },
  {
    code: 'U60',
    name: 'Big Creek (USFS / ID)',
    lat: 45.1333,
    lon: -115.3219,
    fuelType: 'No fuel on field',
    ctafFreq: '122.9 MHz',
    elevationFt: 5743,
    runwayLengthFt: 3550,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'BACKCOUNTRY — Verify Agency Rules & Inspect',
    ultralightFriendly: true,
    safetyScore: 7,
    dataSource: 'backcountry_public',
    notes: 'Public Payette National Forest backcountry turf strip — check mountain winds & density altitude.',
  },
  {
    code: 'UT25',
    name: 'Mineral Canyon (BLM / UT)',
    lat: 38.5269,
    lon: -109.9917,
    fuelType: 'No fuel on field',
    ctafFreq: '122.9 MHz',
    elevationFt: 3980,
    runwayLengthFt: 2000,
    surface: 'Open Field',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'BACKCOUNTRY BLM — Verify Agency Rules & Inspect',
    ultralightFriendly: true,
    safetyScore: 7,
    dataSource: 'backcountry_public',
    notes: 'Designated BLM public backcountry dirt strip near Green River — inspect surface for ruts before landing.',
  },
  {
    code: '43U',
    name: 'Mexican Mountain (BLM / UT)',
    lat: 39.0469,
    lon: -110.4619,
    fuelType: 'No fuel on field',
    ctafFreq: '122.9 MHz',
    elevationFt: 4460,
    runwayLengthFt: 1900,
    surface: 'Open Field',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike'],
    isFreeLanding: true,
    landingFeeNote: 'BACKCOUNTRY BLM — Verify Agency Rules & Inspect',
    ultralightFriendly: true,
    safetyScore: 7,
    dataSource: 'backcountry_public',
    notes: 'Designated BLM public backcountry strip — check RAF & BLM local notices before arrival.',
  },
  {
    code: 'S77',
    name: 'Magee (USFS / ID)',
    lat: 47.8358,
    lon: -116.2564,
    fuelType: 'No fuel on field',
    ctafFreq: '122.9 MHz',
    elevationFt: 2983,
    runwayLengthFt: 3100,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'BACKCOUNTRY USFS — Verify Agency Rules & Inspect',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'backcountry_public',
    notes: 'Designated Coeur d’Alene National Forest public turf strip — seasonal open/closed status applies.',
  },
  {
    code: '09U',
    name: 'Smiley Creek (Public Turf / ID)',
    lat: 43.8903,
    lon: -114.8156,
    fuelType: 'No fuel on field',
    ctafFreq: '122.9 MHz',
    elevationFt: 7160,
    runwayLengthFt: 4900,
    surface: 'Turf / Grass',
    suitableFor: ['part103', 'paramotor', 'helicopter', 'trike', 'lsa'],
    isFreeLanding: true,
    landingFeeNote: 'BACKCOUNTRY — Verify Agency Rules & Inspect',
    ultralightFriendly: true,
    safetyScore: 8,
    dataSource: 'backcountry_public',
    notes: 'High-elevation public turf strip in Sawtooth Valley — watch afternoon density altitude.',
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
    description:
      'Class B Mode C veil — explicit ATC clearance required; Part 103 prohibited without prior auth.',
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
    description:
      'Towered Class D airspace — two-way radio required; Part 103 needs prior ATC authorization.',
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
    description:
      'Class C controlled airspace — two-way radio & Mode C required; Part 103 prohibited without prior auth.',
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

function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Exact spherical geodesy destination point (R = 3958.756 mi), rounded to 5 decimals (~1.1 m).
 */
export function destinationPoint(
  lat: number,
  lon: number,
  bearingDeg: number,
  distMiles: number
): [number, number] {
  const R = 3958.756;
  const angDist = distMiles / R;
  const brng = (bearingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lon1 = (lon * Math.PI) / 180;

  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinAng = Math.sin(angDist);
  const cosAng = Math.cos(angDist);

  const lat2 = Math.asin(sinLat1 * cosAng + cosLat1 * sinAng * Math.cos(brng));
  const lon2 =
    lon1 +
    Math.atan2(Math.sin(brng) * sinAng * cosLat1, cosAng - sinLat1 * Math.sin(lat2));

  return [
    Math.round(((lat2 * 180) / Math.PI) * 1e5) / 1e5,
    Math.round((((((lon2 * 180) / Math.PI) + 540) % 360) - 180) * 1e5) / 1e5,
  ];
}

/**
 * Local-miles planar distance from point P to segment A-B (longitude-cosine corrected).
 */
function pointToSegmentMiles(
  pLat: number,
  pLon: number,
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number
): number {
  const cosLat = Math.cos((pLat * Math.PI) / 180);
  const ax = (aLon - pLon) * 69.0 * cosLat;
  const ay = (aLat - pLat) * 69.0;
  const bx = (bLon - pLon) * 69.0 * cosLat;
  const by = (bLat - pLat) * 69.0;
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return haversineMiles(pLat, pLon, aLat, aLon);
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

export function isLandingSpotSuitableForCraft(stop: PitStop, aircraft: AircraftProfile): boolean {
  if (!stop.suitableFor.includes(aircraft.category)) return false;
  if (aircraft.category === 'lsa' && stop.runwayLengthFt < 2000) return false;
  if (
    (aircraft.category === 'part103' || aircraft.category === 'paramotor') &&
    !stop.ultralightFriendly
  ) {
    return false;
  }
  return true;
}

export function hasOnFieldFuel(stop: PitStop): boolean {
  const lower = stop.fuelType.trim().toLowerCase();
  return lower.length > 0 && !lower.startsWith('no fuel');
}

export function getNearbyPitStopsSorted(
  lat: number,
  lon: number,
  aircraft: AircraftProfile,
  avoidControlledAirspace = true,
  airportsPool: PitStop[] = STARTER_PIT_STOPS
): NearbyPitStopOption[] {
  return airportsPool.map((stop) => {
    const distanceMiles = Number(haversineMiles(lat, lon, stop.lat, stop.lon).toFixed(1));
    return {
      stop,
      distanceMiles,
      headingDeg: bearingDegrees(lat, lon, stop.lat, stop.lon),
      hasFuel: hasOnFieldFuel(stop),
      fitsCraft: isLandingSpotSuitableForCraft(stop, aircraft),
      inForbiddenAirspace: isPointInsideForbiddenZone(
        stop.lat,
        stop.lon,
        aircraft,
        avoidControlledAirspace
      ),
    };
  }).sort((a, b) => a.distanceMiles - b.distanceMiles);
}

export function evaluateAirspacePermission(
  zone: HazardZone,
  aircraft: AircraftProfile,
  avoidControlledAirspace = true
): AirspacePermission {
  const isPart103 = aircraft.category === 'part103' || aircraft.category === 'paramotor';
  const shortName = aircraft.name.split('(')[0].trim();

  if (zone.kind === 'tfr') {
    return {
      status: 'PROHIBITED',
      allowed: false,
      mustAvoidInRouter: true,
      shortVerdict: 'PROHIBITED — ACTIVE FAA TFR (§ 103.20)',
      detailMessage: `${shortName}: Active Temporary Flight Restriction (14 CFR § 91.137–145 / § 103.20). Do NOT enter without explicit ATC authorization.`,
      spokenVerdict: `Warning. Active temporary flight restriction ahead. Stay completely clear.`,
      emergencyDirections:
        'Turn 90 degrees away from the TFR boundary immediately. Verify exact TFR NOTAM boundaries and effective times on 1800wxbrief.com or tfr.faa.gov.',
    };
  }

  if (zone.kind === 'restricted') {
    return {
      status: 'PROHIBITED',
      allowed: false,
      mustAvoidInRouter: true,
      shortVerdict: 'NOT ALLOWED (RESTRICTED)',
      detailMessage: `${shortName}: Prohibited without controlling agency clearance (14 CFR § 103.19). Auto-routed around.`,
      spokenVerdict: `Not allowed in your ${shortName}. Stay clear.`,
      emergencyDirections:
        'Turn 90 degrees away from the red boundary immediately and hold heading until clear of the zone. Do not enter without controlling agency clearance.',
    };
  }

  if (zone.kind === 'class_e_sfc') {
    if (isPart103) {
      return {
        status: 'PROHIBITED',
        allowed: false,
        mustAvoidInRouter: true,
        shortVerdict: 'NOT ALLOWED (CLASS E SFC — § 103.17)',
        detailMessage: `${shortName}: Surface Class E requires prior ATC authorization for Part 103. Auto-routed around.`,
        spokenVerdict: `Surface Class Echo airspace ahead. Not allowed in your ${shortName} without prior ATC authorization.`,
        emergencyDirections:
          'Turn outside the magenta dashed Surface Class E boundary. Part 103 operations inside Surface Class E require prior ATC authorization.',
      };
    }
    return {
      status: 'CAUTION',
      allowed: true,
      mustAvoidInRouter: false,
      shortVerdict: 'SURFACE CLASS E (VFR WEATHER REQ)',
      detailMessage: `${shortName}: Allowed in VFR weather minimums (3 SM vis, 500 below / 1,000 above / 2,000 horiz from clouds).`,
      spokenVerdict: `Surface Class Echo airspace. Verify VFR weather minimums.`,
      emergencyDirections:
        'Verify at least 3 SM visibility and standard cloud clearances, and monitor CTAF for instrument approaches.',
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
        emergencyDirections:
          'Turn away toward open rural terrain immediately. Always keep an unobstructed emergency landing field within your green glide ring.',
      };
    }
    return {
      status: 'CAUTION',
      allowed: true,
      mustAvoidInRouter: false,
      shortVerdict: 'ALLOWED (MIN 1,000 FT AGL)',
      detailMessage: `${shortName}: Allowed above 1,000 ft over highest obstacle (14 CFR 91.119).`,
      spokenVerdict: `Allowed in your ${shortName} above 1,000 feet AGL.`,
      emergencyDirections:
        'Maintain at least 1,000 ft above the highest obstacle within 2,000 ft horizontally, and keep open emergency landing corridors in sight.',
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
        emergencyDirections:
          'Turn immediately away from the blue Class B ring and remain outside the outer veil. Part 103 aircraft cannot enter without prior ATC authorization.',
      };
    }
    return {
      status: 'CLEARANCE_REQ',
      allowed: true,
      mustAvoidInRouter: true,
      shortVerdict: 'ATC CLEARANCE + MODE C REQ',
      detailMessage: `${shortName}: Allowed ONLY with explicit "Cleared into Class B" + Mode C/ADS-B Out.`,
      spokenVerdict: `Explicit ATC clearance and transponder required in your ${shortName}.`,
      emergencyDirections:
        'Stay outside or below the Class B shelf unless Approach explicitly says "Cleared into the Class Bravo airspace." Turn parallel to the ring while awaiting clearance.',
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
        emergencyDirections:
          'Turn away from the blue Class C boundary and fly around the outer ring. Prior written or phone ATC authorization is required for Part 103.',
      };
    }
    return {
      status: 'CLEARANCE_REQ',
      allowed: true,
      mustAvoidInRouter: avoidControlledAirspace,
      shortVerdict: 'CONTROLLED CLASS C (RADIO + ADS-B)',
      detailMessage: avoidControlledAirspace
        ? `${shortName}: Auto-routed clear of Class C (toggle off in Settings if using Approach radio + Mode C).`
        : `${shortName}: Allowed after establishing 2-way radio contact with Approach + Mode C/ADS-B.`,
      spokenVerdict: `Class C controlled airspace ahead. Establish two-way radio with Approach or stay clear.`,
      emergencyDirections:
        'Before crossing the ring, contact Approach Control and wait to hear your tail number back (verify Mode C/ADS-B is ON), OR turn outside the blue ring to stay VFR uncontrolled.',
    };
  }

  if (zone.kind === 'class_d') {
    if (isPart103) {
      return {
        status: 'PROHIBITED',
        allowed: false,
        mustAvoidInRouter: true,
        shortVerdict: 'NOT ALLOWED (PRIOR AUTH REQ)',
        detailMessage: `${shortName}: Towered Class D requires prior ATC authorization for Part 103. Auto-routed around.`,
        spokenVerdict: `Not allowed in your ${shortName} without prior tower authorization.`,
        emergencyDirections:
          'Turn away from the blue Class D circle and stay outside the 4–5 NM tower boundary (or above its ceiling if legal and clear of clouds).',
      };
    }
    return {
      status: 'CLEARANCE_REQ',
      allowed: true,
      mustAvoidInRouter: avoidControlledAirspace,
      shortVerdict: 'CONTROLLED CLASS D (TOWER RADIO)',
      detailMessage: avoidControlledAirspace
        ? `${shortName}: Auto-routed clear of Class D (toggle off in Settings if talking to Tower).`
        : `${shortName}: Allowed once 2-way radio communication is established with Tower.`,
      spokenVerdict: `Class D towered airspace ahead. Establish two-way tower radio or route around.`,
      emergencyDirections:
        'Call Tower 10 miles out and wait to hear your callsign back before entering, OR turn outside the blue ring to remain in uncontrolled Class G/E airspace.',
    };
  }

  return {
    status: 'CAUTION',
    allowed: true,
    mustAvoidInRouter: isPart103,
    shortVerdict: isPart103 ? 'SEVERE ROTOR — AVOID LEE SIDE' : 'MOUNTAIN TURBULENCE CAUTION',
    detailMessage: `${shortName}: Expect strong windward updrafts & leeward sink. Cross at 45° (+1,000 ft).`,
    spokenVerdict: `Mountain wind caution for your ${shortName}. Cross ridges at 45 degrees with extra altitude.`,
    emergencyDirections:
      'Climb early to at least 1,000–1,500 ft above the ridge crest. Approach at a 45-degree angle so you can turn immediately toward lower valley terrain if you hit heavy sink.',
  };
}

export function isPointInsideForbiddenZone(
  lat: number,
  lon: number,
  aircraft: AircraftProfile,
  avoidControlledAirspace = true
): boolean {
  for (const hz of STARTER_HAZARD_ZONES) {
    const perm = evaluateAirspacePermission(hz, aircraft, avoidControlledAirspace);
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
  avoidControlledAirspace = true,
  maxSearchMiles = 42,
  airportsPool: PitStop[] = STARTER_PIT_STOPS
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

  const compatibleStops = airportsPool.filter((stop) =>
    isLandingSpotSuitableForCraft(stop, aircraft)
  );

  const scored = compatibleStops
    .map((stop) => {
      const dist = haversineMiles(tappedLat, tappedLon, stop.lat, stop.lon);
      const inForbidden = isPointInsideForbiddenZone(
        stop.lat,
        stop.lon,
        aircraft,
        avoidControlledAirspace
      );
      let score = dist;
      if (stop.dataSource === 'personal_lz') score -= 3.5;
      if (stop.dataSource === 'osm_unverified') score += 22;
      if (!stop.isFreeLanding) score += 16;
      if (inForbidden) score += 45;
      // Craft-specific surface preferences
      if (
        aircraft.category === 'paramotor' &&
        (stop.surface === 'Open Field' || stop.surface === 'Turf / Grass')
      ) {
        score -= 4.5;
      }
      if (
        aircraft.category === 'part103' &&
        (stop.surface === 'Turf / Grass' || stop.surface === 'Open Field')
      ) {
        score -= 2.5;
      }
      if (aircraft.category === 'lsa' && stop.surface === 'Paved') {
        score -= 2.5;
      }
      score -= stop.safetyScore * 0.55;
      return { stop, dist, score, inForbidden };
    })
    .filter((item) => item.dist <= maxSearchMiles && !item.inForbidden)
    .sort((a, b) => a.score - b.score);

  if (scored.length === 0) {
    return {
      snapped: false,
      lat: tappedLat,
      lon: tappedLon,
      landingZone: null,
      snapDistanceMiles: 0,
      reason: `No compatible landing zone for ${aircraft.name.split('(')[0].trim()} within ${maxSearchMiles} mi — kept exact coordinates.`,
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
      ? `Snapped to ${best.stop.code} (${best.stop.name}) — FREE ${best.stop.surface} LZ (${best.dist.toFixed(1)} mi from tap).`
      : `Snapped to safest compatible field ${best.stop.code} (${best.stop.name}, ${best.dist.toFixed(1)} mi from tap).`,
  };
}

/**
 * Finds the closest safe landing zone that physically fits the selected aircraft and sits outside forbidden airspace.
 */
export function findNearestSafeLandingForCraft(
  lat: number,
  lon: number,
  aircraft: AircraftProfile,
  avoidControlledAirspace = true,
  airportsPool: PitStop[] = STARTER_PIT_STOPS
): { stop: PitStop; distanceMiles: number; headingDeg: number } {
  const compatible = airportsPool.filter((s) => isLandingSpotSuitableForCraft(s, aircraft));
  const pool = compatible.length > 0 ? compatible : airportsPool;

  const ranked = pool
    .map((stop) => {
      const dist = haversineMiles(lat, lon, stop.lat, stop.lon);
      const inForbidden = isPointInsideForbiddenZone(
        stop.lat,
        stop.lon,
        aircraft,
        avoidControlledAirspace
      );
      let score =
        dist + (stop.isFreeLanding ? 0 : 1.5) + (stop.dataSource === 'osm_unverified' ? 6 : 0);
      if (inForbidden) score += 100;
      return { stop, dist, score };
    })
    .sort((a, b) => a.score - b.score);

  const best = ranked[0];
  return {
    stop: best.stop,
    distanceMiles: Number(best.dist.toFixed(1)),
    headingDeg: bearingDegrees(lat, lon, best.stop.lat, best.stop.lon),
  };
}

function buildTangentArc(
  a: [number, number],
  b: [number, number],
  hz: HazardZone,
  clearanceMiles: number,
  direction: 1 | -1
): [number, number][] {
  const dA = haversineMiles(hz.lat, hz.lon, a[0], a[1]);
  const dB = haversineMiles(hz.lat, hz.lon, b[0], b[1]);
  const angA = bearingDegrees(hz.lat, hz.lon, a[0], a[1]);
  const angB = bearingDegrees(hz.lat, hz.lon, b[0], b[1]);
  const alphaA =
    dA > clearanceMiles
      ? (Math.acos(Math.max(-1, Math.min(1, clearanceMiles / dA))) * 180) / Math.PI
      : 0;
  const alphaB =
    dB > clearanceMiles
      ? (Math.acos(Math.max(-1, Math.min(1, clearanceMiles / dB))) * 180) / Math.PI
      : 0;

  if (direction === 1) {
    const startAng = norm360(angA + alphaA);
    const endAng = norm360(angB - alphaB);
    const sweep = norm360(endAng - startAng);
    if (sweep > 280) {
      const mid = norm360(angA + norm360(angB - angA) / 2);
      return [destinationPoint(hz.lat, hz.lon, mid, clearanceMiles)];
    }
    const steps = Math.max(2, Math.ceil(sweep / 22));
    return Array.from({ length: steps + 1 }, (_, i) =>
      destinationPoint(hz.lat, hz.lon, norm360(startAng + (sweep * i) / steps), clearanceMiles)
    );
  }

  const startAng = norm360(angA - alphaA);
  const endAng = norm360(angB + alphaB);
  const sweep = norm360(startAng - endAng);
  if (sweep > 280) {
    const mid = norm360(angA - norm360(angA - angB) / 2);
    return [destinationPoint(hz.lat, hz.lon, mid, clearanceMiles)];
  }
  const steps = Math.max(2, Math.ceil(sweep / 22));
  return Array.from({ length: steps + 1 }, (_, i) =>
    destinationPoint(hz.lat, hz.lon, norm360(startAng - (sweep * i) / steps), clearanceMiles)
  );
}

/**
 * Multi-pass tangent-arc hazard router: curves smoothly around every disallowed circle
 * without cutting chords back through controlled/restricted airspace.
 */
function routeSegmentAroundHazards(
  start: [number, number],
  end: [number, number],
  hazards: HazardZone[],
  avoidedNames: Set<string>
): [number, number][] {
  let pts: [number, number][] = [start, end];

  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    const nextPts: [number, number][] = [pts[0]];

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      let hit: HazardZone | null = null;
      let closestDist = Infinity;

      for (const hz of hazards) {
        const dSeg = pointToSegmentMiles(hz.lat, hz.lon, a[0], a[1], b[0], b[1]);
        const dA = haversineMiles(hz.lat, hz.lon, a[0], a[1]);
        const dB = haversineMiles(hz.lat, hz.lon, b[0], b[1]);
        if (dSeg < hz.radiusMiles + 0.8 && dA > hz.radiusMiles * 0.9 && dB > hz.radiusMiles * 0.9) {
          if (dA < closestDist) {
            closestDist = dA;
            hit = hz;
          }
        }
      }

      if (!hit) {
        nextPts.push(b);
        continue;
      }

      avoidedNames.add(hit.name);
      const clearance = hit.radiusMiles + 1.6;
      const cw = buildTangentArc(a, b, hit, clearance, 1);
      const ccw = buildTangentArc(a, b, hit, clearance, -1);

      const scoreArc = (arc: [number, number][]) => {
        const chain: [number, number][] = [a, ...arc, b];
        let penalty = 0;
        let dist = 0;
        for (let k = 0; k < chain.length - 1; k++) {
          dist += haversineMiles(chain[k][0], chain[k][1], chain[k + 1][0], chain[k + 1][1]);
          for (const other of hazards) {
            if (other.id === hit!.id) continue;
            if (
              pointToSegmentMiles(
                other.lat,
                other.lon,
                chain[k][0],
                chain[k][1],
                chain[k + 1][0],
                chain[k + 1][1]
              ) <
              other.radiusMiles + 0.6
            ) {
              penalty += 500;
            }
          }
        }
        return penalty + dist;
      };

      const chosen = scoreArc(cw) <= scoreArc(ccw) ? cw : ccw;
      nextPts.push(...chosen, b);
      changed = true;
    }

    const cleaned: [number, number][] = [nextPts[0]];
    for (let i = 1; i < nextPts.length; i++) {
      const prev = cleaned[cleaned.length - 1];
      if (haversineMiles(prev[0], prev[1], nextPts[i][0], nextPts[i][1]) > 0.35) {
        cleaned.push(nextPts[i]);
      }
    }
    cleaned[cleaned.length - 1] = end;
    pts = cleaned;
    if (!changed) break;
  }

  return pts;
}

export function computeSafeVfrRoute(
  start: [number, number],
  dest: [number, number],
  aircraft: AircraftProfile,
  safeRangeMiles: number,
  avoidCongested: boolean,
  avoidControlledAirspace = true,
  manualPitStops: PitStop[] = [],
  airportsPool: PitStop[] = STARTER_PIT_STOPS
): SafeRouteResult {
  const activeForbidden = STARTER_HAZARD_ZONES.filter((hz) => {
    if (!avoidCongested && hz.kind === 'congested') return false;
    return evaluateAirspacePermission(hz, aircraft, avoidControlledAirspace).mustAvoidInRouter;
  });

  const avoidedSet = new Set<string>();
  const maxLeg = Math.max(20, safeRangeMiles * 0.85);
  const selectedPitStops: PitStop[] = [];
  const usedCodes = new Set<string>();

  // Order any pilot-added manual pitstops cleanly along start -> dest
  const orderedManual = [...manualPitStops]
    .filter((s) => haversineMiles(s.lat, s.lon, dest[0], dest[1]) > 0.5)
    .sort(
      (a, b) =>
        haversineMiles(start[0], start[1], a.lat, a.lon) -
        haversineMiles(start[0], start[1], b.lat, b.lon)
    );

  // Build legs between anchor points (start -> manual pitstops -> dest), slicing any leg exceeding safe range
  const anchorTargets: { coords: [number, number]; manualStop?: PitStop }[] = [
    ...orderedManual.map((s) => ({ coords: [s.lat, s.lon] as [number, number], manualStop: s })),
    { coords: dest },
  ];

  let cursor: [number, number] = start;
  for (const anchor of anchorTargets) {
    const legTarget = anchor.coords;

    for (let guard = 0; guard < 5; guard++) {
      const remaining = haversineMiles(cursor[0], cursor[1], legTarget[0], legTarget[1]);
      if (remaining <= maxLeg) break;

      const candidates = airportsPool.filter(
        (s) =>
          !usedCodes.has(s.code) &&
          isLandingSpotSuitableForCraft(s, aircraft) &&
          !isPointInsideForbiddenZone(s.lat, s.lon, aircraft, avoidControlledAirspace)
      )
        .map((s) => {
          const legDist = haversineMiles(cursor[0], cursor[1], s.lat, s.lon);
          const toDest = haversineMiles(s.lat, s.lon, legTarget[0], legTarget[1]);
          const efficiencyScore = legDist + toDest + (s.isFreeLanding ? 0 : 12);
          return { stop: s, legDist, toDest, efficiencyScore };
        })
        .filter((c) => c.legDist <= maxLeg && c.toDest < remaining - 6)
        .sort((a, b) => a.efficiencyScore - b.efficiencyScore);

      if (candidates.length === 0) break;
      const chosen = candidates[0];
      usedCodes.add(chosen.stop.code);
      selectedPitStops.push({
        ...chosen.stop,
        legMiles: Math.round(chosen.legDist),
        isManualPitStop: false,
      });
      cursor = [chosen.stop.lat, chosen.stop.lon];
    }

    if (anchor.manualStop && !usedCodes.has(anchor.manualStop.code)) {
      const legDist = haversineMiles(cursor[0], cursor[1], anchor.manualStop.lat, anchor.manualStop.lon);
      usedCodes.add(anchor.manualStop.code);
      selectedPitStops.push({
        ...anchor.manualStop,
        legMiles: Math.round(legDist),
        isManualPitStop: true,
        clearanceWarning:
          !isLandingSpotSuitableForCraft(anchor.manualStop, aircraft)
            ? `Caution: ${anchor.manualStop.code} may not be ideal for ${aircraft.name.split('(')[0].trim()}.`
            : undefined,
      });
      cursor = [anchor.manualStop.lat, anchor.manualStop.lon];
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
      avoidedSet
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

/**
 * Sample a polyline smoothly by exact arc-length distance traveled (prevents waypoint overshoot circles).
 */
export function samplePolylineAtDistance(
  waypoints: [number, number][],
  distanceMiles: number
): PolylineSample {
  if (waypoints.length === 0) {
    return {
      position: [34.4998, -83.5567],
      headingDeg: 0,
      segmentIndex: 0,
      remainingWaypoints: [],
      remainingMiles: 0,
      finished: true,
    };
  }
  if (waypoints.length === 1) {
    return {
      position: waypoints[0],
      headingDeg: 0,
      segmentIndex: 0,
      remainingWaypoints: [waypoints[0]],
      remainingMiles: 0,
      finished: true,
    };
  }

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const d = haversineMiles(
      waypoints[i][0],
      waypoints[i][1],
      waypoints[i + 1][0],
      waypoints[i + 1][1]
    );
    segLengths.push(d);
    totalLen += d;
  }

  const clampedDist = Math.max(0, Math.min(totalLen, distanceMiles));
  if (clampedDist >= totalLen - 0.0005 || totalLen <= 0.0005) {
    const lastIdx = waypoints.length - 1;
    const prev = waypoints[lastIdx - 1];
    const end = waypoints[lastIdx];
    return {
      position: end,
      headingDeg: bearingDegrees(prev[0], prev[1], end[0], end[1]),
      segmentIndex: lastIdx - 1,
      remainingWaypoints: [end],
      remainingMiles: 0,
      finished: true,
    };
  }

  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (acc + segLen >= clampedDist || i === segLengths.length - 1) {
      const localFrac = segLen > 1e-6 ? (clampedDist - acc) / segLen : 0;
      const a = waypoints[i];
      const b = waypoints[i + 1];
      const pos = interpolatePoint(a[0], a[1], b[0], b[1], localFrac);
      const hdg = bearingDegrees(a[0], a[1], b[0], b[1]);
      return {
        position: pos,
        headingDeg: hdg,
        segmentIndex: i,
        remainingWaypoints: [pos, ...waypoints.slice(i + 1)],
        remainingMiles: Math.max(0, totalLen - clampedDist),
        finished: false,
      };
    }
    acc += segLen;
  }

  const end = waypoints[waypoints.length - 1];
  return {
    position: end,
    headingDeg: 0,
    segmentIndex: waypoints.length - 2,
    remainingWaypoints: [end],
    remainingMiles: 0,
    finished: true,
  };
}

export function detectAirspaceProximity(
  lat: number,
  lon: number,
  aircraft: AircraftProfile,
  avoidControlledAirspace = true,
  alertBufferMiles = 4.0
): ProximityAlert | null {
  let closest: ProximityAlert | null = null;

  for (const zone of STARTER_HAZARD_ZONES) {
    const distCenter = haversineMiles(lat, lon, zone.lat, zone.lon);
    const distEdge = Number((distCenter - zone.radiusMiles).toFixed(1));
    if (distEdge <= alertBufferMiles) {
      const permission = evaluateAirspacePermission(zone, aircraft, avoidControlledAirspace);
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

function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function extractPolygonRings(geometry: GeoJSON.Geometry): number[][][] {
  if (geometry.type === 'Polygon') {
    return geometry.coordinates.length > 0 ? [geometry.coordinates[0]] : [];
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates
      .map((poly) => (poly.length > 0 ? poly[0] : []))
      .filter((ring) => ring.length >= 3);
  }
  return [];
}

function distanceToRingMiles(lat: number, lon: number, ring: number[][]): {
  inside: boolean;
  distMiles: number;
} {
  if (ring.length < 3) return { inside: false, distMiles: Infinity };
  if (pointInRing(lon, lat, ring)) {
    return { inside: true, distMiles: 0 };
  }
  let minD = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const d = pointToSegmentMiles(lat, lon, ring[i][1], ring[i][0], ring[i + 1][1], ring[i + 1][0]);
    if (d < minD) minD = d;
  }
  return { inside: false, distMiles: minD };
}

/**
 * Checks proximity to live FAA TFR polygons (GeoJSON FeatureCollection).
 */
export function detectLiveTfrProximity(
  lat: number,
  lon: number,
  tfrs: GeoJSON.FeatureCollection | null,
  aircraft: AircraftProfile,
  alertBufferMiles = 4.0
): ProximityAlert | null {
  if (!tfrs || !Array.isArray(tfrs.features) || tfrs.features.length === 0) return null;

  let closest: ProximityAlert | null = null;
  for (let idx = 0; idx < tfrs.features.length; idx++) {
    const feat = tfrs.features[idx];
    if (!feat?.geometry) continue;
    const rings = extractPolygonRings(feat.geometry);
    if (rings.length === 0) continue;

    let minDist = Infinity;
    let isInside = false;
    for (const ring of rings) {
      const res = distanceToRingMiles(lat, lon, ring);
      if (res.inside) {
        isInside = true;
        minDist = 0;
        break;
      }
      if (res.distMiles < minDist) minDist = res.distMiles;
    }

    if (minDist <= alertBufferMiles) {
      const props = (feat.properties ?? {}) as Record<string, unknown>;
      const notam = String(props.NOTAM || props.notam_id || props.id || `TFR-${idx + 1}`);
      const title = String(props.NAME || props.name || props.TYPE || `Active FAA TFR (${notam})`);
      const zone: HazardZone = {
        id: `live-tfr-${notam}`,
        name: title,
        lat,
        lon,
        radiusMiles: 0,
        kind: 'tfr',
        floorFt: String(props.LOWER_VAL || props.floorFt || 'SFC'),
        ceilingFt: String(props.UPPER_VAL || props.ceilingFt || 'VERIFY NOTAM'),
        description: String(
          props.DESCRIPTION || props.description || 'Active FAA Temporary Flight Restriction'
        ),
      };
      const permission = evaluateAirspacePermission(zone, aircraft, true);
      const alert: ProximityAlert = {
        zone,
        distanceToEdgeMiles: Number(minDist.toFixed(1)),
        inside: isInside,
        permission,
      };
      if (!closest || alert.distanceToEdgeMiles < closest.distanceToEdgeMiles) {
        closest = alert;
      }
    }
  }
  return closest;
}

/**
 * Samples a planned VFR route polyline against live TFR polygons so Preflight & Departure Board
 * warn immediately if a route passes near or through an active FAA TFR.
 */
export function routeCrossesLiveTfrs(
  waypoints: [number, number][],
  tfrs: GeoJSON.FeatureCollection | null,
  bufferMiles = 1.0
): string[] {
  if (!tfrs || !Array.isArray(tfrs.features) || tfrs.features.length === 0 || waypoints.length < 2) {
    return [];
  }

  const samplePoints: [number, number][] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const segLen = haversineMiles(a[0], a[1], b[0], b[1]);
    const steps = Math.max(1, Math.min(20, Math.ceil(segLen / 1.5)));
    for (let s = 0; s <= steps; s++) {
      samplePoints.push(interpolatePoint(a[0], a[1], b[0], b[1], s / steps));
    }
  }

  const hits = new Set<string>();
  for (let idx = 0; idx < tfrs.features.length; idx++) {
    const feat = tfrs.features[idx];
    if (!feat?.geometry) continue;
    const rings = extractPolygonRings(feat.geometry);
    if (rings.length === 0) continue;

    const props = (feat.properties ?? {}) as Record<string, unknown>;
    const label = String(props.NOTAM || props.NAME || props.name || `TFR #${idx + 1}`);

    outer: for (const pt of samplePoints) {
      for (const ring of rings) {
        const res = distanceToRingMiles(pt[0], pt[1], ring);
        if (res.inside || res.distMiles <= bufferMiles) {
          hits.add(label);
          break outer;
        }
      }
    }
  }
  return Array.from(hits);
}
