/*
 * "¿Delivery o retiro?" (Papa John's): a bar at the top of the page and a side panel where the
 * shopper types an address (autocomplete) and sees which pizzeria serves it, or picks a pizzeria
 * for pickup. Data comes from the App Builder app (app-builder/papajohns-stores):
 *   GET {endpoint}/geocode?q=        address suggestions (Chile)
 *   GET {endpoint}/coverage?lat&lng  delivery coverage / &mode=pickup nearest open pizzerias
 * The choice is kept in localStorage and announced with the 'pj:fulfillment' event.
 */
import { getConfigValue } from '@dropins/tools/lib/aem/configs.js';
import { fetchPlaceholders } from '../../commerce.js';
import { loadCSS } from '../../aem.js';

const STORAGE_KEY = 'pj-fulfillment';
const DEFAULT_ENDPOINT = 'https://285361-portoservicoapp-papajohns.adobeio-static.net/api/v1/web/papajohns';
const SANTIAGO = { lat: -33.4372, lng: -70.6506 };

let dialog;

function endpoint() {
  return (getConfigValue('papajohns-stores-endpoint') || DEFAULT_ENDPOINT).replace(/\/$/, '');
}

export function getFulfillment() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;
  } catch (e) {
    return null;
  }
}

function saveFulfillment(value) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  window.dispatchEvent(new CustomEvent('pj:fulfillment', { detail: value }));
}

