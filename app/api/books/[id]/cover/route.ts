import { NextRequest, NextResponse } from 'next/server';
import { mutate, read } from '@/lib/server/db';
import { requireUser } from '@/lib/server/auth';
import { canView } from '@/lib/server/social';
import {
  MAX_COVER_BYTES,
  coverSourceName,
  downloadFirstCover,
  readCover,
  removeCover,
  writeCover,
} from '@/lib/server/covers';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** Covers are shown to the owner and to anyone allowed to see the owner's shelf. */
export async function GET(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await params).id;
  const file = await read((s) => {
    const book = s.books.find((b) => b.id === id);
    const owner = book && s.users.find((u) => u.id === book.ownerId);
    if (!book || !owner || !canView(s, user, owner)) return null;
    return book.coverFile ?? null;
  });
  const cover = file ? await readCover(file) : null;
  if (!cover) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(cover.bytes), {
    headers: {
      'Content-Type': cover.type,
      // The URL changes whenever the cover changes (?v=file name). Private: only for this browser.
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  });
}

async function setCover(id: string, ownerId: string, file: string, source: string) {
  const old = await mutate((s) => {
    const b = s.books.find((x) => x.id === id && x.ownerId === ownerId);
    if (!b) return null;
    const prev = b.coverFile ?? '';
    b.coverFile = file;
    b.coverSource = source;
    b.updatedAt = new Date().toISOString();
    return { prev, book: b };
  });
  if (old?.prev) await removeCover(old.prev);
  return old?.book ?? null;
}

/** Replace the cover: send a photo (multipart "file") or JSON { url } from the search results. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await params).id;
  const owns = await read((s) => s.books.some((b) => b.id === id && b.ownerId === user.id));
  if (!owns) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  let file: string;
  let source = 'My photo';
  const type = req.headers.get('content-type') ?? '';
  if (type.includes('multipart/form-data')) {
    const form = await req.formData();
    const upload = form.get('file');
    if (!(upload instanceof Blob)) return NextResponse.json({ error: 'No file' }, { status: 400 });
    if (upload.size > MAX_COVER_BYTES) return NextResponse.json({ error: 'Image is over 10 MB' }, { status: 413 });
    try {
      file = await writeCover(id, Buffer.from(await upload.arrayBuffer()), upload.type);
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 415 });
    }
  } else {
    const body = await req.json().catch(() => ({}));
    const saved = typeof body.url === 'string' ? await downloadFirstCover(id, [body.url]) : null;
    if (!saved) return NextResponse.json({ error: 'Could not download that cover' }, { status: 422 });
    file = saved.file;
    source = coverSourceName(saved.url);
  }

  const book = await setCover(id, user.id, file, source);
  if (!book) {
    await removeCover(file);
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return NextResponse.json({ book });
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await params).id;
  const res = await mutate((s) => {
    const b = s.books.find((x) => x.id === id && x.ownerId === user.id);
    if (!b) return null;
    const prev = b.coverFile;
    b.coverFile = undefined;
    b.coverSource = undefined;
    b.updatedAt = new Date().toISOString();
    return { prev, book: b };
  });
  if (!res) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  await removeCover(res.prev);
  return NextResponse.json({ book: res.book });
}
