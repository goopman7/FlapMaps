import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Fuel,
  Gauge,
  Moon,
  Navigation,
  Plane,
  Play,
  Radio,
  ShieldCheck,
  Square,
  Sun,
  Wind,
  Wrench,
} from 'lucide-react';
import { formatDurationCompact, type DaylightStatus, type WindComponents } from '../lib/flightPhysics';

export type WindowMode = 'full' | 'split' | 'pip';
export type FlightMode = 'planning' | 'travel';

export interface TelemetryState {
  groundSpeedMph: number;
  groundSpeedKts: number;
  altitudeMslFt: number;
  altitudeAglFt: number;
  headingDeg: number;
  windSpeedKts: number;
  windDirDeg: number;
  windComponents: WindComponents;
  fuelRemainingGal: number;
  safeRangeMiles: number;
  liveMpg: number;
  daylight: DaylightStatus;
  distanceToDestMi: number;
  etaMinutes: number;
  nextPitStopCode: string;
  nextPitStopDistMi: number;
  dataFreshness: 'FRESH' | 'AGING' | 'STALE';
  activeAlert: {
    level: 'CAUTION' | 'DANGER';
    kind: 'MOUNTAIN_ROTOR' | 'DAYLIGHT';
    message: string;
  } | null;
}

interface DashClusterProps {
  aircraftName: string;
  flightMode: FlightMode;
  isSimulating: boolean;
  telemetry: TelemetryState;
  windowMode: WindowMode;
  theme: 'day' | 'night';
  proLayer: boolean;
  onToggleTheme: () => void;
  onTogglePro: () => void;
  onWindowModeChange: (mode: WindowMode) => void;
  onOpenHangar: () => void;
  onOpenPreflight: () => void;
  onEndTrip: () => void;
  onToggleSimulate: () => void;
  onEmergencyDivert: () => void;
  onTapRefueled: () => void;
}

