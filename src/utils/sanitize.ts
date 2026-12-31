/**
 * Escapes untrusted text before inserting into MapLibre HTML popups or badges.
 * Prevents stored XSS from crowdsourced Supabase Pilot Pins or third-party airfield names.
 */
export function escapeHtml(raw: string | number | null | undefined): string {
  const str = String(raw ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
