/*
 * Product builder drawer (Papa John's style): opens on the right of the page for a SKU and lets
 * the shopper configure and add the product without leaving the listing.
 *
 * Pizzas are Commerce bundle products (dynamic price). The drawer renders their bundle options
 * itself (gap: the PDP drop-in's ProductOptions renders bundle options as swatches/dropdowns and
 * has no grouping, hidden options, "Normal / Doble" quantity or two-step flow):
 *   - option titles "Grupo - Item" (e.g. "Carnes - Pepperoni") are grouped under one heading
 *   - options whose title starts with "Base" are stock-control only: always selected, never shown
 *   - required options are radio rows; optional ones are checkboxes
 *   - an item whose quantity the shopper may change (Commerce "User Defined") gets NORMAL / DOBLE
 *   - out-of-stock items stay visible, greyed out and not selectable
 *   - screen 1 shows the first two required options; "Agrega o quita ingredientes" opens all
 * Prices, defaults, stock and the cart line all come from Commerce (Catalog Service + cart API);
 * the total shown is the sum of the selected items, as Commerce computes it for dynamic bundles.
 *
 * Other products (simple / configurable) use the PDP drop-in containers in their own scope.
 */
import { events } from '@dropins/tools/event-bus.js';
import { render as pdpRender } from '@dropins/storefront-pdp/render.js';
import {
  setEndpoint,
  fetchProductData,
  initialize,
  getProductConfigurationValues,
  isProductConfigurationValid,
} from '@dropins/storefront-pdp/api.js';
import { initializers } from '@dropins/tools/initializer.js';
import {
  InLineAlert, Icon, provider as UI,
} from '@dropins/tools/components.js';
import { h } from '@dropins/tools/preact.js';
import ProductPrice from '@dropins/storefront-pdp/containers/ProductPrice.js';
import ProductOptions from '@dropins/storefront-pdp/containers/ProductOptions.js';
import ProductCustomizableOptions from '@dropins/storefront-pdp/containers/ProductCustomizableOptions.js';
import ProductQuantity from '@dropins/storefront-pdp/containers/ProductQuantity.js';

import '../../initializers/cart.js';
import { fetchPlaceholders, CS_FETCH_GRAPHQL, getProductLink } from '../../commerce.js';
import { loadCSS } from '../../aem.js';
import createBadge from '../commerce-badge/commerce-badge.js';

const SCOPE = 'drawer';
const MAIN_SCREEN_OPTIONS = 2;
const MAX_QTY = 99;
let dialog;
let openRequest = 0;
let validSubscription;

function label(labels, key, fallback) {
  return labels?.Global?.[key] ?? fallback;
}

function plainText(html) {
  const div = document.createElement('div');
  div.innerHTML = html || '';
  return div.textContent.trim();
}

// format follows the Commerce currency: CLP "$16.900", USD "$17.99"
let currency = 'USD';
function formatPrice(value) {
  if (currency === 'CLP') {
    return `$${new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 }).format(value)}`;
  }
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
}

function imageUrl(url) {
  if (!url) return '';
  return url.startsWith('//') ? `https:${url}` : url;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function getDialog(labels) {
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.className = 'product-drawer';
  dialog.setAttribute('aria-label', label(labels, 'ProductDrawerTitle', 'Personaliza tu producto'));
  dialog.innerHTML = `
    <div class="product-drawer__panel">
      <button type="button" class="product-drawer__close"></button>
      <div class="product-drawer__body"></div>
      <div class="product-drawer__alert" aria-live="assertive"></div>
      <div class="product-drawer__footer">
        <div class="product-drawer__quantity"></div>
        <button type="button" class="product-drawer__add">
          <span class="product-drawer__add-label"></span>
          <span class="product-drawer__add-price"></span>
        </button>
      </div>
    </div>`;
  const close = dialog.querySelector('.product-drawer__close');
  close.setAttribute('aria-label', label(labels, 'Close', 'Cerrar'));
  close.addEventListener('click', () => dialog.close());
  // click on the backdrop (outside the panel) closes the drawer
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    document.body.classList.remove('product-drawer-open');
    openRequest += 1; // ignore late renders of a closed drawer
  });
  document.body.append(dialog);
  return dialog;
}

