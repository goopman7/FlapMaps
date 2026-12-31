import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface LegalDisclaimerModalProps {
  onAccept: () => void;
}

export const LegalDisclaimerModal: React.FC<LegalDisclaimerModalProps> = ({ onAccept }) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="enamel-plate max-w-lg w-full rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b-2 border-[var(--border-bezel)] pb-2">
          <ShieldCheck className="w-6 h-6 text-[var(--tower-teal)]" />
          <h1 className="font-display text-xl font-bold tracking-wider uppercase">
            FLAPMAPS PILOT SAFETY ACKNOWLEDGEMENT
          </h1>
        </div>
        <div className="text-xs sm:text-sm space-y-2 leading-relaxed">
          <p>
            <strong>Supplemental VFR Awareness Only:</strong> FlapMaps is a situational awareness
            and VFR route-planning assistant. It is <strong>not</strong> an FAA-certified primary
            navigation instrument and must not be used for IFR flight.
          </p>
          <p>
            <strong>Pilot-in-Command Responsibility:</strong> Under 14 CFR § 91.103 and Part 103,
            you are solely responsible for verifying official FAA sectional charts, active TFRs,
            NOTAMs, and weather via an official briefing (such as 1800wxbrief.com) before flight.
          </p>
          <p>
            <strong>Community Pins &amp; Unverified Data:</strong> Waze-style pilot hazard pins are
            crowdsourced and unverified. Always keep your eyes outside the cockpit scanning for
            traffic, terrain, wires, and congested areas.
          </p>
        </div>
        <button
          onClick={onAccept}
          className="w-full py-2.5 rounded-md border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display font-bold tracking-widest uppercase cursor-pointer"
        >
          I UNDERSTAND — ENTER COCKPIT
        </button>
      </div>
    </div>
  );
};
