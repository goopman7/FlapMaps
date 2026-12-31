import { useState } from 'react';
import { CheckCircle2, Crosshair, MapPin, PlusCircle, ShieldAlert, Trash2, X } from 'lucide-react';
import type { PitStop } from '../lib/flightRouter';
import { createPersonalLzEntry } from '../lib/personalLzs';

interface PersonalLzModalProps {
  personalLzs: PitStop[];
  currentPosition: [number, number];
  currentDestination: [number, number];
  onAddPersonalLz: (lz: PitStop) => void;
  onDeletePersonalLz: (code: string) => void;
  onFlyToPersonalLz: (lz: PitStop) => void;
  onClose: () => void;
}

export function PersonalLzModal({
  personalLzs,
  currentPosition,
  currentDestination,
  onAddPersonalLz,
  onDeletePersonalLz,
  onFlyToPersonalLz,
  onClose,
}: PersonalLzModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [latStr, setLatStr] = useState(currentDestination[0].toFixed(5));
  const [lonStr, setLonStr] = useState(currentDestination[1].toFixed(5));
  const [surface, setSurface] = useState<PitStop['surface']>('Open Field');
  const [runwayLengthStr, setRunwayLengthStr] = useState('900');
  const [hasMogasNearby, setHasMogasNearby] = useState(false);
  const [notes, setNotes] = useState('');
  const [permissionConfirmed, setPermissionConfirmed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = () => {
    const lat = Number(latStr);
    const lon = Number(lonStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setErrorMsg('Enter valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }
    if (!name.trim()) {
      setErrorMsg('Give your personal landing spot a name (e.g., "Uncle Bob Pasture").');
      return;
    }
    if (!permissionConfirmed) {
      setErrorMsg('Confirm landowner permission and visual obstacle inspection before saving.');
      return;
    }

    const entry = createPersonalLzEntry({
      code: code || `MY${personalLzs.length + 1}`,
      name,
      lat,
      lon,
      surface,
      runwayLengthFt: Math.max(150, Math.min(8000, Number(runwayLengthStr) || 900)),
      notes,
      hasMogasNearby,
    });

    onAddPersonalLz(entry);
    setCode('');
    setName('');
    setNotes('');
    setPermissionConfirmed(false);
    setErrorMsg(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto p-4 space-y-3.5 shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div>
            <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#a855f7]" />
              MY PERSONAL LZs (LOCAL ONLY)
            </div>
            <div className="text-[11px] opacity-80">
              Saved strictly on this device — never shared publicly. Works in Auto-Snap, Pitstops, &amp; Divert.
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close personal LZs"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Saved List */}
        {personalLzs.length > 0 && (
          <div className="space-y-1.5">
            <div className="font-display text-[11px] font-bold uppercase tracking-wider opacity-75">
              SAVED ON THIS DEVICE ({personalLzs.length})
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-0.5">
              {personalLzs.map((lz) => (
                <div
                  key={lz.code}
                  className="p-2 rounded-xl border-2 border-[#a855f7] bg-[var(--bg-chassis)] text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">
                      ★ {lz.code} — {lz.name}
                    </div>
                    <div className="text-[10px] font-mono opacity-80">
                      {lz.surface} ({lz.runwayLengthFt} ft) · {lz.lat.toFixed(4)}, {lz.lon.toFixed(4)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onFlyToPersonalLz(lz);
                        onClose();
                      }}
                      className="px-2 py-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-[10px] font-bold uppercase cursor-pointer"
                    >
                      FLY HERE
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePersonalLz(lz.code)}
                      className="p-1.5 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-panel)] text-[var(--aviation-red)] cursor-pointer"
                      aria-label={`Delete ${lz.code}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Add New Personal LZ Form */}
        <div className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-3 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-display text-xs font-bold uppercase tracking-wider flex items-center gap-1">
              <PlusCircle className="w-3.5 h-3.5 text-[#a855f7]" />
              ADD PRIVATE FIELD / MEADOW LZ
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setLatStr(currentPosition[0].toFixed(5));
                  setLonStr(currentPosition[1].toFixed(5));
                }}
                className="px-2 py-0.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-[10px] font-bold cursor-pointer flex items-center gap-1"
              >
                <Crosshair className="w-3 h-3" />
                MY GPS
              </button>
              <button
                type="button"
                onClick={() => {
                  setLatStr(currentDestination[0].toFixed(5));
                  setLonStr(currentDestination[1].toFixed(5));
                }}
                className="px-2 py-0.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-[10px] font-bold cursor-pointer flex items-center gap-1"
              >
                <MapPin className="w-3 h-3" />
                DEST PIN
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <label className="col-span-2">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Field Name
              </span>
              <input
                type="text"
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Home Meadow / Smith Farm"
                className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
              />
            </label>
            <label>
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Short Code
              </span>
              <input
                type="text"
                maxLength={5}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={`MY${personalLzs.length + 1}`}
                className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs uppercase"
              />
            </label>

            <label>
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Latitude
              </span>
              <input
                type="text"
                value={latStr}
                onChange={(e) => setLatStr(e.target.value)}
                className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
              />
            </label>
            <label>
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Longitude
              </span>
              <input
                type="text"
                value={lonStr}
                onChange={(e) => setLonStr(e.target.value)}
                className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
              />
            </label>
            <label>
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Clear Length (FT)
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={runwayLengthStr}
                onChange={(e) => setRunwayLengthStr(e.target.value.replace(/[^0-9]/g, ''))}
                onBlur={() => {
                  const v = Math.max(150, Math.min(8000, Number(runwayLengthStr) || 900));
                  setRunwayLengthStr(String(v));
                }}
                placeholder="900"
                className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
              />
            </label>

            <label className="col-span-2 sm:col-span-2">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Surface Type
              </span>
              <select
                value={surface}
                onChange={(e) => setSurface(e.target.value as PitStop['surface'])}
                className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
              >
                <option value="Open Field">Open Field / Meadow</option>
                <option value="Turf / Grass">Turf / Grass Strip</option>
                <option value="Helipad / Turf">Helipad / Small Clearing</option>
                <option value="Paved">Paved</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={hasMogasNearby}
                onChange={(e) => setHasMogasNearby(e.target.checked)}
                className="w-4 h-4 accent-[var(--radar-green)]"
              />
              <span className="font-bold text-[11px]">Mogas / Fuel</span>
            </label>

            <label className="col-span-2 sm:col-span-3">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                Obstacle &amp; Wind Notes
              </span>
              <input
                type="text"
                maxLength={140}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Power lines on east road, land north-south"
                className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
              />
            </label>
          </div>

          <label className="flex items-start gap-2 p-2 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-bezel)] cursor-pointer">
            <input
              type="checkbox"
              checked={permissionConfirmed}
              onChange={(e) => setPermissionConfirmed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#a855f7] shrink-0"
            />
            <span className="text-[11px] leading-snug">
              <strong>Landowner Permission &amp; Safety Check:</strong> I confirm I have legal
              permission to land here and have visually checked for wires, fences, ditches, and
              slope.
            </span>
          </label>

          {errorMsg && (
            <div className="p-2 rounded-lg bg-[var(--aviation-red)]/15 border border-[var(--aviation-red)] text-[var(--aviation-red)] font-bold text-[11px] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleSave}
            className="w-full py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[#9333ea] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer hover:brightness-110 flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            SAVE PERSONAL LZ TO DEVICE
          </button>
        </div>
      </div>
    </div>
  );
}
