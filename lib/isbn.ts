export function cleanIsbn(s: string): string {
  return s.replace(/[^0-9Xx]/g, '').toUpperCase();
}

/** True for a valid-looking ISBN-10 or ISBN-13 (hyphens and spaces allowed). */
export function isIsbn(s: string): boolean {
  const c = cleanIsbn(s);
  if (/^97[89]\d{10}$/.test(c)) return checksum13(c.slice(0, 12)) === c[12];
  if (/^\d{9}[\dX]$/.test(c)) return true;
  return false;
}

function checksum13(first12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 ? 3 : 1);
  return String((10 - (sum % 10)) % 10);
}

/** Converts ISBN-10 or ISBN-13 to ISBN-13. Returns undefined for anything else. */
export function toIsbn13(s?: string | null): string | undefined {
  if (!s) return undefined;
  const c = cleanIsbn(s);
  if (/^97[89]\d{10}$/.test(c)) return c;
  if (/^\d{9}[\dX]$/.test(c)) {
    const core = '978' + c.slice(0, 9);
    return core + checksum13(core);
  }
  return undefined;
}
