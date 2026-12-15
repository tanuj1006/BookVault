import { NextRequest, NextResponse } from 'next/server';
import { read } from '@/lib/server/db';
import { requireUser } from '@/lib/server/auth';
import { STATUS_LABEL } from '@/lib/types';

export const dynamic = 'force-dynamic';

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const format = req.nextUrl.searchParams.get('format');
  const books = await read((s) => s.books.filter((b) => b.ownerId === user.id));
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    const cols = ['Title', 'Authors', 'ISBN', 'Year', 'Pages', 'Publisher', 'Genres', 'Language', 'Status', 'Room', 'Shelf', 'Rating', 'Tags', 'Lent to', 'Added'];
    const rows = books.map((b) =>
      [b.title, b.authors.join('; '), b.isbn, b.year, b.pages, b.publisher, b.categories.join('; '), b.language,
        STATUS_LABEL[b.status], b.room, b.shelf, b.rating, b.tags.join('; '), b.lentTo, b.addedAt.slice(0, 10)]
        .map(csvCell)
        .join(','),
    );
    return new Response('﻿' + [cols.join(','), ...rows].join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="bookvault-${stamp}.csv"`,
      },
    });
  }

  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), books }, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="bookvault-${stamp}.json"`,
    },
  });
}
