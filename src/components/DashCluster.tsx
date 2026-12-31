import React from 'react';
import {
  AlertTriangle,
  Compass,
  Fuel,
  Moon,
  Mountain,
  Navigation,
  Plane,
  ShieldAlert,
  Sun,
  Sunset,
  Wind,
} from 'lucide-react';

export type WindowMode = 'full' | 'split' | 'pip';

export interface TelemetryState {
  groundSpeedMph: number;
  altitudeMslFt: number;
  altitudeAglFt: number;
  headingDeg: number;
  windSpeedKts: number;
  windDirDeg: number;
  fuelRemainingGal: number;
  safeRangeMiles: number;
  liveMpg: number;
  minutesToSunset: number;
  nextPitStopCode: string;
  nextPitStopDistMi: number;
  dataFreshness: 'FRESH' | 'AGING' | 'STALE';
  activeAlert: {
    level: 'CAUTION' | 'DANGER';
    kind: 'MOUNTAIN_ROTOR' | 'AIRSPACE' | 'FUEL' | 'DAYLIGHT';
    message: string;
  } | null;
}

interface DashClusterProps {
  aircraftName: string;
  telemetry: TelemetryState;
  windowMode: WindowMode;
  theme: 'day' | 'night';
  proLayer: boolean;
  onToggleTheme: () => void;
  onTogglePro: () => void;
  onWindowModeChange: (mode: WindowMode) => void;
  onOpenHangar: () => void;
  onOpenPreflight: () => void;
  onEmergencyDivert: () => void;
  onTapRefueled: () => void;
}

function SplitFlapGauge({
  label,
  value,
  unit,
  subtext,
  compact = false,
}: {
  label: string;
  value: string;
  unit: string;
  subtext?: string;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-col min-w-0">
      <span className="font-display text-[11px] font-bold tracking-[0.14em] uppercase opacity-80 mb-0.5 truncate">
        {label}
      </span>
      <div className={`split-flap flex items-baseline justify-center gap-1 px-2 ${compact ? 'py-1' : 'py-2'}`}>
        <span className={`font-bold leading-none ${compact ? 'text-lg' : 'text-2xl sm:text-3xl'}`}>
          {value}
        </span>
        <span className="text-[10px] font-bold uppercase opacity-80">{unit}</span>
      </div>
      {subtext && !compact && (
        <span className="mt-1 text-[11px] font-mono font-bold opacity-85 truncate">{subtext}</span>
      )}
    </div>
  );
}

