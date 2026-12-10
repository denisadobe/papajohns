/*
 * Add-on recommendations (Papa John's "¿Algo para tomar?" / "Agrégale más sabor").
 * Source, in order:
 *   1. Commerce Cross-Sell products of the given SKUs (Catalog Service `links`), set per product
 *      in the admin (Related Products, Up-Sells, and Cross-Sells)
 *   2. otherwise the products of a fallback category (default `bebidas`)
 * Simple products are added with one tap (quantity 1); other types open the product drawer.
 */
import { CS_FETCH_GRAPHQL, fetchPlaceholders } from '../../commerce.js';
import { loadCSS } from '../../aem.js';

const FALLBACK_CATEGORY = 'bebidas';
const cache = new Map();

const PRODUCT_FIELDS = `
  __typename sku name urlKey inStock
  images { url roles }
  ... on SimpleProductView { price { final { amount { value currency } } } }
  ... on ComplexProductView { priceRange { minimum { final { amount { value currency } } } } }
`;

const LINKS_QUERY = `query UpsellLinks($skus: [String]) {
  products(skus: $skus) {
    sku
    links(linkTypes: ["crosssell"]) { product { ${PRODUCT_FIELDS} } }
  }
}`;

const CATEGORY_QUERY = `query UpsellCategory($filter: [SearchClauseInput!]) {
  productSearch(phrase: "", page_size: 12, filter: $filter) {
    items { productView { ${PRODUCT_FIELDS} } }
  }
}`;

function priceOf(p) {
  return p.price?.final?.amount || p.priceRange?.minimum?.final?.amount;
}

function formatPrice(amount) {
  if (!amount) return '';
  if (amount.currency === 'CLP') {
    return `$${new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 }).format(amount.value)}`;
  }
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: amount.currency || 'USD' }).format(amount.value);
}

// prefer the thumbnail / small / main image, else any image (e.g. only marked as swatch)
function imageUrl(p) {
  const images = p.images ?? [];
  const pick = ['thumbnail', 'small_image', 'image']
    .map((role) => images.find((i) => i.roles?.includes(role)))
    .find(Boolean) || images[0];
  const url = pick?.url;
  if (!url) return '';
  return url.startsWith('//') ? `https:${url}` : url;
}

/**
 * Recommended products for the given SKUs, excluding `exclude`.
 * @returns {Promise<object[]>}
 */
export async function getRecommendations(skus = [], {
  exclude = [], limit = 8, category = FALLBACK_CATEGORY,
} = {}) {
  const key = JSON.stringify([skus.slice().sort(), category]);
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      let products = [];
      if (skus.length) {
        const { data } = await CS_FETCH_GRAPHQL.fetchGraphQl(LINKS_QUERY, { variables: { skus } })
          .catch(() => ({}));
        products = (data?.products ?? []).flatMap((p) => (p.links ?? []).map((l) => l.product));
      }
      if (!products.length && category) {
        const filter = [{ attribute: 'categoryPath', eq: category }];
        const { data } = await CS_FETCH_GRAPHQL
          .fetchGraphQl(CATEGORY_QUERY, { variables: { filter } })
          .catch(() => ({}));
        products = (data?.productSearch?.items ?? []).map((i) => i.productView);
      }
      return products.filter(Boolean);
    })());
  }
  const all = await cache.get(key);
  const seen = new Set(exclude);
  return all
    .filter((p) => p.inStock !== false && !seen.has(p.sku) && seen.add(p.sku))
    .slice(0, limit);
}

async function addToCart(product, button, labels) {
  if (product.__typename !== 'SimpleProductView') {
    const { default: openProductDrawer } = await import('../commerce-product-drawer/commerce-product-drawer.js');
    openProductDrawer({ sku: product.sku, urlKey: product.urlKey });
    return;
  }
  const { addProductsToCart } = await import('@dropins/storefront-cart/api.js');
  button.disabled = true;
  button.classList.add('is-busy');
  try {
    await addProductsToCart([{ sku: product.sku, quantity: 1 }]);
    button.classList.add('is-added');
    button.setAttribute('aria-label', `${product.name}: ${labels?.Global?.UpsellAdded ?? 'agregado'}`);
    setTimeout(() => button.classList.remove('is-added'), 1800);
  } finally {
    button.disabled = false;
    button.classList.remove('is-busy');
  }
}

/**
 * Renders a horizontal row of recommendation cards into `container`.
 * @param {HTMLElement} container
 * @param {{ title: string, skus?: string[], exclude?: string[], limit?: number }} options
 * @returns {Promise<boolean>} true when something was rendered
 */
export default async function renderUpsell(container, {
  title, skus = [], exclude = [], limit = 8,
} = {}) {
  await loadCSS(`${window.hlx.codeBasePath}/scripts/components/commerce-upsell/commerce-upsell.css`);
  const [labels, products] = await Promise.all([
    fetchPlaceholders(),
    getRecommendations(skus, { exclude, limit }),
  ]);
  container.textContent = '';
  if (!products.length) return false;

  const section = document.createElement('section');
  section.className = 'upsell';
  const heading = document.createElement('h3');
  heading.className = 'upsell__title';
  heading.textContent = title;
  const list = document.createElement('ul');
  list.className = 'upsell__list';

  products.forEach((p) => {
    const li = document.createElement('li');
    li.className = 'upsell__item';
    const img = imageUrl(p);
    const media = document.createElement('div');
    media.className = 'upsell__media';
    if (img) {
      const image = document.createElement('img');
      image.src = img;
      image.alt = '';
      image.loading = 'lazy';
      media.append(image);
    }
    const name = document.createElement('p');
    name.className = 'upsell__name';
    name.textContent = p.name;
    const price = document.createElement('p');
    price.className = 'upsell__price';
    price.textContent = formatPrice(priceOf(p));
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'upsell__add';
    add.setAttribute('aria-label', `${labels?.Global?.UpsellAdd ?? 'Agregar'} ${p.name}`);
    add.addEventListener('click', () => addToCart(p, add, labels));
    li.append(media, name, price, add);
    list.append(li);
  });

  section.append(heading, list);
  container.append(section);
  return true;
}
