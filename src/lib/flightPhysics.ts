import SunCalc from 'suncalc';
import type { AircraftIconType } from '../utils/aircraftIcons';

export interface AircraftProfile {
  id: string;
  name: string;
  category: 'part103' | 'paramotor' | 'helicopter' | 'trike' | 'lsa';
  iconType: AircraftIconType;
  liveryColor: string;
  cruiseSpeedKts: number;
  burnRateGph: number;
  mainTankGal: number;
  auxTankGal: number;
  wingspanFt: number;
  glideRatio: number; // Engine-out glide distance per foot of altitude (e.g. 7 = 7:1)
  reserveMinutes: number;
  has3miStrobe: boolean;
  maxSafeWindKts: number;
  headingConeVisibility: number; // 0 - 100 forward visibility cone intensity
}

export interface FuelCalibrationEntry {
  factor: number; // Rolling multiplier on calculated GPH (clamped 0.75 - 1.35)
  flightsLogged: number;
  lastUpdatedIso: string;
  learnedCruiseKts?: number; // Rolling observed real-world cruise speed (KT)
  speedFlightsLogged?: number;
  observedAvgMpg?: number;
  totalLoggedMiles?: number;
}

export type FuelCalibrationStore = Record<string, FuelCalibrationEntry>;

export interface AircraftLearningSummary {
  stage: 'BASELINE' | 'CALIBRATING' | 'DIALED_IN';
  badge: string;
  effectiveCruiseKts: number;
  effectiveGph: number;
  flightsLogged: number;
  speedFlightsLogged: number;
  totalLoggedMiles: number;
  observedAvgMpg: number | null;
  headline: string;
}

const FUEL_CAL_STORAGE_KEY = 'flapmaps_fuel_cal_v1';
const SAVED_AIRCRAFT_STORAGE_KEY = 'flapmaps_saved_aircraft_v1';
const FLEET_STORAGE_KEY = 'flapmaps_fleet_v2';
const ACTIVE_AIRCRAFT_ID_KEY = 'flapmaps_active_aircraft_id_v1';

export type SavedAircraftStore = Record<string, AircraftProfile>;

export function loadFuelCalibrationStore(): FuelCalibrationStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FUEL_CAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as FuelCalibrationStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFuelCalibrationStore(store: FuelCalibrationStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FUEL_CAL_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues
  }
}

export function getAircraftFuelCalibration(
  store: FuelCalibrationStore,
  aircraftId: string
): FuelCalibrationEntry {
  const existing = store[aircraftId];
  if (existing && Number.isFinite(existing.factor)) {
    return existing;
  }
  return {
    factor: 1.0,
    flightsLogged: 0,
    lastUpdatedIso: '',
    speedFlightsLogged: 0,
    totalLoggedMiles: 0,
  };
}

export function getEffectiveCruiseKts(
  aircraft: AircraftProfile,
  calibration?: FuelCalibrationEntry
): number {
  if (
    calibration?.learnedCruiseKts &&
    Number.isFinite(calibration.learnedCruiseKts) &&
    (calibration.speedFlightsLogged ?? 0) > 0
  ) {
    return Math.round(calibration.learnedCruiseKts);
  }
  return aircraft.cruiseSpeedKts;
}

