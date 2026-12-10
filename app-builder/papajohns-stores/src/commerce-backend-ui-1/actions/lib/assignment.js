/*
 * Which pizzería serves an order (shared by the order event and the orders grid column).
 * delivery (flat rate): closest open pizzería whose area/radius covers the shipping address
 * pickup (free shipping): closest open pizzería to the (pizzería) address used at checkout
 * Results are saved in App Builder State per order number, so the grid stays fast.
 */
const { loadStores } = require('./stores');
const { deliveryCoverage, pickupStores } = require('./geo');
const { searchAddress } = require('./address-search');
const { hasPizza, shippingOf, addressQuery } = require('./assign');

const TTL_SECONDS = 365 * 24 * 60 * 60;
const key = (incrementId) => `pj-assign-${String(incrementId).replace(/[^A-Za-z0-9_-]/g, '')}`;

function prefixes(params) {
  return String(params.PIZZA_SKU_PREFIXES || 'PIZ-').split(',').map((p) => p.trim()).filter(Boolean);
}

/** @returns {Promise<{ pizza: boolean, mode?: string, store?: object, query?: string }>} */
async function computeAssignment(params, order, state) {
  if (!hasPizza(order, prefixes(params))) return { pizza: false };
  const { method, address } = shippingOf(order);
  const mode = /freeshipping/i.test(method) ? 'pickup' : 'delivery';
  const query = addressQuery(address);
  const [point] = query ? await searchAddress(query, {
    limit: 1, mapboxToken: params.MAPBOX_TOKEN, geoapifyKey: params.GEOAPIFY_KEY,
  }) : [];
  const stores = await loadStores(state);
  let store;
  if (point && mode === 'delivery') store = deliveryCoverage(stores, point).store;
  if (point && mode === 'pickup') [store] = pickupStores(stores, point, 1);
  return {
    pizza: true, mode, store, query,
  };
}

async function saveAssignment(state, incrementId, assignment) {
  const value = {
    pizza: assignment.pizza,
    mode: assignment.mode || null,
    store: assignment.store ? { id: assignment.store.id, name: assignment.store.name } : null,
    distanceKm: assignment.store?.distanceKm ?? null,
    at: new Date().toISOString(),
  };
  await state.put(key(incrementId), JSON.stringify(value), { ttl: TTL_SECONDS });
  return value;
}

async function readAssignment(state, incrementId) {
  const res = await state.get(key(incrementId));
  if (!res?.value) return null;
  try {
    return JSON.parse(res.value);
  } catch (e) {
    return null;
  }
}

module.exports = {
  computeAssignment, saveAssignment, readAssignment, prefixes,
};
