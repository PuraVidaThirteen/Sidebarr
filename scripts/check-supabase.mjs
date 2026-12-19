#!/usr/bin/env node
// Diagnoses the Supabase connection from .env — URL format, key, reachability,
// RLS, and seed data. Run: node scripts/check-supabase.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
  let raw = '';
  try {
    raw = readFileSync(join(root, '.env'), 'utf8');
  } catch {
    return {};
  }
  const env = {};
  for (const line of raw.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
  }
  return env;
}

const env = loadEnv();
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const problems = [];
const ok = (m) => console.log(`  ✓ ${m}`);
const bad = (m) => { console.log(`  ✗ ${m}`); problems.push(m); };

console.log('\n1. Env values');
if (!url) bad('EXPO_PUBLIC_SUPABASE_URL is empty in .env');
else ok(`URL: ${url}`);
if (!key) bad('EXPO_PUBLIC_SUPABASE_ANON_KEY is empty in .env');
else ok(`anon key present (${key.length} chars, starts "${key.slice(0, 6)}…")`);

if (url) {
  console.log('\n2. URL format');
  if (/\s/.test(url)) bad('URL contains a space');
  if (/^["']|["']$/.test(env.EXPO_PUBLIC_SUPABASE_URL)) bad('URL has stray quotes');
  if (!/^https:\/\//.test(url)) bad('URL should start with https://');
  if (url.endsWith('/')) bad('URL has a trailing slash — remove it');
  if (!/\.supabase\.(co|in)$/.test(url.replace(/\/$/, ''))) {
    bad('URL should look like https://<ref>.supabase.co (are you using the dashboard URL by mistake?)');
  } else {
    ok('looks like a valid Supabase project URL');
  }
}

if (url && key && problems.length === 0) {
  console.log('\n3. Reachability + RLS + seed');
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  for (const table of ['events', 'profiles', 'connections', 'event_attendees']) {
    const membersOnly = table !== 'events';
    try {
      const res = await fetch(`${url}/rest/v1/${table}?select=*`, { headers });
      const body = await res.json().catch(() => null);
      if (res.status === 200 && Array.isArray(body)) {
        if (membersOnly && body.length === 0) ok(`${table}: hidden when signed out`);
        else if (membersOnly) bad(`${table}: ${body.length} rows readable WITHOUT signing in — run db/dev-policies.sql`);
        else if (body.length === 0) bad(`${table}: reachable but EMPTY — run db/seed.sql`);
        else ok(`${table}: ${body.length} rows readable`);
      } else if (res.status === 401 || res.status === 403) {
        bad(`${table}: ${res.status} — RLS is blocking the anon role. Run db/dev-policies.sql`);
      } else {
        bad(`${table}: HTTP ${res.status} ${JSON.stringify(body)?.slice(0, 120)}`);
      }
    } catch (e) {
      bad(`${table}: could not connect — ${e.message} (URL wrong or no network?)`);
    }
  }

  // Schema-only tables: existence check. These are RLS-scoped to the signed-in
  // user, so the anon key correctly sees zero rows — an empty 200 means the
  // table exists and RLS is on (all good). A 404 means the migration is unapplied.
  console.log('\n4. Feature tables (schema presence)');
  const schemaTables = [
    { table: 'feed_posts', apply: 'db/feed.sql' },
    { table: 'feed_reactions', apply: 'db/feed-reactions.sql' },
    { table: 'feed_algorithms', apply: 'db/feed-algorithms.sql' },
    { table: 'event_calendars', apply: 'db/events-layered.sql' },
  ];
  for (const { table, apply } of schemaTables) {
    try {
      const res = await fetch(`${url}/rest/v1/${table}?select=id&limit=1`, { headers });
      if (res.status === 200) {
        ok(`${table}: table exists (RLS-scoped; run while signed in to see your rows)`);
      } else if (res.status === 404) {
        bad(`${table}: not found — run ${apply} in the Supabase SQL editor`);
      } else if (res.status === 401 || res.status === 403) {
        bad(`${table}: ${res.status} — table exists but RLS blocks the anon role`);
      } else {
        const body = await res.json().catch(() => null);
        bad(`${table}: HTTP ${res.status} ${JSON.stringify(body)?.slice(0, 120)} — likely run ${apply}`);
      }
    } catch (e) {
      bad(`${table}: could not connect — ${e.message}`);
    }
  }
}

console.log(`\n${problems.length ? `❌ ${problems.length} problem(s) found — see above.` : '✅ Supabase looks good.'}\n`);
process.exit(problems.length ? 1 : 0);