export function getAircraftLearningSummary(
  aircraft: AircraftProfile,
  calibration?: FuelCalibrationEntry
): AircraftLearningSummary {
  const cal = calibration ?? {
    factor: 1.0,
    flightsLogged: 0,
    lastUpdatedIso: '',
    speedFlightsLogged: 0,
    totalLoggedMiles: 0,
  };
  const fuelFlights = cal.flightsLogged ?? 0;
  const speedFlights = cal.speedFlightsLogged ?? 0;
  const totalFlights = Math.max(fuelFlights, speedFlights);
  const totalLoggedMiles = Number((cal.totalLoggedMiles ?? 0).toFixed(1));
  const effectiveCruiseKts = getEffectiveCruiseKts(aircraft, cal);
  const spanFactor = Math.max(0.85, Math.min(1.15, 28 / Math.max(16, aircraft.wingspanFt)));
  const effectiveGph = Number(
    (aircraft.burnRateGph * (0.85 + 0.15 * spanFactor) * cal.factor).toFixed(2)
  );
  const observedAvgMpg =
    cal.observedAvgMpg && Number.isFinite(cal.observedAvgMpg) ? Number(cal.observedAvgMpg.toFixed(1)) : null;

  if (totalFlights === 0) {
    return {
      stage: 'BASELINE',
      badge: 'SPEC BASELINE',
      effectiveCruiseKts,
      effectiveGph,
      flightsLogged: fuelFlights,
      speedFlightsLogged: speedFlights,
      totalLoggedMiles,
      observedAvgMpg,
      headline: 'Using book specs — log flights & fuel to sharpen speed, GPH, and safe range.',
    };
  }

  const stage: AircraftLearningSummary['stage'] = totalFlights >= 3 ? 'DIALED_IN' : 'CALIBRATING';
  const badge = stage === 'DIALED_IN' ? `DIALED IN · ${totalFlights} FLTS` : `LEARNING · ${totalFlights} FLT${totalFlights === 1 ? '' : 'S'}`;
  const speedDiff = effectiveCruiseKts - aircraft.cruiseSpeedKts;
  const speedPart =
    speedFlights > 0
      ? `~${effectiveCruiseKts} KT cruise (${speedDiff >= 0 ? '+' : ''}${speedDiff} vs spec)`
      : `${effectiveCruiseKts} KT spec cruise`;
  const fuelPart =
    fuelFlights > 0
      ? `${effectiveGph} GPH (${cal.factor.toFixed(2)}x)`
      : `${effectiveGph} GPH baseline`;

  return {
    stage,
    badge,
    effectiveCruiseKts,
    effectiveGph,
    flightsLogged: fuelFlights,
    speedFlightsLogged: speedFlights,
    totalLoggedMiles,
    observedAvgMpg,
    headline: `Learned over ${totalFlights} flight${totalFlights === 1 ? '' : 's'}: ${speedPart} · ${fuelPart}${observedAvgMpg ? ` · ${observedAvgMpg} MPG real` : ''}.`,
  };
}

/**
 * Blend actual post-flight burn AND observed real-world cruise speed into the aircraft's
 * personal performance curve so safe range, GPH, and ETA evolve automatically over time.
 */
export function recordFlightFuelCalibration(
  store: FuelCalibrationStore,
  aircraftId: string,
  expectedBurnGal: number,
  actualBurnGal: number,
  opts?: {
    distanceMiles?: number;
    durationMinutes?: number;
    specCruiseKts?: number;
  }
): { store: FuelCalibrationStore; entry: FuelCalibrationEntry } {
  const prev = getAircraftFuelCalibration(store, aircraftId);
  let nextFactor = prev.factor;
  let nextFuelFlights = prev.flightsLogged;

  if (expectedBurnGal > 0.05 && actualBurnGal > 0.01) {
    const observedRatio = Math.max(0.65, Math.min(1.5, actualBurnGal / expectedBurnGal));
    const weightNew = prev.flightsLogged === 0 ? 0.5 : 0.25;
    const blended = prev.factor * (1 - weightNew) + prev.factor * observedRatio * weightNew;
    nextFactor = Number(Math.max(0.75, Math.min(1.35, blended)).toFixed(3));
    nextFuelFlights = prev.flightsLogged + 1;
  }

  let nextCruiseKts = prev.learnedCruiseKts;
  let nextSpeedFlights = prev.speedFlightsLogged ?? 0;
  let nextObservedMpg = prev.observedAvgMpg;
  const dist = opts?.distanceMiles ?? 0;
  const durMin = opts?.durationMinutes ?? 0;
  const specKts = opts?.specCruiseKts ?? 42;

  if (dist >= 1.5 && durMin >= 4) {
    const observedKts = (dist / (durMin / 60)) / 1.15078;
    const minKts = Math.max(12, specKts * 0.7);
    const maxKts = specKts * 1.3;
    const clampedObsKts = Math.max(minKts, Math.min(maxKts, observedKts));
    const baseKts = prev.learnedCruiseKts ?? specKts;
    const w = nextSpeedFlights === 0 ? 0.35 : 0.22;
    nextCruiseKts = Number((baseKts * (1 - w) + clampedObsKts * w).toFixed(1));
    nextSpeedFlights += 1;
  }

  if (actualBurnGal > 0.02 && dist >= 0.5) {
    const flightMpg = dist / actualBurnGal;
    if (prev.observedAvgMpg && Number.isFinite(prev.observedAvgMpg)) {
      nextObservedMpg = Number((prev.observedAvgMpg * 0.7 + flightMpg * 0.3).toFixed(1));
    } else {
      nextObservedMpg = Number(flightMpg.toFixed(1));
    }
  }

  const entry: FuelCalibrationEntry = {
    factor: nextFactor,
    flightsLogged: nextFuelFlights,
    lastUpdatedIso: new Date().toISOString(),
    learnedCruiseKts: nextCruiseKts,
    speedFlightsLogged: nextSpeedFlights,
    observedAvgMpg: nextObservedMpg,
    totalLoggedMiles: Number(((prev.totalLoggedMiles ?? 0) + Math.max(0, dist)).toFixed(1)),
  };

  const nextStore: FuelCalibrationStore = {
    ...store,
    [aircraftId]: entry,
  };
  saveFuelCalibrationStore(nextStore);
  return { store: nextStore, entry };
}

