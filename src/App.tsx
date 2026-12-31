import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Fuel,
  MapPin,
  Navigation,
  Play,
  PlusCircle,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  DashCluster,
  type FlightMode,
  type TelemetryState,
  type WindowMode,
} from './components/DashCluster';
import { EmergencyDivertModal } from './components/EmergencyDivertModal';
import {
  FlightMap,
  type CommunityPin,
  type MapToastAlert,
  type PilotReportType,
} from './components/FlightMap';
import { FuelCalibrationModal } from './components/FuelCalibrationModal';
import { HangarModal } from './components/HangarModal';
import { LegalDisclaimerModal } from './components/LegalDisclaimerModal';
import { Part103GuideModal } from './components/Part103GuideModal';
import { PreflightModal } from './components/PreflightModal';
import {
  type AircraftProfile,
  type FuelCalibrationStore,
  STARTER_AIRCRAFT,
  type WeatherConditions,
  assessMountainWindHazard,
  calculateFuelAndRange,
  calculateGlideRadiusMiles,
  getAircraftFuelCalibration,
  getDaylightStatus,
  getWindComponents,
  loadFuelCalibrationStore,
  recordFlightFuelCalibration,
  resetAircraftFuelCalibration,
} from './lib/flightPhysics';
import {
  STARTER_PIT_STOPS,
  type PitStop,
  bearingDegrees,
  computeSafeVfrRoute,
  detectAirspaceProximity,
  findNearestSafeLandingForCraft,
  haversineMiles,
  isLandingSpotSuitableForCraft,
  samplePolylineAtDistance,
  snapToSafestFreeLanding,
} from './lib/flightRouter';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { playCockpitAlertTone, speakCockpitMessage } from './utils/audioAlerts';

const DEFAULT_START: [number, number] = [34.4998, -83.5567]; // KAJR Habersham County, GA
const DEFAULT_DEST_STOP = STARTER_PIT_STOPS.find((s) => s.code === 'KDZJ') ?? STARTER_PIT_STOPS[2];
const DEFAULT_DEST: [number, number] = [DEFAULT_DEST_STOP.lat, DEFAULT_DEST_STOP.lon];

