/**
 * One tidy list of shelf genres. Google Books, Open Library and Apple each label books their own
 * way ("Fiction / Science Fiction / General", "Science fiction", "Sci-Fi & Fantasy"), so their
 * labels are mapped onto this list. Used on the server and in the browser.
 */
export const GENRES = [
  'Fiction',
  'Classics',
  'Sci-Fi & Fantasy',
  'Mystery & Thriller',
  'Romance',
  'Horror',
  'Historical Fiction',
  'Poetry',
  'Comics & Graphic Novels',
  "Children's",
  'Young Adult',
  'Humour',
  'Biography & Memoir',
  'History',
  'True Crime',
  'Self-Help',
  'Psychology',
  'Business & Money',
  'Science & Nature',
  'Technology',
  'Philosophy',
  'Religion & Spirituality',
  'Politics & Society',
  'Health & Fitness',
  'Cookery',
  'Travel',
  'Art & Music',
  'Sports',
  'Education & Reference',
] as const;
export type Genre = (typeof GENRES)[number];

export const MAX_GENRES = 3;

type Rule = [Genre, RegExp, 'any' | 'fiction' | 'nonfiction'];

// Checked in order: the first rule that matches a label wins, so specific rules come first.
const RULES: Rule[] = [
  ["Children's", /juvenile|children|picture book|\bkids\b|early reader|nursery/, 'any'],
  ['Young Adult', /young adult|\bteen/, 'any'],
  ['Comics & Graphic Novels', /comic|graphic novel|manga/, 'any'],
  ['True Crime', /true crime/, 'any'],
  ['Poetry', /poetry|poems|\bverse\b/, 'any'],
  ['Humour', /humou?r|comedy|satire|jokes|wit and/, 'any'],
  ['Sci-Fi & Fantasy', /science fiction|sci-fi|scifi|fantasy|dystopia|space opera|cyberpunk|time travel|dragons/, 'any'],
  ['Mystery & Thriller', /myster|thriller|suspense|detective|crime|espionage|\bspy\b|spies|noir|police procedural/, 'fiction'],
  ['Horror', /horror|ghost stor|vampire|zombie/, 'any'],
  ['Romance', /romance|love stor|romantic/, 'fiction'],
  ['Historical Fiction', /historical|war|history/, 'fiction'],
  ['Classics', /classic/, 'any'],
  ['Fiction', /fiction|novel|literature|short stor|fables|fairy tale|legends/, 'fiction'],

  ['Biography & Memoir', /biograph|memoir|autobiograph|diaries|personal narrative/, 'nonfiction'],
  ['Self-Help', /self-help|self help|self-improvement|personal growth|personal development|motivation|success|happiness|habit|mindfulness|productivity|conduct of life|self-actualization|overthinking/, 'nonfiction'],
  ['Psychology', /psycholog|mental health|neuroscience|cognitive|anxiety|emotions/, 'nonfiction'],
  ['Business & Money', /business|econom|finance|investing|management|leadership|entrepreneur|marketing|money|wealth|careers/, 'nonfiction'],
  ['Technology', /computer|technology|programming|software|engineering|internet|artificial intelligence|data science/, 'nonfiction'],
  ['Health & Fitness', /health|fitness|diet|nutrition|medic|yoga|exercise|wellness|body/, 'nonfiction'],
  ['Cookery', /cook|recipe|food|culinary|baking|wine/, 'nonfiction'],
  ['Travel', /travel|guidebook|voyages|description and travel/, 'nonfiction'],
  ['Religion & Spirituality', /religio|spiritual|bible|christian|islam|hindu|buddh|theolog|\bgods?\b|meditation|sacred|vedas|gita/, 'nonfiction'],
  ['Philosophy', /philosoph|ethics|stoic|metaphysics|logic/, 'nonfiction'],
  ['Politics & Society', /politic|social science|sociology|current affairs|current events|government|\blaw\b|feminism|society|social issues|journalism|anthropology/, 'nonfiction'],
  ['History', /history|historical|\bwar\b|ancient|medieval|civilization|military/, 'nonfiction'],
  ['Science & Nature', /science|nature|biology|physics|chemistry|astronomy|mathemat|evolution|environment|animals|ecology|space|universe|cosmology/, 'nonfiction'],
  ['Art & Music', /\bart\b|\barts\b|design|photograph|architecture|music|film|drama|performing|painting|entertainment/, 'nonfiction'],
  ['Sports', /sport|cricket|football|soccer|tennis|outdoors|recreation|games/, 'nonfiction'],
  ['Education & Reference', /reference|education|study aids|language arts|dictionar|textbook|foreign language|test prep|grammar|writing|professional/, 'nonfiction'],
];

