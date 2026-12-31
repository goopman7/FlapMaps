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
}

export type FuelCalibrationStore = Record<string, FuelCalibrationEntry>;

const FUEL_CAL_STORAGE_KEY = 'flapmaps_fuel_cal_v1';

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
  };
}

/**
 * Blend actual post-flight burn against predicted burn using a 75%/25% rolling average
 * so the fuel meter sharpens across multiple flights without overreacting to a single outlier.
 */
export function recordFlightFuelCalibration(
  store: FuelCalibrationStore,
  aircraftId: string,
  expectedBurnGal: number,
  actualBurnGal: number
): { store: FuelCalibrationStore; entry: FuelCalibrationEntry } {
  const prev = getAircraftFuelCalibration(store, aircraftId);
  if (expectedBurnGal <= 0.05 || actualBurnGal <= 0.01) {
    return { store, entry: prev };
  }
  const observedRatio = Math.max(0.65, Math.min(1.5, actualBurnGal / expectedBurnGal));
  const weightNew = prev.flightsLogged === 0 ? 0.5 : 0.25;
  const blended = prev.factor * (1 - weightNew) + prev.factor * observedRatio * weightNew;
  const clamped = Number(Math.max(0.75, Math.min(1.35, blended)).toFixed(3));

  const entry: FuelCalibrationEntry = {
    factor: clamped,
    flightsLogged: prev.flightsLogged + 1,
    lastUpdatedIso: new Date().toISOString(),
  };

  const nextStore: FuelCalibrationStore = {
    ...store,
    [aircraftId]: entry,
  };
  saveFuelCalibrationStore(nextStore);
  return { store: nextStore, entry };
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

export interface WeatherConditions {
  tempC: number;
  dewpointC: number;
  fieldElevationFt: number;
  windSpeedKts: number;
  windGustKts: number;
  windDirectionDeg: number;
  visibilitySm: number;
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