const PILOT_REPORT_META: Record<PilotReportType, { title: string; notes: string }> = {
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
  const [autoDivertLowFuel, setAutoDivertLowFuel] = useState<boolean>(
    () => localStorage.getItem('flapmaps_auto_divert_low_fuel') !== '0'
  );
  const [avoidControlledAirspace, setAvoidControlledAirspace] = useState<boolean>(
    () => localStorage.getItem('flapmaps_avoid_controlled') !== '0'
  );
  const [emergencyDirectionsEnabled, setEmergencyDirectionsEnabled] = useState<boolean>(
    () => localStorage.getItem('flapmaps_emergency_dirs') !== '0'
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
  const [fuelCalStore, setFuelCalStore] = useState<FuelCalibrationStore>(() =>
    loadFuelCalibrationStore()
  );
  const [fuelRemainingGal, setFuelRemainingGal] = useState(
    STARTER_AIRCRAFT[0].mainTankGal + STARTER_AIRCRAFT[0].auxTankGal
  );
  const [position, setPosition] = useState<[number, number]>(DEFAULT_START);
  const [destination, setDestination] = useState<[number, number]>(DEFAULT_DEST);
  const [snappedLandingZone, setSnappedLandingZone] = useState<PitStop | null>(DEFAULT_DEST_STOP);
  const [manualPitStops, setManualPitStops] = useState<PitStop[]>([]);
  const [divertTarget, setDivertTarget] = useState<[number, number] | null>(null);
  const [divertTargetStop, setDivertTargetStop] = useState<PitStop | null>(null);
  const [divertReason, setDivertReason] = useState<'manual' | 'low_fuel' | null>(null);
  const [airportQuery, setAirportQuery] = useState('');
  const [pitStopSelectCode, setPitStopSelectCode] = useState('');

  // Locked flight route & smooth rAF simulator state (prevents route re-clipping & spinning circles)
  const [lockedRouteWaypoints, setLockedRouteWaypoints] = useState<[number, number][] | null>(null);
  const [activeRemainingWaypoints, setActiveRemainingWaypoints] = useState<[number, number][] | null>(
    null
  );
  const [activeRemainingMiles, setActiveRemainingMiles] = useState<number | null>(null);

  // 5-second auto-dismissing Map Alert Toast
  const [mapToast, setMapToast] = useState<MapToastAlert | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastAlertKeyRef = useRef<Record<string, number>>({});
  const lowFuelAlertedRef = useRef(false);
  const criticalFuelAlertedRef = useRef(false);
  const positionRef = useRef<[number, number]>(position);
  positionRef.current = position;

  // Live telemetry & Simulator state
  const [isSimulating, setIsSimulating] = useState(false);
  const [simSpeedMultiplier, setSimSpeedMultiplier] = useState<number>(15);
  const [simActiveHeading, setSimActiveHeading] = useState<number | null>(null);
  const [liveGpsSpeedMph, setLiveGpsSpeedMph] = useState<number | null>(null);
  const [liveAltAglFt, setLiveAltAglFt] = useState<number>(1000);
  const [liveAltMslFt, setLiveAltMslFt] = useState<number>(2450);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());

  // Modals
  const [showHangar, setShowHangar] = useState(false);
  const [showPreflight, setShowPreflight] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [fuelCalPrompt, setFuelCalPrompt] = useState<{
    wasSimFlight: boolean;
    startFuelGal: number;
    estimatedEndFuelGal: number;
    distanceFlownMiles: number;
  } | null>(null);

  // Track flight session for post-flight multi-flight fuel calibration
  const flightStartFuelRef = useRef<number>(fuelRemainingGal);
  const flightDistanceFlownRef = useRef<number>(0);
  const flightWasSimRef = useRef<boolean>(false);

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
      durationMs = 5500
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
    localStorage.setItem('flapmaps_auto_divert_low_fuel', autoDivertLowFuel ? '1' : '0');
  }, [autoDivertLowFuel]);

  useEffect(() => {
    localStorage.setItem('flapmaps_avoid_controlled', avoidControlledAirspace ? '1' : '0');
  }, [avoidControlledAirspace]);

  useEffect(() => {
    localStorage.setItem('flapmaps_emergency_dirs', emergencyDirectionsEnabled ? '1' : '0');
  }, [emergencyDirectionsEnabled]);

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
  const prevGpsPosRef = useRef<[number, number] | null>(null);
  useEffect(() => {
    if (isSimulating || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const next: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        if (flightMode === 'travel' && prevGpsPosRef.current) {
          const stepMi = haversineMiles(
            prevGpsPosRef.current[0],
            prevGpsPosRef.current[1],
            next[0],
            next[1]
          );
          if (stepMi < 5) {
            flightDistanceFlownRef.current += stepMi;
          }
        }
        prevGpsPosRef.current = next;
        setPosition(next);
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
  }, [isSimulating, flightMode, weather.fieldElevationFt]);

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

  const effectiveAvoidControlled =
    aircraft.category === 'part103' || aircraft.category === 'paramotor'
      ? true
      : avoidControlledAirspace;

  const activeFuelCalibration = useMemo(
    () => getAircraftFuelCalibration(fuelCalStore, aircraft.id),
    [fuelCalStore, aircraft.id]
  );

  const cruiseMph = Math.round(aircraft.cruiseSpeedKts * 1.15078);
  const groundSpeedMph = isSimulating ? cruiseMph : (liveGpsSpeedMph ?? cruiseMph);
  const groundSpeedKts = Math.round(groundSpeedMph / 1.15078);

  const fuelCalc = useMemo(
    () => calculateFuelAndRange(aircraft, groundSpeedMph, fuelRemainingGal, activeFuelCalibration),
    [aircraft, groundSpeedMph, fuelRemainingGal, activeFuelCalibration]
  );

  const glideRadiusMiles = useMemo(
    () => calculateGlideRadiusMiles(liveAltAglFt, aircraft.glideRatio),
    [liveAltAglFt, aircraft.glideRatio]
  );

  const mtnHazard = useMemo(
    () => assessMountainWindHazard(aircraft, weather.windSpeedKts, weather.windDirectionDeg, 55, 850),
    [aircraft, weather]
  );

  // Planning route (frozen into lockedRouteWaypoints when actively flying so the route never clips/jumps!)
  const plannedRoute = useMemo(
    () =>
      computeSafeVfrRoute(
        position,
        destination,
        aircraft,
        fuelCalc.safeRangeMiles,
        true,
        effectiveAvoidControlled,
        manualPitStops
      ),
    [
      position,
      destination,
      aircraft,
      fuelCalc.safeRangeMiles,
      effectiveAvoidControlled,
      manualPitStops,
    ]
  );

  const displayedRouteWaypoints = useMemo(() => {
    if (flightMode === 'travel' && activeRemainingWaypoints && activeRemainingWaypoints.length >= 2) {
      return activeRemainingWaypoints;
    }
    if (flightMode === 'travel' && lockedRouteWaypoints && lockedRouteWaypoints.length >= 2) {
      return lockedRouteWaypoints;
    }
    return plannedRoute.waypoints;
  }, [flightMode, activeRemainingWaypoints, lockedRouteWaypoints, plannedRoute.waypoints]);

  // Live Airspace Proximity Monitor (5.5-second auto-dismissing map alert + Emergency Directions)
  useEffect(() => {
    if (flightMode !== 'travel' && !isSimulating) return;

    const prox = detectAirspaceProximity(
      position[0],
      position[1],
      aircraft,
      effectiveAvoidControlled,
      4.0
    );
    if (!prox) return;

    const alertKey = `${prox.zone.id}:${prox.inside ? 'in' : 'near'}:${aircraft.category}`;
    const nowMs = Date.now();
    const lastFired = lastAlertKeyRef.current[alertKey] ?? 0;
    if (nowMs - lastFired < 30000) return;
    lastAlertKeyRef.current[alertKey] = nowMs;

    const distPhrase = prox.inside ? 'INSIDE ZONE NOW' : `${prox.distanceToEdgeMiles} MI AWAY`;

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
        emergencyDirections: prox.permission.emergencyDirections,
      },
      spoken,
      5500
    );
  }, [position, aircraft, effectiveAvoidControlled, flightMode, isSimulating, showTimedMapToast]);

  // Low-Fuel Alert (<= 20%) + Optional Auto-Direct to Closest Safe Landing Spot + Critical Fuel (<= 10%)
  useEffect(() => {
    if (flightMode !== 'travel') {
      lowFuelAlertedRef.current = false;
      criticalFuelAlertedRef.current = false;
      return;
    }

    // Reset guards if pilot refueled above low-fuel threshold
    if (!fuelCalc.isLowFuel) {
      lowFuelAlertedRef.current = false;
      criticalFuelAlertedRef.current = false;
      return;
    }

    const [curLat, curLon] = positionRef.current;
    const nearest = findNearestSafeLandingForCraft(
      curLat,
      curLon,
      aircraft,
      effectiveAvoidControlled
    );
    const shortName = aircraft.name.split('(')[0].trim();
    const hdgStr = nearest.headingDeg.toString().padStart(3, '0');

    // Stage 1: 20% Low Fuel Alert (+ automatic redirect if enabled in Settings)
    if (fuelCalc.isLowFuel && !lowFuelAlertedRef.current) {
      lowFuelAlertedRef.current = true;

      if (autoDivertLowFuel && !divertTarget) {
        setDivertTarget([nearest.stop.lat, nearest.stop.lon]);
        setDivertTargetStop(nearest.stop);
        setDivertReason('low_fuel');

        showTimedMapToast(
          {
            severity: 'prohibited',
            badge: `LOW FUEL (${fuelCalc.fuelPercent}%) — AUTO-DIVERT`,
            title: `Directed → ${nearest.stop.code} (${nearest.distanceMiles} MI · HDG ${hdgStr}°)`,
            subtitle: `${fuelRemainingGal.toFixed(1)} GAL left · ${nearest.stop.name} · CTAF ${nearest.stop.ctafFreq}`,
            vehicleLine: `Auto-directed to closest safe LZ for ${shortName} (toggle off in Settings).`,
            emergencyDirections: `Turn to HDG ${hdgStr}° toward ${nearest.stop.code}. Pull back to best-range cruise speed and keep a clear field inside your green glide ring.`,
          },
          `Low fuel warning, ${fuelCalc.fuelPercent} percent remaining. Auto-directing to closest safe landing spot ${nearest.stop.name}, heading ${nearest.headingDeg} degrees, ${Math.round(nearest.distanceMiles)} miles away.`,
          6500
        );
      } else {
        showTimedMapToast(
          {
            severity: 'prohibited',
            badge: `LOW FUEL WARNING (${fuelCalc.fuelPercent}%)`,
            title: `${fuelRemainingGal.toFixed(1)} GAL LEFT (${fuelCalc.safeRangeMiles} MI RANGE)`,
            subtitle: `Closest safe LZ: ${nearest.stop.code} (${nearest.distanceMiles} MI · HDG ${hdgStr}° · CTAF ${nearest.stop.ctafFreq})`,
            vehicleLine: divertTarget
              ? `Currently diverting to ${divertTargetStop?.code ?? nearest.stop.code}.`
              : `20% Auto-Divert is OFF — tap DIVERT anytime to redirect to ${nearest.stop.code}.`,
            emergencyDirections: `Reduce throttle slightly to best-range cruise speed, climb conservatively to widen your green glide ring, and divert to ${nearest.stop.code} or the nearest suitable strip.`,
          },
          `Low fuel warning, ${fuelCalc.fuelPercent} percent remaining. Closest safe landing spot is ${nearest.stop.name}, ${Math.round(nearest.distanceMiles)} miles away.`,
          6000
        );
      }
      return;
    }

    // Stage 2: Critical Fuel Follow-Up Alert (<= 10%)
    if (fuelCalc.isCriticalFuel && !criticalFuelAlertedRef.current) {
      criticalFuelAlertedRef.current = true;
      showTimedMapToast(
        {
          severity: 'prohibited',
          badge: `CRITICAL FUEL (${fuelCalc.fuelPercent}%)`,
          title: `LAND IMMEDIATELY → ${nearest.stop.code} (${nearest.distanceMiles} MI · HDG ${hdgStr}°)`,
          subtitle: `Only ${fuelRemainingGal.toFixed(1)} GAL left — ${nearest.stop.name} · CTAF ${nearest.stop.ctafFreq}`,
          vehicleLine: `Prepare for immediate precautionary landing for ${shortName}.`,
          emergencyDirections: `Commit to landing now. Fly HDG ${hdgStr}° to ${nearest.stop.code} or pick the best open field inside your green glide ring before engine-out.`,
        },
        `Critical fuel alert, ${fuelCalc.fuelPercent} percent remaining. Land immediately at ${nearest.stop.name} or the nearest clear field.`,
        6500
      );
    }
  }, [
    flightMode,
    fuelCalc.isLowFuel,
    fuelCalc.isCriticalFuel,
    fuelCalc.fuelPercent,
    fuelCalc.safeRangeMiles,
    fuelRemainingGal,
    autoDivertLowFuel,
    divertTarget,
    divertTargetStop,
    aircraft,
    effectiveAvoidControlled,
    showTimedMapToast,
  ]);

  // Smooth requestAnimationFrame Arc-Length Flight Simulator (Zero circling, zero clipping, zero ring lag!)
  const simWaypointsRef = useRef<[number, number][]>([]);
  const simDistTraveledRef = useRef<number>(0);
  const simSmoothedHeadingRef = useRef<number>(0);
  const simSpeedRef = useRef<number>(simSpeedMultiplier);
  const simAdjustedGphRef = useRef<number>(fuelCalc.adjustedGph);
  const simCruiseMphRef = useRef<number>(cruiseMph);
  const fieldElevationRef = useRef<number>(weather.fieldElevationFt);

  simSpeedRef.current = simSpeedMultiplier;
  simAdjustedGphRef.current = fuelCalc.adjustedGph;
  simCruiseMphRef.current = cruiseMph;
  fieldElevationRef.current = weather.fieldElevationFt;

  useEffect(() => {
    if (!isSimulating) {
      return;
    }

    // Lock the exact active polyline once when sim starts (or when divertTarget switches)
    const activeWps: [number, number][] = divertTarget
      ? [position, divertTarget]
      : lockedRouteWaypoints && lockedRouteWaypoints.length >= 2
      ? lockedRouteWaypoints
      : plannedRoute.waypoints.length >= 2
      ? plannedRoute.waypoints
      : [position, destination];

    simWaypointsRef.current = activeWps;
    simDistTraveledRef.current = 0;

    if (activeWps.length >= 2 && simActiveHeading === null) {
      const startHdg = bearingDegrees(
        activeWps[0][0],
        activeWps[0][1],
        activeWps[1][0],
        activeWps[1][1]
      );
      simSmoothedHeadingRef.current = startHdg;
      setSimActiveHeading(startHdg);
    }

    let rafId = 0;
    let lastTs = performance.now();
    let altPhase = 0;

    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const milesStep = (Math.max(25, simCruiseMphRef.current) / 3600) * dt * simSpeedRef.current;
      const fuelStep = (simAdjustedGphRef.current / 3600) * dt * simSpeedRef.current;

      simDistTraveledRef.current += milesStep;
      flightDistanceFlownRef.current += milesStep;

      const sample = samplePolylineAtDistance(simWaypointsRef.current, simDistTraveledRef.current);

      // Smooth shortest-angle turn interpolation (-180..+180) so icon never spins 360°
      const delta = ((sample.headingDeg - simSmoothedHeadingRef.current + 540) % 360) - 180;
      const smoothHdg =
        (simSmoothedHeadingRef.current + delta * Math.min(1, dt * 6.5) + 360) % 360;
      simSmoothedHeadingRef.current = smoothHdg;

      setPosition(sample.position);
      setSimActiveHeading(Math.round(smoothHdg));
      setActiveRemainingWaypoints(sample.remainingWaypoints);
      setActiveRemainingMiles(sample.remainingMiles);

      altPhase += dt * 1.4;
      const gentleAltAgl = Math.round(1050 + Math.sin(altPhase) * 45);
      setLiveAltAglFt(gentleAltAgl);
      setLiveAltMslFt(fieldElevationRef.current + gentleAltAgl);
      setFuelRemainingGal((gal) => Math.max(0, Number((gal - fuelStep).toFixed(4))));

      if (sample.finished) {
        setIsSimulating(false);
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isSimulating, divertTarget]);

  const daylight = useMemo(
    () => getDaylightStatus(position[0], position[1], aircraft.has3miStrobe, clockNow),
    [position, aircraft.has3miStrobe, clockNow]
  );

  // Heading points along the ACTUAL next waypoint cleanly
  const nextWaypoint = divertTarget
    ? divertTarget
    : displayedRouteWaypoints.length >= 2
    ? displayedRouteWaypoints[1]
    : destination;

  const computedLegHeading = bearingDegrees(
    position[0],
    position[1],
    nextWaypoint[0],
    nextWaypoint[1]
  );
  const headingDeg =
    isSimulating && simActiveHeading !== null ? simActiveHeading : computedLegHeading;

  const distanceToDestMi = divertTarget
    ? Math.round(haversineMiles(position[0], position[1], divertTarget[0], divertTarget[1]))
    : flightMode === 'travel' && activeRemainingMiles !== null
    ? Math.round(activeRemainingMiles)
    : plannedRoute.totalMiles;

  const etaMinutes = Math.round((distanceToDestMi / Math.max(15, groundSpeedMph)) * 60);
  const etaPastSunset = daylight.isLegalNow && etaMinutes > daylight.minutesRemaining;

  const windComponents = useMemo(
    () => getWindComponents(weather.windSpeedKts, weather.windDirectionDeg, headingDeg),
    [weather.windSpeedKts, weather.windDirectionDeg, headingDeg]
  );

  // Closest craft-compatible safe landing spot for telemetry & Emergency Divert Modal
  const nearestSafeForCraft = useMemo(
    () =>
      findNearestSafeLandingForCraft(position[0], position[1], aircraft, effectiveAvoidControlled),
    [position, aircraft, effectiveAvoidControlled]
  );

  const nextCueLabel = divertTarget
    ? `${divertReason === 'low_fuel' ? 'LOW FUEL DIVERT' : 'DIVERTING'} → ${divertTargetStop?.code ?? 'SAFE LZ'}`
    : plannedRoute.avoidedHazards.length > 0
    ? `ROUTING CLEAR OF ${plannedRoute.avoidedHazards[0].toUpperCase()}`
    : snappedLandingZone
    ? `DIRECT → ${snappedLandingZone.code} (${snappedLandingZone.name})`
    : 'DIRECT TO DESTINATION PIN';

  const activeAlert: TelemetryState['activeAlert'] = fuelCalc.isLowFuel
    ? {
        level: 'DANGER',
        kind: 'FUEL',
        message: `${fuelCalc.isCriticalFuel ? 'CRITICAL' : 'Low'} fuel (${fuelCalc.fuelPercent}% · ${fuelRemainingGal.toFixed(1)} gal). ${
          divertReason === 'low_fuel' && divertTargetStop
            ? `Auto-directed to ${divertTargetStop.code} (${nearestSafeForCraft.distanceMiles} mi).`
            : `Closest safe LZ: ${nearestSafeForCraft.stop.code} (${nearestSafeForCraft.distanceMiles} mi).`
        }`,
        emergencyDirections:
          'Throttle back slightly to best-range airspeed, keep a clear field inside your green glide ring, and land at the closest compatible strip.',
      }
    : mtnHazard.level !== 'NONE' && mtnHazard.spokenAlert
    ? {
        level: mtnHazard.level === 'SEVERE_ROTOR' ? 'DANGER' : 'CAUTION',
        kind: 'MOUNTAIN_ROTOR',
        message: mtnHazard.spokenAlert,
        emergencyDirections: mtnHazard.emergencyDirections,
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
        emergencyDirections:
          'Do not push into dusk. Select a closer safe landing field now or tap DIVERT to land well before legal twilight ends.',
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
    fuelCalibrationFactor: fuelCalc.calibrationFactor,
    fuelFlightsLogged: fuelCalc.flightsLogged,
    isLowFuel: fuelCalc.isLowFuel,
    isCriticalFuel: fuelCalc.isCriticalFuel,
    safeRangeMiles: fuelCalc.safeRangeMiles,
    liveMpg: fuelCalc.liveMpg,
    daylight,
    etaPastSunset,
    distanceToDestMi,
    etaMinutes,
    nextPitStopCode: nearestSafeForCraft.stop.code,
    nextPitStopDistMi: Math.round(nearestSafeForCraft.distanceMiles),
    dataFreshness,
    activeAlert,
  };

  // Pin Placement Handler — Craft-matched Auto-Snap + Forbidden/Controlled Airspace Routing
  const handleSetDestinationPin = useCallback(
    (rawLat: number, rawLon: number) => {
      setDivertTarget(null);
      setDivertTargetStop(null);
      setDivertReason(null);
      setLockedRouteWaypoints(null);
      setActiveRemainingWaypoints(null);
      setActiveRemainingMiles(null);

      const snap = snapToSafestFreeLanding(
        rawLat,
        rawLon,
        aircraft,
        autoSnapLanding,
        effectiveAvoidControlled
      );
      const targetCoords: [number, number] = [snap.lat, snap.lon];
      setDestination(targetCoords);
      setSnappedLandingZone(snap.landingZone);

      const previewRoute = computeSafeVfrRoute(
        position,
        targetCoords,
        aircraft,
        fuelCalc.safeRangeMiles,
        true,
        effectiveAvoidControlled,
        manualPitStops
      );

      if (snap.snapped && snap.landingZone) {
        const avoidedLine =
          previewRoute.avoidedHazards.length > 0
            ? `Auto-routed around: ${previewRoute.avoidedHazards.join(', ')}`
            : `Clean VFR track (${previewRoute.totalMiles} MI · ${previewRoute.estimatedHours} HRS)`;
        showTimedMapToast(
          {
            severity: 'info',
            badge: snap.landingZone.isFreeLanding ? 'CRAFT-MATCHED FREE LZ' : 'CRAFT-MATCHED LZ',
            title: `${snap.landingZone.code} — ${snap.landingZone.name}`,
            subtitle: `${snap.landingZone.surface} (${snap.landingZone.runwayLengthFt} ft) · ${snap.snapDistanceMiles} mi from tap`,
            vehicleLine: avoidedLine,
          },
          undefined,
          5000
        );
      } else if (previewRoute.avoidedHazards.length > 0) {
        showTimedMapToast(
          {
            severity: 'caution',
            badge: 'AIRSPACE DETOUR PLOTTED',
            title: `Route adjusted (${previewRoute.totalMiles} MI)`,
            subtitle: `Clean tangent path plotted around: ${previewRoute.avoidedHazards.join(', ')}`,
            vehicleLine: `Configured for ${aircraft.name}`,
          },
          `Route adjusted around ${previewRoute.avoidedHazards[0]}.`,
          5000
        );
      }
    },
    [
      aircraft,
      autoSnapLanding,
      effectiveAvoidControlled,
      position,
      fuelCalc.safeRangeMiles,
      manualPitStops,
      showTimedMapToast,
    ]
  );

  // Direct selection from Airport Search or Airport Popup "SET AS DESTINATION"
  const handleSelectAirportDirect = useCallback(
    (stop: PitStop) => {
      setDivertTarget(null);
      setDivertTargetStop(null);
      setDivertReason(null);
      setLockedRouteWaypoints(null);
      setActiveRemainingWaypoints(null);
      setActiveRemainingMiles(null);

      const coords: [number, number] = [stop.lat, stop.lon];
      setDestination(coords);
      setSnappedLandingZone(stop);
      setAirportQuery('');
      // Remove from manual pitstops if it just became the final destination
      setManualPitStops((prev) => prev.filter((p) => p.code !== stop.code));

      const previewRoute = computeSafeVfrRoute(
        position,
        coords,
        aircraft,
        fuelCalc.safeRangeMiles,
        true,
        effectiveAvoidControlled,
        manualPitStops.filter((p) => p.code !== stop.code)
      );

      const fits = isLandingSpotSuitableForCraft(stop, aircraft);
      showTimedMapToast(
        {
          severity: fits ? 'info' : 'caution',
          badge: fits
            ? stop.isFreeLanding
              ? 'FREE DESTINATION SET'
              : 'DESTINATION SET'
            : 'CHECK RUNWAY / CRAFT FIT',
          title: `${stop.code} — ${stop.name}`,
          subtitle: `${previewRoute.totalMiles} MI · ${stop.surface} (${stop.runwayLengthFt} ft) · CTAF ${stop.ctafFreq}`,
          vehicleLine:
            previewRoute.avoidedHazards.length > 0
              ? `Auto-routed clear of: ${previewRoute.avoidedHazards.join(', ')}`
              : stop.landingFeeNote,
          emergencyDirections: !fits
            ? `Verify runway length and traffic rules before flying a ${aircraft.name.split('(')[0].trim()} into ${stop.code}.`
            : undefined,
        },
        undefined,
        5000
      );
    },
    [
      aircraft,
      position,
      fuelCalc.safeRangeMiles,
      effectiveAvoidControlled,
      manualPitStops,
      showTimedMapToast,
    ]
  );

  // Add or Remove Optional Manual Fuel Pitstop (even when range doesn't require one!)
  const handleToggleManualPitStop = useCallback(
    (stop: PitStop) => {
      setManualPitStops((prev) => {
        const exists = prev.some((p) => p.code === stop.code);
        if (exists) {
          showTimedMapToast(
            {
              severity: 'info',
              badge: 'PITSTOP REMOVED',
              title: `${stop.code} removed from route`,
              subtitle: 'Route recalculated without this optional fuel stop.',
              vehicleLine: stop.name,
            },
            undefined,
            3500
          );
          return prev.filter((p) => p.code !== stop.code);
        }
        showTimedMapToast(
          {
            severity: 'info',
            badge: 'OPTIONAL FUEL PITSTOP ADDED',
            title: `${stop.code} — ${stop.name}`,
            subtitle: `Added to route for optional refuel/rest · ${stop.fuelType}`,
            vehicleLine: `${stop.landingFeeNote} · CTAF ${stop.ctafFreq}`,
          },
          undefined,
          4500
        );
        return [...prev, stop];
      });
    },
    [showTimedMapToast]
  );

  const handleSubmitPilotReport = useCallback(
    async (type: PilotReportType) => {
      const meta = PILOT_REPORT_META[type];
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
          badge: 'PILOT PIN DROPPED',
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
    const snapshotWps =
      plannedRoute.waypoints.length >= 2 ? plannedRoute.waypoints : [position, destination];
    setLockedRouteWaypoints(snapshotWps);
    setActiveRemainingWaypoints(snapshotWps);
    setActiveRemainingMiles(plannedRoute.totalMiles);

    flightStartFuelRef.current = fuelRemainingGal;
    flightDistanceFlownRef.current = 0;
    flightWasSimRef.current = startSim;

    setShowPreflight(false);
    setFlightMode('travel');
    setWindowMode('full');
    if (startSim) {
      setIsSimulating(true);
    }
    if (audioAlertsEnabled) {
      speakCockpitMessage(
        `Travel mode active. Heading ${headingDeg} degrees, ${plannedRoute.totalMiles} miles to ${
          snappedLandingZone ? snappedLandingZone.name : 'destination'
        }.`
      );
    }
  };

  const handleEndTrip = () => {
    const flown = flightDistanceFlownRef.current;
    const startFuel = flightStartFuelRef.current;
    const wasSim = flightWasSimRef.current;

    setIsSimulating(false);
    setFlightMode('planning');
    setDivertTarget(null);
    setDivertTargetStop(null);
    setDivertReason(null);
    setLockedRouteWaypoints(null);
    setActiveRemainingWaypoints(null);
    setActiveRemainingMiles(null);
    setSimActiveHeading(null);

    // Prompt optional Post-Flight Fuel Calibration if meaningful distance was flown
    if (flown >= 0.5 && startFuel - fuelRemainingGal > 0.03) {
      setFuelCalPrompt({
        wasSimFlight: wasSim,
        startFuelGal: startFuel,
        estimatedEndFuelGal: fuelRemainingGal,
        distanceFlownMiles: flown,
      });
    }
  };

  const handleSaveFuelCalibration = (actualRemainingGal: number) => {
    if (!fuelCalPrompt) return;
    const expectedBurn = Math.max(0, fuelCalPrompt.startFuelGal - fuelCalPrompt.estimatedEndFuelGal);
    const actualBurn = Math.max(0, fuelCalPrompt.startFuelGal - actualRemainingGal);
    const { store, entry } = recordFlightFuelCalibration(
      fuelCalStore,
      aircraft.id,
      expectedBurn,
      actualBurn
    );
    setFuelCalStore(store);
    setFuelRemainingGal(actualRemainingGal);
    setFuelCalPrompt(null);

    showTimedMapToast(
      {
        severity: 'info',
        badge: 'FUEL METER CALIBRATED',
        title: `Burn Factor Updated → ${entry.factor.toFixed(2)}x`,
        subtitle: `Saved from ${entry.flightsLogged} logged flight${entry.flightsLogged === 1 ? '' : 's'} for ${aircraft.name.split('(')[0].trim()}.`,
        vehicleLine: 'Future fuel burn & safe range calculations now reflect your real craft.',
      },
      undefined,
      4500
    );
  };

  const handleResetDemoPosition = () => {
    setIsSimulating(false);
    setPosition(DEFAULT_START);
    setDivertTarget(null);
    setDivertTargetStop(null);
    setDivertReason(null);
    setLockedRouteWaypoints(null);
    setActiveRemainingWaypoints(null);
    setActiveRemainingMiles(null);
    setSimActiveHeading(null);
    setFuelRemainingGal(aircraft.mainTankGal + aircraft.auxTankGal);
    lowFuelAlertedRef.current = false;
    criticalFuelAlertedRef.current = false;
    lastAlertKeyRef.current = {};
  };

  const handleToggleSimulate = () => {
    if (!isSimulating) {
      if (flightMode !== 'travel') {
        handleLaunchTravelMode(true);
      } else {
        flightWasSimRef.current = true;
        setIsSimulating(true);
      }
    } else {
      setIsSimulating(false);
    }
  };

  const handleCycleSimSpeed = () => {
    setSimSpeedMultiplier((s) => (s === 5 ? 15 : s === 15 ? 30 : 5));
  };

  // Opens the 2-Step Protected Emergency Divert & Beacon Modal (never triggers accidentally!)
  const handleOpenEmergencyModal = () => {
    setShowEmergencyModal(true);
  };

  const handleExecuteRedirectOnly = () => {
    const { stop, distanceMiles, headingDeg: hdg } = nearestSafeForCraft;
    setDivertTarget([stop.lat, stop.lon]);
    setDivertTargetStop(stop);
    setDivertReason('manual');
    setShowEmergencyModal(false);

    showTimedMapToast(
      {
        severity: 'caution',
        badge: 'SAFE LZ REDIRECT ACTIVE',
        title: `Turn HDG ${hdg.toString().padStart(3, '0')}° → ${stop.code} (${distanceMiles} MI)`,
        subtitle: `${stop.name} · ${stop.surface} (${stop.runwayLengthFt} ft) · CTAF ${stop.ctafFreq}`,
        vehicleLine: 'Navigation redirect only — no emergency beacon triggered.',
        emergencyDirections: `Fly heading ${hdg.toString().padStart(3, '0')}° toward ${stop.code}. Maintain best glide / safe airspeed and announce intentions on ${stop.ctafFreq}.`,
      },
      `Divert route set. Turn heading ${hdg} degrees to ${stop.name}, ${Math.round(distanceMiles)} miles away.`,
      5500
    );
  };

  const handleExecuteConfirmedBeacon = () => {
    const { stop, distanceMiles, headingDeg: hdg } = nearestSafeForCraft;
    setDivertTarget([stop.lat, stop.lon]);
    setDivertTargetStop(stop);
    setDivertReason('manual');
    setShowEmergencyModal(false);

    showTimedMapToast(
      {
        severity: 'prohibited',
        badge: isSimulating ? 'SIMULATED BEACON (LOCAL ONLY)' : 'EMERGENCY DIVERT + 121.5 GUARD',
        title: `Turn HDG ${hdg.toString().padStart(3, '0')}° → ${stop.code} (${distanceMiles} MI)`,
        subtitle: isSimulating
          ? `TEST FLIGHT ONLY — NO SIGNAL TRANSMITTED · ${stop.name} · CTAF ${stop.ctafFreq}`
          : `${stop.name} · CTAF ${stop.ctafFreq} · Tune handheld radio to Guard 121.5 MHz`,
        vehicleLine: `${stop.landingFeeNote} · Fitted for ${aircraft.name.split('(')[0].trim()}`,
        emergencyDirections: `1. Fly aircraft first — pitch for best glide. 2. Turn HDG ${hdg.toString().padStart(3, '0')}° to ${stop.code}. 3. Use your aviation VHF radio on 121.5 MHz or ELT for real distress calls.`,
      },
      isSimulating
        ? `Simulated emergency divert active. No signal transmitted. Turn heading ${hdg} degrees to ${stop.name}.`
        : `Emergency divert confirmed. Turn heading ${hdg} degrees to ${stop.name}, ${Math.round(distanceMiles)} miles away. Tune handheld radio to 121.5.`,
      6000
    );
  };

  const handleCancelDivert = () => {
    setDivertTarget(null);
    setDivertTargetStop(null);
    setDivertReason(null);
    const resumed = computeSafeVfrRoute(
      position,
      destination,
      aircraft,
      fuelCalc.safeRangeMiles,
      true,
      effectiveAvoidControlled,
      manualPitStops
    );
    setLockedRouteWaypoints(resumed.waypoints);
    setActiveRemainingWaypoints(resumed.waypoints);
    setActiveRemainingMiles(resumed.totalMiles);
    showTimedMapToast(
      {
        severity: 'info',
        badge: 'ROUTE RESUMED',
        title: snappedLandingZone ? `Resumed → ${snappedLandingZone.code}` : 'Resumed original route',
        subtitle: `${resumed.totalMiles} MI remaining · Monitor fuel closely.`,
        vehicleLine: 'Divert cleared — tap DIVERT anytime to redirect again.',
      },
      undefined,
      4000
    );
  };

  const handleTapRefueled = () => {
    setFuelRemainingGal(aircraft.mainTankGal + aircraft.auxTankGal);
    lowFuelAlertedRef.current = false;
    criticalFuelAlertedRef.current = false;
    if (divertReason === 'low_fuel') {
      setDivertTarget(null);
      setDivertTargetStop(null);
      setDivertReason(null);
    }
  };

  const filteredAirports = useMemo(() => {
    const q = airportQuery.trim().toLowerCase();
    if (!q) return [];
    return STARTER_PIT_STOPS.filter(
      (s) => s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    ).slice(0, 5);
  }, [airportQuery]);

  const availablePitStopOptions = useMemo(
    () =>
      STARTER_PIT_STOPS.filter(
        (s) =>
          s.code !== snappedLandingZone?.code && !manualPitStops.some((m) => m.code === s.code)
      ),
    [snappedLandingZone, manualPitStops]
  );

  const manualPitStopCodes = useMemo(
    () => manualPitStops.map((s) => s.code),
    [manualPitStops]
  );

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
          fuelCalibration={activeFuelCalibration}
          onResetFuelCalibration={(id) => {
            setFuelCalStore((prev) => resetAircraftFuelCalibration(prev, id));
          }}
          onChange={(updated) => {
            setAircraft(updated);
            setFuelRemainingGal(updated.mainTankGal + updated.auxTankGal);
            lowFuelAlertedRef.current = false;
            criticalFuelAlertedRef.current = false;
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
          routeMiles={plannedRoute.totalMiles}
          safeRangeMiles={fuelCalc.safeRangeMiles}
          pitStopCount={plannedRoute.selectedPitStops.length}
          onUpdateWeather={setWeather}
          onLaunchTravelMode={handleLaunchTravelMode}
          onClose={() => setShowPreflight(false)}
        />
      )}

      {showEmergencyModal && (
        <EmergencyDivertModal
          aircraft={aircraft}
          isSimulating={isSimulating}
          nearestSafe={nearestSafeForCraft}
          emergencyDirectionsEnabled={emergencyDirectionsEnabled}
          onRedirectOnly={handleExecuteRedirectOnly}
          onConfirmBeacon={handleExecuteConfirmedBeacon}
          onClose={() => setShowEmergencyModal(false)}
        />
      )}

      {fuelCalPrompt && (
        <FuelCalibrationModal
          aircraft={aircraft}
          wasSimFlight={fuelCalPrompt.wasSimFlight}
          startFuelGal={fuelCalPrompt.startFuelGal}
          estimatedEndFuelGal={fuelCalPrompt.estimatedEndFuelGal}
          distanceFlownMiles={fuelCalPrompt.distanceFlownMiles}
          currentCalibration={activeFuelCalibration}
          onSaveActualFuel={handleSaveFuelCalibration}
          onSkip={() => setFuelCalPrompt(null)}
        />
      )}

      {windowMode !== 'pip' && (
        <DashCluster
          aircraftName={aircraft.name}
          aircraftCategory={aircraft.category}
          flightMode={flightMode}
          isSimulating={isSimulating}
          telemetry={telemetry}
          windowMode={windowMode}
          theme={theme}
          proLayer={proLayer}
          beginnerEasyLabels={beginnerEasyLabels}
          showGlideRing={showGlideRing}
          autoSnapLanding={autoSnapLanding}
          autoDivertLowFuel={autoDivertLowFuel}
          avoidControlledAirspace={effectiveAvoidControlled}
          emergencyDirectionsEnabled={emergencyDirectionsEnabled}
          audioAlertsEnabled={audioAlertsEnabled}
          onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
          onTogglePro={() => setProLayer((p) => !p)}
          onToggleBeginnerLabels={() => setBeginnerEasyLabels((v) => !v)}
          onToggleGlideRing={() => setShowGlideRing((v) => !v)}
          onToggleAutoSnapLanding={() => setAutoSnapLanding((v) => !v)}
          onToggleAutoDivertLowFuel={() => setAutoDivertLowFuel((v) => !v)}
          onToggleAvoidControlledAirspace={() => setAvoidControlledAirspace((v) => !v)}
          onToggleEmergencyDirections={() => setEmergencyDirectionsEnabled((v) => !v)}
          onToggleAudioAlerts={() => setAudioAlertsEnabled((v) => !v)}
          onWindowModeChange={setWindowMode}
          onOpenHangar={() => setShowHangar(true)}
          onOpenPreflight={() => setShowPreflight(true)}
          onOpenGuide={() => setShowGuide(true)}
          onEndTrip={handleEndTrip}
          onToggleSimulate={handleToggleSimulate}
          onEmergencyDivert={handleOpenEmergencyModal}
          onTapRefueled={handleTapRefueled}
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
            avoidControlledAirspace={effectiveAvoidControlled}
            emergencyDirectionsEnabled={emergencyDirectionsEnabled}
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
            routeWaypoints={displayedRouteWaypoints}
            manualPitStopCodes={manualPitStopCodes}
            divertTarget={divertTarget}
            pins={pins}
            liveAirspaceGeoJson={liveAirspace}
            mapToast={mapToast}
            onDismissToast={dismissMapToast}
            onMapClickSetDestination={handleSetDestinationPin}
            onSelectAirportDirect={handleSelectAirportDirect}
            onToggleManualPitStop={handleToggleManualPitStop}
            onSubmitPilotReport={handleSubmitPilotReport}
            onCycleSimSpeed={handleCycleSimSpeed}
            onToggleSimulate={handleToggleSimulate}
            onEmergencyDivert={handleOpenEmergencyModal}
            onCancelDivert={handleCancelDivert}
            onEndTrip={handleEndTrip}
          />

          {windowMode === 'pip' && (
            <div className="absolute top-3 left-3 z-20">
              <DashCluster
                aircraftName={aircraft.name}
                aircraftCategory={aircraft.category}
                flightMode={flightMode}
                isSimulating={isSimulating}
                telemetry={telemetry}
                windowMode="pip"
                theme={theme}
                proLayer={proLayer}
                beginnerEasyLabels={beginnerEasyLabels}
                showGlideRing={showGlideRing}
                autoSnapLanding={autoSnapLanding}
                autoDivertLowFuel={autoDivertLowFuel}
                avoidControlledAirspace={effectiveAvoidControlled}
                emergencyDirectionsEnabled={emergencyDirectionsEnabled}
                audioAlertsEnabled={audioAlertsEnabled}
                onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
                onTogglePro={() => setProLayer((p) => !p)}
                onToggleBeginnerLabels={() => setBeginnerEasyLabels((v) => !v)}
                onToggleGlideRing={() => setShowGlideRing((v) => !v)}
                onToggleAutoSnapLanding={() => setAutoSnapLanding((v) => !v)}
                onToggleAutoDivertLowFuel={() => setAutoDivertLowFuel((v) => !v)}
                onToggleAvoidControlledAirspace={() => setAvoidControlledAirspace((v) => !v)}
                onToggleEmergencyDirections={() => setEmergencyDirectionsEnabled((v) => !v)}
                onToggleAudioAlerts={() => setAudioAlertsEnabled((v) => !v)}
                onWindowModeChange={setWindowMode}
                onOpenHangar={() => setShowHangar(true)}
                onOpenPreflight={() => setShowPreflight(true)}
                onOpenGuide={() => setShowGuide(true)}
                onEndTrip={handleEndTrip}
                onToggleSimulate={handleToggleSimulate}
                onEmergencyDivert={handleOpenEmergencyModal}
                onTapRefueled={handleTapRefueled}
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
                  placeholder="Search field (KAJR, KDZJ, PPG1...)"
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
                    {snappedLandingZone.landingFeeNote} · {snappedLandingZone.surface} (
                    {snappedLandingZone.runwayLengthFt} ft)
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
                <div className="font-bold text-base">{plannedRoute.totalMiles} MI</div>
              </div>
              <div className="text-right">
                <div className="opacity-70 text-[10px]">EST FLIGHT TIME</div>
                <div className="font-bold text-base">{plannedRoute.estimatedHours} HRS</div>
              </div>
            </div>

            {plannedRoute.avoidedHazards.length > 0 && (
              <div className="text-[11px] font-mono bg-[var(--bg-chassis)] p-2 rounded border border-[var(--border-bezel)]">
                <strong>ROUTED CLEAR OF:</strong> {plannedRoute.avoidedHazards.join(', ')}
              </div>
            )}

            {/* Fuel Pit Stops (Auto + Pilot-Added Optional Stops) */}
            <div className="space-y-1.5">
              <div className="font-display text-[11px] font-bold tracking-widest uppercase opacity-80 flex items-center gap-1">
                <Fuel className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                FUEL PIT STOPS ({plannedRoute.selectedPitStops.length})
              </div>

              {/* Quick Manual Pitstop Adder */}
              <div className="flex items-center gap-1">
                <select
                  value={pitStopSelectCode}
                  onChange={(e) => setPitStopSelectCode(e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] text-[11px] font-mono"
                >
                  <option value="">+ Add optional pitstop...</option>
                  {availablePitStopOptions.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!pitStopSelectCode}
                  onClick={() => {
                    const found = STARTER_PIT_STOPS.find((s) => s.code === pitStopSelectCode);
                    if (found) {
                      handleToggleManualPitStop(found);
                      setPitStopSelectCode('');
                    }
                  }}
                  className="px-2 py-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-[10px] font-bold uppercase cursor-pointer disabled:opacity-40 flex items-center gap-1"
                >
                  <PlusCircle className="w-3 h-3" />
                  ADD
                </button>
              </div>

              {plannedRoute.selectedPitStops.length === 0 ? (
                <div className="text-xs opacity-80">
                  Non-stop leg inside safe fuel range. Add an optional pitstop above or tap any
                  airport badge on the map.
                </div>
              ) : (
                plannedRoute.selectedPitStops.map((stop) => (
                  <div
                    key={stop.code}
                    className="p-2 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-1 font-bold">
                      <span className="flex items-center gap-1 min-w-0 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
                        <span className="truncate">
                          {stop.code} — {stop.name}
                        </span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono text-[11px]">{stop.legMiles} MI</span>
                        {stop.isManualPitStop && (
                          <button
                            type="button"
                            onClick={() => handleToggleManualPitStop(stop)}
                            title="Remove manual pitstop"
                            className="p-0.5 rounded hover:bg-black/15 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                      <span className="font-bold text-[var(--radar-green)]">
                        {stop.landingFeeNote}
                      </span>
                      <span
                        className={`px-1 rounded font-bold ${
                          stop.isManualPitStop
                            ? 'bg-[var(--tower-teal)] text-white'
                            : 'bg-black/15'
                        }`}
                      >
                        {stop.isManualPitStop ? 'MANUAL' : 'AUTO'}
                      </span>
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
                <span>
                  DIVERT ACTIVE → {divertTargetStop?.code ?? 'NEAREST LZ'} (121.5 GUARD)
                </span>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
