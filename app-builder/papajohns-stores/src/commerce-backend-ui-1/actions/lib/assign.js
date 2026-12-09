/* Pure helpers for the order-assign action (unit tested in test/assign.test.js). */

function orderFromEvent(params) {
  const value = params.data?.value || params.value || params.data || {};
  return {
    id: value.entity_id || value.id || value.order_id,
    incrementId: value.increment_id,
  };
}

function hasPizza(order, prefixes) {
  return (order.items || []).some((item) => prefixes.some((p) => String(item.sku || '').startsWith(p)));
}

function shippingOf(order) {
  const assignment = order.extension_attributes?.shipping_assignments?.[0]?.shipping;
  return {
    method: assignment?.method || order.shipping_method || '',
    address: assignment?.address || order.billing_address || {},
  };
}

function addressQuery(a) {
  return [(a.street || []).join(' '), a.city, a.region, a.postcode, a.country_id]
    .filter(Boolean)
    .join(', ');
}

function assignmentComment({ mode, store, distance, address }) {
  if (!store) {
    return `Papa John's: dirección fuera de cobertura (${address}). Asignar manualmente.`;
  }
  const how = mode === 'pickup' ? 'Retiro en local' : `Delivery · ${store.etaMinutes} min aprox.`;
  return `Papa John's: pedido asignado a ${store.name} (${distance} km). ${how}.`;
}

module.exports = {
  orderFromEvent, hasPizza, shippingOf, addressQuery, assignmentComment,
};
