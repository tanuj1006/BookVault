// Reset someone's BookVault password. Run on the PC that hosts BookVault:
//
//   1. Stop BookVault (close its window), or this change gets overwritten.
//   2. npm run reset-password -- <username>
//   3. Start BookVault again and give the person the temporary password it prints.
import { randomBytes, scryptSync } from 'crypto';
import { readFileSync, renameSync, writeFileSync } from 'fs';
import path from 'path';

const username = (process.argv[2] ?? '').replace(/^@/, '').toLowerCase();
if (!username) {
  console.error('Usage: npm run reset-password -- <username>');
  process.exit(1);
}

const dir = process.env.BOOKVAULT_DATA_DIR || path.join(process.cwd(), 'data');
const file = path.join(dir, 'library.json');
const state = JSON.parse(readFileSync(file, 'utf8'));
const user = (state.users ?? []).find((u) => u.username === username);
if (!user) {
  console.error(`No account called @${username}. Accounts: ${(state.users ?? []).map((u) => '@' + u.username).join(', ') || 'none'}`);
  process.exit(1);
}

const temp = randomBytes(6).toString('base64url'); // 8 characters
const salt = randomBytes(16);
user.passwordHash = `scrypt$${salt.toString('hex')}$${scryptSync(temp, salt, 64).toString('hex')}`;
state.sessions = (state.sessions ?? []).filter((s) => s.userId !== user.id); // log them out everywhere

writeFileSync(file + '.tmp', JSON.stringify(state, null, 2), 'utf8');
renameSync(file + '.tmp', file);
console.log(`Temporary password for @${username}: ${temp}`);
console.log('They should change it under Profile > Change password after logging in.');
