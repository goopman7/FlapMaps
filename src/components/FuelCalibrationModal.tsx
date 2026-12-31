import { useState } from 'react';
import { BookOpen, CheckCircle2, Fuel, Sparkles, X } from 'lucide-react';
import {
  formatDurationCompact,
  getAircraftLearningSummary,
  type AircraftProfile,
  type FuelCalibrationEntry,
} from '../lib/flightPhysics';

interface FuelCalibrationModalProps {
  aircraft: AircraftProfile;
  wasSimFlight: boolean;
  departureCode: string;
  arrivalCode: string;
  durationMinutes: number;
  startFuelGal: number;
  estimatedEndFuelGal: number;
  distanceFlownMiles: number;
  currentCalibration: FuelCalibrationEntry;
  onSaveActualFuel: (actualRemainingGal: number, notes: string, applyLearning: boolean) => void;
  onLogWithoutCalibration: (notes: string, applySpeedLearning: boolean) => void;
  onDiscard: () => void;
}

export function FuelCalibrationModal({
  aircraft,
  wasSimFlight,
  departureCode,
  arrivalCode,
  durationMinutes,
  startFuelGal,
  estimatedEndFuelGal,
  distanceFlownMiles,
  currentCalibration,
  onSaveActualFuel,
  onLogWithoutCalibration,
  onDiscard,
}: FuelCalibrationModalProps) {
  const maxTank = aircraft.mainTankGal + aircraft.auxTankGal;
  const [actualRemaining, setActualRemaining] = useState<string>(
    estimatedEndFuelGal.toFixed(2)
  );
  const [notes, setNotes] = useState('');
  const [applyLearning, setApplyLearning] = useState<boolean>(!wasSimFlight);

  const parsedNum = Number(actualRemaining);
  const parsedActual =
    actualRemaining.trim() !== '' && Number.isFinite(parsedNum)
      ? Math.max(0, Math.min(maxTank, parsedNum))
      : estimatedEndFuelGal;
  const expectedBurn = Math.max(0, startFuelGal - estimatedEndFuelGal);
  const actualBurn = Math.max(0, startFuelGal - parsedActual);
  const liveActualMpg =
    actualBurn > 0.02 && distanceFlownMiles >= 0.2
      ? (distanceFlownMiles / actualBurn).toFixed(1)
      : null;
  const liveActualGph =
    actualBurn > 0.02 && durationMinutes >= 2
      ? (actualBurn / (durationMinutes / 60)).toFixed(2)
      : null;
  const observedCruiseKts =
    distanceFlownMiles >= 1.5 && durationMinutes >= 4
      ? Math.round((distanceFlownMiles / (durationMinutes / 60)) / 1.15078)
      : null;
  const learningSummary = getAircraftLearningSummary(aircraft, currentCalibration);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-4 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
            <Fuel className="w-5 h-5 text-[var(--radar-green)]" />
            LOG FLIGHT &amp; CALIBRATE
          </div>
          <button
            onClick={onDiscard}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Discard flight log"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {wasSimFlight && (
          <div className="text-[11px] font-mono p-2 rounded-lg bg-[var(--runway-yellow)]/30 border border-[#d97706]">
            <strong>Test Flight Sim:</strong> Marked as <strong>SIM</strong> in your Logbook and
            learning is <strong>OFF</strong> by default so sim runs don&apos;t skew your real aircraft.
          </div>
        )}

        <div className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-2.5 text-xs space-y-1 font-mono">
          <div>
            Aircraft: <strong>{aircraft.name}</strong> ({learningSummary.badge})
          </div>
          <div>
            Route: <strong>{departureCode} → {arrivalCode}</strong> ·{' '}
            <strong>{distanceFlownMiles.toFixed(1)} MI</strong> ({formatDurationCompact(Math.max(1, Math.round(durationMinutes)))})
            {observedCruiseKts ? ` · ~${observedCruiseKts} KT avg` : ''}
          </div>
          <div>
            Predicted fuel left: <strong>{estimatedEndFuelGal.toFixed(2)} GAL</strong> (burned{' '}
            {expectedBurn.toFixed(2)} gal)
          </div>
        </div>

        <label className="block bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-3 text-xs space-y-1.5">
          <span className="font-display font-bold uppercase tracking-wider text-[11px]">
            ACTUAL FUEL REMAINING IN TANK (GAL)
          </span>
          <input
            type="text"
            inputMode="decimal"
            value={actualRemaining}
            onChange={(e) =>
              setActualRemaining(e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1'))
            }
            placeholder={estimatedEndFuelGal.toFixed(2)}
            className="w-full font-mono font-bold text-lg bg-transparent border-b-2 border-[var(--tower-teal)] focus:outline-none py-0.5"
          />
          <div className="text-[11px] opacity-85 font-mono">
            Burned: <strong>{actualBurn.toFixed(2)} gal</strong>
            {liveActualMpg ? ` · ${liveActualMpg} MPG` : ''}
            {liveActualGph ? ` · ${liveActualGph} GPH` : ''}
          </div>
        </label>

        <label className="flex items-start gap-2 bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-2.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={applyLearning}
            onChange={(e) => setApplyLearning(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[var(--radar-green)]"
          />
          <span>
            <strong className="flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
              Evolve {aircraft.name.split('(')[0].trim()}&apos;s fuel &amp; speed curve
            </strong>
            <span className="text-[11px] opacity-80 block">
              Blends this flight&apos;s burn &amp; cruise speed into future safe-range and ETA estimates.
            </span>
          </span>
        </label>

        <label className="block bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-2.5 text-xs space-y-1">
          <span className="font-display font-bold uppercase tracking-wider text-[10px] opacity-75">
            LOGBOOK NOTES (OPTIONAL)
          </span>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Smooth morning air, grass strip dry..."
            className="w-full font-mono text-xs bg-transparent border-b border-[var(--border-bezel)] focus:outline-none py-0.5"
          />
        </label>

        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => onSaveActualFuel(parsedActual, notes, applyLearning)}
            className="w-full py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer hover:brightness-110 flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            {applyLearning ? 'SAVE TO LOGBOOK & LEARN' : 'SAVE TO LOGBOOK (WITH FUEL)'}
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onLogWithoutCalibration(notes, applyLearning)}
              className="py-1.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-[11px] font-bold uppercase cursor-pointer flex items-center justify-center gap-1"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
              LOG WITHOUT FUEL
            </button>
            <button
              type="button"
              onClick={onDiscard}
              className="py-1.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-[11px] font-bold uppercase opacity-80 cursor-pointer"
            >
              DISCARD
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
