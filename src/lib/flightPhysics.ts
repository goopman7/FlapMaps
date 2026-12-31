import SunCalc from 'suncalc';

export type AircraftCategory =
  | 'part103_ultralight'
  | 'paramotor'
  | 'helicopter'
  | 'lsa_mosaic'
  | 'ga_part91';

export type EngineType = '2stroke' | '4stroke' | 'turbine' | 'electric';
export type DragClass = 'open_frame' | 'strut_high_wing' | 'sleek_composite' | 'rotorcraft';
export type CursorIconType = 'ultralight' | 'paramotor' | 'helicopter' | 'ga_plane';

export interface AircraftProfile {
  id: string;
  name: string;
  category: AircraftCategory;
  engineType: EngineType;
  fuelType: 'mogas_e0' | '100ll' | 'jet_a' | 'electric';
  oilMixRatio?: number;
  mainTankGal: number;
  auxTankGal: number;
  unusableFuelGal: number;
  reserveMinutes: number;
  wingspanFt?: number;
  rotorDiameterFt?: number;
  canopyAreaM2?: number;
  hasWinglets?: boolean;
  dragClass: DragClass;
  grossWeightLbs: number;
  cruiseSpeedKts: number;
  cruiseGph: number;
  glideRatio: number;
  has3miStrobe: boolean;
  hasRadioTransponder: boolean;
  nightVfrCapable: boolean;
  maxWindKts: number;
  maxGustSpreadKts: number;
  cursorIcon: CursorIconType;
  cursorColor: string;
}

export interface WeatherConditions {
  tempC: number;
  dewpointC: number;
  fieldElevationFt: number;
  altimeterInHg?: number;
  windSpeedKts: number;
  windGustKts: number;
  windDirectionDeg: number;
  visibilitySm: number;
  ceilingFtAgl?: number | null;
}

export const STARTER_AIRCRAFT: AircraftProfile[] = [
  {
    id: 'part103-airlite',
    name: 'Part 103 High-Wing Ultralight',
    category: 'part103_ultralight',
    engineType: '2stroke',
    fuelType: 'mogas_e0',
    oilMixRatio: 50,
    mainTankGal: 5.0,
    auxTankGal: 0,
    unusableFuelGal: 0.25,
    reserveMinutes: 30,
    wingspanFt: 28,
    hasWinglets: false,
    dragClass: 'open_frame',
    grossWeightLbs: 480,
    cruiseSpeedKts: 42,
    cruiseGph: 2.6,
    glideRatio: 8.5,
    has3miStrobe: false,
    hasRadioTransponder: false,
    nightVfrCapable: false,
    maxWindKts: 12,
    maxGustSpreadKts: 6,
    cursorIcon: 'ultralight',
    cursorColor: '#f5b700',
  },
  {
    id: 'ppg-paramotor',
    name: 'Paramotor (PPG 200cc)',
    category: 'paramotor',
    engineType: '2stroke',
    fuelType: 'mogas_e0',
    oilMixRatio: 50,
    mainTankGal: 3.5,
    auxTankGal: 0,
    unusableFuelGal: 0.15,
    reserveMinutes: 25,
    canopyAreaM2: 26,
    hasWinglets: false,
    dragClass: 'open_frame',
    grossWeightLbs: 280,
    cruiseSpeedKts: 26,
    cruiseGph: 1.1,
    glideRatio: 7.5,
    has3miStrobe: false,
    hasRadioTransponder: false,
    nightVfrCapable: false,
    maxWindKts: 10,
    maxGustSpreadKts: 5,
    cursorIcon: 'paramotor',
    cursorColor: '#0e5a6d',
  },
  {
    id: 'r22-heli',
    name: 'Small Helicopter (2-Seat)',
    category: 'helicopter',
    engineType: '4stroke',
    fuelType: '100ll',
    mainTankGal: 19.2,
    auxTankGal: 10.5,
    unusableFuelGal: 1.4,
    reserveMinutes: 30,
    rotorDiameterFt: 25.2,
    hasWinglets: false,
    dragClass: 'rotorcraft',
    grossWeightLbs: 1370,
    cruiseSpeedKts: 85,
    cruiseGph: 8.5,
    glideRatio: 4.2,
    has3miStrobe: true,
    hasRadioTransponder: true,
    nightVfrCapable: true,
    maxWindKts: 22,
    maxGustSpreadKts: 12,
    cursorIcon: 'helicopter',
    cursorColor: '#d9381e',
  },
  {
    id: 'lsa-bush',
    name: 'LSA / MOSAIC Bush Plane',
    category: 'lsa_mosaic',
    engineType: '4stroke',
    fuelType: 'mogas_e0',
    mainTankGal: 24,
    auxTankGal: 0,
    unusableFuelGal: 1.0,
    reserveMinutes: 45,
    wingspanFt: 32,
    hasWinglets: true,
    dragClass: 'strut_high_wing',
    grossWeightLbs: 1320,
    cruiseSpeedKts: 95,
    cruiseGph: 4.8,
    glideRatio: 11.5,
    has3miStrobe: true,
    hasRadioTransponder: true,
    nightVfrCapable: true,
    maxWindKts: 18,
    maxGustSpreadKts: 10,
    cursorIcon: 'ga_plane',
    cursorColor: '#16803c',
  },
];

