/* Response helpers for App Builder web actions (CORS open for the public storefront actions). */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function ok(body, { cache = 'no-store', cors = false } = {}) {
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': cache, ...(cors ? CORS : {}) },
    body,
  };
}

function fail(statusCode, message, { cors = false } = {}) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...(cors ? CORS : {}) },
    body: { error: message },
  };
}

/** Preflight request of a public action. */
function isPreflight(params) {
  return String(params.__ow_method || '').toLowerCase() === 'options';
}

module.exports = {
  CORS, ok, fail, isPreflight,
};
