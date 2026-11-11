#!/usr/bin/env node
/**
 * Launch check: verifies each login provider is actually wired in Supabase.
 * Reads .env locally. Never prints secrets.
 *
 *   node scripts/check-auth.mjs
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

function loadEnv() {
  const env = {};
  for (const line of readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const i = t.indexOf('=');
    env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
  return env;
}

const env = loadEnv();
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const key = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error('Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const redirectTo = 'gather://auth-callback';
const oauth = [
  ['google', 'google'],
  ['github', 'github'],
  ['linkedin', 'linkedin_oidc'],
];

let failed = 0;
function report(name, ok, detail) {
  const mark = ok ? 'ok' : 'FAIL';
  if (!ok) failed += 1;
  console.log(`${mark.padEnd(4)} ${name}${detail ? ` — ${detail}` : ''}`);
}

const settings = await fetch(`${url}/auth/v1/settings`, {
  headers: { apikey: key, Authorization: `Bearer ${key}` },
}).then((r) => r.json());
const ext = settings.external ?? {};

report('supabase-reachable', true, url.replace(/^https:\/\//, ''));
report('flag GOOGLE', env.EXPO_PUBLIC_AUTH_GOOGLE === 'true');
report('flag GITHUB', env.EXPO_PUBLIC_AUTH_GITHUB === 'true');
report('flag LINKEDIN', env.EXPO_PUBLIC_AUTH_LINKEDIN === 'true');
report('flag APPLE', env.EXPO_PUBLIC_AUTH_APPLE === 'true');
report('flag EMAIL', env.EXPO_PUBLIC_AUTH_EMAIL === 'true');
report('provider google', !!ext.google);
report('provider github', !!ext.github);
report('provider linkedin_oidc', !!ext.linkedin_oidc);
report('provider apple', !!ext.apple);
report('provider email', !!ext.email);

for (const [name, provider] of oauth) {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data?.url) {
    report(`${name} authorize`, false, error?.message ?? 'no url');
    continue;
  }
  const res = await fetch(data.url, { redirect: 'manual' });
  const loc = res.headers.get('location') || '';
  let host = '';
  try {
    host = new URL(loc).host;
  } catch {
    host = '';
  }
  const ok = res.status === 302 && !!host;
  let providerDetail = ok ? `→ ${host}` : `status ${res.status}`;
  if (ok && loc.startsWith('http')) {
    const next = await fetch(loc, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0' } });
    const body = await next.text();
    if (/does not match|redirect_uri_mismatch|invalid_client|disallowed_useragent/i.test(body)) {
      report(`${name} authorize`, false, 'provider rejected the callback');
      continue;
    }
    providerDetail = `→ ${host} (${next.status})`;
  }
  report(`${name} authorize`, ok, providerDetail);
}

{
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'apple',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data?.url) {
    report('apple web oauth', false, error?.message ?? 'no url');
  } else {
    const res = await fetch(data.url, { redirect: 'manual' });
    const body = res.status === 400 ? await res.text() : '';
    // Native Sign in with Apple uses id_token, not this web endpoint.
    const missingSecret = body.includes('missing OAuth secret');
    report(
      'apple native (id_token)',
      !!ext.apple,
      missingSecret
        ? 'dashboard enabled; web secret missing (ok for device SIWA)'
        : `web authorize ${res.status}`,
    );
  }
}

{
  const { error, count } = await supabase.from('profiles').select('id', { count: 'exact', head: true });
  report('profiles readable', !error, error?.message ?? `${count ?? 0} rows`);
}

{
  const { error } = await supabase.from('profiles').select('onboarded_at').limit(1);
  report('onboarded_at column', !error, error?.message ?? 'present');
}

{
  const { error } = await supabase.auth.signInWithOtp({
    email: 'sidebarr-login-check@example.com',
    options: { shouldCreateUser: false },
  });
  const message = error?.message ?? 'sent a code';
  const rejected =
    !!error &&
    /not found|signups not allowed|invalid|unable to|user/i.test(message) &&
    !/rate limit/i.test(message);
  report('email login does not create accounts', rejected, message);
}

if (failed) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log('\nAll launch auth checks passed');