export function estimateGphFromAirframe(profile: AircraftProfile): {
  estimatedGph: number;
  estimatedHpRequired: number;
  estimatedGlideRatio: number;
} {
  const vFps = Math.max(15, profile.cruiseSpeedKts) * 1.68781;
  const rho = 0.002377;
  const q = 0.5 * rho * vFps * vFps;

  const rawSpan =
    profile.wingspanFt ??
    profile.rotorDiameterFt ??
    (profile.canopyAreaM2 ? Math.sqrt(profile.canopyAreaM2 * 10.764 * 5.2) : 28);
  const effectiveSpan = Math.max(10, profile.hasWinglets ? rawSpan * 1.08 : rawSpan);

  const dragAreaMap: Record<DragClass, number> = {
    open_frame: 9.5,
    strut_high_wing: 5.5,
    sleek_composite: 2.8,
    rotorcraft: 11.0,
  };
  const oswaldE = profile.dragClass === 'sleek_composite' ? 0.82 : 0.72;

  const parasiticDragLbs = q * dragAreaMap[profile.dragClass];
  const inducedDragLbs =
    Math.pow(profile.grossWeightLbs, 2) /
    (q * Math.PI * oswaldE * Math.pow(effectiveSpan, 2));

  const totalDragLbs = parasiticDragLbs + inducedDragLbs;
  const propEfficiency = profile.engineType === 'turbine' ? 0.78 : 0.72;
  const hpRequired = (totalDragLbs * vFps) / (550 * propEfficiency);

  const bsfcMap: Record<EngineType, number> = {
    '2stroke': 0.68,
    '4stroke': 0.46,
    turbine: 0.62,
    electric: 0,
  };
  const fuelWeightPerGal = profile.fuelType === 'jet_a' ? 6.7 : 6.0;
  const estimatedGph =
    profile.engineType === 'electric'
      ? Number((hpRequired * 0.7457).toFixed(2))
      : Number(((hpRequired * bsfcMap[profile.engineType]) / fuelWeightPerGal).toFixed(2));

  const estimatedGlideRatio = Number(
    Math.max(4, Math.min(28, profile.grossWeightLbs / totalDragLbs)).toFixed(1)
  );

  return {
    estimatedGph,
    estimatedHpRequired: Number(hpRequired.toFixed(1)),
    estimatedGlideRatio,
  };
}

export function calculateFuelAndRange(
  profile: AircraftProfile,
  groundSpeedMph: number,
  remainingFuelGal?: number
) {
  const totalTankGal = profile.mainTankGal + profile.auxTankGal;
  const activeFuelGal = remainingFuelGal ?? totalTankGal;
  const reserveGal = (profile.reserveMinutes / 60) * profile.cruiseGph;
  const usableCruiseGal = Math.max(0, activeFuelGal - profile.unusableFuelGal - reserveGal);
  const flightHours = profile.cruiseGph > 0 ? usableCruiseGal / profile.cruiseGph : 0;
  const safeRangeMiles = flightHours * Math.max(5, groundSpeedMph);
  const liveMpg = profile.cruiseGph > 0 ? groundSpeedMph / profile.cruiseGph : 0;
  const fuelWeightLbs = totalTankGal * (profile.fuelType === 'jet_a' ? 6.7 : 6.0);
  const twoStrokeOilOz =
    profile.engineType === '2stroke' && profile.oilMixRatio
      ? Number(((totalTankGal * 128) / profile.oilMixRatio).toFixed(1))
      : 0;

  const advisories: string[] = [];
  if (
    (profile.category === 'part103_ultralight' || profile.category === 'paramotor') &&
    totalTankGal > 5.0
  ) {
    advisories.push(
      `Total fuel (${totalTankGal.toFixed(1)} gal) exceeds FAA Part 103 5-gal cap. Safety math uses your real ${totalTankGal.toFixed(1)} gal — verify registration / Part 91 rules.`
    );
  }
  if (
    (profile.category === 'part103_ultralight' || profile.category === 'paramotor') &&
    profile.cruiseSpeedKts > 55
  ) {
    advisories.push(`Cruise (${profile.cruiseSpeedKts} kt) exceeds Part 103 55-kt max level speed.`);
  }

  return {
    totalTankGal: Number(totalTankGal.toFixed(2)),
    usableCruiseGal: Number(usableCruiseGal.toFixed(2)),
    safeRangeMiles: Number(safeRangeMiles.toFixed(1)),
    liveMpg: Number(liveMpg.toFixed(1)),
    fuelWeightLbs: Number(fuelWeightLbs.toFixed(1)),
    twoStrokeOilOz,
    advisories,
  };
}

