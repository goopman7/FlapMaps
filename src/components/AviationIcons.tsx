interface AviationIconProps {
  className?: string;
}

/** Custom duotone landing surface icon (paved runway, turf/grass strip, or backcountry ridge) */
export function RunwaySurfaceIcon({
  surface,
  className = 'w-3.5 h-3.5 shrink-0',
}: {
  surface: string;
  className?: string;
}) {
  const s = surface.toLowerCase();
  if (s.includes('turf') || s.includes('grass')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="15" width="18" height="5" rx="1.5" fill="currentColor" fillOpacity="0.22" />
        <path d="M7 15c0-3.5-1.5-6-3-7.5M12 15V6.5M17 15c0-3.5 1.5-6 3-7.5" />
        <path d="M9.5 15c0-2.5-.8-4.5-2-6M14.5 15c0-2.5.8-4.5 2-6" opacity="0.7" />
      </svg>
    );
  }
  if (s.includes('open') || s.includes('field') || s.includes('backcountry') || s.includes('gravel') || s.includes('dirt')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 18 8.5 7l4.5 6.5 3-4.5L22 18H2z" fill="currentColor" fillOpacity="0.2" />
        <line x1="2" y1="20.5" x2="22" y2="20.5" strokeDasharray="3 2" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="7 3 17 3 21 21 3 21" fill="currentColor" fillOpacity="0.2" />
      <line x1="12" y1="6" x2="12" y2="9" />
      <line x1="12" y1="12" x2="12" y2="15" />
      <line x1="12" y1="18" x2="12" y2="19.5" />
    </svg>
  );
}

/** Custom duotone cockpit search crosshair + airfield glyph */
export function CockpitSearchIcon({ className = 'w-3.5 h-3.5 shrink-0' }: AviationIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10.5" cy="10.5" r="6.5" fill="currentColor" fillOpacity="0.18" />
      <circle cx="10.5" cy="10.5" r="2" fill="currentColor" stroke="none" />
      <line x1="10.5" y1="2" x2="10.5" y2="4.5" />
      <line x1="2" y1="10.5" x2="4.5" y2="10.5" />
      <line x1="15.5" y1="15.5" x2="21" y2="21" />
    </svg>
  );
}