export function DashCluster({
  aircraftName,
  flightMode,
  isSimulating,
  telemetry,
  windowMode,
  theme,
  proLayer,
  onToggleTheme,
  onTogglePro,
  onWindowModeChange,
  onOpenHangar,
  onOpenPreflight,
  onEndTrip,
  onToggleSimulate,
  onEmergencyDivert,
  onTapRefueled,
}: DashClusterProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [alertExpanded, setAlertExpanded] = useState(false);

  const daylightColor =
    telemetry.daylight.severity === 'danger'
      ? 'text-[#ff5c5c]'
      : telemetry.daylight.severity === 'caution'
      ? 'text-[var(--runway-yellow)]'
      : 'text-[#4ade80]';

  const rangeTight = telemetry.distanceToDestMi > telemetry.safeRangeMiles;

  // Compact Picture-in-Picture HUD
  if (windowMode === 'pip') {
    return (
      <div className="enamel-plate rounded-xl p-2.5 w-64 space-y-2 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-xs font-bold tracking-widest uppercase truncate">
            FLAPMAPS · {flightMode === 'travel' ? 'TRAVEL' : 'PIP'}
          </span>
          <button
            onClick={() => onWindowModeChange('full')}
            className="px-2 py-0.5 rounded bg-[var(--tower-teal)] text-white font-display text-[10px] font-bold uppercase cursor-pointer"
          >
            EXPAND
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-center">
          <div className="split-flap px-2 py-1">
            <div className="text-[9px] opacity-70">SPEED</div>
            <div className="text-sm font-bold">{telemetry.groundSpeedMph} MPH</div>
          </div>
          <div className="split-flap px-2 py-1">
            <div className="text-[9px] opacity-70">ALT AGL</div>
            <div className="text-sm font-bold">{telemetry.altitudeAglFt} FT</div>
          </div>
          <div className="split-flap px-2 py-1">
            <div className="text-[9px] opacity-70">RANGE</div>
            <div className="text-sm font-bold">{telemetry.safeRangeMiles} MI</div>
          </div>
          <div className="split-flap px-2 py-1">
            <div className="text-[9px] opacity-70">{telemetry.daylight.shortLabel}</div>
            <div className={`text-sm font-bold ${daylightColor}`}>
              {formatDurationCompact(telemetry.daylight.minutesRemaining)}
            </div>
          </div>
        </div>
        <button
          onClick={onEmergencyDivert}
          className="w-full py-1 rounded bg-[var(--aviation-red)] text-white font-display text-xs font-bold uppercase cursor-pointer"
        >
          1-TAP DIVERT
        </button>
      </div>
    );
  }

  return (
    <header className="enamel-plate rounded-xl px-2.5 py-2 space-y-2 shrink-0 relative z-30">
      {/* Row 1: Single Slim Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="px-2 py-0.5 rounded bg-[var(--border-bezel)] text-[var(--runway-yellow)] font-display text-xs font-bold tracking-widest uppercase">
            FLAPMAPS
          </span>

          {/* Aircraft Hangar / Icon Picker Trigger */}
          <button
            onClick={onOpenHangar}
            title="Change aircraft icon, color, fuel tanks, and wingspan"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-[var(--runway-yellow)]/25 text-xs font-display font-bold uppercase tracking-wide cursor-pointer max-w-[180px] sm:max-w-[230px]"
          >
            <Plane className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
            <span className="truncate">{aircraftName}</span>
          </button>

          {/* Primary Launch / Travel Status Pill */}
          {flightMode === 'planning' ? (
            <button
              onClick={onOpenPreflight}
              className="flex items-center gap-1.5 px-3 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-xs font-bold uppercase tracking-wider shadow cursor-pointer hover:brightness-110"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              RISK CHECK &amp; GO
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-xs font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                {isSimulating ? 'TRAVEL · SIM' : 'TRAVEL MODE'}
              </span>
              <button
                onClick={onEndTrip}
                className="flex items-center gap-1 px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--border-bezel)] text-white font-display text-xs font-bold uppercase cursor-pointer hover:bg-[var(--aviation-red)]"
              >
                <Square className="w-3 h-3 fill-current" />
                END TRIP
              </button>
            </div>
          )}

          {/* Compact Expandable Mountain Wind / Daylight Chip */}
          {telemetry.activeAlert && (
            <button
              onClick={() => setAlertExpanded((v) => !v)}
              className={`flex items-center gap-1 px-2 py-1 rounded border-2 border-[var(--border-bezel)] font-display text-[11px] font-bold uppercase cursor-pointer ${
                telemetry.activeAlert.level === 'DANGER'
                  ? 'bg-[var(--aviation-red)] text-white'
                  : 'bg-[var(--runway-yellow)] text-[#111317]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">
                {telemetry.activeAlert.kind === 'MOUNTAIN_ROTOR' ? 'MTN WIND' : 'DAYLIGHT'}
              </span>
              <ChevronDown
                className={`w-3 h-3 transition-transform ${alertExpanded ? 'rotate-180' : ''}`}
              />
            </button>
          )}
        </div>

        {/* Right Controls: Only Essential Buttons + Clean Tools Menu */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleSimulate}
            title="Test live moving map and centered follow-cam from desktop"
            className={`flex items-center gap-1 px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] font-display text-xs font-bold uppercase cursor-pointer ${
              isSimulating
                ? 'bg-[var(--runway-yellow)] text-[#111317]'
                : 'bg-[var(--bg-chassis)] hover:bg-[var(--tower-teal)]/15'
            }`}
          >
            <Play className="w-3 h-3 fill-current" />
            {isSimulating ? 'STOP SIM' : 'SIM FLIGHT'}
          </button>

          <button
            onClick={onEmergencyDivert}
            className="flex items-center gap-1 px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--aviation-red)] text-white font-display text-xs font-bold uppercase cursor-pointer hover:brightness-110"
          >
            <Radio className="w-3.5 h-3.5" />
            DIVERT
          </button>

          {/* Grouped Secondary Controls Popover */}
          <div className="relative">
            <button
              onClick={() => setToolsOpen((o) => !o)}
              className="flex items-center gap-1 px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-xs font-bold uppercase cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">TOOLS</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {toolsOpen && (
              <div className="absolute right-0 mt-1.5 w-52 enamel-plate rounded-xl p-2 space-y-1.5 z-50 shadow-2xl">
                <button
                  onClick={() => {
                    onToggleTheme();
                    setToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    {theme === 'day' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    {theme === 'day' ? 'Night Cockpit' : 'Day Cockpit'}
                  </span>
                  <span className="text-[10px] opacity-70 uppercase">{theme}</span>
                </button>

                <button
                  onClick={() => {
                    onTogglePro();
                    setToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span>Airspace / Pro Layer</span>
                  <span className="text-[10px] font-mono uppercase">{proLayer ? 'ON' : 'STD'}</span>
                </button>

                <button
                  onClick={() => {
                    onTapRefueled();
                    setToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--runway-yellow)] text-[#111317] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Fuel className="w-3.5 h-3.5" />
                    Tap Refueled (Full)
                  </span>
                </button>

                <div className="pt-1 border-t border-[var(--border-bezel)]/30">
                  <div className="text-[10px] font-display font-bold uppercase opacity-70 mb-1">
                    HUD Layout
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['full', 'split', 'pip'] as WindowMode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => {
                          onWindowModeChange(m);
                          setToolsOpen(false);
                        }}
                        className={`py-1 rounded border border-[var(--border-bezel)] font-display text-[10px] font-bold uppercase cursor-pointer ${
                          windowMode === m
                            ? 'bg-[var(--tower-teal)] text-white'
                            : 'bg-[var(--bg-chassis)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Expandable Alert Advisory (Hidden by default to prevent header clutter) */}
      {alertExpanded && telemetry.activeAlert && (
        <div
          className={`px-3 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] text-xs font-mono flex items-center justify-between gap-2 ${
            telemetry.activeAlert.level === 'DANGER'
              ? 'bg-[var(--aviation-red)] text-white'
              : 'bg-[#1a1e24] text-[var(--runway-yellow)]'
          }`}
        >
          <span>{telemetry.activeAlert.message}</span>
          <button
            onClick={() => setAlertExpanded(false)}
            className="underline text-[11px] font-bold shrink-0 cursor-pointer"
          >
            DISMISS
          </button>
        </div>
      )}

      {/* Row 2: Telemetry Split-Flap Strip (5 Live Gauges in Travel Mode, 4 Compact in Planning Mode) */}
      <div
        className={`grid gap-1.5 ${
          flightMode === 'travel'
            ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
            : 'grid-cols-2 lg:grid-cols-4'
        }`}
      >
        {/* 1. SPEED & ETA (Prominent in Travel Mode) */}
        {flightMode === 'travel' && (
          <div className="split-flap px-2.5 py-1.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] opacity-75">
              <span className="flex items-center gap-1">
                <Gauge className="w-3 h-3 text-[var(--runway-yellow)]" />
                GROUND SPEED
              </span>
              <span>HDG {telemetry.headingDeg.toString().padStart(3, '0')}°</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-lg sm:text-xl font-bold tracking-tight">
                {telemetry.groundSpeedMph} <span className="text-xs font-normal opacity-80">MPH</span>
              </span>
              <span className="text-[11px] text-[var(--runway-yellow)] font-bold">
                {telemetry.groundSpeedKts} KT
              </span>
            </div>
            <div className="text-[10px] opacity-75 truncate">
              DEST {telemetry.distanceToDestMi} MI · ETA {formatDurationCompact(telemetry.etaMinutes)}
            </div>
          </div>
        )}

        {/* 2. ALTITUDE */}
        <div className="split-flap px-2.5 py-1.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] opacity-75">
            <span>ALTITUDE AGL</span>
            <span className="font-mono">MSL {telemetry.altitudeMslFt} FT</span>
          </div>
          <div className="text-lg sm:text-xl font-bold tracking-tight">
            {telemetry.altitudeAglFt} <span className="text-xs font-normal opacity-80">FT</span>
          </div>
          <div className="text-[10px] opacity-75 truncate">
            {flightMode === 'travel'
              ? `NEXT STOP: ${telemetry.nextPitStopCode} (${telemetry.nextPitStopDistMi} MI)`
              : `CRUISE ${telemetry.groundSpeedMph} MPH · HDG ${telemetry.headingDeg.toString().padStart(3, '0')}°`}
          </div>
        </div>

        {/* 3. WIND SPEED & DIRECTION */}
        <div className="split-flap px-2.5 py-1.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] opacity-75">
            <span className="flex items-center gap-1">
              <Wind className="w-3 h-3 text-[#38bdf8]" />
              WIND
            </span>
            <span>FROM {telemetry.windDirDeg.toString().padStart(3, '0')}°</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-lg sm:text-xl font-bold tracking-tight">
              {telemetry.windSpeedKts} <span className="text-xs font-normal opacity-80">KT</span>
            </span>
            <span
              title={`Wind blowing toward ${telemetry.windComponents.blowTowardDeg}°`}
              className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white/10 border border-white/20"
            >
              <Navigation
                className="w-3.5 h-3.5 text-[#38bdf8]"
                style={{ transform: `rotate(${telemetry.windComponents.blowTowardDeg}deg)` }}
              />
            </span>
          </div>
          <div className="text-[10px] text-[#7dd3fc] truncate">{telemetry.windComponents.summary}</div>
        </div>

        {/* 4. FUEL & RANGE */}
        <div className="split-flap px-2.5 py-1.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] opacity-75">
            <span>FUEL / SAFE RANGE</span>
            <span>{telemetry.liveMpg} MPG</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span
              className={`text-lg sm:text-xl font-bold tracking-tight ${
                rangeTight ? 'text-[var(--runway-yellow)]' : ''
              }`}
            >
              {telemetry.safeRangeMiles} <span className="text-xs font-normal opacity-80">MI</span>
            </span>
            <span className="text-[11px] opacity-85">{telemetry.fuelRemainingGal.toFixed(1)} GAL</span>
          </div>
          <div className="text-[10px] opacity-75 truncate">
            {rangeTight ? 'PIT STOP REQUIRED FOR LEG' : 'DEST INSIDE SAFE RESERVE'}
          </div>
        </div>

        {/* 5. LEGAL SUNRISE / SUNSET (Time-of-day dynamic) */}
        <div className="split-flap px-2.5 py-1.5 flex flex-col justify-between col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-[10px] opacity-75">
            <span>{telemetry.daylight.label}</span>
            <span>{telemetry.daylight.targetTimeFormatted}</span>
          </div>
          <div className={`text-lg sm:text-xl font-bold tracking-tight ${daylightColor}`}>
            {formatDurationCompact(telemetry.daylight.minutesRemaining)}
            <span className="text-xs font-normal opacity-80 ml-1">REM</span>
          </div>
          <div className="text-[10px] opacity-75 truncate">
            {telemetry.daylight.isLegalNow
              ? 'PART 103 LEGAL DAYLIGHT ACTIVE'
              : 'NIGHT — WAIT FOR LEGAL SUNRISE'}
          </div>
        </div>
      </div>
    </header>
  );
}
