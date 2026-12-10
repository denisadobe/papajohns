/*
 * Commerce event consumer: a new order was placed -> assign it to a pizzería.
 * Subscribed event: observer.sales_order_place_after (Commerce events provider of the workspace).
 *
 * 1. reads the order (Commerce REST); orders without pizzas are skipped (the store is shared
 *    with other demo sites)
 * 2. finds the pizzería (lib/assignment.js) and saves it for the orders grid column
 * 3. adds an order comment in the Commerce admin ("Papa John's: pedido asignado a ...")
 */
const { Core, State } = require('@adobe/aio-sdk');
const { commerceRequest } = require('../lib/commerce');
const { orderFromEvent, assignmentComment } = require('../lib/assign');
const { computeAssignment, saveAssignment } = require('../lib/assignment');

async function main(params) {
  const logger = Core.Logger('order-assign', { level: params.LOG_LEVEL || 'info' });
  const { id, incrementId } = orderFromEvent(params);
  if (!id) {
    logger.warn('event without order id', JSON.stringify(params.data || {}).slice(0, 500));
    return { statusCode: 200, body: { skipped: 'no order id' } };
  }

  try {
    const state = await State.init();
    const order = await commerceRequest(params, `V1/orders/${id}`);
    const assignment = await computeAssignment(params, order, state);
    await saveAssignment(state, order.increment_id || incrementId, assignment);
    if (!assignment.pizza) return { statusCode: 200, body: { skipped: 'not a Papa John\'s order' } };

    const comment = assignmentComment({
      mode: assignment.mode,
      store: assignment.store,
      distance: assignment.store?.distanceKm,
      address: assignment.query,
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

    logger.info(`order ${order.increment_id || id}: ${comment}`);
    return {
      statusCode: 200,
      body: { order: order.increment_id || id, store: assignment.store?.id || null, comment },
    };
  } catch (error) {
    logger.error(error);
    // 500 lets Adobe I/O Events retry the delivery
    return { statusCode: 500, body: { error: error.message } };
  }
}

exports.main = main;
