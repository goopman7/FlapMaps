import { useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Layers,
  Navigation,
  Radio,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { AircraftProfile } from '../lib/flightPhysics';
import type { PitStop } from '../lib/flightRouter';

interface EmergencyDivertModalProps {
  aircraft: AircraftProfile;
  isSimulating: boolean;
  useMagneticHeading: boolean;
  glideRadiusMiles: number;
  nearestSafe: {
    stop: PitStop;
    distanceMiles: number;
    headingDeg: number;
  };
  emergencyDirectionsEnabled: boolean;
  satelliteMap: boolean;
  onEnableSatelliteAndClose: () => void;
  onRedirectOnly: () => void;
  onConfirmBeacon: () => void;
  onClose: () => void;
}

export function EmergencyDivertModal({
  aircraft,
  isSimulating,
  useMagneticHeading,
  glideRadiusMiles,
  nearestSafe,
  emergencyDirectionsEnabled,
  satelliteMap,
  onEnableSatelliteAndClose,
  onRedirectOnly,
  onConfirmBeacon,
  onClose,
}: EmergencyDivertModalProps) {
  const [beaconArmed, setBeaconArmed] = useState(false);
  const hdgUnit = useMagneticHeading ? 'MAG' : 'TRUE';
  const withinGlide = nearestSafe.distanceMiles <= glideRadiusMiles;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 space-y-3.5 shadow-2xl border-[var(--aviation-red)]">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2 text-[var(--aviation-red)]">
            <ShieldAlert className="w-5 h-5" />
            EMERGENCY DIVERT &amp; BEACON
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close emergency modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Simulation vs Real RF Transparency Banner */}
        <div
          className={`p-2.5 rounded-xl border-2 border-[var(--border-bezel)] text-xs font-mono ${
            isSimulating
              ? 'bg-[var(--runway-yellow)] text-[#111317]'
              : 'bg-[#1a1e24] text-[#f7f2e4]'
          }`}
        >
          {isSimulating ? (
            <div>
              <strong>TEST FLIGHT SIMULATION — NO SIGNAL TRANSMITTED:</strong> Everything here runs
              locally on your device for practice. Nothing is sent over radio or cellular networks.
            </div>
          ) : (
            <div>
              <strong>RADIO NOTE:</strong> A web browser cannot transmit RF on VHF Guard{' '}
              <strong>121.5 MHz</strong>. Use your aviation handheld radio or ELT for real ATC /
              SAR distress calls.
            </div>
          )}
        </div>

        {/* Nearest Compatible Safe LZ Card */}
        <div className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[10px] font-bold uppercase tracking-wider opacity-75">
              CLOSEST SAFE LZ FITTED FOR {aircraft.name.split('(')[0].trim().toUpperCase()}
            </span>
            <span className="px-2 py-0.5 rounded bg-[var(--radar-green)] text-white font-mono text-[10px] font-bold">
              {nearestSafe.distanceMiles} MI
            </span>
          </div>
          <div className="text-sm font-bold flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-[var(--aviation-red)] shrink-0" />
            <span>
              {nearestSafe.stop.code} — {nearestSafe.stop.name}
            </span>
          </div>
          <div className="font-mono text-[11px] flex flex-wrap gap-x-3 gap-y-0.5">
            <span>
              HDG <strong>{nearestSafe.headingDeg.toString().padStart(3, '0')}° {hdgUnit}</strong>
            </span>
            <span>
              Surface: <strong>{nearestSafe.stop.surface}</strong> ({nearestSafe.stop.runwayLengthFt} ft)
            </span>
            <span>
              CTAF: <strong>{nearestSafe.stop.ctafFreq}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
            <span className="text-[11px] text-[var(--radar-green)] font-mono font-bold">
              {nearestSafe.stop.landingFeeNote}
            </span>
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                withinGlide
                  ? 'bg-[var(--radar-green)] text-white'
                  : 'bg-[#f59e0b] text-[#111317]'
              }`}
            >
              {withinGlide
                ? `IN ENGINE-OUT GLIDE (${glideRadiusMiles} MI)`
                : `OUTSIDE GLIDE (${glideRadiusMiles} MI) — POWER REQ`}
            </span>
          </div>
        </div>

        {emergencyDirectionsEnabled && (
          <div className="bg-[#111418] text-[#f7f2e4] border-2 border-[var(--runway-yellow)] rounded-xl p-2.5 text-xs space-y-1">
            <div className="font-display text-[10px] font-bold uppercase tracking-wider text-[var(--runway-yellow)]">
              HOW TO HANDLE (AVIATE · NAVIGATE · COMMUNICATE)
            </div>
            <p className="text-[11px] leading-snug opacity-95">
              1. Pitch immediately for best glide speed and keep wings level. 2. Turn toward{' '}
              <strong>
                HDG {nearestSafe.headingDeg.toString().padStart(3, '0')}° {hdgUnit} ({nearestSafe.stop.code})
              </strong>{' '}
              or the nearest clear field inside your green glide ring. 3. Tune handheld radio to{' '}
              <strong>121.5 MHz</strong> or <strong>{nearestSafe.stop.ctafFreq}</strong> once
              aircraft control is assured.
            </p>
          </div>
        )}

        {/* Action 1: Instant Navigation Redirect (No Beacon) */}
        <button
          type="button"
          onClick={onRedirectOnly}
          className="w-full py-2.5 px-4 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-sm font-bold uppercase tracking-wider shadow cursor-pointer hover:brightness-110 flex items-center justify-center gap-2"
        >
          <Navigation className="w-4 h-4" />
          REDIRECT ROUTE TO {nearestSafe.stop.code} (NO BEACON)
        </button>

        {/* Action 1B: Satellite Visual Field Picker inside Green Glide Ring */}
        <button
          type="button"
          onClick={onEnableSatelliteAndClose}
          className="w-full py-2 px-4 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-xs font-bold uppercase tracking-wider shadow cursor-pointer hover:brightness-110 flex items-center justify-center gap-2"
        >
          <Layers className="w-4 h-4" />
          {satelliteMap
            ? 'BACK TO SATELLITE MAP — PICK CLEAR FIELD IN GLIDE RING'
            : 'SWITCH TO SATELLITE VIEW — VISUALLY PICK FIELD IN GLIDE RING'}
        </button>

        {/* Action 2: 2-Step Protected Emergency Beacon */}
        <div className="border-t-2 border-[var(--border-bezel)]/40 pt-3 space-y-2">
          <div className="font-display text-[11px] font-bold uppercase tracking-wider opacity-80 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[var(--aviation-red)]" />
            EMERGENCY BEACON (2-STEP CONFIRMATION GUARD)
          </div>

          {!beaconArmed ? (
            <button
              type="button"
              onClick={() => setBeaconArmed(true)}
              className="w-full py-2.5 px-4 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-[var(--aviation-red)]/15 text-[var(--aviation-red)] font-display text-xs font-bold uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2"
            >
              <AlertTriangle className="w-4 h-4" />
              STEP 1: ARM EMERGENCY BEACON + DIVERT
            </button>
          ) : (
            <div className="p-2.5 rounded-xl border-2 border-[var(--aviation-red)] bg-[var(--aviation-red)]/10 space-y-2">
              <div className="text-[11px] font-mono font-bold text-[var(--aviation-red)]">
                {isSimulating
                  ? 'Confirm to run simulated beacon alert + divert to nearest safe LZ (no real signal sent).'
                  : 'Confirm to trigger emergency beacon alert, display 121.5 MHz guard callout, and redirect to nearest safe LZ?'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBeaconArmed(false)}
                  className="py-2 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-xs font-bold uppercase cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  onClick={onConfirmBeacon}
                  className="py-2 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--aviation-red)] text-white font-display text-xs font-bold uppercase tracking-wider shadow cursor-pointer hover:brightness-110"
                >
                  {isSimulating ? 'CONFIRM SIM BEACON' : 'CONFIRM SEND BEACON'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
