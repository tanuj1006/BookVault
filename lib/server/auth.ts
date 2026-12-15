import 'server-only';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from './db';
import type { Me, User } from '../types';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = 'bv_session';
const SESSION_DAYS = 30;

/* ---------- Passwords (scrypt, salted) ---------- */

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, saltHex, hashHex] = stored.split('$');
  if (kind !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

/* ---------- Validation ---------- */

export const USERNAME_RE = /^[a-z0-9](?:[a-z0-9._]{1,28})[a-z0-9]$/;
export const normalizeUsername = (u: string) => u.trim().replace(/^@/, '').toLowerCase();

export function usernameProblem(u: string): string | null {
  if (u.length < 3 || u.length > 30) return 'Username must be 3–30 characters.';
  if (!USERNAME_RE.test(u)) return 'Use letters, numbers, dots and underscores, starting and ending with a letter or number.';
  if (/[._]{2}/.test(u)) return 'No double dots or underscores.';
  return null;
}

export function passwordProblem(p: string): string | null {
  if (p.length < 8) return 'Password must be at least 8 characters.';
  if (p.length > 200) return 'Password is too long.';
  return null;
}

/* ---------- Sessions ---------- */

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createSession(userId: string): Promise<{ token: string; expires: Date }> {
  const token = randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400_000);
  await mutate((s) => {
    s.sessions = s.sessions.filter((x) => new Date(x.expiresAt) > now); // tidy up old ones
    s.sessions.push({ tokenHash: tokenHash(token), userId, createdAt: now.toISOString(), expiresAt: expires.toISOString() });
  });
  return { token, expires };
}

export async function endSession(token: string | undefined) {
  if (!token) return;
  const h = tokenHash(token);
  await mutate((s) => {
    s.sessions = s.sessions.filter((x) => x.tokenHash !== h);
  });
}

const isHttps = (req: NextRequest) =>
  req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';

export function setSessionCookie(req: NextRequest, res: NextResponse, token: string, expires: Date) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps(req),
    path: '/',
    expires,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
}

export async function currentUser(req: NextRequest): Promise<User | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const h = tokenHash(token);
  return read((s) => {
    const session = s.sessions.find((x) => x.tokenHash === h);
    if (!session || new Date(session.expiresAt) <= new Date()) return null;
    return s.users.find((u) => u.id === session.userId) ?? null;
  });
}

export const unauthorized = () => NextResponse.json({ error: 'Please log in.' }, { status: 401 });

/** Use in every route that needs a signed-in user. */
export async function requireUser(req: NextRequest): Promise<User | NextResponse> {
  return (await currentUser(req)) ?? unauthorized();
}

export function toMe(u: User): Me {
  const { passwordHash: _omit, ...me } = u;
  return me;
}

/* ---------- Brute-force protection for logins ---------- */

const attempts = new Map<string, { count: number; first: number }>();
const WINDOW_MS = 15 * 60_000;
const MAX_ATTEMPTS = 8;

export function tooManyAttempts(key: string): boolean {
  const a = attempts.get(key);
  if (!a || Date.now() - a.first > WINDOW_MS) return false;
  return a.count >= MAX_ATTEMPTS;
}

export function recordFailure(key: string) {
  const a = attempts.get(key);
  if (!a || Date.now() - a.first > WINDOW_MS) attempts.set(key, { count: 1, first: Date.now() });
  else a.count++;
}

export const clearFailures = (key: string) => attempts.delete(key);

export function clientKey(req: NextRequest, username: string) {
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local';
  return `${ip}|${username}`;
}

export const newId = () => randomUUID();
