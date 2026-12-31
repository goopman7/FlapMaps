import { useState } from 'react';
import { Plane, X } from 'lucide-react';
import { STARTER_AIRCRAFT, type AircraftProfile } from '../lib/flightPhysics';
import {
  AIRCRAFT_ICON_OPTIONS,
  LIVERY_COLORS,
  getAircraftSvg,
} from '../utils/aircraftIcons';

interface HangarModalProps {
  profile: AircraftProfile;
  onChange: (updated: AircraftProfile) => void;
  onClose: () => void;
}

export function HangarModal({ profile, onChange, onClose }: HangarModalProps) {
  const [draft, setDraft] = useState<AircraftProfile>(profile);

  const handleSave = () => {
    onChange(draft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 space-y-4 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
            <Plane className="w-5 h-5 text-[var(--tower-teal)]" />
            HANGAR · AIRCRAFT &amp; MAP ICON CUSTOMIZER
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close hangar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Starter Presets */}
        <div className="space-y-1.5">
          <div className="font-display text-[11px] font-bold uppercase tracking-wider opacity-75">
            QUICK PRESETS
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STARTER_AIRCRAFT.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setDraft(preset)}
                className={`px-2.5 py-1 rounded-lg border-2 border-[var(--border-bezel)] font-display text-xs font-bold uppercase cursor-pointer ${
                  draft.id === preset.id
                    ? 'bg-[var(--tower-teal)] text-white'
                    : 'bg-[var(--bg-chassis)]'
                }`}
              >
                {preset.name.split('(')[0].trim()}
              </button>
            ))}
          </div>
        </div>

        {/* Aircraft Map Icon Selector with Live SVG Previews */}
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
                      __html: getAircraftSvg(opt.id, draft.liveryColor, 44, false),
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

        {/* Livery Color Picker */}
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

        {/* Aircraft Performance & Tank Specs */}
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
              Fuel Reserve (MIN)
            </span>
            <input
              type="number"
              min={10}
              max={60}
              value={draft.reserveMinutes}
              onChange={(e) =>
                setDraft((d) => ({ ...d, reserveMinutes: Number(e.target.value) || 20 }))
              }
              className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none"
            />
          </label>
        </div>

        {/* Strobe Toggle */}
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

        {/* Save Button */}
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
            SAVE AIRCRAFT &amp; ICON
          </button>
        </div>
      </div>
    </div>
  );
}
