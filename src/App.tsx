import { useEffect, useMemo, useState } from 'react';
import { MapPin, Navigation, PlusCircle, Radio } from 'lucide-react';
import { DashCluster, type TelemetryState, type WindowMode } from './components/DashCluster';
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
} from './lib/flightPhysics';
import {
  STARTER_PIT_STOPS,
  bearingDegrees,
  computeSafeVfrRoute,
  haversineMiles,
} from './lib/flightRouter';
import { isSupabaseConfigured, supabase } from './lib/supabase';

const DEFAULT_START: [number, number] = [34.4998, -83.5567]; // Cornelia / North GA
const DEFAULT_DEST: [number, number] = [40.5659, -74.9795];  // Sky Manor NJ (NYC VFR gateway)

export default function App() {
  const [acceptedLegal, setAcceptedLegal] = useState(() => localStorage.getItem('flapmaps_legal') === '1');
  const [theme, setTheme] = useState<'day' | 'night'>('day');
  const [windowMode, setWindowMode] = useState<WindowMode>('full');
  const [proLayer, setProLayer] = useState(false);

  const [aircraft, setAircraft] = useState<AircraftProfile>(STARTER_AIRCRAFT[0]);
  const [fuelRemainingGal, setFuelRemainingGal] = useState(STARTER_AIRCRAFT[0].mainTankGal);
  const [position, setPosition] = useState<[number, number]>(DEFAULT_START);
  const [destination, setDestination] = useState<[number, number]>(DEFAULT_DEST);
  const [divertTarget, setDivertTarget] = useState<[number, number] | null>(null);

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

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme === 'night' ? 'night' : '');
  }, [theme]);

  // Live GPS tracking (with graceful fallback to North GA start if denied)
  useEffect(() => {
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => setPosition([pos.coords.latitude, pos.coords.longitude]),
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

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

  // Fetch live FAA ADDS airspace around current position via Vercel proxy
  useEffect(() => {
    const [lat, lon] = position;
    fetch(`/api/flight-data?type=airspace&minLon=${lon - 1.5}&minLat=${lat - 1.5}&maxLon=${lon + 1.5}&maxLat=${lat + 1.5}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data?.features) {
          setLiveAirspace(json.data);
          setDataFreshness('FRESH');
        }
      })
      .catch(() => setDataFreshness('AGING'));
  }, []);

  const groundSpeedMph = Math.round(aircraft.cruiseSpeedKts * 1.15078);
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

  const daylight = useMemo(
    () => getDaylightStatus(position[0], position[1], aircraft.has3miStrobe),
    [position, aircraft.has3miStrobe]
  );

  const nextStop = route.selectedPitStops[0] ?? STARTER_PIT_STOPS[0];
  const nextStopDist = Math.round(haversineMiles(position[0], position[1], nextStop.lat, nextStop.lon));
  const headingDeg = bearingDegrees(position[0], position[1], destination[0], destination[1]);

  const activeAlert: TelemetryState['activeAlert'] =
    mtnHazard.level !== 'NONE' && mtnHazard.spokenAlert
      ? {
          level: mtnHazard.level === 'SEVERE_ROTOR' ? 'DANGER' : 'CAUTION',
          kind: 'MOUNTAIN_ROTOR',
          message: mtnHazard.spokenAlert,
        }
      : daylight.minutesRemaining < 45
      ? {
          level: 'DANGER',
          kind: 'DAYLIGHT',
          message: `Legal VFR daylight ending in ${daylight.minutesRemaining} min — divert to nearest pit stop.`,
        }
      : null;

  const telemetry: TelemetryState = {
    groundSpeedMph,
    altitudeMslFt: 2450,
    altitudeAglFt: 1000,
    headingDeg,
    windSpeedKts: weather.windSpeedKts,
    windDirDeg: weather.windDirectionDeg,
    fuelRemainingGal,
    safeRangeMiles: fuelCalc.safeRangeMiles,
    liveMpg: fuelCalc.liveMpg,
    minutesToSunset: daylight.minutesRemaining,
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
      lat: position[0] + 0.04,
      lon: position[1] + 0.04,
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

  return (
    <div className="h-screen w-screen flex flex-col p-2 sm:p-3 gap-2.5 overflow-hidden">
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
          onUpdateWeather={setWeather}
          onClose={() => setShowPreflight(false)}
        />
      )}

      {/* Top Dash Cluster (Full or Split) */}
      {windowMode !== 'pip' && (
        <DashCluster
          aircraftName={aircraft.name}
          telemetry={telemetry}
          windowMode={windowMode}
          theme={theme}
          proLayer={proLayer}
          onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
          onTogglePro={() => setProLayer((p) => !p)}
          onWindowModeChange={setWindowMode}
          onOpenHangar={() => setShowHangar(true)}
          onOpenPreflight={() => setShowPreflight(true)}
          onEmergencyDivert={handleEmergencyDivert}
          onTapRefueled={() => setFuelRemainingGal(aircraft.mainTankGal + aircraft.auxTankGal)}
        />
      )}

      {/* Main Moving Map + Route / Pit-Stop Strip */}
      <div className="relative flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5">
        <div className="flex-1 min-h-0 relative">
          <FlightMap
            theme={theme}
            proLayer={proLayer}
            aircraft={aircraft}
            position={position}
            headingDeg={headingDeg}
            safeRangeMiles={fuelCalc.safeRangeMiles}
            windSpeedKts={weather.windSpeedKts}
            windDirDeg={weather.windDirectionDeg}
            route={route}
            divertTarget={divertTarget}
            pins={pins}
            liveAirspaceGeoJson={liveAirspace}
            onMapClickSetDestination={(lat, lon) => {
              setDivertTarget(null);
              setDestination([lat, lon]);
            }}
          />

          {/* Floating PiP Mini-HUD */}
          {windowMode === 'pip' && (
            <div className="absolute top-3 left-3 z-20">
              <DashCluster
                aircraftName={aircraft.name}
                telemetry={telemetry}
                windowMode="pip"
                theme={theme}
                proLayer={proLayer}
                onToggleTheme={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
                onTogglePro={() => setProLayer((p) => !p)}
                onWindowModeChange={setWindowMode}
                onOpenHangar={() => setShowHangar(true)}
                onOpenPreflight={() => setShowPreflight(true)}
                onEmergencyDivert={handleEmergencyDivert}
                onTapRefueled={() => setFuelRemainingGal(aircraft.mainTankGal + aircraft.auxTankGal)}
              />
            </div>
          )}
        </div>

        {/* Right Side Trip Board (Hidden in Split/PiP to keep map uncluttered) */}
        {windowMode === 'full' && (
          <aside className="enamel-plate lg:w-80 rounded-xl p-3 flex flex-col gap-2.5 max-h-48 lg:max-h-none overflow-y-auto">
            <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-1.5">
              <span className="font-display text-sm font-bold tracking-widest uppercase flex items-center gap-1.5">
                <Navigation className="w-4 h-4 text-[var(--tower-teal)]" />
                DEPARTURE BOARD
              </span>
              <button
                onClick={handleDropPin}
                className="flex items-center gap-1 px-2 py-0.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-[11px] font-bold uppercase cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                DROP PIN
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
                <div className="text-xs opacity-75">
                  Non-stop leg inside safe fuel range! Tap farther on the map to slice multi-stop trips.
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
