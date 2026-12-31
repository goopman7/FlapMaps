import { ShieldAlert } from 'lucide-react';

interface LegalDisclaimerModalProps {
  onAccept: () => void;
}

export function LegalDisclaimerModal({ onAccept }: LegalDisclaimerModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="enamel-plate rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center gap-2 border-b-2 border-[var(--border-bezel)] pb-2">
          <ShieldAlert className="w-5 h-5 text-[var(--aviation-red)] shrink-0" />
          <h2 className="font-display text-base font-bold tracking-widest uppercase">
            FLAPMAPS PILOT SAFETY ACKNOWLEDGEMENT
          </h2>
        </div>

        <div className="space-y-2.5 text-xs leading-relaxed">
          <p>
            <strong>Supplemental VFR Awareness Only:</strong> FlapMaps is a situational awareness
            and VFR route-planning assistant. It is <strong>not</strong> an FAA-certified primary
            navigation instrument and must not be used for IFR flight.
          </p>
          <p>
            <strong>Pilot-in-Command Responsibility:</strong> Under 14 CFR § 91.103 and Part 103,
            you are solely responsible for verifying official FAA sectional charts, active TFRs,
            NOTAMs, and weather via an official briefing before every flight.
          </p>
          <p>
            <strong>Pilot Pins &amp; Unverified Data:</strong> Community Pilot Pins are crowdsourced
            and unverified. Emergency divert alerts in a web browser do not transmit over aviation
            VHF radio (121.5 MHz). Always keep your eyes outside the cockpit scanning for traffic,
            terrain, wires, and congested areas.
          </p>
        </div>

        <button
          type="button"
          onClick={onAccept}
          className="w-full py-2.5 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-sm font-bold uppercase tracking-widest cursor-pointer hover:brightness-110"
        >
          I UNDERSTAND — ENTER COCKPIT
        </button>
      </div>
    </div>
  );
}
