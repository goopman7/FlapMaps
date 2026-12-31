import { useState } from 'react';
import { Eye, Fuel, Plane, RotateCcw, ShieldCheck, X } from 'lucide-react';
import {
  STARTER_AIRCRAFT,
  type AircraftProfile,
  type FuelCalibrationEntry,
} from '../lib/flightPhysics';
import {
  AIRCRAFT_ICON_OPTIONS,
  LIVERY_COLORS,
  getAircraftSvg,
} from '../utils/aircraftIcons';

interface HangarModalProps {
  profile: AircraftProfile;
  fuelCalibration: FuelCalibrationEntry;
  onResetFuelCalibration: (aircraftId: string) => void;
  onChange: (updated: AircraftProfile) => void;
  onClose: () => void;
}

const CATEGORY_RULE_SUMMARY: Record<AircraftProfile['category'], string> = {
  part103:
    'Part 103 Rules: Always avoids Class B/C/D, Restricted, & Congested Areas. Snaps to ultralight-friendly turf & open public strips.',
  paramotor:
    'Paramotor (Part 103): Always avoids Class B/C/D, Restricted, Congested Areas, & Ridge Rotors. Prefers open meadows & grass LZs.',
  helicopter:
    'Light Helicopter: Avoids Restricted & Class B (and Class C/D when Avoid Controlled is ON). Can snap to open fields, turf, & public strips.',
  trike:
    'Weight-Shift Trike: Avoids Restricted & Class B (and Class C/D by default); alerts for radio & Mode C rules.',
  lsa: 'Light Sport / Bush Plane: Avoids Restricted & Class B (and Class C/D by default). Snaps only to runways >= 2,000 ft.',
};

