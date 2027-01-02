import { type FormEvent, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Fuel,
  MapPin,
  Navigation,
  Play,
  PlusCircle,
  Radio,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  DashCluster,
  type FlightMode,
  type TelemetryState,
  type WindowMode,
} from './components/DashCluster';
import { HudCubesOverlay } from './components/HudCubesOverlay';
import {
  FlightMap,
  type CommunityPin,
  type MapFocusRequest,
  type MapToastAlert,
  type PilotReportType,
  type SearchedDestinationTarget,
} from './components/FlightMap';
import type { PinModerationReason } from './components/PinReportModal';
import type { BugReportCategory } from './components/SupportAndDataModal';

// Code-split all modals into on-demand Vite chunks for faster initial mobile boot
const EmergencyDivertModal = lazy(() =>
  import('./components/EmergencyDivertModal').then((m) => ({ default: m.EmergencyDivertModal }))
);
const FuelCalibrationModal = lazy(() =>
  import('./components/FuelCalibrationModal').then((m) => ({ default: m.FuelCalibrationModal }))
);
const HangarModal = lazy(() =>
  import('./components/HangarModal').then((m) => ({ default: m.HangarModal }))
);
const LegalDisclaimerModal = lazy(() =>
  import('./components/LegalDisclaimerModal').then((m) => ({ default: m.LegalDisclaimerModal }))
);
const LogbookModal = lazy(() =>
  import('./components/LogbookModal').then((m) => ({ default: m.LogbookModal }))
);
const Part103GuideModal = lazy(() =>
  import('./components/Part103GuideModal').then((m) => ({ default: m.Part103GuideModal }))
);
const PersonalLzModal = lazy(() =>
  import('./components/PersonalLzModal').then((m) => ({ default: m.PersonalLzModal }))
);
const PinReportModal = lazy(() =>
  import('./components/PinReportModal').then((m) => ({ default: m.PinReportModal }))
);
const PreflightModal = lazy(() =>
  import('./components/PreflightModal').then((m) => ({ default: m.PreflightModal }))
);
const SupportAndDataModal = lazy(() =>
  import('./components/SupportAndDataModal').then((m) => ({ default: m.SupportAndDataModal }))
);
import {
  type AircraftProfile,
  type FuelCalibrationStore,
  STARTER_AIRCRAFT,
  deleteFleetProfile,
  getEffectiveCruiseKts,
  loadActiveAircraftFromFleet,
  loadFleetProfiles,
  recordFlightSpeedOnly,
  saveFleetProfile,
  setActiveAircraftId,
  type WeatherConditions,
  assessMountainWindHazard,
  calculateFuelAndRange,
  calculateGlideRadiusMiles,
  calculateWindCorrectedGroundspeed,
  getAircraftFuelCalibration,
  getDaylightStatus,
  getWindComponents,
  loadFuelCalibrationStore,
  recordFlightFuelCalibration,
  resetAircraftFuelCalibration,
} from './lib/flightPhysics';
import {
  createFlightLogEntry,
  loadFlightLogbook,
  saveFlightLogbook,
  type FlightLogEntry,
} from './lib/flightLogbook';
import { exportRouteToGpx } from './lib/gpxExport';
import {
  BACKCOUNTRY_PUBLIC_LZS,
  CROWDSOURCED_PUBLIC_LZS,
  STARTER_PIT_STOPS,
  type PitStop,
  bearingDegrees,
  type SafeRouteResult,
  computeSafeVfrRoute,
  detectAirspaceProximity,
  detectLiveTfrProximity,
  findNearestSafeLandingForCraft,
  haversineMiles,
  isLandingSpotSuitableForCraft,
  routeCrossesLiveTfrs,
  samplePolylineAtDistance,
  snapToSafestFreeLanding,
} from './lib/flightRouter';
import {
  type FeedVerificationStatus,
  fetchFaaAirportsInBounds,
  fetchLiveAirspaceAndTfrs,
  fetchLiveWeatherAndTerrain,
  fetchNearestLiveMetar,
  fetchLivePirepsAndAdvisories,
  type LiveMetarStation,
  type LivePirepReport,
  type LiveWeatherAdvisory,
  fetchNearbyAirportsNationwide,
  geocodePlaceDestination,
  parseDestinationCoordinates,
  searchFaaAirportsNationwide,
  formatMagneticVariation,
  trueToMagneticDeg,
} from './lib/liveFeeds';
import {
  type TermsAcceptanceRecord,
  addHiddenPinId,
  clearAllLocalFlapMapsData,
  formatCacheAgeLabel,
  getOrCreateDeviceId,
  loadHiddenPinIds,
  downloadCorridorVfrSectionalTiles,
  getCurrentFaaChartCycle,
  isOfflineVfrTilePackExpired,
  loadOfflineRouteCache,
  loadOfflineVfrTilePackMeta,
  loadTermsAcceptance,
  saveOfflineRouteCache,
  type OfflineVfrTilePackMeta,
  saveTermsAcceptance,
} from './lib/offlineCache';
import { loadPersonalLzs, savePersonalLzs } from './lib/personalLzs';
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
    title: 'Pilot Report: Open LZ (Permission Req)',
    notes:
      'Open field spotted — LANDOWNER PERMISSION & visual obstacle inspection required before non-emergency landing.',
  },
  traffic_hazard: {
    title: 'Pilot Report: Birds / Drone / Traffic',
    notes: 'Keep eyes outside — localized traffic or flock hazard reported.',
  },
};

