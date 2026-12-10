/*
 * Papa John's self-ordering kiosk (headless): Adobe Commerce catalog + cart + order, and the
 * App Builder app for the pizzería of this kiosk. Pickup at this pizzería, paid at the counter.
 * Screens: welcome -> menu (categories, products) -> product sheet -> cart -> checkout -> done.
 */
import './style.css';
import {
  categoryProducts, createCart, addToCart, updateQuantity, placePickupOrder, kioskStore,
} from './api.js';
import {
  money, imageOf, priceOf, badgeOf, isBundle, toModel, initialSelection, total, missingRequired,
  soldOut, cartOptionUids, groups,
} from './bundle.js';

const STORE_ID = import.meta.env.VITE_KIOSK_STORE_ID || 'providencia';
const CATEGORIES = [
  { id: 'pizzas', label: 'Pizzas' },
  { id: 'bebidas', label: 'Bebidas' },
];
const IDLE_MS = 90 * 1000;

const app = document.querySelector('#app');
const screenRoot = document.querySelector('#screen') || document.body;
const scroller = document.querySelector('#scroller');

/*
 * Totem frame: on a landscape screen (desktop demo) the app is laid out at the real kiosk size
 * (1080 × 1920, portrait) and scaled to fit. ?frame=1 forces it, ?frame=0 turns it off.
 */
const SCREEN_W = 1080;
const SCREEN_H = 1920;
const BEZEL = 28;
const frameParam = new URLSearchParams(window.location.search).get('frame');
function fitFrame() {
  const framed = frameParam === '1' || (frameParam !== '0' && window.innerWidth > window.innerHeight * 0.8);
  document.documentElement.classList.toggle('is-framed', framed);
  if (!framed) return;
  const caption = 48;
  const scale = Math.min(
    (window.innerHeight - 32 - caption) / (SCREEN_H + BEZEL * 2),
    (window.innerWidth - 32) / (SCREEN_W + BEZEL * 2),
  );
  document.documentElement.style.setProperty('--frame-scale', String(Math.max(scale, 0.2)));
}
fitFrame();
window.addEventListener('resize', fitFrame);

const state = {
  screen: 'welcome',
  store: null,
  category: CATEGORIES[0].id,
  products: {},
  images: {},
  cartId: null,
  cart: null,
  busy: false,
  error: '',
  orderNumber: '',
  customer: { name: '', phone: '' },
};

/* ---------- helpers ---------- */

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v == null || v === false) return;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style') node.setAttribute('style', v);
    else node.setAttribute(k, v === true ? '' : v);
  });
  children.flat().forEach((c) => {
    if (c == null || c === false) return;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  });
  return node;
}

const cartCount = () => state.cart?.total_quantity || 0;
const cartTotal = () => state.cart?.prices?.grand_total;

function go(screen) {
  state.screen = screen;
  state.error = '';
  render();
  if (document.documentElement.classList.contains('is-framed')) scroller?.scrollTo(0, 0);
  else window.scrollTo(0, 0);
}

function reset() {
  state.cartId = null;
  state.cart = null;
  state.customer = { name: '', phone: '' };
  state.orderNumber = '';
  closeSheet();
  go('welcome');
}

/* ---------- idle: back to the welcome screen ---------- */