async function showError(labels, $alert, error) {
  $alert.textContent = '';
  await UI.render(InLineAlert, {
    heading: label(labels, 'Error', 'Error'),
    description: error.message,
    icon: h(Icon, { source: 'Warning' }),
    role: 'alert',
  })($alert);
}

function heroMarkup(product, image) {
  const img = imageUrl(product.images?.[0]?.url) || image;
  const hero = el('div', 'product-drawer__hero');
  if (img) {
    const $img = el('img', 'product-drawer__image');
    $img.alt = '';
    $img.loading = 'eager';
    $img.src = img;
    hero.append($img);
  } else {
    hero.append(el('div', 'product-drawer__image product-drawer__image--empty'));
  }
  const badge = createBadge(product.attributes, 'product-drawer__badge');
  if (badge) hero.append(badge);
  return hero;
}

/* ---------- Bundle (pizza) builder ---------- */

function isBundleBuilder(product) {
  return product?.__typename === 'ComplexProductView'
    && product.options?.length
    && product.options.every((o) => o.values?.every((v) => v.__typename === 'ProductViewOptionValueProduct'));
}

// Catalog Service value ids are base64("bundle/<option>/<selection>/<qty>")
function bundleUid(valueId, qty) {
  try {
    const parts = atob(valueId).split('/');
    if (parts[0] !== 'bundle' || parts.length < 4) return valueId;
    parts[3] = String(qty);
    return btoa(parts.join('/'));
  } catch (e) {
    return valueId;
  }
}

function toBuilderModel(product) {
  return product.options.map((o) => {
    const [groupTitle, ...rest] = o.title.split(' - ');
    const values = o.values.map((v) => ({
      id: v.id,
      sku: v.product?.sku,
      title: v.title || v.product?.name || '',
      inStock: v.inStock !== false,
      price: v.product?.price?.final?.amount?.value ?? 0,
      isDefault: !!v.isDefault,
      canEditQuantity: !!v.canEditQuantity,
      quantity: Number(v.quantity) > 0 ? Number(v.quantity) : 1,
    }));
    return {
      id: o.id,
      title: o.title,
      group: rest.length ? groupTitle.trim() : o.title.trim(),
      required: !!o.required,
      multi: !!o.multi,
      hidden: /^base\b/i.test(o.title.trim()),
      // required choice where every value is priced (e.g. sizes): show the price itself;
      // otherwise prices are add-ons ("+$1.940")
      absolutePrices: !!o.required && !o.multi && values.length > 0
        && values.every((v) => v.price > 0),
      values,
    };
  });
}

function initialSelection(options) {
  const selection = new Map();
  options.forEach((o) => {
    const chosen = new Map();
    o.values.filter((v) => v.isDefault && v.inStock).forEach((v) => chosen.set(v.id, v.quantity));
    if (!o.multi && chosen.size > 1) {
      const [first] = chosen.keys();
      [...chosen.keys()].filter((k) => k !== first).forEach((k) => chosen.delete(k));
    }
    // stock-control options are invisible: they must always be in the cart line
    if (o.hidden && o.required && !chosen.size) {
      const v = o.values.find((x) => x.inStock);
      if (v) chosen.set(v.id, v.quantity);
    }
    selection.set(o.id, chosen);
  });
  return selection;
}

