const test = require('node:test');
const assert = require('node:assert/strict');
const {
  distanceKm, deliveryCoverage, pickupStores, publicStore,
} = require('../src/commerce-backend-ui-1/actions/lib/geo');
const { SEED, normalizeStore, slug } = require('../src/commerce-backend-ui-1/actions/lib/stores');

const PROVIDENCIA_ADDRESS = { lat: -33.4250, lng: -70.6110 }; // ~0.6 km from the Providencia store
const FAR_AWAY = { lat: -33.0472, lng: -71.6127 }; // Valparaíso

test('distance between two Santiago points', () => {
  const d = distanceKm({ lat: -33.4205, lng: -70.6070 }, { lat: -33.4128, lng: -70.5800 });
  assert.ok(d > 2.4 && d < 2.8, `got ${d}`);
});

test('delivery: closest open pizzeria inside its radius', () => {
  const r = deliveryCoverage(SEED, PROVIDENCIA_ADDRESS);
  assert.equal(r.covered, true);
  assert.equal(r.store.id, 'providencia');
  assert.ok(r.store.distanceKm < 1);
});

test('delivery: a paused pizzeria hands its area to the next one', () => {
  const stores = SEED.map((s) => (s.id === 'providencia' ? { ...s, open: false } : s));
  const r = deliveryCoverage(stores, PROVIDENCIA_ADDRESS);
  assert.equal(r.covered, true);
  assert.notEqual(r.store.id, 'providencia');
});

test('delivery: outside every radius is not covered', () => {
  const r = deliveryCoverage(SEED, FAR_AWAY);
  assert.equal(r.covered, false);
  assert.equal(r.store, undefined);
  assert.ok(r.alternatives.length > 0);
});

test('pickup: open pizzerias by distance', () => {
  const list = pickupStores(SEED, PROVIDENCIA_ADDRESS, 3);
  assert.equal(list.length, 3);
  assert.equal(list[0].id, 'providencia');
  assert.ok(list[0].distanceKm <= list[1].distanceKm);
});

test('public view hides internal fields', () => {
  const s = publicStore({ ...SEED[0], secret: 'x', open: true });
  assert.equal(s.secret, undefined);
  assert.equal(s.open, undefined);
  assert.equal(s.name, SEED[0].name);
});

test('store validation and ids', () => {
  assert.equal(slug("Papa John's Ñuñoa"), 'papa-john-s-nunoa');
  const s = normalizeStore({
    name: "Papa John's Vitacura", lat: '-33.39', lng: '-70.57', radiusKm: '2',
  });
  assert.equal(s.id, 'vitacura');
  assert.equal(s.open, true);
  assert.equal(s.etaMinutes, 30);
  assert.throws(() => normalizeStore({ name: '', lat: 1, lng: 1, radiusKm: 1 }), /obligatorio/);
  assert.throws(() => normalizeStore({ name: 'X', lat: 200, lng: 1, radiusKm: 1 }), /Latitud/);
  assert.throws(() => normalizeStore({ name: 'X', lat: 1, lng: 1, radiusKm: 0 }), /radio/);
});
