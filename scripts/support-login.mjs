#!/usr/bin/env node
/**
 * Removable email login for Apple App Review.
 *
 *   node scripts/support-login.mjs create
 *   node scripts/support-login.mjs remove
 *   node scripts/support-login.mjs create --google    Google Play review login
 *   node scripts/support-login.mjs remove --google
 *
 * Creates applesupport@puravidasoftware.tech (or googlesupport@ with --google)
 * with a password, marks the profile finished, and writes the password to
 * .support-login.local (.support-login.google.local for Google; both gitignored).
 * Remove deletes that auth user and profile. The password is never committed.
 * The Google password is not printed: copy it from the file.
 */
import { execFileSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';

const GOOGLE = process.argv.slice(3).includes('--google');
const EMAIL = GOOGLE ? 'googlesupport@puravidasoftware.tech' : 'applesupport@puravidasoftware.tech';
const DISPLAY_NAME = GOOGLE ? 'Google Play Review' : 'Apple Support';
const PROJECT_REF = 'tacegidsvguxbplwtxvj';
const LOCAL_FILE = new URL(GOOGLE ? '../.support-login.google.local' : '../.support-login.local', import.meta.url);
const ASC_APP_ID = '6829309201';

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

function serviceKey() {
  const raw = execFileSync(
    'supabase',
    ['projects', 'api-keys', '--project-ref', PROJECT_REF, '--reveal', '--output', 'json'],
    { encoding: 'utf8' },
  );
  const parsed = JSON.parse(raw);
  const rows = Array.isArray(parsed) ? parsed : parsed.keys || parsed.api_keys || [];
  const key = rows.find((row) => row.name === 'service_role')?.api_key;
  if (!key) throw new Error('Could not read the Supabase service role key');
  return key;
}

function password() {
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const alphabet = lower + upper + digits;
  const bytes = randomBytes(16);
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
  ];
  for (let i = 3; i < 14; i += 1) chars.push(alphabet[bytes[i] % alphabet.length]);
  return `Review-${chars.join('')}`;
}

async function authAdmin(url, key, path, { method = 'GET', body } = {}) {
  const res = await fetch(`${url}/auth/v1/admin/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  return { ok: res.ok, status: res.status, json };
}

async function findUser(url, key) {
  for (let page = 1; page <= 10; page += 1) {
    const res = await authAdmin(url, key, `users?page=${page}&per_page=200`);
    if (!res.ok) throw new Error(`list users ${res.status} ${JSON.stringify(res.json).slice(0, 240)}`);
    const users = res.json.users ?? [];
    const found = users.find((user) => (user.email ?? '').toLowerCase() === EMAIL);
    if (found) return found;
    if (users.length < 200) return null;
  }
  return null;
}

async function rest(url, key, path, { method = 'GET', body, prefer } = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

async function ensureProfile(url, key, userId) {
  const row = {
    id: userId,
    name: DISPLAY_NAME,
    headline: 'App Review account',
    company: 'Pura Vida Software',
    location: 'Cupertino',
    email: EMAIL,
    provider: 'email',
    interests: ['Networking', 'Product'],
    open_to: ['Meeting people'],
    expertise: ['Product'],
    discoverable: false,
    onboarded_at: new Date().toISOString(),
  };
  const existing = await rest(url, key, `profiles?id=eq.${userId}&select=id`);
  if (Array.isArray(existing) && existing.length > 0) {
    const { id, ...patch } = row;
    await rest(url, key, `profiles?id=eq.${userId}`, { method: 'PATCH', body: patch, prefer: 'return=minimal' });
    return;
  }
  await rest(url, key, 'profiles', { method: 'POST', body: row, prefer: 'return=minimal' });
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function derToRaw(der) {
  let offset = 2;
  if (der[1] & 0x80) offset = 2 + (der[1] & 0x7f);
  if (der[offset] !== 0x02) throw new Error('bad signature');
  const rLen = der[offset + 1];
  let r = der.subarray(offset + 2, offset + 2 + rLen);
  offset = offset + 2 + rLen;
  if (der[offset] !== 0x02) throw new Error('bad signature');
  const sLen = der[offset + 1];
  let s = der.subarray(offset + 2, offset + 2 + sLen);
  const trim = (buf) => (buf.length > 32 ? buf.subarray(buf.length - 32) : buf);
  r = trim(r);
  s = trim(s);
  const raw = Buffer.alloc(64);
  r.copy(raw, 32 - r.length);
  s.copy(raw, 64 - s.length);
  return raw;
}

/** App Store Connect API key, from .env or the environment: EXPO_ASC_KEY_ID, EXPO_ASC_ISSUER_ID, EXPO_ASC_API_KEY_PATH (the .p8 file). */
function ascKey() {
  const env = { ...loadEnv(), ...process.env };
  const { EXPO_ASC_KEY_ID: id, EXPO_ASC_ISSUER_ID: issuer, EXPO_ASC_API_KEY_PATH: path } = env;
  return id && issuer && path && existsSync(path) ? { id, issuer, path } : null;
}

function ascToken() {
  const key = ascKey();
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'ES256', kid: key.id, typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ iss: key.issuer, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' }));
  const data = `${header}.${payload}`;
  const sign = createSign('SHA256');
  sign.update(data);
  const raw = derToRaw(sign.sign({ key: readFileSync(key.path), dsaEncoding: 'der' }));
  return `${data}.${b64url(raw)}`;
}

async function asc(path, { method = 'GET', body } = {}) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${ascToken()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${text.slice(0, 400)}`);
  return json;
}

