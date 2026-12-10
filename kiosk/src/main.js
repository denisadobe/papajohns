/*
 * Papa John's self-ordering kiosk (headless): Adobe Commerce catalog + cart + order, and the
 * App Builder app for the pizzería of this kiosk.
 *
 * Kiosk flow (one decision per screen, big targets, little scrolling):
 *   attract -> mode (comer aquí / para llevar) -> menu -> pizza builder (steps) -> upsell
 *   -> review -> name (on-screen keyboard) -> pay (card terminal / at the counter) -> ticket
 * On a landscape screen the kiosk is shown in a totem frame with a simulator panel around it.
 */
import './style.css';
import {
  categoryProducts, createCart, addToCart, updateQuantity, placePickupOrder, kioskStore, crossSells,
  applyCoupon, removeCoupon,
} from './api.js';
import {
  money, imageOf, priceOf, badgeOf, isBundle, toModel, initialSelection, total, missingRequired,
  soldOut, cartOptionUids, groups,
} from './bundle.js';
import { initSimulator, simUpdate } from './simulator.js';
import { LAYOUTS, currentLayout } from './layouts.js';

const STORE_ID = import.meta.env.VITE_KIOSK_STORE_ID || 'providencia';
const CATEGORIES = [
  { id: 'pizzas', label: 'Pizzas', icon: 'pizza' },
  { id: 'bebidas', label: 'Bebidas', icon: 'drink' },
];
const MODES = {
  aqui: { label: 'Comer aquí', icon: 'tray' },
  llevar: { label: 'Para llevar', icon: 'bag' },
};
const IDLE_MS = 60 * 1000;
const IDLE_COUNTDOWN = 15;

const app = document.querySelector('#app');
const screenRoot = document.querySelector('#screen') || document.body;
const scroller = document.querySelector('#scroller');

/* ---------- totem frame (landscape screens) ---------- */

const SCREEN_W = 1080;
// physical totem, unscaled: shell (1080 screen + 28 px bezel), optionally with the logo band and
// the card reader / printer, and the pedestal (see .totem in style.css; layouts in layouts.js)
const TOTEM_W = 1136;
const SHELL_H = 28 + 1920 + 28;
const CAP_H = 110 + 20 + 20 + 120;
const PEDESTAL_H = 150 + 36;
const frameParam = new URLSearchParams(window.location.search).get('frame');
const isFramed = () => document.documentElement.classList.contains('is-framed');
function fitFrame() {
  const framed = frameParam === '1' || (frameParam !== '0' && window.innerWidth > window.innerHeight * 0.8);
  document.documentElement.classList.toggle('is-framed', framed);
  if (!framed) return;
  const layout = LAYOUTS[document.documentElement.dataset.layout] || LAYOUTS[currentLayout()];
  const totemH = SHELL_H + (layout.cap ? CAP_H : 0) + (layout.pedestal ? PEDESTAL_H : 0);
  const withSides = window.innerWidth >= 1100;
  const sides = withSides
    ? [layout.left, layout.right].filter(Boolean).reduce((sum, w) => sum + Math.min(w, window.innerWidth * 0.3) + 64, 0) + 80
    : 32;
  const scale = Math.max(0.2, Math.min((window.innerHeight - 56) / totemH, (window.innerWidth - sides) / TOTEM_W));
  const root = document.documentElement.style;
  root.setProperty('--frame-scale', String(scale));
  root.setProperty('--totem-w', `${Math.round(TOTEM_W * scale)}px`);
  root.setProperty('--totem-h', `${Math.round(totemH * scale)}px`);
  root.setProperty('--side-left', `${layout.left}px`);
  root.setProperty('--side-right', `${layout.right}px`);
}
fitFrame();
window.addEventListener('resize', fitFrame);

/* ---------- state ---------- */

const state = {
  screen: 'attract',
  mode: null,
  store: null,
  category: CATEGORIES[0].id,
  products: {},
  images: {},
  cartId: null,
  cart: null,
  builder: null,
  busy: false,
  error: '',
  name: '',
  payment: null,
  orderNumber: '',
  ticket: null,
  reach: false,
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

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  pizza: 'M12 2C7 2 3.2 4 1.5 6.3L12 22 22.5 6.3C20.8 4 17 2 12 2Zm-3 6a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm5 4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM12 4c3.4 0 6.4 1.1 8 2.6l-.9 1.3C17.6 6.7 15 6 12 6s-5.6.7-7.1 1.9L4 6.6C5.6 5.1 8.6 4 12 4Z',
  drink: 'M7 2h10l-.4 3H20v2h-1.6l-1.6 13.2A2 2 0 0 1 14.8 22H9.2a2 2 0 0 1-2-1.8L5.6 7H4V5h3.4L7 2Zm.6 5 .4 3h8l.4-3H7.6Z',
  tray: 'M4 18h16v2H4v-2Zm8-14a8 8 0 0 1 8 8v4H4v-4a8 8 0 0 1 8-8Zm-1-2h2v2h-2V2Z',
  bag: 'M6 7V6a6 6 0 0 1 12 0v1h3l-1.5 15h-15L3 7h3Zm2 0h8V6a4 4 0 0 0-8 0v1Z',
  card: 'M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6Zm2 2v2h16V8H4Zm0 5v5h16v-5H4Zm2 2h5v2H6v-2Z',
  cash: 'M3 6h18v12H3V6Zm2 2v8h14V8H5Zm7 1.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM1 20h22v2H1v-2Z',
  check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z',
  access: 'M12 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-1 5h2v5h4.5l2.8 6.4-1.8.8-2.3-5.2H11V7Zm-2 3.3v2.2A4.5 4.5 0 1 0 15 18.6l1.3 1.7A6.5 6.5 0 1 1 9 10.3Z',
  back: 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20v-2Z',
  close: 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4Z',
  wave: 'M5 9a7 7 0 0 1 0 6M8.5 7a10.5 10.5 0 0 1 0 10M12 5a14 14 0 0 1 0 14',
};
function icon(name, cls = 'icon') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[name]);
  if (name === 'wave') {
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
  }
  svg.append(path);
  return svg;
}

