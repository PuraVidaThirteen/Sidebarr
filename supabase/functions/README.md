# Network — Edge Functions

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