export function HangarModal({
  profile,
  fuelCalibration,
  onResetFuelCalibration,
  onChange,
  onClose,
}: HangarModalProps) {
  const [draft, setDraft] = useState<AircraftProfile>(profile);

  const handleSave = () => {
    onChange(draft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
            <Plane className="w-5 h-5 text-[var(--tower-teal)]" />
            HANGAR · AIRCRAFT, RULES &amp; MAP ICON
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close hangar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="font-display text-[11px] font-bold uppercase tracking-wider opacity-75">
            SELECT AIRCRAFT CLASS (CONTROLS AIRSPACE RULES &amp; LANDING SNAP FIT)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STARTER_AIRCRAFT.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...preset,
                    headingConeVisibility: prev.headingConeVisibility,
                  }))
                }
                className={`px-2.5 py-1 rounded-lg border-2 border-[var(--border-bezel)] font-display text-xs font-bold uppercase cursor-pointer ${
                  draft.category === preset.category
                    ? 'bg-[var(--tower-teal)] text-white'
                    : 'bg-[var(--bg-chassis)]'
                }`}
              >
                {preset.name.split('(')[0].trim()}
              </button>
            ))}
          </div>
          <div className="flex items-start gap-1.5 text-[11px] font-mono bg-[var(--bg-chassis)] p-2 rounded-lg border border-[var(--border-bezel)]">
            <ShieldCheck className="w-4 h-4 text-[var(--tower-teal)] shrink-0 mt-0.5" />
            <span>{CATEGORY_RULE_SUMMARY[draft.category]}</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="font-display text-[11px] font-bold uppercase tracking-wider opacity-75">
            CHOOSE YOUR MAP AIRCRAFT ICON
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {AIRCRAFT_ICON_OPTIONS.map((opt) => {
              const selected = draft.iconType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, iconType: opt.id }))}
                  className={`p-2 rounded-xl border-2 flex flex-col items-center text-center gap-1 cursor-pointer transition-all ${
                    selected
                      ? 'border-[var(--runway-yellow)] bg-[#111418] text-white shadow-md scale-[1.02]'
                      : 'border-[var(--border-bezel)] bg-[var(--bg-chassis)] hover:bg-black/5'
                  }`}
                >
                  <div
                    className="w-12 h-12 flex items-center justify-center"
                    dangerouslySetInnerHTML={{
                      __html: getAircraftSvg(opt.id, draft.liveryColor, 44, false, 0),
                    }}
                  />
                  <div className="font-display text-[11px] font-bold uppercase leading-tight">
                    {opt.label}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-chassis)] p-2.5 rounded-xl border border-[var(--border-bezel)]">
          <span className="font-display text-xs font-bold uppercase tracking-wider">
            ICON LIVERY COLOR
          </span>
          <div className="flex items-center gap-2">
            {LIVERY_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.name}
                onClick={() => setDraft((d) => ({ ...d, liveryColor: c.hex }))}
                className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                  draft.liveryColor === c.hex
                    ? 'border-[#111418] ring-2 ring-[var(--tower-teal)] scale-110'
                    : 'border-black/40'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>

        {/* Forward Heading Cone Visibility Slider + Live Preview */}
        <div className="bg-[var(--bg-chassis)] p-3 rounded-xl border-2 border-[var(--border-bezel)] flex flex-col sm:flex-row items-center gap-3">
          <div className="w-24 h-24 rounded-xl bg-[#111418] border border-[var(--border-bezel)] flex items-end justify-center pb-2 shrink-0 overflow-hidden">
            <div
              dangerouslySetInnerHTML={{
                __html: getAircraftSvg(
                  draft.iconType,
                  draft.liveryColor,
                  42,
                  true,
                  draft.headingConeVisibility
                ),
              }}
            />
          </div>
          <div className="flex-1 w-full space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[var(--tower-teal)]" />
                FORWARD VISIBILITY CONE
              </span>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#111418] text-[var(--runway-yellow)]">
                {draft.headingConeVisibility === 0 ? 'OFF' : `${draft.headingConeVisibility}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={draft.headingConeVisibility}
              onChange={(e) =>
                setDraft((d) => ({ ...d, headingConeVisibility: Number(e.target.value) }))
              }
              className="w-full accent-[var(--tower-teal)] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono opacity-75">
              <span>0% (Hidden)</span>
              <span>50% (Balanced)</span>
              <span>100% (Max Bright &amp; Long)</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs col-span-2 sm:col-span-3">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Aircraft Name / Tail #
            </span>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Cruise Speed (KT)
            </span>
            <input
              type="number"
              min={15}
              max={180}
              value={draft.cruiseSpeedKts}
              onChange={(e) =>
                setDraft((d) => ({ ...d, cruiseSpeedKts: Number(e.target.value) || 20 }))
              }
              className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Fuel Burn (GPH)
            </span>
            <input
              type="number"
              step="0.1"
              min={0.5}
              max={20}
              value={draft.burnRateGph}
              onChange={(e) =>
                setDraft((d) => ({ ...d, burnRateGph: Number(e.target.value) || 1 }))
              }
              className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Wingspan (FT)
            </span>
            <input
              type="number"
              min={12}
              max={60}
              value={draft.wingspanFt}
              onChange={(e) =>
                setDraft((d) => ({ ...d, wingspanFt: Number(e.target.value) || 28 }))
              }
              className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Main Tank (GAL)
            </span>
            <input
              type="number"
              step="0.5"
              min={1}
              max={60}
              value={draft.mainTankGal}
              onChange={(e) =>
                setDraft((d) => ({ ...d, mainTankGal: Number(e.target.value) || 1 }))
              }
              className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Aux Tank (GAL)
            </span>
            <input
              type="number"
              step="0.5"
              min={0}
              max={40}
              value={draft.auxTankGal}
              onChange={(e) =>
                setDraft((d) => ({ ...d, auxTankGal: Number(e.target.value) || 0 }))
              }
              className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>

          <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
            <span className="font-display font-bold uppercase text-[10px] opacity-75">
              Glide Ratio (e.g. 7:1)
            </span>
            <input
              type="number"
              step="0.5"
              min={3}
              max={30}
              value={draft.glideRatio}
              onChange={(e) =>
                setDraft((d) => ({ ...d, glideRatio: Number(e.target.value) || 7 }))
              }
              className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>
        </div>

        {/* Multi-Flight Fuel Learning Status */}
        <div className="bg-[var(--bg-chassis)] p-2.5 rounded-xl border border-[var(--border-bezel)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2">
            <Fuel className="w-4 h-4 text-[var(--radar-green)] shrink-0 mt-0.5" />
            <div>
              <div className="font-display font-bold uppercase text-[11px]">
                MULTI-FLIGHT FUEL CALIBRATION ({draft.id === profile.id ? fuelCalibration.flightsLogged : 0} FLIGHTS LOGGED)
              </div>
              <div className="text-[11px] opacity-80">
                Active burn multiplier:{' '}
                <strong className="font-mono">
                  {draft.id === profile.id ? `${fuelCalibration.factor.toFixed(2)}x` : '1.00x'}
                </strong>{' '}
                — automatically learns from actual remaining fuel logged when you end flights.
              </div>
            </div>
          </div>
          {draft.id === profile.id && fuelCalibration.flightsLogged > 0 && (
            <button
              type="button"
              onClick={() => onResetFuelCalibration(profile.id)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-display text-[10px] font-bold uppercase cursor-pointer hover:bg-[var(--runway-yellow)]/25"
            >
              <RotateCcw className="w-3 h-3" />
              RESET CALIBRATION
            </button>
          )}
        </div>

        <label className="flex items-center gap-2.5 bg-[var(--bg-chassis)] p-2.5 rounded-xl border border-[var(--border-bezel)] text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={draft.has3miStrobe}
            onChange={(e) => setDraft((d) => ({ ...d, has3miStrobe: e.target.checked }))}
            className="w-4 h-4 accent-[var(--tower-teal)]"
          />
          <span>
            <strong>Equipped with 3-SM Anti-Collision Strobe Light</strong> (extends FAA Part 103
            legal sunrise/sunset window by 30 minutes of twilight in uncontrolled airspace).
          </span>
        </label>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-xs font-bold uppercase cursor-pointer"
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer hover:brightness-110"
          >
            SAVE AIRCRAFT &amp; RULES
          </button>
        </div>
      </div>
    </div>
  );
}
