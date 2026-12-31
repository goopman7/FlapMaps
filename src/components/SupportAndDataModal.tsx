import { useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  ExternalLink,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import type { TermsAcceptanceRecord } from '../lib/offlineCache';

export type BugReportCategory =
  | 'airspace_error'
  | 'runway_or_ctaf'
  | 'weather_or_terrain'
  | 'app_bug';

interface SupportAndDataModalProps {
  position: [number, number];
  aircraftName: string;
  termsRecord: TermsAcceptanceRecord | null;
  onSubmitBugReport: (category: BugReportCategory, description: string) => Promise<void>;
  onWipeLocalData: () => void;
  onClose: () => void;
}

export function SupportAndDataModal({
  position,
  aircraftName,
  termsRecord,
  onSubmitBugReport,
  onWipeLocalData,
  onClose,
}: SupportAndDataModalProps) {
  const [tab, setTab] = useState<'bug' | 'legal' | 'delete'>('bug');
  const [category, setCategory] = useState<BugReportCategory>('airspace_error');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);

  const handleSend = async () => {
    if (description.trim().length < 5) return;
    setSubmitting(true);
    try {
      await onSubmitBugReport(category, description.trim());
      setSubmitted(true);
      setDescription('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 space-y-3.5 shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
            <FileText className="w-5 h-5 text-[var(--tower-teal)]" />
            SAFETY, LEGAL &amp; SUPPORT
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close support modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 font-display text-xs font-bold uppercase">
          <button
            type="button"
            onClick={() => setTab('bug')}
            className={`py-1.5 px-2 rounded-xl border-2 border-[var(--border-bezel)] cursor-pointer flex items-center justify-center gap-1 ${
              tab === 'bug' ? 'bg-[var(--tower-teal)] text-white' : 'bg-[var(--bg-chassis)]'
            }`}
          >
            <Bug className="w-3.5 h-3.5" />
            BAD DATA / BUG
          </button>
          <button
            type="button"
            onClick={() => setTab('legal')}
            className={`py-1.5 px-2 rounded-xl border-2 border-[var(--border-bezel)] cursor-pointer flex items-center justify-center gap-1 ${
              tab === 'legal' ? 'bg-[var(--tower-teal)] text-white' : 'bg-[var(--bg-chassis)]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            TERMS &amp; PRIVACY
          </button>
          <button
            type="button"
            onClick={() => setTab('delete')}
            className={`py-1.5 px-2 rounded-xl border-2 border-[var(--border-bezel)] cursor-pointer flex items-center justify-center gap-1 ${
              tab === 'delete'
                ? 'bg-[var(--aviation-red)] text-white'
                : 'bg-[var(--bg-chassis)]'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            DELETE DATA
          </button>
        </div>

        {tab === 'bug' && (
          <div className="space-y-3 text-xs">
            <p className="opacity-85">
              Spot an airspace mismatch, wrong CTAF frequency, runway change, or app glitch? Flag
              it below with your current coordinates attached automatically.
            </p>

            {submitted && (
              <div className="p-2.5 rounded-xl bg-[var(--radar-green)] text-white font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Report logged — thank you for helping keep FlapMaps accurate!
              </div>
            )}

            <label className="block space-y-1">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                ISSUE CATEGORY
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BugReportCategory)}
                className="w-full p-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono text-xs"
              >
                <option value="airspace_error">Airspace / TFR Discrepancy</option>
                <option value="runway_or_ctaf">Wrong Runway / CTAF / Fuel Info</option>
                <option value="weather_or_terrain">Weather / Terrain / AGL Mismatch</option>
                <option value="app_bug">App Bug / Routing / UI Issue</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-display font-bold uppercase text-[10px] opacity-75">
                WHAT HAPPENED?
              </span>
              <textarea
                rows={3}
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the field code, airspace zone, or bug..."
                className="w-full p-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-mono text-xs focus:outline-none"
              />
            </label>

            <div className="font-mono text-[10px] opacity-75 bg-[var(--bg-chassis)] p-2 rounded-lg border border-[var(--border-bezel)]">
              Auto-attached context: {position[0].toFixed(4)}, {position[1].toFixed(4)} ·{' '}
              {aircraftName} · FlapMaps v6
            </div>

            <button
              type="button"
              disabled={submitting || description.trim().length < 5}
              onClick={handleSend}
              className="w-full py-2.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer hover:brightness-110 disabled:opacity-45"
            >
              {submitting ? 'SUBMITTING...' : 'SUBMIT DATA / BUG REPORT'}
            </button>
          </div>
        )}

        {tab === 'legal' && (
          <div className="space-y-3 text-xs">
            <div className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-3 space-y-1 font-mono text-[11px]">
              <div>
                <strong>Accepted Terms Version:</strong> {termsRecord?.version ?? 'Not recorded'}
              </div>
              <div>
                <strong>Accepted On:</strong>{' '}
                {termsRecord?.acceptedAtIso
                  ? new Date(termsRecord.acceptedAtIso).toLocaleString()
                  : 'N/A'}
              </div>
              <div>
                <strong>Device Acceptance ID:</strong> {termsRecord?.deviceId ?? 'Local'}
              </div>
            </div>

            <div className="space-y-1.5">
              <a
                href="/terms.html"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-between p-2.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display font-bold uppercase text-[var(--tower-teal)]"
              >
                <span>Terms of Service &amp; Liability Disclaimer</span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <a
                href="/privacy.html"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-between p-2.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display font-bold uppercase text-[var(--tower-teal)]"
              >
                <span>Privacy Policy (Location &amp; Storage Disclosure)</span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <a
                href="/delete-account.html"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-between p-2.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display font-bold uppercase text-[var(--tower-teal)]"
              >
                <span>Web Account &amp; Data Deletion Page</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        )}

        {tab === 'delete' && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-[var(--aviation-red)]/10 border-2 border-[var(--aviation-red)] space-y-1.5">
              <div className="font-display font-bold uppercase text-[var(--aviation-red)] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                DELETE MY LOCAL FLAPMAPS DATA
              </div>
              <p className="opacity-90">
                Permanently removes your saved preferences, Hangar fuel calibrations, cached
                offline routes, hidden Pilot Pins, and Terms acceptance record from this device.
              </p>
            </div>

            {!confirmWipe ? (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="w-full py-2.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] text-[var(--aviation-red)] font-display text-xs font-bold uppercase tracking-wider cursor-pointer hover:bg-[var(--aviation-red)]/10"
              >
                STEP 1: REQUEST LOCAL DATA WIPE
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-xs font-bold uppercase cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  onClick={onWipeLocalData}
                  className="py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--aviation-red)] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer hover:brightness-110"
                >
                  CONFIRM WIPE NOW
                </button>
              </div>
            )}

            <a
              href="/delete-account.html"
              target="_blank"
              rel="noopener noreferrer"
              className="block text-center text-[11px] font-display font-bold uppercase underline text-[var(--tower-teal)]"
            >
              Need cloud record deletion? Open standalone deletion page &rarr;
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
