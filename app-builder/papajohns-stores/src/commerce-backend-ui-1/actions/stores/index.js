/*
 * Admin API for the "Pizzerías" screen (requires the admin's Adobe IMS token).
 * POST { operation: 'list' | 'save' | 'delete' | 'toggle', store?, id?, open? }
 */
const { Core, State } = require('@adobe/aio-sdk');
const { loadStores, saveStores, normalizeStore } = require('../lib/stores');
const { ok, fail } = require('../lib/http');

async function main(params) {
  const logger = Core.Logger('stores', { level: params.LOG_LEVEL || 'info' });
  try {
    const state = await State.init();
    const stores = await loadStores(state);
    const operation = params.operation || 'list';

    if (operation === 'list') return ok({ stores });

    if (operation === 'save') {
      const store = normalizeStore(params.store || {});
      const index = stores.findIndex((s) => s.id === (params.store?.originalId || store.id));
      if (index >= 0) stores[index] = store;
      else if (stores.some((s) => s.id === store.id)) return fail(409, 'Ya existe una pizzería con ese identificador.');
      else stores.push(store);
      await saveStores(state, stores);
      return ok({ stores, saved: store });
    }

    if (operation === 'delete') {
      const next = stores.filter((s) => s.id !== params.id);
      await saveStores(state, next);
      return ok({ stores: next });
    }

    if (operation === 'toggle') {
      const store = stores.find((s) => s.id === params.id);
      if (!store) return fail(404, 'Pizzería no encontrada.');
      store.open = params.open !== undefined ? params.open !== false && params.open !== 'false' : !store.open;
      await saveStores(state, stores);
      return ok({ stores, saved: store });
    }

    return fail(400, `Operación desconocida: ${operation}`);
  } catch (error) {
    logger.error(error);
    return fail(error.message?.match(/inválid|obligatori|mayor/) ? 400 : 500, error.message);
  }
}

exports.main = main;
