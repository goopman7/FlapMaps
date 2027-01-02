export type AircraftIconType =
  | 'ultralight'
  | 'paramotor'
  | 'helicopter'
  | 'trike'
  | 'lightplane';

export interface AircraftIconOption {
  id: AircraftIconType;
  label: string;
  subtitle: string;
}

export const AIRCRAFT_ICON_OPTIONS: AircraftIconOption[] = [
  { id: 'ultralight', label: 'High-Wing Ultralight', subtitle: 'Part 103 tube & fabric' },
  { id: 'paramotor', label: 'Paramotor (PPG)', subtitle: 'Foot-launch wing & cage' },
  { id: 'helicopter', label: 'Light Helicopter', subtitle: 'Spinning rotor & skids' },
  { id: 'trike', label: 'Weight-Shift Trike', subtitle: 'Delta wing & pusher pod' },
  { id: 'lightplane', label: 'Light Plane / LSA', subtitle: 'Bush & general aviation' },
];

export const LIVERY_COLORS: { name: string; hex: string }[] = [
  { name: 'Runway Amber', hex: '#f5b700' },
  { name: 'Aviation Red', hex: '#ef4444' },
  { name: 'Tower Teal', hex: '#14b8a6' },
  { name: 'Radar Green', hex: '#22c55e' },
  { name: 'Sky Cyan', hex: '#38bdf8' },
  { name: 'Vintage Cream', hex: '#f8fafc' },
];

const _aircraftSvgCache = new Map<string, string>();

