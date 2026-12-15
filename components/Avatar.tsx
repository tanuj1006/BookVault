import { avatarColor, initials } from '@/lib/client';

export default function Avatar({ name, username, size = 40 }: { name: string; username: string; size?: number }) {
  return (
    <span
      className="avatar-circle"
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36), background: avatarColor(username) }}
    >
      {initials(name)}
    </span>
  );
}