/**
 * Learn observed cruise speed & mileage even when a pilot skips entering tank fuel.
 */
export function recordFlightSpeedOnly(
  store: FuelCalibrationStore,
  aircraftId: string,
  distanceMiles: number,
  durationMinutes: number,
  specCruiseKts: number
): { store: FuelCalibrationStore; entry: FuelCalibrationEntry } {
  return recordFlightFuelCalibration(store, aircraftId, 0, 0, {
    distanceMiles,
    durationMinutes,
    specCruiseKts,
  });
}

export function resetAircraftFuelCalibration(
  store: FuelCalibrationStore,
  aircraftId: string
): FuelCalibrationStore {
  const nextStore = { ...store };
  delete nextStore[aircraftId];
  saveFuelCalibrationStore(nextStore);
  return nextStore;
}

export function loadSavedAircraftStore(): SavedAircraftStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SAVED_AIRCRAFT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedAircraftStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveFleetArray(fleet: AircraftProfile[], activeId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FLEET_STORAGE_KEY, JSON.stringify(fleet));
    if (activeId) {
      window.localStorage.setItem(ACTIVE_AIRCRAFT_ID_KEY, activeId);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function setActiveAircraftId(aircraftId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_AIRCRAFT_ID_KEY, aircraftId);
  } catch {
    // Ignore storage quota issues
  }
}

export function loadFleetProfiles(starters: AircraftProfile[]): AircraftProfile[] {
  const fallback = starters[0];
  if (typeof window === 'undefined') return [fallback];
  try {
    const rawV2 = window.localStorage.getItem(FLEET_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item: AircraftProfile) => {
          const base = starters.find((s) => s.category === item.category) ?? fallback;
          return { ...base, ...item };
        });
      }
    }

    // Seamless migration from v11 map store if present
    const v1Map = loadSavedAircraftStore();
    const v1List = Object.values(v1Map);
    if (v1List.length > 0) {
      const migrated = v1List.map((item) => {
        const base = starters.find((s) => s.id === item.id || s.category === item.category) ?? fallback;
        return { ...base, ...item };
      });
      saveFleetArray(migrated);
      return migrated;
    }

    return [fallback];
  } catch {
    return [fallback];
  }
}

export function loadActiveAircraftFromFleet(fleet: AircraftProfile[]): AircraftProfile {
  if (fleet.length === 0) return STARTER_AIRCRAFT[0];
  if (typeof window === 'undefined') return fleet[0];
  try {
    const activeId = window.localStorage.getItem(ACTIVE_AIRCRAFT_ID_KEY);
    if (activeId) {
      const found = fleet.find((f) => f.id === activeId);
      if (found) return found;
    }
    return fleet[0];
  } catch {
    return fleet[0];
  }
}