export function getAircraftSvg(
  type: AircraftIconType,
  accentColor = '#f5b700',
  size = 56,
  showHeadingBeam = true,
  coneVisibility = 75,
  nightHighContrast = false
): string {
  const cacheKey = `${type}|${accentColor}|${size}|${showHeadingBeam ? 1 : 0}|${Math.round(coneVisibility)}|${nightHighContrast ? 1 : 0}`;
  const cached = _aircraftSvgCache.get(cacheKey);
  if (cached) return cached;

  const strokeOutline = nightHighContrast ? '#f6ebd6' : '#111317';
  const strokeWidthBoost = nightHighContrast ? 2.4 : 2.1;

  const shapes: Record<AircraftIconType, string> = {
    ultralight: `
      <line x1="23" y1="8.5" x2="41" y2="8.5" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round" opacity="0.95"/>
      <rect x="5" y="18.5" width="54" height="12" rx="3.2" fill="${accentColor}" stroke="${strokeOutline}" stroke-width="${strokeWidthBoost}"/>
      <line x1="15" y1="19" x2="15" y2="30" stroke="#0f172a" stroke-width="1.1" opacity="0.35"/>
      <line x1="23" y1="19" x2="23" y2="30" stroke="#0f172a" stroke-width="1.1" opacity="0.35"/>
      <line x1="41" y1="19" x2="41" y2="30" stroke="#0f172a" stroke-width="1.1" opacity="0.35"/>
      <line x1="49" y1="19" x2="49" y2="30" stroke="#0f172a" stroke-width="1.1" opacity="0.35"/>
      <rect x="27.5" y="10.5" width="9" height="21" rx="4.5" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
      <rect x="29.5" y="13.5" width="5" height="6.5" rx="2" fill="#38bdf8" stroke="#0f172a" stroke-width="0.9"/>
      <rect x="30.4" y="31" width="3.2" height="22" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.6"/>
      <rect x="20" y="48.5" width="24" height="5.5" rx="1.8" fill="${accentColor}" stroke="${strokeOutline}" stroke-width="1.9"/>
      <rect x="30.8" y="46.5" width="2.4" height="9" rx="1" fill="#f8fafc" stroke="#0f172a" stroke-width="1"/>
      <circle cx="6.5" cy="21.5" r="2.4" fill="#ff3b30" stroke="#0f172a" stroke-width="0.8"/>
      <circle cx="57.5" cy="21.5" r="2.4" fill="#30e87a" stroke="#0f172a" stroke-width="0.8"/>
    `,
    paramotor: `
      <path d="M 5 29 Q 32 5 59 29 Q 32 21.5 5 29 Z" fill="${accentColor}" stroke="${strokeOutline}" stroke-width="${strokeWidthBoost}" stroke-linejoin="round"/>
      <path d="M 11 26.5 Q 32 10.5 53 26.5" fill="none" stroke="#f8fafc" stroke-width="1.5" opacity="0.85"/>
      <line x1="18" y1="21" x2="20" y2="26" stroke="#0f172a" stroke-width="1.2" opacity="0.45"/>
      <line x1="25" y1="18" x2="26" y2="24" stroke="#0f172a" stroke-width="1.2" opacity="0.45"/>
      <line x1="32" y1="16.5" x2="32" y2="23.5" stroke="#0f172a" stroke-width="1.2" opacity="0.45"/>
      <line x1="39" y1="18" x2="38" y2="24" stroke="#0f172a" stroke-width="1.2" opacity="0.45"/>
      <line x1="46" y1="21" x2="44" y2="26" stroke="#0f172a" stroke-width="1.2" opacity="0.45"/>
      <line x1="17" y1="25.5" x2="28" y2="41" stroke="#e2e8f0" stroke-width="1.4"/>
      <line x1="47" y1="25.5" x2="36" y2="41" stroke="#e2e8f0" stroke-width="1.4"/>
      <circle cx="32" cy="43.5" r="8" fill="#1e293b" stroke="#f8fafc" stroke-width="2.2"/>
      <line x1="26" y1="43.5" x2="38" y2="43.5" stroke="#94a3b8" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="32" cy="36.5" r="3.4" fill="#38bdf8" stroke="#0f172a" stroke-width="1.5"/>
      <circle cx="6.5" cy="28" r="2.2" fill="#ff3b30"/>
      <circle cx="57.5" cy="28" r="2.2" fill="#30e87a"/>
    `,
    helicopter: `
      <circle cx="32" cy="26" r="22" fill="#ffffff" fill-opacity="${nightHighContrast ? '0.2' : '0.14'}" stroke="#f8fafc" stroke-width="${nightHighContrast ? '1.6' : '1.1'}" stroke-dasharray="4 3"/>
      <line x1="21" y1="16.5" x2="21" y2="36" stroke="#cbd5e1" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="43" y1="16.5" x2="43" y2="36" stroke="#cbd5e1" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="21" y1="22" x2="43" y2="22" stroke="#94a3b8" stroke-width="1.6"/>
      <line x1="21" y1="31" x2="43" y2="31" stroke="#94a3b8" stroke-width="1.6"/>
      <path d="M 29.8 34 L 34.2 34 L 33.2 56.5 L 30.8 56.5 Z" fill="${accentColor}" stroke="${strokeOutline}" stroke-width="1.9"/>
      <rect x="33.5" y="51" width="6" height="3" rx="1" fill="#f8fafc" stroke="#0f172a" stroke-width="1.1"/>
      <ellipse cx="32" cy="25.5" rx="7.5" ry="11.5" fill="${accentColor}" stroke="${strokeOutline}" stroke-width="2"/>
      <path d="M 26.5 22.5 Q 32 13 37.5 22.5 Z" fill="#38bdf8" stroke="#0f172a" stroke-width="1.3"/>
      <g class="rotor-spin" style="transform-origin: 32px 26px;">
        <line x1="10" y1="26" x2="54" y2="26" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>
        <line x1="10" y1="26" x2="54" y2="26" stroke="#f8fafc" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="32" y1="4" x2="32" y2="48" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round" opacity="0.55"/>
      </g>
      <circle cx="32" cy="26" r="3" fill="#0f172a" stroke="#f8fafc" stroke-width="1.2"/>
    `,
    trike: `
      <path d="M 32 9 L 59 38.5 L 32 30.5 L 5 38.5 Z" fill="${accentColor}" stroke="${strokeOutline}" stroke-width="${strokeWidthBoost}" stroke-linejoin="round"/>
      <path d="M 32 10 L 55.5 35.5 L 49 34 L 32 16.5 L 15 34 L 8.5 35.5 Z" fill="#f8fafc" opacity="0.86"/>
      <line x1="32" y1="11" x2="32" y2="30" stroke="#0f172a" stroke-width="1.6" opacity="0.6"/>
      <ellipse cx="32" cy="34.5" rx="4.8" ry="9.5" fill="#1e293b" stroke="#f8fafc" stroke-width="1.8"/>
      <circle cx="32" cy="30.5" r="2.6" fill="#38bdf8"/>
      <line x1="24" y1="46" x2="40" y2="46" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="6.5" cy="37.5" r="2.4" fill="#ff3b30" stroke="#0f172a" stroke-width="0.8"/>
      <circle cx="57.5" cy="37.5" r="2.4" fill="#30e87a" stroke="#0f172a" stroke-width="0.8"/>
    `,
    lightplane: `
      <line x1="25" y1="7.5" x2="39" y2="7.5" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M 32 19.5 L 59 28.5 L 59 34 L 32 30 L 5 34 L 5 28.5 Z" fill="${accentColor}" stroke="${strokeOutline}" stroke-width="${strokeWidthBoost}" stroke-linejoin="round"/>
      <path d="M 32 8.5 C 35.5 11.5 36.5 22 35.2 35 L 33.8 54 L 30.2 54 L 28.8 35 C 27.5 22 28.5 11.5 32 8.5 Z" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
      <path d="M 29.2 22.5 Q 32 16.5 34.8 22.5 Z" fill="#38bdf8" stroke="#0f172a" stroke-width="1"/>
      <path d="M 32 47 L 45 52 L 45 55.5 L 32 53.2 L 19 55.5 L 19 52 Z" fill="${accentColor}" stroke="${strokeOutline}" stroke-width="1.9" stroke-linejoin="round"/>
      <circle cx="6.2" cy="30.8" r="2.4" fill="#ff3b30" stroke="#0f172a" stroke-width="0.8"/>
      <circle cx="57.8" cy="30.8" r="2.4" fill="#30e87a" stroke="#0f172a" stroke-width="0.8"/>
    `,
  };

  const ratio = Math.max(0, Math.min(1, coneVisibility / 100));
  const tipY = -28 - Math.round(ratio * 50);
  const halfW = 15 + Math.round(ratio * 17);
  const gradId = `cone-${type}-${accentColor.replace('#', '')}-${Math.round(coneVisibility)}-${nightHighContrast ? 'n' : 'd'}`;
  const nightOpacityBoost = nightHighContrast ? 1.25 : 1.0;

  const headingBeam =
    showHeadingBeam && ratio > 0.01
      ? `
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="${accentColor}" stop-opacity="${Math.min(0.85, 0.68 * ratio * nightOpacityBoost).toFixed(2)}"/>
          <stop offset="70%" stop-color="${accentColor}" stop-opacity="${Math.min(0.45, 0.3 * ratio * nightOpacityBoost).toFixed(2)}"/>
          <stop offset="100%" stop-color="${accentColor}" stop-opacity="${Math.min(0.18, 0.1 * ratio * nightOpacityBoost).toFixed(2)}"/>
        </linearGradient>
      </defs>
      <path d="M 32 24 L ${32 - halfW} ${tipY} Q 32 ${tipY - 7} ${32 + halfW} ${tipY} Z"
            fill="url(#${gradId})"
            stroke="${nightHighContrast ? '#ffffff' : accentColor}"
            stroke-opacity="${Math.min(1, (nightHighContrast ? 0.55 : 0.35) + 0.55 * ratio).toFixed(2)}"
            stroke-width="${nightHighContrast ? '2.4' : '2'}"
            stroke-linejoin="round"/>
      <line x1="32" y1="6" x2="32" y2="${tipY - 8}"
            stroke="#0f172a" stroke-width="4.4" stroke-dasharray="6 4"
            opacity="${(0.55 * ratio).toFixed(2)}"/>
      <line x1="32" y1="6" x2="32" y2="${tipY - 8}"
            stroke="#ffffff" stroke-width="2.6" stroke-dasharray="6 4"
            opacity="${Math.min(1, 0.9 * ratio).toFixed(2)}"/>
      <line x1="32" y1="6" x2="32" y2="${tipY - 8}"
            stroke="${accentColor}" stroke-width="1.8" stroke-dasharray="6 4"
            opacity="${Math.min(1, 0.45 + 0.55 * ratio).toFixed(2)}"/>
    `
      : '';

  const shadowFilter = nightHighContrast
    ? `drop-shadow(0 0 3px rgba(246,235,214,0.9)) drop-shadow(0 2px 8px rgba(0,0,0,0.9))`
    : `drop-shadow(0 0 2.5px rgba(255,255,255,0.95)) drop-shadow(0 3px 6px rgba(0,0,0,0.75))`;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"
         style="filter: ${shadowFilter}; overflow: visible;">
      ${headingBeam}
      ${shapes[type]}
    </svg>
  `;
  if (_aircraftSvgCache.size > 60) _aircraftSvgCache.clear();
  _aircraftSvgCache.set(cacheKey, svg);
  return svg;
}
