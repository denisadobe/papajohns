/*
 * Public address autocomplete for the storefront: GET ?q=<text> -> { suggestions: [...] }
 * Proxies Mapbox or Photon (see ../lib/address-search.js) so the provider can change without touching the site.
 */
const { Core } = require('@adobe/aio-sdk');
const { searchAddress } = require('../lib/address-search');
const { ok, fail, isPreflight } = require('../lib/http');

async function main(params) {
  if (isPreflight(params)) return ok({}, { cors: true });
  const logger = Core.Logger('geocode', { level: params.LOG_LEVEL || 'info' });
  const q = String(params.q || '').trim();
  if (q.length < 3) return ok({ suggestions: [] }, { cors: true });
  try {
    const suggestions = await searchAddress(q.slice(0, 120), {
      mapboxToken: params.MAPBOX_TOKEN, geoapifyKey: params.GEOAPIFY_KEY,
    });
    // same query, same answer: let the CDN cache it for a while
    return ok({ suggestions }, { cors: true, cache: 'public, max-age=3600' });
  } catch (error) {
    logger.error(error);
    return fail(502, 'No pudimos buscar la dirección.', { cors: true });
  }
}

exports.main = main;
