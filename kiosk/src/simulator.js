/*
 * Showroom around the totem (landscape screens only), in several layouts (src/layouts.js):
 * marketing copy, the journey in numbered steps, the pizzería, demo controls and a layout switcher.
 */
import { LAYOUTS, currentLayout, saveLayout } from './layouts.js';

const JOURNEY = [
  { id: 'attract', label: 'Pantalla de espera' },
  { id: 'mode', label: 'Comer aquí o para llevar' },
  { id: 'menu', label: 'Menú' },
  { id: 'builder', label: 'Arma tu pizza' },
  { id: 'review', label: 'Revisa tu pedido y cupón' },
  { id: 'name', label: 'Nombre' },
  { id: 'pay', label: 'Pago' },
  { id: 'done', label: 'Ticket' },
];

const ICONS = {
  pizza: '<path d="M12 2C7 2 3.2 4 1.5 6.3L12 22 22.5 6.3C20.8 4 17 2 12 2Zm-3 6a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm5 4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z"/>',
  tag: '<path d="M2 12V3h9l11 11-9 9L2 12Zm5-5a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"/>',
  card: '<path d="M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6Zm2 2v2h16V8H4Zm2 7h5v2H6v-2Z"/>',
  clock: '<path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm-1 5v6l5 3 1-1.7-4-2.3V7h-2Z"/>',
  up: '<path d="M3 17l6-6 4 4 7-7v5h2V4h-9v2h5l-5 5-4-4-8 8 2 2Z"/>',
  sync: '<path d="M12 4a8 8 0 0 1 7.7 6H22l-3.5 4L15 10h2.6A6 6 0 0 0 6.3 9L4.6 7.9A8 8 0 0 1 12 4Zm-7.5 6L8 14H5.4a6 6 0 0 0 11.3 1l1.7 1.1A8 8 0 0 1 3.3 14H1l3.5-4Z"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const journeyHTML = (title = 'Recorrido') => `
  <section class="sim__block">
    <p class="sim__label">${title}</p>
    <ol class="sim__journey" data-ref="journey">
      ${JOURNEY.map((j) => `<li class="sim__step" data-id="${j.id}">${j.label}</li>`).join('')}
    </ol>
  </section>`;

const storeHTML = (label = 'Pizzería del totem') => `
  <section class="sim__card">
    <p class="sim__label">${label}</p>
    <p class="sim__store" data-ref="store">Cargando…</p>
    <p class="sim__muted" data-ref="storeInfo"></p>
  </section>`;

const controlsHTML = () => `
  <div class="sim__controls">
    <button type="button" data-action="restart">Reiniciar</button>
    <button type="button" data-action="idle">Simular inactividad</button>
    <button type="button" data-action="reach">Modo accesible</button>
    <a href="?frame=0">Pantalla completa</a>
  </div>`;

const couponHTML = () => `
  <div class="sim__coupon">
    <span class="sim__coupon-off">10%</span>
    <span class="sim__coupon-text"><strong>en tu primer pedido</strong>Usa el cupón <code>BIENVENIDA10</code> al revisar tu pedido</span>
  </div>`;

const VIEWS = {
  // for the Papa John's team: what self-service in the store is, and how an order goes
  demo: {
    left: () => `
      <img class="sim__logo" src="/logo.svg" alt="Papa John's">
      <p class="sim__eyebrow">Demo · Autoservicio en tienda</p>
      <h1 class="sim__title sim__title--xl">Totem de<br><span>autoservicio</span></h1>
      <p class="sim__lead">Así se vería el pedido en las tiendas Papa John's: el cliente arma su pizza, usa sus cupones y paga solo; el equipo recibe el pedido listo para preparar.</p>
      <ul class="sim__chips">
        <li>Menos filas en hora punta</li>
        <li>Ticket más alto con sugerencias</li>
        <li>Mismo menú y precios que la web</li>
      </ul>
      ${journeyHTML('Así se pide')}
      <p class="sim__tip"><strong>Para probar:</strong> en «Revisa tu pedido» usa el cupón <code>BIENVENIDA10</code>.</p>
      <p class="sim__where">Conectado a <strong data-ref="store">Papa John's</strong></p>
      ${controlsHTML()}`,
  },
  marketing: {
    left: () => `
      <img class="sim__logo" src="/logo.svg" alt="Papa John's">
      <p class="sim__eyebrow">Nuevo · Autoservicio en tienda</p>
      <h1 class="sim__title sim__title--xl">Pide aquí.<br><span>Sin filas.</span></h1>
      <p class="sim__lead">Arma tu pizza a tu gusto, paga en el totem o en caja y retírala en el mesón cuando veas tu número.</p>
      <ul class="sim__benefits">
        <li>${svg('pizza')}<span><strong>Tu pizza, paso a paso</strong>Tamaño, masa e ingredientes en un toque</span></li>
        <li>${svg('tag')}<span><strong>Cupones al instante</strong>Ingresa tu código y ahorra al momento</span></li>
        <li>${svg('card')}<span><strong>Paga como quieras</strong>Tarjeta en el totem o en el mesón</span></li>
      </ul>
      ${couponHTML()}
      <p class="sim__where">Disponible en <strong data-ref="store">Papa John's</strong></p>
      ${controlsHTML()}`,
  },
  grande: {
    left: () => `
      <img class="sim__logo" src="/logo.svg" alt="Papa John's">
      <h1 class="sim__title">Totem de autoservicio</h1>
      ${journeyHTML('Así se pide')}
      ${couponHTML()}
      ${controlsHTML()}`,
  },
  escenario: {
    left: () => `
      <img class="sim__logo" src="/logo.svg" alt="Papa John's">
      <p class="sim__eyebrow">Autoservicio</p>
      ${journeyHTML('Así se pide')}
      ${controlsHTML()}`,
    right: () => `
      <h2 class="sim__title sim__title--md">¿Por qué un totem?</h2>
      <ul class="sim__benefits sim__benefits--compact">
        <li>${svg('clock')}<span><strong>Menos filas</strong>en las horas punta</span></li>
        <li>${svg('up')}<span><strong>Ticket más alto</strong>con sugerencias en cada paso</span></li>
        <li>${svg('sync')}<span><strong>Mismo menú y precios</strong>que la web y la app</span></li>
      </ul>
      ${couponHTML()}
      ${storeHTML()}
      <p class="sim__footnote">Hecho con Adobe Commerce y App Builder</p>`,
  },
  tecnico: {
    left: () => `
      <img class="sim__logo" src="/logo.svg" alt="Papa John's">
      <p class="sim__eyebrow">Demo · Adobe Commerce headless</p>
      <h1 class="sim__title">Totem de autoservicio</h1>
      <ul class="sim__stack">
        <li><span class="sim__dot sim__dot--commerce"></span><div><strong>Adobe Commerce</strong><span>Menú, stock, carro, cupones y pedido por GraphQL</span></div></li>
        <li><span class="sim__dot sim__dot--appbuilder"></span><div><strong>App Builder</strong><span>La pizzería del totem y su cobertura</span></div></li>
        <li><span class="sim__dot sim__dot--web"></span><div><strong>App web en Vercel</strong><span>Sin AEM: la misma tienda, otro canal</span></div></li>
      </ul>
      ${storeHTML()}
      ${journeyHTML()}
      ${controlsHTML()}`,
  },
};

let refs = {};
let actions = {};
let lastState = null;

function render(layout) {
  const view = VIEWS[layout];
  const left = document.querySelector('.sim--left');
  const right = document.querySelector('.sim--right');
  if (!left || !right) return;
  left.innerHTML = view.left?.() || '';
  right.innerHTML = view.right?.() || '';
  refs = {};
  document.querySelectorAll('.sim [data-ref]').forEach((n) => {
    (refs[n.dataset.ref] ||= []).push(n);
  });
  document.querySelectorAll('.sim [data-action]').forEach((b) => {
    b.addEventListener('click', () => actions[b.dataset.action]?.());
  });
  document.querySelectorAll('.layout-switch [data-layout]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.layout === layout));
  });
  if (lastState) simUpdate(lastState);
}

function setLayout(layout) {
  const root = document.documentElement;
  Object.keys(LAYOUTS).forEach((id) => root.classList.toggle(`layout-${id}`, id === layout));
  root.dataset.layout = layout;
  render(layout);
  window.dispatchEvent(new Event('resize')); // main.js fits the totem to the layout
}

export function initSimulator(handlers) {
  actions = handlers;
  const switcher = document.querySelector('.layout-switch');
  if (switcher) {
    // a small corner button that opens the layout options (stays out of the presentation)
    switcher.innerHTML = `
      <button type="button" class="layout-switch__toggle" aria-expanded="false" aria-label="Diseño de la presentación">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3V3Zm10 0h8v8h-8V3ZM3 13h8v8H3v-8Zm10 0h8v8h-8v-8Z"/></svg>
      </button>
      <div class="layout-switch__menu">
        <span>Diseño</span>
        ${Object.entries(LAYOUTS).map(([id, l]) => `<button type="button" data-layout="${id}">${l.label}</button>`).join('')}
      </div>`;
    const toggle = switcher.querySelector('.layout-switch__toggle');
    const open = (on) => {
      switcher.classList.toggle('is-open', on);
      toggle.setAttribute('aria-expanded', String(on));
    };
    toggle.addEventListener('click', () => open(!switcher.classList.contains('is-open')));
    switcher.querySelectorAll('[data-layout]').forEach((b) => b.addEventListener('click', () => {
      saveLayout(b.dataset.layout);
      setLayout(b.dataset.layout);
      open(false);
    }));
  }
  setLayout(currentLayout());
}

export function simUpdate(state) {
  lastState = state;
  const current = JOURNEY.findIndex((j) => j.id === state.screen);
  (refs.journey ?? []).forEach((list) => [...list.children].forEach((li, i) => {
    li.classList.toggle('is-current', i === current);
    li.classList.toggle('is-done', i < current);
  }));
  if (state.store) {
    (refs.store ?? []).forEach((n) => { n.textContent = state.store.name; });
    (refs.storeInfo ?? []).forEach((n) => {
      n.textContent = [state.store.address?.replace(/\s*\(demo\)\s*$/i, ''), state.store.hours].filter(Boolean).join(' · ');
    });
  }
  // backdrop photo of the "Escenario" / "Marketing" layouts: a pizza from the Commerce catalog
  const root = document.documentElement;
  if (!root.style.getPropertyValue('--sim-photo')) {
    const pizza = (state.products?.pizzas ?? []).find((p) => p.inStock !== false && state.images?.[p.sku]);
    if (pizza) root.style.setProperty('--sim-photo', `url("${state.images[pizza.sku]}")`);
  }
}