export function saveFleetProfile(
  fleet: AircraftProfile[],
  profile: AircraftProfile
): AircraftProfile[] {
  const idx = fleet.findIndex((f) => f.id === profile.id);
  const next =
    idx >= 0
      ? fleet.map((f, i) => (i === idx ? profile : f))
      : [...fleet, profile];
  saveFleetArray(next, profile.id);
  return next;
}

export function deleteFleetProfile(
  fleet: AircraftProfile[],
  aircraftId: string
): AircraftProfile[] {
  if (fleet.length <= 1) return fleet;
  const next = fleet.filter((f) => f.id !== aircraftId);
  saveFleetArray(next, next[0]?.id);
  return next;
}

export function createNewAircraftFromTemplate(
  template: AircraftProfile,
  existingFleet: AircraftProfile[]
): AircraftProfile {
  const shortBase = template.name.split('(')[0].trim();
  const sameBaseCount = existingFleet.filter((f) => f.category === template.category).length;
  const suffix = sameBaseCount > 0 ? ` #${sameBaseCount + 1}` : ' (Custom)';
  return {
    ...template,
    id: `craft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${shortBase}${suffix}`,
  };
}

export interface WeatherConditions {
  tempC: number;
  dewpointC: number;
  fieldElevationFt: number;
  windSpeedKts: number;
  windGustKts: number;
  windDirectionDeg: number;
  visibilitySm: number;
  /** Optional flying-altitude winds from Open-Meteo (80m ≈ 260 ft AGL, 120m ≈ 400 ft AGL) */
  surfaceWindSpeedKts?: number;
  surfaceWindDirectionDeg?: number;
  wind80mKts?: number;
  wind80mDirDeg?: number;
  wind120mKts?: number;
  wind120mDirDeg?: number;
}

export interface WindTriangleResult {
  groundSpeedKts: number;
  groundSpeedMph: number;
  windCorrectionAngleDeg: number; // + right crab, - left crab
  headingToSteerTrueDeg: number;
  headwindKts: number;
  crosswindKts: number;
  isHeadwindExcessive: boolean;
}

export interface FuelAndRangeResult {
  usableFuelGal: number;
  reserveFuelGal: number;
  totalCapacityGal: number;
  fuelPercent: number;
  enduranceHours: number;
  safeRangeMiles: number;
  totalRangeMiles: number;
  liveMpg: number;
  adjustedGph: number;
  calibrationFactor: number;
  flightsLogged: number;
  isLowFuel: boolean;
  isCriticalFuel: boolean;
}

export interface MountainWindHazard {
  level: 'NONE' | 'CAUTION' | 'SEVERE_ROTOR';
  crossRidgeKts: number;
  spokenAlert: string | null;
  emergencyDirections: string | null;
}

export interface DaylightStatus {
  label: 'LEGAL SUNRISE IN' | 'LEGAL SUNSET IN' | 'TWILIGHT ENDS IN';
  shortLabel: 'SUNRISE' | 'SUNSET' | 'TWILIGHT';
  targetTime: Date;
  targetTimeFormatted: string;
  minutesRemaining: number;
  isLegalNow: boolean;
  inTwilightWindow: boolean;
  requiresUncontrolledForTwilight: boolean;
  isPart103DaylightRestricted: boolean;
  severity: 'ok' | 'caution' | 'danger';
}

export interface WindComponents {
  headwindKts: number;
  crosswindKts: number;
  blowTowardDeg: number;
  fromCardinal: string;
  summary: string;
  beginnerSummary: string;
}

export interface WeatherMinimumsCheck {
  meetsMinimums: boolean;
  severity: 'ok' | 'caution' | 'danger';
  summary: string;
}

