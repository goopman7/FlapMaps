import { memo } from 'react';
import { Navigation, Wind } from 'lucide-react';
import {
  degreesToCardinal,
  formatDurationCompact,
} from '../lib/flightPhysics';
import type { PitStop } from '../lib/flightRouter';
import type { FlightMode, TelemetryState } from './DashCluster';

interface HudCubesOverlayProps {
  telemetry: TelemetryState;
  flightMode: FlightMode;
  snappedLandingZone: PitStop | null;
  beginnerEasyLabels: boolean;
  visible: boolean;
  onTapNearestLz: () => void;
  onTapFuelCube: () => void;
}

export const HudCubesOverlay = memo(function HudCubesOverlay({
  telemetry,
  flightMode,
  snappedLandingZone,
  beginnerEasyLabels,
  visible,
  onTapNearestLz,
  onTapFuelCube,
}: HudCubesOverlayProps) {
  if (!visible) return null;

  const headingCardinal = degreesToCardinal(telemetry.headingDeg);
  const rangeTight = telemetry.distanceToDestMi > telemetry.safeRangeMiles;

  const fuelBarColor =
    telemetry.isLowFuel || telemetry.fuelPercent <= 20
      ? 'bg-[#ef4444]'
      : telemetry.fuelPercent <= 40
      ? 'bg-[#f5b700]'
      : 'bg-[#22c55e]';

  const daylightColor =
    telemetry.daylight.severity === 'danger' || telemetry.etaPastSunset
      ? 'text-[#ff5c5c]'
      : telemetry.daylight.severity === 'caution'
      ? 'text-[var(--runway-yellow)]'
      : 'text-[#4ade80]';

  const lzCode =
    flightMode === 'travel'
      ? telemetry.nextPitStopCode
      : snappedLandingZone?.code ?? telemetry.nextPitStopCode;

  const lzDist =
    flightMode === 'travel'
      ? telemetry.nextPitStopDistMi
      : telemetry.distanceToDestMi;

  const lzTag =
    flightMode === 'travel'
      ? telemetry.nextPitStopFeeLabel
      : snappedLandingZone
      ? snappedLandingZone.dataSource === 'personal_lz'
        ? 'PERSONAL LZ'
        : snappedLandingZone.dataSource === 'backcountry_public'
        ? 'BACKCOUNTRY'
        : snappedLandingZone.isFreeLanding
        ? 'FREE FIELD'
        : 'FBO FIELD'
      : telemetry.nextPitStopFeeLabel;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {/* LEFT STACK: SPEED · WIND · RANGE / FUEL */}
      <div className="cockpit-cube-stack absolute left-2 bottom-[60px] flex flex-col gap-1.5 w-[114px] sm:w-[138px]">
        {/* Cube L1: SPEED / CRUISE */}
        <div className="cockpit-cube pointer-events-auto px-2 py-1.5 flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9px] text-slate-300/85 uppercase tracking-wide">
            <span className="truncate">{flightMode === 'travel' ? 'SPEED' : 'CRUISE'}</span>
            <span className="whitespace-nowrap shrink-0 text-slate-200/90">
              {headingCardinal} {telemetry.headingDeg.toString().padStart(3, '0')}°
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1 min-w-0">
            <span className="cockpit-cube-value text-base sm:text-lg font-bold leading-tight whitespace-nowrap text-white">
              {telemetry.groundSpeedMph}
              <span className="text-[9px] sm:text-[10px] font-normal opacity-75 ml-0.5">MPH</span>
            </span>
            <span className="text-[9px] sm:text-[10px] font-bold text-[var(--runway-yellow)] whitespace-nowrap shrink-0">
              {telemetry.groundSpeedKts} KT
            </span>
          </div>
          <div className="cockpit-cube-sub text-[9px] sm:text-[10px] text-slate-300/90 truncate">
            {flightMode === 'travel'
              ? `${telemetry.distanceToDestMi} MI · ETA ${formatDurationCompact(telemetry.etaMinutes)}`
              : `${telemetry.headingRefLabel} · ${telemetry.distanceToDestMi} MI TRIP`}
          </div>
        </div>

        {/* Cube L2: WIND */}
        <div className="cockpit-cube pointer-events-auto px-2 py-1.5 flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9px] text-slate-300/85 uppercase tracking-wide">
            <span className="flex items-center gap-0.5 shrink-0">
              <Wind className="w-2.5 h-2.5 text-[#38bdf8] shrink-0" />
              WIND
            </span>
            <span className="whitespace-nowrap shrink-0">
              {telemetry.windComponents.fromCardinal} {telemetry.windDirDeg.toString().padStart(3, '0')}°
            </span>
          </div>
          <div className="flex items-center justify-between gap-1 min-w-0">
            <span className="cockpit-cube-value text-base sm:text-lg font-bold leading-tight whitespace-nowrap text-white">
              {telemetry.windSpeedKts}
              <span className="text-[9px] sm:text-[10px] font-normal opacity-75 ml-0.5">KT</span>
            </span>
            <span
              title={`Wind blowing toward ${telemetry.windComponents.blowTowardDeg}°`}
              className="inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white/10 border border-[#38bdf8]/40 shrink-0"
            >
              <Navigation
                className="w-3 h-3 text-[#38bdf8]"
                style={{ transform: `rotate(${telemetry.windComponents.blowTowardDeg}deg)` }}
              />
            </span>
          </div>
          <div className="cockpit-cube-sub text-[9px] sm:text-[10px] text-[#7dd3fc] truncate">
            {beginnerEasyLabels
              ? telemetry.windComponents.beginnerSummary
              : telemetry.windComponents.summary}
          </div>
        </div>

        {/* Cube L3: RANGE / FUEL */}
        <button
          type="button"
          onClick={onTapFuelCube}
          title="Tap to mark refueled (full tank)"
          className="cockpit-cube pointer-events-auto px-2 py-1.5 flex flex-col gap-0.5 min-w-0 text-left cursor-pointer hover:border-[#4ade80]/70 transition-colors"
        >
          <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9px] text-slate-300/85 uppercase tracking-wide">
            <span className="truncate">RANGE / FUEL</span>
            <span className="whitespace-nowrap shrink-0">{telemetry.liveMpg} MPG</span>
          </div>
          <div className="flex items-baseline justify-between gap-1 min-w-0">
            <span
              className={`cockpit-cube-value text-sm sm:text-base font-bold leading-tight whitespace-nowrap ${
                telemetry.isLowFuel
                  ? 'text-[#ff5c5c]'
                  : rangeTight
                  ? 'text-[var(--runway-yellow)]'
                  : 'text-white'
              }`}
            >
              {telemetry.safeRangeMiles}
              <span className="text-[9px] font-normal opacity-75 ml-0.5">MI</span>
            </span>
            <span className="text-[9px] sm:text-[10px] text-slate-200 whitespace-nowrap shrink-0">
              {telemetry.fuelRemainingGal.toFixed(1)}G
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1">
            <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className={`h-full transition-all ${fuelBarColor}`}
                style={{ width: `${telemetry.fuelPercent}%` }}
              />
            </div>
            <span
              className={`text-[8px] sm:text-[9px] font-bold whitespace-nowrap shrink-0 ${
                telemetry.isCriticalFuel
                  ? 'text-[#ff5c5c] animate-pulse'
                  : telemetry.isLowFuel
                  ? 'text-[#ff5c5c]'
                  : 'text-slate-200'
              }`}
            >
              {telemetry.fuelPercent}%
            </span>
          </div>
        </button>
      </div>

      {/* RIGHT STACK: AGL HEIGHT · NEAREST LZ · SUNRISE / SUNSET */}
      <div className="cockpit-cube-stack absolute right-2 bottom-[60px] flex flex-col gap-1.5 w-[114px] sm:w-[138px]">
        {/* Cube R1: AGL HEIGHT + GLIDE */}
        <div className="cockpit-cube pointer-events-auto px-2 py-1.5 flex flex-col gap-0.5 min-w-0 text-right">
          <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9px] text-slate-300/85 uppercase tracking-wide">
            <span className="truncate">{beginnerEasyLabels ? 'AGL' : 'ALT AGL'}</span>
            <span className="whitespace-nowrap shrink-0">MSL {telemetry.altitudeMslFt}</span>
          </div>
          <div className="cockpit-cube-value text-base sm:text-lg font-bold leading-tight whitespace-nowrap text-white">
            {telemetry.altitudeAglFt}
            <span className="text-[9px] sm:text-[10px] font-normal opacity-75 ml-0.5">FT</span>
          </div>
          <div className="cockpit-cube-sub text-[9px] sm:text-[10px] font-bold text-[#4ade80] truncate">
            GLIDE {telemetry.glideRadiusMiles} MI
          </div>
        </div>

        {/* Cube R2: NEAREST SAFE LZ (Tappable -> Pitstops / Board) */}
        <button
          type="button"
          onClick={onTapNearestLz}
          title="Tap to view nearby pitstops & landing zones"
          className="cockpit-cube pointer-events-auto px-2 py-1.5 flex flex-col gap-0.5 min-w-0 text-right cursor-pointer hover:border-[var(--runway-yellow)]/75 transition-colors"
        >
          <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9px] text-slate-300/85 uppercase tracking-wide">
            <span className="truncate">{flightMode === 'travel' ? 'NEAREST LZ' : 'TARGET LZ'}</span>
            <span className="whitespace-nowrap shrink-0 text-[#7dd3fc] font-bold">[{lzDist} MI]</span>
          </div>
          <div className="cockpit-cube-value text-base sm:text-lg font-bold leading-tight whitespace-nowrap text-white truncate">
            {lzCode}
          </div>
          <div className="cockpit-cube-sub text-[9px] sm:text-[10px] font-bold text-[#4ade80] truncate">
            {lzTag}
          </div>
        </button>

        {/* Cube R3: SUNRISE / SUNSET */}
        <div className="cockpit-cube pointer-events-auto px-2 py-1.5 flex flex-col gap-0.5 min-w-0 text-right">
          <div className="flex items-center justify-between gap-1 text-[8px] sm:text-[9px] text-slate-300/85 uppercase tracking-wide">
            <span className="truncate">{telemetry.daylight.shortLabel}</span>
            <span className="whitespace-nowrap shrink-0">{telemetry.daylight.targetTimeFormatted}</span>
          </div>
          <div className={`cockpit-cube-value text-sm sm:text-base font-bold leading-tight whitespace-nowrap ${daylightColor}`}>
            {formatDurationCompact(telemetry.daylight.minutesRemaining)}
            <span className="text-[9px] font-normal opacity-80 ml-0.5">REM</span>
          </div>
          <div className="cockpit-cube-sub text-[8px] sm:text-[9px] truncate">
            {telemetry.etaPastSunset ? (
              <span className="text-[#ff5c5c] font-bold">ETA PAST SUNSET!</span>
            ) : telemetry.daylight.requiresUncontrolledForTwilight ? (
              <span className="text-[var(--runway-yellow)] font-bold">TWILIGHT §103</span>
            ) : telemetry.daylight.isLegalNow &&
              !telemetry.daylight.isPart103DaylightRestricted &&
              telemetry.daylight.shortLabel === 'SUNRISE' ? (
              <span className="text-[var(--runway-yellow)] font-bold">NIGHT VFR REQ</span>
            ) : telemetry.daylight.isLegalNow ? (
              <span className="text-[#4ade80] font-bold">LEGAL DAYLIGHT</span>
            ) : (
              <span className="text-[#ff5c5c] font-bold">NIGHT · NO PT 103</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