const cartItems = () => state.cart?.itemsV2?.items ?? [];
const cartCount = () => state.cart?.total_quantity || 0;
const cartTotal = () => state.cart?.prices?.grand_total;
const totalText = () => money(cartTotal()?.value || 0, cartTotal()?.currency || 'USD');
const qtyInCart = (sku) => cartItems().filter((i) => i.product.sku === sku).reduce((s, i) => s + i.quantity, 0);
const plain = (html) => String(html || '').replace(/<[^>]+>/g, '').trim();

function scrollTop() {
  if (isFramed()) scroller?.scrollTo(0, 0);
  else window.scrollTo(0, 0);
}

function go(screen) {
  state.screen = screen;
  state.error = '';
  render();
  scrollTop();
}

function reset() {
  state.cartId = null;
  state.cart = null;
  state.mode = null;
  state.builder = null;
  state.name = '';
  state.payment = null;
  state.orderNumber = '';
  state.ticket = null;
  state.reviewRecs = null;
  state.busy = false;
  state.category = CATEGORIES[0].id;
  closeOverlay();
  go('attract');
}

async function ensureCart() {
  if (!state.cartId) state.cartId = await createCart();
  return state.cartId;
}

async function loadCategory(id) {
  if (state.products[id]) return;
  const list = await categoryProducts(id);
  // products with a badge first, sold-out products last (stable sort keeps the Commerce order)
  const rank = (p) => (p.inStock === false ? 2 : (badgeOf(p) ? 0 : 1));
  state.products[id] = [...list].sort((a, b) => rank(a) - rank(b));
  list.forEach((p) => { state.images[p.sku] = imageOf(p); });
}

/* ---------- overlays (modals inside the kiosk screen) ---------- */

let overlay;
function closeOverlay() {
  overlay?.remove();
  overlay = null;
}
function openOverlay(content, className = '') {
  closeOverlay();
  overlay = h('div', { class: `overlay ${className}` }, h('div', { class: 'overlay__panel' }, content));
  screenRoot.append(overlay);
  return overlay;
}

function toast(text) {
  const node = h('div', { class: 'toast' }, icon('check', 'toast__icon'), text);
  screenRoot.append(node);
  setTimeout(() => node.remove(), 1800);
}

/** Product photo flies to the order bar */
function flyToBar(fromImg) {
  const bar = screenRoot.querySelector('.orderbar__count');
  if (!fromImg || !bar || !fromImg.animate) return;
  const rootBox = screenRoot.getBoundingClientRect();
  const scale = isFramed() ? rootBox.width / SCREEN_W : 1;
  const a = fromImg.getBoundingClientRect();
  const b = bar.getBoundingClientRect();
  const ghost = fromImg.cloneNode();
  ghost.className = 'fly';
  const left = (a.left - rootBox.left) / scale;
  const top = (a.top - rootBox.top) / scale;
  Object.assign(ghost.style, {
    left: `${left}px`, top: `${top}px`, width: `${a.width / scale}px`, height: `${a.height / scale}px`,
  });
  screenRoot.append(ghost);
  const dx = (b.left - a.left + b.width / 2 - a.width / 2) / scale;
  const dy = (b.top - a.top + b.height / 2 - a.height / 2) / scale;
  ghost.animate([
    { transform: 'translate(0, 0) scale(1)', opacity: 1 },
    { transform: `translate(${dx}px, ${dy}px) scale(0.12)`, opacity: 0.6 },
  ], { duration: 650, easing: 'cubic-bezier(.5,-0.3,.7,1)' }).finished.then(() => ghost.remove(), () => ghost.remove());
}

/* ---------- idle: "¿Sigues ahí?" then back to the attract screen ---------- */

let idleTimer;
let countdownTimer;
function showIdle() {
  if (['attract', 'done'].includes(state.screen)) return;
  let left = IDLE_COUNTDOWN;
  const counter = h('span', { class: 'idle__count' }, left);
  openOverlay(h('div', { class: 'idle' },
    h('p', { class: 'idle__ring' }, counter),
    h('h2', { class: 'overlay__title' }, '¿Sigues ahí?'),
    h('p', { class: 'overlay__text' }, 'Tu pedido se cancelará si no tocas la pantalla.'),
    h('button', { class: 'btn btn--primary btn--xl', onclick: () => { clearInterval(countdownTimer); closeOverlay(); armIdle(); } }, 'Sí, sigo aquí')), 'overlay--center');
  clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    left -= 1;
    counter.textContent = left;
    if (left <= 0) {
      clearInterval(countdownTimer);
      reset();
    }
  }, 1000);
}
function armIdle() {
  clearTimeout(idleTimer);
  if (['attract', 'done'].includes(state.screen)) return;
  idleTimer = setTimeout(showIdle, IDLE_MS);
}
['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, () => {
  if (!overlay?.classList.contains('overlay--center') || !overlay.querySelector('.idle')) armIdle();
}, { passive: true }));

/* ---------- accessibility: "modo accesible" brings the UI down to reach height ---------- */

function setReach(on) {
  state.reach = on;
  document.documentElement.classList.toggle('is-reach', on);
  render();
}
function reachButton() {
  return h('button', {
    class: `reach ${state.reach ? 'is-on' : ''}`,
    'aria-pressed': state.reach ? 'true' : 'false',
    'aria-label': 'Modo accesible',
    onclick: () => setReach(!state.reach),
  }, icon('access'));
}

/* ---------- cart actions ---------- */

async function quickAdd(product, imgNode) {
  if (state.busy) return;
  state.busy = true;
  try {
    const id = await ensureCart();
    flyToBar(imgNode);
    state.cart = await addToCart(id, { sku: product.sku, quantity: 1 });
    toast(`${product.name} agregado`);
  } catch (e) {
    toast(`No se pudo agregar: ${e.message}`);
  } finally {
    state.busy = false;
    render();
  }
}

async function changeQty(item, quantity) {
  try {
    state.cart = await updateQuantity(state.cartId, item.uid, quantity);
  } catch (e) {
    state.error = e.message;
  }
  render();
}

/* ---------- screens: attract + mode ---------- */