export const STARTER_AIRCRAFT: AircraftProfile[] = [
  {
    id: 'high-wing-103',
    name: 'High-Wing Ultralight (Part 103)',
    category: 'part103',
    iconType: 'ultralight',
    liveryColor: '#f5b700',
    cruiseSpeedKts: 42,
    burnRateGph: 1.6,
    mainTankGal: 5.0,
    auxTankGal: 0,
    wingspanFt: 28,
    glideRatio: 7.5,
    reserveMinutes: 20,
    has3miStrobe: true,
    maxSafeWindKts: 12,
    headingConeVisibility: 75,
  },
  {
    id: 'paramotor-ppg',
    name: 'Paramotor PPG (Foot-Launch)',
    category: 'paramotor',
    iconType: 'paramotor',
    liveryColor: '#14b8a6',
    cruiseSpeedKts: 26,
    burnRateGph: 1.1,
    mainTankGal: 3.5,
    auxTankGal: 0,
    wingspanFt: 34,
    glideRatio: 6.5,
    reserveMinutes: 20,
    has3miStrobe: false,
    maxSafeWindKts: 10,
    headingConeVisibility: 75,
  },
  {
    id: 'light-heli',
    name: 'Light Helicopter (R22 / Mosquito)',
    category: 'helicopter',
    iconType: 'helicopter',
    liveryColor: '#ef4444',
    cruiseSpeedKts: 82,
    burnRateGph: 6.5,
    mainTankGal: 19.0,
    auxTankGal: 10.0,
    wingspanFt: 25,
    glideRatio: 4.0,
    reserveMinutes: 30,
    has3miStrobe: true,
    maxSafeWindKts: 22,
    headingConeVisibility: 75,
  },
  {
    id: 'trike-ws',
    name: 'Weight-Shift Trike',
    category: 'trike',
    iconType: 'trike',
    liveryColor: '#38bdf8',
    cruiseSpeedKts: 50,
    burnRateGph: 2.5,
    mainTankGal: 8.0,
    auxTankGal: 2.0,
    wingspanFt: 31,
    glideRatio: 8.0,
    reserveMinutes: 25,
    has3miStrobe: true,
    maxSafeWindKts: 15,
    headingConeVisibility: 75,
  },
  {
    id: 'bush-lsa',
    name: 'Light Sport / Bush Plane',
    category: 'lsa',
    iconType: 'lightplane',
    liveryColor: '#22c55e',
    cruiseSpeedKts: 88,
    burnRateGph: 4.5,
    mainTankGal: 18.0,
    auxTankGal: 6.0,
    wingspanFt: 30,
    glideRatio: 9.5,
    reserveMinutes: 30,
    has3miStrobe: true,
    maxSafeWindKts: 20,
    headingConeVisibility: 75,
  },
];

export function degreesToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

/**
 * Exact E6B wind-triangle solver: computes true wind-corrected groundspeed,
 * crab angle (WCA), and heading to steer along desired true course.
 */
export function calculateWindCorrectedGroundspeed(
  tasKts: number,
  windSpeedKts: number,
  windFromDeg: number,
  desiredCourseTrueDeg: number
): WindTriangleResult {
  const safeTas = Math.max(12, tasKts);
  const safeWind = Math.max(0, windSpeedKts);
  const relRad = ((windFromDeg - desiredCourseTrueDeg) * Math.PI) / 180;
  const crosswindKts = safeWind * Math.sin(relRad);
  const headwindKts = safeWind * Math.cos(relRad);

  const sinWca = crosswindKts / safeTas;
  if (Math.abs(sinWca) >= 0.98) {
    // Wind exceeds aircraft airspeed capability to hold course
    const minGsKts = Math.max(4, Math.round(safeTas - safeWind));
    return {
      groundSpeedKts: minGsKts,
      groundSpeedMph: Math.round(minGsKts * 1.15078),
      windCorrectionAngleDeg: Math.sign(crosswindKts) * 45,
      headingToSteerTrueDeg: Math.round(
        ((desiredCourseTrueDeg + Math.sign(crosswindKts) * 45) % 360 + 360) % 360
      ),
      headwindKts: Math.round(headwindKts),
      crosswindKts: Math.round(crosswindKts),
      isHeadwindExcessive: true,
    };
  }

  const wcaRad = Math.asin(sinWca);
  const wcaDeg = Math.round((wcaRad * 180) / Math.PI);
  const rawGsKts = safeTas * Math.cos(wcaRad) - headwindKts;
  const isHeadwindExcessive = rawGsKts <= safeTas * 0.35 || safeWind >= safeTas * 0.8;
  const clampedGsKts = Math.max(5, Math.round(rawGsKts));

  return {
    groundSpeedKts: clampedGsKts,
    groundSpeedMph: Math.round(clampedGsKts * 1.15078),
    windCorrectionAngleDeg: wcaDeg,
    headingToSteerTrueDeg: Math.round(((desiredCourseTrueDeg + wcaDeg) % 360 + 360) % 360),
    headwindKts: Math.round(headwindKts),
    crosswindKts: Math.round(crosswindKts),
    isHeadwindExcessive,
  };
}