function renderBundleBuilder({
  el: drawer, product, labels, image, urlKey,
}) {
  const $panel = drawer.querySelector('.product-drawer__panel');
  const $body = drawer.querySelector('.product-drawer__body');
  const $alert = drawer.querySelector('.product-drawer__alert');
  const $quantity = drawer.querySelector('.product-drawer__quantity');
  const $add = drawer.querySelector('.product-drawer__add');
  const $addLabel = drawer.querySelector('.product-drawer__add-label');
  const $addPrice = drawer.querySelector('.product-drawer__add-price');

  currency = product.priceRange?.minimum?.final?.amount?.currency
    || product.options?.[0]?.values?.[0]?.product?.price?.final?.amount?.currency
    || 'USD';
  const options = toBuilderModel(product);
  const visible = options.filter((o) => !o.hidden);
  // screen 1: the first required single choices (size, crust)
  const mainOptions = visible.filter((o) => o.required && !o.multi).slice(0, MAIN_SCREEN_OPTIONS);
  const hasMore = visible.some((o) => !mainOptions.includes(o));
  const selection = initialSelection(options);
  let quantity = 1;

  const t = {
    required: label(labels, 'Required', 'Requerido'),
    normal: label(labels, 'PortionNormal', 'Normal'),
    double: label(labels, 'PortionDouble', 'Doble'),
    customize: label(labels, 'CustomizeIngredients', 'Agrega o quita ingredientes'),
    customizeTitle: label(labels, 'CustomizeTitle', 'Personaliza tu pizza'),
    upsell: label(labels, 'UpsellDrawerTitle', '¿Algo para tomar?'),
    back: label(labels, 'Back', 'Volver'),
    add: label(labels, 'ProductDrawerAdd', 'Añadir'),
    adding: label(labels, 'AddingToCart', 'Añadiendo…'),
    choose: label(labels, 'Choose', 'Elige'),
    soldOut: label(labels, 'SoldOut', 'Agotado'),
    details: label(labels, 'ViewAllDetails', 'Ver detalles del producto'),
    less: label(labels, 'DecreaseQuantity', 'Quitar uno'),
    more: label(labels, 'IncreaseQuantity', 'Agregar uno'),
  };

  const missingRequired = () => options.find((o) => o.required && !selection.get(o.id).size);
  // dynamic bundle: the price is the sum of the selected items x their quantity
  const total = () => options.reduce((sum, o) => {
    const chosen = selection.get(o.id);
    const items = o.values.filter((v) => chosen.has(v.id));
    return sum + items.reduce((s, v) => s + v.price * chosen.get(v.id), 0);
  }, 0);

  // hidden "Base" items are always in the pizza: the first priced choice (the size) shows the
  // pizza price including them, e.g. Familiar $15.99 + Base Pepperoni $2.00 -> "$17.99"
  const baseCost = options.filter((o) => o.hidden).reduce((sum, o) => sum + o.values
    .filter((v) => selection.get(o.id).has(v.id))
    .reduce((s, v) => s + v.price * selection.get(o.id).get(v.id), 0), 0);
  const sizeOption = options.find((o) => !o.hidden && o.absolutePrices);

  function priceText(o, v) {
    if (o.absolutePrices) return formatPrice(v.price + (o === sizeOption ? baseCost : 0));
    return v.price > 0 ? `+${formatPrice(v.price)}` : '';
  }

  /* rows: one per bundle item; the same option can appear on both screens */
  function rowMarkup(o, v, screen) {
    // checkboxes for multi-select options and for optional single choices
    const multiple = o.multi || !o.required;
    const row = el('div', 'product-drawer__row');
    row.dataset.option = o.id;
    row.dataset.value = v.id;
    const $label = el('label', 'product-drawer__choice');
    const input = el('input', 'product-drawer__input');
    input.type = multiple ? 'checkbox' : 'radio';
    input.name = `pd-${screen}-${o.id}`;
    input.value = v.id;
    input.disabled = !v.inStock;
    $label.append(
      input,
      el('span', `product-drawer__control product-drawer__control--${input.type}`),
      el('span', 'product-drawer__choice-label', v.title),
    );
    const price = v.inStock ? priceText(o, v) : t.soldOut;
    if (price) $label.append(el('span', 'product-drawer__choice-price', price));
    row.append($label);

    input.addEventListener('change', () => {
      const chosen = selection.get(o.id);
      if (input.type === 'radio') {
        chosen.clear();
        chosen.set(v.id, v.quantity);
      } else if (input.checked) {
        if (!o.multi) chosen.clear();
        chosen.set(v.id, v.quantity);
      } else {
        chosen.delete(v.id);
      }
      // eslint-disable-next-line no-use-before-define
      update();
    });

    if (multiple && v.canEditQuantity && v.inStock) {
      const portions = el('div', 'product-drawer__portions');
      portions.setAttribute('role', 'group');
      portions.setAttribute('aria-label', v.title);
      [[1, t.normal], [2, t.double]].forEach(([qty, text]) => {
        const btn = el('button', 'product-drawer__portion', text);
        btn.type = 'button';
        btn.dataset.qty = qty;
        btn.addEventListener('click', () => {
          selection.get(o.id).set(v.id, qty);
          // eslint-disable-next-line no-use-before-define
          update();
        });
        portions.append(btn);
      });
      row.append(portions);
    }
    return row;
  }

  function groupsMarkup(list, screen) {
    const wrap = el('div', 'product-drawer__groups');
    let current;
    list.forEach((o) => {
      if (!current || current.group !== o.group || o.required) {
        const fieldset = el('fieldset', 'product-drawer__group');
        const legend = el('legend', 'product-drawer__group-title');
        legend.append(el('span', 'product-drawer__group-name', o.group));
        if (o.required) legend.append(el('span', 'product-drawer__required', t.required));
        fieldset.append(legend);
        wrap.append(fieldset);
        current = { group: o.group, node: fieldset };
      }
      o.values.forEach((v) => current.node.append(rowMarkup(o, v, screen)));
    });
    return wrap;
  }

  // set once the add-ons row exists: refreshes it when the chosen options change
  let refreshUpsell;

  function update() {
    refreshUpsell?.();
    $body.querySelectorAll('.product-drawer__row').forEach((row) => {
      const chosen = selection.get(row.dataset.option);
      const checked = chosen.has(row.dataset.value);
      row.classList.toggle('is-checked', checked);
      row.querySelector('.product-drawer__input').checked = checked;
      row.querySelectorAll('.product-drawer__portion').forEach((btn) => {
        const active = checked && Number(btn.dataset.qty) === chosen.get(row.dataset.value);
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    });
    const missing = missingRequired();
    // sold out: the pizza itself, or a hidden Base item (e.g. no pepperoni left)
    const soldOut = product.inStock === false || options
      .some((o) => o.hidden && o.required && !o.values.some((v) => v.inStock));
    $add.disabled = soldOut || !!missing;
    if (soldOut) $addLabel.textContent = t.soldOut;
    else $addLabel.textContent = missing ? `${t.choose} ${missing.group.toLowerCase()}` : t.add;
    $addPrice.textContent = soldOut || missing ? '' : formatPrice(total() * quantity);
    $quantity.querySelector('.product-drawer__qty-value').textContent = String(quantity);
    $quantity.querySelector('[data-step="-1"]').disabled = quantity <= 1;
    $quantity.querySelector('[data-step="1"]').disabled = quantity >= MAX_QTY;
  }

  /* screen 1: photo, name, description, the first required options */
  const main = el('section', 'product-drawer__screen product-drawer__screen--main');
  const hero = heroMarkup(product, image);
  hero.append(el('h2', 'product-drawer__title', product.name));
  main.append(hero);
  const content = el('div', 'product-drawer__content');
  const description = plainText(product.shortDescription) || plainText(product.description);
  if (description) content.append(el('p', 'product-drawer__description', description));
  content.append(groupsMarkup(mainOptions, 'main'));
  if (hasMore) {
    const more = el('button', 'product-drawer__customize', t.customize);
    more.type = 'button';
    more.addEventListener('click', () => {
      $panel.classList.add('is-customizing');
      // eslint-disable-next-line no-use-before-define
      custom.scrollTop = 0;
      // eslint-disable-next-line no-use-before-define
      custom.querySelector('.product-drawer__back').focus();
    });
    content.append(more);
  }
  // add-ons, added with one tap: Commerce Cross-Sells of the chosen options first (e.g. the
  // size product TAM-FAM suggests a 1.5 L drink), then the pizza's (fallback: Bebidas)
  const upsell = el('div', 'product-drawer__upsell');
  content.append(upsell);
  let upsellKey;
  refreshUpsell = () => {
    const chosen = options.filter((o) => !o.hidden).flatMap((o) => o.values
      .filter((v) => v.sku && selection.get(o.id).has(v.id)).map((v) => v.sku));
    const key = chosen.join('|');
    if (key === upsellKey) return;
    upsellKey = key;
    import('../commerce-upsell/commerce-upsell.js')
      .then(({ default: renderUpsell }) => renderUpsell(upsell, {
        title: t.upsell, skus: [product.sku], exclude: [product.sku], chosen,
      }))
      .catch(() => upsell.remove());
  };
  refreshUpsell();
  const details = el('p', 'product-drawer__details');
  const link = el('a', '', t.details);
  link.href = getProductLink(product.urlKey || urlKey, product.sku);
  details.append(link);
  content.append(details);
  main.append(content);

  /* screen 2: all options */
  const custom = el('section', 'product-drawer__screen product-drawer__screen--custom');
  const head = el('div', 'product-drawer__custom-head');
  const back = el('button', 'product-drawer__back');
  back.type = 'button';
  back.setAttribute('aria-label', t.back);
  back.addEventListener('click', () => {
    $panel.classList.remove('is-customizing');
    main.querySelector('.product-drawer__customize')?.focus();
  });
  const headText = el('div', 'product-drawer__custom-heading');
  headText.append(
    el('h2', 'product-drawer__custom-title', t.customizeTitle),
    el('p', 'product-drawer__custom-subtitle', product.name),
  );
  head.append(back, headText);
  const customContent = el('div', 'product-drawer__content');
  customContent.append(groupsMarkup(visible, 'custom'));
  custom.append(head, customContent);

  $panel.classList.remove('is-customizing');
  $body.textContent = '';
  $body.append(main, custom);

  /* footer: quantity + add */
  $quantity.innerHTML = `
    <div class="product-drawer__stepper">
      <button type="button" class="product-drawer__step" data-step="-1"></button>
      <span class="product-drawer__qty-value" aria-live="polite"></span>
      <button type="button" class="product-drawer__step" data-step="1"></button>
    </div>`;
  $quantity.querySelector('[data-step="-1"]').setAttribute('aria-label', t.less);
  $quantity.querySelector('[data-step="1"]').setAttribute('aria-label', t.more);
  $quantity.querySelectorAll('.product-drawer__step').forEach((btn) => {
    btn.addEventListener('click', () => {
      quantity = Math.min(MAX_QTY, Math.max(1, quantity + Number(btn.dataset.step)));
      update();
    });
  });

  $add.onclick = async () => {
    const missing = missingRequired();
    if (missing) return;
    const optionsUIDs = [];
    selection.forEach((chosen) => {
      chosen.forEach((qty, id) => optionsUIDs.push(bundleUid(id, qty)));
    });
    try {
      $add.disabled = true;
      $add.setAttribute('aria-busy', 'true');
      $addLabel.textContent = t.adding;
      $alert.textContent = '';
      const { addProductsToCart } = await import('@dropins/storefront-cart/api.js');
      await addProductsToCart([{ sku: product.sku, quantity, optionsUIDs }]);
      drawer.close();
    } catch (error) {
      await showError(labels, $alert, error);
    } finally {
      $add.removeAttribute('aria-busy');
      update();
    }
  };

  update();
}

/* ---------- Other products: PDP drop-in containers ---------- */

async function renderDropinBuilder({
  el: drawer, product, labels, image, urlKey, request,
}) {
  const $body = drawer.querySelector('.product-drawer__body');
  const $alert = drawer.querySelector('.product-drawer__alert');
  const $quantity = drawer.querySelector('.product-drawer__quantity');
  const $add = drawer.querySelector('.product-drawer__add');
  const $addLabel = drawer.querySelector('.product-drawer__add-label');
  const $addPrice = drawer.querySelector('.product-drawer__add-price');

  await initializers.mountImmediately(initialize, {
    scope: SCOPE,
    sku: product.sku,
    langDefinitions: { default: labels },
    models: { ProductDetails: { initialData: { ...product } } },
    acdl: false,
    persistURLParams: false,
  });
  if (request !== openRequest) return;

  const main = el('section', 'product-drawer__screen product-drawer__screen--main');
  const hero = heroMarkup(product, image);
  hero.classList.add('product-drawer__hero--contain'); // bottles, cans: show the whole photo
  hero.append(el('h2', 'product-drawer__title', product.name));
  const content = el('div', 'product-drawer__content');
  const description = plainText(product.shortDescription) || plainText(product.description);
  if (description) content.append(el('p', 'product-drawer__description', description));
  const $options = el('div', 'product-drawer__options');
  const $custom = el('div', 'product-drawer__customizable-options');
  const details = el('p', 'product-drawer__details');
  const link = el('a', '', label(labels, 'ViewAllDetails', 'Ver detalles del producto'));
  link.href = getProductLink(product.urlKey || urlKey, product.sku);
  details.append(link);
  content.append($options, $custom, details);
  main.append(hero, content);
  $body.textContent = '';
  $body.append(main);

  $quantity.textContent = '';
  $addPrice.textContent = '';
  await Promise.all([
    pdpRender.render(ProductOptions, { scope: SCOPE, hideSelectedValue: false })($options),
    pdpRender.render(ProductCustomizableOptions, { scope: SCOPE })($custom),
    pdpRender.render(ProductQuantity, { scope: SCOPE })($quantity),
    pdpRender.render(ProductPrice, { scope: SCOPE })($addPrice),
  ]);

  $addLabel.textContent = label(labels, 'ProductDrawerAdd', 'Añadir');
  $add.disabled = !isProductConfigurationValid({ scope: SCOPE });
  validSubscription?.off?.();
  validSubscription = events.on('pdp/valid', (valid) => { $add.disabled = !valid; }, { eager: true, scope: SCOPE });

  $add.onclick = async () => {
    try {
      $add.disabled = true;
      $add.setAttribute('aria-busy', 'true');
      $addLabel.textContent = label(labels, 'AddingToCart', 'Añadiendo…');
      $alert.textContent = '';
      if (!isProductConfigurationValid({ scope: SCOPE })) {
        throw new Error(label(labels, 'SelectRequiredOptions', 'Elige las opciones requeridas.'));
      }
      const values = getProductConfigurationValues({ scope: SCOPE });
      const { addProductsToCart } = await import('@dropins/storefront-cart/api.js');
      await addProductsToCart([{ ...values }]);
      drawer.close();
    } catch (error) {
      await showError(labels, $alert, error);
    } finally {
      $add.removeAttribute('aria-busy');
      $addLabel.textContent = label(labels, 'ProductDrawerAdd', 'Añadir');
      $add.disabled = !isProductConfigurationValid({ scope: SCOPE });
    }
  };
}

/**
 * Opens the builder drawer for a product.
 * @param {{ sku: string, urlKey?: string, name?: string, image?: string }} product
 */
export default async function openProductDrawer({
  sku, urlKey, name, image,
}) {
  await loadCSS(`${window.hlx.codeBasePath}/scripts/components/commerce-product-drawer/commerce-product-drawer.css`);
  const labels = await fetchPlaceholders();
  const drawer = getDialog(labels);
  const request = openRequest + 1;
  openRequest = request;

  const $panel = drawer.querySelector('.product-drawer__panel');
  const $body = drawer.querySelector('.product-drawer__body');
  const $quantity = drawer.querySelector('.product-drawer__quantity');
  const $add = drawer.querySelector('.product-drawer__add');
  const $addLabel = drawer.querySelector('.product-drawer__add-label');
  const $addPrice = drawer.querySelector('.product-drawer__add-price');
  $panel.classList.remove('is-customizing');
  drawer.querySelector('.product-drawer__alert').textContent = '';
  $addLabel.textContent = label(labels, 'ProductDrawerAdd', 'Añadir');
  $addPrice.textContent = '';
  $quantity.textContent = '';
  $add.disabled = true;
  $add.onclick = null;
  $body.innerHTML = '<div class="product-drawer__loading" aria-busy="true"></div>';

  document.body.classList.add('product-drawer-open');
  if (!drawer.open) drawer.showModal();

  try {
    setEndpoint(CS_FETCH_GRAPHQL);
    const product = await fetchProductData(sku, { skipTransform: true });
    if (!product?.sku) throw new Error(label(labels, 'ProductLoadError', 'No pudimos cargar el producto.'));
    if (request !== openRequest) return;
    if (!product.name) product.name = name || sku;

    const args = {
      el: drawer, product, labels, image, urlKey, request,
    };
    if (isBundleBuilder(product)) renderBundleBuilder(args);
    else await renderDropinBuilder(args);
  } catch (error) {
    if (request !== openRequest) return;
    $body.innerHTML = '<div class="product-drawer__error" role="alert"></div>';
    $body.querySelector('.product-drawer__error').textContent = error.message;
  }
}
