import { useState } from 'react';
import { CheckCircle2, Fuel, X } from 'lucide-react';
import type { AircraftProfile, FuelCalibrationEntry } from '../lib/flightPhysics';

interface FuelCalibrationModalProps {
  aircraft: AircraftProfile;
  wasSimFlight: boolean;
  startFuelGal: number;
  estimatedEndFuelGal: number;
  distanceFlownMiles: number;
  currentCalibration: FuelCalibrationEntry;
  onSaveActualFuel: (actualRemainingGal: number) => void;
  onSkip: () => void;
}

export function FuelCalibrationModal({
  aircraft,
  wasSimFlight,
  startFuelGal,
  estimatedEndFuelGal,
  distanceFlownMiles,
  currentCalibration,
  onSaveActualFuel,
  onSkip,
}: FuelCalibrationModalProps) {
  const maxTank = aircraft.mainTankGal + aircraft.auxTankGal;
  const [actualRemaining, setActualRemaining] = useState<string>(
    estimatedEndFuelGal.toFixed(2)
  );

  const parsedActual = Math.max(0, Math.min(maxTank, Number(actualRemaining) || 0));
  const expectedBurn = Math.max(0, startFuelGal - estimatedEndFuelGal);
  const actualBurn = Math.max(0, startFuelGal - parsedActual);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-md p-4 space-y-3.5 shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
            <Fuel className="w-5 h-5 text-[var(--radar-green)]" />
            POST-FLIGHT FUEL CALIBRATION
          </div>
          <button
            onClick={onSkip}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Skip fuel calibration"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {wasSimFlight && (
          <div className="text-[11px] font-mono p-2 rounded-lg bg-[var(--runway-yellow)]/30 border border-[#d97706]">
            <strong>Test Flight Notice:</strong> You just finished a simulator run. Skip unless you
            want to test how multi-flight fuel calibration updates your Hangar burn factor.
          </div>
        )}

        <div className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-2.5 text-xs space-y-1 font-mono">
          <div>
            Distance flown: <strong>{distanceFlownMiles.toFixed(1)} MI</strong>
          </div>
          <div>
            Predicted fuel left: <strong>{estimatedEndFuelGal.toFixed(2)} GAL</strong> (burned{' '}
            {expectedBurn.toFixed(2)} gal)
          </div>
          <div>
            Current calibration:{' '}
            <strong>
              {currentCalibration.factor.toFixed(2)}x ({currentCalibration.flightsLogged} flights)
            </strong>
          </div>
        </div>

        <label className="block bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-3 text-xs space-y-1.5">
          <span className="font-display font-bold uppercase tracking-wider text-[11px]">
            ACTUAL FUEL REMAINING IN TANK (GAL)
          </span>
          <input
            type="number"
            step="0.1"
            min={0}
            max={maxTank}
            value={actualRemaining}
            onChange={(e) => setActualRemaining(e.target.value)}
            className="w-full font-mono font-bold text-lg bg-transparent border-b-2 border-[var(--tower-teal)] focus:outline-none py-0.5"
          />
          <div className="text-[11px] opacity-80">
            Actual burn: <strong>{actualBurn.toFixed(2)} gal</strong> of {maxTank.toFixed(1)} gal
            capacity. FlapMaps blends this into your aircraft&apos;s rolling fuel curve for future
            flights.
          </div>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-xs font-bold uppercase cursor-pointer"
          >
            SKIP
          </button>
          <button
            type="button"
            onClick={() => onSaveActualFuel(parsedActual)}
            className="py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer hover:brightness-110 flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            SAVE &amp; LEARN
          </button>
        </div>
      </div>
    </div>
  );
}