/**
 * Engine-out conservative glide radius in statute miles (applies 25% safety margin for turn/wind).
 */
export function calculateGlideRadiusMiles(altitudeAglFt: number, glideRatio: number): number {
  const safeAgl = Math.max(0, altitudeAglFt - 150); // reserve 150 ft for flare/pattern
  const rawFeet = safeAgl * Math.max(3, glideRatio) * 0.75;
  return Number(Math.max(0.25, rawFeet / 5280).toFixed(2));
}

export function calculateFuelAndRange(
  aircraft: AircraftProfile,
  groundSpeedMph: number,
  fuelRemainingGal: number,
  calibration?: FuelCalibrationEntry
): FuelAndRangeResult {
  const calFactor = calibration?.factor ?? 1.0;
  const flightsLogged = calibration?.flightsLogged ?? 0;
  const spanFactor = Math.max(0.85, Math.min(1.15, 28 / Math.max(16, aircraft.wingspanFt)));
  const adjustedGph = Number(
    (aircraft.burnRateGph * (0.85 + 0.15 * spanFactor) * calFactor).toFixed(2)
  );
  const reserveFuelGal = Number(((aircraft.reserveMinutes / 60) * adjustedGph).toFixed(2));
  const totalCapacityGal = Math.max(0.5, aircraft.mainTankGal + aircraft.auxTankGal);
  const fuelPercent = Math.max(
    0,
    Math.min(100, Math.round((fuelRemainingGal / totalCapacityGal) * 100))
  );
  const usableFuelGal = Math.max(0, Number((fuelRemainingGal - reserveFuelGal).toFixed(2)));
  const enduranceHours = adjustedGph > 0 ? Number((usableFuelGal / adjustedGph).toFixed(2)) : 0;
  const effectiveSpeedMph = Math.max(8, groundSpeedMph);
  const safeRangeMiles = Number((enduranceHours * effectiveSpeedMph).toFixed(1));
  const totalRangeMiles =
    adjustedGph > 0 ? Number(((fuelRemainingGal / adjustedGph) * effectiveSpeedMph).toFixed(1)) : 0;
  const liveMpg = adjustedGph > 0 ? Number((effectiveSpeedMph / adjustedGph).toFixed(1)) : 0;
  const isLowFuel = fuelPercent <= 20 || fuelRemainingGal <= reserveFuelGal * 1.35;
  const isCriticalFuel = fuelPercent <= 10;

  return {
    usableFuelGal,
    reserveFuelGal,
    totalCapacityGal,
    fuelPercent,
    enduranceHours,
    safeRangeMiles,
    totalRangeMiles,
    liveMpg,
    adjustedGph,
    calibrationFactor: calFactor,
    flightsLogged,
    isLowFuel,
    isCriticalFuel,
  };
}

/**
 * Checks basic VFR / 14 CFR § 103.23 visibility & fog spread minimums.
 */
