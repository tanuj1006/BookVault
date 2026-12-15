import 'server-only';
import type { CoverOption, SearchResponse, SearchResult } from '../types';
import { cleanIsbn, isIsbn, toIsbn13 } from '../isbn';
import { cacheKey, getCached, putCached } from './searchCache';
type Found = Omit<SearchResult, 'key'>;

const HEADERS = { 'User-Agent': 'BookVault/0.1 (personal home library app)' };
const TIMEOUT_MS = 8000;

async function getJson(url: string): Promise<any> {
  const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

const LANG: Record<string, string> = {
  en: 'English', eng: 'English', hi: 'Hindi', hin: 'Hindi', fr: 'French', fre: 'French', fra: 'French',
  de: 'German', ger: 'German', deu: 'German', es: 'Spanish', spa: 'Spanish', it: 'Italian', ita: 'Italian',
  mr: 'Marathi', mar: 'Marathi', ta: 'Tamil', tam: 'Tamil', te: 'Telugu', tel: 'Telugu', bn: 'Bengali',
  ben: 'Bengali', gu: 'Gujarati', guj: 'Gujarati', kn: 'Kannada', kan: 'Kannada', ml: 'Malayalam',
  mal: 'Malayalam', ur: 'Urdu', urd: 'Urdu', pa: 'Punjabi', pan: 'Punjabi', sa: 'Sanskrit', san: 'Sanskrit',
  ja: 'Japanese', jpn: 'Japanese', pt: 'Portuguese', por: 'Portuguese', ru: 'Russian', rus: 'Russian',
};
const langName = (c?: string) => (c ? LANG[c.toLowerCase()] ?? c : undefined);

const stripHtml = (s?: string) => s?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || undefined;
const yearOf = (s?: string | number) => {
  const y = parseInt(String(s ?? ''), 10);
  return Number.isFinite(y) && y > 0 ? y : undefined;
};

/* ---------- Open Library: no key ---------- */

const OL_FIELDS = 'key,title,subtitle,author_name,first_publish_year,number_of_pages_median,isbn,cover_i,subject,language,publisher';

export const openLibraryIsbnCover = (isbn: string) =>
  `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;

async function openLibrary(q: string, isbn?: string): Promise<Found[]> {
  const query = isbn ? `isbn:${isbn}` : q;
  const data = await getJson(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&fields=${OL_FIELDS}&limit=${isbn ? 3 : 12}`,
  );
  return (data.docs ?? []).map((d: any): Found => {
    // A title search returns a "work" with every edition's ISBN; picking one would be a random
    // edition (often a translation), so only keep an ISBN when the user searched by it.
    const bookIsbn = isbn;
    const covers: CoverOption[] = [];
    // Your approach: try the Open Library cover for this exact ISBN first...
    if (isbn) covers.push({ url: openLibraryIsbnCover(isbn), source: 'Open Library' });
    // ...then fall back to the search result's own cover (by cover id, which has no rate limit).
    if (d.cover_i) covers.push({ url: `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`, source: 'Open Library' });
    return {
      title: d.title,
      subtitle: d.subtitle,
      authors: d.author_name ?? [],
      isbn: bookIsbn,
      year: yearOf(d.first_publish_year),
      pages: d.number_of_pages_median,
      publisher: d.publisher?.[0],
      categories: (d.subject ?? []).slice(0, 30),
      olWork: typeof d.key === 'string' && d.key.startsWith('/works/') ? d.key : undefined,
      language: langName(d.language?.[0]),
      covers,
      sources: ['Open Library'],
    };
  });
}

/* ---------- Google Books: free key, kept on the server ---------- */

