/**
 * Location type-ahead + standardization.
 *
 * Primary source is Photon (https://photon.komoot.io) — a free, key-less
 * geocoder over OpenStreetMap data. It returns structured city/state/country
 * fields which we collapse into ONE canonical string so two members who both
 * live in the same place always store the identical value ("San Francisco,
 * California, United States"), which is what the matching engine keys on.
 *
 * If the network is unavailable (or Photon is down) we fall back to a bundled
 * list of major world cities so the field always does something useful — the
 * same mock-fallback pattern used across the data layer.
 */

const PHOTON_URL = 'https://photon.komoot.io/api/';

export type PlaceSuggestion = {
  /** Stable key for list rendering + de-duping. */
  id: string;
  /** Canonical, standardized value shown and stored (e.g. "Austin, Texas, United States"). */
  label: string;
};

type PhotonFeature = {
  properties?: {
    name?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
    countrycode?: string;
    osm_id?: number | string;
    type?: string;
  };
};

/** Collapse Photon's parts into a single standardized "City, Region, Country" string. */
function formatPhoton(p: NonNullable<PhotonFeature['properties']>): string | null {
  const city = p.city || p.name;
  if (!city) return null;
  const parts = [city];
  if (p.state && p.state !== city) parts.push(p.state);
  if (p.country) parts.push(p.country);
  return parts.join(', ');
}

/**
 * Search for standardized locations matching `query`.
 * Returns [] for empty/very short input. Never throws — falls back to the
 * bundled list on any network error so the type-ahead is always responsive.
 */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  try {
    const url = `${PHOTON_URL}?q=${encodeURIComponent(q)}&limit=6&lang=en&layer=city&layer=state&layer=county`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`photon ${res.status}`);
    const json = (await res.json()) as { features?: PhotonFeature[] };
    const seen = new Set<string>();
    const out: PlaceSuggestion[] = [];
    for (const f of json.features ?? []) {
      const label = f.properties ? formatPhoton(f.properties) : null;
      if (!label || seen.has(label.toLowerCase())) continue;
      seen.add(label.toLowerCase());
      out.push({ id: String(f.properties?.osm_id ?? label), label });
    }
    if (out.length > 0) return out;
    // Photon returned nothing useful — try the local list before giving up.
    return filterFallback(q);
  } catch {
    if (signal?.aborted) return [];
    return filterFallback(q);
  }
}

function filterFallback(q: string): PlaceSuggestion[] {
  const needle = q.toLowerCase();
  return FALLBACK_CITIES.filter((c) => c.toLowerCase().includes(needle))
    .slice(0, 6)
    .map((label) => ({ id: label, label }));
}

/** ~130 major global cities in the same canonical format Photon produces. */
const FALLBACK_CITIES: string[] = [
  'New York, New York, United States',
  'San Francisco, California, United States',
  'Los Angeles, California, United States',
  'San Jose, California, United States',
  'Oakland, California, United States',
  'Seattle, Washington, United States',
  'Portland, Oregon, United States',
  'Austin, Texas, United States',
  'Dallas, Texas, United States',
  'Houston, Texas, United States',
  'Chicago, Illinois, United States',
  'Boston, Massachusetts, United States',
  'Washington, District of Columbia, United States',
  'Miami, Florida, United States',
  'Atlanta, Georgia, United States',
  'Denver, Colorado, United States',
  'Phoenix, Arizona, United States',
  'San Diego, California, United States',
  'Nashville, Tennessee, United States',
  'Salt Lake City, Utah, United States',
  'Minneapolis, Minnesota, United States',
  'Detroit, Michigan, United States',
  'Philadelphia, Pennsylvania, United States',
  'Raleigh, North Carolina, United States',
  'Toronto, Ontario, Canada',
  'Vancouver, British Columbia, Canada',
  'Montreal, Quebec, Canada',
  'Calgary, Alberta, Canada',
  'Ottawa, Ontario, Canada',
  'Mexico City, Mexico',
  'Guadalajara, Mexico',
  'London, United Kingdom',
  'Manchester, United Kingdom',
  'Edinburgh, United Kingdom',
  'Dublin, Ireland',
  'Paris, France',
  'Lyon, France',
  'Berlin, Germany',
  'Munich, Germany',
  'Hamburg, Germany',
  'Frankfurt, Germany',
  'Amsterdam, Netherlands',
  'Rotterdam, Netherlands',
  'Brussels, Belgium',
  'Madrid, Spain',
  'Barcelona, Spain',
  'Lisbon, Portugal',
  'Rome, Italy',
  'Milan, Italy',
  'Zurich, Switzerland',
  'Geneva, Switzerland',
  'Vienna, Austria',
  'Stockholm, Sweden',
  'Copenhagen, Denmark',
  'Oslo, Norway',
  'Helsinki, Finland',
  'Warsaw, Poland',
  'Prague, Czechia',
  'Budapest, Hungary',
  'Athens, Greece',
  'Istanbul, Turkey',
  'Tallinn, Estonia',
  'Dubai, United Arab Emirates',
  'Abu Dhabi, United Arab Emirates',
  'Tel Aviv, Israel',
  'Riyadh, Saudi Arabia',
  'Doha, Qatar',
  'Cairo, Egypt',
  'Nairobi, Kenya',
  'Lagos, Nigeria',
  'Cape Town, South Africa',
  'Johannesburg, South Africa',
  'Mumbai, Maharashtra, India',
  'Delhi, India',
  'Bengaluru, Karnataka, India',
  'Hyderabad, Telangana, India',
  'Pune, Maharashtra, India',
  'Chennai, Tamil Nadu, India',
  'Singapore, Singapore',
  'Hong Kong, Hong Kong',
  'Tokyo, Japan',
  'Osaka, Japan',
  'Seoul, South Korea',
  'Beijing, China',
  'Shanghai, China',
  'Shenzhen, China',
  'Bangkok, Thailand',
  'Jakarta, Indonesia',
  'Kuala Lumpur, Malaysia',
  'Manila, Philippines',
  'Ho Chi Minh City, Vietnam',
  'Sydney, New South Wales, Australia',
  'Melbourne, Victoria, Australia',
  'Brisbane, Queensland, Australia',
  'Perth, Western Australia, Australia',
  'Auckland, New Zealand',
  'Wellington, New Zealand',
  'São Paulo, Brazil',
  'Rio de Janeiro, Brazil',
  'Buenos Aires, Argentina',
  'Santiago, Chile',
  'Bogotá, Colombia',
  'Lima, Peru',
];
