import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Navigation,
  Play,
  PlusCircle,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import {
  DashCluster,
  type FlightMode,
  type TelemetryState,
  type WindowMode,
} from './components/DashCluster';
import { FlightMap, type CommunityPin } from './components/FlightMap';
import { HangarModal } from './components/HangarModal';
import { LegalDisclaimerModal } from './components/LegalDisclaimerModal';
import { PreflightModal } from './components/PreflightModal';
import {
  type AircraftProfile,
  STARTER_AIRCRAFT,
  type WeatherConditions,
  assessMountainWindHazard,
  calculateFuelAndRange,
  getDaylightStatus,
  getWindComponents,
} from './lib/flightPhysics';
import {
  STARTER_PIT_STOPS,
  bearingDegrees,
  computeSafeVfrRoute,
  haversineMiles,
  interpolatePoint,
} from './lib/flightRouter';
import { isSupabaseConfigured, supabase } from './lib/supabase';

const DEFAULT_START: [number, number] = [34.4998, -83.5567]; // KAJR Cornelia / North GA
const DEFAULT_DEST: [number, number] = [34.8543, -84.0005];  // KDZJ Blairsville (scenic local leg)

export default function App() {
  const [acceptedLegal, setAcceptedLegal] = useState(
    () => localStorage.getItem('flapmaps_legal') === '1'
  );
  const [theme, setTheme] = useState<'day' | 'night'>('day');
  const [windowMode, setWindowMode] = useState<WindowMode>('full');
  const [flightMode, setFlightMode] = useState<FlightMode>('planning');
  const [boardCollapsed, setBoardCollapsed] = useState(false);
  const [proLayer, setProLayer] = useState(false);

  const [aircraft, setAircraft] = useState<AircraftProfile>(STARTER_AIRCRAFT[0]);
  const [fuelRemainingGal, setFuelRemainingGal] = useState(
    STARTER_AIRCRAFT[0].mainTankGal + STARTER_AIRCRAFT[0].auxTankGal
  );
  const [position, setPosition] = useState<[number, number]>(DEFAULT_START);
  const [destination, setDestination] = useState<[number, number]>(DEFAULT_DEST);
  const [divertTarget, setDivertTarget] = useState<[number, number] | null>(null);

  // Live telemetry overrides from GPS or Flight Simulator
  const [isSimulating, setIsSimulating] = useState(false);
  const [liveGpsSpeedMph, setLiveGpsSpeedMph] = useState<number | null>(null);
  const [liveAltAglFt, setLiveAltAglFt] = useState<number>(1000);
  const [liveAltMslFt, setLiveAltMslFt] = useState<number>(2450);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());

  const [showHangar, setShowHangar] = useState(false);
  const [showPreflight, setShowPreflight] = useState(false);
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

  // Apply day/night theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme === 'night' ? 'night' : '');
  }, [theme]);

  // Refresh clock every 15s so Legal Sunrise / Sunset stays live
  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Live GPS tracking (disabled while desktop simulator is running)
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

  // Load community pins from Supabase when configured
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    supabase
      .from('pilot_pins')
      .select('id, lat, lon, pin_type, title, notes')
      .then(({ data }) => {
        if (data && data.length > 0) setPins(data as CommunityPin[]);
      });
  }, []);

  // Fetch live FAA ADDS airspace around initial position via Vercel proxy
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

  const mtnHazard = useMemo(
    () => assessMountainWindHazard(aircraft, weather.windSpeedKts, weather.windDirectionDeg, 55, 850),
    [aircraft, weather]
  );

  const route = useMemo(
    () => computeSafeVfrRoute(position, destination, aircraft, fuelCalc.safeRangeMiles, true),
    [position, destination, aircraft, fuelCalc.safeRangeMiles]
  );

  // Desktop Flight Simulator — animates plane smoothly toward destination/divert pin
  const simWaypointsRef = useRef<[number, number][]>(route.waypoints);
  const simSegIdxRef = useRef(0);
  const simProgressRef = useRef(0);

  useEffect(() => {
    if (!isSimulating) return;

    const targetWaypoints: [number, number][] = divertTarget
      ? [position, divertTarget]
      : route.waypoints.length >= 2
      ? route.waypoints
      : [position, destination];

    simWaypointsRef.current = targetWaypoints;
    simSegIdxRef.current = 0;
    simProgressRef.current = 0;

    const tickMs = 500;
    // 12x time-lapse speed so a 30-mile leg takes ~2-3 minutes to watch smoothly on desktop
    const milesPerTick = (Math.max(25, cruiseMph) / 3600) * (tickMs / 1000) * 18;
    const fuelPerTick = (aircraft.burnRateGph / 3600) * (tickMs / 1000) * 18;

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

      // Gentle simulated altitude ripple & fuel burn
      setLiveAltAglFt((alt) => Math.max(600, Math.min(1800, alt + Math.round((Math.random() - 0.5) * 16))));
      setLiveAltMslFt(weather.fieldElevationFt + 1000);
      setFuelRemainingGal((gal) => Math.max(0, Number((gal - fuelPerTick).toFixed(3))));
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [isSimulating, divertTarget, aircraft.burnRateGph, cruiseMph, weather.fieldElevationFt]);

  const daylight = useMemo(
    () => getDaylightStatus(position[0], position[1], aircraft.has3miStrobe, clockNow),
    [position, aircraft.has3miStrobe, clockNow]
  );

  const activeTarget = divertTarget ?? destination;
  const headingDeg = bearingDegrees(position[0], position[1], activeTarget[0], activeTarget[1]);
  const distanceToDestMi = Math.round(
    haversineMiles(position[0], position[1], activeTarget[0], activeTarget[1])
  );
  const etaMinutes = Math.round((distanceToDestMi / Math.max(15, groundSpeedMph)) * 60);

  const windComponents = useMemo(
    () => getWindComponents(weather.windSpeedKts, weather.windDirectionDeg, headingDeg),
    [weather.windSpeedKts, weather.windDirectionDeg, headingDeg]
  );

  const nextStop = route.selectedPitStops[0] ?? STARTER_PIT_STOPS[0];
  const nextStopDist = Math.round(
    haversineMiles(position[0], position[1], nextStop.lat, nextStop.lon)
  );

  const activeAlert: TelemetryState['activeAlert'] =
    mtnHazard.level !== 'NONE' && mtnHazard.spokenAlert
      ? {
          level: mtnHazard.level === 'SEVERE_ROTOR' ? 'DANGER' : 'CAUTION',
          kind: 'MOUNTAIN_ROTOR',
          message: mtnHazard.spokenAlert,
        }
      : !daylight.isLegalNow || daylight.minutesRemaining < 45
      ? {
          level: 'DANGER',
          kind: 'DAYLIGHT',
          message: daylight.isLegalNow
            ? `Legal VFR daylight ending in ${daylight.minutesRemaining} min — divert to nearest pit stop.`
            : `Currently outside legal VFR daylight — legal sunrise at ${daylight.targetTimeFormatted}.`,
        }
      : null;

  const telemetry: TelemetryState = {
    groundSpeedMph,
    groundSpeedKts,
    altitudeMslFt: liveAltMslFt,
    altitudeAglFt: liveAltAglFt,
    headingDeg,
    windSpeedKts: weather.windSpeedKts,
    windDirDeg: weather.windDirectionDeg,
    windComponents,
    fuelRemainingGal,
    safeRangeMiles: fuelCalc.safeRangeMiles,
    liveMpg: fuelCalc.liveMpg,
    daylight,
    distanceToDestMi,
    etaMinutes,
    nextPitStopCode: nextStop.code,
    nextPitStopDistMi: nextStopDist,
    dataFreshness,
    activeAlert,
  };

  const speakAlert = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  };

  const handleLaunchTravelMode = (startSim: boolean) => {
    setShowPreflight(false);
    setFlightMode('travel');
    setWindowMode('full');
    if (startSim) {
      setIsSimulating(true);
    }
    speakAlert(
      `Travel mode active. Heading ${headingDeg} degrees, ${distanceToDestMi} miles to destination.`
    );
  };

  const handleEndTrip = () => {
    setIsSimulating(false);
    setFlightMode('planning');
    setDivertTarget(null);
  };

  const handleToggleSimulate = () => {
    if (!isSimulating) {
      setFlightMode('travel');
      setIsSimulating(true);
    } else {
      setIsSimulating(false);
    }
  };

  const handleEmergencyDivert = () => {
    let closest = STARTER_PIT_STOPS[0];
    let bestD = Infinity;
    for (const s of STARTER_PIT_STOPS) {
      const d = haversineMiles(position[0], position[1], s.lat, s.lon);
      if (d < bestD) {
        bestD = d;
        closest = s;
      }
    }
    setDivertTarget([closest.lat, closest.lon]);
    const hdg = bearingDegrees(position[0], position[1], closest.lat, closest.lon);
    speakAlert(
      `Emergency divert active. Turn heading ${hdg} degrees to ${closest.name}, ${Math.round(bestD)} miles away. Emergency frequency 121.5.`
    );
  };

  const handleDropPin = async () => {
    const newPin: CommunityPin = {
      id: `local-${Date.now()}`,
      lat: position[0] + 0.03,
      lon: position[1] + 0.03,
      pin_type: 'rotor_turbulence',
      title: 'Pilot Report: Bumpy Ridge Air',
      notes: 'Dropped via FlapMaps Waze pin.',
    };
    setPins((prev) => [newPin, ...prev]);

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
  };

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

      {showHangar && (
        <HangarModal
          profile={aircraft}
          onChange={(updated) => {
            setAircraft(updated);
            setFuelRemainingGal(updated.mainTankGal + updated.auxTankGal);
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

      {/* Slim Cockpit HUD / Travel Telemetry Header */}
      {windowMode !== 'pip' && (
        <DashCluster
          aircraftName={aircraft.name}
          flightMode={flightMode}
          isSimulating={isSimulating}
          telemetry={telemetry}
          windowMode={windowMode}
          theme={theme}
          proLayer={proLayer}
          onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
          onTogglePro={() => setProLayer((p) => !p)}
          onWindowModeChange={setWindowMode}
          onOpenHangar={() => setShowHangar(true)}
          onOpenPreflight={() => setShowPreflight(true)}
          onEndTrip={handleEndTrip}
          onToggleSimulate={handleToggleSimulate}
          onEmergencyDivert={handleEmergencyDivert}
          onTapRefueled={() => setFuelRemainingGal(aircraft.mainTankGal + aircraft.auxTankGal)}
        />
      )}

      {/* Main Moving Map + Collapsible Planning Departure Board */}
      <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row gap-2">
        <div className="flex-1 min-h-0 relative">
          <FlightMap
            theme={theme}
            proLayer={proLayer}
            flightMode={flightMode}
            isSimulating={isSimulating}
            aircraft={aircraft}
            position={position}
            destination={destination}
            headingDeg={headingDeg}
            safeRangeMiles={fuelCalc.safeRangeMiles}
            route={route}
            divertTarget={divertTarget}
            pins={pins}
            liveAirspaceGeoJson={liveAirspace}
            onMapClickSetDestination={(lat, lon) => {
              setDivertTarget(null);
              setDestination([lat, lon]);
            }}
            onToggleSimulate={handleToggleSimulate}
            onEmergencyDivert={handleEmergencyDivert}
            onEndTrip={handleEndTrip}
          />

          {/* Floating PiP Mini-HUD */}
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
                onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
                onTogglePro={() => setProLayer((p) => !p)}
                onWindowModeChange={setWindowMode}
                onOpenHangar={() => setShowHangar(true)}
                onOpenPreflight={() => setShowPreflight(true)}
                onEndTrip={handleEndTrip}
                onToggleSimulate={handleToggleSimulate}
                onEmergencyDivert={handleEmergencyDivert}
                onTapRefueled={() => setFuelRemainingGal(aircraft.mainTankGal + aircraft.auxTankGal)}
              />
            </div>
          )}

          {/* Re-open Departure Board Tab when collapsed on Desktop */}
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

        {/* Right Side Departure Board (Planning Mode Only, Collapsible on Desktop) */}
        {showSideBoard && !boardCollapsed && (
          <aside className="enamel-plate lg:w-76 rounded-xl p-3 flex flex-col gap-2.5 max-h-52 lg:max-h-none overflow-y-auto shrink-0">
            <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-1.5">
              <span className="font-display text-sm font-bold tracking-widest uppercase flex items-center gap-1.5">
                <Navigation className="w-4 h-4 text-[var(--tower-teal)]" />
                DEPARTURE BOARD
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={handleDropPin}
                  title="Drop a pilot hazard report pin"
                  className="flex items-center gap-1 px-2 py-0.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-[11px] font-bold uppercase cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  PIN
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

            {/* Clear 1-2 Start Flow for New Pilots */}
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

            <div className="split-flap px-2.5 py-2 flex items-center justify-between text-xs">
              <div>
                <div className="opacity-70 text-[10px]">TRIP DISTANCE</div>
                <div className="font-bold text-base">{route.totalMiles} MI</div>
              </div>
              <div className="text-right">
                <div className="opacity-70 text-[10px]">EST FLIGHT TIME</div>
                <div className="font-bold text-base">{route.estimatedHours} HRS</div>
              </div>
            </div>

            {route.avoidedHazards.length > 0 && (
              <div className="text-[11px] font-mono bg-[var(--bg-chassis)] p-2 rounded border border-[var(--border-bezel)]">
                <strong>ROUTED AROUND:</strong> {route.avoidedHazards.join(', ')}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="font-display text-[11px] font-bold tracking-widest uppercase opacity-80">
                AUTO-PLOTTED FUEL PIT STOPS ({route.selectedPitStops.length})
              </div>
              {route.selectedPitStops.length === 0 ? (
                <div className="text-xs opacity-80">
                  Non-stop leg inside safe fuel range. Click farther on the map to auto-slice fuel stops.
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
