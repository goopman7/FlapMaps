import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Navigation,
  Play,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  DashCluster,
  type FlightMode,
  type TelemetryState,
  type WindowMode,
} from './components/DashCluster';
import {
  FlightMap,
  type CommunityPin,
  type MapToastAlert,
  type PilotReportType,
} from './components/FlightMap';
import { HangarModal } from './components/HangarModal';
import { LegalDisclaimerModal } from './components/LegalDisclaimerModal';
import { Part103GuideModal } from './components/Part103GuideModal';
import { PreflightModal } from './components/PreflightModal';
import {
  type AircraftProfile,
  STARTER_AIRCRAFT,
  type WeatherConditions,
  assessMountainWindHazard,
  calculateFuelAndRange,
  calculateGlideRadiusMiles,
  getDaylightStatus,
  getWindComponents,
} from './lib/flightPhysics';
import {
  STARTER_PIT_STOPS,
  type PitStop,
  bearingDegrees,
  computeSafeVfrRoute,
  detectAirspaceProximity,
  haversineMiles,
  interpolatePoint,
  snapToSafestFreeLanding,
} from './lib/flightRouter';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { playCockpitAlertTone, speakCockpitMessage } from './utils/audioAlerts';

const DEFAULT_START: [number, number] = [34.4998, -83.5567]; // KAJR Habersham County, GA
const DEFAULT_DEST_STOP = STARTER_PIT_STOPS.find((s) => s.code === 'KDZJ') ?? STARTER_PIT_STOPS[2];
const DEFAULT_DEST: [number, number] = [DEFAULT_DEST_STOP.lat, DEFAULT_DEST_STOP.lon];

const WAZE_REPORT_META: Record<PilotReportType, { title: string; notes: string }> = {
  rotor_turbulence: {
    title: 'Pilot Report: Bumpy / Rotor Wind',
    notes: 'Moderate turbulence or sink reported here via FlapMaps.',
  },
  low_vis: {
    title: 'Pilot Report: Fog / Low Clouds',
    notes: 'Reduced VFR visibility or low ceiling spotted nearby.',
  },
  nearby_mogas: {
    title: 'Pilot Report: Ethanol-Free Mogas',
    notes: 'Convenient Mogas fuel access verified by pilot.',
  },
  landing_field: {
    title: 'Pilot Report: Good Open LZ',
    notes: 'Flat, clear field spotted as a good emergency/ultralight LZ.',
  },
  traffic_hazard: {
    title: 'Pilot Report: Birds / Drone / Traffic',
    notes: 'Keep eyes outside — localized traffic or flock hazard reported.',
  },
};

