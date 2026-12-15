export type Status = 'unread' | 'reading' | 'read' | 'wishlist';

export const STATUSES: Status[] = ['unread', 'reading', 'read', 'wishlist'];

export const STATUS_LABEL: Record<Status, string> = {
  unread: 'To read',
  reading: 'Reading',
  read: 'Read',
  wishlist: 'Wishlist',
};

export interface Book {
  id: string;
  ownerId: string;
  title: string;
  subtitle?: string;
  authors: string[];
  isbn?: string; // ISBN-13
  year?: number;
  pages?: number;
  publisher?: string;
  description?: string;
  categories: string[];
  language?: string;

  status: Status;
  room?: string; // e.g. "Study" (never shown to other people)
  shelf?: string; // e.g. "Shelf B, row 3" (never shown to other people)
  rating?: number; // 0-5
  progress?: number; // 0-100, while reading
  notes?: string;
  tags: string[];
  favourite: boolean;
  lentTo?: string;
  lentAt?: string;
  loans?: Loan[]; // lending history, oldest first (never shown to other people)

  coverFile?: string; // file name inside data/covers
  coverSource?: string;
  sources: string[]; // which APIs the details came from

  addedAt: string;
  updatedAt: string;
  finishedAt?: string;
  genreCheckedAt?: string; // when BookVault last looked the genre up
}

export interface Loan {
  to: string;
  out: string; // ISO date
  back?: string; // ISO date; missing while it's still lent
}

/* ---------- Accounts & sharing ---------- */

export type Privacy = 'public' | 'followers' | 'private';

export const PRIVACY_LABEL: Record<Privacy, { label: string; sub: string }> = {
  public: { label: 'Public', sub: 'Anyone with your @username can see your shelf' },
  followers: { label: 'Approved followers', sub: 'People ask to follow; you approve them' },
  private: { label: 'Only me', sub: 'Hidden from everyone' },
};

export interface User {
  id: string;
  username: string; // lowercase, a-z 0-9 . _
  name: string;
  bio?: string;
  privacy: Privacy;
  showRatings: boolean;
  showNotes: boolean;
  passwordHash: string; // scrypt
  createdAt: string;
}

/** What the browser is allowed to know about the signed-in user. */
export type Me = Omit<User, 'passwordHash'>;

/** What other people see about a user. */
export interface PublicUser {
  id: string;
  username: string;
  name: string;
  bio?: string;
  privacy: Privacy;
}

export type FollowStatus = 'pending' | 'accepted';

export interface Follow {
  followerId: string;
  followingId: string;
  status: FollowStatus;
  createdAt: string;
}

export interface Session {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface Profile {
  user: PublicUser;
  counts: { books: number; followers: number; following: number };
  isMe: boolean;
  relation: 'none' | 'requested' | 'following';
  followsMe: boolean;
  canView: boolean;
  books: Book[]; // already stripped of private fields; empty when canView is false
  inCommon: number; // books you both own
}

export interface FeedItem {
  id: string;
  kind: 'added' | 'finished';
  at: string;
  user: PublicUser;
  book: Book;
  haveIt?: boolean; // you own or wishlisted it too
}

/* ---------- Search ---------- */

export interface CoverOption {
  url: string;
  source: string;
}

export interface SearchResult {
  key: string;
  title: string;
  subtitle?: string;
  authors: string[];
  isbn?: string;
  year?: number;
  pages?: number;
  publisher?: string;
  description?: string;
  categories: string[];
  language?: string;
  covers: CoverOption[];
  sources: string[];
  olWork?: string; // Open Library work key, e.g. /works/OL45804W (for its description)
}

export interface SearchResponse {
  results: SearchResult[];
  errors: string[]; // sources that failed, e.g. "Google Books: 403"
  cachedAt?: string; // set when this is a saved answer, not a fresh search
}

export interface NewBookInput {
  title: string;
  subtitle?: string;
  authors: string[];
  isbn?: string;
  year?: number;
  pages?: number;
  publisher?: string;
  description?: string;
  categories?: string[];
  language?: string;
  sources?: string[];
  status: Status;
  room?: string;
  shelf?: string;
  tags?: string[];
  coverUrl?: string | null; // chosen cover; null = no cover
  coverCandidates?: string[];
}

/** Fields the book page may change. */
export const EDITABLE_FIELDS = [
  'title',
  'subtitle',
  'authors',
  'year',
  'pages',
  'publisher',
  'categories',
  'language',
  'status',
  'room',
  'shelf',
  'rating',
  'progress',
  'notes',
  'tags',
  'favourite',
  'lentTo',
] as const;

export type BookPatch = Partial<Pick<Book, (typeof EDITABLE_FIELDS)[number]>>;
