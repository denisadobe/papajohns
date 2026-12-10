/*
 * Coverage rules for Papa John's pizzerias (pure functions, unit tested in test/geo.test.js).
 * A pizzeria delivers to an address when it is open and the address is inside its delivery
 * area: the polygon drawn in the admin (`area`, [[lat, lng], ...]) or, without one, the radius
 * (`radiusKm`). The closest covering pizzeria wins. Pickup lists the open pizzerias by distance.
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

/** A valid delivery polygon: at least 3 [lat, lng] points. */
function hasArea(store) {
  return Array.isArray(store?.area) && store.area.length >= 3
    && store.area.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
}

/** Ray casting: is { lat, lng } inside the polygon [[lat, lng], ...]? */
function pointInPolygon(point, polygon) {
  const x = Number(point.lng);
  const y = Number(point.lat);
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];
    const crosses = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/** Does the pizzeria deliver to the point (polygon if drawn, otherwise radius)? */
function covers(store, point, distance) {
  if (hasArea(store)) return pointInPolygon(point, store.area);
  return distance <= Number(store.radiusKm || 0);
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
  const covering = open.filter((s) => covers(s, point, s.distanceKm));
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
    hasArea: hasArea(s),
  };
}

module.exports = {
  distanceKm, byDistance, deliveryCoverage, pickupStores, publicStore, isPoint, hasArea, pointInPolygon,
};
