// Sidebarr — AI matching agent (Supabase Edge Function, Deno)
//
// OpenAI ranks candidate professionals for a viewer and writes the "why you
// match" reason for each. This is the intelligence behind Discover's smart
// matches. The OpenAI API key lives here as a Supabase secret — never in the app.
//
// Deploy:  supabase functions deploy match-agent
// Secret:  supabase secrets set OPENAI_API_KEY=sk-...
// Model:   optional — supabase secrets set OPENAI_MODEL=gpt-4o
//          (defaults to gpt-4o-mini, which is inexpensive and fast)

import OpenAI from 'npm:openai';

const MODEL = Deno.env.get('OPENAI_MODEL') ?? 'gpt-4o-mini';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Candidate = {
  id: string;
  name?: string;
  headline?: string;
  interests?: string[];
  openTo?: string[];
  location?: string;
  mutualConnections?: number;
};

type Viewer = {
  name?: string;
  headline?: string;
  interests?: string[];
  location?: string;
  company?: string;
};

// Constrain the model's output so the client can consume it without parsing prose.
// OpenAI strict json_schema: every object needs additionalProperties:false and
// all properties listed in `required`.
const MATCH_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['matches'],
  properties: {
    matches: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'score', 'reason'],
        properties: {
          id: { type: 'string' },
          score: { type: 'integer' }, // 0–100 networking fit
          reason: { type: 'string' }, // short, specific "why you match"
        },
      },
    },
  },
};

const SYSTEM = `You are Sidebarr's matchmaking engine. Sidebarr helps professionals meet people whose goals align — not just people with similar job titles.

Given a viewer and a list of candidate professionals, score each candidate from 0 to 100 for networking fit with the viewer, and write a short, specific reason (max ~8 words, present tense) explaining the match.

Weigh, in order: complementary or shared goals (what each is "open to"), overlapping interests, then location and mutual connections as secondary signals. Reward genuine goal alignment over surface-level similarity. Vary scores meaningfully — do not cluster everyone near the same number. Return a score and reason for every candidate id provided.`;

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

    const { viewer, candidates } = (await req.json()) as { viewer: Viewer; candidates: Candidate[] };
    if (!candidates?.length) {
      return new Response(JSON.stringify({ matches: [] }), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const client = new OpenAI({ apiKey });

    const completion = await client.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: JSON.stringify({ viewer, candidates }) },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'matches', strict: true, schema: MATCH_SCHEMA },
      },
    });

    const text = completion.choices[0]?.message?.content ?? '{"matches":[]}';
    const parsed = JSON.parse(text);

    return new Response(JSON.stringify(parsed), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'unknown' }), {
      status: 500,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }
});