export const DashCluster: React.FC<DashClusterProps> = ({
  aircraftName,
  telemetry,
  windowMode,
  theme,
  proLayer,
  onToggleTheme,
  onTogglePro,
  onWindowModeChange,
  onOpenHangar,
  onOpenPreflight,
  onEmergencyDivert,
  onTapRefueled,
}) => {
  const sunsetHours = Math.floor(telemetry.minutesToSunset / 60);
  const sunsetMins = telemetry.minutesToSunset % 60;
  const sunsetFormatted =
    telemetry.minutesToSunset > 0
      ? `${sunsetHours}H ${String(sunsetMins).padStart(2, '0')}M`
      : 'PAST';

  if (windowMode === 'pip') {
    return (
      <div className="enamel-plate w-64 rounded-lg p-2.5 select-none shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-1.5 mb-2">
          <span className="font-display text-xs font-bold tracking-widest uppercase">
            FLAPMAPS HUD
          </span>
          <button
            onClick={() => onWindowModeChange('full')}
            className="text-[10px] font-display font-bold uppercase px-1.5 py-0.5 border-2 border-[var(--border-bezel)] rounded bg-[var(--bg-chassis)] cursor-pointer"
          >
            EXPAND
          </button>
        </div>

        {telemetry.activeAlert && (
          <div
            className={`mb-2 rounded p-1 ${
              telemetry.activeAlert.level === 'DANGER'
                ? 'runway-stripe-danger'
                : 'runway-stripe-caution'
            }`}
          >
            <div className="bg-[#111317] text-white text-[11px] font-bold px-2 py-1 rounded-sm flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#f5b700] shrink-0" />
              <span className="truncate">{telemetry.activeAlert.message}</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5">
          <SplitFlapGauge label="GS" value={String(telemetry.groundSpeedMph)} unit="MPH" compact />
          <SplitFlapGauge label="AGL" value={String(telemetry.altitudeAglFt)} unit="FT" compact />
          <SplitFlapGauge label="HDG" value={String(telemetry.headingDeg).padStart(3, '0')} unit="°" compact />
        </div>
      </div>
    );
  }

  if (windowMode === 'split') {
    return (
      <div className="enamel-plate rounded-lg p-2 select-none">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display text-xs font-bold tracking-[0.15em] uppercase px-2 py-0.5 bg-[var(--tower-teal)] text-white rounded-sm shrink-0">
              FLAPMAPS
            </span>
            <span className="font-mono text-xs font-bold truncate">
              {telemetry.nextPitStopCode} • {telemetry.nextPitStopDistMi} MI
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onToggleTheme}
              className="p-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
              title="Toggle Daylight / Night Mode"
            >
              {theme === 'day' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => onWindowModeChange('full')}
              className="px-2 py-0.5 text-xs font-display font-bold tracking-wider uppercase rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            >
              FULL
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <SplitFlapGauge label="GROUNDSPEED" value={String(telemetry.groundSpeedMph)} unit="MPH" compact />
          <SplitFlapGauge label="ALTITUDE AGL" value={String(telemetry.altitudeAglFt)} unit="FT" compact />
          <SplitFlapGauge label="SAFE RANGE" value={String(telemetry.safeRangeMiles)} unit="MI" compact />
        </div>
      </div>
    );
  }

  return (
    <section className="enamel-plate rounded-xl p-2.5 sm:p-3.5 select-none space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--border-bezel)] pb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-2.5 py-0.5 bg-[var(--tower-teal)] text-white font-display font-bold tracking-[0.18em] text-base uppercase rounded-sm border-2 border-[var(--border-bezel)]">
            FLAPMAPS
          </div>
          <button
            onClick={onOpenHangar}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] text-xs font-display font-bold tracking-wider uppercase cursor-pointer"
          >
            <Plane className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
            <span className="max-w-[160px] truncate">{aircraftName}</span>
          </button>
          <button
            onClick={onOpenPreflight}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] text-xs font-display font-bold tracking-wider uppercase cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            RISK CHECK
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={onTogglePro}
            className={`px-2 py-1 text-xs font-display font-bold tracking-wider uppercase rounded border-2 border-[var(--border-bezel)] cursor-pointer ${
              proLayer ? 'bg-[var(--runway-yellow)] text-[#111317]' : 'bg-[var(--bg-chassis)]'
            }`}
          >
            {proLayer ? 'PRO: ON' : 'EASY VIEW'}
          </button>
          <button
            onClick={onToggleTheme}
            className="flex items-center gap-1 px-2 py-1 text-xs font-display font-bold tracking-wider uppercase rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
          >
            {theme === 'day' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{theme === 'day' ? 'NIGHT' : 'DAY'}</span>
          </button>
          <button
            onClick={() => onWindowModeChange('split')}
            className="px-2 py-1 text-xs font-display font-bold tracking-wider uppercase rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
          >
            SPLIT
          </button>
          <button
            onClick={() => onWindowModeChange('pip')}
            className="px-2 py-1 text-xs font-display font-bold tracking-wider uppercase rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
          >
            PIP
          </button>
        </div>
      </div>

      {telemetry.activeAlert && (
        <div
          className={`rounded-md p-1 ${
            telemetry.activeAlert.level === 'DANGER'
              ? 'runway-stripe-danger'
              : 'runway-stripe-caution'
          }`}
        >
          <div className="bg-[#111317] text-white px-2.5 py-1.5 rounded-sm flex items-center gap-2">
            {telemetry.activeAlert.kind === 'MOUNTAIN_ROTOR' ? (
              <Mountain className="w-4 h-4 text-[#f5b700] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#ff3b30] shrink-0" />
            )}
            <div className="text-xs font-bold leading-snug">
              <span className="font-display tracking-widest uppercase text-[#f5b700] mr-1.5">
                {telemetry.activeAlert.kind.replace('_', ' ')}:
              </span>
              {telemetry.activeAlert.message}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <SplitFlapGauge
          label="GROUNDSPEED"
          value={String(telemetry.groundSpeedMph)}
          unit="MPH"
          subtext={`HDG ${String(telemetry.headingDeg).padStart(3, '0')}°`}
        />
        <SplitFlapGauge
          label="ALTITUDE AGL"
          value={String(telemetry.altitudeAglFt)}
          unit="FT"
          subtext={`MSL ${telemetry.altitudeMslFt} FT`}
        />
        <SplitFlapGauge
          label="WIND EST"
          value={String(telemetry.windSpeedKts)}
          unit="KT"
          subtext={`FROM ${String(telemetry.windDirDeg).padStart(3, '0')}°`}
        />
        <SplitFlapGauge
          label="FUEL / RANGE"
          value={String(telemetry.safeRangeMiles)}
          unit="MI"
          subtext={`${telemetry.fuelRemainingGal.toFixed(1)} GAL • ${telemetry.liveMpg} MPG`}
        />
        <SplitFlapGauge
          label="LEGAL SUNSET"
          value={sunsetFormatted}
          unit={telemetry.minutesToSunset > 0 ? 'REM' : ''}
          subtext={`NEXT: ${telemetry.nextPitStopCode} (${telemetry.nextPitStopDistMi} MI)`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-3 text-[11px] font-mono font-bold opacity-90 flex-wrap">
          <span className="flex items-center gap-1">
            <Compass className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
            GPS ACTIVE
          </span>
          <span className="flex items-center gap-1">
            <Wind className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
            DATA: {telemetry.dataFreshness}
          </span>
          <span className="hidden sm:flex items-center gap-1">
            <Navigation className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
            STOP {telemetry.nextPitStopCode}
          </span>
          <span className="hidden md:flex items-center gap-1">
            <Sunset className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
            VFR DAYLIGHT TRACKER
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onTapRefueled}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display font-bold tracking-wider text-xs sm:text-sm uppercase cursor-pointer"
          >
            <Fuel className="w-4 h-4" />
            TAP REFUELED
          </button>
          <button
            onClick={onEmergencyDivert}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border-2 border-[var(--border-bezel)] bg-[var(--aviation-red)] text-white font-display font-bold tracking-wider text-xs sm:text-sm uppercase cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            1-TAP DIVERT
          </button>
        </div>
      </div>
    </section>
  );
};