// Library housekeeping labels that say nothing about the book.
const NOISE = /accessible book|protected daisy|in library|lending library|open library|large type|large print|nyt:|new york times|bestseller|reviewed|staff picks|award|translations into|internet archive|^general$|^nonfiction$|^non-fiction$|^books?$/;

const FICTION_GENRES = new Set<Genre>(['Sci-Fi & Fantasy', 'Mystery & Thriller', 'Romance', 'Horror', 'Historical Fiction']);
// Genres that fit fiction and non-fiction alike.
const NEUTRAL = new Set<Genre>(["Children's", 'Young Adult', 'Comics & Graphic Novels', 'Humour', 'Poetry', 'Classics']);

export const isGenre = (s: string): s is Genre => (GENRES as readonly string[]).includes(s);

/** Maps one source label to a genre, or null when it says nothing useful. */
function mapLabel(raw: string): Genre | null {
  if (isGenre(raw)) return raw;
  const s = raw.toLowerCase().trim();
  if (!s || NOISE.test(s)) return null;
  const fiction = /fiction|novel|stories|literature|fables|fairy tale|fantasy|thriller|myster|romance/.test(s) && !/non-?fiction/.test(s);
  for (const [genre, re, scope] of RULES) {
    if (scope === 'fiction' && !fiction) continue;
    if (scope === 'nonfiction' && fiction) continue;
    if (re.test(s)) return genre;
  }
  return null;
}

/** Genres picked by a person are kept as they are; source labels are mapped. */
export function cleanGenres(list: string[]): Genre[] {
  if (list.length && list.every(isGenre)) return [...new Set(list as Genre[])].slice(0, MAX_GENRES);
  return toGenres(list);
}

/**
 * Turns source labels into at most MAX_GENRES genres, most common first.
 * Plain "Fiction" is dropped when a more specific fiction genre was found.
 */
export function toGenres(labels: string[]): Genre[] {
  const votes = new Map<Genre, number>();
  labels.forEach((l, i) => {
    // Google's "Fiction / Science Fiction / General" also tells us its parts.
    for (const part of [l, ...l.split(/\s*[/>]\s*/).slice(1)]) {
      const g = mapLabel(part);
      if (g) votes.set(g, (votes.get(g) ?? 0) + 1 / (1 + i * 0.1)); // earlier labels weigh a bit more
    }
  });
  // A novel's subjects often include topics ("Ecology" for Dune): keep one side only.
  const side = (g: Genre) => (NEUTRAL.has(g) ? 0 : FICTION_GENRES.has(g) || g === 'Fiction' ? 1 : -1);
  let lean = 0;
  for (const [g, v] of votes) lean += side(g) * v;
  let list = [...votes.entries()]
    .filter(([g]) => side(g) === 0 || (lean >= 0 ? side(g) === 1 : side(g) === -1))
    .sort((a, b) => (a[0] === 'Classics' ? -1 : b[0] === 'Classics' ? 1 : b[1] - a[1]))
    .map(([g]) => g);
  if (list.some((g) => FICTION_GENRES.has(g) || g === 'Classics')) list = list.filter((g) => g !== 'Fiction');
  return list.slice(0, MAX_GENRES);
}
