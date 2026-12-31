import { useState } from 'react';
import { ExternalLink, ShieldAlert } from 'lucide-react';
import { CURRENT_TERMS_VERSION } from '../lib/offlineCache';

interface LegalDisclaimerModalProps {
  onAccept: (version: string) => void;
}

export function LegalDisclaimerModal({ onAccept }: LegalDisclaimerModalProps) {
  const [agreed, setAgreed] = useState(false);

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

        <div className="space-y-2.5 text-xs leading-relaxed bg-[var(--bg-chassis)] p-3 rounded-xl border border-[var(--border-bezel)] max-h-60 overflow-y-auto">
          <p>
            <strong>1. Supplemental VFR Aid Only (Not FAA-Certified):</strong> FlapMaps is a
            situational awareness assistant and is <strong>NOT</strong> an FAA-certified primary
            navigation instrument or approved for IFR flight. Official FAA sectional charts, active
            TFRs, FDC NOTAMs, and official weather briefings (e.g., 1800wxbrief.com) always
            override FlapMaps.
          </p>
          <p>
            <strong>2. Never Treat Empty / Offline Feeds as &ldquo;All Clear&rdquo;:</strong> Under
            14 CFR &sect; 91.103 and Part 103, you remain solely responsible as Pilot-in-Command
            for verifying airspace, TFRs, runway legality, and weather before every flight.
          </p>
          <p>
            <strong>3. Phone GPS, Battery, Overheating &amp; Radio Limits:</strong> Mobile GPS
            altitude and speed can drift, devices can overheat or shut down in cockpit sunlight,
            and web browsers <strong>cannot</strong> transmit on VHF Guard (121.5 MHz) or trigger a
            real SAR/ELT beacon.
          </p>
          <p>
            <strong>4. Crowdsourced Pins &amp; Third-Party Airfields:</strong> Community Pilot Pins
            and OpenStreetMap-discovered airfields are unverified. Never assume any strip is public,
            free, or obstacle-free—verify the FAA Chart Supplement and landowner permission before
            landing.
          </p>
          <p>
            <strong>5. As-Is / No Warranty, Liability Cap &amp; Arbitration:</strong> FlapMaps is
            provided <strong>&ldquo;AS IS&rdquo;</strong> without warranty of any kind. By
            continuing, you agree to the Limitation of Liability, Indemnification, and Binding
            Individual Arbitration / Class-Action Waiver in our full Terms of Service.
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
          disabled={!agreed}
          onClick={() => onAccept(CURRENT_TERMS_VERSION)}
          className="w-full py-2.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-sm font-bold uppercase tracking-widest cursor-pointer hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          I AGREE — ENTER COCKPIT
        </button>
      </div>
    </div>
  );
}
