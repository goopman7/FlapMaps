import type { PitStop } from './flightRouter';

const PERSONAL_LZS_KEY = 'flapmaps_personal_lzs_v1';

export function loadPersonalLzs(): PitStop[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PERSONAL_LZS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PitStop =>
        Boolean(item) &&
        typeof item.code === 'string' &&
        typeof item.name === 'string' &&
        typeof item.lat === 'number' &&
        typeof item.lon === 'number'
    );
  } catch {
    return [];
  }
}

export function savePersonalLzs(lzs: PitStop[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PERSONAL_LZS_KEY, JSON.stringify(lzs));
  } catch {
    // Ignore storage error
  }
}

export function createPersonalLzEntry(input: {
  code: string;
  name: string;
  lat: number;
  lon: number;
  surface: PitStop['surface'];
  runwayLengthFt: number;
  notes: string;
  hasMogasNearby: boolean;
}): PitStop {
  const cleanCode =
    input.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5) || `MY${Math.floor(10 + Math.random() * 89)}`;

  const lengthFt = Math.max(150, Math.min(10000, Math.round(input.runwayLengthFt || 800)));

  return {
    code: cleanCode,
    name: input.name.trim() || `Personal LZ ${cleanCode}`,
    lat: Number(input.lat.toFixed(5)),
    lon: Number(input.lon.toFixed(5)),
    fuelType: input.hasMogasNearby ? 'Personal Mogas / Fuel Available' : 'No fuel on site',
    ctafFreq: '122.9 MHz (Multicom)',
    elevationFt: 1000,
    runwayLengthFt: lengthFt,
    surface: input.surface,
    suitableFor:
      lengthFt >= 2000
        ? ['part103', 'paramotor', 'helicopter', 'trike', 'lsa']
        : lengthFt >= 600
        ? ['part103', 'paramotor', 'helicopter', 'trike']
        : ['paramotor', 'helicopter'],
    isFreeLanding: true,
    landingFeeNote: 'MY PERSONAL LZ (Permission Confirmed)',
    ultralightFriendly: true,
    safetyScore: 9,
    dataSource: 'personal_lz',
    notes:
      input.notes.trim() ||
      'Saved private/personal LZ on this device only — landowner permission confirmed by pilot.',
  };
}