async function googleBooks(q: string, isbn?: string): Promise<Found[]> {
  const key = process.env.GOOGLE_BOOKS_API_KEY;
  if (!key) return [];
  const term = isbn ? `isbn:${isbn}` : q;
  const data = await getJson(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(term)}&maxResults=${isbn ? 3 : 12}&key=${encodeURIComponent(key)}`,
  );
  return (data.items ?? []).map(({ volumeInfo: v = {} }: any): Found => {
    const ids: { type: string; identifier: string }[] = v.industryIdentifiers ?? [];
    const img = v.imageLinks ?? {};
    const raw: string | undefined = img.extraLarge ?? img.large ?? img.medium ?? img.thumbnail ?? img.smallThumbnail;
    const cover = raw?.replace(/^http:/, 'https:').replace('&edge=curl', '');
    return {
      title: v.title,
      subtitle: v.subtitle,
      authors: v.authors ?? [],
      isbn: toIsbn13(ids.find((i) => i.type === 'ISBN_13')?.identifier ?? ids.find((i) => i.type === 'ISBN_10')?.identifier),
      year: yearOf(v.publishedDate),
      pages: v.pageCount || undefined,
      publisher: v.publisher,
      description: stripHtml(v.description),
      categories: v.categories ?? [],
      language: langName(v.language),
      covers: cover ? [{ url: cover, source: 'Google Books' }] : [],
      sources: ['Google Books'],
    };
  });
}

/* ---------- Apple iTunes Search: no key, Apple Books (e-book) store ---------- */

async function itunes(q: string, isbn?: string): Promise<Found[]> {
  const country = encodeURIComponent(process.env.ITUNES_COUNTRY || 'us');
  const url = isbn
    ? `https://itunes.apple.com/lookup?isbn=${isbn}&country=${country}`
    : `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=ebook&limit=10&country=${country}`;
  const data = await getJson(url);
  return (data.results ?? [])
    .filter((x: any) => x.trackName)
    .map((x: any): Found => {
      const art: string | undefined = x.artworkUrl100?.replace(/\d+x\d+bb/, '600x600bb');
      return {
        title: x.trackName,
        authors: x.artistName ? [x.artistName] : [],
        isbn,
        year: yearOf(x.releaseDate),
        description: stripHtml(x.description),
        categories: (x.genres ?? []).filter((g: string) => g !== 'Books'),
        covers: art ? [{ url: art, source: 'Apple Books' }] : [],
        sources: ['Apple Books'],
      };
    });
}

/* ---------- Merge ---------- */

// Full title (+ subtitle) and full first-author name, so "Dune" by Frank Herbert and
// "Dune: House Harkonnen" by Brian Herbert stay separate books.
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const titleKey = (b: Found) => norm(`${b.title}${b.subtitle ?? ''}`);
const authorKey = (a?: string) => norm(a ?? '');
const keyOf = (b: Found) => b.isbn ?? `${titleKey(b)}|${authorKey(b.authors[0])}`;

function merge(lists: Found[][]): SearchResult[] {
  const byKey = new Map<string, SearchResult>();
  const byTitle = new Map<string, SearchResult>(); // also catches same book with/without ISBN
  // Interleave so each source's best hits come first.
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) {
      const b = list[i];
      if (!b?.title) continue;
      const tKey = `${titleKey(b)}|${authorKey(b.authors[0])}`;
      const prev = byKey.get(keyOf(b)) ?? byTitle.get(tKey);
      if (!prev) {
        const r: SearchResult = { ...b, key: keyOf(b) };
        byKey.set(r.key, r);
        byTitle.set(tKey, r);
        continue;
      }
      prev.subtitle ??= b.subtitle;
      prev.isbn ??= b.isbn;
      prev.year ??= b.year;
      prev.pages ??= b.pages;
      prev.publisher ??= b.publisher;
      prev.language ??= b.language;
      prev.olWork ??= b.olWork;
      if (!prev.description || (b.sources[0] === 'Google Books' && b.description)) prev.description = b.description ?? prev.description;
      if (!prev.authors.length) prev.authors = b.authors;
      // Keep every source's labels: together they give the best genre guess.
      for (const c of b.categories) if (!prev.categories.includes(c)) prev.categories.push(c);
      for (const c of b.covers) if (!prev.covers.some((x) => x.url === c.url)) prev.covers.push(c);
      for (const s of b.sources) if (!prev.sources.includes(s)) prev.sources.push(s);
    }
  }
  return [...byKey.values()];
}

/** Search with the saved-answers cache in front. `fresh` skips the cache and asks the sources again. */
export async function searchBooks(rawQuery: string, fresh = false): Promise<SearchResponse> {
  const q = rawQuery.trim().slice(0, 200);
  const isbn = isIsbn(q) ? toIsbn13(cleanIsbn(q)) : undefined;
  const key = cacheKey(q, isbn);
  if (!fresh) {
    const hit = await getCached(key);
    if (hit) return { ...hit.data, cachedAt: new Date(hit.at).toISOString() };
  }
  const data = await searchSources(q, isbn, true);
  await putCached(key, data);
  return data;
}

