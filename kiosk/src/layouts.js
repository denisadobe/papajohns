/*
 * Showroom layouts around the totem (landscape screens). Chosen with ?layout=<id> or the switcher
 * (remembered per browser). Sizes are the side panels' widths, in screen px.
 *   cap/pedestal: the totem's logo band + card reader, and its stand (off = bigger screen)
 *   demo (default): Marketing look, message for the Papa John's team, mid-size screen
 */
export const LAYOUTS = {
  demo: {
    label: 'Demo', cap: true, pedestal: false, left: 520, right: 0,
  },
  marketing: {
    label: 'Marketing', cap: true, pedestal: true, left: 520, right: 0,
  },
  grande: {
    label: 'Totem grande', cap: false, pedestal: false, left: 300, right: 0,
  },
  escenario: {
    label: 'Escenario', cap: true, pedestal: true, left: 290, right: 300,
  },
  tecnico: {
    label: 'Técnico', cap: true, pedestal: true, left: 440, right: 0,
  },
};

const KEY = 'pj-kiosk-layout-v2';
const DEFAULT = 'demo';

export function currentLayout() {
  const param = new URLSearchParams(window.location.search).get('layout');
  if (param && LAYOUTS[param]) return param;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && LAYOUTS[saved]) return saved;
  } catch (e) { /* private mode */ }
  return DEFAULT;
}

export function saveLayout(id) {
  try { localStorage.setItem(KEY, id); } catch (e) { /* private mode */ }
  const url = new URL(window.location.href);
  url.searchParams.set('layout', id);
  window.history.replaceState({}, '', url);
}
