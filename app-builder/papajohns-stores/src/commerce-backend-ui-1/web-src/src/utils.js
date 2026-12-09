/* Calls an action of this extension with the admin's IMS token (URLs from the generated config.json). */
export async function callAction(ims, action, payload = {}) {
  // eslint-disable-next-line global-require
  const actions = require('./config.json');
  const url = actions[action] || actions[`papajohns/${action}`];
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-gw-ims-org-id': ims.org,
      authorization: `Bearer ${ims.token}`,
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
  return json;
}
