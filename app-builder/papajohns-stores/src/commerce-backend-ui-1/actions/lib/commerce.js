/*
 * Minimal Adobe Commerce as a Cloud Service REST client (server-to-server OAuth via Adobe IMS).
 * Credentials come from the action inputs (workspace OAuth Server-to-Server credential);
 * they never reach the browser.
 */
const IMS_TOKEN_URL = 'https://ims-na1.adobelogin.com/ims/token/v3';
const DEFAULT_SCOPES = 'openid,AdobeID,email,profile,additional_info.roles,additional_info.projectedProductContext,commerce.accs';

let cachedToken;

async function getAccessToken(params, fetchImpl = fetch) {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60000) return cachedToken.value;
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: params.OAUTH_CLIENT_ID,
    client_secret: params.OAUTH_CLIENT_SECRET,
    scope: params.OAUTH_SCOPES || DEFAULT_SCOPES,
  });
  const res = await fetchImpl(IMS_TOKEN_URL, { method: 'POST', body });
  if (!res.ok) throw new Error(`IMS token ${res.status}`);
  const json = await res.json();
  cachedToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in || 3600) * 1000 };
  return cachedToken.value;
}

async function commerceRequest(params, path, { method = 'GET', body, fetchImpl = fetch } = {}) {
  const base = String(params.COMMERCE_BASE_URL || '').replace(/\/?$/, '/');
  if (!base || base === '/') throw new Error('COMMERCE_BASE_URL is not set');
  const token = await getAccessToken(params, fetchImpl);
  const res = await fetchImpl(`${base}${path.replace(/^\//, '')}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(params.OAUTH_CLIENT_ID ? { 'x-api-key': params.OAUTH_CLIENT_ID } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Commerce ${method} ${path} ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

module.exports = { getAccessToken, commerceRequest };