let slideTimer;
function attract() {
  const pizzas = (state.products.pizzas ?? []).filter((p) => p.inStock !== false && imageOf(p));
  const slides = h('div', { class: 'attract__slides' }, pizzas.slice(0, 6).map((p, i) => h('figure', { class: `attract__slide ${i === 0 ? 'is-on' : ''}` },
    h('img', { src: imageOf(p), alt: '' }),
    h('figcaption', {}, p.name))));
  clearInterval(slideTimer);
  slideTimer = setInterval(() => {
    const all = [...slides.children];
    if (all.length < 2 || state.screen !== 'attract') return;
    const on = all.findIndex((s) => s.classList.contains('is-on'));
    all[on]?.classList.remove('is-on');
    all[(on + 1) % all.length].classList.add('is-on');
  }, 3500);
  return h('main', { class: 'attract', onclick: () => go('mode') },
    slides,
    h('div', { class: 'attract__content' },
      h('img', { class: 'attract__logo', src: '/logo.svg', alt: "Papa John's" }),
      h('h1', { class: 'attract__title' }, 'Pide aquí', h('br'), 'y retira en mesón'),
      h('p', { class: 'attract__store' }, state.store?.name || "Papa John's"),
      h('p', { class: 'attract__cta' }, h('span', { class: 'attract__hand' }), 'Toca la pantalla para comenzar')));
}

function modeScreen() {
  return h('main', { class: 'mode' },
    h('img', { class: 'mode__logo', src: '/logo.svg', alt: "Papa John's" }),
    h('h1', { class: 'screen-title' }, '¿Dónde vas a comer?'),
    h('div', { class: 'mode__options' }, Object.entries(MODES).map(([id, m]) => h('button', {
      class: 'bigtile',
      onclick: () => {
        state.mode = id;
        go('menu');
      },
    }, icon(m.icon, 'bigtile__icon'), h('span', { class: 'bigtile__label' }, m.label)))),
    h('button', { class: 'btn btn--ghost', onclick: reset }, 'Volver'),
    reachButton());
}

/* ---------- menu ---------- */

function topbar(extra) {
  return h('header', { class: 'top' },
    h('img', { class: 'top__logo', src: '/logo.svg', alt: "Papa John's" }),
    h('div', { class: 'top__chips' },
      h('span', { class: 'chip' }, `Retiro en ${state.store?.name?.replace(/^Papa John's\s*/i, '') || 'local'}`),
      state.mode ? h('button', { class: 'chip chip--action', onclick: () => go('mode') }, MODES[state.mode].label) : null),
    extra || h('button', { class: 'btn btn--ghost btn--sm', onclick: confirmCancel }, 'Cancelar'));
}

function confirmCancel() {
  if (!cartCount()) {
    reset();
    return;
  }
  openOverlay(h('div', { class: 'confirm' },
    h('h2', { class: 'overlay__title' }, '¿Cancelar tu pedido?'),
    h('p', { class: 'overlay__text' }, 'Se borrarán los productos que agregaste.'),
    h('div', { class: 'overlay__actions' },
      h('button', { class: 'btn btn--outline btn--xl', onclick: closeOverlay }, 'Seguir pidiendo'),
      h('button', { class: 'btn btn--primary btn--xl', onclick: reset }, 'Sí, cancelar'))), 'overlay--center');
}

function productTile(p) {
  const price = priceOf(p);
  const badge = badgeOf(p);
  const out = p.inStock === false;
  const bundle = isBundle(p);
  const img = imageOf(p) ? h('img', { src: imageOf(p), alt: '', loading: 'lazy' }) : null;
  const qty = qtyInCart(p.sku);
  const open = () => (bundle ? openBuilder(p) : quickAdd(p, img));
  return h('div', { class: `tile ${out ? 'is-out' : ''}` },
    h('button', { class: 'tile__media', disabled: out, onclick: open, 'aria-label': p.name },
      img,
      badge && !out ? h('span', { class: `badge badge--${badge.tone}` }, badge.text) : null,
      out ? h('span', { class: 'tile__soldout' }, 'Agotado') : null,
      qty ? h('span', { class: 'tile__qty' }, qty) : null),
    h('div', { class: 'tile__body' },
      h('h3', { class: 'tile__name' }, p.name),
      plain(p.shortDescription) ? h('p', { class: 'tile__desc' }, plain(p.shortDescription)) : null,
      h('div', { class: 'tile__foot' },
        h('span', { class: 'tile__price' }, price ? `${bundle ? 'Desde ' : ''}${money(price.value, price.currency)}` : ''),
        out ? null : h('button', {
          class: `tile__add ${bundle ? 'tile__add--build' : ''}`,
          'aria-label': bundle ? `Armar ${p.name}` : `Agregar ${p.name}`,
          onclick: open,
        }, bundle ? 'Armar' : '+'))));
}

function orderBar() {
  const items = cartItems();
  return h('footer', { class: `orderbar ${items.length ? '' : 'is-empty'}` },
    reachButton(),
    h('button', { class: 'orderbar__summary', disabled: !items.length, onclick: () => go('review') },
      h('span', { class: 'orderbar__count' }, cartCount()),
      h('span', { class: 'orderbar__text' },
        h('strong', {}, 'Mi pedido'),
        h('span', {}, items.length ? `${totalText()} · ver detalle` : 'Toca un producto para agregarlo')),
      h('span', { class: 'orderbar__thumbs' }, items.slice(0, 4).map((i) => (state.images[i.product.sku]
        ? h('img', { src: state.images[i.product.sku], alt: '' }) : null)))),
    h('button', { class: 'btn btn--lime btn--pay', disabled: !items.length, onclick: () => go('review') }, 'Pagar'));
}

