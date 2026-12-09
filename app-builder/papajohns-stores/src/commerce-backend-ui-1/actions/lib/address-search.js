/*
 * Address search, limited to Chile and biased to Santiago.
 * - Mapbox Geocoding v6 when MAPBOX_TOKEN is set (recommended: reliable, free tier 100k/month)
 * - Photon (komoot, OpenStreetMap data) otherwise: free and keyless, best effort (no SLA)
 * The key stays in the action inputs; the browser only talks to the geocode action.
 */
const PHOTON_URL = 'https://photon.komoot.io/api/';
const MAPBOX_URL = 'https://api.mapbox.com/search/geocode/v6/forward';
const CHILE_BBOX = '-75.8,-56.0,-66.0,-17.4';
const SANTIAGO = { lat: -33.4489, lng: -70.6693 };
const TIMEOUT_MS = 6000;

function label(p) {
  const street = [p.street || p.name, p.housenumber].filter(Boolean).join(' ');
  const place = p.district || p.locality || p.city || p.county;
  return [street || p.name, place, p.city && p.city !== place ? p.city : null]
    .filter(Boolean)
    .join(', ');
}

/** Photon GeoJSON feature -> suggestion */
function toSuggestion(feature) {
  const p = feature.properties || {};
  const [lng, lat] = feature.geometry?.coordinates || [];
  return {
    label: label(p),
    street: [p.street || p.name, p.housenumber].filter(Boolean).join(' '),
    comuna: p.district || p.locality || p.city || '',
    city: p.city || p.county || '',
    region: p.state || '',
    postcode: p.postcode || '',
    lat,
    lng,
  };
}

/** Mapbox v6 feature -> suggestion */
function mapboxToSuggestion(feature) {
  const p = feature.properties || {};
  const c = p.context || {};
  const comuna = c.locality?.name || c.place?.name || '';
  return {
    label: p.full_address || [p.name, p.place_formatted].filter(Boolean).join(', '),
    street: c.address?.name || p.name || '',
    comuna,
    city: c.place?.name || '',
    region: c.region?.name || '',
    postcode: c.postcode?.name || '',
    lat: p.coordinates?.latitude ?? feature.geometry?.coordinates?.[1],
    lng: p.coordinates?.longitude ?? feature.geometry?.coordinates?.[0],
  };
}

async function getJson(url, fetchImpl, headers = {}) {
  const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${url.hostname} ${res.status}`);
  return res.json();
}

async function searchAddress(query, { limit = 5, fetchImpl = fetch, mapboxToken } = {}) {
  let suggestions;
  if (mapboxToken) {
    const url = new URL(MAPBOX_URL);
    url.searchParams.set('q', query);
    url.searchParams.set('country', 'cl');
    url.searchParams.set('language', 'es');
    url.searchParams.set('autocomplete', 'true');
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('proximity', `${SANTIAGO.lng},${SANTIAGO.lat}`);
    url.searchParams.set('access_token', mapboxToken);
    const json = await getJson(url, fetchImpl);
    suggestions = (json.features || []).map(mapboxToSuggestion);
  } else {
    const url = new URL(PHOTON_URL);
    url.searchParams.set('q', query);
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('bbox', CHILE_BBOX);
    url.searchParams.set('lat', String(SANTIAGO.lat));
    url.searchParams.set('lon', String(SANTIAGO.lng));
    const json = await getJson(url, fetchImpl, { 'User-Agent': 'papajohns-storefront-demo/1.0' });
    suggestions = (json.features || []).map(toSuggestion);
  }
  const seen = new Set();
  return suggestions
    .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && s.label)
    .filter((s) => (seen.has(s.label) ? false : seen.add(s.label)));
}

module.exports = { searchAddress, toSuggestion, mapboxToSuggestion };
