import React from 'react';
import { Calculator, Plane, X } from 'lucide-react';
import {
  type AircraftProfile,
  type CursorIconType,
  type DragClass,
  type EngineType,
  STARTER_AIRCRAFT,
  calculateFuelAndRange,
  estimateGphFromAirframe,
} from '../lib/flightPhysics';

interface HangarModalProps {
  profile: AircraftProfile;
  onChange: (updated: AircraftProfile) => void;
  onClose: () => void;
}

const CURSOR_COLORS = ['#f5b700', '#0e5a6d', '#d9381e', '#16803c', '#ffffff', '#a855f7'];

export const HangarModal: React.FC<HangarModalProps> = ({ profile, onChange, onClose }) => {
  const fuelCalc = calculateFuelAndRange(profile, profile.cruiseSpeedKts * 1.15078);
  const gphEstimate = estimateGphFromAirframe(profile);

  const spanLabel =
    profile.category === 'helicopter'
      ? 'Main Rotor Diameter (ft)'
      : profile.category === 'paramotor'
      ? 'Canopy Area (m²)'
      : 'Wingspan (ft)';

  const spanVal =
    profile.category === 'helicopter'
      ? profile.rotorDiameterFt ?? 25
      : profile.category === 'paramotor'
      ? profile.canopyAreaM2 ?? 26
      : profile.wingspanFt ?? 28;

  const updateSpan = (val: number) => {
    if (profile.category === 'helicopter') {
      onChange({ ...profile, rotorDiameterFt: val, wingspanFt: undefined, canopyAreaM2: undefined });
    } else if (profile.category === 'paramotor') {
      onChange({ ...profile, canopyAreaM2: val, wingspanFt: undefined, rotorDiameterFt: undefined });
    } else {
      onChange({ ...profile, wingspanFt: val, rotorDiameterFt: undefined, canopyAreaM2: undefined });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
      <div className="enamel-plate w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="flex items-center gap-2">
            <Plane className="w-5 h-5 text-[var(--tower-teal)]" />
            <h2 className="font-display text-xl font-bold tracking-wider uppercase">
              MY HANGAR — AIRCRAFT &amp; FUEL BUILDER
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Starter Presets */}
        <div className="space-y-1.5">
          <div className="font-display text-xs font-bold tracking-widest uppercase opacity-80">
            LOAD AIRCRAFT PRESET
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {STARTER_AIRCRAFT.map((preset) => (
              <button
                key={preset.id}
                onClick={() => onChange({ ...preset })}
                className={`p-2 rounded border-2 border-[var(--border-bezel)] text-left text-xs font-bold cursor-pointer ${
                  profile.id === preset.id
                    ? 'bg-[var(--tower-teal)] text-white'
                    : 'bg-[var(--bg-chassis)]'
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        {/* Non-Blocking Compliance Advisory */}
        {fuelCalc.advisories.length > 0 && (
          <div className="runway-stripe-caution rounded-md p-1">
            <div className="bg-[#111317] text-white p-2.5 rounded-sm text-xs space-y-1">
              {fuelCalc.advisories.map((adv, idx) => (
                <div key={idx} className="font-bold text-[#f5b700]">
                  ADVISORY: {adv}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Modular Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1 font-bold">
            <span>Aircraft Name</span>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => onChange({ ...profile, name: e.target.value })}
              className="px-2.5 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]"
            />
          </label>

          <label className="flex flex-col gap-1 font-bold">
            <span>Engine Type</span>
            <select
              value={profile.engineType}
              onChange={(e) => onChange({ ...profile, engineType: e.target.value as EngineType })}
              className="px-2.5 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]"
            >
              <option value="2stroke">2-Stroke (Gas + Oil Mix)</option>
              <option value="4stroke">4-Stroke (Mogas / 100LL)</option>
              <option value="turbine">Turbine / Turboshaft (Jet-A)</option>
              <option value="electric">Electric (kWh / kW)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 font-bold">
            <span>Main Fuel Tank (gal — Unlocked)</span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={profile.mainTankGal}
              onChange={(e) => onChange({ ...profile, mainTankGal: Number(e.target.value) })}
              className="px-2.5 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>

          <label className="flex flex-col gap-1 font-bold">
            <span>Auxiliary / Wing Tank (gal)</span>
            <input
              type="number"
              step="0.5"
              min="0"
              value={profile.auxTankGal}
              onChange={(e) => onChange({ ...profile, auxTankGal: Number(e.target.value) })}
              className="px-2.5 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>

          <label className="flex flex-col gap-1 font-bold">
            <span>{spanLabel}</span>
            <input
              type="number"
              step="0.5"
              min="8"
              value={spanVal}
              onChange={(e) => updateSpan(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>

          <label className="flex flex-col gap-1 font-bold">
            <span>Gross Weight (lbs)</span>
            <input
              type="number"
              step="10"
              min="150"
              value={profile.grossWeightLbs}
              onChange={(e) => onChange({ ...profile, grossWeightLbs: Number(e.target.value) })}
              className="px-2.5 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>

          <label className="flex flex-col gap-1 font-bold">
            <span>Cruise Speed (knots)</span>
            <input
              type="number"
              step="1"
              min="15"
              value={profile.cruiseSpeedKts}
              onChange={(e) => onChange({ ...profile, cruiseSpeedKts: Number(e.target.value) })}
              className="px-2.5 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>

          <label className="flex flex-col gap-1 font-bold">
            <span>Burn Rate ({profile.engineType === 'electric' ? 'kW' : 'GPH'})</span>
            <input
              type="number"
              step="0.1"
              min="0.2"
              value={profile.cruiseGph}
              onChange={(e) => onChange({ ...profile, cruiseGph: Number(e.target.value) })}
              className="px-2.5 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono"
            />
          </label>

          <label className="flex flex-col gap-1 font-bold">
            <span>Airframe Drag Class</span>
            <select
              value={profile.dragClass}
              onChange={(e) => onChange({ ...profile, dragClass: e.target.value as DragClass })}
              className="px-2.5 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)]"
            >
              <option value="open_frame">Open-Frame Ultralight / PPG</option>
              <option value="strut_high_wing">Strut-Braced High-Wing</option>
              <option value="sleek_composite">Sleek Composite</option>
              <option value="rotorcraft">Helicopter / Gyroplane</option>
            </select>
          </label>

          <label className="flex items-center gap-2 font-bold pt-4">
            <input
              type="checkbox"
              checked={Boolean(profile.hasWinglets)}
              onChange={(e) => onChange({ ...profile, hasWinglets: e.target.checked })}
              className="w-4 h-4"
            />
            <span>Winglets / Tip Plates (+8% effective span)</span>
          </label>
        </div>

        {/* Wingspan GPH Estimator Box */}
        <div className="p-3 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs space-y-0.5">
            <div className="font-display font-bold tracking-wider uppercase text-[var(--tower-teal)]">
              WINGSPAN / AIRFRAME PHYSICS ESTIMATE
            </div>
            <div className="font-mono font-bold">
              Est. Burn: {gphEstimate.estimatedGph} {profile.engineType === 'electric' ? 'kW' : 'GPH'} •
              Req Power: {gphEstimate.estimatedHpRequired} HP •
              Est. Glide: {gphEstimate.estimatedGlideRatio}:1
            </div>
            <div className="font-mono text-[11px] opacity-80">
              Fuel Weight: {fuelCalc.fuelWeightLbs} lbs • Safe Range: {fuelCalc.safeRangeMiles} mi
              {fuelCalc.twoStrokeOilOz > 0 && ` • 2-Stroke Oil: ${fuelCalc.twoStrokeOilOz} oz/fill`}
            </div>
          </div>
          <button
            onClick={() =>
              onChange({
                ...profile,
                cruiseGph: gphEstimate.estimatedGph,
                glideRatio: gphEstimate.estimatedGlideRatio,
              })
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display font-bold text-xs uppercase cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            APPLY ESTIMATE
          </button>
        </div>

        {/* Custom Aircraft Cursor Garage */}
        <div className="space-y-2 border-t-2 border-[var(--border-bezel)] pt-3">
          <div className="font-display text-xs font-bold tracking-widest uppercase">
            CUSTOM MAP CURSOR &amp; PAINT
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['ultralight', 'paramotor', 'helicopter', 'ga_plane'] as CursorIconType[]).map((icon) => (
              <button
                key={icon}
                onClick={() => onChange({ ...profile, cursorIcon: icon })}
                className={`px-2.5 py-1 rounded border-2 border-[var(--border-bezel)] text-xs font-display font-bold uppercase cursor-pointer ${
                  profile.cursorIcon === icon
                    ? 'bg-[var(--tower-teal)] text-white'
                    : 'bg-[var(--bg-chassis)]'
                }`}
              >
                {icon.replace('_', ' ')}
              </button>
            ))}
            <div className="flex items-center gap-1.5 ml-auto">
              {CURSOR_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => onChange({ ...profile, cursorColor: c })}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                    profile.cursorColor === c ? 'border-white ring-2 ring-[var(--border-bezel)]' : 'border-[var(--border-bezel)]'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
