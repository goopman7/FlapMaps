import { useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Fuel,
  MapPin,
  Plane,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import {
  exportLogbookCsv,
  summarizeLogbook,
  type FlightLogEntry,
} from '../lib/flightLogbook';
import { exportLogbookSummaryToGpx } from '../lib/gpxExport';
import {
  formatDurationCompact,
  getAircraftFuelCalibration,
  getAircraftLearningSummary,
  type AircraftProfile,
  type FuelCalibrationStore,
} from '../lib/flightPhysics';

interface LogbookModalProps {
  entries: FlightLogEntry[];
  aircraft: AircraftProfile;
  fleet: AircraftProfile[];
  fuelCalStore: FuelCalibrationStore;
  onDeleteEntry: (id: string) => void;
  onAddManualEntry: (params: {
    departureCode: string;
    arrivalCode: string;
    distanceMiles: number;
    durationMinutes: number;
    actualBurnGal: number | null;
    notes: string;
  }) => void;
  onClose: () => void;
}

export function LogbookModal({
  entries,
  aircraft,
  fleet,
  fuelCalStore,
  onDeleteEntry,
  onAddManualEntry,
  onClose,
}: LogbookModalProps) {
  const [includeSim, setIncludeSim] = useState(false);
  const [aircraftFilterId, setAircraftFilterId] = useState<string>('ALL');
  const [addingManual, setAddingManual] = useState(false);
  const [depStr, setDepStr] = useState('');
  const [arrStr, setArrStr] = useState('');
  const [distStr, setDistStr] = useState('');
  const [durStr, setDurStr] = useState('');
  const [burnStr, setBurnStr] = useState('');
  const [notesStr, setNotesStr] = useState('');

  const filteredByCraft = useMemo(
    () =>
      aircraftFilterId === 'ALL'
        ? entries
        : entries.filter((e) => e.aircraftId === aircraftFilterId),
    [entries, aircraftFilterId]
  );
  const summary = useMemo(
    () => summarizeLogbook(filteredByCraft, includeSim),
    [filteredByCraft, includeSim]
  );
  const visibleEntries = useMemo(
    () => (includeSim ? filteredByCraft : filteredByCraft.filter((e) => !e.wasSimFlight)),
    [filteredByCraft, includeSim]
  );

  const inspectedAircraft =
    aircraftFilterId === 'ALL'
      ? aircraft
      : fleet.find((f) => f.id === aircraftFilterId) ?? aircraft;
  const inspectedCal = getAircraftFuelCalibration(fuelCalStore, inspectedAircraft.id);
  const inspectedSummary = getAircraftLearningSummary(inspectedAircraft, inspectedCal);

  const handleExportCsv = () => {
    const csv = exportLogbookCsv(visibleEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flapmaps-logbook-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitManual = () => {
    const dist = Number(distStr);
    const dur = Number(durStr);
    const burn = burnStr.trim() === '' ? null : Number(burnStr);
    if (!Number.isFinite(dist) || dist <= 0) return;
    onAddManualEntry({
      departureCode: depStr.trim().toUpperCase() || 'LOCAL',
      arrivalCode: arrStr.trim().toUpperCase() || 'LOCAL',
      distanceMiles: dist,
      durationMinutes: Number.isFinite(dur) && dur > 0 ? dur : Math.max(5, Math.round((dist / Math.max(15, aircraft.cruiseSpeedKts * 1.15)) * 60)),
      actualBurnGal: burn !== null && Number.isFinite(burn) && burn > 0 ? burn : null,
      notes: notesStr,
    });
    setDepStr('');
    setArrStr('');
    setDistStr('');
    setDurStr('');
    setBurnStr('');
    setNotesStr('');
    setAddingManual(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="enamel-plate rounded-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Sticky Header */}
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] px-4 py-3 shrink-0 bg-[var(--bg-panel)]">
          <div>
            <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[var(--tower-teal)] shrink-0" />
              PILOT LOGBOOK &amp; EFFICIENCY
            </div>
            <div className="text-[10px] font-mono opacity-75">
              Saved locally on this device · works 100% offline aloft
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close logbook"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3.5 flex-1 min-h-0">
          {/* Top KPI Split-Flap Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="split-flap px-2.5 py-2">
              <div className="text-[9px] opacity-75 uppercase">TOTAL MILES</div>
              <div className="text-lg font-bold">{summary.totalMiles} MI</div>
              <div className="text-[10px] opacity-75">{summary.flightCount} flights</div>
            </div>
            <div className="split-flap px-2.5 py-2">
              <div className="text-[9px] opacity-75 uppercase">FLIGHT TIME</div>
              <div className="text-lg font-bold">
                {summary.totalMinutes > 0 ? formatDurationCompact(summary.totalMinutes) : '0M'}
              </div>
              <div className="text-[10px] opacity-75">
                {(summary.totalMinutes / 60).toFixed(1)} hrs
              </div>
            </div>
            <div className="split-flap px-2.5 py-2">
              <div className="text-[9px] opacity-75 uppercase">AVG REAL MPG</div>
              <div className="text-lg font-bold text-[#4ade80]">
                {summary.avgActualMpg !== null ? `${summary.avgActualMpg}` : '—'}
              </div>
              <div className="text-[10px] opacity-75">
                {summary.avgActualGph !== null ? `${summary.avgActualGph} GPH` : 'Log fuel post-flight'}
              </div>
            </div>
            <div className="split-flap px-2.5 py-2">
              <div className="text-[9px] opacity-75 uppercase">PLACES VISITED</div>
              <div className="text-lg font-bold text-[var(--runway-yellow)]">
                {summary.locations.length}
              </div>
              <div className="text-[10px] opacity-75">unique strips/LZs</div>
            </div>
          </div>

          {/* Fleet Filter + Active Aircraft Adaptive Intelligence Card */}
          <div className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-2.5 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-display font-bold uppercase text-[11px]">
                <Fuel className="w-4 h-4 text-[var(--radar-green)] shrink-0" />
                <span>{inspectedAircraft.name}</span>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] ${
                    inspectedSummary.stage === 'DIALED_IN'
                      ? 'bg-[var(--radar-green)] text-white'
                      : inspectedSummary.stage === 'CALIBRATING'
                      ? 'bg-[var(--runway-yellow)] text-[#111317]'
                      : 'bg-black/15'
                  }`}
                >
                  {inspectedSummary.badge}
                </span>
              </div>

              {fleet.length > 1 && (
                <select
                  aria-label="Filter logbook by aircraft"
                  value={aircraftFilterId}
                  onChange={(e) => setAircraftFilterId(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-display text-[10px] font-bold uppercase cursor-pointer"
                >
                  <option value="ALL">ALL AIRCRAFT ({fleet.length})</option>
                  {fleet.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="text-[11px] opacity-85">{inspectedSummary.headline}</div>
          </div>

          {/* Visited Locations Chips */}
          {summary.locations.length > 0 && (
            <div className="space-y-1">
              <div className="font-display text-[10px] font-bold uppercase tracking-wider opacity-75 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                LOCATIONS VISITED
              </div>
              <div className="flex flex-wrap gap-1.5">
                {summary.locations.map((loc) => (
                  <span
                    key={loc.code}
                    className="px-2 py-0.5 rounded-md bg-[#121822] text-white border border-[var(--border-bezel)] font-mono text-[11px] font-bold"
                  >
                    {loc.code}{' '}
                    <span className="text-[var(--runway-yellow)]">×{loc.visits}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Controls Bar: Real vs Sim toggle, Add Manual Flight, Export CSV */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs font-mono cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSim}
                onChange={(e) => setIncludeSim(e.target.checked)}
                className="w-3.5 h-3.5 accent-[var(--tower-teal)]"
              />
              <span>Include Test Flight Sim runs</span>
            </label>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAddingManual((v) => !v)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--runway-yellow)] text-[#111317] font-display text-[11px] font-bold uppercase cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                {addingManual ? 'CLOSE FORM' : '+ LOG FLIGHT'}
              </button>
              {visibleEntries.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-[11px] font-bold uppercase cursor-pointer hover:bg-[var(--tower-teal)]/15"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportLogbookSummaryToGpx(visibleEntries)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-[11px] font-bold uppercase cursor-pointer hover:bg-[var(--tower-teal)]/15"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--tower-teal)]" />
                    GPX
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Quick Manual Flight Entry Form (great for logging offline hops or fuel checks) */}
          {addingManual && (
            <div className="bg-[var(--bg-chassis)] border-2 border-[var(--tower-teal)] rounded-xl p-3 space-y-2.5 text-xs">
              <div className="font-display font-bold uppercase text-[11px] text-[var(--tower-teal)]">
                LOG REAL FLIGHT FOR {aircraft.name.toUpperCase()}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <label className="block">
                  <span className="font-display text-[10px] font-bold uppercase opacity-75">FROM CODE</span>
                  <input
                    type="text"
                    placeholder="KAJR"
                    value={depStr}
                    onChange={(e) => setDepStr(e.target.value)}
                    className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs uppercase"
                  />
                </label>
                <label className="block">
                  <span className="font-display text-[10px] font-bold uppercase opacity-75">TO CODE</span>
                  <input
                    type="text"
                    placeholder="9A0"
                    value={arrStr}
                    onChange={(e) => setArrStr(e.target.value)}
                    className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs uppercase"
                  />
                </label>
                <label className="block">
                  <span className="font-display text-[10px] font-bold uppercase opacity-75">MILES FLOWN *</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="24.5"
                    value={distStr}
                    onChange={(e) => setDistStr(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="font-display text-[10px] font-bold uppercase opacity-75">TIME (MIN)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="35"
                    value={durStr}
                    onChange={(e) => setDurStr(e.target.value.replace(/[^0-9]/g, ''))}
                    className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="font-display text-[10px] font-bold uppercase opacity-75">FUEL BURNED (GAL)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.9"
                    value={burnStr}
                    onChange={(e) => setBurnStr(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
                  />
                </label>
                <label className="block col-span-2 sm:col-span-1">
                  <span className="font-display text-[10px] font-bold uppercase opacity-75">NOTES</span>
                  <input
                    type="text"
                    placeholder="Smooth morning air"
                    value={notesStr}
                    onChange={(e) => setNotesStr(e.target.value)}
                    className="mt-0.5 w-full p-1.5 rounded border border-[var(--border-bezel)] bg-[var(--bg-panel)] font-mono text-xs"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSubmitManual}
                  disabled={!distStr || Number(distStr) <= 0}
                  className="px-4 py-1.5 rounded-lg border-2 border-[var(--border-bezel)] bg-[var(--radar-green)] text-white font-display text-xs font-bold uppercase cursor-pointer disabled:opacity-45"
                >
                  SAVE ENTRY
                </button>
              </div>
            </div>
          )}

          {/* Flight History List */}
          {visibleEntries.length === 0 ? (
            <div className="bg-[var(--bg-chassis)] border border-dashed border-[var(--border-bezel)] rounded-xl p-5 text-center space-y-1.5 text-xs">
              <Plane className="w-6 h-6 mx-auto text-[var(--tower-teal)] opacity-75" />
              <div className="font-display font-bold uppercase tracking-wide">
                NO {includeSim ? '' : 'REAL '}FLIGHTS LOGGED YET
              </div>
              <div className="opacity-80 max-w-md mx-auto">
                Start a flight in Travel Mode (or run a Test Flight Sim and toggle &quot;Include Test
                Flight Sim runs&quot; above). When you tap <strong>END</strong>, FlapMaps saves your
                route, miles, visited strips, and actual fuel burn here automatically.
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {visibleEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-display font-bold text-sm uppercase">
                        <span>
                          {entry.departureCode} → {entry.arrivalCode}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${
                            entry.wasSimFlight
                              ? 'bg-[var(--runway-yellow)] text-[#111317]'
                              : 'bg-[var(--radar-green)] text-white'
                          }`}
                        >
                          {entry.wasSimFlight ? 'SIM' : 'REAL'}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono opacity-75 truncate">
                        {new Date(entry.dateIso).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}{' '}
                        · {entry.aircraftName}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      title="Delete logbook entry"
                      className="p-1 rounded hover:bg-[var(--aviation-red)]/15 text-[var(--aviation-red)] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
                    <span>
                      <strong>{entry.distanceMiles} MI</strong> · {formatDurationCompact(entry.durationMinutes)}
                    </span>
                    {entry.actualBurnGal !== null ? (
                      <span className="text-[var(--radar-green)] font-bold">
                        Burned {entry.actualBurnGal} GAL
                        {entry.actualMpg ? ` (${entry.actualMpg} MPG` : ''}
                        {entry.actualGph ? ` · ${entry.actualGph} GPH)` : entry.actualMpg ? ')' : ''}
                      </span>
                    ) : (
                      <span className="opacity-70">Est. burn {entry.estimatedBurnGal} GAL (uncalibrated)</span>
                    )}
                  </div>

                  {entry.visitedStops.length > 0 && (
                    <div className="text-[10px] font-mono opacity-80">
                      Stops: {entry.visitedStops.join(' → ')}
                    </div>
                  )}

                  {entry.notes && (
                    <div className="text-[11px] italic opacity-85 border-t border-[var(--border-bezel)]/20 pt-1">
                      {entry.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
