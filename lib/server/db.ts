import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import type { Book, Follow, Session, User } from '../types';

/**
 * Everything lives in one JSON file on this PC (data/library.json), covers in data/covers.
 * Back up the data folder and you have backed up every account.
 */
export const DATA_DIR = process.env.BOOKVAULT_DATA_DIR || path.join(process.cwd(), 'data');
export const COVER_DIR = path.join(DATA_DIR, 'covers');
const FILE = path.join(DATA_DIR, 'library.json');

export interface State {
  version: 2;
  users: User[];
  books: Book[];
  follows: Follow[];
  sessions: Session[];
}

let cache: State | null = null;
let queue: Promise<unknown> = Promise.resolve();

/** Runs one read-modify-write at a time so parallel requests can't lose changes. */
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn);
  queue = run.catch(() => undefined);
  return run;
}

async function load(): Promise<State> {
  if (cache) return cache;
  let raw: any = {};
  try {
    raw = JSON.parse(await fs.readFile(FILE, 'utf8'));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  // Version 1 had only { books } with no owner; those books go to the first account created.
  cache = {
    version: 2,
    users: raw.users ?? [],
    books: (raw.books ?? []).map((b: Book) => ({ ...b, ownerId: b.ownerId ?? '' })),
    follows: raw.follows ?? [],
    sessions: raw.sessions ?? [],
  };
  return cache;
}

async function save(state: State) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = FILE + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
  await fs.rename(tmp, FILE);
  cache = state;
}

/** Read-only access. Don't modify what you get. */
export function read<T>(fn: (s: State) => T): Promise<T> {
  return locked(async () => fn(await load()));
}

/** Change the state: work on the draft copy and return a result; it is saved afterwards. */
export function mutate<T>(fn: (draft: State) => T): Promise<T> {
  return locked(async () => {
    const current = await load();
    const draft: State = structuredClone(current);
    const result = fn(draft);
    await save(draft);
    return result;
  });
}
