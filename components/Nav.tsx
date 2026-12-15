'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Avatar from './Avatar';
import { HomeIcon, PeopleIcon, ScanIcon, SearchIcon, UserIcon } from './Icons';
import { useMe } from '@/lib/client';

const ITEMS = [
  { href: '/', label: 'Shelf', long: 'My shelf', Icon: HomeIcon },
  { href: '/feed', label: 'Friends', long: 'Friends', Icon: PeopleIcon },
  { href: '/add', label: 'Add', long: 'Add a book', Icon: ScanIcon },
  { href: '/library', label: 'Find', long: 'Find', Icon: SearchIcon },
  { href: '/settings', label: 'Me', long: 'Settings', Icon: UserIcon },
];

/** Phone: a floating black dock. PC: a white sidebar card (same links). */
export default function Nav() {
  const path = usePathname();
  const hidden = path.startsWith('/login');
  const { data } = useMe(hidden);
  if (hidden) return null;

  const active = (href: string) => {
    if (href === '/') return path === '/' || path.startsWith('/book');
    if (href === '/feed') return path.startsWith('/feed') || path.startsWith('/u/');
    return path.startsWith(href);
  };

  return (
    <nav className="nav" aria-label="Main">
      <Link href="/" className="nav-brand">BookVault</Link>
      {ITEMS.map(({ href, label, long, Icon }) => (
        <Link
          key={href}
          href={href}
          className={`nav-item${active(href) ? ' is-active' : ''}`}
          aria-current={active(href) ? 'page' : undefined}
          aria-label={long}
          title={long}
        >
          <Icon size={22} />
          <span>{label}</span>
        </Link>
      ))}
      {data && (
        <Link href="/settings" className="nav-user">
          <Avatar name={data.me.name} username={data.me.username} size={40} />
          <span>{data.me.name || data.me.username}<small>@{data.me.username}</small></span>
        </Link>
      )}
    </nav>
  );
}
