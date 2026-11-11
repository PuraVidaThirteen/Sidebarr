import type { EventFormat, GatheringIntent, User } from '@/data/types';
import { supabase } from '@/services/supabase/client';

import { parseGatheringAsk } from './gathering';

type AgentParse = {
  title?: string;
  vibe?: string;
  startsAt?: string;
  whenLabel?: string;
  venue?: string;
  city?: string;
  format?: EventFormat;
  size?: number;
  interests?: string[];
  openTo?: string[];
  roles?: string[];
};

function nonempty(s?: string | null): s is string {
  return !!s && s.trim().length > 0;
}

const FAKE_CITY = /^(me|here|home|us|my location|my city)$/i;

function realCity(value: string | undefined, fallback: string): string {
  const v = value?.trim() ?? '';
  if (!v || FAKE_CITY.test(v)) return fallback;
  return v;
}

function merge(base: GatheringIntent, agent: AgentParse): GatheringIntent {
  const size = typeof agent.size === 'number' && agent.size >= 2 && agent.size <= 12 ? agent.size : base.size;
  const format: EventFormat =
    agent.format === 'In person' || agent.format === 'Virtual' || agent.format === 'Hybrid' ? agent.format : base.format;
  return {
    ...base,
    title: nonempty(agent.title) ? agent.title.trim() : base.title,
    vibe: nonempty(agent.vibe) ? agent.vibe.trim() : base.vibe,
    startsAt: nonempty(agent.startsAt) ? agent.startsAt : base.startsAt,
    whenLabel: nonempty(agent.whenLabel) ? agent.whenLabel.trim() : base.whenLabel,
    venue: nonempty(agent.venue) ? agent.venue.trim() : base.venue,
    city: realCity(agent.city, base.city),
    format,
    size,
    interests: agent.interests?.length ? agent.interests : base.interests,
    openTo: agent.openTo?.length ? agent.openTo : base.openTo,
    roles: agent.roles?.length ? agent.roles : base.roles,
  };
}

/**
 * Parse a gathering ask. Tries the `gathering-agent` Edge Function; falls back
 * to the local heuristic so the composer always works offline / without OpenAI.
 */
export async function parseGatheringAskSmart(ask: string, viewer: User): Promise<GatheringIntent> {
  const heuristic = parseGatheringAsk(ask, viewer);
  if (!supabase) return heuristic;

  try {
    const { data, error } = await supabase.functions.invoke('gathering-agent', {
      body: {
        ask,
        viewer: {
          name: viewer.name,
          headline: viewer.headline,
          interests: viewer.interests,
          location: viewer.location,
          company: viewer.company,
        },
        today: new Date().toISOString(),
      },
    });
    if (error || !data) return heuristic;
    return merge(heuristic, data as AgentParse);
  } catch {
    return heuristic;
  }
}
