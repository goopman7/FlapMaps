import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plane,
  Play,
  PlusCircle,
  ShieldCheck,
  Wind,
  X,
} from 'lucide-react';
import {
  assessMountainWindHazard,
  checkVfrWeatherMinimums,
  computeDensityAltitudeFt,
  formatDurationCompact,
  getAircraftFuelCalibration,
  getAircraftLearningSummary,
  getDaylightStatus,
  type AircraftProfile,
  type FuelCalibrationStore,
  type WeatherConditions,
} from '../lib/flightPhysics';
import {
  formatMagneticVariation,
  type FeedVerificationStatus,
  type LiveMetarStation,
  type LivePirepReport,
  type LiveWeatherAdvisory,
} from '../lib/liveFeeds';
import {
  getCurrentFaaChartCycle,
  isOfflineVfrTilePackExpired,
  type OfflineVfrTilePackMeta,
} from '../lib/offlineCache';

interface PreflightModalProps {
  profile: AircraftProfile;
  fleet: AircraftProfile[];
  fuelCalStore: FuelCalibrationStore;
  weather: WeatherConditions;
  position: [number, number];
  routeMiles: number;
  safeRangeMiles: number;
  pitStopCount: number;
  feedStatus: FeedVerificationStatus;
  weatherSourceLabel: string;
  nearestMetar: LiveMetarStation | null;
  livePireps: LivePirepReport[];
  liveAdvisories: LiveWeatherAdvisory[];
  vfrTilePack: OfflineVfrTilePackMeta | null;
  gpsAccuracyFt: number | null;
  activeTfrHits: string[];
  isHeadwindExcessive: boolean;
  windCorrectedGsMph: number;
  onSelectAircraft: (selected: AircraftProfile) => void;
  onEditAircraftFromPreflight: () => void;
  onCreateAircraftFromPreflight: () => void;
  onUpdateWeather: (updated: WeatherConditions) => void;
  onLaunchTravelMode: (startSim: boolean) => void;
  onClose: () => void;
}

