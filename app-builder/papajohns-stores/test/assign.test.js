const test = require('node:test');
const assert = require('node:assert/strict');
const {
  orderFromEvent, hasPizza, shippingOf, addressQuery, assignmentComment,
} = require('../src/commerce-backend-ui-1/actions/lib/assign');
const {
  toSuggestion, mapboxToSuggestion, geoapifyToSuggestion, searchAddress,
} = require('../src/commerce-backend-ui-1/actions/lib/address-search');

test('order id from the Commerce event payload', () => {
  assert.deepEqual(orderFromEvent({ data: { value: { entity_id: 42, increment_id: '000000042' } } }), { id: 42, incrementId: '000000042' });
  assert.deepEqual(orderFromEvent({ value: { id: 7 } }), { id: 7, incrementId: undefined });
});

test('only orders with pizzas are assigned', () => {
  assert.equal(hasPizza({ items: [{ sku: 'PIZ-SUPPER' }] }, ['PIZ-']), true);
  assert.equal(hasPizza({ items: [{ sku: 'ADB111' }] }, ['PIZ-']), false);
});

test('shipping method and address from the order', () => {
  const order = {
    extension_attributes: {
      shipping_assignments: [{ shipping: { method: 'freeshipping_freeshipping', address: { street: ['Av. Providencia 2100'], city: 'Providencia', country_id: 'CL' } } }],
    },
  };
  const { method, address } = shippingOf(order);
  assert.equal(method, 'freeshipping_freeshipping');
  assert.equal(addressQuery(address), 'Av. Providencia 2100, Providencia, CL');
});

test('order comment text', () => {
  const store = { name: "Papa John's Providencia", etaMinutes: 30 };
  assert.match(assignmentComment({ mode: 'delivery', store, distance: 0.6 }), /asignado a Papa John's Providencia \(0\.6 km\)\. Delivery · 30 min/);
  assert.match(assignmentComment({ mode: 'pickup', store, distance: 1 }), /Retiro en local/);
  assert.match(assignmentComment({ mode: 'delivery', address: 'Valparaíso' }), /fuera de cobertura/);
});

test('Photon feature to suggestion', () => {
  const s = toSuggestion({
    geometry: { coordinates: [-70.611, -33.425] },
    properties: {
      street: 'Avenida Providencia', housenumber: '2100', district: 'Providencia', city: 'Santiago', state: 'Región Metropolitana', postcode: '7500000',
    },
  });
  assert.equal(s.label, 'Avenida Providencia 2100, Providencia, Santiago');
  assert.equal(s.comuna, 'Providencia');
  assert.equal(s.lat, -33.425);
});

test('address search builds the Photon request and dedupes', async () => {
  let requested;
  const feature = { geometry: { coordinates: [-70.6, -33.4] }, properties: { name: 'Plaza Italia', city: 'Santiago' } };
  const fetchImpl = async (url) => {
    requested = new URL(url);
    return { ok: true, json: async () => ({ features: [feature, feature] }) };
  };
  const list = await searchAddress('plaza italia', { fetchImpl });
  assert.equal(requested.hostname, 'photon.komoot.io');
  assert.equal(requested.searchParams.get('bbox'), '-75.8,-56.0,-66.0,-17.4');
  assert.equal(list.length, 1);
});

test('Mapbox feature to suggestion, and the Mapbox request when a token is set', async () => {
  const feature = {
    properties: {
      full_address: 'Avenida Providencia 2100, Providencia, Región Metropolitana, Chile',
      name: 'Avenida Providencia 2100',
      coordinates: { latitude: -33.4205, longitude: -70.607 },
      context: { address: { name: 'Avenida Providencia 2100' }, locality: { name: 'Providencia' }, place: { name: 'Santiago' }, region: { name: 'Región Metropolitana' } },
    },
  };
  const s = mapboxToSuggestion(feature);
  assert.equal(s.comuna, 'Providencia');
  assert.equal(s.lat, -33.4205);
  let requested;
  const fetchImpl = async (url) => {
    requested = new URL(url);
    return { ok: true, json: async () => ({ features: [feature] }) };
  };
  const list = await searchAddress('providencia 2100', { fetchImpl, mapboxToken: 'pk.test' });
  assert.equal(requested.hostname, 'api.mapbox.com');
  assert.equal(requested.searchParams.get('country'), 'cl');
  assert.equal(list[0].label, feature.properties.full_address);
});

test('Geoapify result to suggestion, and the Geoapify request when a key is set', async () => {
  const r = {
    address_line1: 'Avenida Providencia 2100', address_line2: 'Providencia, Región Metropolitana, Chile',
    street: 'Avenida Providencia', housenumber: '2100', district: 'Barrio Paseo Providencia', city: 'Providencia', lat: -33.4205, lon: -70.607,
  };
  const s = geoapifyToSuggestion(r);
  assert.equal(s.comuna, 'Providencia');
  assert.equal(s.lng, -70.607);
  let requested;
  const fetchImpl = async (url) => {
    requested = new URL(url);
    return { ok: true, json: async () => ({ results: [r] }) };
  };
  const list = await searchAddress('providencia 2100', { fetchImpl, geoapifyKey: 'k' });
  assert.equal(requested.hostname, 'api.geoapify.com');
  assert.equal(requested.searchParams.get('filter'), 'countrycode:cl');
  assert.equal(list[0].label, 'Avenida Providencia 2100, Providencia, Región Metropolitana, Chile');
});
