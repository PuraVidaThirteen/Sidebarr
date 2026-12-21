// Sidebarr — gathering composer (Supabase Edge Function, Deno)
//
// Turns a natural-language ask into a structured gathering intent. The app
// falls back to a local heuristic if this isn't deployed. OpenAI key is a
// Supabase secret — never in the app.
//
// Deploy:  supabase functions deploy gathering-agent --use-api

import OpenAI from 'npm:openai';

const MODEL = Deno.env.get('OPENAI_MODEL') ?? 'gpt-4o-mini';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'vibe', 'startsAt', 'whenLabel', 'venue', 'city', 'format', 'size', 'interests', 'openTo', 'roles'],
  properties: {
    title: { type: 'string' },
    vibe: { type: 'string' },
    startsAt: { type: 'string', description: 'ISO datetime, or empty if unknown' },
    whenLabel: { type: 'string' },
    venue: { type: 'string', description: 'Empty unless the ask named a place' },
    city: { type: 'string' },
    format: { type: 'string', enum: ['In person', 'Virtual', 'Hybrid'] },
    size: { type: 'integer', description: 'Guest count, 2–12. Named counts like 10 people win over small.' },
    interests: { type: 'array', items: { type: 'string' } },
    openTo: { type: 'array', items: { type: 'string' } },
    roles: { type: 'array', items: { type: 'string' } },
  },
};

const SYSTEM = `You turn a host's natural-language ask into a gathering they can edit.

Anchor every relative date to the \`today\` field in the user message (ISO datetime).

Dates:
- "next Friday" / "next Thursday" = that weekday of NEXT calendar week (not the coming one if it is still this week).
- "this Friday" / "Friday" / "Thursday" = the coming occurrence of that weekday (this week if it hasn't passed).
- "tomorrow", "tonight", "today" are literal.
- "in 3 days", "in a week", "in two weeks" are offsets from today.
- "next week" with no weekday → ~7 days from today.
- startsAt is ISO-8601 using that date. If they named a time ("7pm", "10am"), use it; otherwise pick a vibe default (coffee 10:00, lunch 12:00, drinks 18:00, dinner 19:00).
- whenLabel is a short human phrase ("Next Friday, 7:00 PM").

Size (guests, 2–12):
- A named count always wins: "10 people", "table for 10", "party of 10", "with 10", "about 10" → 10.
- "a dozen" → 12. "a few" → 3. "small" / "intimate" → 4 ONLY if they did not name a number.
- Never shrink a named count to 4 or 8.

Place:
- city is a real place. "near me" / "here" / "around me" → the viewer's location. Never city="Me".
- Do not invent a restaurant, bar, or street address. venue is empty unless they named one.

Other:
- interests/openTo use short canonical tags (Fintech, Founders, AI / ML, Investing, Climate, …).
- roles are lowercase buckets: founders, investors, engineers, designers, pms.
- title is short, like "Climate coffee" — not a sentence.
- format is "Virtual" only if they said zoom/online/virtual.`;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const apiKey = Deno.env.get('OPENAI_API_KEY');
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'OPENAI_API_KEY not set' }), {
        status: 500,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as { ask?: string; viewer?: unknown; today?: string };
    if (!body.ask?.trim()) {
      return new Response(JSON.stringify({ error: 'ask required' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const client = new OpenAI({ apiKey });
    const completion = await client.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: JSON.stringify({ ask: body.ask, viewer: body.viewer, today: body.today }) },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'gathering', strict: true, schema: SCHEMA },
      },
    });

    const text = completion.choices[0]?.message?.content ?? '{}';
    return new Response(text, { headers: { ...cors, 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'unknown' }), {
      status: 500,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }
});
