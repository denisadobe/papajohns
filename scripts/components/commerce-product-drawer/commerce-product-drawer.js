/*
 * Product builder drawer (Papa John's style): opens on the right of the page for a SKU and lets
 * the shopper configure and add the product without leaving the listing.
 * Everything comes from Commerce through the PDP drop-in, rendered in its own scope:
 *   - ProductOptions             configurable options (e.g. size variants with stock) and
 *                                bundle options (e.g. ingredients as stock-managed products)
 *   - ProductCustomizableOptions customizable options (price add-ons / informative choices)
 *   - ProductQuantity / ProductPrice
 * The cart call is the same as the PDP block: addProductsToCart(getProductConfigurationValues()).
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

const SCOPE = 'drawer';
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

function getDialog(labels) {
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.className = 'product-drawer';
  dialog.setAttribute('aria-label', label(labels, 'ProductDrawerTitle', 'Personaliza tu producto'));
  dialog.innerHTML = `
    <div class="product-drawer__panel">
      <button type="button" class="product-drawer__close"></button>
      <div class="product-drawer__body"></div>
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

/**
 * Opens the builder drawer for a product.
 * @param {{ sku: string, urlKey?: string, name?: string, image?: string }} product
 */
export default async function openProductDrawer({
  sku, urlKey, name, image,
}) {
  await loadCSS(`${window.hlx.codeBasePath}/scripts/components/commerce-product-drawer/commerce-product-drawer.css`);
  const labels = await fetchPlaceholders();
  const el = getDialog(labels);
  const request = openRequest + 1;
  openRequest = request;

  const $body = el.querySelector('.product-drawer__body');
  const $quantity = el.querySelector('.product-drawer__quantity');
  const $add = el.querySelector('.product-drawer__add');
  const $addLabel = el.querySelector('.product-drawer__add-label');
  const $addPrice = el.querySelector('.product-drawer__add-price');
  $addLabel.textContent = label(labels, 'AddProductToCart', 'Añadir');
  $addPrice.textContent = '';
  $quantity.textContent = '';
  $add.disabled = true;
  $body.innerHTML = '<div class="product-drawer__loading" aria-busy="true"></div>';

  document.body.classList.add('product-drawer-open');
  if (!el.open) el.showModal();

  try {
    setEndpoint(CS_FETCH_GRAPHQL);
    const product = await fetchProductData(sku, { skipTransform: true });
    if (!product?.sku) throw new Error(label(labels, 'ProductLoadError', 'No pudimos cargar el producto.'));
    if (request !== openRequest) return;

    await initializers.mountImmediately(initialize, {
      scope: SCOPE,
      sku: product.sku,
      langDefinitions: { default: labels },
      models: { ProductDetails: { initialData: { ...product } } },
      acdl: false,
      persistURLParams: false,
    });
    if (request !== openRequest) return;

    const img = product.images?.[0]?.url || image;
    const description = plainText(product.shortDescription) || plainText(product.description);
    const pdpUrl = getProductLink(product.urlKey || urlKey, product.sku);
    $body.innerHTML = `
      <div class="product-drawer__hero">
        ${img ? '<img class="product-drawer__image" alt="" loading="eager">' : '<div class="product-drawer__image product-drawer__image--empty"></div>'}
        <h2 class="product-drawer__title"></h2>
      </div>
      <div class="product-drawer__content">
        <p class="product-drawer__description"></p>
        <div class="product-drawer__alert"></div>
        <div class="product-drawer__options"></div>
        <div class="product-drawer__customizable-options"></div>
        <p class="product-drawer__details"><a></a></p>
      </div>`;
    if (img) $body.querySelector('.product-drawer__image').src = img;
    $body.querySelector('.product-drawer__title').textContent = product.name || name || sku;
    const $desc = $body.querySelector('.product-drawer__description');
    if (description) $desc.textContent = description; else $desc.remove();
    const $details = $body.querySelector('.product-drawer__details a');
    $details.href = pdpUrl;
    $details.textContent = label(labels, 'ViewAllDetails', 'Ver detalles del producto');

    await Promise.all([
      pdpRender.render(ProductOptions, { scope: SCOPE, hideSelectedValue: false })($body.querySelector('.product-drawer__options')),
      pdpRender.render(ProductCustomizableOptions, { scope: SCOPE })($body.querySelector('.product-drawer__customizable-options')),
      pdpRender.render(ProductQuantity, { scope: SCOPE })($quantity),
      pdpRender.render(ProductPrice, { scope: SCOPE })($addPrice),
    ]);

    $add.disabled = !isProductConfigurationValid({ scope: SCOPE });
    validSubscription?.off?.();
    validSubscription = events.on('pdp/valid', (valid) => { $add.disabled = !valid; }, { eager: true, scope: SCOPE });

    $add.onclick = async () => {
      const $alert = $body.querySelector('.product-drawer__alert');
      try {
        $add.disabled = true;
        $add.setAttribute('aria-busy', 'true');
        $addLabel.textContent = label(labels, 'AddingToCart', 'Añadiendo…');
        if (!isProductConfigurationValid({ scope: SCOPE })) {
          throw new Error(label(labels, 'SelectRequiredOptions', 'Elige las opciones requeridas.'));
        }
        const values = getProductConfigurationValues({ scope: SCOPE });
        const { addProductsToCart } = await import('@dropins/storefront-cart/api.js');
        await addProductsToCart([{ ...values }]);
        el.close();
      } catch (error) {
        $alert.textContent = '';
        await UI.render(InLineAlert, {
          heading: label(labels, 'Error', 'Error'),
          description: error.message,
          icon: h(Icon, { source: 'Warning' }),
          'aria-live': 'assertive',
          role: 'alert',
        })($alert);
        $alert.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } finally {
        $add.removeAttribute('aria-busy');
        $addLabel.textContent = label(labels, 'AddProductToCart', 'Añadir');
        $add.disabled = !isProductConfigurationValid({ scope: SCOPE });
      }
    };
  } catch (error) {
    if (request !== openRequest) return;
    $body.innerHTML = '<div class="product-drawer__error" role="alert"></div>';
    $body.querySelector('.product-drawer__error').textContent = error.message;
  }
}
