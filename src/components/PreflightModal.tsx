import React from 'react';
import { Cloud, Gauge, Mountain, ShieldAlert, X } from 'lucide-react';
import {
  type AircraftProfile,
  type WeatherConditions,
  assessMountainWindHazard,
  evaluatePreflightRisk,
} from '../lib/flightPhysics';

interface PreflightModalProps {
  profile: AircraftProfile;
  weather: WeatherConditions;
  onUpdateWeather: (wx: WeatherConditions) => void;
  onClose: () => void;
}

export const PreflightModal: React.FC<PreflightModalProps> = ({
  profile,
  weather,
  onUpdateWeather,
  onClose,
}) => {
  const risk = evaluatePreflightRisk(profile, weather);
  const mtn = assessMountainWindHazard(profile, weather.windSpeedKts, weather.windDirectionDeg, 55, 800);

  const badgeColor =
    risk.status === 'NO_GO'
      ? 'bg-[var(--aviation-red)] text-white'
      : risk.status === 'CAUTION'
      ? 'bg-[var(--runway-yellow)] text-[#111317]'
      : 'bg-[var(--radar-green)] text-white';

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
      <div className="enamel-plate w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[var(--tower-teal)]" />
            <h2 className="font-display text-xl font-bold tracking-wider uppercase">
              PREFLIGHT WEATHER &amp; RISK METER
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Score Header */}
        <div className="flex items-center justify-between p-3 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]">
          <div>
            <div className="font-display text-xs font-bold tracking-widest uppercase opacity-75">
              PREFLIGHT RISK SCORE ({profile.name})
            </div>
            <div className="font-mono text-3xl font-bold">{risk.score} / 100</div>
          </div>
          <span className={`px-4 py-2 rounded font-display text-lg font-bold tracking-widest uppercase border-2 border-[var(--border-bezel)] ${badgeColor}`}>
            {risk.status.replace('_', '-')}
          </span>
        </div>

        {/* Hidden Atmospheric Killers */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]">
            <Cloud className="w-4 h-4 mx-auto mb-1 text-[var(--tower-teal)]" />
            <div className="font-display text-[10px] font-bold uppercase opacity-75">EST. CLOUD BASE</div>
            <div className="font-mono text-sm font-bold">{risk.atmo.estimatedCloudBaseFtAgl} FT</div>
          </div>
          <div className="p-2.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]">
            <Gauge className="w-4 h-4 mx-auto mb-1 text-[var(--tower-teal)]" />
            <div className="font-display text-[10px] font-bold uppercase opacity-75">DENSITY ALT</div>
            <div className="font-mono text-sm font-bold">{risk.atmo.densityAltitudeFt} FT</div>
          </div>
          <div className="p-2.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]">
            <ShieldAlert className="w-4 h-4 mx-auto mb-1 text-[var(--tower-teal)]" />
            <div className="font-display text-[10px] font-bold uppercase opacity-75">CARB ICING</div>
            <div className="font-mono text-sm font-bold">{risk.atmo.carbIcingRisk}</div>
          </div>
        </div>

        {/* Mountain Ridge Wave Detector */}
        <div className="p-3 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] space-y-1">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-display text-xs font-bold tracking-wider uppercase">
              <Mountain className="w-4 h-4 text-[var(--tower-teal)]" />
              NEARBY MOUNTAIN WAVE &amp; ROTOR STATUS
            </span>
            <span className="font-mono text-xs font-bold">
              Cross-Ridge: {mtn.crossRidgeKts} KT ({mtn.level.replace('_', ' ')})
            </span>
          </div>
          <p className="text-xs opacity-90">
            {mtn.spokenAlert ?? 'Winds are calm or parallel to local ridgelines — minimal mechanical wave risk.'}
          </p>
        </div>

        {/* Flagged Reasons */}
        {risk.reasons.length > 0 && (
          <ul className="space-y-1 text-xs font-bold list-disc pl-5">
            {risk.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        )}

        {/* Quick Local Weather Simulator / Override */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t-2 border-[var(--border-bezel)] pt-3 text-xs">
          <label className="flex flex-col gap-1 font-bold">
            <span>Wind (kt)</span>
            <input
              type="number"
              value={weather.windSpeedKts}
              onChange={(e) => onUpdateWeather({ ...weather, windSpeedKts: Number(e.target.value) })}
              className="px-2 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            <span>Gusts (kt)</span>
            <input
              type="number"
              value={weather.windGustKts}
              onChange={(e) => onUpdateWeather({ ...weather, windGustKts: Number(e.target.value) })}
              className="px-2 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            <span>Wind Dir (°)</span>
            <input
              type="number"
              value={weather.windDirectionDeg}
              onChange={(e) => onUpdateWeather({ ...weather, windDirectionDeg: Number(e.target.value) })}
              className="px-2 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            <span>Temp (°C)</span>
            <input
              type="number"
              value={weather.tempC}
              onChange={(e) => onUpdateWeather({ ...weather, tempC: Number(e.target.value) })}
              className="px-2 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
