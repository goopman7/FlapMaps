import { useState } from 'react';
import {
  BookOpen,
  Eye,
  Fuel,
  Plane,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  STARTER_AIRCRAFT,
  createNewAircraftFromTemplate,
  getAircraftFuelCalibration,
  getAircraftLearningSummary,
  type AircraftProfile,
  type FuelCalibrationStore,
} from '../lib/flightPhysics';
import {
  AIRCRAFT_ICON_OPTIONS,
  LIVERY_COLORS,
  getAircraftSvg,
} from '../utils/aircraftIcons';

interface HangarModalProps {
  profile: AircraftProfile;
  fleet: AircraftProfile[];
  fuelCalStore: FuelCalibrationStore;
  logbookCount: number;
  initialCreateNew?: boolean;
  returnToPreflight?: boolean;
  onOpenLogbook: () => void;
  onResetFuelCalibration: (aircraftId: string) => void;
  onDeleteAircraft: (aircraftId: string) => void;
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

type NumericSpecKey =
  | 'cruiseSpeedKts'
  | 'burnRateGph'
  | 'wingspanFt'
  | 'mainTankGal'
  | 'auxTankGal'
  | 'glideRatio';

const NUMERIC_SPEC_BOUNDS: Record<
  NumericSpecKey,
  { min: number; max: number; fallback: number; integer?: boolean }
> = {
  cruiseSpeedKts: { min: 15, max: 220, fallback: 40, integer: true },
  burnRateGph: { min: 0.3, max: 25, fallback: 1.6 },
  wingspanFt: { min: 10, max: 70, fallback: 28 },
  mainTankGal: { min: 0.5, max: 80, fallback: 5 },
  auxTankGal: { min: 0, max: 50, fallback: 0 },
  glideRatio: { min: 2, max: 40, fallback: 7.5 },
};

function profileToNumStrings(p: AircraftProfile): Record<NumericSpecKey, string> {
  return {
    cruiseSpeedKts: String(p.cruiseSpeedKts),
    burnRateGph: String(p.burnRateGph),
    wingspanFt: String(p.wingspanFt),
    mainTankGal: String(p.mainTankGal),
    auxTankGal: String(p.auxTankGal),
    glideRatio: String(p.glideRatio),
  };
}

function clampSpec(key: NumericSpecKey, raw: string): number {
  const b = NUMERIC_SPEC_BOUNDS[key];
  const parsed = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(parsed)) return b.fallback;
  const clamped = Math.max(b.min, Math.min(b.max, parsed));
  return b.integer ? Math.round(clamped) : Number(clamped.toFixed(2));
}