export function checkVfrWeatherMinimums(
  aircraft: AircraftProfile,
  weather: WeatherConditions
): WeatherMinimumsCheck {
  const isPart103 = aircraft.category === 'part103' || aircraft.category === 'paramotor';
  const tempDewSpread = weather.tempC - weather.dewpointC;

  if (isPart103 && weather.visibilitySm < 1) {
    return {
      meetsMinimums: false,
      severity: 'danger',
      summary: 'Below 14 CFR § 103.23 Class G minimum (1 SM visibility required below 1,200 ft AGL).',
    };
  }
  if (!isPart103 && weather.visibilitySm < 3) {
    return {
      meetsMinimums: false,
      severity: 'danger',
      summary: 'Visibility below standard 3 SM VFR minimums (14 CFR § 91.155).',
    };
  }
  if (weather.visibilitySm < 3 || tempDewSpread <= 2) {
    return {
      meetsMinimums: true,
      severity: 'caution',
      summary:
        tempDewSpread <= 2
          ? `Narrow temp/dewpoint spread (${tempDewSpread}°C) — high risk of sudden fog or low mist.`
          : 'Marginal VFR visibility (< 3 SM) — stay below 1,200 ft AGL in Class G & clear of clouds (§ 103.23).',
    };
  }
  return {
    meetsMinimums: true,
    severity: 'ok',
    summary: 'Visibility meets basic VFR minimums — stay clear of clouds and maintain visual surface reference.',
  };
}

export function assessMountainWindHazard(
  aircraft: AircraftProfile,
  windSpeedKts: number,
  windDirDeg: number,
  ridgeOrientationDeg: number,
  ridgeHeightFt: number
): MountainWindHazard {
  const angleDiffRad = ((windDirDeg - ridgeOrientationDeg) * Math.PI) / 180;
  const crossRidgeKts = Math.abs(Math.round(windSpeedKts * Math.sin(angleDiffRad)));
  const lightAircraftBoost =
    aircraft.category === 'paramotor' || aircraft.category === 'part103' ? 1.25 : 1.0;
  const effectiveWind = crossRidgeKts * lightAircraftBoost;

  if (ridgeHeightFt >= 600 && effectiveWind >= 16) {
    return {
      level: 'SEVERE_ROTOR',
      crossRidgeKts,
      spokenAlert: 'Severe mountain rotor risk detected. Expect strong leeward downdrafts.',
      emergencyDirections:
        'Stay off the downwind (lee) side of the ridge. Climb early to 1,500+ ft above the peak, cross at a 45-degree angle for a quick escape turn, or divert to a valley field.',
    };
  }

  if (ridgeHeightFt >= 500 && effectiveWind >= 10) {
    return {
      level: 'CAUTION',
      crossRidgeKts,
      spokenAlert: 'Mountain wind detected. Expect strong windward updrafts and leeward sink.',
      emergencyDirections:
        'Climb before reaching the ridge (1,000+ ft clearance), approach at a 45-degree angle so you can turn back toward lower terrain if you hit sink, and keep maneuvering speed.',
    };
  }

  return {
    level: 'NONE',
    crossRidgeKts,
    spokenAlert: null,
    emergencyDirections: null,
  };
}

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * Computes legal daylight window per 14 CFR § 103.11 (Part 103 / Paramotor)
 * and distinguishes certificated Night VFR aircraft (Helicopter / Trike / LSA).
 */
