import { BookOpen, CheckCircle2, ShieldAlert, X } from 'lucide-react';

interface Part103GuideModalProps {
  onClose: () => void;
}

export function Part103GuideModal({ onClose }: Part103GuideModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="enamel-plate rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-4 space-y-3.5 shadow-2xl">
        <div className="flex items-center justify-between border-b-2 border-[var(--border-bezel)] pb-2">
          <div className="font-display text-base font-bold tracking-widest uppercase flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[var(--tower-teal)]" />
            FAA PART 103 BEGINNER QUICK GUIDE
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg border border-[var(--border-bezel)] bg-[var(--bg-chassis)] cursor-pointer"
            aria-label="Close guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed">
          FAA Part 103 lets you fly single-seat ultralights and paramotors in the U.S. without a
          pilot certificate or N-number registration—as long as you follow these core safety limits:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-2.5 space-y-1">
            <div className="font-display font-bold uppercase text-[var(--tower-teal)]">
              Aircraft Limits (§ 103.1)
            </div>
            <ul className="space-y-1 list-disc list-inside opacity-90">
              <li>Single occupant only (no passengers)</li>
              <li>Empty weight under <strong>254 lbs</strong> (powered)</li>
              <li>Max fuel capacity: <strong>5 U.S. gallons</strong></li>
              <li>Max level speed: <strong>55 knots</strong> (63 mph)</li>
              <li>Power-off stall: <strong>24 knots</strong> or less</li>
            </ul>
          </div>

          <div className="bg-[var(--bg-chassis)] border border-[var(--border-bezel)] rounded-xl p-2.5 space-y-1">
            <div className="font-display font-bold uppercase text-[var(--aviation-red)]">
              Where &amp; When You Can Fly
            </div>
            <ul className="space-y-1 list-disc list-inside opacity-90">
              <li><strong>Daylight (§ 103.11):</strong> Sunrise to sunset (+30 min twilight ONLY with 3-SM strobe in <strong>uncontrolled airspace</strong>)</li>
              <li><strong>Airspace (§ 103.17–20):</strong> No Class A/B/C/D, Surface Class E, Restricted, or TFRs without prior ATC auth</li>
              <li><strong>Congested (§ 103.15):</strong> Never over cities, towns, or open-air crowds</li>
              <li><strong>Visibility (§ 103.21–23):</strong> Visual surface reference, clear of clouds, &ge;1 SM vis in Class G (&le;1,200 ft AGL)</li>
            </ul>
          </div>
        </div>

        <div className="bg-[var(--bg-chassis)] border-2 border-[var(--border-bezel)] rounded-xl p-3 space-y-1.5 text-xs">
          <div className="font-display font-bold uppercase flex items-center gap-1.5 text-[var(--radar-green)]">
            <CheckCircle2 className="w-4 h-4" />
            HOW FLAPMAPS KEEPS YOUR FLIGHT SIMPLE &amp; SAFE
          </div>
          <p className="opacity-90">
            <strong>1. Craft-Matched Safe Landing Snap:</strong> Tap any destination and your pin
            automatically snaps to the closest safe, preferably <strong>FREE</strong> landing spot
            suited to your selected aircraft, curving cleanly around restricted and controlled
            airspace.
          </p>
          <p className="opacity-90">
            <strong>2. Watch the green Engine-Out Glide Ring:</strong> Moves in lockstep with your
            craft to show exactly how far you can glide from your current altitude if your engine
            stops.
          </p>
          <p className="opacity-90">
            <strong>3. In-Flight Pitstops &amp; Live Pilot Reports:</strong> While flying, tap{' '}
            <strong>PITSTOP</strong> right above <strong>REPORT</strong> to view nearby landing
            spots sorted by range &amp; fuel availability—add a stop onto your route or go direct
            without triggering any emergency beacon.
          </p>
          <p className="opacity-90">
            <strong>4. Emergency Directions &amp; 20% Low-Fuel Auto-Divert:</strong> Airspace,
            mountain wind, and low-fuel pop-ups include quick handling guidance, and hitting 20%
            fuel automatically directs you to the closest safe landing spot (both toggleable
            anytime in Settings).
          </p>
        </div>

        <div className="flex items-start gap-2 text-[11px] opacity-80">
          <ShieldAlert className="w-4 h-4 text-[var(--aviation-red)] shrink-0 mt-0.5" />
          <span>
            Always confirm official TFRs and weather via 1800wxbrief.com or FAA NOTAMs before
            takeoff. FlapMaps is a supplemental VFR aid.
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 rounded-xl border-2 border-[var(--border-bezel)] bg-[var(--tower-teal)] text-white font-display text-xs font-bold uppercase tracking-widest cursor-pointer"
        >
          GOT IT — BACK TO MAP
        </button>
      </div>
    </div>
  );
}