function reviewNotes(pass) {
  return `Demo account for App Review. Sign-in is required.

Email: ${EMAIL}
Password: ${pass}

How to sign in:
1. Open Sidebarr and tap Log in.
2. Tap Log in with email.
3. Enter the email and password above, then tap Log in.
Leave the password blank only to request a one-time code. This account uses the password.

The account is already set up, so you should land in the app. It does not appear in Discover. Delete it any time from Profile or Privacy → Delete account. That removes the profile and the sign-in.

Also available on this account: report or block a person, a post, or a message. Paid booking is hidden until payments are turned on.`;
}

async function publishReviewNotes(pass) {
  if (!ascKey()) {
    console.log('App Store key not set (EXPO_ASC_* in .env); review notes were not updated');
    return;
  }
  const versions = await asc(`/v1/apps/${ASC_APP_ID}/appStoreVersions?filter[platform]=IOS&limit=10`);
  const editable = versions.data.find((version) =>
    ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY', 'WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(
      version.attributes.appStoreState,
    ),
  );
  if (!editable) {
    console.log('No editable App Store version; review notes were not updated');
    return;
  }
  const detail = await asc(`/v1/appStoreVersions/${editable.id}/appStoreReviewDetail`);
  await asc(`/v1/appStoreReviewDetails/${detail.data.id}`, {
    method: 'PATCH',
    body: {
      data: {
        type: 'appStoreReviewDetails',
        id: detail.data.id,
        attributes: {
          demoAccountRequired: true,
          demoAccountName: EMAIL,
          demoAccountPassword: pass,
          notes: reviewNotes(pass),
        },
      },
    },
  });
  console.log('App Store review notes updated for', editable.attributes.versionString, editable.attributes.appStoreState);
}

async function verifyPassword(url, anon, pass) {
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: pass }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`password sign-in failed ${res.status} ${JSON.stringify(json).slice(0, 240)}`);
  if (json.access_token) {
    await fetch(`${url}/auth/v1/logout`, {
      method: 'POST',
      headers: { apikey: anon, Authorization: `Bearer ${json.access_token}` },
    }).catch(() => {});
  }
}

async function create() {
  const env = loadEnv();
  const url = env.EXPO_PUBLIC_SUPABASE_URL;
  const anon = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error('Missing Supabase URL or anon key in .env');
  const key = serviceKey();
  const pass = password();
  let user = await findUser(url, key);
  if (!user) {
    const created = await authAdmin(url, key, 'users', {
      method: 'POST',
      body: {
        email: EMAIL,
        password: pass,
        email_confirm: true,
        user_metadata: { name: DISPLAY_NAME },
      },
    });
    if (!created.ok) throw new Error(`create user ${created.status} ${JSON.stringify(created.json).slice(0, 300)}`);
    user = created.json;
  } else {
    const updated = await authAdmin(url, key, `users/${user.id}`, {
      method: 'PUT',
      body: { password: pass, email_confirm: true, user_metadata: { name: DISPLAY_NAME } },
    });
    if (!updated.ok) throw new Error(`update user ${updated.status} ${JSON.stringify(updated.json).slice(0, 300)}`);
    user = updated.json;
  }
  await ensureProfile(url, key, user.id);
  await verifyPassword(url, anon, pass);
  writeFileSync(
    LOCAL_FILE,
    `email=${EMAIL}\npassword=${pass}\nuser_id=${user.id}\n`,
    { mode: 0o600 },
  );
  console.log(`email: ${EMAIL}`);
  if (!GOOGLE) console.log(`password: ${pass}`);
  console.log(`user id: ${user.id}`);
  console.log(`saved ${LOCAL_FILE.pathname.split('/').pop()}`);
  if (!GOOGLE) await publishReviewNotes(pass);
}

async function remove() {
  const env = loadEnv();
  const url = env.EXPO_PUBLIC_SUPABASE_URL;
  const key = serviceKey();
  const user = await findUser(url, key);
  if (!user) {
    console.log(`No account for ${EMAIL}`);
  } else {
    await rest(url, key, `profiles?id=eq.${user.id}`, { method: 'DELETE', prefer: 'return=minimal' }).catch((error) => {
      console.log('profile delete:', error.message);
    });
    const deleted = await authAdmin(url, key, `users/${user.id}`, { method: 'DELETE' });
    if (!deleted.ok && deleted.status !== 404) {
      throw new Error(`delete user ${deleted.status} ${JSON.stringify(deleted.json).slice(0, 240)}`);
    }
    console.log(`removed ${EMAIL} (${user.id})`);
  }
  if (existsSync(LOCAL_FILE)) unlinkSync(LOCAL_FILE);
}

const command = process.argv[2];
const extra = process.argv.slice(3).filter((arg) => arg !== '--google');
try {
  if (extra.length) throw new Error(`Unknown option ${extra[0]}. The only option is --google`);
  if (command === 'create') await create();
  else if (command === 'remove') await remove();
  else throw new Error('Use create or remove');
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
