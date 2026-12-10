/*
 * Simulator panel around the totem frame (landscape screens only): what this demo is, the
 * pizzería of the kiosk, where the shopper is in the journey, live API calls and demo controls.
 */
import { money } from './bundle.js';

const JOURNEY = [
  { id: 'attract', label: 'Pantalla de espera' },
  { id: 'mode', label: 'Comer aquí o para llevar' },
  { id: 'menu', label: 'Menú' },
  { id: 'builder', label: 'Arma tu pizza' },
  { id: 'review', label: 'Revisa tu pedido' },
  { id: 'name', label: 'Nombre' },
  { id: 'pay', label: 'Pago' },
  { id: 'done', label: 'Ticket' },
];

let refs = null;
const LIVE_KEY = 'pj-kiosk-live-panel';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

export function initSimulator(actions) {
  const info = document.querySelector('.sim--info');
  const live = document.querySelector('.sim--live');
  if (!info || !live) return;

  info.innerHTML = `
    <p class="sim__eyebrow">Demo · Adobe Commerce headless</p>
    <h1 class="sim__title">Simulador de totem de autoservicio</h1>
    <p class="sim__text">Así se ve el pedido en un totem vertical de 32" dentro de la pizzería. La app no usa AEM: lee el menú y crea el pedido directo en Adobe Commerce, y sabe en qué local está gracias a App Builder.</p>
    <section class="sim__card">
      <h2 class="sim__h">Pizzería del totem</h2>
      <p class="sim__store" data-ref="store">Cargando…</p>
      <p class="sim__muted" data-ref="storeInfo"></p>
    </section>
    <section class="sim__card">
      <h2 class="sim__h">Recorrido</h2>
      <ol class="sim__journey" data-ref="journey"></ol>
    </section>
    <section class="sim__card">
      <h2 class="sim__h">Controles de la demo</h2>
      <div class="sim__controls">
        <button type="button" data-action="restart">Reiniciar totem</button>
        <button type="button" data-action="idle">Simular inactividad</button>
        <button type="button" data-action="reach">Modo accesible</button>
        <button type="button" data-action="live" data-ref="liveToggle" aria-pressed="false">Mostrar llamadas en vivo</button>
        <a href="?frame=0">Ver sin marco</a>
      </div>
    </section>`;

  live.innerHTML = `
    <section class="sim__card">
      <h2 class="sim__h">Pedido en curso</h2>
      <dl class="sim__facts">
        <div><dt>Carro</dt><dd data-ref="cart">—</dd></div>
        <div><dt>Productos</dt><dd data-ref="count">0</dd></div>
        <div><dt>Total</dt><dd data-ref="total">—</dd></div>
        <div><dt>Modalidad</dt><dd data-ref="mode">—</dd></div>
        <div><dt>Último pedido</dt><dd data-ref="order">—</dd></div>
      </dl>
    </section>
    <section class="sim__card sim__card--grow">
      <h2 class="sim__h">Llamadas en vivo <span class="sim__pulse"></span></h2>
      <ol class="sim__log" data-ref="log"></ol>
      <p class="sim__muted sim__empty" data-ref="logEmpty">Toca el totem para ver las llamadas a las APIs.</p>
    </section>
    <ul class="sim__stack">
      <li><strong>Adobe Commerce</strong> Catalog Service, carro y pedido (GraphQL)</li>
      <li><strong>App Builder</strong> pizzerías y cobertura</li>
      <li><strong>Vercel</strong> app web del totem</li>
    </ul>`;

  refs = {};
  document.querySelectorAll('.sim [data-ref]').forEach((n) => { refs[n.dataset.ref] = n; });
  refs.journey.append(...JOURNEY.map((j) => {
    const li = el('li', 'sim__step', j.label);
    li.dataset.id = j.id;
    return li;
  }));
  // live panel (current order + API calls): hidden unless switched on (remembered per browser)
  const setLive = (on) => {
    document.documentElement.classList.toggle('sim-live-on', on);
    refs.liveToggle.setAttribute('aria-pressed', String(on));
    refs.liveToggle.textContent = on ? 'Ocultar llamadas en vivo' : 'Mostrar llamadas en vivo';
    try { localStorage.setItem(LIVE_KEY, on ? '1' : '0'); } catch (e) { /* private mode */ }
  };
  let liveOn = false;
  try { liveOn = localStorage.getItem(LIVE_KEY) === '1'; } catch (e) { /* private mode */ }
  setLive(liveOn);
  const all = { ...actions, live: () => setLive(!document.documentElement.classList.contains('sim-live-on')) };
  document.querySelectorAll('.sim [data-action]').forEach((b) => {
    b.addEventListener('click', () => all[b.dataset.action]?.());
  });

  window.addEventListener('kiosk:api', (e) => {
    const d = e.detail;
    refs.logEmpty.hidden = true;
    const li = el('li', `sim__call ${d.ok ? '' : 'is-error'}`);
    const time = d.at.toLocaleTimeString('es-CL', { hour12: false });
    li.append(
      el('span', `sim__tag sim__tag--${d.service === 'Commerce' ? 'commerce' : 'appbuilder'}`, d.service),
      el('span', 'sim__op', d.op),
      el('span', 'sim__ms', `${d.ms} ms`),
      el('span', 'sim__time', time),
    );
    refs.log.prepend(li);
    while (refs.log.children.length > 14) refs.log.lastChild.remove();
  });
}

export function simUpdate(state) {
  if (!refs) return;
  const current = JOURNEY.findIndex((j) => j.id === state.screen);
  [...refs.journey.children].forEach((li, i) => {
    li.classList.toggle('is-current', i === current);
    li.classList.toggle('is-done', i < current);
  });
  if (state.store) {
    refs.store.textContent = state.store.name;
    refs.storeInfo.textContent = [state.store.address?.replace(/\s*\(demo\)\s*$/i, ''), state.store.hours].filter(Boolean).join(' · ');
  }
  const grand = state.cart?.prices?.grand_total;
  refs.cart.textContent = state.cartId ? `…${state.cartId.slice(-8)}` : '—';
  refs.count.textContent = state.cart?.total_quantity || 0;
  refs.total.textContent = grand ? money(grand.value, grand.currency) : '—';
  refs.mode.textContent = { aqui: 'Comer aquí', llevar: 'Para llevar' }[state.mode] || '—';
  if (state.orderNumber) refs.order.textContent = `N° ${state.orderNumber}`;
}