function menu() {
  const list = state.products[state.category];
  const cat = CATEGORIES.find((c) => c.id === state.category);
  return h('main', { class: 'menu' },
    topbar(),
    h('div', { class: 'menu__layout' },
      h('nav', { class: 'rail', 'aria-label': 'Categorías' }, CATEGORIES.map((c) => h('button', {
        class: `rail__item ${c.id === state.category ? 'is-active' : ''}`,
        onclick: async () => {
          state.category = c.id;
          render();
          scrollTop();
          await loadCategory(c.id).catch((e) => { state.error = e.message; });
          render();
        },
      }, icon(c.icon, 'rail__icon'), h('span', {}, c.label)))),
      h('section', { class: 'menu__content' },
        state.category === 'pizzas' ? h('div', { class: 'promo' },
          h('strong', {}, 'Arma tu pizza a tu gusto'),
          h('span', {}, 'Elige tamaño, masa e ingredientes en 3 pasos')) : null,
        h('h2', { class: 'menu__title' }, cat.label, list ? h('span', {}, `${list.filter((p) => p.inStock !== false).length} disponibles`) : null),
        list ? h('div', { class: 'tiles' }, list.map(productTile)) : h('p', { class: 'loading' }, 'Cargando el menú…'),
        state.error ? h('p', { class: 'error' }, state.error) : null)),
    orderBar());
}

/* ---------- pizza builder: one step per screen ---------- */

function openBuilder(product) {
  const model = toModel(product);
  const selection = initialSelection(model);
  const visible = groups(model);
  const steps = [
    ...visible.filter((g) => g.required).map((g) => ({ kind: 'single', title: g.name, groups: [g] })),
  ];
  const extras = visible.filter((g) => !g.required);
  if (extras.length) steps.push({ kind: 'multi', title: 'Ingredientes', groups: extras });
  steps.push({ kind: 'summary', title: 'Listo' });
  state.builder = {
    product, model, selection, steps, step: 0, quantity: 1, bump: false,
  };
  go('builder');
}

function builderPricing(b) {
  const baseCost = b.model.filter((o) => o.hidden).reduce((sum, o) => sum + o.values
    .filter((v) => b.selection.get(o.id).has(v.id))
    .reduce((s, v) => s + v.price * b.selection.get(o.id).get(v.id), 0), 0);
  const absolute = (o) => o.required && !o.multi && o.values.every((v) => v.price > 0);
  const sizeOption = b.model.find((o) => !o.hidden && absolute(o));
  return { baseCost, absolute, sizeOption };
}

function chosenText(b, option) {
  const chosen = b.selection.get(option.id);
  return option.values.filter((v) => chosen.has(v.id)).map((v) => v.title);
}

function builder() {
  const b = state.builder;
  const { product, model, selection } = b;
  const currency = priceOf(product)?.currency || 'USD';
  const step = b.steps[b.step];
  const { baseCost, absolute, sizeOption } = builderPricing(b);
  const unit = total(model, selection);

  function choose(o, v, multiple) {
    const chosen = selection.get(o.id);
    if (!multiple) {
      chosen.clear();
      chosen.set(v.id, v.quantity);
    } else if (chosen.has(v.id)) {
      chosen.delete(v.id);
    } else {
      if (!o.multi) chosen.clear();
      chosen.set(v.id, v.quantity);
    }
    b.bump = true;
    render();
    b.bump = false;
    // the shopper moves on with "Siguiente" (no auto-advance)
  }

  function choiceTile(o, v, multiple, sizeIndex, sizeCount) {
    const checked = selection.get(o.id).has(v.id);
    let price = v.price > 0 ? `+${money(v.price, currency)}` : 'Incluido';
    if (absolute(o)) price = money(v.price + (o === sizeOption ? baseCost : 0), currency);
    const sizeDot = o === sizeOption
      ? h('span', { class: 'choice-tile__size', style: `--s:${0.55 + (0.45 * (sizeIndex + 1)) / sizeCount}` }) : null;
    return h('button', {
      class: `choice-tile ${checked ? 'is-checked' : ''} ${v.inStock ? '' : 'is-out'} ${multiple ? 'choice-tile--multi' : ''}`,
      disabled: !v.inStock,
      'aria-pressed': checked ? 'true' : 'false',
      onclick: () => choose(o, v, multiple),
    },
    sizeDot,
    h('span', { class: 'choice-tile__label' }, v.title),
    h('span', { class: 'choice-tile__price' }, v.inStock ? price : 'Agotado'),
    h('span', { class: 'choice-tile__check' }, icon('check')));
  }

  const missing = missingRequired(model, selection);
  let body;
  if (step.kind === 'summary') {
    const lines = model.filter((o) => !o.hidden).map((o) => ({ title: o.group === o.title ? o.title : o.group, values: chosenText(b, o) }))
      .filter((l) => l.values.length)
      .reduce((acc, l) => {
        const last = acc.find((x) => x.title === l.title);
        if (last) last.values.push(...l.values);
        else acc.push(l);
        return acc;
      }, []);
    body = h('div', { class: 'summary' },
      h('ul', { class: 'summary__list' }, lines.map((l) => h('li', {},
        h('span', {}, l.title),
        h('strong', {}, l.values.join(', '))))),
      h('div', { class: 'summary__qty' },
        h('span', {}, '¿Cuántas?'),
        h('div', { class: 'stepper stepper--xl' },
          h('button', { class: 'stepper__btn', 'aria-label': 'Quitar una', disabled: b.quantity <= 1, onclick: () => { b.quantity -= 1; render(); } }, '−'),
          h('span', { class: 'stepper__value' }, b.quantity),
          h('button', { class: 'stepper__btn', 'aria-label': 'Agregar una', onclick: () => { b.quantity += 1; render(); } }, '+'))));
  } else {
    body = h('div', { class: 'choices' }, step.groups.map((g) => h('section', { class: 'choices__group' },
      step.kind === 'multi' ? h('h3', { class: 'choices__title' }, g.name) : null,
      h('div', { class: `choices__grid ${step.kind === 'multi' ? 'choices__grid--3' : ''}` },
        g.options.flatMap((o) => o.values.map((v, i) => choiceTile(o, v, step.kind === 'multi' || o.multi || !o.required, i, o.values.length)))))));
  }

  const out = soldOut(product, model) || product.inStock === false;
  const isLast = b.step === b.steps.length - 1;
  const stepMissing = step.kind === 'single' && step.groups.some((g) => g.options.some((o) => !selection.get(o.id).size));

  async function addPizza() {
    state.busy = true;
    render();
    try {
      const id = await ensureCart();
      state.cart = await addToCart(id, { sku: product.sku, quantity: b.quantity, selected_options: cartOptionUids(selection) });
      state.busy = false;
      state.builder = null;
      go('menu');
      toast(`${product.name} agregada`);
      // the chosen options' Cross-Sells first (e.g. size Familiar: a 1.5 L drink)
      const chosen = model.filter((o) => !o.hidden).flatMap((o) => o.values
        .filter((v) => v.sku && selection.get(o.id).has(v.id)).map((v) => v.sku));
      offerDrink(product.sku, chosen);
    } catch (e) {
      state.busy = false;
      state.error = e.message;
      render();
    }
  }

  return h('main', { class: 'builder' },
    h('header', { class: 'builder__head' },
      h('button', { class: 'iconbtn', 'aria-label': 'Volver al menú', onclick: () => { state.builder = null; go('menu'); } }, icon('close')),
      h('div', { class: `builder__pizza ${b.bump ? 'is-bump' : ''}` }, imageOf(product) ? h('img', { src: imageOf(product), alt: '' }) : null),
      h('div', { class: 'builder__info' },
        h('h1', { class: 'builder__name' }, product.name),
        h('p', { class: 'builder__price' }, missing
          ? `Desde ${money(priceOf(product)?.value || 0, currency)}` : money(unit * b.quantity, currency)))),
    h('ol', { class: 'progress' }, b.steps.map((s, i) => h('li', {
      class: `progress__step ${i === b.step ? 'is-current' : ''} ${i < b.step ? 'is-done' : ''}`,
    }, h('button', {
      disabled: i > b.step && b.steps.slice(0, i).some((x) => x.kind === 'single' && x.groups.some((g) => g.options.some((o) => !selection.get(o.id).size))),
      onclick: () => { b.step = i; render(); scrollTop(); },
    }, h('span', { class: 'progress__num' }, i < b.step ? icon('check') : i + 1), h('span', {}, s.title))))),
    h('h2', { class: 'screen-title screen-title--left' }, {
      single: `Elige ${step.title.toLowerCase()}`,
      multi: 'Agrega ingredientes',
      summary: 'Revisa tu pizza',
    }[step.kind]),
    step.kind === 'multi' ? h('p', { class: 'screen-sub' }, 'Opcional. Toca para agregar o quitar.') : null,
    body,
    state.error ? h('p', { class: 'error' }, state.error) : null,
    h('footer', { class: 'builder__foot' },
      reachButton(),
      h('button', {
        class: 'btn btn--outline btn--xl',
        onclick: () => {
          if (b.step === 0) { state.builder = null; go('menu'); } else { b.step -= 1; render(); scrollTop(); }
        },
      }, b.step === 0 ? 'Menú' : 'Atrás'),
      isLast
        ? h('button', { class: 'btn btn--primary btn--xl btn--grow', disabled: out || !!missing || state.busy, onclick: addPizza },
          h('span', {}, out ? 'Agotada' : (state.busy ? 'Agregando…' : 'Agregar al pedido')),
          !out ? h('span', {}, money(unit * b.quantity, currency)) : null)
        : h('button', {
          class: 'btn btn--primary btn--xl btn--grow',
          disabled: stepMissing,
          onclick: () => { b.step += 1; render(); scrollTop(); },
        }, h('span', {}, stepMissing ? `Elige ${step.title.toLowerCase()}` : (step.kind === 'multi' ? 'Continuar' : 'Siguiente')))));
}

