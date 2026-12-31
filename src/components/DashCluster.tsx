import { memo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  Compass,
  Download,
  Eye,
  FileText,
  Fuel,
  Gauge,
  Layers,
  LocateFixed,
  MapPin,
  Moon,
  Navigation,
  Plane,
  Play,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Square,
  Sun,
  Volume2,
  VolumeX,
  WifiOff,
  Wind,
  Wrench,
} from 'lucide-react';
import type { FeedVerificationStatus } from '../lib/liveFeeds';
import {
  degreesToCardinal,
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
  nextPitStopDistMi: number;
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
  includeBackcountryLzs: boolean;
  personalLzCount: number;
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
  onToggleBackcountryLzs: () => void;
  onOpenPersonalLzs: () => void;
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
  includeBackcountryLzs,
  personalLzCount,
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
  onToggleBackcountryLzs,
  onOpenPersonalLzs,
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
  const [toolsOpen, setToolsOpen] = useState(false);
  const [alertExpanded, setAlertExpanded] = useState(false);
  const [feedBannerExpanded, setFeedBannerExpanded] = useState(false);
  const [gaugesExpanded, setGaugesExpanded] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 768
  );

  const isPart103Class = aircraftCategory === 'part103' || aircraftCategory === 'paramotor';

  const daylightColor =
    telemetry.daylight.severity === 'danger' || telemetry.etaPastSunset
      ? 'text-[#ff5c5c]'
      : telemetry.daylight.severity === 'caution'
      ? 'text-[var(--runway-yellow)]'
      : 'text-[#4ade80]';

  const rangeTight = telemetry.distanceToDestMi > telemetry.safeRangeMiles;
  const fuelBarColor =
    telemetry.isLowFuel || telemetry.fuelPercent <= 20
      ? 'bg-[#ef4444]'
      : telemetry.fuelPercent <= 40
      ? 'bg-[#f5b700]'
      : 'bg-[#22c55e]';

  const headingCardinal = degreesToCardinal(telemetry.headingDeg);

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
    <header className="enamel-plate rounded-xl px-2 sm:px-2.5 py-1.5 sm:py-2 space-y-1.5 shrink-0 relative z-30 max-w-full">
      {/* Row 1: Overflow-Free Responsive Action Bar */}
      <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1 lg:flex-initial">
          <span className="shrink-0 px-1.5 sm:px-2 py-0.5 rounded bg-[var(--border-bezel)] text-[var(--runway-yellow)] font-display text-[11px] sm:text-xs font-bold tracking-widest uppercase">
            FLAPMAPS
          </span>

          {/* Aircraft Hangar Trigger */}
          <button
            onClick={onOpenHangar}
            title="Pick your aircraft class, map icon, forward cone visibility, fuel tank, and wingspan"
            className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-[var(--runway-yellow)]/25 text-xs font-display font-bold uppercase tracking-wide cursor-pointer min-w-0 flex-1 sm:flex-initial sm:max-w-[230px]"
          >
            <Plane className="w-3.5 h-3.5 text-[var(--tower-teal)] shrink-0" />
            <span className="truncate">{aircraftName}</span>
          </button>

          {/* Primary Launch / Travel Status Pill (hidden duplicate on phones when Departure Bar owns GO) */}
          {flightMode === 'planning' ? (
            <button
              onClick={onOpenPreflight}
              className={`${
                windowMode === 'full' ? 'hidden sm:flex' : 'flex'
              } items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-[11px] sm:text-xs font-bold uppercase tracking-wider shadow cursor-pointer hover:brightness-110 shrink-0 whitespace-nowrap`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">GO</span>
              <span className="hidden sm:inline">RISK CHECK &amp; GO</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 shrink-0">
              <span className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-[11px] sm:text-xs font-bold uppercase tracking-wider whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />
                <span className="sm:hidden">{isSimulating ? 'SIM' : 'LIVE'}</span>
                <span className="hidden sm:inline">{isSimulating ? 'TEST FLIGHT SIM' : 'TRAVEL MODE'}</span>
              </span>
              <button
                onClick={onEndTrip}
                className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--border-bezel)] text-white font-display text-[11px] sm:text-xs font-bold uppercase cursor-pointer hover:bg-[var(--aviation-red)] whitespace-nowrap"
              >
                <Square className="w-3 h-3 fill-current shrink-0" />
                <span className="sm:hidden">END</span>
                <span className="hidden sm:inline">END TRIP</span>
              </button>
            </div>
          )}

          {/* Compact Expandable Advisory Chip */}
          {telemetry.activeAlert && (
            <button
              onClick={() => setAlertExpanded((v) => !v)}
              className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded border-2 border-[var(--border-bezel)] font-display text-[11px] font-bold uppercase cursor-pointer shrink-0 ${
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
              <ChevronDown
                className={`w-3 h-3 transition-transform ${alertExpanded ? 'rotate-180' : ''}`}
              />
            </button>
          )}
        </div>

        {/* Right / Secondary Controls */}
        <div className="flex items-center justify-between lg:justify-end gap-1.5 w-full lg:w-auto">
          <div className="flex items-center gap-1.5">
            <button
              onClick={onOpenGuide}
              title="FAA Part 103 Beginner Quick Guide"
              className="hidden sm:flex items-center gap-1 px-2 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-[var(--tower-teal)]/15 font-display text-xs font-bold uppercase cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
              103 GUIDE
            </button>

            <button
              onClick={onToggleSimulate}
              title="Test moving map, follow-cam, and airspace alerts locally on PC (no signals sent)"
              className={`flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] font-display text-[11px] sm:text-xs font-bold uppercase cursor-pointer whitespace-nowrap ${
                isSimulating
                  ? 'bg-[var(--runway-yellow)] text-[#111317]'
                  : 'bg-[var(--bg-chassis)] hover:bg-[var(--tower-teal)]/15'
              }`}
            >
              <Play className="w-3 h-3 fill-current shrink-0" />
              {isSimulating ? 'STOP SIM' : 'SIM'}
            </button>

            <button
              onClick={onEmergencyDivert}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--aviation-red)] text-white font-display text-[11px] sm:text-xs font-bold uppercase cursor-pointer hover:brightness-110 whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5 shrink-0" />
              DIVERT
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Mobile Collapsible Gauges Toggle */}
            <button
              type="button"
              onClick={() => setGaugesExpanded((v) => !v)}
              aria-expanded={gaugesExpanded}
              className="md:hidden flex items-center gap-1 px-2 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--border-bezel)] text-white font-display text-[11px] font-bold uppercase cursor-pointer whitespace-nowrap"
            >
              <Gauge className="w-3 h-3 text-[var(--runway-yellow)] shrink-0" />
              {gaugesExpanded ? 'HIDE' : 'GAUGES'}
              <ChevronDown
                className={`w-3 h-3 transition-transform ${gaugesExpanded ? 'rotate-180' : ''}`}
              />
            </button>

            {/* Settings & Tools Popover */}
            <div className="relative">
              <button
                onClick={() => setToolsOpen((o) => !o)}
                className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-xs font-bold uppercase cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">SETTINGS</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {toolsOpen && (
                <div className="absolute right-0 mt-1.5 w-72 max-w-[calc(100vw-1.5rem)] enamel-plate rounded-xl p-2.5 space-y-1.5 z-50 shadow-2xl max-h-[75dvh] overflow-y-auto">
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
                    setToolsOpen(false);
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
                    setToolsOpen(false);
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
                    setToolsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)] text-xs font-bold cursor-pointer"
                >
                  <span>FAA Airspace Lines</span>
                  <span className="text-[10px] font-mono uppercase">{proLayer ? 'BOLD' : 'STD'}</span>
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
                    Tap Refueled (Full Tank)
                  </span>
                </button>

                <button
                  onClick={() => {
                    onOpenSupportModal();
                    setToolsOpen(false);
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
                    setToolsOpen(false);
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
      </div>

      {/* Expandable Alert Advisory */}
      {alertExpanded && telemetry.activeAlert && (
        <div
          className={`px-3 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] text-xs font-mono space-y-1 ${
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

      {/* Persistent Single-Line Collapsible Unverified / Offline Airspace & TFR Warning Banner */}
      {(telemetry.isOffline || telemetry.feedStatus !== 'VERIFIED_LIVE') && (
        <button
          type="button"
          onClick={() => setFeedBannerExpanded((v) => !v)}
          aria-expanded={feedBannerExpanded}
          className={`w-full text-left px-2.5 py-1 rounded-lg border border-[var(--border-bezel)] text-[10px] sm:text-[11px] font-mono cursor-pointer ${
            telemetry.isOffline
              ? 'bg-[#b91c1c] text-white'
              : 'bg-[#1a1e24] text-[var(--runway-yellow)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="flex items-center gap-1.5 font-bold min-w-0">
              {telemetry.isOffline ? (
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">
                {telemetry.isOffline
                  ? `OFFLINE (${telemetry.offlineCacheLabel ?? 'NO CACHE'}) — CHECK FAA NOTAMS`
                  : 'TFR / AIRSPACE UNVERIFIED — CHECK FAA NOTAMS'}
              </span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0 text-[10px] opacity-85">
              <span className="hidden lg:inline truncate max-w-sm">{telemetry.feedStatusNote}</span>
              <ChevronDown
                className={`w-3 h-3 shrink-0 transition-transform ${feedBannerExpanded ? 'rotate-180' : ''}`}
              />
            </span>
          </div>
          {feedBannerExpanded && (
            <div className="mt-1 pt-1 border-t border-white/15 text-[10px] opacity-90 leading-snug">
              {telemetry.feedStatusNote}
            </div>
          )}
        </button>
      )}

      {/* Row 2: Compact 1-Line Mobile Strip (collapsed) OR Balanced Split-Flap Telemetry Grid */}
      {!gaugesExpanded ? (
        <button
          type="button"
          onClick={() => setGaugesExpanded(true)}
          title="Tap to expand full cockpit gauges"
          className="md:hidden w-full split-flap px-3 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-baseline gap-1 min-w-0">
            <span className="text-[9px] opacity-70">{flightMode === 'travel' ? 'SPD' : 'AGL'}</span>
            <span className="text-xs font-bold whitespace-nowrap">
              {flightMode === 'travel'
                ? `${telemetry.groundSpeedMph} MPH`
                : `${telemetry.altitudeAglFt} FT`}
            </span>
          </div>
          <div className="flex items-baseline gap-1 min-w-0">
            <span className="text-[9px] opacity-70">{flightMode === 'travel' ? 'AGL' : 'WIND'}</span>
            <span className="text-xs font-bold whitespace-nowrap">
              {flightMode === 'travel'
                ? `${telemetry.altitudeAglFt} FT`
                : `${telemetry.windSpeedKts} KT`}
            </span>
          </div>
          <div className="flex items-baseline gap-1 min-w-0">
            <span className="text-[9px] opacity-70">RNG</span>
            <span
              className={`text-xs font-bold whitespace-nowrap ${
                telemetry.isLowFuel
                  ? 'text-[#ff5c5c]'
                  : rangeTight
                  ? 'text-[var(--runway-yellow)]'
                  : ''
              }`}
            >
              {telemetry.safeRangeMiles} MI
            </span>
          </div>
          <div className="flex items-baseline gap-1 min-w-0">
            <span className="text-[9px] opacity-70">
              {telemetry.daylight.shortLabel === 'SUNRISE' ? 'SUN' : 'SET'}
            </span>
            <span className={`text-xs font-bold whitespace-nowrap ${daylightColor}`}>
              {formatDurationCompact(telemetry.daylight.minutesRemaining)}
            </span>
          </div>
        </button>
      ) : (
        <div
          className={`grid gap-1.5 max-h-[38dvh] md:max-h-none overflow-y-auto ${
            flightMode === 'travel'
              ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
              : 'grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {/* 1. SPEED & HEADING (Travel Mode) */}
          {flightMode === 'travel' && (
            <div className="split-flap px-2.5 sm:px-3 py-1.5 flex flex-col justify-between min-w-0">
              <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] opacity-75">
                <span className="flex items-center gap-1 truncate">
                  <Gauge className="w-3 h-3 text-[var(--runway-yellow)] shrink-0" />
                  <span className="truncate">{beginnerEasyLabels ? 'SPEED' : 'GND SPEED'}</span>
                </span>
                <span className="whitespace-nowrap shrink-0">
                  {headingCardinal} {telemetry.headingDeg.toString().padStart(3, '0')}°{' '}
                  {telemetry.headingRefLabel}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-1.5 min-w-0">
                <span className="text-base sm:text-xl font-bold tracking-tight whitespace-nowrap">
                  {telemetry.groundSpeedMph}{' '}
                  <span className="text-[10px] sm:text-xs font-normal opacity-80">MPH</span>
                </span>
                <span className="text-[10px] sm:text-[11px] text-[var(--runway-yellow)] font-bold whitespace-nowrap shrink-0">
                  {telemetry.groundSpeedKts} KT
                </span>
              </div>
              <div className="text-[10px] opacity-80 truncate">
                {telemetry.distanceToDestMi} MI · ETA {formatDurationCompact(telemetry.etaMinutes)}
                {Math.abs(telemetry.windCorrectionAngleDeg) >= 3
                  ? ` · WCA ${telemetry.windCorrectionAngleDeg > 0 ? '+' : ''}${telemetry.windCorrectionAngleDeg}°`
                  : ''}
              </div>
            </div>
          )}

          {/* 2. ALTITUDE + ENGINE-OUT GLIDE RADIUS */}
          <div className="split-flap px-2.5 sm:px-3 py-1.5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] opacity-75">
              <span className="truncate">{beginnerEasyLabels ? 'AGL HEIGHT' : 'ALT AGL'}</span>
              <span className="font-mono whitespace-nowrap shrink-0">
                MSL {telemetry.altitudeMslFt}
                <span className="hidden sm:inline"> · GND {telemetry.terrainElevationFt}</span>
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-1.5 min-w-0">
              <span className="text-base sm:text-xl font-bold tracking-tight whitespace-nowrap">
                {telemetry.altitudeAglFt}{' '}
                <span className="text-[10px] sm:text-xs font-normal opacity-80">FT</span>
              </span>
              <span className="text-[9px] sm:text-[10px] text-[#4ade80] font-bold whitespace-nowrap shrink-0">
                GLIDE {telemetry.glideRadiusMiles} MI
              </span>
            </div>
            <div className="text-[10px] opacity-75 truncate">
              {flightMode === 'travel'
                ? `LZ: ${telemetry.nextPitStopCode} (${telemetry.nextPitStopDistMi} MI)`
                : `${telemetry.groundSpeedMph} MPH · ${headingCardinal} ${telemetry.headingDeg}° · GND ${telemetry.terrainElevationFt}`}
            </div>
          </div>

          {/* 3. WIND SPEED & DIRECTION */}
          <div className="split-flap px-2.5 sm:px-3 py-1.5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] opacity-75">
              <span className="flex items-center gap-1 shrink-0">
                <Wind className="w-3 h-3 text-[#38bdf8] shrink-0" />
                WIND
              </span>
              <span className="whitespace-nowrap truncate">
                {telemetry.windComponents.fromCardinal} {telemetry.windDirDeg.toString().padStart(3, '0')}°
              </span>
            </div>
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <span className="text-base sm:text-xl font-bold tracking-tight whitespace-nowrap">
                {telemetry.windSpeedKts}{' '}
                <span className="text-[10px] sm:text-xs font-normal opacity-80">KT</span>
              </span>
              <span
                title={`Wind blowing toward ${telemetry.windComponents.blowTowardDeg}°`}
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white/10 border border-white/20 shrink-0"
              >
                <Navigation
                  className="w-3.5 h-3.5 text-[#38bdf8]"
                  style={{ transform: `rotate(${telemetry.windComponents.blowTowardDeg}deg)` }}
                />
              </span>
            </div>
            <div className="text-[10px] text-[#7dd3fc] truncate">
              {beginnerEasyLabels
                ? telemetry.windComponents.beginnerSummary
                : telemetry.windComponents.summary}
            </div>
          </div>

          {/* 4. FUEL BAR & SAFE RANGE */}
          <div className="split-flap px-2.5 sm:px-3 py-1.5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] opacity-75">
              <span className="truncate">{beginnerEasyLabels ? 'RANGE / FUEL' : 'FUEL RANGE'}</span>
              <span className="whitespace-nowrap shrink-0">
                {telemetry.liveMpg} MPG
                {telemetry.fuelFlightsLogged > 0 ? ` · ${telemetry.fuelCalibrationFactor.toFixed(2)}x` : ''}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-1.5 min-w-0">
              <span
                className={`text-base sm:text-xl font-bold tracking-tight whitespace-nowrap ${
                  telemetry.isLowFuel
                    ? 'text-[#ff5c5c]'
                    : rangeTight
                    ? 'text-[var(--runway-yellow)]'
                    : ''
                }`}
              >
                {telemetry.safeRangeMiles}{' '}
                <span className="text-[10px] sm:text-xs font-normal opacity-80">MI</span>
              </span>
              <span className="text-[10px] sm:text-[11px] opacity-90 whitespace-nowrap shrink-0">
                {telemetry.fuelRemainingGal.toFixed(1)} GAL
              </span>
            </div>
            {/* Glanceable Visual Fuel Tank Bar */}
            <div className="mt-0.5 flex items-center gap-1.5">
              <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full transition-all ${fuelBarColor}`}
                  style={{ width: `${telemetry.fuelPercent}%` }}
                />
              </div>
              <span
                className={`text-[9px] font-bold whitespace-nowrap shrink-0 ${
                  telemetry.isCriticalFuel
                    ? 'text-[#ff5c5c] animate-pulse'
                    : telemetry.isLowFuel
                    ? 'text-[#ff5c5c]'
                    : 'opacity-85'
                }`}
              >
                {telemetry.isCriticalFuel
                  ? `CRIT ${telemetry.fuelPercent}%`
                  : telemetry.isLowFuel
                  ? `LOW ${telemetry.fuelPercent}%`
                  : `${telemetry.fuelPercent}%`}
              </span>
            </div>
          </div>

          {/* 5. LEGAL SUNRISE / SUNSET + ETA SAFETY CHECK (2x2 balanced in planning; full bottom span only in 5-card mobile travel mode) */}
          <div
            className={`split-flap px-2.5 sm:px-3 py-1.5 flex flex-col justify-between min-w-0 ${
              flightMode === 'travel' ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] opacity-75">
              <span className="truncate">{telemetry.daylight.shortLabel} IN</span>
              <span className="whitespace-nowrap shrink-0">{telemetry.daylight.targetTimeFormatted}</span>
            </div>
            <div
              className={`text-base sm:text-xl font-bold tracking-tight whitespace-nowrap ${daylightColor}`}
            >
              {formatDurationCompact(telemetry.daylight.minutesRemaining)}
              <span className="text-[10px] sm:text-xs font-normal opacity-80 ml-1">REM</span>
            </div>
            <div className="text-[10px] truncate">
              {telemetry.etaPastSunset ? (
                <span className="text-[#ff5c5c] font-bold">WARN: ETA PAST SUNSET!</span>
              ) : telemetry.daylight.requiresUncontrolledForTwilight ? (
                <span className="text-[var(--runway-yellow)] font-bold">
                  TWILIGHT: UNCTRL ONLY (§103)
                </span>
              ) : telemetry.daylight.isLegalNow &&
                !telemetry.daylight.isPart103DaylightRestricted &&
                telemetry.daylight.shortLabel === 'SUNRISE' ? (
                <span className="text-[var(--runway-yellow)] font-bold">
                  NIGHT VFR — LIGHTS REQ
                </span>
              ) : telemetry.daylight.isLegalNow ? (
                <span className="opacity-75">LEGAL DAYLIGHT</span>
              ) : (
                <span className="text-[#ff5c5c] font-bold">NIGHT · NO PART 103</span>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
});
