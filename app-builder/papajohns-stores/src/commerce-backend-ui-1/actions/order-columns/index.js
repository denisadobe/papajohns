/*
 * Data for the "Pizzería" and "Entrega" columns of the Commerce admin orders grid
 * (Admin UI SDK order.gridColumns, called through API Mesh: mesh.json).
 * GET ?ids=000000001,000000002 -> { orderGridColumns: { "000000001": { pizzeria, entrega }, "*": {...} } }
 * Saved assignments are read from App Builder State; missing ones are worked out from the order
 * (Commerce REST) and saved, so this also works for orders placed before the order event was set up.
 */
const { Core, State } = require('@adobe/aio-sdk');
const { commerceRequest } = require('../lib/commerce');
const { computeAssignment, saveAssignment, readAssignment } = require('../lib/assignment');

const MAX_COMPUTE = 25; // per request: the grid shows 20 rows by default
const ENTREGA = { delivery: 'Delivery', pickup: 'Retiro' };

function row(assignment) {
  if (!assignment?.pizza) return { pizzeria: '', entrega: '' };
  return {
    pizzeria: assignment.store?.name || 'Sin cobertura',
    entrega: ENTREGA[assignment.mode] || '',
  };
}

async function ordersByIncrementId(params, ids) {
  if (!ids.length) return [];
  const f = 'searchCriteria[filterGroups][0][filters][0]';
  const query = [
    `${f}[field]=increment_id`,
    `${f}[value]=${encodeURIComponent(ids.join(','))}`,
    `${f}[conditionType]=in`,
    `searchCriteria[pageSize]=${ids.length}`,
  ].join('&');
  const res = await commerceRequest(params, `V1/orders?${query}`);
  return res?.items ?? [];
}

async function main(params) {
  const logger = Core.Logger('order-columns', { level: params.LOG_LEVEL || 'info' });
  const ids = String(params.ids || '').split(',').map((s) => s.trim()).filter(Boolean);
  const columns = { '*': { pizzeria: '', entrega: '' } };
  try {
    const state = await State.init();
    const saved = await Promise.all(ids.map((id) => readAssignment(state, id)));
    const missing = [];
    ids.forEach((id, i) => {
      if (saved[i]) columns[id] = row(saved[i]);
      else missing.push(id);
    });

    const orders = await ordersByIncrementId(params, missing.slice(0, MAX_COMPUTE));
    await Promise.all(orders.map(async (order) => {
      const assignment = await computeAssignment(params, order, state);
      const value = await saveAssignment(state, order.increment_id, assignment);
      columns[order.increment_id] = row(value);
    }));

    return { statusCode: 200, body: { orderGridColumns: columns } };
  } catch (error) {
    logger.error(error);
    return { statusCode: 200, body: { orderGridColumns: columns } };
  }
}

exports.main = main;
