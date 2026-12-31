import { memo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  Compass,
  Download,
  Eye,
  EyeOff,
  FileText,
  Fuel,
  Gauge,
  Layers,
  LocateFixed,
  MapPin,
  Moon,
  Plane,
  Play,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Square,
  Sun,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type { FeedVerificationStatus } from '../lib/liveFeeds';
import {
  formatDurationCompact,
  type AircraftProfile,
  type DaylightStatus,
  type WindComponents,
} from '../lib/flightPhysics';

export type WindowMode = 'full' | 'split' | 'pip';
export type FlightMode = 'planning' | 'travel';

export interface TelemetryState {
  groundSpeedMph: number;
  groundSpeedKts: number;
  altitudeMslFt: number;
  altitudeAglFt: number;
  terrainElevationFt: number;
  glideRadiusMiles: number;
  headingDeg: number;
  headingRefLabel: 'MAG' | 'TRUE';
  magneticVariationLabel: string;
  windCorrectionAngleDeg: number;
  windSpeedKts: number;
  windDirDeg: number;
  windComponents: WindComponents;
  fuelRemainingGal: number;
  fuelPercent: number;
  fuelCalibrationFactor: number;
  fuelFlightsLogged: number;
  isLowFuel: boolean;
  isCriticalFuel: boolean;
  safeRangeMiles: number;
  liveMpg: number;
  daylight: DaylightStatus;
  etaPastSunset: boolean;
  distanceToDestMi: number;
  etaMinutes: number;
  nextPitStopCode: string;
  nextPitStopName: string;
  nextPitStopDistMi: number;
  nextPitStopFeeLabel: string;
  dataFreshness: 'FRESH' | 'AGING' | 'STALE';
  feedStatus: FeedVerificationStatus;
  feedStatusNote: string;
  isOffline: boolean;
  offlineCacheLabel: string | null;
  gpsStatus: 'live' | 'paused' | 'denied';
  activeAlert: {
    level: 'CAUTION' | 'DANGER';
    kind: 'MOUNTAIN_ROTOR' | 'DAYLIGHT' | 'FUEL';
    message: string;
    emergencyDirections?: string | null;
  } | null;
}

interface DashClusterProps {
  aircraftName: string;
  aircraftCategory: AircraftProfile['category'];
  flightMode: FlightMode;
  isSimulating: boolean;
  telemetry: TelemetryState;
  windowMode: WindowMode;
  theme: 'day' | 'night';
  nightHighContrast: boolean;
  satelliteMap: boolean;
  hudVisible: boolean;
  toolsOpen: boolean;
  includeBackcountryLzs: boolean;
  personalLzCount: number;
  logbookCount: number;
  gpsEnabled: boolean;
  proLayer: boolean;
  beginnerEasyLabels: boolean;
  showGlideRing: boolean;
  autoSnapLanding: boolean;
  autoDivertLowFuel: boolean;
  avoidControlledAirspace: boolean;
  emergencyDirectionsEnabled: boolean;
  useMagneticHeading: boolean;
  audioAlertsEnabled: boolean;
  onToggleTheme: () => void;
  onToggleNightHighContrast: () => void;
  onToggleSatelliteMap: () => void;
  onToggleHudVisible: () => void;
  onSetToolsOpen: (open: boolean) => void;
  onToggleBackcountryLzs: () => void;
  onOpenPersonalLzs: () => void;
  onOpenLogbook: () => void;
  onToggleGps: () => void;
  onTogglePro: () => void;
  onToggleBeginnerLabels: () => void;
  onToggleGlideRing: () => void;
  onToggleAutoSnapLanding: () => void;
  onToggleAutoDivertLowFuel: () => void;
  onToggleAvoidControlledAirspace: () => void;
  onToggleEmergencyDirections: () => void;
  onToggleMagneticHeading: () => void;
  onToggleAudioAlerts: () => void;
  onCacheRouteOffline: () => void;
  onOpenSupportModal: () => void;
  onWindowModeChange: (mode: WindowMode) => void;
  onOpenHangar: () => void;
  onOpenPreflight: () => void;
  onOpenGuide: () => void;
  onEndTrip: () => void;
  onToggleSimulate: () => void;
  onEmergencyDivert: () => void;
  onTapRefueled: () => void;
}

export const DashCluster = memo(function DashCluster({
  aircraftName,
  aircraftCategory,
  flightMode,
  isSimulating,
  telemetry,
  windowMode,
  theme,
  nightHighContrast,
  satelliteMap,
  hudVisible,
  toolsOpen,
  includeBackcountryLzs,
  personalLzCount,
  logbookCount,
  gpsEnabled,
  proLayer,
  beginnerEasyLabels,
  showGlideRing,
  autoSnapLanding,
  autoDivertLowFuel,
  avoidControlledAirspace,
  emergencyDirectionsEnabled,
  useMagneticHeading,
  audioAlertsEnabled,
  onToggleTheme,
  onToggleNightHighContrast,
  onToggleSatelliteMap,
  onToggleHudVisible,
  onSetToolsOpen,
  onToggleBackcountryLzs,
  onOpenPersonalLzs,
  onOpenLogbook,
  onToggleGps,
  onTogglePro,
  onToggleBeginnerLabels,
  onToggleGlideRing,
  onToggleAutoSnapLanding,
  onToggleAutoDivertLowFuel,
  onToggleAvoidControlledAirspace,
  onToggleEmergencyDirections,
  onToggleMagneticHeading,
  onToggleAudioAlerts,
  onCacheRouteOffline,
  onOpenSupportModal,
  onWindowModeChange,
  onOpenHangar,
  onOpenPreflight,
  onOpenGuide,
  onEndTrip,
  onToggleSimulate,
  onEmergencyDivert,
  onTapRefueled,
}: DashClusterProps) {
  const [alertExpanded, setAlertExpanded] = useState(false);

  const isPart103Class = aircraftCategory === 'part103' || aircraftCategory === 'paramotor';

  const daylightColor =
    telemetry.daylight.severity === 'danger' || telemetry.etaPastSunset
      ? 'text-[#ff5c5c]'
      : telemetry.daylight.severity === 'caution'
      ? 'text-[var(--runway-yellow)]'
      : 'text-[#4ade80]';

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
            <div className="text-[9px] opacity-70">HEIGHT</div>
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
          DIVERT / EMERGENCY
        </button>
      </div>
    );
  }

  return (
    <header className="rounded-xl px-2 py-1.5 bg-[#121822] text-[#f8fafc] border-2 border-[var(--border-bezel)] shadow-md shrink-0 relative z-30 max-w-full">
      {/* Ultra-Slim Single-Row Integrated Cockpit Top Bar */}
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        {/* Left: Brand + Aircraft Selector */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span className="shrink-0 px-1.5 sm:px-2 py-1 rounded-md bg-[#070b12] border border-white/15 text-[var(--runway-yellow)] font-display text-[10px] sm:text-xs font-bold tracking-wider sm:tracking-widest uppercase">
            <span className="hidden min-[390px]:inline">FLAPMAPS</span>
            <span className="min-[390px]:hidden">FM</span>
          </span>

          <button
            onClick={onOpenHangar}
            title="Pick your aircraft class, map icon, forward cone visibility, fuel tank, and wingspan"
            className="flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-md border border-white/20 bg-[#1b2432] hover:bg-[#253144] text-[#f8fafc] text-[10px] sm:text-xs font-display font-bold uppercase tracking-wide cursor-pointer min-w-[78px] flex-1 sm:flex-initial sm:max-w-[230px]"
          >
            <Plane className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
            <span className="truncate">{aircraftName.split('(')[0].trim()}</span>
            <ChevronDown className="w-3 h-3 opacity-70 shrink-0 ml-auto" />
          </button>

          {/* Compact Expandable Advisory Chip */}
          {telemetry.activeAlert && (
            <button
              onClick={() => setAlertExpanded((v) => !v)}
              title="Tap to inspect active flight advisory"
              className={`flex items-center gap-1 px-1.5 py-1 rounded-md border border-white/20 font-display text-[10px] sm:text-[11px] font-bold uppercase cursor-pointer shrink-0 ${
                telemetry.activeAlert.level === 'DANGER'
                  ? 'bg-[var(--aviation-red)] text-white'
                  : 'bg-[var(--runway-yellow)] text-[#111317]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">
                {telemetry.activeAlert.kind === 'MOUNTAIN_ROTOR'
                  ? 'MTN WIND'
                  : telemetry.activeAlert.kind === 'FUEL'
                  ? 'LOW FUEL'
                  : 'DAYLIGHT'}
              </span>
            </button>
          )}
        </div>

        {/* Right: Mode Status / Actions + HUD Toggle + Settings */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {flightMode === 'planning' ? (
            <>
              <button
                onClick={onOpenPreflight}
                title="Preflight Risk Check & Launch Travel Mode"
                className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md border border-[#4ade80]/40 bg-[var(--radar-green)] text-white font-display text-[11px] sm:text-xs font-bold uppercase tracking-wide shadow cursor-pointer hover:brightness-110 whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">GO</span>
                <span className="hidden sm:inline">RISK CHECK &amp; GO</span>
              </button>

              <button
                onClick={onToggleSimulate}
                title="Test moving map, follow-cam, and airspace alerts locally (no signals sent)"
                className="flex items-center gap-1 px-2 py-1 rounded-md border border-white/20 bg-[#1b2432] hover:bg-[#253144] text-[var(--runway-yellow)] font-display text-[11px] sm:text-xs font-bold uppercase cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                <span>SIM</span>
              </button>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1 px-2 py-1 rounded-md border border-[#4ade80]/40 bg-[var(--radar-green)] text-white font-display text-[10px] sm:text-xs font-bold uppercase tracking-wider whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse shrink-0" />
                <span>{isSimulating ? 'SIM' : 'LIVE'}</span>
              </span>

              <button
                onClick={onEndTrip}
                title="End flight and return to planning mode"
                className="flex items-center gap-1 px-2 py-1 rounded-md border border-white/20 bg-[#27303f] hover:bg-[var(--aviation-red)] text-white font-display text-[10px] sm:text-xs font-bold uppercase cursor-pointer whitespace-nowrap"
              >
                <Square className="w-2.5 h-2.5 fill-current shrink-0" />
                <span>END</span>
              </button>
            </>
          )}

          <button
            onClick={onEmergencyDivert}
            title="Emergency Divert & Nearest Safe LZ"
            className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-md border border-white/20 bg-[var(--aviation-red)] text-white font-display text-[11px] sm:text-xs font-bold uppercase cursor-pointer hover:brightness-110 whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span>DIVERT</span>
          </button>

          <button
            type="button"
            onClick={onToggleHudVisible}
            title={hudVisible ? 'Hide map telemetry cubes' : 'Show map telemetry cubes'}
            aria-pressed={hudVisible}
            className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-md border font-display text-[10px] sm:text-xs font-bold uppercase cursor-pointer whitespace-nowrap ${
              hudVisible
                ? 'border-[#38bdf8]/50 bg-[#0e5a6d] text-white'
                : 'border-white/20 bg-[#1b2432] text-slate-300'
            }`}
          >
            {hudVisible ? <Eye className="w-3.5 h-3.5 shrink-0" /> : <EyeOff className="w-3.5 h-3.5 shrink-0" />}
            <span className="hidden md:inline">HUD</span>
          </button>

          <button
            onClick={onOpenGuide}
            title="FAA Part 103 Beginner Quick Guide"
            className="hidden lg:flex items-center gap-1 px-2 py-1 rounded-md border border-white/20 bg-[#1b2432] hover:bg-[#253144] text-[#f8fafc] font-display text-xs font-bold uppercase cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#38bdf8]" />
            103 GUIDE
          </button>

          {/* Settings & Tools Popover */}
          <div className="relative">
            <button
              onClick={() => onSetToolsOpen(!toolsOpen)}
              title="Settings & Cockpit Tools"
              className="flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-md border border-white/20 bg-[#1b2432] hover:bg-[#253144] text-[#f8fafc] font-display text-xs font-bold uppercase cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">SETTINGS</span>
            </button>

            {toolsOpen && (
              <div className="absolute right-0 mt-1.5 w-72 max-w-[calc(100vw-1rem)] enamel-plate text-[var(--text-primary)] rounded-xl p-2.5 space-y-1.5 z-50 shadow-2xl max-h-[75dvh] overflow-y-auto">
<div className="text-[10px] font-display font-bold uppercase opacity-70 tracking-wider">
                  ROUTING &amp; SAFETY
                </div>

                <button
                  onClick={onToggleAutoSnapLanding}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
                    Auto-Snap Craft LZ
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      autoSnapLanding
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {autoSnapLanding ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={onToggleBackcountryLzs}
                  title="Opt in to designated USFS & BLM public backcountry strips (excludes National Parks, Wilderness, & Refuges)"
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                    Backcountry Public LZs
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      includeBackcountryLzs
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {includeBackcountryLzs ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onOpenPersonalLzs();
                    onSetToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#a855f7] shrink-0" />
                    My Personal LZs (Local)
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#9333ea] text-white text-[10px] font-mono">
                    {personalLzCount}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onOpenLogbook();
                    onSetToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[var(--radar-green)] shrink-0" />
                    Pilot Logbook &amp; Efficiency
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--tower-teal)] text-white text-[10px] font-mono">
                    {logbookCount}
                  </span>
                </button>

                <button
                  onClick={onToggleAutoDivertLowFuel}
                  title="Automatically direct route to the closest craft-compatible landing spot at 20% fuel"
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <Fuel className="w-3.5 h-3.5 text-[var(--aviation-red)] shrink-0" />
                    20% Fuel Auto-Divert
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      autoDivertLowFuel
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {autoDivertLowFuel ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    if (!isPart103Class) onToggleAvoidControlledAirspace();
                  }}
                  title={
                    isPart103Class
                      ? 'Always ON for Part 103 Ultralights & Paramotors'
                      : 'Route around Class C & D controlled airspace automatically'
                  }
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold text-left ${
                    isPart103Class ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
                    Avoid Controlled (B/C/D)
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      isPart103Class || avoidControlledAirspace
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {isPart103Class ? 'LOCKED' : avoidControlledAirspace ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={onToggleEmergencyDirections}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-[var(--aviation-red)] shrink-0" />
                    Emergency Directions
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      emergencyDirectionsEnabled
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {emergencyDirectionsEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={onToggleGlideRing}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[var(--radar-green)] shrink-0" />
                    Engine-Out Glide Ring
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      showGlideRing
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {showGlideRing ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={onToggleAudioAlerts}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer text-left"
                >
                  <span className="flex items-center gap-1.5">
                    {audioAlertsEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 opacity-60 shrink-0" />
                    )}
                    Airspace Voice &amp; Chime
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      audioAlertsEnabled
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {audioAlertsEnabled ? 'ON' : 'MUTE'}
                  </span>
                </button>

                <div className="pt-1 border-t border-[var(--border-bezel)]/30 text-[10px] font-display font-bold uppercase opacity-70 tracking-wider">
                  COCKPIT DISPLAY &amp; OFFLINE
                </div>

                <button
                  onClick={onToggleMagneticHeading}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
                    Heading ({telemetry.magneticVariationLabel})
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--tower-teal)] text-white text-[10px] font-mono">
                    {useMagneticHeading ? 'MAG' : 'TRUE'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onCacheRouteOffline();
                    onSetToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5 text-[var(--radar-green)] shrink-0" />
                    Cache Route Offline
                  </span>
                  <span className="text-[10px] font-mono opacity-80">
                    {telemetry.offlineCacheLabel ?? 'SAVE'}
                  </span>
                </button>

                <button
                  onClick={onToggleBeginnerLabels}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span>Gauge Style</span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--tower-teal)] text-white text-[10px] font-mono">
                    {beginnerEasyLabels ? 'EASY GLANCE' : 'PRO PILOT'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onToggleTheme();
                    onSetToolsOpen(false);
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
                  onClick={onToggleSatelliteMap}
                  title="Toggle Esri World Imagery satellite view underneath aviation overlays"
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
                    Satellite Imagery Layer
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      satelliteMap
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {satelliteMap ? 'SAT' : 'CHART'}
                  </span>
                </button>

                <button
                  onClick={onToggleNightHighContrast}
                  title="Boost dark basemap roads/labels & neon aviation overlay contrast in Night Mode"
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-[var(--runway-yellow)] shrink-0" />
                    Night Map High-Contrast
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                      nightHighContrast
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {nightHighContrast ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={onToggleGps}
                  title="Toggle foreground GPS location tracking (off in Test Flight simulator)"
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <LocateFixed className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
                    Live GPS Tracking
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase ${
                      telemetry.gpsStatus === 'denied'
                        ? 'bg-[var(--aviation-red)] text-white'
                        : gpsEnabled
                        ? 'bg-[var(--radar-green)] text-white'
                        : 'bg-black/15 text-[var(--text-primary)]'
                    }`}
                  >
                    {telemetry.gpsStatus === 'denied' ? 'DENIED' : gpsEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onTogglePro();
                    onSetToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span>FAA Airspace Lines</span>
                  <span className="text-[10px] font-mono uppercase">{proLayer ? 'BOLD' : 'STD'}</span>
                </button>

                <button
                  onClick={() => {
                    onTapRefueled();
                    onSetToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--runway-yellow)] text-[#111317] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Fuel className="w-3.5 h-3.5" />
                    Tap Refueled (Full Tank)
                  </span>
                </button>

                <button
                  onClick={() => {
                    onOpenSupportModal();
                    onSetToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
                    Report Bug · Legal · Delete Data
                  </span>
                </button>

                <button
                  onClick={() => {
                    onOpenGuide();
                    onSetToolsOpen(false);
                  }}
                  className="sm:hidden w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                    FAA Part 103 Quick Guide
                  </span>
                </button>

                <div className="px-2 py-1 rounded bg-black/5 text-[10px] font-mono opacity-75">
                  Battery/Heat Guard: Real-flight GPS throttled to 1Hz
                </div>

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
                          onSetToolsOpen(false);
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

      {/* Expandable Alert Advisory */}
      {alertExpanded && telemetry.activeAlert && (
        <div
          className={`mt-1.5 px-2.5 py-1.5 rounded-lg border border-white/20 text-[11px] font-mono space-y-1 ${
            telemetry.activeAlert.level === 'DANGER'
              ? 'bg-[var(--aviation-red)] text-white'
              : 'bg-[#1a1e24] text-[var(--runway-yellow)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span>{telemetry.activeAlert.message}</span>
            <button
              onClick={() => setAlertExpanded(false)}
              className="underline text-[11px] font-bold shrink-0 cursor-pointer"
            >
              DISMISS
            </button>
          </div>
          {emergencyDirectionsEnabled && telemetry.activeAlert.emergencyDirections && (
            <div className="text-[11px] bg-black/25 rounded px-2 py-1">
              <strong>HOW TO HANDLE:</strong> {telemetry.activeAlert.emergencyDirections}
            </div>
          )}
        </div>
      )}
    </header>
  );
});
