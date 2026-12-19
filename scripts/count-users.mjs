#!/usr/bin/env node
/**
 * How many people have registered for Sidebarr. Read-only.
 *
 *   npm run users
 *   npm run users -- --emails    also list everyone who signed up, newest first,
 *                                and whether they confirmed their email
 *
 * Counts Supabase Auth accounts, not `profiles` rows, because profiles also
 * holds the seeded demo people. Needs the Supabase CLI, logged in
 * (`supabase login`). The admin key is held in memory, never printed or saved.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function supabaseUrl() {
  const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
  const url = env.match(/^\s*EXPO_PUBLIC_SUPABASE_URL\s*=\s*["']?([^"'\s]+)/m)?.[1];
  if (!url) throw new Error('EXPO_PUBLIC_SUPABASE_URL is missing from .env');
  return url.replace(/\/$/, '');
}

function serviceKey(projectRef) {
  let raw;
  try {
    raw = execFileSync(
      'supabase',
      ['projects', 'api-keys', '--project-ref', projectRef, '--reveal', '--output', 'json'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('The Supabase CLI is not installed: brew install supabase/tap/supabase');
    throw new Error(`The Supabase CLI could not read the project key. Try: supabase login\n${error.stderr ?? ''}`);
  }
  const parsed = JSON.parse(raw);
  const rows = Array.isArray(parsed) ? parsed : parsed.keys || parsed.api_keys || [];
  const key = rows.find((row) => row.name === 'service_role')?.api_key;
  if (!key) throw new Error('Could not find the Supabase service role key');
  return key;
}

async function allUsers(url, key) {
  const users = [];
  for (let page = 1; ; page += 1) {
    const res = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=200`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!res.ok) throw new Error(`Supabase returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const batch = (await res.json()).users ?? [];
    if (batch.length === 0) return users;
    users.push(...batch);
  }
}

/** Names from `profiles`, by account id. Apple sign-ins can hide the real email, so the name is the only clue. */
async function profileNames(url, key) {
  const names = new Map();
  for (;;) {
    const res = await fetch(`${url}/rest/v1/profiles?select=id,name&order=id&limit=1000&offset=${names.size}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!res.ok) throw new Error(`Supabase returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const batch = await res.json();
    if (batch.length === 0) return names;
    for (const { id, name } of batch) names.set(id, name?.trim());
  }
}

try {
  const args = process.argv.slice(2);
  const unknown = args.find((arg) => arg !== '--emails');
  if (unknown) throw new Error(`Unknown option ${unknown}. The only option is --emails`);

  const url = supabaseUrl();
  const key = serviceKey(new URL(url).hostname.split('.')[0]);
  const users = await allUsers(url, key);
  const guests = users.filter((user) => user.is_anonymous);
  const accounts = users.filter((user) => !user.is_anonymous);
  const isConfirmed = (user) => Boolean(user.email_confirmed_at || user.phone_confirmed_at);
  const registered = accounts.filter(isConfirmed);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recent = registered.filter((user) => Date.parse(user.created_at) >= weekAgo);

  console.log(`Registered: ${registered.length}`);
  console.log(`  New in the last 7 days: ${recent.length}`);
  console.log(`Not counted above:`);
  console.log(`  Never confirmed their email: ${accounts.length - registered.length}`);
  console.log(`  Guest sessions: ${guests.length}`);

  if (args.includes('--emails')) {
    const names = await profileNames(url, key);
    const nameOf = (user) => names.get(user.id) || '(no name)';
    const width = Math.max(0, ...accounts.map((user) => nameOf(user).length));
    console.log('\nEveryone who signed up, newest first:');
    accounts.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    for (const user of accounts) {
      const status = isConfirmed(user) ? 'confirmed' : 'NOT CONFIRMED';
      console.log(`  ${user.created_at.slice(0, 10)}  ${nameOf(user).padEnd(width)}  ${status.padEnd(13)}  ${user.email || '(no email)'}`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
