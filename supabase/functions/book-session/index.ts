// Sidebarr — paid expert session (Supabase Edge Function, Deno)
//
// The asker pays $75. The expert is owed $60. Gather keeps $15, and Stripe's
// card fee comes out of that $15. Apple Pay and Google Pay show up on the
// Stripe Checkout page when the new Stripe account has those wallets on.
//
// The secret key is a Supabase secret for a NEW Stripe account. Never put it
// in the app, and never reuse a key from another project.
//
//   supabase secrets set STRIPE_SECRET_KEY=sk_test_...
//   supabase functions deploy book-session --no-verify-jwt --use-api
//
// JWT is checked inside the function. The browser return page has to be
// public so Stripe can redirect to it.

import { createClient } from 'npm:@supabase/supabase-js';

const PRICE_CENTS = 7500;
const EXPERT_SHARE_CENTS = 6000;
const PLATFORM_FEE_CENTS = 1500;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

function form(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
}

async function callerId(req: Request): Promise<string | null> {
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const auth = req.headers.get('Authorization');
  if (!url || !anon || !auth) return null;
  const supabase = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** Connected account for this expert, if they have finished Stripe Connect. */
async function destinationFor(expertId: string): Promise<string | null> {
  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !service || !expertId) return null;
  try {
    const supabase = createClient(url, service);
    const { data, error } = await supabase
      .from('expert_stripe_accounts')
      .select('stripe_account_id')
      .eq('user_id', expertId)
      .maybeSingle();
    if (error || !data?.stripe_account_id) return null;
    return String(data.stripe_account_id);
  } catch {
    return null;
  }
}

function returnPage(target: string): Response {
  const safe = target.replace(/"/g, '');
  const html = `<!doctype html><meta charset="utf-8"><title>Return to Sidebarr</title>
<p><a href="${safe}">Return to Sidebarr</a></p>
<script>location.replace(${JSON.stringify(target)})</script>`;
  return new Response(html, {
    status: 302,
    headers: {
      ...cors,
      Location: target,
      'Content-Type': 'text/html; charset=utf-8',
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const requestUrl = new URL(req.url);
  if (req.method === 'GET') {
    const sessionId = requestUrl.searchParams.get('session_id') ?? '';
    const canceled = requestUrl.searchParams.get('result') === 'cancel';
    const target = canceled
      ? 'gather://stripe-return?canceled=1'
      : `gather://stripe-return?session_id=${encodeURIComponent(sessionId)}`;
    return returnPage(target);
  }

  if (req.method !== 'POST') return json({ error: 'POST required' }, 405);

  const askerId = await callerId(req);
  if (!askerId) return json({ error: 'Sign in before paying.' }, 401);

  const secret = Deno.env.get('STRIPE_SECRET_KEY');
  if (!secret) {
    return json({
      error:
        'Payments are not connected yet. Create a new Stripe account, then set STRIPE_SECRET_KEY on the Sidebarr server. Do not reuse an existing Stripe account.',
    });
  }

  const body = (await req.json().catch(() => null)) as {
    action?: string;
    replyId?: string;
    problemId?: string;
    expertId?: string;
    expertName?: string;
    sessionId?: string;
  } | null;

  const base = Deno.env.get('SUPABASE_URL');
  if (!base) return json({ error: 'SUPABASE_URL missing' }, 500);

  if (body?.action === 'confirm') {
    const sessionId = body.sessionId?.trim() ?? '';
    if (!sessionId.startsWith('cs_')) return json({ error: 'Missing payment session.' }, 400);
    const found = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    const session = (await found.json()) as {
      payment_status?: string;
      metadata?: Record<string, string>;
      error?: { message?: string };
    };
    if (!found.ok) return json({ error: session.error?.message ?? 'Could not confirm that payment.' }, 400);
    if (session.metadata?.asker_id !== askerId) return json({ error: 'That payment belongs to someone else.' }, 403);
    if (session.payment_status !== 'paid') return json({ error: 'Payment is not complete.' });
    return json({
      paid: true,
      expertShareCents: EXPERT_SHARE_CENTS,
      platformFeeCents: PLATFORM_FEE_CENTS,
      amountCents: PRICE_CENTS,
    });
  }

  const replyId = body?.replyId?.trim() ?? '';
  const problemId = body?.problemId?.trim() ?? '';
  const expertId = body?.expertId?.trim() ?? '';
  const expertName = body?.expertName?.trim() || 'the expert';
  if (!replyId || !problemId || !expertId) return json({ error: 'Missing the session to pay for.' }, 400);
  if (expertId === askerId) return json({ error: 'You cannot pay yourself.' }, 400);

  const destination = await destinationFor(expertId);
  const fields: Record<string, string> = {
    mode: 'payment',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(PRICE_CENTS),
    'line_items[0][price_data][product_data][name]': `25 minutes with ${expertName}`,
    'line_items[0][price_data][product_data][description]':
      `${expertName} receives $60. Sidebarr keeps $15, which covers the card fee.`,
    success_url: `${base}/functions/v1/book-session?result=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/functions/v1/book-session?result=cancel`,
    'metadata[asker_id]': askerId,
    'metadata[expert_id]': expertId,
    'metadata[expert_name]': expertName,
    'metadata[reply_id]': replyId,
    'metadata[problem_id]': problemId,
    'metadata[expert_share_cents]': String(EXPERT_SHARE_CENTS),
    'metadata[platform_fee_cents]': String(PLATFORM_FEE_CENTS),
    client_reference_id: `${askerId}:${replyId}`,
  };

  // Destination charge: the expert's connected account receives $60, Gather
  // keeps $15, and Stripe deducts its fee from Sidebarr's share.
  if (destination) {
    fields['payment_intent_data[application_fee_amount]'] = String(PLATFORM_FEE_CENTS);
    fields['payment_intent_data[transfer_data][destination]'] = destination;
    fields['payment_intent_data[metadata][asker_id]'] = askerId;
    fields['payment_intent_data[metadata][expert_id]'] = expertId;
  }

  const created = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': `book-${askerId}-${replyId}`,
    },
    body: form(fields),
  });
  const session = (await created.json()) as { url?: string; error?: { message?: string } };
  if (!created.ok || !session.url) {
    return json({ error: session.error?.message ?? 'Could not start payment.' }, 400);
  }
  return json({ url: session.url });
});
