/**
 * City-level distance helpers for event radius filtering.
 *
 * Events are stored with a city string, not a lat/lng, so we map common
 * city names (and a few aliases) to coordinates and use haversine miles.
 */
export const DEFAULT_EVENT_RADIUS_MILES = 30;

export type LatLon = { lat: number; lon: number };

const CITY_ALIASES: Record<string, string> = {
  sf: 'san francisco',
  'san fran': 'san francisco',
  nyc: 'new york',
  'new york city': 'new york',
  la: 'los angeles',
};

/** City-center coordinates keyed by `cityKey()`. */
const CITY_COORDS: Record<string, LatLon> = {
  'san francisco': { lat: 37.7749, lon: -122.4194 },
  oakland: { lat: 37.8044, lon: -122.2712 },
  berkeley: { lat: 37.8715, lon: -122.273 },
  alameda: { lat: 37.7652, lon: -122.2416 },
  'daly city': { lat: 37.6879, lon: -122.4702 },
  'south san francisco': { lat: 37.6547, lon: -122.4077 },
  'san mateo': { lat: 37.563, lon: -122.3255 },
  'redwood city': { lat: 37.4852, lon: -122.2364 },
  'palo alto': { lat: 37.4419, lon: -122.143 },
  'mountain view': { lat: 37.3861, lon: -122.0839 },
  sunnyvale: { lat: 37.3688, lon: -122.0363 },
  'san jose': { lat: 37.3382, lon: -121.8863 },
  'santa clara': { lat: 37.3541, lon: -121.9552 },
  stanford: { lat: 37.4275, lon: -122.1697 },
  livermore: { lat: 37.6819, lon: -121.768 },
  milpitas: { lat: 37.4323, lon: -121.8996 },
  burlingame: { lat: 37.5841, lon: -122.3661 },
  'san carlos': { lat: 37.5072, lon: -122.2605 },
  'los gatos': { lat: 37.2358, lon: -121.9624 },
  pleasanton: { lat: 37.6624, lon: -121.8747 },
  emeryville: { lat: 37.8313, lon: -122.2852 },
  fremont: { lat: 37.5485, lon: -121.9886 },
  hayward: { lat: 37.6688, lon: -122.081 },
  'san rafael': { lat: 37.9735, lon: -122.5311 },
  'menlo park': { lat: 37.453, lon: -122.1817 },
  cupertino: { lat: 37.323, lon: -122.0322 },
  'walnut creek': { lat: 37.9101, lon: -122.0652 },
  'sausalito': { lat: 37.8591, lon: -122.4853 },
  'mill valley': { lat: 37.906, lon: -122.545 },
  'new york': { lat: 40.7128, lon: -74.006 },
  brooklyn: { lat: 40.6782, lon: -73.9442 },
  queens: { lat: 40.7282, lon: -73.7949 },
  'jersey city': { lat: 40.7178, lon: -74.0431 },
  hoboken: { lat: 40.744, lon: -74.0324 },
  'los angeles': { lat: 34.0522, lon: -118.2437 },
  'santa monica': { lat: 34.0195, lon: -118.4912 },
  pasadena: { lat: 34.1478, lon: -118.1445 },
  'long beach': { lat: 33.7701, lon: -118.1937 },
  austin: { lat: 30.2672, lon: -97.7431 },
  seattle: { lat: 47.6062, lon: -122.3321 },
  portland: { lat: 45.5152, lon: -122.6784 },
  chicago: { lat: 41.8781, lon: -87.6298 },
  boston: { lat: 42.3601, lon: -71.0589 },
  cambridge: { lat: 42.3736, lon: -71.1097 },
  washington: { lat: 38.9072, lon: -77.0369 },
  miami: { lat: 25.7617, lon: -80.1918 },
  atlanta: { lat: 33.749, lon: -84.388 },
  denver: { lat: 39.7392, lon: -104.9903 },
  'san diego': { lat: 32.7157, lon: -117.1611 },
  london: { lat: 51.5074, lon: -0.1278 },
  berlin: { lat: 52.52, lon: 13.405 },
  paris: { lat: 48.8566, lon: 2.3522 },
  toronto: { lat: 43.6532, lon: -79.3832 },
  vancouver: { lat: 49.2827, lon: -123.1207 },
};

function lc(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function cityKey(value?: string | null): string {
  const raw = lc((value ?? '').split(',')[0]);
  if (!raw) return '';
  if (CITY_ALIASES[raw]) return CITY_ALIASES[raw];
  // Longest name first so "south san francisco" does not collapse into "san francisco".
  const known = Object.keys(CITY_COORDS).sort((a, b) => b.length - a.length);
  for (const key of known) {
    if (raw === key || raw.startsWith(`${key} `) || raw.endsWith(` ${key}`)) return key;
  }
  return raw;
}

export function parseEventRadius(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? '').trim(), 10);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_EVENT_RADIUS_MILES;
  return Math.min(500, Math.round(n));
}

export function coordsForCity(value?: string | null): LatLon | null {
  const key = cityKey(value);
  return key ? (CITY_COORDS[key] ?? null) : null;
}

export function milesBetween(a: LatLon, b: LatLon): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return 2 * 3958.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * True when the event city is the same as the viewer, or both cities geocode
 * and sit within `radiusMiles`. A blank home city is not "everywhere" —
 * in-person events stay hidden until a city is saved. Unknown cities that
 * are not the same place stay out — we cannot prove they are nearby.
 */
export function eventWithinRadius(
  eventCity: string | undefined | null,
  viewerLocation: string | undefined | null,
  radiusMiles: number,
): boolean {
  if (!viewerLocation?.trim()) return false;
  const from = coordsForCity(viewerLocation);
  const to = coordsForCity(eventCity);
  if (from && to) return milesBetween(from, to) <= radiusMiles;
  const viewerKey = cityKey(viewerLocation);
  const eventKey = cityKey(eventCity);
  return !!viewerKey && !!eventKey && viewerKey === eventKey;
}

/**
 * Prefer a venue coordinate (Luma sends one) over the city name. A city match
 * alone is not zero miles when the pin is somewhere else in the region.
 */
export function placeWithinRadius(
  place: { city?: string | null; latitude?: number | null; longitude?: number | null },
  viewerLocation: string | undefined | null,
  radiusMiles: number,
): boolean {
  if (!viewerLocation?.trim()) return false;
  const from = coordsForCity(viewerLocation);
  const lat = place.latitude;
  const lon = place.longitude;
  if (from && lat != null && lon != null && Number.isFinite(lat) && Number.isFinite(lon)) {
    return milesBetween(from, { lat, lon }) <= radiusMiles;
  }
  return eventWithinRadius(place.city, viewerLocation, radiusMiles);
}
