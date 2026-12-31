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
  isLowFuel: boolean;
}

export interface MountainWindHazard {
  level: 'NONE' | 'CAUTION' | 'SEVERE_ROTOR';
  crossRidgeKts: number;
  spokenAlert: string | null;
}

export interface DaylightStatus {
  label: 'LEGAL SUNRISE IN' | 'LEGAL SUNSET IN' | 'TWILIGHT ENDS IN';
  shortLabel: 'SUNRISE' | 'SUNSET' | 'TWILIGHT';
  targetTime: Date;
  targetTimeFormatted: string;
  minutesRemaining: number;
  isLegalNow: boolean;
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
  },
];

export function degreesToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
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
  fuelRemainingGal: number
): FuelAndRangeResult {
  const spanFactor = Math.max(0.85, Math.min(1.15, 28 / Math.max(16, aircraft.wingspanFt)));
  const adjustedGph = Number((aircraft.burnRateGph * (0.85 + 0.15 * spanFactor)).toFixed(2));
  const reserveFuelGal = Number(((aircraft.reserveMinutes / 60) * adjustedGph).toFixed(2));
  const totalCapacityGal = Math.max(0.5, aircraft.mainTankGal + aircraft.auxTankGal);
  const fuelPercent = Math.max(0, Math.min(100, Math.round((fuelRemainingGal / totalCapacityGal) * 100)));
  const usableFuelGal = Math.max(0, Number((fuelRemainingGal - reserveFuelGal).toFixed(2)));
  const enduranceHours = adjustedGph > 0 ? Number((usableFuelGal / adjustedGph).toFixed(2)) : 0;
  const effectiveSpeedMph = Math.max(15, groundSpeedMph);
  const safeRangeMiles = Number((enduranceHours * effectiveSpeedMph).toFixed(1));
  const totalRangeMiles =
    adjustedGph > 0 ? Number(((fuelRemainingGal / adjustedGph) * effectiveSpeedMph).toFixed(1)) : 0;
  const liveMpg = adjustedGph > 0 ? Number((effectiveSpeedMph / adjustedGph).toFixed(1)) : 0;
  const isLowFuel = fuelRemainingGal <= reserveFuelGal * 1.35;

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
    isLowFuel,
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
      spokenAlert:
        'Severe mountain rotor risk detected. Expect strong leeward downdrafts — avoid ridge lee side or cross at 45 degrees with 1,500+ ft clearance.',
    };
  }

  if (ridgeHeightFt >= 500 && effectiveWind >= 10) {
    return {
      level: 'CAUTION',
      crossRidgeKts,
      spokenAlert:
        'Mountain wind detected. Expect strong windward updrafts and leeward sink — cross ridges at 45 degrees with 1,000+ ft clearance.',
    };
  }

  return {
    level: 'NONE',
    crossRidgeKts,
    spokenAlert: null,
  };
}

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function getDaylightStatus(
  lat: number,
  lon: number,
  has3miStrobe: boolean,
  now: Date = new Date()
): DaylightStatus {
  const twilightMs = has3miStrobe ? 30 * 60 * 1000 : 0;

  const today = SunCalc.getTimes(now, lat, lon);
  const legalStartToday = new Date(today.sunrise.getTime() - twilightMs);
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
      isLegalNow: false,
      severity: 'danger',
    };
  }

  if (now <= legalEndToday) {
    const mins = Math.max(0, Math.round((legalEndToday.getTime() - now.getTime()) / 60000));
    const inEveningTwilight = has3miStrobe && now > officialSunset;
    return {
      label: inEveningTwilight ? 'TWILIGHT ENDS IN' : 'LEGAL SUNSET IN',
      shortLabel: inEveningTwilight ? 'TWILIGHT' : 'SUNSET',
      targetTime: legalEndToday,
      targetTimeFormatted: formatClockTime(legalEndToday),
      minutesRemaining: mins,
      isLegalNow: true,
      severity: mins <= 20 ? 'danger' : mins <= 45 ? 'caution' : 'ok',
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
    isLegalNow: false,
    severity: 'danger',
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
