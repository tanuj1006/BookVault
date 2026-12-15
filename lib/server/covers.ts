import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import { COVER_DIR } from './db';

/** Only these hosts may be fetched, so nobody on your Wi-Fi can make the server fetch arbitrary URLs. */
const ALLOWED_HOSTS = [
  /^covers\.openlibrary\.org$/,
  /^books\.google\.com$/,
  /^books\.googleusercontent\.com$/,
  /^[a-z0-9-]+\.mzstatic\.com$/,
];

export function isAllowedCoverUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && ALLOWED_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
export const CONTENT_TYPE: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

export const MAX_COVER_BYTES = 10 * 1024 * 1024;

export async function writeCover(id: string, bytes: Buffer, mime: string): Promise<string> {
  const ext = EXT[mime.split(';')[0].trim().toLowerCase()];
  if (!ext) throw new Error('Unsupported image type');
  await fs.mkdir(COVER_DIR, { recursive: true });
  const file = `${id}-${Date.now()}.${ext}`;
  await fs.writeFile(path.join(COVER_DIR, file), bytes);
  return file;
}

export async function removeCover(file?: string) {
  if (!file || file.includes('/') || file.includes('\\')) return;
  await fs.rm(path.join(COVER_DIR, file), { force: true });
}

export async function readCover(file: string): Promise<{ bytes: Buffer; type: string } | null> {
  if (file.includes('/') || file.includes('\\')) return null;
  try {
    const bytes = await fs.readFile(path.join(COVER_DIR, file));
    return { bytes, type: CONTENT_TYPE[file.split('.').pop() ?? ''] ?? 'application/octet-stream' };
  } catch {
    return null;
  }
}

/** Copies an existing cover for another book (e.g. adding a friend's book to your wishlist). */
export async function copyCover(fromFile: string, newBookId: string): Promise<string | null> {
  if (fromFile.includes('/') || fromFile.includes('\\')) return null;
  const ext = fromFile.split('.').pop() ?? 'jpg';
  const file = `${newBookId}-${Date.now()}.${ext}`;
  try {
    await fs.copyFile(path.join(COVER_DIR, fromFile), path.join(COVER_DIR, file));
    return file;
  } catch {
    return null;
  }
}

/** Tries each URL in order and saves the first real image. Returns the saved file name. */
export async function downloadFirstCover(id: string, urls: string[]): Promise<{ file: string; url: string } | null> {
  for (const url of urls) {
    if (!isAllowedCoverUrl(url)) continue;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10000), cache: 'no-store' });
      const type = r.headers.get('content-type') ?? '';
      if (!r.ok || !type.startsWith('image/')) continue;
      const bytes = Buffer.from(await r.arrayBuffer());
      // Tiny files are "no cover" placeholders (Open Library returns a 1x1 gif without ?default=false).
      if (bytes.length < 1500 || bytes.length > MAX_COVER_BYTES) continue;
      return { file: await writeCover(id, bytes, type), url };
    } catch {
      // try the next one
    }
  }
  return null;
}

export function coverSourceName(url: string): string {
  if (url.includes('openlibrary')) return 'Open Library';
  if (url.includes('google')) return 'Google Books';
  if (url.includes('mzstatic')) return 'Apple Books';
  return 'Web';
}