export default function App() {
  const [acceptedLegal, setAcceptedLegal] = useState(
    () => localStorage.getItem('flapmaps_legal') === '1'
  );
  const [theme, setTheme] = useState<'day' | 'night'>('day');
  const [windowMode, setWindowMode] = useState<WindowMode>('full');
  const [flightMode, setFlightMode] = useState<FlightMode>('planning');
  const [boardCollapsed, setBoardCollapsed] = useState(false);
  const [proLayer, setProLayer] = useState(false);

  // Persisted QoL & Safety Settings
  const [autoSnapLanding, setAutoSnapLanding] = useState<boolean>(
    () => localStorage.getItem('flapmaps_autosnap') !== '0'
  );
  const [audioAlertsEnabled, setAudioAlertsEnabled] = useState<boolean>(
    () => localStorage.getItem('flapmaps_audio') !== '0'
  );
  const [beginnerEasyLabels, setBeginnerEasyLabels] = useState<boolean>(
    () => localStorage.getItem('flapmaps_easy_labels') !== '0'
  );
  const [showGlideRing, setShowGlideRing] = useState<boolean>(
    () => localStorage.getItem('flapmaps_glide_ring') !== '0'
  );

  const [aircraft, setAircraft] = useState<AircraftProfile>(STARTER_AIRCRAFT[0]);
  const [fuelRemainingGal, setFuelRemainingGal] = useState(
    STARTER_AIRCRAFT[0].mainTankGal + STARTER_AIRCRAFT[0].auxTankGal
  );
  const [position, setPosition] = useState<[number, number]>(DEFAULT_START);
  const [destination, setDestination] = useState<[number, number]>(DEFAULT_DEST);
  const [snappedLandingZone, setSnappedLandingZone] = useState<PitStop | null>(DEFAULT_DEST_STOP);
  const [divertTarget, setDivertTarget] = useState<[number, number] | null>(null);
  const [airportQuery, setAirportQuery] = useState('');

  // 5-second auto-dismissing Map Alert Toast
  const [mapToast, setMapToast] = useState<MapToastAlert | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastAlertKeyRef = useRef<Record<string, number>>({});
  const lowFuelAlertedRef = useRef(false);

  // Live telemetry & Simulator state
  const [isSimulating, setIsSimulating] = useState(false);
  const [simSpeedMultiplier, setSimSpeedMultiplier] = useState<number>(15);
  const [simActiveHeading, setSimActiveHeading] = useState<number | null>(null);
  const [liveGpsSpeedMph, setLiveGpsSpeedMph] = useState<number | null>(null);
  const [liveAltAglFt, setLiveAltAglFt] = useState<number>(1000);
  const [liveAltMslFt, setLiveAltMslFt] = useState<number>(2450);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());

  const [showHangar, setShowHangar] = useState(false);
  const [showPreflight, setShowPreflight] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [liveAirspace, setLiveAirspace] = useState<GeoJSON.FeatureCollection | null>(null);
  const [dataFreshness, setDataFreshness] = useState<'FRESH' | 'AGING' | 'STALE'>('FRESH');

  const [weather, setWeather] = useState<WeatherConditions>({
    tempC: 19,
    dewpointC: 11,
    fieldElevationFt: 1450,
    windSpeedKts: 11,
    windGustKts: 16,
    windDirectionDeg: 315,
    visibilitySm: 10,
  });

  const [pins, setPins] = useState<CommunityPin[]>([
    {
      id: 'seed-1',
      lat: 34.7398,
      lon: -83.9369,
      pin_type: 'rotor_turbulence',
      title: 'Lee-side rotor south of Blood Mtn',
      notes: 'Bumpy sink in NW winds above 10 kt.',
    },
    {
      id: 'seed-2',
      lat: 34.5929,
      lon: -83.2965,
      pin_type: 'nearby_mogas',
      title: 'Ethanol-Free Mogas near KTOC',
      notes: 'Short walk from tie-down ramp.',
    },
  ]);

  const showTimedMapToast = useCallback(
    (
      alert: Omit<MapToastAlert, 'id' | 'durationMs'>,
      spokenText?: string,
      durationMs = 5000
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setMapToast({
        ...alert,
        id: Date.now(),
        durationMs,
      });

      if (audioAlertsEnabled) {
        playCockpitAlertTone(alert.severity);
        if (spokenText) {
          speakCockpitMessage(spokenText);
        }
      }

      toastTimerRef.current = window.setTimeout(() => {
        setMapToast(null);
      }, durationMs);
    },
    [audioAlertsEnabled]
  );

  const dismissMapToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setMapToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Persist user preferences
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme === 'night' ? 'night' : '');
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('flapmaps_autosnap', autoSnapLanding ? '1' : '0');
  }, [autoSnapLanding]);

  useEffect(() => {
    localStorage.setItem('flapmaps_audio', audioAlertsEnabled ? '1' : '0');
  }, [audioAlertsEnabled]);

  useEffect(() => {
    localStorage.setItem('flapmaps_easy_labels', beginnerEasyLabels ? '1' : '0');
  }, [beginnerEasyLabels]);

  useEffect(() => {
    localStorage.setItem('flapmaps_glide_ring', showGlideRing ? '1' : '0');
  }, [showGlideRing]);

  // Keep device screen awake while actively flying in Travel Mode
  useEffect(() => {
    if (flightMode !== 'travel') return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          wakeLock = sentinel;
        })
        .catch(() => {});
    }
    return () => {
      wakeLock?.release().catch(() => {});
    };
  }, [flightMode]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Live GPS tracking (paused while desktop simulator runs)
  useEffect(() => {
    if (isSimulating || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setPosition([pos.coords.latitude, pos.coords.longitude]);
        if (typeof pos.coords.speed === 'number' && pos.coords.speed > 1.5) {
          setLiveGpsSpeedMph(Math.round(pos.coords.speed * 2.23694));
        }
        if (typeof pos.coords.altitude === 'number') {
          const msl = Math.round(pos.coords.altitude * 3.28084);
          setLiveAltMslFt(msl);
          setLiveAltAglFt(Math.max(0, msl - weather.fieldElevationFt));
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [isSimulating, weather.fieldElevationFt]);

  // Load community pins from Supabase
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    supabase
      .from('pilot_pins')
      .select('id, lat, lon, pin_type, title, notes')
      .then(({ data }) => {
        if (data && data.length > 0) setPins(data as CommunityPin[]);
      });
  }, []);

  // Fetch live FAA ADDS airspace
  useEffect(() => {
    const [lat, lon] = position;
    fetch(
      `/api/flight-data?type=airspace&minLon=${lon - 1.5}&minLat=${lat - 1.5}&maxLon=${lon + 1.5}&maxLat=${lat + 1.5}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data?.features) {
          setLiveAirspace(json.data);
          setDataFreshness('FRESH');
        }
      })
      .catch(() => setDataFreshness('AGING'));
  }, []);

  const cruiseMph = Math.round(aircraft.cruiseSpeedKts * 1.15078);
  const groundSpeedMph = isSimulating ? cruiseMph : (liveGpsSpeedMph ?? cruiseMph);
  const groundSpeedKts = Math.round(groundSpeedMph / 1.15078);

  const fuelCalc = useMemo(
    () => calculateFuelAndRange(aircraft, groundSpeedMph, fuelRemainingGal),
    [aircraft, groundSpeedMph, fuelRemainingGal]
  );

  const glideRadiusMiles = useMemo(
    () => calculateGlideRadiusMiles(liveAltAglFt, aircraft.glideRatio),
    [liveAltAglFt, aircraft.glideRatio]
  );

  const mtnHazard = useMemo(
    () => assessMountainWindHazard(aircraft, weather.windSpeedKts, weather.windDirectionDeg, 55, 850),
    [aircraft, weather]
  );

  const route = useMemo(
    () => computeSafeVfrRoute(position, destination, aircraft, fuelCalc.safeRangeMiles, true),
    [position, destination, aircraft, fuelCalc.safeRangeMiles]
  );

  // Live Airspace Proximity Monitor (5-second auto-dismissing map alert + cockpit chime/voice)
  useEffect(() => {
    if (flightMode !== 'travel' && !isSimulating) return;

    const prox = detectAirspaceProximity(position[0], position[1], aircraft, 4.0);
    if (!prox) return;

    const alertKey = `${prox.zone.id}:${prox.inside ? 'in' : 'near'}:${aircraft.category}`;
    const nowMs = Date.now();
    const lastFired = lastAlertKeyRef.current[alertKey] ?? 0;
    if (nowMs - lastFired < 30000) return;
    lastAlertKeyRef.current[alertKey] = nowMs;

    const distPhrase = prox.inside
      ? 'INSIDE ZONE NOW'
      : `${prox.distanceToEdgeMiles} MI AWAY`;

    const severity: MapToastAlert['severity'] =
      prox.permission.status === 'PROHIBITED'
        ? 'prohibited'
        : prox.permission.status === 'CLEARANCE_REQ'
        ? 'clearance'
        : 'caution';

    const spoken = prox.inside
      ? `Warning: Inside ${prox.zone.name}. ${prox.permission.spokenVerdict}`
      : `Airspace alert: ${prox.distanceToEdgeMiles} miles from ${prox.zone.name}. ${prox.permission.spokenVerdict}`;

    showTimedMapToast(
      {
        severity,
        badge: prox.permission.shortVerdict,
        title: `${prox.zone.name} (${distPhrase})`,
        subtitle: `Floor ${prox.zone.floorFt} · Ceiling ${prox.zone.ceilingFt}`,
        vehicleLine: prox.permission.detailMessage,
      },
      spoken,
      5000
    );
  }, [position, aircraft, flightMode, isSimulating, showTimedMapToast]);

  // Low-Fuel 5-Second Alert while flying
  useEffect(() => {
    if (flightMode !== 'travel') {
      lowFuelAlertedRef.current = false;
      return;
    }
    if (fuelCalc.isLowFuel && !lowFuelAlertedRef.current) {
      lowFuelAlertedRef.current = true;
      showTimedMapToast(
        {
          severity: 'prohibited',
          badge: 'LOW FUEL RESERVE',
          title: `${fuelRemainingGal.toFixed(1)} GAL LEFT (${fuelCalc.safeRangeMiles} MI)`,
          subtitle: 'Approaching minimum reserve fuel — plan immediate fuel stop or divert.',
          vehicleLine: 'Tap DIVERT for nearest free public landing strip.',
        },
        'Low fuel warning. Approaching fuel reserve. Consider diverting to the nearest airport.',
        5000
      );
    }
  }, [flightMode, fuelCalc.isLowFuel, fuelCalc.safeRangeMiles, fuelRemainingGal, showTimedMapToast]);

  // Desktop Flight Simulator — follows curved avoidance waypoints and updates exact leg heading
  const simWaypointsRef = useRef<[number, number][]>(route.waypoints);
  const simSegIdxRef = useRef(0);
  const simProgressRef = useRef(0);

  useEffect(() => {
    if (!isSimulating) {
      setSimActiveHeading(null);
      return;
    }

    const targetWaypoints: [number, number][] = divertTarget
      ? [position, divertTarget]
      : route.waypoints.length >= 2
      ? route.waypoints
      : [position, destination];

    simWaypointsRef.current = targetWaypoints;
    simSegIdxRef.current = 0;
    simProgressRef.current = 0;

    const tickMs = 500;
    const milesPerTick = (Math.max(25, cruiseMph) / 3600) * (tickMs / 1000) * simSpeedMultiplier;
    const fuelPerTick = (aircraft.burnRateGph / 3600) * (tickMs / 1000) * simSpeedMultiplier;

    const timer = window.setInterval(() => {
      const wps = simWaypointsRef.current;
      const idx = simSegIdxRef.current;
      if (idx >= wps.length - 1) {
        setIsSimulating(false);
        return;
      }

      const [aLat, aLon] = wps[idx];
      const [bLat, bLon] = wps[idx + 1];
      const segMiles = Math.max(0.2, haversineMiles(aLat, aLon, bLat, bLon));

      setSimActiveHeading(bearingDegrees(aLat, aLon, bLat, bLon));
      simProgressRef.current += milesPerTick / segMiles;

      if (simProgressRef.current >= 1) {
        setPosition([bLat, bLon]);
        simSegIdxRef.current += 1;
        simProgressRef.current = 0;
        if (simSegIdxRef.current >= wps.length - 1) {
          setIsSimulating(false);
        }
      } else {
        const nextPos = interpolatePoint(aLat, aLon, bLat, bLon, simProgressRef.current);
        setPosition(nextPos);
      }

      setLiveAltAglFt((alt) =>
        Math.max(600, Math.min(1800, alt + Math.round((Math.random() - 0.5) * 14)))
      );
      setLiveAltMslFt(weather.fieldElevationFt + 1000);
      setFuelRemainingGal((gal) => Math.max(0, Number((gal - fuelPerTick).toFixed(3))));
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [
    isSimulating,
    simSpeedMultiplier,
    divertTarget,
    aircraft.burnRateGph,
    cruiseMph,
    weather.fieldElevationFt,
  ]);

  const daylight = useMemo(
    () => getDaylightStatus(position[0], position[1], aircraft.has3miStrobe, clockNow),
    [position, aircraft.has3miStrobe, clockNow]
  );

  // Heading points along the ACTUAL next waypoint (curves cleanly around forbidden bubbles!)
  const nextWaypoint = divertTarget
    ? divertTarget
    : route.waypoints.length >= 2
    ? route.waypoints[1]
    : destination;

  const computedLegHeading = bearingDegrees(
    position[0],
    position[1],
    nextWaypoint[0],
    nextWaypoint[1]
  );
  const headingDeg = isSimulating && simActiveHeading !== null ? simActiveHeading : computedLegHeading;

  const distanceToDestMi = divertTarget
    ? Math.round(haversineMiles(position[0], position[1], divertTarget[0], divertTarget[1]))
    : route.totalMiles;
  const etaMinutes = Math.round((distanceToDestMi / Math.max(15, groundSpeedMph)) * 60);
  const etaPastSunset = daylight.isLegalNow && etaMinutes > daylight.minutesRemaining;

  const windComponents = useMemo(
    () => getWindComponents(weather.windSpeedKts, weather.windDirectionDeg, headingDeg),
    [weather.windSpeedKts, weather.windDirectionDeg, headingDeg]
  );

  // Find closest airport to current position for quick glance
  const nearestField = useMemo(() => {
    let best = STARTER_PIT_STOPS[0];
    let bestD = Infinity;
    for (const s of STARTER_PIT_STOPS) {
      const d = haversineMiles(position[0], position[1], s.lat, s.lon);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return { code: best.code, distMi: Math.round(bestD) };
  }, [position]);

  const nextCueLabel = divertTarget
    ? 'DIVERTING TO NEAREST SAFE FIELD'
    : route.avoidedHazards.length > 0
    ? `ROUTING CLEAR OF ${route.avoidedHazards[0].toUpperCase()}`
    : snappedLandingZone
    ? `DIRECT → ${snappedLandingZone.code} (${snappedLandingZone.name})`
    : 'DIRECT TO DESTINATION PIN';

  const activeAlert: TelemetryState['activeAlert'] = fuelCalc.isLowFuel
    ? {
        level: 'DANGER',
        kind: 'FUEL',
        message: `Low fuel (${fuelRemainingGal.toFixed(1)} gal). Tap DIVERT or head to nearest pit stop ${nearestField.code} (${nearestField.distMi} mi).`,
      }
    : mtnHazard.level !== 'NONE' && mtnHazard.spokenAlert
    ? {
        level: mtnHazard.level === 'SEVERE_ROTOR' ? 'DANGER' : 'CAUTION',
        kind: 'MOUNTAIN_ROTOR',
        message: mtnHazard.spokenAlert,
      }
    : !daylight.isLegalNow || daylight.minutesRemaining < 45 || etaPastSunset
    ? {
        level: 'DANGER',
        kind: 'DAYLIGHT',
        message: !daylight.isLegalNow
          ? `Outside legal VFR daylight — legal sunrise at ${daylight.targetTimeFormatted}.`
          : etaPastSunset
          ? `Your ETA (${etaMinutes} min) lands AFTER legal sunset (${daylight.targetTimeFormatted}). Choose a closer LZ.`
          : `Legal VFR daylight ending in ${daylight.minutesRemaining} min — divert to nearest landing field.`,
      }
    : null;

  const telemetry: TelemetryState = {
    groundSpeedMph,
    groundSpeedKts,
    altitudeMslFt: liveAltMslFt,
    altitudeAglFt: liveAltAglFt,
    glideRadiusMiles,
    headingDeg,
    windSpeedKts: weather.windSpeedKts,
    windDirDeg: weather.windDirectionDeg,
    windComponents,
    fuelRemainingGal,
    fuelPercent: fuelCalc.fuelPercent,
    isLowFuel: fuelCalc.isLowFuel,
    safeRangeMiles: fuelCalc.safeRangeMiles,
    liveMpg: fuelCalc.liveMpg,
    daylight,
    etaPastSunset,
    distanceToDestMi,
    etaMinutes,
    nextPitStopCode: nearestField.code,
    nextPitStopDistMi: nearestField.distMi,
    dataFreshness,
    activeAlert,
  };

  // Pin Placement Handler — Auto-snaps to safest/FREE landing location + routes around forbidden areas
  const handleSetDestinationPin = useCallback(
    (rawLat: number, rawLon: number) => {
      setDivertTarget(null);
      const snap = snapToSafestFreeLanding(rawLat, rawLon, aircraft, autoSnapLanding);
      const targetCoords: [number, number] = [snap.lat, snap.lon];
      setDestination(targetCoords);
      setSnappedLandingZone(snap.landingZone);

      const previewRoute = computeSafeVfrRoute(
        position,
        targetCoords,
        aircraft,
        fuelCalc.safeRangeMiles,
        true
      );

      if (snap.snapped && snap.landingZone) {
        const avoidedLine =
          previewRoute.avoidedHazards.length > 0
            ? `Auto-routed around: ${previewRoute.avoidedHazards.join(', ')}`
            : `Efficient VFR track (${previewRoute.totalMiles} MI · ${previewRoute.estimatedHours} HRS)`;
        showTimedMapToast(
          {
            severity: 'info',
            badge: snap.landingZone.isFreeLanding ? 'FREE SAFE LZ SNAP' : 'SAFE LZ SNAP',
            title: `${snap.landingZone.code} — ${snap.landingZone.name}`,
            subtitle: `${snap.landingZone.landingFeeNote} · ${snap.landingZone.surface} · ${snap.snapDistanceMiles} mi from tap`,
            vehicleLine: avoidedLine,
          },
          undefined,
          5000
        );
      } else if (previewRoute.avoidedHazards.length > 0) {
        showTimedMapToast(
          {
            severity: 'caution',
            badge: 'FORBIDDEN AIRSPACE DETOUR',
            title: `Route adjusted (${previewRoute.totalMiles} MI)`,
            subtitle: `Efficient path plotted around: ${previewRoute.avoidedHazards.join(', ')}`,
            vehicleLine: `Configured for ${aircraft.name}`,
          },
          `Route adjusted around ${previewRoute.avoidedHazards[0]}.`,
          5000
        );
      }
    },
    [aircraft, autoSnapLanding, position, fuelCalc.safeRangeMiles, showTimedMapToast]
  );

  // Direct selection from Airport Search or Airport Popup "SET AS DESTINATION"
  const handleSelectAirportDirect = useCallback(
    (stop: PitStop) => {
      setDivertTarget(null);
      const coords: [number, number] = [stop.lat, stop.lon];
      setDestination(coords);
      setSnappedLandingZone(stop);
      setAirportQuery('');

      const previewRoute = computeSafeVfrRoute(
        position,
        coords,
        aircraft,
        fuelCalc.safeRangeMiles,
        true
      );

      showTimedMapToast(
        {
          severity: 'info',
          badge: stop.isFreeLanding ? 'FREE DESTINATION SET' : 'DESTINATION SET',
          title: `${stop.code} — ${stop.name}`,
          subtitle: `${previewRoute.totalMiles} MI · ${previewRoute.estimatedHours} HRS · CTAF ${stop.ctafFreq}`,
          vehicleLine:
            previewRoute.avoidedHazards.length > 0
              ? `Auto-routed clear of: ${previewRoute.avoidedHazards.join(', ')}`
              : stop.landingFeeNote,
        },
        undefined,
        5000
      );
    },
    [aircraft, position, fuelCalc.safeRangeMiles, showTimedMapToast]
  );

  const handleSubmitWazeReport = useCallback(
    async (type: PilotReportType) => {
      const meta = WAZE_REPORT_META[type];
      const newPin: CommunityPin = {
        id: `local-${Date.now()}`,
        lat: position[0] + 0.008,
        lon: position[1] + 0.008,
        pin_type: type,
        title: meta.title,
        notes: meta.notes,
      };
      setPins((prev) => [newPin, ...prev]);

      showTimedMapToast(
        {
          severity: 'info',
          badge: 'WAZE REPORT DROPPED',
          title: meta.title,
          subtitle: 'Shared on the live map for nearby flyers (auto-expires in 6 hrs).',
          vehicleLine: meta.notes,
        },
        undefined,
        4000
      );

      if (isSupabaseConfigured && supabase) {
        await supabase.from('pilot_pins').insert({
          lat: newPin.lat,
          lon: newPin.lon,
          pin_type: newPin.pin_type,
          title: newPin.title,
          notes: newPin.notes,
          is_persistent: false,
          expires_at: new Date(Date.now() + 6 * 3600 * 1000).toISOString(),
        });
      }
    },
    [position, showTimedMapToast]
  );

  const handleLaunchTravelMode = (startSim: boolean) => {
    setShowPreflight(false);
    setFlightMode('travel');
    setWindowMode('full');
    if (startSim) {
      setIsSimulating(true);
    }
    if (audioAlertsEnabled) {
      speakCockpitMessage(
        `Travel mode active. Heading ${headingDeg} degrees, ${distanceToDestMi} miles to ${
          snappedLandingZone ? snappedLandingZone.name : 'destination'
        }.`
      );
    }
  };

  const handleEndTrip = () => {
    setIsSimulating(false);
    setFlightMode('planning');
    setDivertTarget(null);
  };

  const handleResetDemoPosition = () => {
    setIsSimulating(false);
    setPosition(DEFAULT_START);
    setFuelRemainingGal(aircraft.mainTankGal + aircraft.auxTankGal);
    lowFuelAlertedRef.current = false;
    lastAlertKeyRef.current = {};
  };

  const handleToggleSimulate = () => {
    if (!isSimulating) {
      setFlightMode('travel');
      setIsSimulating(true);
    } else {
      setIsSimulating(false);
    }
  };

  const handleCycleSimSpeed = () => {
    setSimSpeedMultiplier((s) => (s === 5 ? 15 : s === 15 ? 30 : 5));
  };

  const handleEmergencyDivert = () => {
    let closest = STARTER_PIT_STOPS[0];
    let bestScore = Infinity;
    for (const s of STARTER_PIT_STOPS) {
      const d = haversineMiles(position[0], position[1], s.lat, s.lon);
      const score = d + (s.isFreeLanding ? 0 : 2);
      if (score < bestScore) {
        bestScore = score;
        closest = s;
      }
    }
    const bestD = haversineMiles(position[0], position[1], closest.lat, closest.lon);
    setDivertTarget([closest.lat, closest.lon]);
    const hdg = bearingDegrees(position[0], position[1], closest.lat, closest.lon);

    showTimedMapToast(
      {
        severity: 'prohibited',
        badge: '1-TAP DIVERT ACTIVE',
        title: `Turn HDG ${hdg}° → ${closest.code} (${Math.round(bestD)} MI)`,
        subtitle: `${closest.name} · CTAF ${closest.ctafFreq} · ${closest.landingFeeNote}`,
        vehicleLine: 'Emergency Guard Frequency: 121.5 MHz',
      },
      `Emergency divert active. Turn heading ${hdg} degrees to ${closest.name}, ${Math.round(bestD)} miles away. Emergency frequency 121.5.`,
      5000
    );
  };

  const filteredAirports = useMemo(() => {
    const q = airportQuery.trim().toLowerCase();
    if (!q) return [];
    return STARTER_PIT_STOPS.filter(
      (s) => s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    ).slice(0, 5);
  }, [airportQuery]);

  const showSideBoard = windowMode === 'full' && flightMode === 'planning';

  return (
    <div className="h-screen w-screen flex flex-col p-2 gap-2 overflow-hidden">
      {!acceptedLegal && (
        <LegalDisclaimerModal
          onAccept={() => {
            localStorage.setItem('flapmaps_legal', '1');
            setAcceptedLegal(true);
          }}
        />
      )}

      {showGuide && <Part103GuideModal onClose={() => setShowGuide(false)} />}

      {showHangar && (
        <HangarModal
          profile={aircraft}
          onChange={(updated) => {
            setAircraft(updated);
            setFuelRemainingGal(updated.mainTankGal + updated.auxTankGal);
            lowFuelAlertedRef.current = false;
            lastAlertKeyRef.current = {};
          }}
          onClose={() => setShowHangar(false)}
        />
      )}

      {showPreflight && (
        <PreflightModal
          profile={aircraft}
          weather={weather}
          position={position}
          routeMiles={route.totalMiles}
          safeRangeMiles={fuelCalc.safeRangeMiles}
          onUpdateWeather={setWeather}
          onLaunchTravelMode={handleLaunchTravelMode}
          onClose={() => setShowPreflight(false)}
        />
      )}

      {windowMode !== 'pip' && (
        <DashCluster
          aircraftName={aircraft.name}
          flightMode={flightMode}
          isSimulating={isSimulating}
          telemetry={telemetry}
          windowMode={windowMode}
          theme={theme}
          proLayer={proLayer}
          beginnerEasyLabels={beginnerEasyLabels}
          showGlideRing={showGlideRing}
          autoSnapLanding={autoSnapLanding}
          audioAlertsEnabled={audioAlertsEnabled}
          onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
          onTogglePro={() => setProLayer((p) => !p)}
          onToggleBeginnerLabels={() => setBeginnerEasyLabels((v) => !v)}
          onToggleGlideRing={() => setShowGlideRing((v) => !v)}
          onToggleAutoSnapLanding={() => setAutoSnapLanding((v) => !v)}
          onToggleAudioAlerts={() => setAudioAlertsEnabled((v) => !v)}
          onWindowModeChange={setWindowMode}
          onOpenHangar={() => setShowHangar(true)}
          onOpenPreflight={() => setShowPreflight(true)}
          onOpenGuide={() => setShowGuide(true)}
          onEndTrip={handleEndTrip}
          onToggleSimulate={handleToggleSimulate}
          onEmergencyDivert={handleEmergencyDivert}
          onTapRefueled={() => {
            setFuelRemainingGal(aircraft.mainTankGal + aircraft.auxTankGal);
            lowFuelAlertedRef.current = false;
          }}
        />
      )}

      <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row gap-2">
        <div className="flex-1 min-h-0 relative">
          <FlightMap
            theme={theme}
            proLayer={proLayer}
            flightMode={flightMode}
            isSimulating={isSimulating}
            simSpeedMultiplier={simSpeedMultiplier}
            autoSnapLanding={autoSnapLanding}
            showGlideRing={showGlideRing}
            glideRadiusMiles={glideRadiusMiles}
            aircraft={aircraft}
            position={position}
            destination={destination}
            snappedLandingZone={snappedLandingZone}
            headingDeg={headingDeg}
            nextCueLabel={nextCueLabel}
            distanceToDestMi={distanceToDestMi}
            safeRangeMiles={fuelCalc.safeRangeMiles}
            route={route}
            divertTarget={divertTarget}
            pins={pins}
            liveAirspaceGeoJson={liveAirspace}
            mapToast={mapToast}
            onDismissToast={dismissMapToast}
            onMapClickSetDestination={handleSetDestinationPin}
            onSelectAirportDirect={handleSelectAirportDirect}
            onSubmitWazeReport={handleSubmitWazeReport}
            onCycleSimSpeed={handleCycleSimSpeed}
            onToggleSimulate={handleToggleSimulate}
            onEmergencyDivert={handleEmergencyDivert}
            onEndTrip={handleEndTrip}
          />

          {windowMode === 'pip' && (
            <div className="absolute top-3 left-3 z-20">
              <DashCluster
                aircraftName={aircraft.name}
                flightMode={flightMode}
                isSimulating={isSimulating}
                telemetry={telemetry}
                windowMode="pip"
                theme={theme}
                proLayer={proLayer}
                beginnerEasyLabels={beginnerEasyLabels}
                showGlideRing={showGlideRing}
                autoSnapLanding={autoSnapLanding}
                audioAlertsEnabled={audioAlertsEnabled}
                onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
                onTogglePro={() => setProLayer((p) => !p)}
                onToggleBeginnerLabels={() => setBeginnerEasyLabels((v) => !v)}
                onToggleGlideRing={() => setShowGlideRing((v) => !v)}
                onToggleAutoSnapLanding={() => setAutoSnapLanding((v) => !v)}
                onToggleAudioAlerts={() => setAudioAlertsEnabled((v) => !v)}
                onWindowModeChange={setWindowMode}
                onOpenHangar={() => setShowHangar(true)}
                onOpenPreflight={() => setShowPreflight(true)}
                onOpenGuide={() => setShowGuide(true)}
                onEndTrip={handleEndTrip}
                onToggleSimulate={handleToggleSimulate}
                onEmergencyDivert={handleEmergencyDivert}
                onTapRefueled={() => {
                  setFuelRemainingGal(aircraft.mainTankGal + aircraft.auxTankGal);
                  lowFuelAlertedRef.current = false;
                }}
              />
            </div>
          )}

          {showSideBoard && boardCollapsed && (
            <button
              onClick={() => setBoardCollapsed(false)}
              className="hidden lg:flex items-center gap-1 absolute top-1/2 -translate-y-1/2 right-0 z-20 px-2 py-3 rounded-l-xl border-2 border-r-0 border-[var(--border-bezel)] bg-[var(--bg-panel)] font-display text-xs font-bold uppercase shadow-xl cursor-pointer hover:bg-[var(--runway-yellow)] hover:text-[#111317]"
            >
              <ChevronLeft className="w-4 h-4" />
              TRIP
            </button>
          )}
        </div>

        {/* Right Side Departure Board (Planning Mode Only, Collapsible) */}
        {showSideBoard && !boardCollapsed && (
          <aside className="enamel-plate lg:w-76 rounded-xl p-3 flex flex-col gap-2.5 max-h-56 lg:max-h-none overflow-y-auto shrink-0">
            <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-1.5">
              <span className="font-display text-sm font-bold tracking-widest uppercase flex items-center gap-1.5">
                <Navigation className="w-4 h-4 text-[var(--tower-teal)]" />
                DEPARTURE BOARD
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={handleResetDemoPosition}
                  title="Reset aircraft back to start field & full tank for re-testing"
                  className="p-1 rounded border border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-[var(--runway-yellow)]/25 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setBoardCollapsed(true)}
                  title="Collapse panel for full-screen map"
                  className="hidden lg:flex p-1 rounded border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Airport / Free Landing Zone Search */}
            <div className="relative">
              <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]">
                <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
                <input
                  type="text"
                  value={airportQuery}
                  onChange={(e) => setAirportQuery(e.target.value)}
                  placeholder="Search field (KAJR, KDZJ, 9A0...)"
                  className="w-full bg-transparent text-xs font-mono focus:outline-none"
                />
              </div>
              {filteredAirports.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 enamel-plate rounded-lg overflow-hidden z-30 shadow-xl">
                  {filteredAirports.map((stop) => (
                    <button
                      key={stop.code}
                      type="button"
                      onClick={() => handleSelectAirportDirect(stop)}
                      className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-[var(--runway-yellow)]/30 border-b border-[var(--border-bezel)]/20 last:border-b-0 cursor-pointer flex items-center justify-between gap-2"
                    >
                      <span className="truncate font-bold">
                        {stop.code} — {stop.name}
                      </span>
                      <span
                        className={`text-[9px] font-mono font-bold px-1 rounded ${
                          stop.isFreeLanding
                            ? 'bg-[var(--radar-green)] text-white'
                            : 'bg-[var(--runway-yellow)] text-[#111317]'
                        }`}
                      >
                        {stop.isFreeLanding ? 'FREE' : 'FBO'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Clear 1-2 Start Flow */}
            <div className="space-y-1.5">
              <button
                onClick={() => setShowPreflight(true)}
                className="w-full py-2 px-3 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-sm font-bold uppercase tracking-wider shadow cursor-pointer hover:brightness-110 flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                1. PREFLIGHT CHECK &amp; GO
              </button>
              <button
                onClick={() => handleLaunchTravelMode(true)}
                className="w-full py-1.5 px-3 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-[var(--runway-yellow)]/25 font-display text-xs font-bold uppercase tracking-wide cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current text-[var(--tower-teal)]" />
                TEST ROUTE IN SIMULATOR
              </button>
            </div>

            {/* Active Landing Destination Card */}
            <div className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-lg p-2 text-xs space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-[10px] font-bold uppercase opacity-75">
                  DESTINATION LANDING ZONE
                </span>
                <button
                  onClick={() => setAutoSnapLanding((v) => !v)}
                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold cursor-pointer ${
                    autoSnapLanding
                      ? 'bg-[var(--radar-green)] text-white'
                      : 'bg-black/15 text-[var(--text-primary)]'
                  }`}
                >
                  AUTO-SNAP: {autoSnapLanding ? 'ON' : 'OFF'}
                </button>
              </div>
              {snappedLandingZone ? (
                <div>
                  <div className="font-bold">
                    {snappedLandingZone.code} — {snappedLandingZone.name}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--radar-green)] font-bold">
                    {snappedLandingZone.landingFeeNote} · {snappedLandingZone.surface}
                  </div>
                </div>
              ) : (
                <div className="font-mono text-[11px]">
                  Custom Pin ({destination[0].toFixed(3)}, {destination[1].toFixed(3)})
                </div>
              )}
            </div>

            <div className="split-flap px-2.5 py-2 flex items-center justify-between text-xs">
              <div>
                <div className="opacity-70 text-[10px]">EFFICIENT ROUTE</div>
                <div className="font-bold text-base">{route.totalMiles} MI</div>
              </div>
              <div className="text-right">
                <div className="opacity-70 text-[10px]">EST FLIGHT TIME</div>
                <div className="font-bold text-base">{route.estimatedHours} HRS</div>
              </div>
            </div>

            {route.avoidedHazards.length > 0 && (
              <div className="text-[11px] font-mono bg-[var(--bg-chassis)] p-2 rounded border border-[var(--border-bezel)]">
                <strong>ROUTED AROUND FORBIDDEN AREAS:</strong> {route.avoidedHazards.join(', ')}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="font-display text-[11px] font-bold tracking-widest uppercase opacity-80">
                AUTO-PLOTTED FUEL PIT STOPS ({route.selectedPitStops.length})
              </div>
              {route.selectedPitStops.length === 0 ? (
                <div className="text-xs opacity-80">
                  Non-stop leg inside safe fuel range. Tap farther on the map to auto-slice free
                  fuel stops.
                </div>
              ) : (
                route.selectedPitStops.map((stop) => (
                  <div
                    key={stop.code}
                    className="p-2 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                        {stop.code} — {stop.name}
                      </span>
                      <span className="font-mono text-[11px]">{stop.legMiles} MI</span>
                    </div>
                    <div className="text-[10px] font-mono font-bold text-[var(--radar-green)]">
                      {stop.landingFeeNote}
                    </div>
                    <div className="text-[11px] opacity-80">{stop.notes}</div>
                    {stop.clearanceWarning && (
                      <div className="text-[11px] font-bold text-[var(--aviation-red)]">
                        {stop.clearanceWarning}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {divertTarget && (
              <div className="p-2 rounded bg-[var(--aviation-red)] text-white text-xs font-bold flex items-center gap-2">
                <Radio className="w-4 h-4 shrink-0" />
                <span>DIVERT ACTIVE — GUARD 121.5 MHz</span>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
