import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { CommunityPin } from './FlightMap';

export type PinModerationReason =
  | 'bogus_hazard'
  | 'private_property_trespassing'
  | 'spam_or_abuse'
  | 'outdated_cleared';

interface PinReportModalProps {
  pin: CommunityPin;
  onSubmitReport: (pin: CommunityPin, reason: PinModerationReason, details: string) => void;
  onClose: () => void;
}

const REASONS: { id: PinModerationReason; label: string; help: string }[] = [
  {
    id: 'bogus_hazard',
    label: 'Bogus / Inaccurate Report',
    help: 'False wind, fuel, or hazard info at this location.',
  },
  {
    id: 'private_property_trespassing',
    label: 'Private Property / Trespassing',
    help: 'Marks private land without permission or unsafe LZ.',
  },
  {
    id: 'outdated_cleared',
    label: 'Outdated / Condition Cleared',
    help: 'Fog lifted, wind calmed, or hazard is gone.',
  },
  {
    id: 'spam_or_abuse',
    label: 'Spam / Abusive Content',
    help: 'Unrelated content, ads, or inappropriate text.',
  },
];

export function PinReportModal({ pin, onSubmitReport, onClose }: PinReportModalProps) {
  const [reason, setReason] = useState<PinModerationReason>('bogus_hazard');
  const [details, setDetails] = useState('');

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-md p-4 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="font-display text-sm font-bold tracking-widest uppercase flex items-center gap-1.5 text-[var(--aviation-red)]">
            <Flag className="w-4 h-4" />
            REPORT PILOT PIN
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close pin report"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-2.5 text-xs">
          <div className="font-bold">{pin.title}</div>
          <div className="opacity-80 mt-0.5">{pin.notes}</div>
        </div>

        <div className="space-y-1.5">
          {REASONS.map((r) => (
            <label
              key={r.id}
              className={`flex items-start gap-2 p-2 rounded-xl border-2 text-xs cursor-pointer ${
                reason === r.id
                  ? 'border-[var(--tower-teal)] bg-[var(--tower-teal)]/10'
                  : 'border-[var(--border-bezel)] bg-[var(--bg-chassis)]'
              }`}
            >
              <input
                type="radio"
                name="pin-reason"
                checked={reason === r.id}
                onChange={() => setReason(r.id)}
                className="mt-0.5 accent-[var(--tower-teal)]"
              />
              <div>
                <div className="font-bold">{r.label}</div>
                <div className="text-[11px] opacity-75">{r.help}</div>
              </div>
            </label>
          ))}
        </div>

        <textarea
          rows={2}
          maxLength={250}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Optional details for moderation review..."
          className="w-full p-2 rounded-xl border border-[var(--border-bezel)] bg-[var(--bg-chassis)] text-xs font-mono focus:outline-none"
        />

        <div className="text-[11px] opacity-80">
          Submitting will immediately hide this pin from your map and flag it for moderation.
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] font-display text-xs font-bold uppercase cursor-pointer"
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={() => onSubmitReport(pin, reason, details.trim())}
            className="py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--aviation-red)] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer hover:brightness-110"
          >
            HIDE &amp; REPORT PIN
          </button>
        </div>
      </div>
    </div>
  );
}