/* ---------- suggestions: after a pizza, and at review ---------- */

// Commerce Cross-Sells of a product and of its option products, one request per SKU
const linkCache = new Map();
function linksFor(sku) {
  if (!linkCache.has(sku)) {
    linkCache.set(sku, crossSells(sku).catch(() => {
      linkCache.delete(sku);
      return { products: [], options: [] };
    }));
  }
  return linkCache.get(sku);
}

/**
 * entries: [{ sku, chosen }] (chosen: option product SKUs, e.g. "TAM-FAM", or value titles,
 * e.g. "Familiar"). Their options' Cross-Sells first, then the products', else Bebidas.
 */
async function suggestionsFor(entries) {
  const all = await Promise.all(entries.map(async ({ sku, chosen = [] }) => {
    const links = await linksFor(sku);
    const wanted = chosen.map((c) => String(c).trim().toLowerCase());
    return {
      byOption: wanted.flatMap((c) => links.options
        .filter((v) => v.sku?.toLowerCase() === c || v.title === c).flatMap((v) => v.products)),
      own: links.products,
    };
  }));
  let list = [...all.flatMap((x) => x.byOption), ...all.flatMap((x) => x.own)];
  if (!list.length) {
    try { await loadCategory('bebidas'); } catch (e) { /* no fallback */ }
    list = state.products.bebidas ?? [];
  }
  const seen = new Set();
  const out = list.filter((p) => p.inStock !== false && !seen.has(p.sku) && seen.add(p.sku));
  out.forEach((p) => { if (!state.images[p.sku]) state.images[p.sku] = imageOf(p); });
  return out;
}

/** A suggestion card: each tap adds one (the window stays open), with the quantity in the cart. */
function suggestionCard(p, className = 'upsell__item') {
  const badge = h('span', { class: 'upsell__qty' });
  const card = h('button', {
    class: className,
    onclick: async () => {
      card.classList.add('is-busy');
      await quickAdd(p, null);
      card.classList.remove('is-busy');
      sync();
    },
  },
  imageOf(p) ? h('img', { src: imageOf(p), alt: '' }) : h('span', { class: 'upsell__noimg' }),
  badge,
  h('span', { class: 'upsell__name' }, p.name),
  h('strong', {}, priceOf(p) ? `+${money(priceOf(p).value, priceOf(p).currency)}` : ''));
  function sync() {
    const qty = qtyInCart(p.sku);
    badge.textContent = qty ? `${qty} en tu pedido` : '';
    card.classList.toggle('is-added', qty > 0);
  }
  sync();
  return card;
}

