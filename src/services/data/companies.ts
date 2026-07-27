/**
 * Company type-ahead + standardization.
 *
 * Mirrors the location picker: as the user types we hit Clearbit's free,
 * key-less autocomplete (name + domain, CORS-enabled) and let them pick a
 * canonical company. Storing the canonical name means everyone at the same
 * employer stores the identical string ("Stripe", not "stripe inc" / "Stripe,
 * Inc."), which is what any "people at your company" clustering keys on.
 *
 * On any network error we fall back to a bundled list of common companies so
 * the field always responds — the same mock-fallback pattern used elsewhere.
 */

const CLEARBIT_URL = 'https://autocomplete.clearbit.com/v1/companies/suggest';

export type CompanySuggestion = {
  /** Stable key for list rendering + de-duping (the domain, or name if none). */
  id: string;
  /** Canonical company name — the value shown and stored. */
  name: string;
  /** Primary web domain, if known (e.g. "stripe.com"). */
  domain?: string;
  /** Logo image URL derived from the domain, or null. */
  logo?: string | null;
};

type ClearbitCompany = { name?: string; domain?: string; logo?: string | null };

/** Clearbit's own logo CDN — free, key-less, keyed by domain. */
function logoFor(domain?: string): string | null {
  return domain ? `https://logo.clearbit.com/${domain}` : null;
}

/**
 * Search for standardized companies matching `query`. Returns [] for very
 * short input. Never throws — falls back to the bundled list on any error.
 */
export async function searchCompanies(query: string, signal?: AbortSignal): Promise<CompanySuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  try {
    const res = await fetch(`${CLEARBIT_URL}?query=${encodeURIComponent(q)}`, { signal });
    if (!res.ok) throw new Error(`clearbit ${res.status}`);
    const json = (await res.json()) as ClearbitCompany[];
    const seen = new Set<string>();
    const out: CompanySuggestion[] = [];
    for (const c of json ?? []) {
      const name = c.name?.trim();
      if (!name) continue;
      const key = (c.domain || name).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ id: c.domain || name, name, domain: c.domain, logo: logoFor(c.domain) });
      if (out.length >= 6) break;
    }
    if (out.length > 0) return out;
    return filterFallback(q);
  } catch {
    if (signal?.aborted) return [];
    return filterFallback(q);
  }
}

function filterFallback(q: string): CompanySuggestion[] {
  const needle = q.toLowerCase();
  return FALLBACK_COMPANIES.filter((c) => c.name.toLowerCase().includes(needle))
    .slice(0, 6)
    .map((c) => ({ id: c.domain, name: c.name, domain: c.domain, logo: logoFor(c.domain) }));
}

/** Common companies for the offline/no-network path. name + primary domain. */
const FALLBACK_COMPANIES: { name: string; domain: string }[] = [
  { name: 'Google', domain: 'google.com' },
  { name: 'Apple', domain: 'apple.com' },
  { name: 'Microsoft', domain: 'microsoft.com' },
  { name: 'Amazon', domain: 'amazon.com' },
  { name: 'Meta', domain: 'meta.com' },
  { name: 'Netflix', domain: 'netflix.com' },
  { name: 'Nvidia', domain: 'nvidia.com' },
  { name: 'Tesla', domain: 'tesla.com' },
  { name: 'OpenAI', domain: 'openai.com' },
  { name: 'Anthropic', domain: 'anthropic.com' },
  { name: 'Stripe', domain: 'stripe.com' },
  { name: 'Shopify', domain: 'shopify.com' },
  { name: 'Salesforce', domain: 'salesforce.com' },
  { name: 'Adobe', domain: 'adobe.com' },
  { name: 'Oracle', domain: 'oracle.com' },
  { name: 'IBM', domain: 'ibm.com' },
  { name: 'Intel', domain: 'intel.com' },
  { name: 'Uber', domain: 'uber.com' },
  { name: 'Lyft', domain: 'lyft.com' },
  { name: 'Airbnb', domain: 'airbnb.com' },
  { name: 'Coinbase', domain: 'coinbase.com' },
  { name: 'Block', domain: 'block.xyz' },
  { name: 'PayPal', domain: 'paypal.com' },
  { name: 'Snowflake', domain: 'snowflake.com' },
  { name: 'Databricks', domain: 'databricks.com' },
  { name: 'Datadog', domain: 'datadoghq.com' },
  { name: 'Atlassian', domain: 'atlassian.com' },
  { name: 'Slack', domain: 'slack.com' },
  { name: 'Notion', domain: 'notion.so' },
  { name: 'Figma', domain: 'figma.com' },
  { name: 'Canva', domain: 'canva.com' },
  { name: 'GitHub', domain: 'github.com' },
  { name: 'GitLab', domain: 'gitlab.com' },
  { name: 'Vercel', domain: 'vercel.com' },
  { name: 'Cloudflare', domain: 'cloudflare.com' },
  { name: 'Twilio', domain: 'twilio.com' },
  { name: 'Zoom', domain: 'zoom.us' },
  { name: 'Dropbox', domain: 'dropbox.com' },
  { name: 'Spotify', domain: 'spotify.com' },
  { name: 'Reddit', domain: 'reddit.com' },
  { name: 'Pinterest', domain: 'pinterest.com' },
  { name: 'Snap', domain: 'snap.com' },
  { name: 'LinkedIn', domain: 'linkedin.com' },
  { name: 'X', domain: 'x.com' },
  { name: 'Robinhood', domain: 'robinhood.com' },
  { name: 'Plaid', domain: 'plaid.com' },
  { name: 'Ramp', domain: 'ramp.com' },
  { name: 'Brex', domain: 'brex.com' },
  { name: 'Rippling', domain: 'rippling.com' },
  { name: 'Deel', domain: 'deel.com' },
  { name: 'Palantir', domain: 'palantir.com' },
  { name: 'McKinsey & Company', domain: 'mckinsey.com' },
  { name: 'Boston Consulting Group', domain: 'bcg.com' },
  { name: 'Deloitte', domain: 'deloitte.com' },
  { name: 'Goldman Sachs', domain: 'goldmansachs.com' },
  { name: 'JPMorgan Chase', domain: 'jpmorganchase.com' },
  { name: 'Sequoia Capital', domain: 'sequoiacap.com' },
  { name: 'Andreessen Horowitz', domain: 'a16z.com' },
  { name: 'Y Combinator', domain: 'ycombinator.com' },
];