/** Asks the sources. Without Google, only the two that need no key and have no quota. */
async function searchSources(q: string, isbn: string | undefined, withGoogle: boolean): Promise<SearchResponse> {
  const sources = [
    { name: 'Open Library', run: openLibrary },
    ...(withGoogle ? [{ name: 'Google Books', run: googleBooks }] : []),
    { name: 'Apple Books', run: itunes },
  ];
  const settled = await Promise.allSettled(sources.map((s) => s.run(q, isbn)));
  const errors: string[] = [];
  const lists = settled.map((s, i) => {
    if (s.status === 'fulfilled') return s.value;
    errors.push(`${sources[i].name}: ${(s.reason as Error)?.message ?? 'failed'}`);
    return [];
  });

  let results = merge(lists);
  if (isbn) {
    results = results.filter((r) => !r.isbn || r.isbn === isbn);
    // Make sure every ISBN hit offers the Open Library ISBN cover first.
    for (const r of results) {
      if (!r.covers.some((c) => c.url === openLibraryIsbnCover(isbn))) {
        r.covers.unshift({ url: openLibraryIsbnCover(isbn), source: 'Open Library' });
      }
    }
  }
  results.sort((a, b) => b.sources.length - a.sources.length);
  return { results: results.slice(0, 20), errors };
}

/* ---------- Looking up one book you own (refresh, genre fill) ---------- */

const looseNorm = (s = '') => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Search results that are this book: same ISBN, else same title and author; near titles only as a last resort. */
export function findMatches(book: { title: string; authors: string[]; isbn?: string }, results: SearchResult[]): SearchResult[] {
  const title = looseNorm(book.title);
  const author = looseNorm(book.authors[0]?.split(' ').pop());
  const byAuthor = (r: SearchResult) => !author || r.authors.some((a) => looseNorm(a).includes(author));
  const sameIsbn = book.isbn ? results.filter((r) => r.isbn === book.isbn) : [];
  const exact = results.filter((r) => looseNorm(r.title) === title && byAuthor(r) && !sameIsbn.includes(r));
  if (sameIsbn.length || exact.length) return [...sameIsbn, ...exact];
  return results.filter((r) => looseNorm(r.title).startsWith(title.slice(0, 24)) && byAuthor(r));
}

/**
 * Looks one book up. Free mode reads saved searches and asks Open Library and Apple, which need
 * no key and have no quota. With Google it runs a full fresh search (one Google lookup per query)
 * and saves it for next time.
 */
export async function lookupBook(
  book: { title: string; authors: string[]; isbn?: string },
  withGoogle: boolean,
): Promise<{ matches: SearchResult[]; errors: string[] }> {
  const queries: { q: string; isbn?: string }[] = [];
  if (book.isbn) queries.push({ q: book.isbn, isbn: book.isbn });
  queries.push({ q: `${book.title} ${book.authors[0] ?? ''}`.trim().slice(0, 200) });

  const results: SearchResult[] = [];
  const errors: string[] = [];
  for (const { q, isbn } of queries) {
    if (withGoogle) {
      const data = await searchSources(q, isbn, true);
      await putCached(cacheKey(q, isbn), data);
      results.push(...data.results);
      errors.push(...data.errors);
      continue;
    }
    const hit = await getCached(cacheKey(q, isbn));
    if (hit) results.push(...hit.data.results);
    const live = await searchSources(q, isbn, false);
    results.push(...live.results);
    errors.push(...live.errors);
  }
  const matches = findMatches(book, results);
  // Sources spell authors differently ("R.K. Narayan" vs "Rasipuram Krishnaswamy Narayan"), which
  // can make "title author" find nothing: try the title alone, still checking the author's surname.
  if (!matches.length && book.authors[0] && book.title.trim()) {
    const live = await searchSources(book.title.trim().slice(0, 200), undefined, withGoogle);
    errors.push(...live.errors);
    return { matches: findMatches(book, live.results), errors };
  }
  return { matches, errors };
}

/** A book's description from its Open Library work page (free, no key). */
export async function openLibraryDescription(work: string): Promise<string | undefined> {
  if (!/^\/works\/OL\d+W$/.test(work)) return undefined;
  try {
    const d = await getJson(`https://openlibrary.org${work}.json`);
    const text = typeof d.description === 'string' ? d.description : d.description?.value;
    return stripHtml(text)?.slice(0, 5000);
  } catch {
    return undefined;
  }
}