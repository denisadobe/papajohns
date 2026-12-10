/*
 * Pizzeria records, kept in App Builder State (one JSON document, no extra database).
 * The first read seeds demo pizzerias in Santiago (demo data, not real addresses).
 */
const KEY = 'papajohns-stores';
const TTL_SECONDS = 365 * 24 * 60 * 60; // State keeps values up to one year; every save renews it

const SEED = [
  {
    id: 'providencia', name: "Papa John's Providencia", address: 'Av. Providencia 2100 (demo)', comuna: 'Providencia',
    lat: -33.4205, lng: -70.6070, radiusKm: 3, etaMinutes: 30, deliveryFee: 2.99, phone: '+56 2 2000 0001', hours: '12:00 - 23:30', open: true,
  },
  {
    id: 'las-condes', name: "Papa John's Las Condes", address: 'Av. Apoquindo 4500 (demo)', comuna: 'Las Condes',
    lat: -33.4128, lng: -70.5800, radiusKm: 3.5, etaMinutes: 35, deliveryFee: 2.99, phone: '+56 2 2000 0002', hours: '12:00 - 23:30', open: true,
  },
  {
    id: 'nunoa', name: "Papa John's Ñuñoa", address: 'Av. Irarrázaval 3000 (demo)', comuna: 'Ñuñoa',
    lat: -33.4545, lng: -70.6000, radiusKm: 3, etaMinutes: 35, deliveryFee: 2.49, phone: '+56 2 2000 0003', hours: '12:00 - 23:00', open: true,
  },
  {
    id: 'santiago-centro', name: "Papa John's Santiago Centro", address: 'Av. Libertador B. O\'Higgins 1000 (demo)', comuna: 'Santiago',
    lat: -33.4440, lng: -70.6520, radiusKm: 2.5, etaMinutes: 30, deliveryFee: 2.49, phone: '+56 2 2000 0004', hours: '11:30 - 23:00', open: true,
  },
  {
    id: 'maipu', name: "Papa John's Maipú", address: 'Av. Pajaritos 2000 (demo)', comuna: 'Maipú',
    lat: -33.5100, lng: -70.7570, radiusKm: 4, etaMinutes: 40, deliveryFee: 3.49, phone: '+56 2 2000 0005', hours: '12:00 - 23:00', open: true,
  },
];

const FIELDS = ['id', 'name', 'address', 'comuna', 'lat', 'lng', 'radiusKm', 'etaMinutes', 'deliveryFee', 'phone', 'hours', 'open', 'area'];

function slug(text) {
  return String(text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

/** Validates and normalizes a pizzeria; throws an Error with a Spanish message. */
function normalizeStore(input) {
  const s = {};
  FIELDS.forEach((f) => { if (input[f] !== undefined) s[f] = input[f]; });
  s.name = String(s.name || '').trim();
  if (!s.name) throw new Error('El nombre es obligatorio.');
  s.id = slug(s.id || s.name.replace(/^papa john'?s\s*/i, '')) || slug(s.name);
  ['lat', 'lng', 'radiusKm', 'etaMinutes', 'deliveryFee'].forEach((f) => { s[f] = Number(s[f]); });
  if (!Number.isFinite(s.lat) || s.lat < -90 || s.lat > 90) throw new Error('Latitud inválida.');
  if (!Number.isFinite(s.lng) || s.lng < -180 || s.lng > 180) throw new Error('Longitud inválida.');
  if (!Number.isFinite(s.radiusKm) || s.radiusKm <= 0) throw new Error('El radio de entrega debe ser mayor que 0.');
  if (!Number.isFinite(s.etaMinutes) || s.etaMinutes < 0) s.etaMinutes = 30;
  if (!Number.isFinite(s.deliveryFee) || s.deliveryFee < 0) s.deliveryFee = 0;
  ['address', 'comuna', 'phone', 'hours'].forEach((f) => { s[f] = String(s[f] || '').trim(); });
  s.open = s.open !== false && s.open !== 'false';
  // optional delivery polygon drawn on the map: [[lat, lng], ...] (3 to 200 points)
  if (Array.isArray(s.area) && s.area.length) {
    const area = s.area
      .map((p) => [Number(p?.[0]), Number(p?.[1])])
      .filter(([la, ln]) => Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180);
    if (area.length < 3) throw new Error('El área de entrega necesita al menos 3 puntos.');
    s.area = area.slice(0, 200).map(([la, ln]) => [Math.round(la * 1e6) / 1e6, Math.round(ln * 1e6) / 1e6]);
  } else {
    s.area = null;
  }
  return s;
}

async function loadStores(state) {
  const res = await state.get(KEY);
  if (res && res.value) {
    try {
      const list = JSON.parse(res.value);
      if (Array.isArray(list)) return list;
    } catch (e) { /* fall through to seed */ }
  }
  await state.put(KEY, JSON.stringify(SEED), { ttl: TTL_SECONDS });
  return SEED.map((s) => ({ ...s }));
}

async function saveStores(state, stores) {
  await state.put(KEY, JSON.stringify(stores), { ttl: TTL_SECONDS });
  return stores;
}

module.exports = {
  KEY, SEED, loadStores, saveStores, normalizeStore, slug,
};