async function offerDrink(sku, chosen = []) {
  const all = await suggestionsFor([{ sku, chosen }]);
  const inCart = new Set(cartItems().map((i) => i.product.sku));
  const hasDrink = all.some((p) => inCart.has(p.sku));
  const drinks = all.filter((p) => !inCart.has(p.sku)).slice(0, 6);
  if (hasDrink || !drinks.length || state.screen !== 'menu') return;
  const done = h('button', { class: 'btn btn--outline btn--xl btn--wide', onclick: closeOverlay }, 'No, gracias');
  const grid = h('div', { class: 'upsell__grid' }, drinks.map((p) => suggestionCard(p)));
  // after the first add the button becomes "Listo" (the shopper may add several)
  grid.addEventListener('click', () => setTimeout(() => {
    if (drinks.some((p) => qtyInCart(p.sku))) {
      done.textContent = 'Listo';
      done.className = 'btn btn--primary btn--xl btn--wide';
    }
  }, 1200));
  openOverlay(h('div', { class: 'upsell' },
    h('h2', { class: 'overlay__title' }, '¿La acompañas con una bebida?'),
    h('p', { class: 'overlay__text' }, 'Toca para agregar. Puedes elegir varias.'),
    grid,
    done), 'overlay--sheet');
}

/* "Agrégale más sabor" at review: Cross-Sells of the pizzas' chosen options (e.g. the size),
   then of the products in the cart (fallback: Bebidas) */
function cartEntries() {
  return [...cartItems()].reverse().map((i) => ({
    sku: i.product.sku,
    chosen: (i.bundle_options ?? []).filter((o) => !/^base\b/i.test(o.label))
      .flatMap((o) => (o.values ?? []).map((v) => v.label)),
  }));
}

function reviewSuggestions() {
  const entries = cartEntries();
  const key = JSON.stringify(entries);
  if (!entries.length) return null;
  if (state.reviewRecs?.key !== key) {
    state.reviewRecs = { key, list: state.reviewRecs?.list ?? [] };
    suggestionsFor(entries).then((list) => {
      if (state.reviewRecs?.key !== key) return;
      state.reviewRecs.list = list.slice(0, 8);
      if (state.screen === 'review') render();
    });
  }
  const { list } = state.reviewRecs;
  if (!list.length) return null;
  return h('section', { class: 'recs' },
    h('h2', { class: 'recs__title' }, 'Agrégale más sabor'),
    h('div', { class: 'recs__row' }, list.map((p) => suggestionCard(p, 'upsell__item recs__item'))));
}

/* ---------- discount coupon (Commerce Cart Price Rules, e.g. BIENVENIDA10) ---------- */

const discounts = () => state.cart?.prices?.discounts ?? [];
const appliedCoupon = () => state.cart?.applied_coupons?.[0]?.code || '';
const discountLabel = (d) => (d.label && d.label === appliedCoupon() ? `Cupón ${d.label}` : d.label || 'Descuento');

function totalsBlock() {
  const sub = state.cart?.prices?.subtotal_excluding_tax;
  return h('div', { class: 'totals' },
    discounts().length && sub ? h('p', { class: 'totals__row' }, h('span', {}, 'Subtotal'), h('span', {}, money(sub.value, sub.currency))) : null,
    discounts().map((d) => h('p', { class: 'totals__row totals__row--discount' }, h('span', {}, discountLabel(d)), h('span', {}, `−${money(d.amount.value, d.amount.currency)}`))),
    h('p', { class: 'totals__row totals__row--total' }, h('span', {}, 'Total'), h('strong', {}, totalText())));
}

function couponRow() {
  const code = appliedCoupon();
  if (code) {
    return h('div', { class: 'coupon is-applied' },
      icon('check', 'coupon__icon'),
      h('span', { class: 'coupon__text' }, h('strong', {}, code), ' aplicado'),
      h('button', {
        class: 'btn btn--ghost btn--sm',
        disabled: state.busy,
        onclick: async () => {
          state.busy = true;
          try { state.cart = await removeCoupon(state.cartId); } catch (e) { state.error = e.message; }
          state.busy = false;
          render();
        },
      }, 'Quitar'));
  }
  return h('button', { class: 'coupon', onclick: openCoupon },
    h('span', { class: 'coupon__tag' }, '%'),
    h('span', { class: 'coupon__text' }, '¿Tienes un cupón de descuento?'),
    h('span', { class: 'coupon__cta' }, 'Ingresar'));
}

function openCoupon() {
  let code = '';
  // a real field: the on-screen keyboard types into it, and on a computer (demo) the physical
  // keyboard and paste work too; inputmode=none keeps a tablet's own keyboard closed
  const box = h('input', {
    class: 'namebox namebox--code namebox--input',
    placeholder: 'CÓDIGO',
    autocomplete: 'off',
    autocapitalize: 'characters',
    spellcheck: 'false',
    inputmode: 'none',
    maxlength: '24',
    'aria-label': 'Código del cupón',
  });
  const error = h('p', { class: 'coupon__error', hidden: true });
  const apply = h('button', { class: 'btn btn--primary btn--xl btn--grow', disabled: true }, h('span', {}, 'Aplicar'));
  const show = () => {
    box.value = code;
    apply.disabled = !code;
    error.hidden = true;
  };
  const type = (k) => {
    if (k === 'del') code = code.slice(0, -1);
    else if (code.length < 24) code += k;
    show();
    box.focus();
  };
  box.addEventListener('input', () => {
    code = box.value.toUpperCase().replace(/\s+/g, '').slice(0, 24);
    show();
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && code) apply.click();
  });
  apply.addEventListener('click', async () => {
    apply.disabled = true;
    apply.firstChild.textContent = 'Aplicando…';
    try {
      state.cart = await applyCoupon(await ensureCart(), code);
      closeOverlay();
      toast(`Cupón ${code} aplicado`);
      render();
    } catch (e) {
      const lookalike = /\d/.test(code) && /[OI]/.test(code)
        ? ' ¿Escribiste la letra O o I en vez del número 0 o 1?' : '';
      error.textContent = `«${code}»: ${e.message}${lookalike}`;
      error.hidden = false;
      apply.firstChild.textContent = 'Aplicar';
      apply.disabled = false;
    }
  });
  openOverlay(h('div', { class: 'couponpad' },
    h('h2', { class: 'overlay__title' }, 'Ingresa tu cupón'),
    h('p', { class: 'overlay__text' }, 'El descuento se aplica al total de tu pedido.'),
    box,
    error,
    keyboard(['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'], type, { space: false }),
    h('div', { class: 'stickyfoot__actions couponpad__actions' },
      h('button', { class: 'btn btn--outline btn--xl', onclick: closeOverlay }, 'Cancelar'),
      apply)), 'overlay--sheet');
  setTimeout(() => box.focus(), 50);
}

