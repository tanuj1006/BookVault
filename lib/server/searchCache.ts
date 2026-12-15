import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import { DATA_DIR } from './db';
import type { SearchResponse } from '../types';

/**
 * Remembers search answers so the same book doesn't use up API quota twice
 * (Google Books allows 1,000 searches a day for everyone on this BookVault together).
 * Saved in data/search-cache.json; deleting that file is always safe.
 */
const FILE = path.join(DATA_DIR, 'search-cache.json');
const DAY = 86400_000;
const TTL = {
  isbnFound: 90 * DAY, // book details almost never change
  isbnMissing: 1 * DAY, // not found anywhere: try again tomorrow
  text: 1 * DAY, // title/author searches: catalogues add books, keep it short
};
const MAX_ENTRIES = 5000;

interface Entry {
  at: number;
  expires: number;
  data: SearchResponse;
}

let cache: Map<string, Entry> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn);
  queue = run.catch(() => undefined);
  return run;
}

async function load(): Promise<Map<string, Entry>> {
  if (cache) return cache;
  try {
    const raw = JSON.parse(await fs.readFile(FILE, 'utf8'));
    cache = new Map(Object.entries(raw.entries ?? {}) as [string, Entry][]);
  } catch {
    cache = new Map(); // missing or damaged: start empty
  }
  return cache;
}

async function save(map: Map<string, Entry>) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = FILE + '.tmp';
  await fs.writeFile(tmp, JSON.stringify({ version: 1, entries: Object.fromEntries(map) }), 'utf8');
  await fs.rename(tmp, FILE);
}

export const cacheKey = (query: string, isbn?: string) =>
  isbn ? `isbn:${isbn}` : `q:${query.toLowerCase().replace(/\s+/g, ' ').trim()}`;

export function getCached(key: string): Promise<{ data: SearchResponse; at: number } | null> {
  return locked(async () => {
    const e = (await load()).get(key);
    if (!e || e.expires < Date.now()) return null;
    return { data: e.data, at: e.at };
  });
}

/** Saves an answer, unless a source failed (then it might be incomplete). */
export function putCached(key: string, data: SearchResponse): Promise<void> {
  if (data.errors.length) return Promise.resolve();
  const isIsbn = key.startsWith('isbn:');
  const ttl = isIsbn ? (data.results.length ? TTL.isbnFound : TTL.isbnMissing) : TTL.text;
  return locked(async () => {
    const map = await load();
    const now = Date.now();
    map.delete(key); // re-insert so it counts as newest
    map.set(key, { at: now, expires: now + ttl, data });
    for (const [k, e] of map) if (e.expires < now) map.delete(k);
    while (map.size > MAX_ENTRIES) map.delete(map.keys().next().value as string); // oldest first
    await save(map);
  });
}
