# Sidebarr — Edge Functions

## `match-agent` — AI matching (OpenAI)

OpenAI ranks candidate professionals for a viewer and writes each "why you match"
reason. It's the intelligence behind Discover's smart matches. The app calls it
via `supabase.functions.invoke('match-agent', …)`; if it's not deployed (or
errors), Discover silently falls back to the built-in heuristic ranking — so the
app always works.

The **OpenAI API key is a server-side secret** — it lives in the function's
environment, never in the app.

### Deploy (one-time)

The Supabase CLI is already installed. From the repo root:

```bash
# 1. Log in (opens a browser)
supabase login

# 2. Link this repo to your project
supabase link --project-ref tacegidsvguxbplwtxvj

# 3. Add your OpenAI API key as a secret (get one at platform.openai.com/api-keys)
supabase secrets set OPENAI_API_KEY=sk-...

# 4. (optional) Use a stronger model — defaults to gpt-4o-mini
supabase secrets set OPENAI_MODEL=gpt-4o

# 5. Deploy
supabase functions deploy match-agent
```

Then restart the app (or just reopen Discover). When the agent is live, the
Discover banner reads **"AI ranked N people…"** and the match scores/reasons come
from OpenAI; otherwise it reads "We found N people…" (heuristic).

## `book-session` — $75 expert session

The asker pays **$75**. The expert is owed **$60**. Gather keeps **$15**, and Stripe's card fee comes out of that $15. Apple Pay and Google Pay are wallets on the Stripe Checkout page, not a separate payment system.

Use a **new** Stripe account. Do not reuse a key from another project.

```bash
# 1. Create the account at https://dashboard.stripe.com/register
# 2. Developers → API keys → Secret key (start in test mode)
supabase secrets set STRIPE_SECRET_KEY=sk_test_...

# 3. In that same account: Settings → Payment methods → turn on Apple Pay and Google Pay
# 4. Deploy. JWT is checked inside the function; the return page is public.
supabase functions deploy book-session --no-verify-jwt --use-api
```

Run `db/expert-payments.sql` in the SQL editor. When an expert has finished Stripe Connect, insert their `acct_...` id into `expert_stripe_accounts`. Until then the $75 lands in Sidebarr's balance and $60 of it is owed to the expert.

## `gathering-agent` — natural-language gatherings

Turns a host's plain-language ask ("small dinner Thursday with 4 fintech
founders in SF") into a structured gathering. The app always parses locally
first; this function is an optional upgrade. Same `OPENAI_API_KEY` as match-agent.

```bash
# --use-api skips local Docker bundling (avoids a CLI eszip ENOENT bug)
supabase functions deploy gathering-agent --use-api
```

### Cost & model

Defaults to **`gpt-4o-mini`** (inexpensive and fast) and uses structured output
(strict `json_schema`) so responses are always valid. It runs once per Discover
load. For higher quality, set `OPENAI_MODEL=gpt-4o` (step 4) — a one-line change.

### Test the function directly

```bash
curl -i -X POST \
  "https://tacegidsvguxbplwtxvj.supabase.co/functions/v1/match-agent" \
  -H "Authorization: Bearer <YOUR_SUPABASE_ANON_KEY>" \
  -H "Content-Type: application/json" \
  -d '{"viewer":{"interests":["AI / ML","Founders"]},"candidates":[{"id":"p1","name":"Maya","interests":["AI / ML","Investing"],"openTo":["Investing"]}]}'
```

A healthy response is `{"matches":[{"id":"p1","score":…,"reason":"…"}]}`.