/* ---------- review ---------- */

function review() {
  const items = cartItems();
  return h('main', { class: 'review' },
    topbar(h('button', { class: 'btn btn--ghost btn--sm', onclick: () => go('menu') }, 'Menú')),
    h('h1', { class: 'screen-title screen-title--left' }, 'Revisa tu pedido'),
    h('p', { class: 'screen-sub' }, `${MODES[state.mode]?.label || 'Para llevar'} · retiro en mesón`),
    items.length ? h('ul', { class: 'lines' }, items.map((item) => h('li', { class: 'line' },
      state.images[item.product.sku] ? h('img', { class: 'line__img', src: state.images[item.product.sku], alt: '' }) : h('span', { class: 'line__img' }),
      h('div', { class: 'line__info' },
        h('strong', { class: 'line__name' }, item.product.name),
        h('ul', { class: 'line__options' }, (item.bundle_options ?? [])
          .filter((o) => !/^base\b/i.test(o.label))
          .map((o) => h('li', {}, `${o.label}: ${o.values.map((v) => (v.quantity > 1 ? `${v.label} x${v.quantity}` : v.label)).join(', ')}`))),
        h('div', { class: 'line__row' },
          h('div', { class: 'stepper stepper--xl' },
            h('button', { class: 'stepper__btn', 'aria-label': item.quantity > 1 ? 'Quitar uno' : 'Eliminar', onclick: () => changeQty(item, item.quantity - 1) }, item.quantity > 1 ? '−' : icon('close')),
            h('span', { class: 'stepper__value' }, item.quantity),
            h('button', { class: 'stepper__btn', 'aria-label': 'Agregar uno', onclick: () => changeQty(item, item.quantity + 1) }, '+')),
          h('strong', { class: 'line__price' }, money(item.prices.row_total.value, item.prices.row_total.currency)))))))
      : h('p', { class: 'empty' }, 'Tu pedido está vacío.'),
    items.length ? reviewSuggestions() : null,
    items.length ? couponRow() : null,
    state.error ? h('p', { class: 'error' }, state.error) : null,
    h('footer', { class: 'stickyfoot' },
      totalsBlock(),
      h('div', { class: 'stickyfoot__actions' },
        reachButton(),
        h('button', { class: 'btn btn--outline btn--xl', onclick: () => go('menu') }, 'Seguir pidiendo'),
        h('button', { class: 'btn btn--primary btn--xl btn--grow', disabled: !items.length, onclick: () => go('name') }, h('span', {}, 'Continuar')))));
}

/* ---------- name with an on-screen keyboard ---------- */

const KEYS = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];

/** On-screen keyboard: rows of keys, plus space (optional) and delete. */
function keyboard(rows, onKey, { space = true } = {}) {
  return h('div', { class: 'keyboard' },
    rows.map((row) => h('div', { class: 'keyboard__row' }, [...row].map((k) => h('button', { class: `key ${/\d/.test(k) ? 'key--digit' : ''}`, onclick: () => onKey(k) }, k)))),
    h('div', { class: 'keyboard__row' },
      space ? h('button', { class: 'key key--wide', onclick: () => onKey(' ') }, 'Espacio') : null,
      h('button', { class: 'key key--del', 'aria-label': 'Borrar', onclick: () => onKey('del') }, icon('back'))));
}

function nameScreen() {
  // a real field (physical keyboard and paste work too); the on-screen keyboard types into it
  const display = h('input', {
    class: 'namebox namebox--input',
    value: state.name,
    placeholder: 'Tu nombre',
    autocomplete: 'off',
    inputmode: 'none',
    maxlength: '18',
    'aria-label': 'Tu nombre',
  });
  let continueBtn;
  display.addEventListener('input', () => {
    state.name = display.value.slice(0, 18);
    if (continueBtn) continueBtn.disabled = !state.name.trim();
  });
  display.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && state.name.trim()) go('pay');
  });
  const type = (k) => {
    if (k === 'del') state.name = state.name.slice(0, -1);
    else if (state.name.length < 18) state.name += state.name && !state.name.endsWith(' ') ? k.toLowerCase() : k;
    display.value = state.name;
    continueBtn.disabled = !state.name.trim();
    display.focus();
  };
  setTimeout(() => {
    display.focus();
    display.setSelectionRange(display.value.length, display.value.length);
  }, 50);
  return h('main', { class: 'name' },
    topbar(h('button', { class: 'btn btn--ghost btn--sm', onclick: () => go('review') }, 'Atrás')),
    h('h1', { class: 'screen-title' }, '¿A nombre de quién?'),
    h('p', { class: 'screen-sub screen-sub--center' }, 'Te llamaremos por tu nombre cuando tu pedido esté listo.'),
    display,
    keyboard(KEYS, type),
    h('footer', { class: 'stickyfoot' },
      h('div', { class: 'stickyfoot__actions' },
        reachButton(),
        h('button', { class: 'btn btn--outline btn--xl', onclick: () => { state.name = ''; go('pay'); } }, 'Omitir'),
        continueBtn = h('button', { class: 'btn btn--primary btn--xl btn--grow', disabled: !state.name.trim(), onclick: () => go('pay') }, h('span', {}, 'Continuar')))));
}

/* ---------- payment: card on the kiosk terminal (demo) or at the counter ---------- */

