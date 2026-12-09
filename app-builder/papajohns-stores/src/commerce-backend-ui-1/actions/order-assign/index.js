/*
 * Commerce event consumer: a new order was placed -> assign it to a pizzeria.
 * Subscribed event: observer.sales_order_place_after (Commerce events provider of the workspace).
 *
 * 1. reads the order (Commerce REST) and skips orders without pizzas (the store is shared with
 *    other demo sites)
 * 2. geocodes the shipping address (Mapbox or Photon)
 * 3. delivery (flat rate): closest open pizzeria whose radius covers the address
 *    pickup (free shipping): closest open pizzeria
 * 4. adds an order comment in the Commerce admin ("Asignado a: Papa John's Providencia ...")
 *    and optionally posts it to a chat webhook (NOTIFY_WEBHOOK_URL, e.g. Slack/Teams)
 */
const { Core, State } = require('@adobe/aio-sdk');
const { loadStores } = require('../lib/stores');
const { deliveryCoverage, pickupStores } = require('../lib/geo');
const { searchAddress } = require('../lib/address-search');
const { commerceRequest } = require('../lib/commerce');
const {
  orderFromEvent, hasPizza, shippingOf, addressQuery, assignmentComment,
} = require('../lib/assign');

async function main(params) {
  const logger = Core.Logger('order-assign', { level: params.LOG_LEVEL || 'info' });
  const { id, incrementId } = orderFromEvent(params);
  if (!id) {
    logger.warn('event without order id', JSON.stringify(params.data || {}).slice(0, 500));
    return { statusCode: 200, body: { skipped: 'no order id' } };
  }

  try {
    const order = await commerceRequest(params, `V1/orders/${id}`);
    const prefixes = String(params.PIZZA_SKU_PREFIXES || 'PIZ-').split(',').map((p) => p.trim()).filter(Boolean);
    if (!hasPizza(order, prefixes)) return { statusCode: 200, body: { skipped: 'not a Papa John\'s order' } };

    const { method, address } = shippingOf(order);
    const mode = /freeshipping/i.test(method) ? 'pickup' : 'delivery';
    const query = addressQuery(address);
    const [point] = query ? await searchAddress(query, { limit: 1, mapboxToken: params.MAPBOX_TOKEN }) : [];

    const stores = await loadStores(await State.init());
    let store;
    if (point && mode === 'delivery') store = deliveryCoverage(stores, point).store;
    if (point && mode === 'pickup') [store] = pickupStores(stores, point, 1);

    const comment = assignmentComment({
      mode, store, distance: store?.distanceKm, address: query,
    });
    await commerceRequest(params, `V1/orders/${id}/comments`, {
      method: 'POST',
      body: {
        statusHistory: {
          comment,
          is_customer_notified: 0,
          is_visible_on_front: 0,
          parent_id: Number(id),
          status: order.status,
        },
      },
    });

    if (params.NOTIFY_WEBHOOK_URL) {
      await fetch(params.NOTIFY_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: `Pedido #${order.increment_id || incrementId}: ${comment}` }),
      }).catch((e) => logger.warn('notify failed', e.message));
    }

    logger.info(`order ${order.increment_id || id}: ${comment}`);
    return { statusCode: 200, body: { order: order.increment_id || id, store: store?.id || null, comment } };
  } catch (error) {
    logger.error(error);
    // 500 lets Adobe I/O Events retry the delivery
    return { statusCode: 500, body: { error: error.message } };
  }
}

exports.main = main;
