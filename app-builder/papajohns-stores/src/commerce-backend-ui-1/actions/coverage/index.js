/*
 * Public coverage API for the storefront ("¿Delivery o retiro?").
 * GET/POST { lat, lng, mode?: 'delivery' | 'pickup' }
 * -> delivery: { covered, store, alternatives }   pickup: { stores }
 * Only public pizzeria fields are returned.
 */
const { Core, State } = require('@adobe/aio-sdk');
const { loadStores } = require('../lib/stores');
const {
  deliveryCoverage, pickupStores, publicStore, isPoint,
} = require('../lib/geo');
const { ok, fail, isPreflight } = require('../lib/http');

async function main(params) {
  if (isPreflight(params)) return ok({}, { cors: true });
  const logger = Core.Logger('coverage', { level: params.LOG_LEVEL || 'info' });
  try {
    const state = await State.init();
    const stores = await loadStores(state);
    const point = { lat: params.lat, lng: params.lng };
    const mode = params.mode === 'pickup' ? 'pickup' : 'delivery';

    if (mode === 'pickup') {
      return ok({ mode, stores: pickupStores(stores, point).map(publicStore) }, { cors: true });
    }
    if (!isPoint(point)) return fail(400, 'Faltan las coordenadas (lat, lng).', { cors: true });
    const { covered, store, alternatives } = deliveryCoverage(stores, point);
    return ok({
      mode,
      covered,
      store: publicStore(store),
      alternatives: alternatives.map(publicStore),
    }, { cors: true });
  } catch (error) {
    logger.error(error);
    return fail(500, 'No pudimos verificar la cobertura.', { cors: true });
  }
}

exports.main = main;
