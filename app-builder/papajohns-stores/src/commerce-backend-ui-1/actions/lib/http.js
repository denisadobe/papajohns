/*
 * Response helpers for App Builder web actions.
 * CORS: App Builder (I/O Runtime) already adds Access-Control-* headers to web action
 * responses; adding them here too makes the browser reject the duplicated "*,*" value.
 */

function ok(body, { cache = 'no-store' } = {}) {
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': cache },
    body,
  };
}

function fail(statusCode, message) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: { error: message },
  };
}

/** Preflight request of a public action. */
function isPreflight(params) {
  return String(params.__ow_method || '').toLowerCase() === 'options';
}

module.exports = { ok, fail, isPreflight };
