import 'server-only';
import type { State } from './db';
import type { Book, PublicUser, User } from '../types';

export const toPublic = (u: User): PublicUser => ({ id: u.id, username: u.username, name: u.name, bio: u.bio, privacy: u.privacy });

export function relation(s: State, viewerId: string, ownerId: string): 'none' | 'requested' | 'following' {
  const f = s.follows.find((x) => x.followerId === viewerId && x.followingId === ownerId);
  if (!f) return 'none';
  return f.status === 'accepted' ? 'following' : 'requested';
}

/** Can this viewer see this owner's shelf? */
export function canView(s: State, viewer: User, owner: User): boolean {
  if (viewer.id === owner.id) return true;
  if (owner.privacy === 'public') return true;
  if (owner.privacy === 'private') return false;
  return relation(s, viewer.id, owner.id) === 'following';
}

/**
 * What other people may see of a book. Room, shelf and who it's lent to are never shared,
 * so nobody learns what is in your home.
 */
export function forOthers(b: Book, owner: User): Book {
  return {
    ...b,
    room: undefined,
    shelf: undefined,
    lentTo: undefined,
    lentAt: undefined,
    loans: undefined,
    notes: owner.showNotes ? b.notes : undefined,
    rating: owner.showRatings ? b.rating : undefined,
  };
}

const norm = (s: string) => s.toLowerCase().split(':')[0].replace(/[^a-z0-9]/g, '');
export const sameBookKey = (b: Pick<Book, 'title' | 'authors'>) => `${norm(b.title)}|${norm(b.authors[0] ?? '')}`;

/** Number of books (not wishlist) both people own, matched by ISBN or title + author. */
export function inCommon(mine: Book[], theirs: Book[]): number {
  const owned = (list: Book[]) => list.filter((b) => b.status !== 'wishlist');
  const myIsbns = new Set(owned(mine).map((b) => b.isbn).filter(Boolean));
  const myKeys = new Set(owned(mine).map(sameBookKey));
  return owned(theirs).filter((b) => (b.isbn && myIsbns.has(b.isbn)) || myKeys.has(sameBookKey(b))).length;
}