let idleTimer;
function armIdle() {
  clearTimeout(idleTimer);
  if (state.screen === 'welcome') return;
  idleTimer = setTimeout(reset, IDLE_MS);
}
['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, armIdle, { passive: true }));

/* ---------- data ---------- */

async function loadCategory(id) {
  if (state.products[id]) return;
  const list = await categoryProducts(id);
  // sold-out products last (stable sort keeps the Commerce order otherwise)
  state.products[id] = [...list].sort((a, b) => (a.inStock === false) - (b.inStock === false));
  list.forEach((p) => { state.images[p.sku] = imageOf(p); });
}

async function ensureCart() {
  if (!state.cartId) state.cartId = await createCart();
  return state.cartId;
}

/* ---------- sheet (product builder / cart) ---------- */

let sheet;
function closeSheet() {
  sheet?.remove();
  sheet = null;
}

function openSheet(content, className = '') {
  closeSheet();
  sheet = h('div', { class: `sheet ${className}`, onclick: (e) => { if (e.target === sheet) closeSheet(); } },
    h('div', { class: 'sheet__panel' },
      h('button', { class: 'sheet__close', 'aria-label': 'Cerrar', onclick: closeSheet }),
      content));
  screenRoot.append(sheet);
}

function productSheet(product) {
  state.error = '';
  const bundle = isBundle(product);
  const model = bundle ? toModel(product) : [];
  const selection = bundle ? initialSelection(model) : new Map();
  const currency = priceOf(product)?.currency || 'USD';
  let quantity = 1;

  const footer = h('div', { class: 'sheet__footer' });
  const body = h('div', { class: 'sheet__body' });

  const unitPrice = () => (bundle ? total(model, selection) : priceOf(product)?.value || 0);

  function renderFooter() {
    footer.textContent = '';
    const missing = bundle ? missingRequired(model, selection) : null;
    const out = (bundle && soldOut(product, model)) || product.inStock === false;
    footer.append(
      h('div', { class: 'stepper' },
        h('button', { class: 'stepper__btn', 'aria-label': 'Quitar uno', disabled: quantity <= 1, onclick: () => { quantity -= 1; renderFooter(); } }, '−'),
        h('span', { class: 'stepper__value' }, quantity),
        h('button', { class: 'stepper__btn', 'aria-label': 'Agregar uno', onclick: () => { quantity += 1; renderFooter(); } }, '+')),
      h('button', {
        class: 'btn btn--primary btn--add',
        disabled: out || !!missing || state.busy,
        onclick: async () => {
          state.busy = true;
          renderFooter();
          try {
            const id = await ensureCart();
            const item = { sku: product.sku, quantity };
            if (bundle) item.selected_options = cartOptionUids(selection);
            state.cart = await addToCart(id, item);
            closeSheet();
            render();
          } catch (e) {
            state.error = e.message;
            renderFooter();
          } finally {
            state.busy = false;
            if (sheet) renderFooter();
          }
        },
      },
      h('span', {}, out ? 'Agotado' : (missing ? `Elige ${missing.group.toLowerCase()}` : 'Agregar')),
      !out && !missing ? h('span', {}, money(unitPrice() * quantity, currency)) : null),
    );
    if (state.error) footer.prepend(h('p', { class: 'sheet__error' }, state.error));
  }

  // hidden "Base" items are always in the pizza: the size rows show the pizza price with them
  const baseCost = model.filter((o) => o.hidden).reduce((sum, o) => sum + o.values
    .filter((v) => selection.get(o.id).has(v.id))
    .reduce((s, v) => s + v.price * selection.get(o.id).get(v.id), 0), 0);
  const absolute = (o) => o.required && !o.multi && o.values.every((v) => v.price > 0);
  const sizeOption = model.find((o) => !o.hidden && absolute(o));

  function optionRow(o, v) {
    const multiple = o.multi || !o.required;
    const chosen = selection.get(o.id);
    const checked = chosen.has(v.id);
    let priceText = v.price > 0 ? `+${money(v.price, currency)}` : '';
    if (absolute(o)) priceText = money(v.price + (o === sizeOption ? baseCost : 0), currency);
    return h('button', {
      class: `choice ${checked ? 'is-checked' : ''} ${v.inStock ? '' : 'is-out'} choice--${multiple ? 'check' : 'radio'}`,
      disabled: !v.inStock,
      onclick: () => {
        if (!multiple) {
          chosen.clear();
          chosen.set(v.id, v.quantity);
        } else if (checked) {
          chosen.delete(v.id);
        } else {
          if (!o.multi) chosen.clear();
          chosen.set(v.id, v.quantity);
        }
        renderBody();
        renderFooter();
      },
    },
    h('span', { class: 'choice__control' }),
    h('span', { class: 'choice__label' }, v.title),
    h('span', { class: 'choice__price' }, v.inStock ? priceText : 'Agotado'));
  }

  function renderBody() {
    body.textContent = '';
    const img = imageOf(product);
    const badge = badgeOf(product);
    body.append(h('div', { class: 'sheet__hero' },
      img ? h('img', { src: img, alt: '' }) : null,
      badge ? h('span', { class: `badge badge--${badge.tone}` }, badge.text) : null,
      h('h2', { class: 'sheet__title' }, product.name)));
    const description = (product.shortDescription || '').replace(/<[^>]+>/g, '').trim();
    if (description) body.append(h('p', { class: 'sheet__desc' }, description));
    groups(model).forEach((g) => {
      body.append(h('section', { class: 'group' },
        h('h3', { class: 'group__title' }, g.name, g.required ? h('span', { class: 'group__required' }, 'Requerido') : null),
        g.options.flatMap((o) => o.values.map((v) => optionRow(o, v)))));
    });
  }

  renderBody();
  renderFooter();
  openSheet(h('div', { class: 'sheet__content' }, body, footer), 'sheet--product');
}

function cartSheet() {
  const content = h('div', { class: 'sheet__content' });
  function renderCart() {
    content.textContent = '';
    const items = state.cart?.itemsV2?.items ?? [];
    content.append(h('div', { class: 'sheet__body' },
      h('h2', { class: 'cart__title' }, 'Tu pedido'),
      items.length ? h('ul', { class: 'cart__list' }, items.map((item) => h('li', { class: 'cart__item' },
        state.images[item.product.sku] ? h('img', { class: 'cart__img', src: state.images[item.product.sku], alt: '' }) : h('span', { class: 'cart__img' }),
        h('div', { class: 'cart__info' },
          h('strong', {}, item.product.name),
          h('ul', { class: 'cart__options' }, (item.bundle_options ?? [])
            .filter((o) => !/^base\b/i.test(o.label))
            .map((o) => h('li', {}, `${o.label}: ${o.values.map((v) => (v.quantity > 1 ? `${v.label} x${v.quantity}` : v.label)).join(', ')}`))),
          h('div', { class: 'cart__row' },
            h('div', { class: 'stepper stepper--small' },
              h('button', { class: 'stepper__btn', 'aria-label': 'Quitar uno', onclick: () => change(item, item.quantity - 1) }, '−'),
              h('span', { class: 'stepper__value' }, item.quantity),
              h('button', { class: 'stepper__btn', 'aria-label': 'Agregar uno', onclick: () => change(item, item.quantity + 1) }, '+')),
            h('strong', { class: 'cart__price' }, money(item.prices.row_total.value, item.prices.row_total.currency)))))))
        : h('p', { class: 'cart__empty' }, 'Tu pedido está vacío.')),
    h('div', { class: 'sheet__footer' },
      h('div', { class: 'cart__total' }, h('span', {}, 'Total'), h('strong', {}, money(cartTotal()?.value, cartTotal()?.currency))),
      h('button', { class: 'btn btn--primary btn--wide', disabled: !items.length, onclick: () => { closeSheet(); go('checkout'); } }, 'Continuar')));
  }
  async function change(item, quantity) {
    try {
      state.cart = await updateQuantity(state.cartId, item.uid, quantity);
      renderCart();
      render();
    } catch (e) {
      content.prepend(h('p', { class: 'sheet__error' }, e.message));
    }
  }
  renderCart();
  openSheet(content, 'sheet--cart');
}

/* ---------- screens ---------- */

function header() {
  return h('header', { class: 'top' },
    h('img', { class: 'top__logo', src: '/logo.svg', alt: "Papa John's" }),
    h('div', { class: 'top__store' }, h('span', {}, 'Retiro en'), h('strong', {}, state.store?.name || "Papa John's")),
    h('button', { class: 'btn btn--ghost', onclick: reset }, 'Cancelar'));
}

function cartBar() {
  if (!cartCount()) return null;
  return h('button', { class: 'cartbar', onclick: cartSheet },
    h('span', { class: 'cartbar__count' }, cartCount()),
    h('span', {}, 'Ver mi pedido'),
    h('strong', {}, money(cartTotal()?.value, cartTotal()?.currency)));
}

function welcome() {
  return h('main', { class: 'welcome', onclick: () => go('menu') },
    h('img', { class: 'welcome__logo', src: '/logo.svg', alt: "Papa John's" }),
    h('p', { class: 'welcome__store' }, state.store?.name || "Papa John's"),
    h('h1', { class: 'welcome__title' }, 'Arma tu pedido aquí'),
    h('p', { class: 'welcome__sub' }, 'Elige, personaliza y retira en el mostrador. Pagas en caja.'),
    h('button', { class: 'btn btn--primary btn--huge' }, 'Toca para comenzar'));
}

function productCard(p) {
  const price = priceOf(p);
  const img = imageOf(p);
  const badge = badgeOf(p);
  const out = p.inStock === false;
  return h('button', { class: `card ${out ? 'is-out' : ''}`, disabled: out, onclick: () => productSheet(p) },
    h('span', { class: 'card__media' }, img ? h('img', { src: img, alt: '', loading: 'lazy' }) : null,
      badge ? h('span', { class: `badge badge--${badge.tone}` }, badge.text) : null),
    h('span', { class: 'card__name' }, p.name),
    h('span', { class: 'card__price' }, out ? 'Agotado' : (price ? `${isBundle(p) ? 'Desde ' : ''}${money(price.value, price.currency)}` : '')));
}

function menu() {
  const list = state.products[state.category];
  const main = h('main', { class: 'menu' },
    header(),
    h('nav', { class: 'tabs' }, CATEGORIES.map((c) => h('button', {
      class: `tabs__tab ${c.id === state.category ? 'is-active' : ''}`,
      onclick: async () => {
        state.category = c.id;
        render();
        await loadCategory(c.id).catch((e) => { state.error = e.message; });
        render();
      },
    }, c.label))),
    list ? h('div', { class: 'grid' }, list.map(productCard)) : h('p', { class: 'loading' }, 'Cargando…'),
    cartBar());
  return main;
}

function checkout() {
  const name = h('input', { class: 'field__input', value: state.customer.name, placeholder: 'Tu nombre', autocomplete: 'off' });
  const phone = h('input', { class: 'field__input', value: state.customer.phone, placeholder: '+56 9 1234 5678', inputmode: 'tel', autocomplete: 'off' });
  const submit = h('button', {
    class: 'btn btn--primary btn--wide',
    onclick: async () => {
      state.customer = { name: name.value.trim(), phone: phone.value.trim() };
      if (!state.customer.name) {
        state.error = 'Escribe tu nombre para llamarte cuando tu pedido esté listo.';
        render();
        return;
      }
      state.busy = true;
      render();
      try {
        state.orderNumber = await placePickupOrder(state.cartId, { ...state.customer, store: state.store || { id: STORE_ID } });
        state.busy = false;
        go('done');
        setTimeout(() => { if (state.screen === 'done') reset(); }, 25000);
      } catch (e) {
        state.busy = false;
        state.error = `No pudimos registrar tu pedido (${e.message}). Pide ayuda en el mostrador.`;
        render();
      }
    },
    disabled: state.busy,
  }, state.busy ? 'Enviando…' : `Confirmar pedido · ${money(cartTotal()?.value, cartTotal()?.currency)}`);
  return h('main', { class: 'checkout' },
    header(),
    h('section', { class: 'panel' },
      h('h1', { class: 'panel__title' }, 'Casi listo'),
      h('p', { class: 'panel__text' }, `Retiras en ${state.store?.name || 'esta pizzería'} y pagas en caja.`),
      h('label', { class: 'field' }, h('span', {}, 'Nombre'), name),
      h('label', { class: 'field' }, h('span', {}, 'Teléfono (opcional)'), phone),
      state.error ? h('p', { class: 'panel__error' }, state.error) : null,
      submit,
      h('button', { class: 'btn btn--ghost btn--wide', onclick: () => go('menu') }, 'Volver al menú')));
}

function done() {
  return h('main', { class: 'done', onclick: reset },
    h('img', { class: 'done__logo', src: '/papa-puntos.svg', alt: '' }),
    h('p', { class: 'done__label' }, 'Tu número de pedido'),
    h('p', { class: 'done__number' }, state.orderNumber),
    h('p', { class: 'done__text' }, `¡Gracias${state.customer.name ? `, ${state.customer.name.split(' ')[0]}` : ''}! Te llamaremos cuando esté listo. Paga en caja al retirar.`),
    h('button', { class: 'btn btn--primary btn--huge' }, 'Nuevo pedido'));
}

function render() {
  const screens = {
    welcome, menu, checkout, done,
  };
  app.replaceChildren(screens[state.screen]());
  armIdle();
}

/* ---------- start ---------- */

render();
kioskStore(STORE_ID).then((store) => { state.store = store; render(); }).catch(() => {});
loadCategory(state.category).then(render).catch((e) => { state.error = e.message; render(); });