export function calculateAtmosphericSafety(wx: WeatherConditions) {
  const tempF = (wx.tempC * 9) / 5 + 32;
  const dewF = (wx.dewpointC * 9) / 5 + 32;
  const spreadF = Math.max(0, tempF - dewF);
  const estimatedCloudBaseFtAgl = Math.round((spreadF / 4.4) * 1000);

  const altimeter = wx.altimeterInHg ?? 29.92;
  const pressureAltFt = wx.fieldElevationFt + (29.92 - altimeter) * 1000;
  const isaTempC = 15 - (pressureAltFt / 1000) * 1.98;
  const densityAltitudeFt = Math.round(pressureAltFt + 120 * (wx.tempC - isaTempC));

  const spreadC = wx.tempC - wx.dewpointC;
  let carbIcingRisk: 'LOW' | 'MODERATE' | 'HIGH' = 'LOW';
  if (wx.tempC >= -5 && wx.tempC <= 26 && spreadC <= 5) {
    carbIcingRisk = 'HIGH';
  } else if (wx.tempC >= -10 && wx.tempC <= 30 && spreadC <= 11) {
    carbIcingRisk = 'MODERATE';
  }

  return { estimatedCloudBaseFtAgl, densityAltitudeFt, carbIcingRisk };
}

export function assessMountainWindHazard(
  profile: AircraftProfile,
  windSpeedKts: number,
  windDirDeg: number,
  ridgeOrientationDeg: number,
  aircraftAglOverRidgeFt: number
): {
  level: 'NONE' | 'UPDRAFT_CAUTION' | 'LEEWARD_DOWNDRAFT' | 'SEVERE_ROTOR';
  crossRidgeKts: number;
  spokenAlert: string | null;
} {
  const angleDiff = Math.abs((windDirDeg - ridgeOrientationDeg + 180) % 180);
  const intersectionDeg = angleDiff > 90 ? 180 - angleDiff : angleDiff;
  const crossRidgeKts = Number(
    (windSpeedKts * Math.sin((intersectionDeg * Math.PI) / 180)).toFixed(1)
  );

  const isLightweight =
    profile.category === 'part103_ultralight' || profile.category === 'paramotor';
  const cautionThreshold = isLightweight ? 8 : 15;
  const severeThreshold = isLightweight ? 14 : 25;

  if (intersectionDeg < 30 || crossRidgeKts < cautionThreshold) {
    return { level: 'NONE', crossRidgeKts, spokenAlert: null };
  }

  if (crossRidgeKts >= severeThreshold && aircraftAglOverRidgeFt < 2000) {
    return {
      level: 'SEVERE_ROTOR',
      crossRidgeKts,
      spokenAlert:
        'Severe mountain rotor and leeward downdraft zone ahead. Detour around ridge or climb 2,000 ft above crest.',
    };
  }

  if (aircraftAglOverRidgeFt < 1000) {
    return {
      level: 'LEEWARD_DOWNDRAFT',
      crossRidgeKts,
      spokenAlert:
        'Cross-ridge mountain wind detected. Expect strong windward updrafts and leeward sink — cross at 45 degrees with 1,000+ ft clearance.',
    };
  }

  return {
    level: 'UPDRAFT_CAUTION',
    crossRidgeKts,
    spokenAlert: 'Caution: Active mountain ridge updrafts and bumpy air ahead.',
  };
}