export default function App() {
  const [termsRecord, setTermsRecord] = useState<TermsAcceptanceRecord | null>(() =>
    loadTermsAcceptance()
  );
  const acceptedLegal = Boolean(termsRecord);
  const [isOffline, setIsOffline] = useState<boolean>(
    () => typeof navigator !== 'undefined' && !navigator.onLine
  );
  const [theme, setTheme] = useState<'day' | 'night'>('day');
  const [windowMode, setWindowMode] = useState<WindowMode>('full');
  const [flightMode, setFlightMode] = useState<FlightMode>('planning');
  const [boardCollapsed, setBoardCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 1024
  );
  const [hudVisible, setHudVisible] = useState(true);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [searchSheetOpen, setSearchSheetOpen] = useState(false);
  const [searchedTarget, setSearchedTarget] = useState<SearchedDestinationTarget | null>(null);
  const [mapFocusRequest, setMapFocusRequest] = useState<MapFocusRequest | null>(null);
  const [boardSearchBusy, setBoardSearchBusy] = useState(false);
  const [pitstopSheetOpen, setPitstopSheetOpen] = useState(false);
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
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
  const [useMagneticHeading, setUseMagneticHeading] = useState<boolean>(
    () => localStorage.getItem('flapmaps_magnetic_hdg') !== '0'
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
  const [nightHighContrast, setNightHighContrast] = useState<boolean>(
    () => localStorage.getItem('flapmaps_night_hc') !== '0'
  );
  const [satelliteMap, setSatelliteMap] = useState<boolean>(false);
  const [includeBackcountryLzs, setIncludeBackcountryLzs] = useState<boolean>(
    () => localStorage.getItem('flapmaps_backcountry_lzs') === '1'
  );
  const [personalLzs, setPersonalLzs] = useState<PitStop[]>(() => loadPersonalLzs());
  const [gpsEnabled, setGpsEnabled] = useState<boolean>(
    () => localStorage.getItem('flapmaps_gps_enabled') !== '0'
  );
  const [gpsStatus, setGpsStatus] = useState<'live' | 'paused' | 'denied'>('paused');

  const [fleet, setFleet] = useState<AircraftProfile[]>(() =>
    loadFleetProfiles(STARTER_AIRCRAFT)
  );
  const [aircraft, setAircraft] = useState<AircraftProfile>(() =>
    loadActiveAircraftFromFleet(loadFleetProfiles(STARTER_AIRCRAFT))
  );
  const [hangarCreateMode, setHangarCreateMode] = useState(false);
  const [returnToPreflight, setReturnToPreflight] = useState(false);
  const [logbookEntries, setLogbookEntries] = useState<FlightLogEntry[]>(() =>
    loadFlightLogbook()
  );
  const [showLogbook, setShowLogbook] = useState(false);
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
  const [routeRevision, setRouteRevision] = useState<number>(0);

  // 5-second auto-dismissing Map Alert Toast
  const [mapToast, setMapToast] = useState<MapToastAlert | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastAlertKeyRef = useRef<Record<string, number>>({});
  const lowFuelAlertedRef = useRef(false);
  const criticalFuelAlertedRef = useRef(false);
  const lastPinDropMsRef = useRef<number>(0);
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
  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  // Modals
  const [showHangar, setShowHangar] = useState(false);
  const [showPreflight, setShowPreflight] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [showPersonalLzModal, setShowPersonalLzModal] = useState(false);
  const [reportingPin, setReportingPin] = useState<CommunityPin | null>(null);
  const [hiddenPinIds, setHiddenPinIds] = useState<string[]>(() => loadHiddenPinIds());
  const [fuelCalPrompt, setFuelCalPrompt] = useState<{
    wasSimFlight: boolean;
    departureCode: string;
    departureName: string;
    arrivalCode: string;
    arrivalName: string;
    visitedStops: string[];
    durationMinutes: number;
    startFuelGal: number;
    estimatedEndFuelGal: number;
    distanceFlownMiles: number;
  } | null>(null);

  // Track flight session for post-flight multi-flight fuel calibration
  const flightStartFuelRef = useRef<number>(fuelRemainingGal);
  const flightDistanceFlownRef = useRef<number>(0);
  const flightWasSimRef = useRef<boolean>(false);
  const flightStartTimeMsRef = useRef<number>(Date.now());
  const flightDepartureRef = useRef<{ code: string; name: string }>({
    code: 'KAJR',
    name: 'Habersham County',
  });

  const [liveAirspace, setLiveAirspace] = useState<GeoJSON.FeatureCollection | null>(null);
  const [liveTfrs, setLiveTfrs] = useState<GeoJSON.FeatureCollection | null>(null);
  const [nearestMetar, setNearestMetar] = useState<LiveMetarStation | null>(null);
  const [livePireps, setLivePireps] = useState<LivePirepReport[]>([]);
  const [liveAdvisories, setLiveAdvisories] = useState<LiveWeatherAdvisory[]>([]);
  const [gpsAccuracyFt, setGpsAccuracyFt] = useState<number | null>(null);
  const [vfrTilePack, setVfrTilePack] = useState<OfflineVfrTilePackMeta | null>(() => loadOfflineVfrTilePackMeta());
  const [tileDownloadProgress, setTileDownloadProgress] = useState<{ done: number; total: number } | null>(null);
  const [discoveredAirports, setDiscoveredAirports] = useState<PitStop[]>([]);
  const [remoteSearchAirports, setRemoteSearchAirports] = useState<PitStop[]>([]);
  const [feedStatus, setFeedStatus] = useState<FeedVerificationStatus>('UNVERIFIED_OFFLINE');
  const [feedStatusNote, setFeedStatusNote] = useState<string>(
    'Checking live FAA airspace & TFR feeds — do not treat map as all clear.'
  );
  const [weatherSourceLabel, setWeatherSourceLabel] = useState<string>('Starter preset');
  const [offlineCachedAtIso, setOfflineCachedAtIso] = useState<string | null>(
    () => loadOfflineRouteCache()?.cachedAtIso ?? null
  );
  const [dataFreshness, setDataFreshness] = useState<'FRESH' | 'AGING' | 'STALE'>('AGING');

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
    localStorage.setItem('flapmaps_magnetic_hdg', useMagneticHeading ? '1' : '0');
  }, [useMagneticHeading]);

  // Track browser online/offline transitions & restore cached offline corridor automatically
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => {
      setIsOffline(true);
      const cached = loadOfflineRouteCache();
      if (cached) {
        setOfflineCachedAtIso(cached.cachedAtIso);
        if (cached.airports.length > 0) setDiscoveredAirports(cached.airports);
        if (cached.airspaceGeoJson) setLiveAirspace(cached.airspaceGeoJson);
        if (cached.tfrGeoJson) setLiveTfrs(cached.tfrGeoJson);
        setWeather(cached.weather);
        setWeatherSourceLabel(`Offline Cache (${formatCacheAgeLabel(cached.cachedAtIso)})`);
        setFeedStatus('CACHED_OFFLINE');
        setFeedStatusNote('Offline mode — displaying cached corridor snapshot. Verify official FAA NOTAMs.');
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if (!navigator.onLine) {
      onOffline();
    }
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('flapmaps_audio', audioAlertsEnabled ? '1' : '0');
  }, [audioAlertsEnabled]);

  useEffect(() => {
    localStorage.setItem('flapmaps_easy_labels', beginnerEasyLabels ? '1' : '0');
  }, [beginnerEasyLabels]);

  useEffect(() => {
    localStorage.setItem('flapmaps_glide_ring', showGlideRing ? '1' : '0');
  }, [showGlideRing]);

  useEffect(() => {
    localStorage.setItem('flapmaps_night_hc', nightHighContrast ? '1' : '0');
  }, [nightHighContrast]);

  useEffect(() => {
    localStorage.setItem('flapmaps_gps_enabled', gpsEnabled ? '1' : '0');
  }, [gpsEnabled]);

  useEffect(() => {
    localStorage.setItem('flapmaps_backcountry_lzs', includeBackcountryLzs ? '1' : '0');
  }, [includeBackcountryLzs]);

  // Full Phone Hardware / Gesture Back-Button Navigation Guard:
  // Steps cleanly back through modals -> map sheets/menus -> mobile drawer -> travel mode -> main map,
  // and NEVER accidentally closes FlapMaps on a phone back swipe or tap!
  const backHandlerRef = useRef<() => void>(() => {});
  const lastRootBackToastMsRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const state = window.history.state as { flapmapsGuard?: boolean } | null;
    if (!state?.flapmapsGuard) {
      window.history.replaceState({ flapmapsBase: true }, '');
      window.history.pushState({ flapmapsGuard: true }, '');
    }

    const onPopState = () => {
      // Immediately re-arm the history guard so Back never exits the app
      window.history.pushState({ flapmapsGuard: true }, '');
      backHandlerRef.current();
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Keep device screen awake while actively flying in Travel Mode
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (flightMode !== 'travel') return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    let active = true;
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    const acquireLock = () => {
      if (!active || !nav.wakeLock || document.visibilityState !== 'visible') return;
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (!active) {
            sentinel.release().catch(() => {});
            return;
          }
          wakeLock = sentinel;
        })
        .catch(() => {});
    };
    acquireLock();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') acquireLock();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      wakeLock?.release().catch(() => {});
    };
  }, [flightMode]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Live GPS tracking — gated behind legal acceptance + explicit GPS toggle, throttled to ~1Hz for battery/heat safety
  const prevGpsPosRef = useRef<[number, number] | null>(null);
  const lastGpsCommitMsRef = useRef<number>(0);
  useEffect(() => {
    if (!acceptedLegal || !gpsEnabled || isSimulating || !navigator.geolocation) {
      if (gpsStatus !== 'denied' || !gpsEnabled) {
        setGpsStatus('paused');
      }
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsStatus('live');
        const nowMs = Date.now();
        if (nowMs - lastGpsCommitMsRef.current < 950) return;
        lastGpsCommitMsRef.current = nowMs;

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
        if (typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)) {
          setGpsAccuracyFt(Math.round(pos.coords.accuracy * 3.28084));
        }
        if (typeof pos.coords.speed === 'number' && pos.coords.speed > 1.5) {
          setLiveGpsSpeedMph(Math.round(pos.coords.speed * 2.23694));
        }
        if (typeof pos.coords.altitude === 'number') {
          const msl = Math.round(pos.coords.altitude * 3.28084);
          setLiveAltMslFt(msl);
          setLiveAltAglFt(Math.max(0, msl - weather.fieldElevationFt));
        }
      },
      (err) => {
        if (err.code === 1) {
          setGpsStatus('denied');
        }
      },
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [acceptedLegal, gpsEnabled, isSimulating, flightMode, weather.fieldElevationFt]);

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

  // Live Weather, Terrain Elevation under aircraft, Airspace/TFR verification, & Nationwide Airfield discovery
  const lastFeedFetchPosRef = useRef<[number, number] | null>(null);
  const lastFeedFetchMsRef = useRef<number>(0);
  const feedReqIdRef = useRef<number>(0);
  const feedVerifiedRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const lastViewportAirspacePosRef = useRef<[number, number] | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const runLiveFeedsFetch = useCallback(
    (lat: number, lon: number, force = false) => {
      if (isOffline) return;
      const nowMs = Date.now();
      const movedMi = lastFeedFetchPosRef.current
        ? haversineMiles(lastFeedFetchPosRef.current[0], lastFeedFetchPosRef.current[1], lat, lon)
        : Infinity;
      const minRetryMs = feedVerifiedRef.current ? 180000 : 20000;

      if (!force && movedMi < 15 && nowMs - lastFeedFetchMsRef.current < minRetryMs) {
        return;
      }

      lastFeedFetchPosRef.current = [lat, lon];
      lastFeedFetchMsRef.current = nowMs;
      const reqId = ++feedReqIdRef.current;

      fetchLiveWeatherAndTerrain(lat, lon).then((res) => {
        if (!isMountedRef.current || reqId !== feedReqIdRef.current || !res) return;
        setWeather(res.weather);
        setWeatherSourceLabel(
          `Live (${new Date(res.fetchedAtIso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })})`
        );
        setLiveAltMslFt(res.terrainElevationFt + liveAltAglFt);
      });

      fetchNearestLiveMetar(lat, lon).then((metar) => {
        if (!isMountedRef.current || reqId !== feedReqIdRef.current || !metar) return;
        setNearestMetar(metar);
      });

      fetchLivePirepsAndAdvisories(lat, lon).then((wxAdv) => {
        if (!isMountedRef.current || reqId !== feedReqIdRef.current || !wxAdv) return;
        setLivePireps(wxAdv.pireps);
        setLiveAdvisories(wxAdv.advisories);
      });

      fetchLiveAirspaceAndTfrs(lat, lon).then((res) => {
        if (!isMountedRef.current || reqId !== feedReqIdRef.current) return;
        if (res.airspace) setLiveAirspace(res.airspace);
        if (res.tfrs) setLiveTfrs(res.tfrs);
        feedVerifiedRef.current = res.status === 'VERIFIED_LIVE';
        setFeedStatus(res.status);
        setFeedStatusNote(res.statusNote);
        setDataFreshness(res.status === 'VERIFIED_LIVE' ? 'FRESH' : 'AGING');
      });

      fetchFaaAirportsInBounds(lat - 1.1, lon - 1.4, lat + 1.1, lon + 1.4).then((found) => {
        if (!isMountedRef.current || found.length === 0) return;
        setDiscoveredAirports((prev) => {
          const byCode = new Map<string, PitStop>();
          for (const s of [...prev, ...found]) {
            byCode.set(s.code, s);
          }
          return Array.from(byCode.values()).slice(-650);
        });
      });
    },
    [isOffline, liveAltAglFt]
  );

  useEffect(() => {
    if (isOffline) return;
    runLiveFeedsFetch(position[0], position[1], false);
  }, [position, isOffline, runLiveFeedsFetch]);

  // If startup airspace/TFR check failed or timed out, retry once automatically after 22s
  useEffect(() => {
    if (isOffline || feedStatus === 'VERIFIED_LIVE') return;
    const retryTimer = window.setTimeout(() => {
      runLiveFeedsFetch(position[0], position[1], true);
    }, 22000);
    return () => window.clearTimeout(retryTimer);
  }, [isOffline, feedStatus, position, runLiveFeedsFetch]);

  const handleRetryLiveFeeds = useCallback(() => {
    setFeedStatusNote('Re-checking live FAA airspace & TFR feeds...');
    runLiveFeedsFetch(position[0], position[1], true);
  }, [position, runLiveFeedsFetch]);

  // Stream official FAA public-use US airports + airspace whenever the pilot pans/zooms anywhere in the US
  const handleViewportBoundsChange = useCallback(
    (minLat: number, minLon: number, maxLat: number, maxLon: number, zoom: number) => {
      if (isOffline || zoom < 6.4) return;
      const centerLat = (minLat + maxLat) / 2;
      const centerLon = (minLon + maxLon) / 2;
      const prevAirPos = lastViewportAirspacePosRef.current ?? lastFeedFetchPosRef.current;
      const panDistMi = prevAirPos
        ? haversineMiles(prevAirPos[0], prevAirPos[1], centerLat, centerLon)
        : Infinity;
      if (panDistMi >= 45) {
        lastViewportAirspacePosRef.current = [centerLat, centerLon];
        fetchLiveAirspaceAndTfrs(centerLat, centerLon).then((res) => {
          if (!isMountedRef.current) return;
          if (res.airspace) setLiveAirspace(res.airspace);
          if (res.tfrs) setLiveTfrs(res.tfrs);
          if (res.status === 'VERIFIED_LIVE') {
            feedVerifiedRef.current = true;
            setFeedStatus(res.status);
            setFeedStatusNote(res.statusNote);
            setDataFreshness('FRESH');
          }
        });
      }
      fetchFaaAirportsInBounds(minLat, minLon, maxLat, maxLon).then((found) => {
        if (found.length === 0) return;
        setDiscoveredAirports((prev) => {
          const byCode = new Map<string, PitStop>();
          for (const s of prev) byCode.set(s.code, s);
          for (const s of found) byCode.set(s.code, s);
          const all = Array.from(byCode.values());
          // Keep RAM lean on mobile: prune farthest entries beyond 650 discovered US airports
          if (all.length <= 650) return all;
          const cLat = (minLat + maxLat) / 2;
          const cLon = (minLon + maxLon) / 2;
          return all
            .sort(
              (a, b) =>
                haversineMiles(cLat, cLon, a.lat, a.lon) - haversineMiles(cLat, cLon, b.lat, b.lon)
            )
            .slice(0, 650);
        });
      });
    },
    [isOffline]
  );

  // Live debounced nationwide FAA search when typing any US airport code or town in Departure Board
  useEffect(() => {
    const q = airportQuery.trim();
    if (q.length < 2 || isOffline) {
      setRemoteSearchAirports([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchFaaAirportsNationwide(q).then((found) => {
        if (!cancelled) setRemoteSearchAirports(found);
      });
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [airportQuery, isOffline]);

  // 4-Tier Nationwide Landing Pool:
  // 1. Personal Local LZs -> 2. Curated + Crowdsourced US Free LZs + Community LZ Pins -> 3. Opt-In Backcountry -> 4. Live FAA Public US Airports
  const mergedAirports = useMemo(() => {
    const byCode = new Map<string, PitStop>();
    for (const s of personalLzs) {
      byCode.set(s.code, s);
    }
    for (const s of STARTER_PIT_STOPS) {
      if (!byCode.has(s.code)) byCode.set(s.code, s);
    }
    for (const s of CROWDSOURCED_PUBLIC_LZS) {
      if (!byCode.has(s.code)) byCode.set(s.code, s);
    }
    // Elevate live community-reported "Good Open LZ" pins into routable crowdsourced spots
    let pinIdx = 1;
    for (const pin of pins) {
      if (pin.pin_type !== 'landing_field' || hiddenPinIds.includes(pin.id)) continue;
      const code = `CLZ${pinIdx++}`;
      if (!byCode.has(code)) {
        byCode.set(code, {
          code,
          name: `${pin.title} (Community LZ)`,
          lat: pin.lat,
          lon: pin.lon,
          fuelType: 'No fuel on field',
          ctafFreq: '122.900',
          elevationFt: weather.fieldElevationFt,
          runwayLengthFt: 900,
          surface: 'Open Field',
          suitableFor: ['part103', 'paramotor', 'helicopter'],
          isFreeLanding: true,
          landingFeeNote: 'COMMUNITY PIN — Verify Permission & Obstacles',
          ultralightFriendly: true,
          safetyScore: 6,
          dataSource: 'crowdsourced_public',
          notes: `${pin.notes} Always confirm landowner permission & inspect for wires/obstacles visually before landing.`,
        });
      }
    }
    if (includeBackcountryLzs) {
      for (const s of BACKCOUNTRY_PUBLIC_LZS) {
        if (!byCode.has(s.code)) byCode.set(s.code, s);
      }
    }
    const existingList = Array.from(byCode.values());
    for (const s of discoveredAirports) {
      if (byCode.has(s.code)) continue;
      const duplicateNearby = existingList.some(
        (cur) => haversineMiles(cur.lat, cur.lon, s.lat, s.lon) < 0.6
      );
      if (!duplicateNearby) {
        byCode.set(s.code, s);
      }
    }
    return Array.from(byCode.values());
  }, [personalLzs, includeBackcountryLzs, discoveredAirports, pins, hiddenPinIds, weather.fieldElevationFt]);

  const visiblePins = useMemo(
    () => pins.filter((p) => !hiddenPinIds.includes(p.id)),
    [pins, hiddenPinIds]
  );

  const offlineCacheLabel = useMemo(
    () => (offlineCachedAtIso ? formatCacheAgeLabel(offlineCachedAtIso) : null),
    [offlineCachedAtIso, clockNow]
  );

  const effectiveAvoidControlled =
    aircraft.category === 'part103' || aircraft.category === 'paramotor'
      ? true
      : avoidControlledAirspace;

  const activeFuelCalibration = useMemo(
    () => getAircraftFuelCalibration(fuelCalStore, aircraft.id),
    [fuelCalStore, aircraft.id]
  );

  // True course along active leg for E6B wind-triangle groundspeed calculation
  const referenceCourseTrueDeg = useMemo(() => {
    if (isSimulating && simActiveHeading !== null) return simActiveHeading;
    if (divertTarget) {
      return bearingDegrees(position[0], position[1], divertTarget[0], divertTarget[1]);
    }
    return bearingDegrees(position[0], position[1], destination[0], destination[1]);
  }, [isSimulating, simActiveHeading, divertTarget, position, destination]);

  const effectiveCruiseKts = useMemo(
    () => getEffectiveCruiseKts(aircraft, activeFuelCalibration),
    [aircraft, activeFuelCalibration]
  );

  const windTriangle = useMemo(
    () =>
      calculateWindCorrectedGroundspeed(
        effectiveCruiseKts,
        weather.windSpeedKts,
        weather.windDirectionDeg,
        referenceCourseTrueDeg
      ),
    [effectiveCruiseKts, weather.windSpeedKts, weather.windDirectionDeg, referenceCourseTrueDeg]
  );

  const windCorrectedGsMph = windTriangle.groundSpeedMph;
  const groundSpeedMph = isSimulating
    ? windCorrectedGsMph
    : (liveGpsSpeedMph ?? windCorrectedGsMph);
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

  // PERF: Cache planning route & NEVER recompute multi-pass tangent-arc routing during active flight ticks!
  const lastPlannedRouteRef = useRef<SafeRouteResult | null>(null);
  const plannedRoute = useMemo(() => {
    if (flightMode === 'travel' && lastPlannedRouteRef.current) {
      return lastPlannedRouteRef.current;
    }
    const next = computeSafeVfrRoute(
      position,
      destination,
      aircraft,
      fuelCalc.safeRangeMiles,
      true,
      effectiveAvoidControlled,
      manualPitStops,
      mergedAirports
    );
    lastPlannedRouteRef.current = next;
    return next;
  }, [
    flightMode,
    position,
    destination,
    aircraft,
    fuelCalc.safeRangeMiles,
    effectiveAvoidControlled,
    manualPitStops,
    mergedAirports,
  ]);

  const displayedRouteWaypoints = useMemo(() => {
    if (flightMode === 'travel' && activeRemainingWaypoints && activeRemainingWaypoints.length >= 2) {
      return activeRemainingWaypoints;
    }
    if (flightMode === 'travel' && lockedRouteWaypoints && lockedRouteWaypoints.length >= 2) {
      return lockedRouteWaypoints;
    }
    return plannedRoute.waypoints;
  }, [flightMode, activeRemainingWaypoints, lockedRouteWaypoints, plannedRoute.waypoints]);

  // Check whether the active/planned route crosses any live FAA TFR polygons
  const activeTfrHits = useMemo(
    () => routeCrossesLiveTfrs(displayedRouteWaypoints, liveTfrs, 1.0),
    [displayedRouteWaypoints, liveTfrs]
  );

  // Virtual fuel meter countdown during real GPS flight (non-simulator Travel Mode)
  const liveBurnGphRef = useRef<number>(fuelCalc.adjustedGph);
  liveBurnGphRef.current = fuelCalc.adjustedGph;
  useEffect(() => {
    if (flightMode !== 'travel' || isSimulating) return;
    const timer = window.setInterval(() => {
      const burnGal = (liveBurnGphRef.current / 3600) * 2;
      setFuelRemainingGal((gal) => Math.max(0, Number((gal - burnGal).toFixed(4))));
    }, 2000);
    return () => window.clearInterval(timer);
  }, [flightMode, isSimulating]);

  // Live Airspace & FAA TFR Proximity Monitor (5.5-second auto-dismissing map alert + Emergency Directions)
  useEffect(() => {
    if (flightMode !== 'travel' && !isSimulating) return;

    // Live FAA TFR polygons take highest safety priority!
    const tfrProx = detectLiveTfrProximity(position[0], position[1], liveTfrs, aircraft, 4.0);
    const prox =
      tfrProx ??
      detectAirspaceProximity(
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
  }, [position, aircraft, effectiveAvoidControlled, liveTfrs, flightMode, isSimulating, showTimedMapToast]);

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
      effectiveAvoidControlled,
      mergedAirports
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
    mergedAirports,
    showTimedMapToast,
  ]);

  // Smooth requestAnimationFrame Arc-Length Flight Simulator (Zero circling, zero clipping, zero ring lag!)
  const simWaypointsRef = useRef<[number, number][]>([]);
  const simDistTraveledRef = useRef<number>(0);
  const simSmoothedHeadingRef = useRef<number>(0);
  const simSpeedRef = useRef<number>(simSpeedMultiplier);
  const simAdjustedGphRef = useRef<number>(fuelCalc.adjustedGph);
  const simGroundSpeedMphRef = useRef<number>(windCorrectedGsMph);
  const fieldElevationRef = useRef<number>(weather.fieldElevationFt);

  simSpeedRef.current = simSpeedMultiplier;
  simAdjustedGphRef.current = fuelCalc.adjustedGph;
  simGroundSpeedMphRef.current = windCorrectedGsMph;
  fieldElevationRef.current = weather.fieldElevationFt;

  useEffect(() => {
    if (!isSimulating) {
      return;
    }

    // Lock the exact active polyline once when sim starts (or when divert/pitstop route updates)
    const activeWps: [number, number][] = divertTarget
      ? [position, divertTarget]
      : activeRemainingWaypoints && activeRemainingWaypoints.length >= 2
      ? activeRemainingWaypoints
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
    let lastCommitTs = lastTs;
    let pendingFuelBurn = 0;
    let altPhase = 0;

    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const milesStep =
        (Math.max(8, simGroundSpeedMphRef.current) / 3600) * dt * simSpeedRef.current;
      const fuelStep = (simAdjustedGphRef.current / 3600) * dt * simSpeedRef.current;

      simDistTraveledRef.current += milesStep;
      flightDistanceFlownRef.current += milesStep;
      pendingFuelBurn += fuelStep;

      const sample = samplePolylineAtDistance(simWaypointsRef.current, simDistTraveledRef.current);

      // Smooth shortest-angle turn interpolation (-180..+180) so icon never spins 360°
      const delta = ((sample.headingDeg - simSmoothedHeadingRef.current + 540) % 360) - 180;
      const smoothHdg =
        (simSmoothedHeadingRef.current + delta * Math.min(1, dt * 6.5) + 360) % 360;
      simSmoothedHeadingRef.current = smoothHdg;

      altPhase += dt * 1.4;

      // Pace React state commits to ~30fps (33ms) — buttery smooth with half the CPU/GPU heat
      if (sample.finished || now - lastCommitTs >= 33) {
        lastCommitTs = now;
        const burnChunk = pendingFuelBurn;
        pendingFuelBurn = 0;

        setPosition(sample.position);
        setSimActiveHeading(Math.round(smoothHdg));
        setActiveRemainingWaypoints(sample.remainingWaypoints);
        setActiveRemainingMiles(sample.remainingMiles);

        const gentleAltAgl = Math.round(1050 + Math.sin(altPhase) * 45);
        setLiveAltAglFt(gentleAltAgl);
        setLiveAltMslFt(fieldElevationRef.current + gentleAltAgl);
        setFuelRemainingGal((gal) => Math.max(0, Number((gal - burnChunk).toFixed(4))));
      }

      if (sample.finished) {
        setIsSimulating(false);
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isSimulating, divertTarget, routeRevision]);

  const daylight = useMemo(
    () =>
      getDaylightStatus(
        position[0],
        position[1],
        aircraft.has3miStrobe,
        clockNow,
        aircraft.category
      ),
    [position, aircraft.has3miStrobe, aircraft.category, clockNow]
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

  const headingDisplayDeg = useMagneticHeading
    ? trueToMagneticDeg(headingDeg, position[0], position[1])
    : headingDeg;
  const headingRefLabel: 'MAG' | 'TRUE' = useMagneticHeading ? 'MAG' : 'TRUE';
  const magneticVariationLabel = formatMagneticVariation(position[0], position[1]);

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
  const nearestSafeForCraft = useMemo(() => {
    const raw = findNearestSafeLandingForCraft(
      position[0],
      position[1],
      aircraft,
      effectiveAvoidControlled,
      mergedAirports
    );
    return {
      ...raw,
      headingDeg: useMagneticHeading
        ? trueToMagneticDeg(raw.headingDeg, position[0], position[1])
        : raw.headingDeg,
    };
  }, [position, aircraft, effectiveAvoidControlled, mergedAirports, useMagneticHeading]);

  const nextCueLabel = divertTarget
    ? `${divertReason === 'low_fuel' ? 'LOW FUEL DIVERT' : 'DIVERTING'} → ${divertTargetStop?.code ?? 'SAFE LZ'}`
    : manualPitStops.length > 0 && flightMode === 'travel'
    ? `PITSTOP → ${manualPitStops[0].code} → ${snappedLandingZone?.code ?? 'DEST'}`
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
    terrainElevationFt: weather.fieldElevationFt,
    glideRadiusMiles,
    headingDeg: headingDisplayDeg,
    headingRefLabel,
    magneticVariationLabel,
    windCorrectionAngleDeg: windTriangle.windCorrectionAngleDeg,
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
    nextPitStopName: nearestSafeForCraft.stop.name,
    nextPitStopDistMi: Math.round(nearestSafeForCraft.distanceMiles),
    nextPitStopFeeLabel:
      nearestSafeForCraft.stop.dataSource === 'personal_lz'
        ? 'PERSONAL LZ'
        : nearestSafeForCraft.stop.dataSource === 'backcountry_public'
        ? 'BACKCOUNTRY'
        : nearestSafeForCraft.stop.isFreeLanding
        ? 'FREE FIELD'
        : 'FBO FIELD',
    dataFreshness,
    feedStatus,
    feedStatusNote,
    isOffline,
    offlineCacheLabel,
    gpsStatus,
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
        effectiveAvoidControlled,
        42,
        mergedAirports
      );
      const targetCoords: [number, number] = [snap.lat, snap.lon];
      setSearchedTarget(null);
      setDestination(targetCoords);
      setSnappedLandingZone(snap.landingZone);

      const previewRoute = computeSafeVfrRoute(
        position,
        targetCoords,
        aircraft,
        fuelCalc.safeRangeMiles,
        true,
        effectiveAvoidControlled,
        manualPitStops,
        mergedAirports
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
      mergedAirports,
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
      setSearchedTarget(null);
      setDestination(coords);
      setSnappedLandingZone(stop);
      setAirportQuery('');
      setMapFocusRequest({ lat: stop.lat, lon: stop.lon, zoom: 11, nonce: Date.now() });
      // Remove from manual pitstops if it just became the final destination
      setManualPitStops((prev) => prev.filter((p) => p.code !== stop.code));

      const previewRoute = computeSafeVfrRoute(
        position,
        coords,
        aircraft,
        fuelCalc.safeRangeMiles,
        true,
        effectiveAvoidControlled,
        manualPitStops.filter((p) => p.code !== stop.code),
        mergedAirports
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


  // Universal Destination Search Resolver:
  // ALWAYS snaps any address, landmark, or raw GPS input to the nearest compatible airport or landing zone
  // (even when manual tap Auto-Snap is toggled OFF in Settings).
  const handleResolveSearchedDestination = useCallback(
    async (
      rawLat: number,
      rawLon: number,
      queryLabel: string,
      source: 'place' | 'gps',
      flyNow: boolean
    ) => {
      // 1. Fetch live FAA / OSM public airports around the searched coordinates so nationwide lookups always find real nearby fields
      let fetchedNearby: PitStop[] = [];
      if (!isOffline) {
        try {
          fetchedNearby = await fetchFaaAirportsInBounds(
            rawLat - 1.1,
            rawLon - 1.4,
            rawLat + 1.1,
            rawLon + 1.4
          );
          if (fetchedNearby.length === 0) {
            fetchedNearby = await fetchNearbyAirportsNationwide(rawLat, rawLon, 55);
          }
        } catch {
          fetchedNearby = [];
        }
      }

      // Merge newly discovered airports around the searched target into the pool & state
      const poolMap = new Map<string, PitStop>();
      for (const s of mergedAirports) poolMap.set(s.code, s);
      if (fetchedNearby.length > 0) {
        for (const s of fetchedNearby) {
          if (!poolMap.has(s.code)) poolMap.set(s.code, s);
        }
        setDiscoveredAirports((prev) => {
          const nextMap = new Map<string, PitStop>();
          for (const s of prev) nextMap.set(s.code, s);
          for (const s of fetchedNearby) {
            if (!nextMap.has(s.code)) nextMap.set(s.code, s);
          }
          return Array.from(nextMap.values()).slice(-650);
        });
      }
      const combinedPool = Array.from(poolMap.values());

      // 2. Force-snap to nearest safe airport or landing spot regardless of autoSnapLanding setting
      const forcedSnap = snapToSafestFreeLanding(
        rawLat,
        rawLon,
        aircraft,
        true, // Always force landing-spot snap for GPS/address search
        effectiveAvoidControlled,
        75,
        combinedPool
      );

      let chosenStop: PitStop | null = forcedSnap.snapped ? forcedSnap.landingZone : null;
      if (!chosenStop) {
        const nearestFallback = findNearestSafeLandingForCraft(
          rawLat,
          rawLon,
          aircraft,
          effectiveAvoidControlled,
          combinedPool
        );
        chosenStop = nearestFallback.stop;
      }

      const targetCoords: [number, number] = [chosenStop.lat, chosenStop.lon];
      const offsetMiles = Number(
        haversineMiles(rawLat, rawLon, chosenStop.lat, chosenStop.lon).toFixed(1)
      );

      setDivertTarget(null);
      setDivertTargetStop(null);
      setDivertReason(null);
      setDestination(targetCoords);
      setSnappedLandingZone(chosenStop);
      setAirportQuery('');
      const cleanedManualStops = manualPitStops.filter((p) => p.code !== chosenStop.code);
      setManualPitStops(cleanedManualStops);
      setSearchedTarget({
        queryLabel,
        searchedLat: rawLat,
        searchedLon: rawLon,
        snappedStop: chosenStop,
        offsetMiles,
        source,
      });

      const computedRoute = computeSafeVfrRoute(
        position,
        targetCoords,
        aircraft,
        fuelCalc.safeRangeMiles,
        true,
        effectiveAvoidControlled,
        cleanedManualStops,
        combinedPool
      );

      if (flightMode === 'travel' || flyNow) {
        const snapshotWps =
          computedRoute.waypoints.length >= 2 ? computedRoute.waypoints : [position, targetCoords];
        setLockedRouteWaypoints(snapshotWps);
        setActiveRemainingWaypoints(snapshotWps);
        setActiveRemainingMiles(computedRoute.totalMiles);
        setRouteRevision((r) => r + 1);

        if (flightMode !== 'travel') {
          flightStartFuelRef.current = fuelRemainingGal;
          flightDistanceFlownRef.current = 0;
          flightWasSimRef.current = false;
          flightStartTimeMsRef.current = Date.now();
          const startClosest =
            nearestSafeForCraft.distanceMiles <= 3.0 ? nearestSafeForCraft.stop : null;
          flightDepartureRef.current = startClosest
            ? { code: startClosest.code, name: startClosest.name }
            : { code: 'GPS', name: `${position[0].toFixed(2)}, ${position[1].toFixed(2)}` };
          setShowPreflight(false);
          setFlightMode('travel');
          setWindowMode('full');
        }
      } else {
        setLockedRouteWaypoints(null);
        setActiveRemainingWaypoints(null);
        setActiveRemainingMiles(null);
        setMapFocusRequest({
          lat: chosenStop.lat,
          lon: chosenStop.lon,
          zoom: offsetMiles > 15 ? 9 : 11,
          nonce: Date.now(),
        });
      }

      const rawHdg = bearingDegrees(position[0], position[1], chosenStop.lat, chosenStop.lon);
      const dispHdg = useMagneticHeading
        ? trueToMagneticDeg(rawHdg, position[0], position[1])
        : rawHdg;
      const offsetNote =
        offsetMiles >= 0.2
          ? `Nearest LZ (${offsetMiles} mi from "${queryLabel}")`
          : `Matched "${queryLabel}"`;
      const avoidedLine =
        computedRoute.avoidedHazards.length > 0
          ? `Routed clear of: ${computedRoute.avoidedHazards.join(', ')}`
          : `${computedRoute.totalMiles} MI · ${computedRoute.estimatedHours} HRS · CTAF ${chosenStop.ctafFreq}`;

      showTimedMapToast(
        {
          severity: 'info',
          badge:
            flyNow || flightMode === 'travel'
              ? `FLYING TO NEAREST LZ · HDG ${dispHdg.toString().padStart(3, '0')}°`
              : chosenStop.isFreeLanding
              ? 'SNAPPED TO NEAREST FREE LZ'
              : 'SNAPPED TO NEAREST AIRPORT',
          title: `${chosenStop.code} — ${chosenStop.name}`,
          subtitle: `${offsetNote} · ${chosenStop.surface} (${chosenStop.runwayLengthFt} ft)`,
          vehicleLine: avoidedLine,
        },
        flyNow || flightMode === 'travel'
          ? `Flying to nearest landing spot ${chosenStop.name}, ${Math.round(
              computedRoute.totalMiles
            )} miles, heading ${dispHdg} degrees.`
          : undefined,
        5500
      );
    },
    [
      isOffline,
      mergedAirports,
      aircraft,
      effectiveAvoidControlled,
      manualPitStops,
      position,
      fuelCalc.safeRangeMiles,
      flightMode,
      fuelRemainingGal,
      nearestSafeForCraft,
      useMagneticHeading,
      showTimedMapToast,
    ]
  );

  // Direct airport selection from Map Search with optional immediate FLY TO launch
  const handleSearchSelectAirport = useCallback(
    (stop: PitStop, flyNow: boolean) => {
      const targetCoords: [number, number] = [stop.lat, stop.lon];
      setDivertTarget(null);
      setDivertTargetStop(null);
      setDivertReason(null);
      setDestination(targetCoords);
      setSnappedLandingZone(stop);
      setAirportQuery('');
      const cleanedManualStops = manualPitStops.filter((p) => p.code !== stop.code);
      setManualPitStops(cleanedManualStops);
      setSearchedTarget({
        queryLabel: `${stop.code} — ${stop.name}`,
        searchedLat: stop.lat,
        searchedLon: stop.lon,
        snappedStop: stop,
        offsetMiles: 0,
        source: 'airport',
      });

      const computedRoute = computeSafeVfrRoute(
        position,
        targetCoords,
        aircraft,
        fuelCalc.safeRangeMiles,
        true,
        effectiveAvoidControlled,
        cleanedManualStops,
        mergedAirports
      );

      if (flightMode === 'travel' || flyNow) {
        const snapshotWps =
          computedRoute.waypoints.length >= 2 ? computedRoute.waypoints : [position, targetCoords];
        setLockedRouteWaypoints(snapshotWps);
        setActiveRemainingWaypoints(snapshotWps);
        setActiveRemainingMiles(computedRoute.totalMiles);
        setRouteRevision((r) => r + 1);

        if (flightMode !== 'travel') {
          flightStartFuelRef.current = fuelRemainingGal;
          flightDistanceFlownRef.current = 0;
          flightWasSimRef.current = false;
          flightStartTimeMsRef.current = Date.now();
          const startClosest =
            nearestSafeForCraft.distanceMiles <= 3.0 ? nearestSafeForCraft.stop : null;
          flightDepartureRef.current = startClosest
            ? { code: startClosest.code, name: startClosest.name }
            : { code: 'GPS', name: `${position[0].toFixed(2)}, ${position[1].toFixed(2)}` };
          setShowPreflight(false);
          setFlightMode('travel');
          setWindowMode('full');
        }
      } else {
        setLockedRouteWaypoints(null);
        setActiveRemainingWaypoints(null);
        setActiveRemainingMiles(null);
        setMapFocusRequest({
          lat: stop.lat,
          lon: stop.lon,
          zoom: 11,
          nonce: Date.now(),
        });
      }

      const rawHdg = bearingDegrees(position[0], position[1], stop.lat, stop.lon);
      const dispHdg = useMagneticHeading
        ? trueToMagneticDeg(rawHdg, position[0], position[1])
        : rawHdg;
      const fits = isLandingSpotSuitableForCraft(stop, aircraft);
      showTimedMapToast(
        {
          severity: fits ? 'info' : 'caution',
          badge:
            flyNow || flightMode === 'travel'
              ? `FLYING TO ${stop.code} · HDG ${dispHdg.toString().padStart(3, '0')}°`
              : stop.isFreeLanding
              ? 'FREE DESTINATION SET'
              : 'DESTINATION SET',
          title: `${stop.code} — ${stop.name}`,
          subtitle: `${computedRoute.totalMiles} MI · ${stop.surface} (${stop.runwayLengthFt} ft) · CTAF ${stop.ctafFreq}`,
          vehicleLine:
            computedRoute.avoidedHazards.length > 0
              ? `Routed clear of: ${computedRoute.avoidedHazards.join(', ')}`
              : stop.landingFeeNote,
          emergencyDirections: !fits
            ? `Verify runway length and traffic rules before flying a ${aircraft.name.split('(')[0].trim()} into ${stop.code}.`
            : undefined,
        },
        flyNow || flightMode === 'travel'
          ? `Flying to ${stop.name}, ${Math.round(computedRoute.totalMiles)} miles, heading ${dispHdg} degrees.`
          : undefined,
        5000
      );
    },
    [
      manualPitStops,
      position,
      aircraft,
      fuelCalc.safeRangeMiles,
      effectiveAvoidControlled,
      mergedAirports,
      flightMode,
      fuelRemainingGal,
      nearestSafeForCraft,
      useMagneticHeading,
      showTimedMapToast,
    ]
  );

  // Submit handler for Departure Board search (supports airports, cities, addresses, or raw GPS)
  const handleBoardDestinationSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      const q = airportQuery.trim();
      if (q.length < 2) return;

      const directGps = parseDestinationCoordinates(q);
      if (directGps) {
        setBoardSearchBusy(true);
        try {
          await handleResolveSearchedDestination(
            directGps.lat,
            directGps.lon,
            directGps.label,
            'gps',
            false
          );
        } finally {
          setBoardSearchBusy(false);
        }
        return;
      }

      // Exact airport code match takes priority
      const exactCode = [...mergedAirports, ...remoteSearchAirports].find(
        (s) => s.code.toLowerCase() === q.toLowerCase()
      );
      if (exactCode) {
        handleSearchSelectAirport(exactCode, false);
        return;
      }

      // Otherwise geocode city/address/landmark and snap to nearest airport/LZ
      if (!isOffline) {
        setBoardSearchBusy(true);
        try {
          const places = await geocodePlaceDestination(q, position[0], position[1], true);
          if (places.length > 0) {
            await handleResolveSearchedDestination(
              places[0].lat,
              places[0].lon,
              places[0].label,
              'place',
              false
            );
            return;
          }
        } finally {
          setBoardSearchBusy(false);
        }
      }

      // Fallback to first matching local/FAA airport if geocoding returned nothing
      const fallbackStop = [...mergedAirports, ...remoteSearchAirports].find(
        (s) =>
          s.code.toLowerCase().includes(q.toLowerCase()) ||
          s.name.toLowerCase().includes(q.toLowerCase())
      );
      if (fallbackStop) {
        handleSearchSelectAirport(fallbackStop, false);
      } else {
        showTimedMapToast(
          {
            severity: 'caution',
            badge: 'DESTINATION NOT FOUND',
            title: `No match for "${q}"`,
            subtitle: 'Try a city/state, street address, ICAO code, or GPS coordinates.',
            vehicleLine: 'All searched places snap to the nearest airport or landing location.',
          },
          undefined,
          4000
        );
      }
    },
    [
      airportQuery,
      mergedAirports,
      remoteSearchAirports,
      isOffline,
      position,
      handleResolveSearchedDestination,
      handleSearchSelectAirport,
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

  // In-Flight Pitstop Action 1: Insert pitstop onto active route (Current Position -> Pitstop -> Destination)
  const handleAddInFlightPitStop = useCallback(
    (stop: PitStop) => {
      const updatedStops = manualPitStops.some((p) => p.code === stop.code)
        ? manualPitStops
        : [...manualPitStops, stop];
      setManualPitStops(updatedStops);
      setDivertTarget(null);
      setDivertTargetStop(null);
      setDivertReason(null);

      const newRoute = computeSafeVfrRoute(
        position,
        destination,
        aircraft,
        fuelCalc.safeRangeMiles,
        true,
        effectiveAvoidControlled,
        updatedStops,
        mergedAirports
      );
      setLockedRouteWaypoints(newRoute.waypoints);
      setActiveRemainingWaypoints(newRoute.waypoints);
      setActiveRemainingMiles(newRoute.totalMiles);
      setRouteRevision((r) => r + 1);

      const distToStop = haversineMiles(position[0], position[1], stop.lat, stop.lon).toFixed(1);
      showTimedMapToast(
        {
          severity: 'info',
          badge: 'PITSTOP ADDED TO ROUTE',
          title: `Via ${stop.code} (${distToStop} MI) → ${snappedLandingZone?.code ?? 'DEST'}`,
          subtitle: `${stop.name} · Fuel: ${stop.fuelType} · CTAF ${stop.ctafFreq}`,
          vehicleLine: `Updated total route: ${newRoute.totalMiles} MI · Non-emergency stop (no beacon sent).`,
        },
        `Pitstop added at ${stop.name}, ${Math.round(Number(distToStop))} miles ahead.`,
        5000
      );
    },
    [
      manualPitStops,
      position,
      destination,
      aircraft,
      fuelCalc.safeRangeMiles,
      effectiveAvoidControlled,
      snappedLandingZone,
      showTimedMapToast,
    ]
  );

  // In-Flight Pitstop Action 2: Redirect directly to pitstop as non-emergency destination
  const handleGoDirectToPitStop = useCallback(
    (stop: PitStop) => {
      const targetCoords: [number, number] = [stop.lat, stop.lon];
      setDivertTarget(null);
      setDivertTargetStop(null);
      setDivertReason(null);
      setManualPitStops([]);
      setDestination(targetCoords);
      setSnappedLandingZone(stop);

      const newRoute = computeSafeVfrRoute(
        position,
        targetCoords,
        aircraft,
        fuelCalc.safeRangeMiles,
        true,
        effectiveAvoidControlled,
        [],
        mergedAirports
      );
      setLockedRouteWaypoints(newRoute.waypoints);
      setActiveRemainingWaypoints(newRoute.waypoints);
      setActiveRemainingMiles(newRoute.totalMiles);
      setRouteRevision((r) => r + 1);

      const distMi = haversineMiles(position[0], position[1], stop.lat, stop.lon).toFixed(1);
      const rawHdg = bearingDegrees(position[0], position[1], stop.lat, stop.lon);
      const hdg = useMagneticHeading ? trueToMagneticDeg(rawHdg, position[0], position[1]) : rawHdg;
      showTimedMapToast(
        {
          severity: 'info',
          badge: 'DIRECT TO PITSTOP',
          title: `HDG ${hdg.toString().padStart(3, '0')}° → ${stop.code} (${distMi} MI)`,
          subtitle: `${stop.name} · Fuel: ${stop.fuelType} · CTAF ${stop.ctafFreq}`,
          vehicleLine: `${stop.landingFeeNote} · Non-emergency redirect (no beacon sent).`,
        },
        `Direct to pitstop ${stop.name}, heading ${hdg} degrees, ${Math.round(Number(distMi))} miles away.`,
        5000
      );
    },
    [
      position,
      aircraft,
      fuelCalc.safeRangeMiles,
      effectiveAvoidControlled,
      showTimedMapToast,
    ]
  );

  const handleSubmitPilotReport = useCallback(
    async (type: PilotReportType) => {
      const nowMs = Date.now();
      if (nowMs - lastPinDropMsRef.current < 10000) {
        showTimedMapToast(
          {
            severity: 'caution',
            badge: 'WAIT A MOMENT',
            title: 'Pin Cooldown Active',
            subtitle: 'Please wait 10 seconds between dropping Pilot Report Pins.',
            vehicleLine: 'Prevents accidental double-taps & map clutter.',
          },
          undefined,
          3000
        );
        return;
      }
      lastPinDropMsRef.current = nowMs;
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
    flightStartTimeMsRef.current = Date.now();
    const startClosest = nearestSafeForCraft.distanceMiles <= 3.0 ? nearestSafeForCraft.stop : null;
    flightDepartureRef.current = startClosest
      ? { code: startClosest.code, name: startClosest.name }
      : { code: 'GPS', name: `${position[0].toFixed(2)}, ${position[1].toFixed(2)}` };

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
    const elapsedMin = Math.max(1, (Date.now() - flightStartTimeMsRef.current) / 60000);
    const simEstMin =
      flown > 0 ? Math.max(1, (flown / Math.max(15, aircraft.cruiseSpeedKts * 1.15078)) * 60) : elapsedMin;
    const durationMinutes = wasSim ? simEstMin : elapsedMin;

    const endClosest = nearestSafeForCraft.distanceMiles <= 3.0 ? nearestSafeForCraft.stop : null;
    const arrivalCode =
      divertTargetStop?.code ??
      endClosest?.code ??
      snappedLandingZone?.code ??
      'GPS';
    const arrivalName =
      divertTargetStop?.name ??
      endClosest?.name ??
      snappedLandingZone?.name ??
      `${position[0].toFixed(2)}, ${position[1].toFixed(2)}`;
    const visitedStops = [
      flightDepartureRef.current.code,
      ...manualPitStops.map((s) => s.code),
      arrivalCode,
    ];

    setIsSimulating(false);
    setFlightMode('planning');
    setDivertTarget(null);
    setDivertTargetStop(null);
    setDivertReason(null);
    setLockedRouteWaypoints(null);
    setActiveRemainingWaypoints(null);
    setActiveRemainingMiles(null);
    setSimActiveHeading(null);

    // Prompt Post-Flight Logbook & Fuel Calibration if any meaningful distance was flown
    if (flown >= 0.3) {
      setFuelCalPrompt({
        wasSimFlight: wasSim,
        departureCode: flightDepartureRef.current.code,
        departureName: flightDepartureRef.current.name,
        arrivalCode,
        arrivalName,
        visitedStops,
        durationMinutes,
        startFuelGal: startFuel,
        estimatedEndFuelGal: fuelRemainingGal,
        distanceFlownMiles: flown,
      });
    }
  };

  const appendLogbookEntry = useCallback((entry: FlightLogEntry) => {
    setLogbookEntries((prev) => {
      const next = [entry, ...prev];
      saveFlightLogbook(next);
      return next;
    });
  }, []);

  const handleDeleteLogbookEntry = useCallback((id: string) => {
    setLogbookEntries((prev) => {
      const next = prev.filter((e) => e.id !== id);
      saveFlightLogbook(next);
      return next;
    });
  }, []);

  const handleAddManualLogEntry = useCallback(
    (params: {
      departureCode: string;
      arrivalCode: string;
      distanceMiles: number;
      durationMinutes: number;
      actualBurnGal: number | null;
      notes: string;
    }) => {
      const expectedBurn = Number(
        ((params.durationMinutes / 60) * aircraft.burnRateGph).toFixed(2)
      );
      const entry = createFlightLogEntry({
        aircraftId: aircraft.id,
        aircraftName: aircraft.name,
        wasSimFlight: false,
        departureCode: params.departureCode,
        departureName: params.departureCode,
        arrivalCode: params.arrivalCode,
        arrivalName: params.arrivalCode,
        visitedStops: [params.departureCode, params.arrivalCode],
        distanceMiles: params.distanceMiles,
        durationMinutes: params.durationMinutes,
        startFuelGal: aircraft.mainTankGal + aircraft.auxTankGal,
        estimatedBurnGal: expectedBurn,
        actualBurnGal: params.actualBurnGal,
        notes: params.notes,
      });
      appendLogbookEntry(entry);

      if (params.actualBurnGal && params.actualBurnGal > 0.02 && expectedBurn > 0.05) {
        const { store } = recordFlightFuelCalibration(
          fuelCalStore,
          aircraft.id,
          expectedBurn,
          params.actualBurnGal,
          {
            distanceMiles: params.distanceMiles,
            durationMinutes: params.durationMinutes,
            specCruiseKts: aircraft.cruiseSpeedKts,
          }
        );
        setFuelCalStore(store);
      } else if (params.distanceMiles >= 1.5 && params.durationMinutes >= 4) {
        const { store } = recordFlightSpeedOnly(
          fuelCalStore,
          aircraft.id,
          params.distanceMiles,
          params.durationMinutes,
          aircraft.cruiseSpeedKts
        );
        setFuelCalStore(store);
      }
    },
    [aircraft, appendLogbookEntry, fuelCalStore]
  );

  const handleSaveFuelCalibration = (
    actualRemainingGal: number,
    notes: string,
    applyLearning: boolean
  ) => {
    if (!fuelCalPrompt) return;
    const expectedBurn = Math.max(0, fuelCalPrompt.startFuelGal - fuelCalPrompt.estimatedEndFuelGal);
    const actualBurn = Math.max(0, fuelCalPrompt.startFuelGal - actualRemainingGal);
    let learnedFactor: number | null = null;
    let learnedKts: number | undefined;

    if (applyLearning) {
      const { store, entry } = recordFlightFuelCalibration(
        fuelCalStore,
        aircraft.id,
        expectedBurn,
        actualBurn,
        {
          distanceMiles: fuelCalPrompt.distanceFlownMiles,
          durationMinutes: fuelCalPrompt.durationMinutes,
          specCruiseKts: aircraft.cruiseSpeedKts,
        }
      );
      setFuelCalStore(store);
      learnedFactor = entry.factor;
      learnedKts = entry.learnedCruiseKts;
    }
    setFuelRemainingGal(actualRemainingGal);

    const logEntry = createFlightLogEntry({
      aircraftId: aircraft.id,
      aircraftName: aircraft.name,
      wasSimFlight: fuelCalPrompt.wasSimFlight,
      departureCode: fuelCalPrompt.departureCode,
      departureName: fuelCalPrompt.departureName,
      arrivalCode: fuelCalPrompt.arrivalCode,
      arrivalName: fuelCalPrompt.arrivalName,
      visitedStops: fuelCalPrompt.visitedStops,
      distanceMiles: fuelCalPrompt.distanceFlownMiles,
      durationMinutes: fuelCalPrompt.durationMinutes,
      startFuelGal: fuelCalPrompt.startFuelGal,
      estimatedBurnGal: expectedBurn,
      actualBurnGal: actualBurn,
      notes,
    });
    appendLogbookEntry(logEntry);
    setFuelCalPrompt(null);

    showTimedMapToast(
      {
        severity: 'info',
        badge: applyLearning ? 'LOGGED & LEARNED' : 'SAVED TO LOGBOOK',
        title:
          learnedFactor !== null
            ? `${logEntry.departureCode} → ${logEntry.arrivalCode} · ${learnedFactor.toFixed(2)}x${
                learnedKts ? ` · ${Math.round(learnedKts)} KT` : ''
              }`
            : `${logEntry.departureCode} → ${logEntry.arrivalCode} (${logEntry.distanceMiles} MI)`,
        subtitle: `Saved to Pilot Logbook${logEntry.actualMpg ? ` (${logEntry.actualMpg} MPG actual)` : ''}.`,
        vehicleLine: applyLearning
          ? `Updated ${aircraft.name.split('(')[0].trim()}'s real-world fuel & speed curve.`
          : 'Aircraft learning curve left unchanged.',
      },
      undefined,
      4500
    );
  };

  const handleLogFlightWithoutCalibration = (notes: string, applySpeedLearning: boolean) => {
    if (!fuelCalPrompt) return;
    const expectedBurn = Math.max(0, fuelCalPrompt.startFuelGal - fuelCalPrompt.estimatedEndFuelGal);
    if (applySpeedLearning && fuelCalPrompt.distanceFlownMiles >= 1.5 && fuelCalPrompt.durationMinutes >= 4) {
      const { store } = recordFlightSpeedOnly(
        fuelCalStore,
        aircraft.id,
        fuelCalPrompt.distanceFlownMiles,
        fuelCalPrompt.durationMinutes,
        aircraft.cruiseSpeedKts
      );
      setFuelCalStore(store);
    }

    const logEntry = createFlightLogEntry({
      aircraftId: aircraft.id,
      aircraftName: aircraft.name,
      wasSimFlight: fuelCalPrompt.wasSimFlight,
      departureCode: fuelCalPrompt.departureCode,
      departureName: fuelCalPrompt.departureName,
      arrivalCode: fuelCalPrompt.arrivalCode,
      arrivalName: fuelCalPrompt.arrivalName,
      visitedStops: fuelCalPrompt.visitedStops,
      distanceMiles: fuelCalPrompt.distanceFlownMiles,
      durationMinutes: fuelCalPrompt.durationMinutes,
      startFuelGal: fuelCalPrompt.startFuelGal,
      estimatedBurnGal: expectedBurn,
      actualBurnGal: null,
      notes,
    });
    appendLogbookEntry(logEntry);
    setFuelCalPrompt(null);

    showTimedMapToast(
      {
        severity: 'info',
        badge: 'SAVED TO LOGBOOK',
        title: `${logEntry.departureCode} → ${logEntry.arrivalCode} (${logEntry.distanceMiles} MI)`,
        subtitle: applySpeedLearning
          ? 'Route logged & cruise speed updated for this aircraft.'
          : 'Open Settings → Pilot Logbook to view miles, visited places, & CSV export.',
        vehicleLine: 'Fuel burn calibration unchanged.',
      },
      undefined,
      4000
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
      manualPitStops,
      mergedAirports
    );
    setLockedRouteWaypoints(resumed.waypoints);
    setActiveRemainingWaypoints(resumed.waypoints);
    setActiveRemainingMiles(resumed.totalMiles);
    setRouteRevision((r) => r + 1);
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

  const handleAcceptTerms = useCallback(async (version: string) => {
    const record: TermsAcceptanceRecord = {
      version,
      acceptedAtIso: new Date().toISOString(),
      deviceId: getOrCreateDeviceId(),
    };
    saveTermsAcceptance(record);
    setTermsRecord(record);

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from('terms_acceptances').insert({
          device_id: record.deviceId,
          terms_version: record.version,
          accepted_at: record.acceptedAtIso,
          user_agent: navigator.userAgent.slice(0, 240),
        });
      } catch {
        // Table may not be initialized yet
      }
    }
  }, []);

  const handleCacheRouteOffline = useCallback(() => {
    const nowIso = new Date().toISOString();
    const ok = saveOfflineRouteCache({
      cachedAtIso: nowIso,
      aircraftId: aircraft.id,
      origin: position,
      destination,
      destinationStop: snappedLandingZone,
      waypoints: displayedRouteWaypoints,
      manualPitStops,
      airports: mergedAirports,
      weather,
      terrainElevationFt: weather.fieldElevationFt,
      airspaceGeoJson: liveAirspace,
      tfrGeoJson: liveTfrs,
    });
    if (ok) {
      setOfflineCachedAtIso(nowIso);
      showTimedMapToast(
        {
          severity: 'info',
          badge: 'SAVING OFFLINE PACK...',
          title: `${displayedRouteWaypoints.length} waypoints · ${mergedAirports.length} fields saved locally`,
          subtitle: isOffline
            ? 'Offline corridor metadata saved to localStorage.'
            : 'Downloading FAA VFR Sectional chart tiles for this corridor to on-device cache...',
          vehicleLine: 'Range tracker & route stay in localStorage; binary chart tiles save to Cache Storage.',
        },
        undefined,
        4500
      );

      if (!isOffline) {
        setTileDownloadProgress({ done: 0, total: 1 });
        downloadCorridorVfrSectionalTiles(displayedRouteWaypoints, (done, total) => {
          if (isMountedRef.current) setTileDownloadProgress({ done, total });
        }).then((meta) => {
          if (!isMountedRef.current) return;
          setTileDownloadProgress(null);
          if (meta) {
            setVfrTilePack(meta);
            const cycle = getCurrentFaaChartCycle();
            showTimedMapToast(
              {
                severity: 'ok',
                badge: 'OFFLINE VFR CHARTS READY',
                title: `${meta.tileCount} FAA Sectional tiles cached (~${meta.approxMb} MB)`,
                subtitle: `Cycle ${cycle.effectiveLabel} — valid ${cycle.daysRemaining}d (expires ${cycle.expiresLabel}).`,
                vehicleLine: 'Tap FAA VFR on map to view charts aloft even without cell signal.',
              },
              undefined,
              6000
            );
          }
        });
      }
    }
  }, [
    aircraft.id,
    position,
    destination,
    snappedLandingZone,
    displayedRouteWaypoints,
    manualPitStops,
    mergedAirports,
    weather,
    liveAirspace,
    liveTfrs,
    isOffline,
    showTimedMapToast,
  ]);

  const handleSubmitPinModeration = useCallback(
    async (pin: CommunityPin, reason: PinModerationReason, details: string) => {
      const updatedHidden = addHiddenPinId(pin.id);
      setHiddenPinIds(updatedHidden);
      setReportingPin(null);

      showTimedMapToast(
        {
          severity: 'info',
          badge: 'PIN HIDDEN & REPORTED',
          title: pin.title,
          subtitle: 'Removed from your map and flagged for moderation review.',
          vehicleLine: `Reason: ${reason.replace(/_/g, ' ')}`,
        },
        undefined,
        4500
      );

      if (isSupabaseConfigured && supabase) {
        try {
          await supabase.from('pin_reports').insert({
            pin_id: pin.id,
            pin_title: pin.title,
            reason,
            details,
            reporter_device_id: getOrCreateDeviceId(),
          });
        } catch {
          // Table may not be initialized yet
        }
      }
    },
    [showTimedMapToast]
  );

  const handleSubmitBugReport = useCallback(
    async (category: BugReportCategory, description: string) => {
      if (isSupabaseConfigured && supabase) {
        try {
          await supabase.from('bug_reports').insert({
            category,
            description,
            lat: position[0],
            lon: position[1],
            aircraft_name: aircraft.name,
            app_version: 'v13',
          });
        } catch {
          // Table may not be initialized yet
        }
      }
    },
    [position, aircraft.name]
  );

  const handleAddPersonalLz = useCallback(
    (lz: PitStop) => {
      setPersonalLzs((prev) => {
        const filtered = prev.filter((p) => p.code !== lz.code);
        const next = [lz, ...filtered];
        savePersonalLzs(next);
        return next;
      });
      showTimedMapToast(
        {
          severity: 'info',
          badge: 'PERSONAL LZ SAVED',
          title: `★ ${lz.code} — ${lz.name}`,
          subtitle: `${lz.surface} (${lz.runwayLengthFt} ft) · Stored locally on this device only.`,
          vehicleLine: 'Now available in Auto-Snap, In-Flight PITSTOP, & Emergency DIVERT.',
        },
        undefined,
        4500
      );
    },
    [showTimedMapToast]
  );

  const handleDeletePersonalLz = useCallback((code: string) => {
    setPersonalLzs((prev) => {
      const next = prev.filter((p) => p.code !== code);
      savePersonalLzs(next);
      return next;
    });
  }, []);

  const handleWipeLocalData = useCallback(() => {
    clearAllLocalFlapMapsData();
    setShowSupportModal(false);
    setHiddenPinIds([]);
    setPersonalLzs([]);
    setOfflineCachedAtIso(null);
    setFuelCalStore({});
    setLogbookEntries([]);
    setFleet([STARTER_AIRCRAFT[0]]);
    setAircraft(STARTER_AIRCRAFT[0]);
    setTermsRecord(null);
  }, []);

  const filteredAirports = useMemo(() => {
    const q = airportQuery.trim().toLowerCase();
    if (!q) return [];
    const byCode = new Map<string, PitStop>();
    for (const s of mergedAirports) {
      if (s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) {
        byCode.set(s.code, s);
      }
    }
    for (const s of remoteSearchAirports) {
      if (!byCode.has(s.code)) byCode.set(s.code, s);
    }
    return Array.from(byCode.values()).slice(0, 8);
  }, [airportQuery, mergedAirports, remoteSearchAirports]);

  const availablePitStopOptions = useMemo(
    () =>
      mergedAirports.filter(
        (s) =>
          s.code !== snappedLandingZone?.code && !manualPitStops.some((m) => m.code === s.code)
      ),
    [mergedAirports, snappedLandingZone, manualPitStops]
  );

  const manualPitStopCodes = useMemo(
    () => manualPitStops.map((s) => s.code),
    [manualPitStops]
  );

  const handleSelectActiveAircraft = useCallback((chosen: AircraftProfile) => {
    setActiveAircraftId(chosen.id);
    setAircraft(chosen);
    setFuelRemainingGal(chosen.mainTankGal + chosen.auxTankGal);
    lowFuelAlertedRef.current = false;
    criticalFuelAlertedRef.current = false;
    lastAlertKeyRef.current = {};
  }, []);

  const handleSaveFleetAircraft = useCallback(
    (updated: AircraftProfile) => {
      setFleet((prev) => saveFleetProfile(prev, updated));
      handleSelectActiveAircraft(updated);
      showTimedMapToast(
        {
          severity: 'info',
          badge: 'AIRCRAFT SAVED',
          title: updated.name,
          subtitle: `${updated.cruiseSpeedKts} KT · ${updated.burnRateGph} GPH · ${(
            updated.mainTankGal + updated.auxTankGal
          ).toFixed(1)} GAL tank`,
          vehicleLine: 'Saved to your fleet on this device.',
        },
        undefined,
        3200
      );
    },
    [handleSelectActiveAircraft, showTimedMapToast]
  );

  const handleDeleteFleetAircraft = useCallback(
    (aircraftId: string) => {
      setFleet((prev) => {
        const next = deleteFleetProfile(prev, aircraftId);
        if (aircraft.id === aircraftId && next[0]) {
          handleSelectActiveAircraft(next[0]);
        }
        return next;
      });
    },
    [aircraft.id, handleSelectActiveAircraft]
  );

  const handleCloseHangar = useCallback(() => {
    setShowHangar(false);
    setHangarCreateMode(false);
    if (returnToPreflight) {
      setReturnToPreflight(false);
      setShowPreflight(true);
    }
  }, [returnToPreflight]);

  // Stable memoized callbacks so React.memo(FlightMap) & DashCluster skip redundant re-renders
  const handleToggleSatelliteMap = useCallback(() => setSatelliteMap((v) => !v), []);
  const handleOpenPersonalLzs = useCallback(() => setShowPersonalLzModal(true), []);
  const handleOpenPreflight = useCallback(() => setShowPreflight(true), []);
  const handleToggleBoardCollapsed = useCallback(() => setBoardCollapsed((v) => !v), []);
  const handleClearSearchedTarget = useCallback(() => setSearchedTarget(null), []);
  const handleRequestReportPin = useCallback((pin: CommunityPin) => setReportingPin(pin), []);

  const handleExportRouteGpx = useCallback(() => {
    const destLabel = snappedLandingZone
      ? `${snappedLandingZone.code} ${snappedLandingZone.name}`
      : `${destination[0].toFixed(3)}, ${destination[1].toFixed(3)}`;
    exportRouteToGpx({
      aircraftName: aircraft.name,
      origin: position,
      destination,
      destinationLabel: destLabel,
      waypoints: plannedRoute.waypoints,
      pitStops: plannedRoute.selectedPitStops,
      totalMiles: plannedRoute.totalMiles,
    });
    showTimedMapToast(
      {
        severity: 'ok',
        badge: 'GPX 1.1 EXPORTED',
        title: `Saved VFR route to ${destLabel}`,
        subtitle: `${plannedRoute.totalMiles} MI · ${plannedRoute.selectedPitStops.length} pit stop(s)`,
      },
      undefined,
      4000
    );
  }, [
    aircraft.name,
    destination,
    plannedRoute.selectedPitStops,
    plannedRoute.totalMiles,
    plannedRoute.waypoints,
    position,
    showTimedMapToast,
    snappedLandingZone,
  ]);

  const handleShareFlightPlan = useCallback(async () => {
    const destLabel = snappedLandingZone
      ? `${snappedLandingZone.code} — ${snappedLandingZone.name}`
      : `${destination[0].toFixed(4)}, ${destination[1].toFixed(4)}`;
    const stopsTxt = plannedRoute.selectedPitStops.length
      ? `Pit stops: ${plannedRoute.selectedPitStops.map((s) => s.code).join(', ')}`
      : 'Direct (no fuel stops)';
    const summary = `FlapMaps VFR Plan (${aircraft.name})\nDest: ${destLabel}\nDistance: ${plannedRoute.totalMiles} MI (~${plannedRoute.estimatedHours} hrs)\n${stopsTxt}\nhttps://flapmaps.vercel.app`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `FlapMaps VFR Plan: ${destLabel}`, text: summary });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(summary);
      showTimedMapToast(
        {
          severity: 'ok',
          badge: 'PLAN COPIED',
          title: 'VFR flight plan copied to clipboard',
          subtitle: destLabel,
        },
        undefined,
        3500
      );
    } catch {
      // ignore clipboard restriction
    }
  }, [
    aircraft.name,
    destination,
    plannedRoute.estimatedHours,
    plannedRoute.selectedPitStops,
    plannedRoute.totalMiles,
    showTimedMapToast,
    snappedLandingZone,
  ]);

  const showSideBoard = windowMode === 'full' && flightMode === 'planning';

  // Keep back-button handler synced with the latest UI layer stack (no stale closures)
  backHandlerRef.current = () => {
    // 1. Close any open modal dialog first
    if (
      showHangar ||
      showPreflight ||
      showGuide ||
      showEmergencyModal ||
      showSupportModal ||
      showPersonalLzModal ||
      showLogbook ||
      Boolean(reportingPin) ||
      Boolean(fuelCalPrompt)
    ) {
      if (showHangar && returnToPreflight) {
        setShowHangar(false);
        setHangarCreateMode(false);
        setReturnToPreflight(false);
        setShowPreflight(true);
        return;
      }
      setShowHangar(false);
      setHangarCreateMode(false);
      setReturnToPreflight(false);
      setShowPreflight(false);
      setShowGuide(false);
      setShowEmergencyModal(false);
      setShowSupportModal(false);
      setShowPersonalLzModal(false);
      setShowLogbook(false);
      setReportingPin(null);
      setFuelCalPrompt(null);
      return;
    }

    // 2. Close any open floating menu, map sheet, search, or legend
    if (toolsOpen || searchSheetOpen || pitstopSheetOpen || reportSheetOpen || legendOpen) {
      setToolsOpen(false);
      setSearchSheetOpen(false);
      setPitstopSheetOpen(false);
      setReportSheetOpen(false);
      setLegendOpen(false);
      return;
    }

    // 3. Collapse the mobile Departure Board drawer back to the map
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 1024;
    if (showSideBoard && !boardCollapsed && isNarrow) {
      setBoardCollapsed(true);
      return;
    }

    // 4. Exit Travel Mode / Test Flight Sim back to the Planning Map (previous page)
    if (flightMode === 'travel') {
      handleEndTrip();
      return;
    }

    // 5. Return from PIP mode back to Full mode
    if (windowMode === 'pip') {
      setWindowMode('full');
      return;
    }

    // 6. Already on the main map: stay safely inside FlapMaps (don't exit on stray edge swipe)
    const now = Date.now();
    if (now - lastRootBackToastMsRef.current > 2800) {
      lastRootBackToastMsRef.current = now;
      showTimedMapToast(
        {
          severity: 'info',
          badge: 'MAIN MAP',
          title: 'Already on Home View',
          subtitle: 'Back stays inside FlapMaps so flight panning never exits the app.',
          vehicleLine: 'Use your phone Home button or App Switcher to leave.',
        },
        undefined,
        2400
      );
    }
  };

  return (
    <div className="h-[100dvh] w-screen flex flex-col flapmaps-safe-shell gap-1.5 overflow-hidden">
      {!isOnline && (
        <div className="px-2.5 py-1 rounded-lg bg-[#593b0d] border border-[#e5a922] text-[#fde3a3] font-mono text-[10px] font-bold text-center shrink-0">
          OFFLINE · LIVE TFR &amp; WEATHER PAUSED — USING CACHED CORRIDOR &amp; LOCAL GPS
        </div>
      )}
      <Suspense fallback={null}>
      {!acceptedLegal && <LegalDisclaimerModal onAccept={handleAcceptTerms} />}

      {showGuide && <Part103GuideModal onClose={() => setShowGuide(false)} />}

      {showHangar && (
        <HangarModal
          profile={aircraft}
          fleet={fleet}
          fuelCalStore={fuelCalStore}
          logbookCount={logbookEntries.length}
          initialCreateNew={hangarCreateMode}
          returnToPreflight={returnToPreflight}
          onOpenLogbook={() => {
            setReturnToPreflight(false);
            setShowLogbook(true);
          }}
          onResetFuelCalibration={(id) => {
            setFuelCalStore((prev) => resetAircraftFuelCalibration(prev, id));
          }}
          onDeleteAircraft={handleDeleteFleetAircraft}
          onChange={handleSaveFleetAircraft}
          onClose={handleCloseHangar}
        />
      )}

      {showLogbook && (
        <LogbookModal
          entries={logbookEntries}
          aircraft={aircraft}
          fleet={fleet}
          fuelCalStore={fuelCalStore}
          onDeleteEntry={handleDeleteLogbookEntry}
          onAddManualEntry={handleAddManualLogEntry}
          onClose={() => setShowLogbook(false)}
        />
      )}

      {showPreflight && (
        <PreflightModal
          profile={aircraft}
          fleet={fleet}
          fuelCalStore={fuelCalStore}
          weather={weather}
          position={position}
          routeMiles={plannedRoute.totalMiles}
          safeRangeMiles={fuelCalc.safeRangeMiles}
          pitStopCount={plannedRoute.selectedPitStops.length}
          feedStatus={feedStatus}
          weatherSourceLabel={weatherSourceLabel}
          nearestMetar={nearestMetar}
          livePireps={livePireps}
          liveAdvisories={liveAdvisories}
          vfrTilePack={vfrTilePack}
          gpsAccuracyFt={gpsAccuracyFt}
          activeTfrHits={activeTfrHits}
          isHeadwindExcessive={windTriangle.isHeadwindExcessive}
          windCorrectedGsMph={windCorrectedGsMph}
          onSelectAircraft={handleSelectActiveAircraft}
          onEditAircraftFromPreflight={() => {
            setShowPreflight(false);
            setHangarCreateMode(false);
            setReturnToPreflight(true);
            setShowHangar(true);
          }}
          onCreateAircraftFromPreflight={() => {
            setShowPreflight(false);
            setHangarCreateMode(true);
            setReturnToPreflight(true);
            setShowHangar(true);
          }}
          onUpdateWeather={setWeather}
          onLaunchTravelMode={handleLaunchTravelMode}
          onClose={() => setShowPreflight(false)}
        />
      )}

      {showEmergencyModal && (
        <EmergencyDivertModal
          aircraft={aircraft}
          isSimulating={isSimulating}
          useMagneticHeading={useMagneticHeading}
          glideRadiusMiles={glideRadiusMiles}
          nearestSafe={nearestSafeForCraft}
          emergencyDirectionsEnabled={emergencyDirectionsEnabled}
          satelliteMap={satelliteMap}
          onEnableSatelliteAndClose={() => {
            setSatelliteMap(true);
            setShowEmergencyModal(false);
            showTimedMapToast(
              {
                severity: 'caution',
                badge: 'SATELLITE VISUAL FIELD PICKER',
                title: 'Inspect Clear Fields Inside Your Green Glide Ring',
                subtitle: 'Look for flat, obstacle-free, wire-free surfaces aligned into the wind.',
                vehicleLine: 'Pilot eyes always override map imagery in an emergency.',
              },
              undefined,
              5500
            );
          }}
          onRedirectOnly={handleExecuteRedirectOnly}
          onConfirmBeacon={handleExecuteConfirmedBeacon}
          onClose={() => setShowEmergencyModal(false)}
        />
      )}

      {showPersonalLzModal && (
        <PersonalLzModal
          personalLzs={personalLzs}
          currentPosition={position}
          currentDestination={destination}
          onAddPersonalLz={handleAddPersonalLz}
          onDeletePersonalLz={handleDeletePersonalLz}
          onFlyToPersonalLz={handleSelectAirportDirect}
          onClose={() => setShowPersonalLzModal(false)}
        />
      )}

      {reportingPin && (
        <PinReportModal
          pin={reportingPin}
          onSubmitReport={handleSubmitPinModeration}
          onClose={() => setReportingPin(null)}
        />
      )}

      {showSupportModal && (
        <SupportAndDataModal
          position={position}
          aircraftName={aircraft.name}
          termsRecord={termsRecord}
          onSubmitBugReport={handleSubmitBugReport}
          onWipeLocalData={handleWipeLocalData}
          onClose={() => setShowSupportModal(false)}
        />
      )}

      {fuelCalPrompt && (
        <FuelCalibrationModal
          aircraft={aircraft}
          wasSimFlight={fuelCalPrompt.wasSimFlight}
          departureCode={fuelCalPrompt.departureCode}
          arrivalCode={fuelCalPrompt.arrivalCode}
          durationMinutes={fuelCalPrompt.durationMinutes}
          startFuelGal={fuelCalPrompt.startFuelGal}
          estimatedEndFuelGal={fuelCalPrompt.estimatedEndFuelGal}
          distanceFlownMiles={fuelCalPrompt.distanceFlownMiles}
          currentCalibration={activeFuelCalibration}
          onSaveActualFuel={handleSaveFuelCalibration}
          onLogWithoutCalibration={handleLogFlightWithoutCalibration}
          onDiscard={() => setFuelCalPrompt(null)}
        />
      )}
      </Suspense>

      {windowMode !== 'pip' && (
        <DashCluster
          aircraftName={aircraft.name}
          aircraftCategory={aircraft.category}
          flightMode={flightMode}
          isSimulating={isSimulating}
          telemetry={telemetry}
          windowMode={windowMode}
          theme={theme}
          nightHighContrast={nightHighContrast}
          satelliteMap={satelliteMap}
          hudVisible={hudVisible}
          toolsOpen={toolsOpen}
          includeBackcountryLzs={includeBackcountryLzs}
          personalLzCount={personalLzs.length}
          logbookCount={logbookEntries.length}
          gpsEnabled={gpsEnabled}
          proLayer={proLayer}
          beginnerEasyLabels={beginnerEasyLabels}
          showGlideRing={showGlideRing}
          autoSnapLanding={autoSnapLanding}
          autoDivertLowFuel={autoDivertLowFuel}
          avoidControlledAirspace={effectiveAvoidControlled}
          emergencyDirectionsEnabled={emergencyDirectionsEnabled}
          useMagneticHeading={useMagneticHeading}
          audioAlertsEnabled={audioAlertsEnabled}
          onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
          onToggleNightHighContrast={() => setNightHighContrast((v) => !v)}
          onToggleSatelliteMap={handleToggleSatelliteMap}
          onToggleHudVisible={() => setHudVisible((v) => !v)}
          onSetToolsOpen={setToolsOpen}
          onToggleBackcountryLzs={() => setIncludeBackcountryLzs((v) => !v)}
          onOpenPersonalLzs={handleOpenPersonalLzs}
          onOpenLogbook={() => setShowLogbook(true)}
          onToggleGps={() => setGpsEnabled((v) => !v)}
          onTogglePro={() => setProLayer((p) => !p)}
          onToggleBeginnerLabels={() => setBeginnerEasyLabels((v) => !v)}
          onToggleGlideRing={() => setShowGlideRing((v) => !v)}
          onToggleAutoSnapLanding={() => setAutoSnapLanding((v) => !v)}
          onToggleAutoDivertLowFuel={() => setAutoDivertLowFuel((v) => !v)}
          onToggleAvoidControlledAirspace={() => setAvoidControlledAirspace((v) => !v)}
          onToggleEmergencyDirections={() => setEmergencyDirectionsEnabled((v) => !v)}
          onToggleMagneticHeading={() => setUseMagneticHeading((v) => !v)}
          onToggleAudioAlerts={() => setAudioAlertsEnabled((v) => !v)}
          onCacheRouteOffline={handleCacheRouteOffline}
          onOpenSupportModal={() => setShowSupportModal(true)}
          onWindowModeChange={setWindowMode}
          onOpenHangar={() => {
            setHangarCreateMode(false);
            setReturnToPreflight(false);
            setShowHangar(true);
          }}
          onOpenPreflight={handleOpenPreflight}
          onOpenGuide={() => setShowGuide(true)}
          onEndTrip={handleEndTrip}
          onToggleSimulate={handleToggleSimulate}
          onEmergencyDivert={handleOpenEmergencyModal}
          onTapRefueled={handleTapRefueled}
        />
      )}

      <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row gap-2">
        <div className="flex-1 min-h-[160px] relative">
          <FlightMap
            theme={theme}
            nightHighContrast={nightHighContrast}
            satelliteMap={satelliteMap}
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
            airports={mergedAirports}
            position={position}
            destination={destination}
            snappedLandingZone={snappedLandingZone}
            headingDeg={headingDeg}
            headingDisplayDeg={headingDisplayDeg}
            useMagneticHeading={useMagneticHeading}
            nextCueLabel={nextCueLabel}
            distanceToDestMi={distanceToDestMi}
            safeRangeMiles={fuelCalc.safeRangeMiles}
            routeWaypoints={displayedRouteWaypoints}
            manualPitStopCodes={manualPitStopCodes}
            divertTarget={divertTarget}
            pins={visiblePins}
            liveAirspaceGeoJson={liveAirspace}
            liveTfrGeoJson={liveTfrs}
            offlineCacheLabel={offlineCacheLabel}
            isOffline={isOffline}
            feedStatus={feedStatus}
            feedStatusNote={feedStatusNote}
            onRetryLiveFeeds={handleRetryLiveFeeds}
            personalLzCount={personalLzs.length}
            boardCollapsed={boardCollapsed}
            plannedMiles={plannedRoute.totalMiles}
            legendOpen={legendOpen}
            searchSheetOpen={searchSheetOpen}
            pitstopSheetOpen={pitstopSheetOpen}
            reportSheetOpen={reportSheetOpen}
            searchedTarget={searchedTarget}
            mapFocusRequest={mapFocusRequest}
            mapToast={mapToast}
            onDismissToast={dismissMapToast}
            onMapClickSetDestination={handleSetDestinationPin}
            onSelectAirportDirect={handleSelectAirportDirect}
            onToggleManualPitStop={handleToggleManualPitStop}
            onAddInFlightPitStop={handleAddInFlightPitStop}
            onGoDirectToPitStop={handleGoDirectToPitStop}
            onSubmitPilotReport={handleSubmitPilotReport}
            onRequestReportPin={handleRequestReportPin}
            onToggleSatelliteMap={handleToggleSatelliteMap}
            onCycleSimSpeed={handleCycleSimSpeed}
            onToggleSimulate={handleToggleSimulate}
            onEmergencyDivert={handleOpenEmergencyModal}
            onCancelDivert={handleCancelDivert}
            onEndTrip={handleEndTrip}
            onOpenPersonalLzs={handleOpenPersonalLzs}
            onOpenPreflight={handleOpenPreflight}
            onToggleBoardCollapsed={handleToggleBoardCollapsed}
            onSetLegendOpen={setLegendOpen}
            onSetSearchSheetOpen={setSearchSheetOpen}
            onSetPitstopSheetOpen={setPitstopSheetOpen}
            onSetReportSheetOpen={setReportSheetOpen}
            onSearchSelectAirport={handleSearchSelectAirport}
            onSearchSelectCoordinates={handleResolveSearchedDestination}
            onClearSearchedTarget={handleClearSearchedTarget}
            onViewportBoundsChange={handleViewportBoundsChange}
          />

          {/* Integrated Translucent Telemetry Cubes Floating Along Left & Right Edges of the Map */}
          {windowMode !== 'pip' && (
            <HudCubesOverlay
              telemetry={telemetry}
              flightMode={flightMode}
              snappedLandingZone={snappedLandingZone}
              beginnerEasyLabels={beginnerEasyLabels}
              visible={hudVisible}
              onTapNearestLz={() => {
                if (flightMode === 'travel') {
                  setReportSheetOpen(false);
                  setPitstopSheetOpen((v) => !v);
                } else {
                  setBoardCollapsed(false);
                }
              }}
              onTapFuelCube={handleTapRefueled}
            />
          )}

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
                nightHighContrast={nightHighContrast}
                satelliteMap={satelliteMap}
                hudVisible={hudVisible}
                toolsOpen={toolsOpen}
                includeBackcountryLzs={includeBackcountryLzs}
                personalLzCount={personalLzs.length}
                logbookCount={logbookEntries.length}
                gpsEnabled={gpsEnabled}
                proLayer={proLayer}
                beginnerEasyLabels={beginnerEasyLabels}
                showGlideRing={showGlideRing}
                autoSnapLanding={autoSnapLanding}
                autoDivertLowFuel={autoDivertLowFuel}
                avoidControlledAirspace={effectiveAvoidControlled}
                emergencyDirectionsEnabled={emergencyDirectionsEnabled}
                useMagneticHeading={useMagneticHeading}
                audioAlertsEnabled={audioAlertsEnabled}
                onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
                onToggleNightHighContrast={() => setNightHighContrast((v) => !v)}
                onToggleSatelliteMap={handleToggleSatelliteMap}
                onToggleHudVisible={() => setHudVisible((v) => !v)}
                onSetToolsOpen={setToolsOpen}
                onToggleBackcountryLzs={() => setIncludeBackcountryLzs((v) => !v)}
                onOpenPersonalLzs={handleOpenPersonalLzs}
                onOpenLogbook={() => setShowLogbook(true)}
                onToggleGps={() => setGpsEnabled((v) => !v)}
                onTogglePro={() => setProLayer((p) => !p)}
                onToggleBeginnerLabels={() => setBeginnerEasyLabels((v) => !v)}
                onToggleGlideRing={() => setShowGlideRing((v) => !v)}
                onToggleAutoSnapLanding={() => setAutoSnapLanding((v) => !v)}
                onToggleAutoDivertLowFuel={() => setAutoDivertLowFuel((v) => !v)}
                onToggleAvoidControlledAirspace={() => setAvoidControlledAirspace((v) => !v)}
                onToggleEmergencyDirections={() => setEmergencyDirectionsEnabled((v) => !v)}
                onToggleMagneticHeading={() => setUseMagneticHeading((v) => !v)}
                onToggleAudioAlerts={() => setAudioAlertsEnabled((v) => !v)}
                onCacheRouteOffline={handleCacheRouteOffline}
                onOpenSupportModal={() => setShowSupportModal(true)}
                onWindowModeChange={setWindowMode}
                onOpenHangar={() => {
            setHangarCreateMode(false);
            setReturnToPreflight(false);
            setShowHangar(true);
          }}
                onOpenPreflight={handleOpenPreflight}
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

        {/* Right Side / Mobile Drawer Departure Board (Unclipped Sticky Header + Scrollable Body) */}
        {showSideBoard && !boardCollapsed && (
          <aside className="enamel-plate lg:w-76 rounded-xl flex flex-col max-h-[44dvh] lg:max-h-none overflow-hidden shrink-0">
            <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] px-3 py-2 shrink-0 bg-[var(--bg-panel)]">
              <span className="font-display text-sm font-bold tracking-widest uppercase flex items-center gap-1.5">
                <Navigation className="w-4 h-4 text-[var(--tower-teal)] shrink-0" />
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
                  className="flex items-center gap-0.5 px-1.5 py-1 rounded border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer font-display text-[10px] font-bold uppercase"
                >
                  <ChevronDown className="w-3.5 h-3.5 lg:hidden" />
                  <ChevronRight className="w-3.5 h-3.5 hidden lg:block" />
                </button>
              </div>
            </div>

            <div className="p-3 flex-1 min-h-0 overflow-y-auto flex flex-col gap-2.5">

            {/* Universal Destination Search (City, Address, Airport, or GPS -> Nearest Airport / LZ) */}
            <div className="relative">
              <form
                onSubmit={handleBoardDestinationSubmit}
                className="flex items-center gap-1"
              >
                <div className="flex items-center gap-1.5 flex-1 px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]">
                  <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  <input
                    type="text"
                    value={airportQuery}
                    onChange={(e) => setAirportQuery(e.target.value)}
                    placeholder="City, address, ICAO, or GPS..."
                    className="w-full bg-transparent text-xs font-mono focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={boardSearchBusy || airportQuery.trim().length < 2}
                  title="Snap destination to nearest airport or landing zone"
                  className="px-2 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-[11px] font-bold uppercase cursor-pointer hover:brightness-110 disabled:opacity-50 shrink-0"
                >
                  {boardSearchBusy ? '...' : 'GO'}
                </button>
              </form>
              {searchedTarget && searchedTarget.offsetMiles >= 0.2 && (
                <div className="mt-1 px-2 py-1 rounded-lg bg-[var(--tower-teal)]/12 border border-[var(--tower-teal)]/40 text-[10px] font-mono leading-snug flex items-center justify-between gap-1">
                  <span className="truncate">
                    Snapped <strong>{searchedTarget.snappedStop.code}</strong> ({searchedTarget.offsetMiles} mi from {searchedTarget.queryLabel})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchedTarget(null)}
                    className="font-bold opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                  >
                    ✕
                  </button>
                </div>
              )}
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
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={handleCacheRouteOffline}
                  className="py-1.5 px-2 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-[var(--tower-teal)]/15 font-display text-[11px] font-bold uppercase tracking-wide cursor-pointer flex items-center justify-center gap-1"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--radar-green)] shrink-0" />
                  <span className="truncate">
                    {tileDownloadProgress
                      ? `CHARTS ${tileDownloadProgress.done}/${tileDownloadProgress.total}`
                      : vfrTilePack && isOfflineVfrTilePackExpired(vfrTilePack)
                        ? 'CHARTS EXPIRED'
                        : vfrTilePack
                          ? `OFFLINE (${vfrTilePack.tileCount}T)`
                          : offlineCacheLabel
                            ? `CACHE (${offlineCacheLabel})`
                            : 'OFFLINE PACK'}
                  </span>
                </button>
                <button
                  onClick={() => setShowPersonalLzModal(true)}
                  className="py-1.5 px-2 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-[#9333ea]/15 font-display text-[11px] font-bold uppercase tracking-wide cursor-pointer flex items-center justify-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#a855f7] shrink-0" />
                  <span>MY LZs ({personalLzs.length})</span>
                </button>
              </div>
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

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleExportRouteGpx}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-[10.5px] font-bold uppercase cursor-pointer hover:bg-[var(--tower-teal)]/15"
              >
                <Download className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                EXPORT GPX
              </button>
              <button
                type="button"
                onClick={handleShareFlightPlan}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-[10.5px] font-bold uppercase cursor-pointer hover:bg-[var(--runway-yellow)]/20"
              >
                <Share2 className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                SHARE PLAN
              </button>
            </div>

            {activeTfrHits.length > 0 && (
              <div className="text-[11px] font-mono bg-[var(--aviation-red)] text-white p-2 rounded border-2 border-[var(--border-bezel)] font-bold">
                ACTIVE FAA TFR CONFLICT: {activeTfrHits.join(', ')} — Verify tfr.faa.gov &amp; re-route!
              </div>
            )}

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
                    const found = mergedAirports.find((s) => s.code === pitStopSelectCode);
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
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