export function getDaylightStatus(
  lat: number,
  lon: number,
  has3miStrobe: boolean,
  now: Date = new Date(),
  aircraftCategory: AircraftProfile['category'] = 'part103'
): DaylightStatus {
  const isPart103 = aircraftCategory === 'part103' || aircraftCategory === 'paramotor';
  const twilightMs = has3miStrobe ? 30 * 60 * 1000 : 0;

  const today = SunCalc.getTimes(now, lat, lon);
  const legalStartToday = new Date(today.sunrise.getTime() - twilightMs);
  const officialSunrise = today.sunrise;
  const officialSunset = today.sunset;
  const legalEndToday = new Date(today.sunset.getTime() + twilightMs);

  if (now < legalStartToday) {
    const mins = Math.max(0, Math.round((legalStartToday.getTime() - now.getTime()) / 60000));
    return {
      label: 'LEGAL SUNRISE IN',
      shortLabel: 'SUNRISE',
      targetTime: legalStartToday,
      targetTimeFormatted: formatClockTime(legalStartToday),
      minutesRemaining: mins,
      isLegalNow: !isPart103, // Night VFR legal for certificated aircraft w/ 91.205 equipment
      inTwilightWindow: false,
      requiresUncontrolledForTwilight: false,
      isPart103DaylightRestricted: isPart103,
      severity: isPart103 ? 'danger' : 'caution',
    };
  }

  if (now <= legalEndToday) {
    const mins = Math.max(0, Math.round((legalEndToday.getTime() - now.getTime()) / 60000));
    const inMorningTwilight = has3miStrobe && now < officialSunrise;
    const inEveningTwilight = has3miStrobe && now > officialSunset;
    const inTwilight = inMorningTwilight || inEveningTwilight;
    return {
      label: inEveningTwilight ? 'TWILIGHT ENDS IN' : 'LEGAL SUNSET IN',
      shortLabel: inEveningTwilight ? 'TWILIGHT' : 'SUNSET',
      targetTime: legalEndToday,
      targetTimeFormatted: formatClockTime(legalEndToday),
      minutesRemaining: mins,
      isLegalNow: true,
      inTwilightWindow: inTwilight,
      requiresUncontrolledForTwilight: isPart103 && inTwilight,
      isPart103DaylightRestricted: isPart103,
      severity: mins <= 20 ? 'danger' : mins <= 45 || inTwilight ? 'caution' : 'ok',
    };
  }

  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const nextDay = SunCalc.getTimes(tomorrow, lat, lon);
  const legalStartTomorrow = new Date(nextDay.sunrise.getTime() - twilightMs);
  const mins = Math.max(0, Math.round((legalStartTomorrow.getTime() - now.getTime()) / 60000));

  return {
    label: 'LEGAL SUNRISE IN',
    shortLabel: 'SUNRISE',
    targetTime: legalStartTomorrow,
    targetTimeFormatted: formatClockTime(legalStartTomorrow),
    minutesRemaining: mins,
    isLegalNow: !isPart103,
    inTwilightWindow: false,
    requiresUncontrolledForTwilight: false,
    isPart103DaylightRestricted: isPart103,
    severity: isPart103 ? 'danger' : 'caution',
  };
}

export function getWindComponents(
  windSpeedKts: number,
  windFromDeg: number,
  aircraftHeadingDeg: number
): WindComponents {
  const relRad = ((windFromDeg - aircraftHeadingDeg) * Math.PI) / 180;
  const headwindKts = Math.round(windSpeedKts * Math.cos(relRad));
  const crosswindKts = Math.round(windSpeedKts * Math.sin(relRad));
  const blowTowardDeg = (windFromDeg + 180) % 360;
  const fromCardinal = degreesToCardinal(windFromDeg);

  const headLabel =
    headwindKts > 1
      ? `${headwindKts}KT HEAD`
      : headwindKts < -1
      ? `${Math.abs(headwindKts)}KT TAIL`
      : 'NEUTRAL';

  const crossLabel =
    Math.abs(crosswindKts) > 1
      ? `${Math.abs(crosswindKts)}KT ${crosswindKts > 0 ? 'R' : 'L'}-XW`
      : 'LOW XW';

  const beginnerHead =
    headwindKts > 2
      ? 'Slowing you down'
      : headwindKts < -2
      ? 'Pushing you faster'
      : 'Steady air';
  const beginnerSide =
    Math.abs(crosswindKts) > 3
      ? crosswindKts > 0
        ? 'pushing from right'
        : 'pushing from left'
      : 'calm crosswind';

  return {
    headwindKts,
    crosswindKts,
    blowTowardDeg,
    fromCardinal,
    summary: `${headLabel} · ${crossLabel}`,
    beginnerSummary: `${beginnerHead}, ${beginnerSide}`,
  };
}

export function computeDensityAltitudeFt(fieldElevationFt: number, tempC: number): number {
  const isaTempC = 15 - (fieldElevationFt / 1000) * 1.98;
  return Math.round(fieldElevationFt + 120 * (tempC - isaTempC));
}

export function formatDurationCompact(totalMinutes: number): string {
  const clamped = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(clamped / 60);
  const mins = clamped % 60;
  if (hrs === 0) return `${mins}M`;
  return `${hrs}H ${mins.toString().padStart(2, '0')}M`;
}