async function placeOrder(payment) {
  state.payment = payment;
  state.busy = true;
  state.error = '';
  const items = cartItems().map((i) => ({ name: i.product.name, qty: i.quantity, total: i.prices.row_total }));
  const totalNow = cartTotal();
  try {
    const number = await placePickupOrder(state.cartId, {
      name: state.name.trim() || 'Cliente Totem',
      store: state.store || { id: STORE_ID },
      payment: payment === 'card' ? 'checkmo' : 'cashondelivery',
      mode: MODES[state.mode]?.label,
    });
    state.orderNumber = number;
    state.ticket = {
      items, total: totalNow, discounts: discounts(), payment, mode: state.mode, name: state.name.trim(), at: new Date(),
    };
    state.busy = false;
    closeOverlay();
    go('done');
  } catch (e) {
    state.busy = false;
    closeOverlay();
    state.error = `No pudimos registrar tu pedido (${e.message}). Pide ayuda en el mesón.`;
    render();
  }
}

function cardTerminal() {
  const status = h('p', { class: 'terminal__status' }, 'Acerca, inserta o desliza tu tarjeta');
  const box = h('div', { class: 'terminal' },
    h('div', { class: 'terminal__reader' }, icon('wave', 'terminal__wave'), icon('card', 'terminal__card')),
    h('p', { class: 'terminal__amount' }, totalText()),
    status,
    h('p', { class: 'terminal__hint' }, 'Demo: el pago se aprueba solo'),
    h('button', { class: 'btn btn--outline btn--xl terminal__cancel', onclick: () => { clearTimeout(box.timer); closeOverlay(); } }, 'Cancelar'));
  openOverlay(box, 'overlay--center');
  box.timer = setTimeout(() => {
    box.classList.add('is-approved');
    status.textContent = 'Pago aprobado';
    box.querySelector('.terminal__hint').textContent = 'Enviando tu pedido a la cocina…';
    setTimeout(() => placeOrder('card'), 900);
  }, 2600);
}

function pay() {
  return h('main', { class: 'pay' },
    topbar(h('button', { class: 'btn btn--ghost btn--sm', disabled: state.busy, onclick: () => go('name') }, 'Atrás')),
    h('h1', { class: 'screen-title' }, '¿Cómo quieres pagar?'),
    h('p', { class: 'pay__total' }, h('span', {}, 'Total a pagar'), h('strong', {}, totalText()),
      discounts().length ? h('span', { class: 'pay__saving' }, `Incluye ${discounts().map((d) => `${discountLabel(d)} −${money(d.amount.value, d.amount.currency)}`).join(' · ')}`) : null),
    h('div', { class: 'mode__options' },
      h('button', { class: 'bigtile', disabled: state.busy, onclick: cardTerminal },
        icon('card', 'bigtile__icon'), h('span', { class: 'bigtile__label' }, 'Tarjeta aquí'), h('span', { class: 'bigtile__sub' }, 'Débito o crédito')),
      h('button', { class: 'bigtile', disabled: state.busy, onclick: () => placeOrder('counter') },
        icon('cash', 'bigtile__icon'), h('span', { class: 'bigtile__label' }, 'En el mesón'), h('span', { class: 'bigtile__sub' }, 'Efectivo o tarjeta al retirar'))),
    state.busy ? h('p', { class: 'loading loading--center' }, 'Enviando tu pedido a la cocina…') : null,
    state.error ? h('p', { class: 'error error--center' }, state.error) : null,
    reachButton());
}

/* ---------- ticket ---------- */

let doneTimer;
function done() {
  const t = state.ticket || { items: [], payment: 'counter' };
  let left = 30;
  const counter = h('span', {}, left);
  clearInterval(doneTimer);
  doneTimer = setInterval(() => {
    left -= 1;
    counter.textContent = left;
    if (left <= 0 || state.screen !== 'done') {
      clearInterval(doneTimer);
      if (state.screen === 'done') reset();
    }
  }, 1000);
  return h('main', { class: 'done' },
    h('div', { class: 'ticket' },
      h('img', { class: 'ticket__logo', src: '/logo.svg', alt: "Papa John's" }),
      h('p', { class: 'ticket__label' }, 'Tu número'),
      h('p', { class: 'ticket__number' }, String(state.orderNumber).slice(-3)),
      h('p', { class: 'ticket__ref' }, `Pedido N° ${state.orderNumber}`),
      h('p', { class: 'ticket__meta' }, [t.name, MODES[t.mode]?.label, state.store?.name].filter(Boolean).join(' · ')),
      h('ul', { class: 'ticket__items' }, t.items.map((i) => h('li', {}, h('span', {}, `${i.qty} × ${i.name}`), h('span', {}, money(i.total.value, i.total.currency))))),
      (t.discounts ?? []).map((d) => h('p', { class: 'ticket__discount' }, h('span', {}, discountLabel(d)), h('span', {}, `−${money(d.amount.value, d.amount.currency)}`))),
      h('p', { class: 'ticket__total' }, h('span', {}, 'Total'), h('strong', {}, t.total ? money(t.total.value, t.total.currency) : '')),
      h('p', { class: `ticket__pay ${t.payment === 'card' ? 'is-paid' : ''}` }, t.payment === 'card' ? 'Pagado con tarjeta' : 'Paga en el mesón al retirar')),
    h('p', { class: 'done__text' }, `¡Gracias${t.name ? `, ${t.name.split(' ')[0]}` : ''}! Retira tu pedido cuando veas tu número en la pantalla.`),
    h('button', { class: 'btn btn--lime btn--xl', onclick: reset }, 'Nuevo pedido'),
    h('p', { class: 'done__count' }, 'Volvemos al inicio en ', counter, ' s'));
}

/* ---------- render ---------- */

const SCREENS = {
  attract, mode: modeScreen, menu, builder, review, name: nameScreen, pay, done,
};

function render() {
  app.replaceChildren(SCREENS[state.screen]());
  app.dataset.screen = state.screen;
  armIdle();
  simUpdate(state);
}

/* ---------- start ---------- */

initSimulator({
  restart: reset,
  idle: showIdle,
  reach: () => setReach(!state.reach),
});
render();
kioskStore(STORE_ID).then((store) => { state.store = store; render(); }).catch(() => {});
loadCategory(state.category).then(render).catch((e) => { state.error = e.message; render(); });
loadCategory('bebidas').catch(() => {});