async function api(path, params) {
  const url = new URL(`${endpoint()}/${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
  return json;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function money(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value || 0);
}

function t(labels, key, fallback) {
  return labels?.Global?.[key] ?? fallback;
}

/* ---------- bar ---------- */

function barText(labels, f) {
  if (f?.mode === 'delivery' && f.store) {
    return {
      icon: 'delivery',
      main: `${t(labels, 'FulfillmentDeliveryTo', 'Delivery a')} ${f.address?.street || f.address?.label}`,
      sub: `${t(labels, 'FulfillmentServedBy', 'Te atiende')} ${f.store.name} · ${f.store.etaMinutes} min`,
    };
  }
  if (f?.mode === 'pickup' && f.store) {
    return {
      icon: 'pickup',
      main: `${t(labels, 'FulfillmentPickupAt', 'Retiro en')} ${f.store.name}`,
      sub: f.store.address,
    };
  }
  return {
    icon: 'pin',
    main: t(labels, 'FulfillmentQuestion', '¿Delivery o retiro?'),
    sub: t(labels, 'FulfillmentChoose', 'Elige tu dirección o la pizzería más cercana'),
  };
}

function renderBar(bar, labels) {
  const { icon, main, sub } = barText(labels, getFulfillment());
  bar.textContent = '';
  const button = el('button', `fulfillment-bar__button fulfillment-bar__button--${icon}`);
  button.type = 'button';
  const text = el('span', 'fulfillment-bar__text');
  text.append(el('strong', 'fulfillment-bar__main', main), el('span', 'fulfillment-bar__sub', sub));
  button.append(el('span', 'fulfillment-bar__icon'), text, el('span', 'fulfillment-bar__change', getFulfillment() ? t(labels, 'FulfillmentChange', 'Cambiar') : t(labels, 'FulfillmentStart', 'Elegir')));
  button.addEventListener('click', () => openFulfillment());
  bar.append(button);
}

/* ---------- panel ---------- */

function storeRow(store, { selected, onSelect, labels }) {
  const row = el('label', 'fulfillment__store');
  const input = el('input');
  input.type = 'radio';
  input.name = 'fulfillment-store';
  input.checked = !!selected;
  input.addEventListener('change', () => onSelect(store));
  const info = el('span', 'fulfillment__store-info');
  info.append(
    el('strong', 'fulfillment__store-name', store.name),
    el('span', 'fulfillment__store-address', [store.address, store.comuna].filter(Boolean).join(' · ')),
    el('span', 'fulfillment__store-meta', `${store.distanceKm} km · ${store.hours || ''}`.trim()),
  );
  row.append(input, el('span', 'fulfillment__radio'), info);
  if (store.open === false) row.append(el('span', 'fulfillment__store-closed', t(labels, 'FulfillmentClosed', 'Cerrada')));
  return row;
}

function buildPanel(labels) {
  dialog = document.createElement('dialog');
  dialog.className = 'fulfillment-dialog';
  dialog.setAttribute('aria-label', t(labels, 'FulfillmentQuestion', '¿Delivery o retiro?'));
  dialog.innerHTML = `
    <div class="fulfillment">
      <button type="button" class="fulfillment__close"></button>
      <h2 class="fulfillment__title"></h2>
      <div class="fulfillment__modes" role="tablist">
        <button type="button" role="tab" class="fulfillment__mode" data-mode="delivery"></button>
        <button type="button" role="tab" class="fulfillment__mode" data-mode="pickup"></button>
      </div>
      <div class="fulfillment__search">
        <label class="fulfillment__label" for="fulfillment-address"></label>
        <input id="fulfillment-address" class="fulfillment__input" type="search" autocomplete="off"
          role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="fulfillment-suggestions">
        <ul id="fulfillment-suggestions" class="fulfillment__suggestions" role="listbox"></ul>
      </div>
      <div class="fulfillment__result" aria-live="polite"></div>
      <div class="fulfillment__footer">
        <button type="button" class="fulfillment__confirm" disabled></button>
      </div>
    </div>`;
  dialog.querySelector('.fulfillment__close').setAttribute('aria-label', t(labels, 'Close', 'Cerrar'));
  dialog.querySelector('.fulfillment__title').textContent = t(labels, 'FulfillmentTitle', '¿Cómo quieres tu pedido?');
  dialog.querySelector('[data-mode="delivery"]').textContent = t(labels, 'FulfillmentDelivery', 'Delivery');
  dialog.querySelector('[data-mode="pickup"]').textContent = t(labels, 'FulfillmentPickup', 'Retiro en local');
  dialog.querySelector('.fulfillment__confirm').textContent = t(labels, 'FulfillmentConfirm', 'Confirmar');
  dialog.querySelector('.fulfillment__close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  return dialog;
}

function setupPanel(labels) {
  const panel = dialog;
  const $input = panel.querySelector('.fulfillment__input');
  const $label = panel.querySelector('.fulfillment__label');
  const $list = panel.querySelector('.fulfillment__suggestions');
  const $result = panel.querySelector('.fulfillment__result');
  const $confirm = panel.querySelector('.fulfillment__confirm');
  const current = getFulfillment();
  const state = {
    mode: current?.mode || 'delivery', address: current?.address || null, store: current?.store || null,
  };
  let timer;
  let request = 0;

  const showMessage = (text, kind = '') => {
    $result.textContent = '';
    $result.append(el('p', `fulfillment__message ${kind}`.trim(), text));
  };

  const refreshConfirm = () => { $confirm.disabled = !state.store; };

  async function showDelivery() {
    if (!state.address) {
      showMessage(t(labels, 'FulfillmentTypeAddress', 'Escribe tu dirección para ver qué pizzería te atiende.'));
      return;
    }
    showMessage(t(labels, 'FulfillmentChecking', 'Buscando tu pizzería…'), 'is-loading');
    const id = ++request;
    try {
      const res = await api('coverage', { lat: state.address.lat, lng: state.address.lng });
      if (id !== request) return;
      $result.textContent = '';
      if (res.covered) {
        state.store = res.store;
        const card = el('div', 'fulfillment__covered');
        card.append(
          el('p', 'fulfillment__covered-title', `${t(labels, 'FulfillmentServedBy', 'Te atiende')} ${res.store.name}`),
          el('p', 'fulfillment__covered-meta', `${res.store.etaMinutes} min · ${t(labels, 'FulfillmentFee', 'Despacho')} ${money(res.store.deliveryFee)} · ${res.store.distanceKm} km`),
        );
        $result.append(card);
      } else {
        state.store = null;
        const card = el('div', 'fulfillment__uncovered');
        card.append(el('p', 'fulfillment__covered-title', t(labels, 'FulfillmentNoCoverage', 'Aún no llegamos a tu zona')));
        const alt = res.alternatives?.[0];
        if (alt) {
          const btn = el('button', 'fulfillment__link', `${t(labels, 'FulfillmentTryPickup', 'Retira en')} ${alt.name} (${alt.distanceKm} km)`);
          btn.type = 'button';
          btn.addEventListener('click', () => { state.mode = 'pickup'; state.store = alt; render(); });
          card.append(btn);
        }
        $result.append(card);
      }
    } catch (e) {
      if (id === request) showMessage(t(labels, 'FulfillmentError', 'No pudimos verificar la cobertura. Intenta de nuevo.'), 'is-error');
    }
    refreshConfirm();
  }

  async function showPickup() {
    showMessage(t(labels, 'FulfillmentLoadingStores', 'Cargando pizzerías…'), 'is-loading');
    const id = ++request;
    try {
      const point = state.address || SANTIAGO;
      const res = await api('coverage', { lat: point.lat, lng: point.lng, mode: 'pickup' });
      if (id !== request) return;
      $result.textContent = '';
      const list = el('div', 'fulfillment__stores');
      (res.stores || []).forEach((s) => {
        list.append(storeRow(s, {
          labels,
          selected: state.store?.id === s.id,
          onSelect: (store) => { state.store = store; refreshConfirm(); },
        }));
      });
      const stillListed = (res.stores || []).some((s) => s.id === state.store?.id);
      if (!stillListed) state.store = null;
      $result.append(list);
    } catch (e) {
      if (id === request) showMessage(t(labels, 'FulfillmentError', 'No pudimos cargar las pizzerías. Intenta de nuevo.'), 'is-error');
    }
    refreshConfirm();
  }

  function render() {
    panel.querySelectorAll('.fulfillment__mode').forEach((b) => {
      const active = b.dataset.mode === state.mode;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    $label.textContent = state.mode === 'delivery'
      ? t(labels, 'FulfillmentAddressLabel', 'Dirección de entrega')
      : t(labels, 'FulfillmentNearLabel', 'Busca pizzerías cerca de');
    $input.placeholder = t(labels, 'FulfillmentAddressPlaceholder', 'Ej.: Av. Providencia 2100');
    if (state.address && !$input.value) $input.value = state.address.label;
    if (state.mode === 'delivery') showDelivery(); else showPickup();
  }

  const closeList = () => {
    $list.textContent = '';
    $input.setAttribute('aria-expanded', 'false');
  };

  $input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = $input.value.trim();
    if (q.length < 3) { closeList(); return; }
    timer = setTimeout(async () => {
      try {
        const { suggestions = [] } = await api('geocode', { q });
        $list.textContent = '';
        suggestions.forEach((s, i) => {
          const li = el('li', 'fulfillment__suggestion', s.label);
          li.id = `fulfillment-suggestion-${i}`;
          li.setAttribute('role', 'option');
          li.addEventListener('mousedown', (e) => e.preventDefault());
          li.addEventListener('click', () => {
            state.address = s;
            state.store = null;
            $input.value = s.label;
            closeList();
            render();
          });
          $list.append(li);
        });
        $input.setAttribute('aria-expanded', String(suggestions.length > 0));
      } catch (e) {
        closeList();
      }
    }, 300);
  });
  $input.addEventListener('keydown', (e) => {
    const items = [...$list.children];
    if (!items.length) return;
    const index = items.findIndex((li) => li.classList.contains('is-active'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, index + 1) : Math.max(0, index - 1);
      items.forEach((li, i) => li.classList.toggle('is-active', i === next));
      $input.setAttribute('aria-activedescendant', items[next].id);
    } else if (e.key === 'Enter' && index >= 0) {
      e.preventDefault();
      items[index].click();
    }
  });
  $input.addEventListener('blur', () => setTimeout(closeList, 150));

  panel.querySelectorAll('.fulfillment__mode').forEach((b) => {
    b.onclick = () => {
      if (state.mode === b.dataset.mode) return;
      state.mode = b.dataset.mode;
      state.store = null;
      render();
    };
  });

  $confirm.onclick = () => {
    if (!state.store) return;
    saveFulfillment({
      mode: state.mode, address: state.address, store: state.store, savedAt: Date.now(),
    });
    panel.close();
  };

  render();
}

/** Opens the "¿Delivery o retiro?" panel. */
export async function openFulfillment() {
  await loadCSS(`${window.hlx.codeBasePath}/scripts/components/fulfillment/fulfillment.css`);
  const labels = await fetchPlaceholders();
  // a fresh panel each time (listeners and state start clean)
  dialog?.remove();
  buildPanel(labels);
  setupPanel(labels);
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('.fulfillment__input').focus();
}

/**
 * Adds the "¿Delivery o retiro?" bar at the top of `main` (not on checkout).
 */
export default async function initFulfillmentBar() {
  const main = document.querySelector('main');
  if (!main || main.querySelector('.commerce-checkout') || document.querySelector('.fulfillment-bar')) return;
  await loadCSS(`${window.hlx.codeBasePath}/scripts/components/fulfillment/fulfillment.css`);
  const labels = await fetchPlaceholders();
  const bar = el('div', 'fulfillment-bar');
  main.prepend(bar);
  renderBar(bar, labels);
  window.addEventListener('pj:fulfillment', () => renderBar(bar, labels));
  window.addEventListener('storage', (e) => { if (e.key === STORAGE_KEY) renderBar(bar, labels); });
}
