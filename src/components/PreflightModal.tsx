import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  ShieldCheck,
  Wind,
  X,
} from 'lucide-react';
import {
  assessMountainWindHazard,
  checkVfrWeatherMinimums,
  computeDensityAltitudeFt,
  formatDurationCompact,
  getDaylightStatus,
  type AircraftProfile,
  type WeatherConditions,
} from '../lib/flightPhysics';
import { formatMagneticVariation, type FeedVerificationStatus } from '../lib/liveFeeds';

interface PreflightModalProps {
  profile: AircraftProfile;
  weather: WeatherConditions;
  position: [number, number];
  routeMiles: number;
  safeRangeMiles: number;
  pitStopCount: number;
  feedStatus: FeedVerificationStatus;
  weatherSourceLabel: string;
  activeTfrHits: string[];
  isHeadwindExcessive: boolean;
  windCorrectedGsMph: number;
  onUpdateWeather: (updated: WeatherConditions) => void;
  onLaunchTravelMode: (startSim: boolean) => void;
  onClose: () => void;
}

export function PreflightModal({
  profile,
  weather,
  position,
  routeMiles,
  safeRangeMiles,
  pitStopCount,
  feedStatus,
  weatherSourceLabel,
  activeTfrHits,
  isHeadwindExcessive,
  windCorrectedGsMph,
  onUpdateWeather,
  onLaunchTravelMode,
  onClose,
}: PreflightModalProps) {
  const [checks, setChecks] = useState({
    airspace: false,
    fuel: false,
    weather: false,
  });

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
          <span>Weather/Terrain: {weatherSourceLabel}</span>
          <span>
            Ground Elev: {weather.fieldElevationFt} FT · Est GS: {windCorrectedGsMph} MPH
          </span>
        </div>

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
              type="number"
              min={0}
              max={60}
              value={weather.windSpeedKts}
              onChange={(e) =>
                onUpdateWeather({ ...weather, windSpeedKts: Number(e.target.value) || 0 })
              }
              className="mt-1 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Wind Dir (°)
            </span>
            <input
              type="number"
              min={0}
              max={360}
              value={weather.windDirectionDeg}
              onChange={(e) =>
                onUpdateWeather({ ...weather, windDirectionDeg: Number(e.target.value) % 360 })
              }
              className="mt-1 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Temp (°C)
            </span>
            <input
              type="number"
              min={-20}
              max={50}
              value={weather.tempC}
              onChange={(e) => onUpdateWeather({ ...weather, tempC: Number(e.target.value) || 0 })}
              className="mt-1 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Vis (SM)
            </span>
            <input
              type="number"
              min={1}
              max={15}
              value={weather.visibilitySm}
              onChange={(e) =>
                onUpdateWeather({ ...weather, visibilitySm: Number(e.target.value) || 1 })
              }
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