export function PreflightModal({
  profile,
  fleet,
  fuelCalStore,
  weather,
  position,
  routeMiles,
  safeRangeMiles,
  pitStopCount,
  feedStatus,
  weatherSourceLabel,
  nearestMetar,
  livePireps,
  liveAdvisories,
  vfrTilePack,
  gpsAccuracyFt,
  activeTfrHits,
  isHeadwindExcessive,
  windCorrectedGsMph,
  onSelectAircraft,
  onEditAircraftFromPreflight,
  onCreateAircraftFromPreflight,
  onUpdateWeather,
  onLaunchTravelMode,
  onClose,
}: PreflightModalProps) {
  const [windSpdStr, setWindSpdStr] = useState(String(weather.windSpeedKts));
  const [windDirStr, setWindDirStr] = useState(String(weather.windDirectionDeg));
  const [tempStr, setTempStr] = useState(String(weather.tempC));
  const [visStr, setVisStr] = useState(String(weather.visibilitySm));
  const [checks, setChecks] = useState({
    airspace: false,
    fuel: false,
    weather: false,
  });

  const activeCal = getAircraftFuelCalibration(fuelCalStore, profile.id);
  const learningSummary = getAircraftLearningSummary(profile, activeCal);
  const faaCycle = getCurrentFaaChartCycle();
  const tilePackExpired = isOfflineVfrTilePackExpired(vfrTilePack);
  const densityAlt = computeDensityAltitudeFt(weather.fieldElevationFt, weather.tempC);
  const highDaWarning = densityAlt > weather.fieldElevationFt + 1500;
  const mtnHazard = assessMountainWindHazard(
    profile,
    weather.windSpeedKts,
    weather.windDirectionDeg,
    55,
    850
  );
  const daylight = getDaylightStatus(
    position[0],
    position[1],
    profile.has3miStrobe,
    new Date(),
    profile.category
  );
  const wxMinimums = checkVfrWeatherMinimums(profile, weather);

  const windRisk =
    weather.windSpeedKts > profile.maxSafeWindKts ||
    weather.windGustKts > profile.maxSafeWindKts + 5 ||
    isHeadwindExcessive;
  const riskLevel =
    mtnHazard.level === 'SEVERE_ROTOR' ||
    !daylight.isLegalNow ||
    !wxMinimums.meetsMinimums ||
    activeTfrHits.length > 0 ||
    isHeadwindExcessive
      ? 'HIGH'
      : windRisk || mtnHazard.level === 'CAUTION' || highDaWarning || wxMinimums.severity === 'caution'
      ? 'MODERATE'
      : 'LOW';

  const checkedCount = [checks.airspace, checks.fuel, checks.weather].filter(Boolean).length;

  const handleCheckAll = () => {
    setChecks({ airspace: true, fuel: true, weather: true });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto p-4 space-y-3.5 shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div>
            <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[var(--tower-teal)]" />
              PREFLIGHT RISK CHECK
            </div>
            <div className="text-xs opacity-75">
              Review conditions below, then launch Travel Mode (map auto-zooms to your aircraft).
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close preflight"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* STEP 0 · AIRCRAFT SELECTION (Pick from saved fleet, edit specs, or create a new craft before launching) */}
        <div className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-display text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Plane className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
              AIRCRAFT FOR THIS FLIGHT
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onEditAircraftFromPreflight}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--border-bezel)] bg-[var(--bg-panel)] hover:bg-[var(--tower-teal)]/15 font-display text-[10px] font-bold uppercase cursor-pointer"
              >
                <Pencil className="w-3 h-3 text-[var(--tower-teal)]" />
                EDIT
              </button>
              <button
                type="button"
                onClick={onCreateAircraftFromPreflight}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-[10px] font-bold uppercase cursor-pointer hover:brightness-105"
              >
                <PlusCircle className="w-3 h-3" />
                + NEW CRAFT
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select aircraft for preflight"
              value={profile.id}
              onChange={(e) => {
                const chosen = fleet.find((f) => f.id === e.target.value);
                if (chosen) {
                  onSelectAircraft(chosen);
                  setChecks({ airspace: false, fuel: false, weather: false });
                }
              }}
              className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-panel)] font-display text-xs font-bold uppercase cursor-pointer"
            >
              {fleet.map((craft) => (
                <option key={craft.id} value={craft.id}>
                  {craft.name} ({craft.cruiseSpeedKts} KT · {(craft.mainTankGal + craft.auxTankGal).toFixed(1)} GAL)
                </option>
              ))}
            </select>

            <span
              className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold shrink-0 ${
                learningSummary.stage === 'DIALED_IN'
                  ? 'bg-[var(--radar-green)] text-white'
                  : learningSummary.stage === 'CALIBRATING'
                  ? 'bg-[var(--runway-yellow)] text-[#111317]'
                  : 'bg-black/10'
              }`}
            >
              {learningSummary.badge}
            </span>
          </div>

          <div className="text-[10px] font-mono opacity-85 flex flex-wrap items-center justify-between gap-1">
            <span>
              Eff. Cruise: <strong>{learningSummary.effectiveCruiseKts} KT</strong> · Burn:{' '}
              <strong>{learningSummary.effectiveGph} GPH</strong> · Tank:{' '}
              <strong>{(profile.mainTankGal + profile.auxTankGal).toFixed(1)} GAL</strong>
            </span>
            {fleet.length > 1 && <span className="opacity-70">{fleet.length} saved in fleet</span>}
          </div>
        </div>

        <div
          className={`p-3 rounded-xl border-2 border-[var(--border-bezel)] flex flex-wrap items-center justify-between gap-2 ${
            riskLevel === 'HIGH'
              ? 'bg-[var(--aviation-red)] text-white'
              : riskLevel === 'MODERATE'
              ? 'bg-[var(--runway-yellow)] text-[#111317]'
              : 'bg-[var(--radar-green)] text-white'
          }`}
        >
          <div className="flex items-center gap-2 font-display font-bold uppercase tracking-wider text-sm">
            {riskLevel === 'LOW' ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
            PREFLIGHT RISK: {riskLevel}
          </div>
          <div className="font-mono text-xs font-bold">
            DA {densityAlt} FT · {formatMagneticVariation(position[0], position[1])} ·{' '}
            {daylight.shortLabel} {formatDurationCompact(daylight.minutesRemaining)}
          </div>
        </div>

        {feedStatus !== 'VERIFIED_LIVE' && (
          <div className="text-[11px] font-mono p-2 rounded-lg bg-[#ef4444]/15 border border-[var(--aviation-red)] text-[var(--aviation-red)] font-bold">
            UNVERIFIED AIRSPACE / TFR FEED: Do not assume empty airspace is clear — confirm active
            TFRs &amp; NOTAMs via 1800wxbrief.com or tfr.faa.gov before takeoff.
          </div>
        )}

        {activeTfrHits.length > 0 && (
          <div className="text-[11px] font-mono p-2 rounded-lg bg-[var(--aviation-red)] text-white font-bold">
            ACTIVE FAA TFR CONFLICT: Planned route crosses or nears {activeTfrHits.join(', ')}.
            Re-route or confirm NOTAM authorization before takeoff!
          </div>
        )}

        {(!wxMinimums.meetsMinimums || wxMinimums.severity === 'caution') && (
          <div
            className={`text-[11px] font-mono p-2 rounded-lg border ${
              !wxMinimums.meetsMinimums
                ? 'bg-[var(--aviation-red)]/15 border-[var(--aviation-red)] text-[var(--aviation-red)] font-bold'
                : 'bg-[#f5b700]/25 border-[#d97706]'
            }`}
          >
            <strong>VFR Weather Check:</strong> {wxMinimums.summary}
          </div>
        )}

        {isHeadwindExcessive && (
          <div className="text-[11px] font-mono p-2 rounded-lg bg-[var(--aviation-red)]/15 border border-[var(--aviation-red)] text-[var(--aviation-red)] font-bold">
            <strong>EXCESSIVE WIND FOR AIRCRAFT:</strong> Wind-corrected groundspeed drops to{' '}
            {windCorrectedGsMph} MPH — high risk of slow/zero headway or fuel exhaustion.
          </div>
        )}

        <div className="text-[11px] font-mono opacity-80 flex flex-wrap items-center justify-between gap-2">
          <span>
            Weather/Terrain: {weatherSourceLabel}
            {gpsAccuracyFt !== null && (
              <span className={gpsAccuracyFt > 150 ? ' text-[var(--aviation-red)] font-bold' : ''}>
                {' '}· GPS ±{gpsAccuracyFt} FT
              </span>
            )}
          </span>
          <span>
            Ground Elev: {weather.fieldElevationFt} FT · Est GS: {windCorrectedGsMph} MPH
          </span>
        </div>

        {nearestMetar && (
          <div className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-2.5 text-[11px] font-mono space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`px-1.5 py-0.5 rounded font-bold text-[10px] text-white ${
                    nearestMetar.flightCategory === 'VFR'
                      ? 'bg-[#16a34a]'
                      : nearestMetar.flightCategory === 'MVFR'
                        ? 'bg-[#2563eb]'
                        : nearestMetar.flightCategory === 'IFR'
                          ? 'bg-[#dc2626]'
                          : nearestMetar.flightCategory === 'LIFR'
                            ? 'bg-[#a21caf]'
                            : 'bg-[#475569]'
                  }`}
                >
                  {nearestMetar.flightCategory}
                </span>
                <span className="font-display font-bold uppercase text-[11px]">
                  OFFICIAL METAR · {nearestMetar.icaoId} ({nearestMetar.distanceMi} MI)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextSpd = nearestMetar.windSpeedKts ?? weather.windSpeedKts;
                  const nextDir = nearestMetar.windDirDeg ?? weather.windDirectionDeg;
                  const nextTemp = nearestMetar.tempC ?? weather.tempC;
                  const nextDew = nearestMetar.dewpointC ?? weather.dewpointC;
                  const nextVis = nearestMetar.visibilitySm ?? weather.visibilitySm;
                  setWindSpdStr(String(nextSpd));
                  setWindDirStr(String(nextDir));
                  setTempStr(String(nextTemp));
                  onUpdateWeather({
                    ...weather,
                    windSpeedKts: nextSpd,
                    windGustKts: Math.max(nextSpd, nearestMetar.windGustKts ?? nextSpd),
                    windDirectionDeg: nextDir,
                    tempC: nextTemp,
                    dewpointC: nextDew,
                    visibilitySm: nextVis,
                  });
                }}
                className="px-2 py-0.5 rounded border border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white text-[9.5px] font-bold uppercase cursor-pointer hover:brightness-110"
              >
                Apply METAR Wx
              </button>
            </div>
            <div className="p-1.5 rounded bg-black/15 text-[10.5px] break-words select-all">
              {nearestMetar.rawOb}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] opacity-85">
              {nearestMetar.altimeterInHg !== null && (
                <span>ALT {nearestMetar.altimeterInHg.toFixed(2)} inHg</span>
              )}
              <span>
                CEIL {nearestMetar.ceilingFtAgl !== null ? `${nearestMetar.ceilingFtAgl} FT AGL` : 'CLEAR/UNL'}
              </span>
              {nearestMetar.visibilitySm !== null && <span>VIS {nearestMetar.visibilitySm} SM</span>}
              <span>Source: NOAA AviationWeather.gov</span>
            </div>
          </div>
        )}

        {(liveAdvisories.length > 0 || livePireps.length > 0) && (
          <div className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-2.5 text-[11px] font-mono space-y-1.5">
            <div className="font-display font-bold uppercase text-[10.5px] tracking-wider text-[var(--aviation-red)]">
              LIVE EN-ROUTE ADVISORIES &amp; PILOT REPORTS (NOAA)
            </div>
            {liveAdvisories.length > 0 && (
              <div className="space-y-1">
                {liveAdvisories.slice(0, 3).map((adv) => (
                  <div
                    key={adv.id}
                    className={`p-1.5 rounded border text-[10px] ${
                      adv.kind === 'SIGMET'
                        ? 'bg-[var(--aviation-red)]/15 border-[var(--aviation-red)] text-[var(--aviation-red)]'
                        : 'bg-[#f5b700]/18 border-[#d97706]'
                    }`}
                  >
                    <strong>
                      {adv.kind}: {adv.hazard}
                    </strong>{' '}
                    ({adv.altitudeLabel}) — {adv.summary}
                  </div>
                ))}
              </div>
            )}
            {livePireps.length > 0 && (
              <div className="space-y-1">
                {livePireps.slice(0, 3).map((p) => (
                  <div
                    key={p.id}
                    className={`p-1.5 rounded border text-[10px] ${
                      p.reportType === 'UUA'
                        ? 'bg-[var(--aviation-red)]/15 border-[var(--aviation-red)]'
                        : 'bg-[var(--bg-panel)] border-[var(--border-bezel)]/40'
                    }`}
                  >
                    <strong>
                      {p.reportType === 'UUA' ? 'URGENT PIREP' : 'PIREP'} ({p.distanceMi} MI ·{' '}
                      {p.aircraftType}
                      {p.altitudeFt !== null ? ` · ${p.altitudeFt} FT` : ''})
                    </strong>
                    <div className="opacity-90 break-words mt-0.5">{p.rawOb}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div
          className={`text-[10.5px] font-mono p-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
            tilePackExpired
              ? 'bg-[var(--aviation-red)]/15 border-[var(--aviation-red)] text-[var(--aviation-red)] font-bold'
              : 'bg-[var(--bg-chassis)] border-[var(--border-bezel)]/60'
          }`}
        >
          <span>
            FAA 56-Day VFR Cycle: <strong>{faaCycle.effectiveLabel}</strong> (expires{' '}
            {faaCycle.expiresLabel} · {faaCycle.daysRemaining}d left)
          </span>
          <span>
            {tilePackExpired
              ? 'OFFLINE CHARTS EXPIRED — RE-CACHE'
              : vfrTilePack
                ? `Local VFR Pack: ${vfrTilePack.tileCount} tiles (~${vfrTilePack.approxMb} MB)`
                : 'Tap OFFLINE PACK on Route Board before takeoff'}
          </span>
        </div>

        {(typeof weather.wind80mKts === 'number' || typeof weather.wind120mKts === 'number') && (
          <div className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-2.5 text-[11px] font-mono space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-display font-bold uppercase text-[10.5px] tracking-wider text-[var(--tower-teal)]">
                FLYING-ALTITUDE WINDS (OPEN-METEO)
              </span>
              <div className="flex items-center gap-1">
                {typeof weather.surfaceWindSpeedKts === 'number' && (
                  <button
                    type="button"
                    onClick={() => {
                      const spd = weather.surfaceWindSpeedKts!;
                      const dir = weather.surfaceWindDirectionDeg ?? weather.windDirectionDeg;
                      setWindSpdStr(String(spd));
                      setWindDirStr(String(dir));
                      onUpdateWeather({ ...weather, windSpeedKts: spd, windDirectionDeg: dir });
                    }}
                    className="px-1.5 py-0.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] text-[9.5px] font-bold cursor-pointer hover:bg-[var(--runway-yellow)] hover:text-[#111317]"
                  >
                    Use Surface
                  </button>
                )}
                {typeof weather.wind120mKts === 'number' && (
                  <button
                    type="button"
                    onClick={() => {
                      const spd = weather.wind120mKts!;
                      const dir = weather.wind120mDirDeg ?? weather.windDirectionDeg;
                      setWindSpdStr(String(spd));
                      setWindDirStr(String(dir));
                      onUpdateWeather({ ...weather, windSpeedKts: spd, windDirectionDeg: dir });
                    }}
                    className="px-1.5 py-0.5 rounded border border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white text-[9.5px] font-bold cursor-pointer hover:brightness-110"
                  >
                    Use 400ft Winds
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[10.5px]">
              <div className="p-1.5 rounded bg-[var(--bg-panel)] border border-[var(--border-bezel)]/40">
                <div className="opacity-70 text-[9px]">SURFACE (33 FT)</div>
                <div className="font-bold">
                  {weather.surfaceWindDirectionDeg ?? weather.windDirectionDeg}° @{' '}
                  {weather.surfaceWindSpeedKts ?? weather.windSpeedKts} KT
                </div>
              </div>
              <div className="p-1.5 rounded bg-[var(--bg-panel)] border border-[var(--border-bezel)]/40">
                <div className="opacity-70 text-[9px]">80M (~260 FT AGL)</div>
                <div className="font-bold">
                  {typeof weather.wind80mKts === 'number'
                    ? `${weather.wind80mDirDeg ?? '---'}° @ ${weather.wind80mKts} KT`
                    : 'N/A'}
                </div>
              </div>
              <div className="p-1.5 rounded bg-[var(--bg-panel)] border border-[var(--border-bezel)]/40">
                <div className="opacity-70 text-[9px]">120M (~400 FT AGL)</div>
                <div className="font-bold">
                  {typeof weather.wind120mKts === 'number'
                    ? `${weather.wind120mDirDeg ?? '---'}° @ ${weather.wind120mKts} KT`
                    : 'N/A'}
                </div>
              </div>
            </div>
          </div>
        )}

        {highDaWarning && (
          <div className="text-[11px] font-mono p-2 rounded-lg bg-[#f5b700]/25 border border-[#d97706]">
            <strong>High Density Altitude ({densityAlt} ft):</strong> Expect longer takeoff roll and
            slower climb rate — especially in Part 103 ultralights.
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75 flex items-center gap-1">
              <Wind className="w-3 h-3" /> Wind (KT)
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={windSpdStr}
              onChange={(e) => {
                const s = e.target.value.replace(/[^0-9]/g, '');
                setWindSpdStr(s);
                if (s !== '') onUpdateWeather({ ...weather, windSpeedKts: Math.min(60, Number(s)) });
              }}
              onBlur={() => {
                const v = Math.max(0, Math.min(60, Number(windSpdStr) || 0));
                setWindSpdStr(String(v));
                onUpdateWeather({ ...weather, windSpeedKts: v });
              }}
              className="mt-1 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Wind Dir (°)
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={windDirStr}
              onChange={(e) => {
                const s = e.target.value.replace(/[^0-9]/g, '');
                setWindDirStr(s);
                if (s !== '') onUpdateWeather({ ...weather, windDirectionDeg: Number(s) % 360 });
              }}
              onBlur={() => {
                const v = ((Number(windDirStr) || 0) % 360 + 360) % 360;
                setWindDirStr(String(v));
                onUpdateWeather({ ...weather, windDirectionDeg: v });
              }}
              className="mt-1 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Temp (°C)
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={tempStr}
              onChange={(e) => {
                const s = e.target.value.replace(/[^0-9-]/g, '');
                setTempStr(s);
                if (s !== '' && s !== '-') {
                  onUpdateWeather({ ...weather, tempC: Math.max(-20, Math.min(50, Number(s))) });
                }
              }}
              onBlur={() => {
                const v = Math.max(-20, Math.min(50, Number(tempStr) || 0));
                setTempStr(String(v));
                onUpdateWeather({ ...weather, tempC: v });
              }}
              className="mt-1 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Vis (SM)
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={visStr}
              onChange={(e) => {
                const s = e.target.value.replace(/[^0-9]/g, '');
                setVisStr(s);
                if (s !== '') onUpdateWeather({ ...weather, visibilitySm: Math.max(1, Math.min(15, Number(s))) });
              }}
              onBlur={() => {
                const v = Math.max(1, Math.min(15, Number(visStr) || 1));
                setVisStr(String(v));
                onUpdateWeather({ ...weather, visibilitySm: v });
              }}
              className="mt-1 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>
        </div>

        <div className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-display text-xs font-bold uppercase tracking-wider">
              STEP 1 · QUICK PILOT CHECKLIST ({checkedCount}/3)
            </span>
            {checkedCount < 3 && (
              <button
                type="button"
                onClick={handleCheckAll}
                className="text-[11px] font-display font-bold uppercase underline text-[var(--tower-teal)] cursor-pointer"
              >
                Check All
              </button>
            )}
          </div>

          <label className="flex items-start gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={checks.airspace}
              onChange={(e) => setChecks((c) => ({ ...c, airspace: e.target.checked }))}
              className="mt-0.5 accent-[var(--radar-green)] w-4 h-4"
            />
            <span>
              <strong>Airspace &amp; TFRs Verified:</strong> Confirmed official FAA NOTAMs/TFRs and
              avoidance of restricted/controlled airspace for <strong>{profile.name}</strong>.
            </span>
          </label>

          <label className="flex items-start gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={checks.fuel}
              onChange={(e) => setChecks((c) => ({ ...c, fuel: e.target.checked }))}
              className="mt-0.5 accent-[var(--radar-green)] w-4 h-4"
            />
            <span>
              <strong>Fuel &amp; Reserve Ready:</strong> Trip is <strong>{routeMiles} MI</strong>{' '}
              ({pitStopCount} pitstop{pitStopCount === 1 ? '' : 's'}) vs.{' '}
              <strong>{safeRangeMiles} MI</strong> safe range ({profile.reserveMinutes} min
              reserve).
            </span>
          </label>

          <label className="flex items-start gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={checks.weather}
              onChange={(e) => setChecks((c) => ({ ...c, weather: e.target.checked }))}
              className="mt-0.5 accent-[var(--radar-green)] w-4 h-4"
            />
            <span>
              <strong>Wind &amp; Daylight Within Minimums:</strong> Winds {weather.windSpeedKts} KT
              (aircraft limit {profile.maxSafeWindKts} KT); {daylight.label.toLowerCase()}{' '}
              {formatDurationCompact(daylight.minutesRemaining)}.
            </span>
          </label>
        </div>

        <div className="pt-1 space-y-2">
          <div className="font-display text-[11px] font-bold uppercase tracking-widest opacity-80">
            STEP 2 · LAUNCH TRAVEL MODE
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onLaunchTravelMode(false)}
              className="w-full py-3 px-4 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-base font-bold uppercase tracking-wider shadow-md hover:brightness-110 active:translate-y-0.5 cursor-pointer flex flex-col items-center justify-center"
            >
              <span>GO — START TRAVEL MODE</span>
              <span className="font-mono text-[10px] font-normal opacity-90 normal-case">
                Auto-zooms to aircraft &amp; live GPS telemetry
              </span>
            </button>

            <button
              type="button"
              onClick={() => onLaunchTravelMode(true)}
              className="w-full py-3 px-4 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-base font-bold uppercase tracking-wider shadow-md hover:brightness-105 active:translate-y-0.5 cursor-pointer flex flex-col items-center justify-center"
            >
              <span className="flex items-center gap-1.5">
                <Play className="w-4 h-4 fill-current" />
                GO + TEST FLIGHT SIM
              </span>
              <span className="font-mono text-[10px] font-normal opacity-85 normal-case">
                Local simulation only — no signals transmitted
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
