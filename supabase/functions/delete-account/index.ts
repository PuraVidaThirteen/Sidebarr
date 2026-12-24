// Sidebarr — delete the signed-in account.
//
// Removes the profile (messages, posts, and connections cascade) and the
// sign-in record. Called from Profile → Privacy & account → Delete account.

import { createClient } from 'npm:@supabase/supabase-js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST required' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const auth = req.headers.get('Authorization');
  if (!url || !anon || !service || !auth) return json({ error: 'Sign in first.' }, 401);

  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  const userId = userData.user?.id;
  if (userError || !userId) return json({ error: 'Sign in first.' }, 401);

  const admin = createClient(url, service);

  const { data: files } = await admin.storage.from('avatars').list(userId);
  if (files && files.length > 0) {
    await admin.storage.from('avatars').remove(files.map((file) => `${userId}/${file.name}`));
  }

  await admin.from('expert_stripe_accounts').delete().eq('user_id', userId);

  const { error: profileError } = await admin.from('profiles').delete().eq('id', userId);
  if (profileError) return json({ error: profileError.message }, 500);

  const { error: authError } = await admin.auth.admin.deleteUser(userId);
  if (authError) return json({ error: authError.message }, 500);

  return json({ deleted: true });
});
