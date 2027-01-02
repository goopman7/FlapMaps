import { useState } from 'react';
import { ExternalLink, ShieldAlert } from 'lucide-react';
import { CURRENT_TERMS_VERSION } from '../lib/offlineCache';

interface LegalDisclaimerModalProps {
  onAccept: (version: string) => void;
}

const CURRENT_YEAR = new Date().getFullYear();
const BIRTH_YEARS = Array.from({ length: 100 }, (_, i) => CURRENT_YEAR - i);

export function LegalDisclaimerModal({ onAccept }: LegalDisclaimerModalProps) {
  const [agreed, setAgreed] = useState(false);
  const [birthYear, setBirthYear] = useState('');
  const [ageError, setAgeError] = useState<string | null>(null);

  const handleContinue = () => {
    const yr = parseInt(birthYear, 10);
    if (!yr || yr < 1900 || yr > CURRENT_YEAR) {
      setAgeError('Select your year of birth to continue.');
      return;
    }
    if (CURRENT_YEAR - yr < 13) {
      setAgeError('FlapMaps requires users to meet the minimum age requirement (13+).');
      return;
    }
    setAgeError(null);
    onAccept(CURRENT_TERMS_VERSION);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="enamel-plate rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 space-y-3.5 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[var(--aviation-red)] shrink-0" />
            <h2 className="font-display text-base font-bold tracking-widest uppercase">
              FLAPMAPS PILOT SAFETY &amp; TERMS AGREEMENT
            </h2>
          </div>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-chassis)] border border-[var(--border-bezel)]">
            {CURRENT_TERMS_VERSION}
          </span>
        </div>

        <div className="space-y-2.5 text-xs leading-relaxed bg-[var(--bg-chassis)] p-3 rounded-xl border border-[var(--border-bezel)] max-h-56 overflow-y-auto">
          <p>
            <strong>1. Supplemental VFR Aid Only (Not FAA-Certified):</strong> FlapMaps is a
            situational awareness assistant and is <strong>NOT</strong> an FAA-certified primary
            navigation instrument or approved for IFR flight. Official FAA sectional charts, active
            TFRs, FDC NOTAMs, and official weather briefings (e.g., 1800wxbrief.com) always
            override FlapMaps.
          </p>
          <p>
            <strong>2. Pilot-in-Command &amp; Part 103 Responsibility:</strong> Under 14 CFR &sect;
            91.3, &sect; 91.103, &sect; 91.151, and 14 CFR Part 103, you remain solely responsible
            for verifying airspace, TFRs, runway legality, fuel reserves, and weather before every
            flight. Never treat empty or offline feeds as &ldquo;all clear.&rdquo;
          </p>
          <p>
            <strong>3. Destination Search Snap &amp; Third-Party Airfields:</strong> Automated
            nearest-airport/LZ search snapping, FAA/OSM airfield lookups, and community Pilot Pins
            are unverified. Never assume any mapped strip is open, public, free, or obstacle-free—
            verify the FAA Chart Supplement, NOTAMs, and landowner permission before landing.
          </p>
          <p>
            <strong>4. Fuel Learning, Glide Rings &amp; Device Limits:</strong> Learned GPH burn
            rates, fuel range circles, and glide rings are estimates only. Phone GPS can drift or
            overheat, and browsers <strong>cannot</strong> transmit on VHF Guard (121.5 MHz) or
            trigger a SAR/ELT beacon.
          </p>
          <p>
            <strong>5. Assumption of Risk, As-Is &amp; Arbitration:</strong> Aviation involves
            inherent risk of injury or death. FlapMaps is provided <strong>&ldquo;AS IS&rdquo;</strong>{' '}
            without warranty. By continuing, you agree to the Limitation of Liability,
            Indemnification, and Binding Individual Arbitration / Class-Action Waiver in our full
            Terms of Service.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <a
            href="/terms.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-display font-bold uppercase text-[var(--tower-teal)] underline"
          >
            Read Full Terms of Service
            <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href="/privacy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-display font-bold uppercase text-[var(--tower-teal)] underline"
          >
            Read Privacy Policy
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-mono opacity-85">
            Year of Birth (local age check only — not stored or transmitted)
          </label>
          <select
            value={birthYear}
            onChange={(e) => {
              setBirthYear(e.target.value);
              setAgeError(null);
            }}
            className="w-full px-2.5 py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] text-xs font-mono focus:outline-none"
          >
            <option value="">Select year of birth...</option>
            {BIRTH_YEARS.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>
          {ageError && (
            <div className="text-[11px] font-mono text-[var(--aviation-red)] font-bold">
              {ageError}
            </div>
          )}
        </div>

        <label className="flex items-start gap-2.5 p-2.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--bg-chassis)] text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[var(--tower-teal)] shrink-0"
          />
          <span>
            <strong>I acknowledge and agree</strong> to the FlapMaps Terms of Service (
            {CURRENT_TERMS_VERSION}) and Privacy Policy, understand that FlapMaps is not
            FAA-certified, and accept full Pilot-in-Command responsibility.
          </span>
        </label>

        <button
          type="button"
          disabled={!agreed || !birthYear}
          onClick={handleContinue}
          className="w-full py-2.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-sm font-bold uppercase tracking-widest cursor-pointer hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          I AGREE — ENTER COCKPIT
        </button>
      </div>
    </div>
  );
}
