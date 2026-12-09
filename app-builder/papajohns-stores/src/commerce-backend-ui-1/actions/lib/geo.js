/*
 * Coverage rules for Papa John's pizzerias (pure functions, unit tested in test/geo.test.js).
 * A pizzeria delivers to an address when it is open and the address is inside its delivery
 * radius; the closest one wins. Pickup lists the open pizzerias by distance.
 */

const EARTH_RADIUS_KM = 6371;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/** Great-circle distance between two { lat, lng } points, in km. */
function distanceKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

function isPoint(p) {
  return p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng));
}

/** Open pizzerias sorted by distance to the point, with `distanceKm` (1 decimal). */
function byDistance(stores, point) {
  const origin = { lat: Number(point.lat), lng: Number(point.lng) };
  return stores
    .filter((s) => s.open !== false && isPoint(s))
    .map((s) => ({ ...s, distanceKm: Math.round(distanceKm(origin, s) * 10) / 10 }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Delivery coverage for a point.
 * @returns {{ covered: boolean, store?: object, alternatives: object[] }}
 */
function deliveryCoverage(stores, point) {
  if (!isPoint(point)) return { covered: false, alternatives: [] };
  const open = byDistance(stores, point);
  const covering = open.filter((s) => s.distanceKm <= Number(s.radiusKm || 0));
  return {
    covered: covering.length > 0,
    store: covering[0],
    alternatives: open.slice(0, 3),
  };
}

/** Pickup: the closest open pizzerias (no radius limit). */
function pickupStores(stores, point, limit = 5) {
  if (!isPoint(point)) return stores.filter((s) => s.open !== false).slice(0, limit);
  return byDistance(stores, point).slice(0, limit);
}

/** Public view of a pizzeria (what the storefront may see). */
function publicStore(s) {
  if (!s) return undefined;
  const {
    id, name, address, comuna, phone, hours, lat, lng, radiusKm, etaMinutes, deliveryFee, distanceKm: d,
  } = s;
  return {
    id, name, address, comuna, phone, hours, lat, lng, radiusKm, etaMinutes, deliveryFee, distanceKm: d,
  };
}

module.exports = {
  distanceKm, byDistance, deliveryCoverage, pickupStores, publicStore, isPoint,
};