export function checkStripClearance(wingspanFt: number | undefined, runwayWidthFt: number) {
  if (!wingspanFt) return { safe: true, minRecommendedWidthFt: 0, badge: null };
  const minRecommendedWidthFt = Math.round(wingspanFt * 1.4 + 20);
  const safe = runwayWidthFt >= minRecommendedWidthFt;
  return {
    safe,
    minRecommendedWidthFt,
    badge: safe
      ? null
      : `Narrow Strip (${runwayWidthFt} ft wide — recommend ≥ ${minRecommendedWidthFt} ft for ${wingspanFt} ft span)`,
  };
}

export function evaluatePreflightRisk(profile: AircraftProfile, wx: WeatherConditions) {
  let score = 0;
  const reasons: string[] = [];
  const gustSpread = Math.max(0, wx.windGustKts - wx.windSpeedKts);
  const atmo = calculateAtmosphericSafety(wx);

  if (wx.windSpeedKts > profile.maxWindKts) {
    score += 35;
    reasons.push(`Sustained wind (${wx.windSpeedKts} kt) exceeds your ${profile.maxWindKts} kt limit.`);
  } else if (wx.windSpeedKts > profile.maxWindKts * 0.75) {
    score += 15;
    reasons.push(`Winds (${wx.windSpeedKts} kt) approaching your personal maximum.`);
  }

  if (gustSpread > profile.maxGustSpreadKts) {
    score += 30;
    reasons.push(`Gust spread (${gustSpread} kt) exceeds your ${profile.maxGustSpreadKts} kt cap.`);
  }

  if (wx.visibilitySm < 3) {
    score += 40;
    reasons.push(`Visibility (${wx.visibilitySm} SM) near or below VFR minimums.`);
  }

  if (atmo.estimatedCloudBaseFtAgl < 1500) {
    score += 20;
    reasons.push(`Low estimated cloud base (~${atmo.estimatedCloudBaseFtAgl} ft AGL).`);
  }

  if (atmo.densityAltitudeFt - wx.fieldElevationFt > 2000) {
    score += 15;
    reasons.push(`High density altitude (${atmo.densityAltitudeFt} ft) — longer takeoff roll.`);
  }

  const clampedScore = Math.min(100, score);
  const status: 'GO' | 'CAUTION' | 'NO_GO' =
    clampedScore >= 60 ? 'NO_GO' : clampedScore >= 25 ? 'CAUTION' : 'GO';

  return { score: clampedScore, status, reasons, atmo };
}

export function getDaylightStatus(lat: number, lon: number, has3miStrobe: boolean) {
  const now = new Date();
  const times = SunCalc.getTimes(now, lat, lon);
  const legalEnd = has3miStrobe ? times.dusk : times.sunset;
  const diffMs = legalEnd.getTime() - now.getTime();
  const minutesRemaining = Math.max(0, Math.round(diffMs / 60000));
  return {
    sunriseStr: times.sunrise.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    sunsetStr: times.sunset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    duskStr: times.dusk.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    minutesRemaining,
    isPastCutoff: diffMs <= 0,
  };
}

// Asymmetric wind-warped fuel range ring GeoJSON Polygon
export function generateWindRangePolygon(
  centerLat: number,
  centerLon: number,
  safeRangeMiles: number,
  cruiseKts: number,
  windSpeedKts: number,
  windFromDeg: number
): GeoJSON.Feature<GeoJSON.Polygon> {
  const coords: [number, number][] = [];
  const windToRad = ((windFromDeg + 180) % 360) * (Math.PI / 180);
  const steps = 48;

  for (let i = 0; i <= steps; i++) {
    const bearingRad = (i / steps) * 2 * Math.PI;
    const tailwindComp = windSpeedKts * Math.cos(bearingRad - windToRad);
    const effectiveSpeedKts = Math.max(8, cruiseKts + tailwindComp);
    const ratio = effectiveSpeedKts / Math.max(10, cruiseKts);
    const radiusMi = Math.max(2, safeRangeMiles * ratio);

    const dLat = (radiusMi / 69.0) * Math.cos(bearingRad);
    const dLon = (radiusMi / (69.0 * Math.cos((centerLat * Math.PI) / 180))) * Math.sin(bearingRad);
    coords.push([centerLon + dLon, centerLat + dLat]);
  }

  return {
    type: 'Feature',
    properties: { safeRangeMiles },
    geometry: { type: 'Polygon', coordinates: [coords] },
  };
}