export function HangarModal({
  profile,
  fleet,
  fuelCalStore,
  logbookCount,
  initialCreateNew = false,
  returnToPreflight = false,
  onOpenLogbook,
  onResetFuelCalibration,
  onDeleteAircraft,
  onChange,
  onClose,
}: HangarModalProps) {
  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(initialCreateNew);
  const [draft, setDraft] = useState<AircraftProfile>(() =>
    initialCreateNew
      ? createNewAircraftFromTemplate(STARTER_AIRCRAFT[0], fleet)
      : profile
  );
  const [numStr, setNumStr] = useState<Record<NumericSpecKey, string>>(() =>
    profileToNumStrings(
      initialCreateNew
        ? createNewAircraftFromTemplate(STARTER_AIRCRAFT[0], fleet)
        : profile
    )
  );

  const activeCal = getAircraftFuelCalibration(fuelCalStore, draft.id);
  const learningSummary = getAircraftLearningSummary(draft, activeCal);

  const handleSelectSavedAircraft = (saved: AircraftProfile) => {
    setIsCreatingNew(false);
    setDraft(saved);
    setNumStr(profileToNumStrings(saved));
  };

  const handleStartNewAircraft = () => {
    const fresh = createNewAircraftFromTemplate(STARTER_AIRCRAFT[0], fleet);
    fresh.headingConeVisibility = draft.headingConeVisibility;
    setIsCreatingNew(true);
    setDraft(fresh);
    setNumStr(profileToNumStrings(fresh));
  };

  const handleSelectClassTemplate = (preset: AircraftProfile) => {
    setDraft((prev) => {
      const next: AircraftProfile = {
        ...preset,
        id: prev.id,
        name: isCreatingNew ? `${preset.name.split('(')[0].trim()} #${fleet.filter((f) => f.category === preset.category).length + 1}` : prev.name,
        headingConeVisibility: prev.headingConeVisibility,
      };
      setNumStr(profileToNumStrings(next));
      return next;
    });
  };

  const handleNumChange = (key: NumericSpecKey, raw: string) => {
    const cleaned = NUMERIC_SPEC_BOUNDS[key].integer
      ? raw.replace(/[^0-9]/g, '')
      : raw.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
    setNumStr((prev) => ({ ...prev, [key]: cleaned }));
    const parsed = Number(cleaned);
    if (cleaned.trim() !== '' && Number.isFinite(parsed)) {
      setDraft((d) => ({ ...d, [key]: parsed }));
    }
  };

  const handleNumBlur = (key: NumericSpecKey) => {
    const finalVal = clampSpec(key, numStr[key]);
    setDraft((d) => ({ ...d, [key]: finalVal }));
    setNumStr((prev) => ({ ...prev, [key]: String(finalVal) }));
  };

  const handleSave = () => {
    const finalized: AircraftProfile = {
      ...draft,
      name: draft.name.trim() || 'My Aircraft',
      cruiseSpeedKts: clampSpec('cruiseSpeedKts', numStr.cruiseSpeedKts),
      burnRateGph: clampSpec('burnRateGph', numStr.burnRateGph),
      wingspanFt: clampSpec('wingspanFt', numStr.wingspanFt),
      mainTankGal: clampSpec('mainTankGal', numStr.mainTankGal),
      auxTankGal: clampSpec('auxTankGal', numStr.auxTankGal),
      glideRatio: clampSpec('glideRatio', numStr.glideRatio),
    };
    onChange(finalized);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Sticky Header */}
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] px-4 py-3 shrink-0 bg-[var(--bg-panel)]">
          <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
            <Plane className="w-5 h-5 text-[var(--tower-teal)] shrink-0" />
            {isCreatingNew ? 'CREATE NEW AIRCRAFT' : 'MY HANGAR · FLEET & SPECS'}
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close hangar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1 min-h-0">
          {/* MY SAVED FLEET BAR */}
          <div className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-display text-[11px] font-bold uppercase tracking-wider">
                MY SAVED AIRCRAFT ({fleet.length})
              </div>
              <button
                type="button"
                onClick={handleStartNewAircraft}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-[11px] font-bold uppercase cursor-pointer hover:brightness-105"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                + NEW AIRCRAFT
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {fleet.map((craft) => {
                const selected = !isCreatingNew && draft.id === craft.id;
                const cCal = getAircraftFuelCalibration(fuelCalStore, craft.id);
                const cSummary = getAircraftLearningSummary(craft, cCal);
                return (
                  <div
                    key={craft.id}
                    className={`flex items-center rounded-lg border-2 overflow-hidden ${
                      selected
                        ? 'border-[var(--tower-teal)] bg-[#121822] text-white shadow'
                        : 'border-[var(--border-bezel)] bg-[var(--bg-panel)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSavedAircraft(craft)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-left cursor-pointer"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/40 shrink-0"
                        style={{ backgroundColor: craft.liveryColor }}
                      />
                      <span className="font-display text-xs font-bold uppercase max-w-[140px] truncate">
                        {craft.name}
                      </span>
                      <span
                        className={`px-1 py-0.5 rounded font-mono text-[9px] font-bold ${
                          cSummary.stage === 'DIALED_IN'
                            ? 'bg-[#16a34a] text-white'
                            : cSummary.stage === 'CALIBRATING'
                            ? 'bg-[var(--runway-yellow)] text-[#111317]'
                            : selected
                            ? 'bg-white/15 text-slate-200'
                            : 'bg-black/10 opacity-75'
                        }`}
                      >
                        {cSummary.stage === 'BASELINE'
                          ? 'SPEC'
                          : `${Math.max(cSummary.flightsLogged, cSummary.speedFlightsLogged)}F`}
                      </span>
                    </button>
                    {fleet.length > 1 && (
                      <button
                        type="button"
                        title={`Delete ${craft.name}`}
                        onClick={() => {
                          onDeleteAircraft(craft.id);
                          if (draft.id === craft.id) {
                            const remaining = fleet.find((f) => f.id !== craft.id);
                            if (remaining) {
                              handleSelectSavedAircraft(remaining);
                            }
                          }
                        }}
                        className={`px-1.5 py-1.5 border-l cursor-pointer ${
                          selected
                            ? 'border-white/15 text-[#fca5a5] hover:bg-[#dc2626] hover:text-white'
                            : 'border-[var(--border-bezel)]/30 text-[var(--aviation-red)] hover:bg-[var(--aviation-red)]/15'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}

              {isCreatingNew && (
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border-2 border-[var(--runway-yellow)] bg-[#121822] text-[var(--runway-yellow)] font-display text-xs font-bold uppercase">
                  <Sparkles className="w-3.5 h-3.5" />
                  NEW: {draft.name || 'UNNAMED'}
                </div>
              )}
            </div>
          </div>

          {/* AIRCRAFT CLASS TEMPLATE & AIRSPACE RULES */}
          <div className="space-y-1.5">
            <div className="font-display text-[11px] font-bold uppercase tracking-wider opacity-75">
              FAA AIRCRAFT CLASS (CONTROLS AIRSPACE RULES &amp; LANDING SNAP FIT)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STARTER_AIRCRAFT.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectClassTemplate(preset)}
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

          {/* MAP ICON PICKER */}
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

          {/* LIVERY COLOR */}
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

          {/* FORWARD HEADING CONE SLIDER */}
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

          {/* AIRCRAFT SPECS (CLEAN STRING INPUTS — FREELY DELETABLE) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs col-span-2 sm:col-span-3">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Aircraft Name / Tail #
              </span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="e.g. N103CB Quicksilver"
                className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none focus:border-[var(--tower-teal)]"
              />
            </label>

            <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Cruise Speed (KT)
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={numStr.cruiseSpeedKts}
                onChange={(e) => handleNumChange('cruiseSpeedKts', e.target.value)}
                onBlur={() => handleNumBlur('cruiseSpeedKts')}
                placeholder="40"
                className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none focus:border-[var(--tower-teal)]"
              />
            </label>

            <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Fuel Burn (GPH)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={numStr.burnRateGph}
                onChange={(e) => handleNumChange('burnRateGph', e.target.value)}
                onBlur={() => handleNumBlur('burnRateGph')}
                placeholder="1.6"
                className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none focus:border-[var(--tower-teal)]"
              />
            </label>

            <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Wingspan (FT)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={numStr.wingspanFt}
                onChange={(e) => handleNumChange('wingspanFt', e.target.value)}
                onBlur={() => handleNumBlur('wingspanFt')}
                placeholder="28"
                className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none focus:border-[var(--tower-teal)]"
              />
            </label>

            <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Main Tank (GAL)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={numStr.mainTankGal}
                onChange={(e) => handleNumChange('mainTankGal', e.target.value)}
                onBlur={() => handleNumBlur('mainTankGal')}
                placeholder="5"
                className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none focus:border-[var(--tower-teal)]"
              />
            </label>

            <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Aux Tank (GAL)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={numStr.auxTankGal}
                onChange={(e) => handleNumChange('auxTankGal', e.target.value)}
                onBlur={() => handleNumBlur('auxTankGal')}
                placeholder="0"
                className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none focus:border-[var(--tower-teal)]"
              />
            </label>

            <label className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-lg p-2 text-xs">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Glide Ratio (e.g. 7:1)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={numStr.glideRatio}
                onChange={(e) => handleNumChange('glideRatio', e.target.value)}
                onBlur={() => handleNumBlur('glideRatio')}
                placeholder="7.5"
                className="mt-0.5 w-full font-mono font-bold text-sm bg-transparent border-b border-[var(--border-bezel)] focus:outline-none focus:border-[var(--tower-teal)]"
              />
            </label>
          </div>

          {/* EVOLVING PER-AIRCRAFT PERFORMANCE LEARNING CARD */}
          <div className="bg-[var(--bg-chassis)] p-2.5 rounded-xl border-2 border-[var(--border-bezel)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-start gap-2 min-w-0">
              <Fuel className="w-4 h-4 text-[var(--radar-green)] shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5 font-display font-bold uppercase text-[11px]">
                  <span>ADAPTIVE AIRCRAFT LEARNING</span>
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[9px] ${
                      learningSummary.stage === 'DIALED_IN'
                        ? 'bg-[var(--radar-green)] text-white'
                        : learningSummary.stage === 'CALIBRATING'
                        ? 'bg-[var(--runway-yellow)] text-[#111317]'
                        : 'bg-black/15'
                    }`}
                  >
                    {learningSummary.badge}
                  </span>
                </div>
                <div className="text-[11px] opacity-85">{learningSummary.headline}</div>
                {learningSummary.totalLoggedMiles > 0 && (
                  <div className="text-[10px] font-mono opacity-75">
                    Logged on this aircraft: {learningSummary.totalLoggedMiles} MI
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLogbook();
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-[10px] font-bold uppercase cursor-pointer hover:brightness-110"
              >
                <BookOpen className="w-3 h-3" />
                LOGBOOK ({logbookCount})
              </button>
              {learningSummary.stage !== 'BASELINE' && (
                <button
                  type="button"
                  onClick={() => onResetFuelCalibration(draft.id)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-display text-[10px] font-bold uppercase cursor-pointer hover:bg-[var(--runway-yellow)]/25"
                >
                  <RotateCcw className="w-3 h-3" />
                  RESET LEARNING
                </button>
              )}
            </div>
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
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--border-bezel)] px-4 py-2.5 shrink-0 bg-[var(--bg-panel)]">
          <span className="text-[10px] font-mono opacity-75">
            Each aircraft saves its own specs &amp; learned fuel/speed curve locally.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-xs font-bold uppercase cursor-pointer"
            >
              {returnToPreflight ? 'BACK' : 'CANCEL'}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 sm:px-5 py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer hover:brightness-110"
            >
              {returnToPreflight
                ? 'SAVE & RETURN TO PREFLIGHT'
                : isCreatingNew
                ? 'CREATE & SELECT AIRCRAFT'
                : 'SAVE AIRCRAFT & RULES'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
