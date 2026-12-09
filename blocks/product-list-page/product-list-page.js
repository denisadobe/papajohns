// Product Discovery Dropins
import SearchResults from '@dropins/storefront-product-discovery/containers/SearchResults.js';
import Facets from '@dropins/storefront-product-discovery/containers/Facets.js';
import SortBy from '@dropins/storefront-product-discovery/containers/SortBy.js';
import Pagination from '@dropins/storefront-product-discovery/containers/Pagination.js';
import { render as provider } from '@dropins/storefront-product-discovery/render.js';
import { Button, Icon, provider as UI } from '@dropins/tools/components.js';
import { search } from '@dropins/storefront-product-discovery/api.js';
// Wishlist Dropin
import { WishlistToggle } from '@dropins/storefront-wishlist/containers/WishlistToggle.js';
import { render as wishlistRender } from '@dropins/storefront-wishlist/render.js';
// Cart Dropin
import * as cartApi from '@dropins/storefront-cart/api.js';
import { tryRenderAemAssetsImage } from '@dropins/tools/lib/aem/assets.js';
// Event Bus
import { events } from '@dropins/tools/event-bus.js';
// AEM
import { readBlockConfig } from '../../scripts/aem.js';
import { fetchPlaceholders, getProductLink } from '../../scripts/commerce.js';
import createBadge from '../../scripts/components/commerce-badge/commerce-badge.js';
import { getSearchStateFromUrl, applySearchStateToUrl } from './search-url.js';

// Initializers
import '../../scripts/initializers/search.js';
import '../../scripts/initializers/wishlist.js';

export default async function decorate(block) {
  const labels = await fetchPlaceholders();

  const config = readBlockConfig(block);
  const pageSize = parseInt(config.pagesize, 10) || 9;
  // Authorable options (default: everything on, as on the search page).
  const isOff = (value) => /^(false|no|off|0)$/i.test(String(value ?? '').trim());
  const showFacets = !isOff(config.facets);
  const showSort = !isOff(config.sort);
  const showResultsCount = !isOff(config.resultscount);
  // "details": the card action links to the product page instead of adding to cart.
  const cardAction = String(config.cardaction || 'cart').trim().toLowerCase();
  // Optional curated list of SKUs (comma or line separated): lists exactly these products,
  // e.g. while the category doesn't exist yet. Combined with urlPath when both are set.
  const productSkus = String(config.skus || '').split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  block.classList.toggle('product-list-page--no-facets', !showFacets);
  block.classList.toggle('product-list-page--builder', cardAction === 'builder');
  block.classList.toggle('product-list-page--no-sort', !showSort);

  const fragment = document.createRange().createContextualFragment(`
    <div class="search__wrapper">
      <div class="search__result-info" role="status" aria-live="polite"></div>
      <div class="search__view-facets"></div>
      <div class="search__facets"></div>
      <div class="search__product-sort"></div>
      <div class="search__product-list"></div>
      <div class="search__pagination"></div>
    </div>
  `);

  const $resultInfo = fragment.querySelector('.search__result-info');
  const $viewFacets = fragment.querySelector('.search__view-facets');
  const $facets = fragment.querySelector('.search__facets');
  const $productSort = fragment.querySelector('.search__product-sort');
  const $productList = fragment.querySelector('.search__product-list');
  const $pagination = fragment.querySelector('.search__pagination');

  block.innerHTML = '';
  block.appendChild(fragment);

  // Add url path back to the block for enrichment, incase enrichment block is
  // executed after the plp block and block config is not available
  if (config.urlpath) {
    block.dataset.urlpath = config.urlpath;
  }

  const searchState = getSearchStateFromUrl(new URL(window.location.href));

  // Default visibility filter for all of our requests
  const visibilityFilter = { attribute: 'visibility', in: ['Search', 'Catalog, Search'] };
  const userFilters = searchState.filter.filter((f) => f.attribute !== 'visibility');

  // Normalize URL (e.g. pipe-separated filter values)
  const normalizedUrl = new URL(window.location.href);
  applySearchStateToUrl(normalizedUrl, searchState);
  window.history.replaceState({}, '', normalizedUrl.toString());

  // Request search based on the page type on block load
  if (config.urlpath || productSkus.length) {
    // If it's a category page (or a curated list of SKUs)...
    await search({
      phrase: '', // search all products in the category
      currentPage: searchState.currentPage,
      pageSize,
      // position only exists inside a category; a SKU-only list keeps the default order
      sort: searchState?.sort?.length ? searchState.sort
        : (config.urlpath ? [{ attribute: 'position', direction: 'DESC' }] : []),
      filter: [
        ...(config.urlpath ? [{ attribute: 'categoryPath', eq: config.urlpath }] : []), // category
        ...(productSkus.length ? [{ attribute: 'sku', in: productSkus }] : []), // curated SKUs
        // Always add visibility filter to the request
        visibilityFilter,
        ...userFilters,
      ],
    }).catch(() => {
      console.error('Error searching for products');
    });
  } else {
    // Search page: dropin uses only the request (no URL parsing).
    await search({
      phrase: searchState.phrase,
      currentPage: searchState.currentPage,
      pageSize,
      sort: searchState.sort,
      // Always add visibility filter to the request
      filter: [visibilityFilter, ...userFilters],
    }).catch((e) => {
      console.error('Error searching for products', e);
    });
  }

  const requiresPdpConfiguration = (product) => product.typename === 'ComplexProductView'
    || product.attributes?.some((attr) => attr.name === 'ac_giftcard');

  const getAddToCartButton = (product) => {
    const productName = product.name || product.sku;
    const addToCartLabel = `${labels.Global?.AddProductToCart} ${productName}`;

    if (requiresPdpConfiguration(product)) {
      const button = document.createElement('div');
      UI.render(Button, {
        'aria-label': addToCartLabel,
        children: labels.Global?.AddProductToCart,
        icon: Icon({ source: 'Cart' }),
        href: getProductLink(product.urlKey, product.sku),
        variant: 'primary',
      })(button);
      return button;
    }
    const button = document.createElement('div');
    UI.render(Button, {
      'aria-label': addToCartLabel,
      children: labels.Global?.AddProductToCart,
      icon: Icon({ source: 'Cart' }),
      onClick: () => cartApi.addProductsToCart([{ sku: product.sku, quantity: 1 }]),
      variant: 'primary',
      disabled: !product.inStock,
    })(button);
    return button;
  };

  // "builder": the card opens the product builder drawer (configure + add without leaving the list)
  // format follows the Commerce currency: CLP "$16.900", USD "$17.99"
  const formatPrice = (value, currency = 'USD') => (currency === 'CLP'
    ? `$${new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 }).format(value)}`
    : new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value));
  const getBuilderButton = (product) => {
    const simple = product.price?.final?.amount?.value;
    const from = product.priceRange?.minimum?.final?.amount?.value;
    const currency = product.price?.final?.amount?.currency
      || product.priceRange?.minimum?.final?.amount?.currency || 'USD';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'product-discovery-product-actions__builder';
    button.dataset.sku = product.sku;
    button.dataset.urlKey = product.urlKey || '';
    const priceText = simple != null ? formatPrice(simple, currency)
      : `${labels.Global?.PriceFrom ?? 'Desde'} ${formatPrice(from ?? 0, currency)}`;
    button.textContent = (simple != null || from != null) ? priceText : (labels.Global?.OrderNow ?? 'Pedir');
    button.setAttribute('aria-label', `${labels.Global?.OrderNow ?? 'Pedir'} ${product.name || product.sku}`);
    // Out of stock in Commerce (shown when "Display Out of Stock Products" = Yes): greyed card,
    // "Agotado" pill, builder not opened
    if (product.inStock === false) {
      const soldOut = labels.Global?.SoldOut ?? 'Agotado';
      button.disabled = true;
      button.classList.add('product-discovery-product-actions__builder--sold-out');
      button.textContent = soldOut;
      button.setAttribute('aria-label', `${product.name || product.sku}: ${soldOut}`);
    }
    return button;
  };
  const openBuilder = async (sku, urlKey) => {
    const drawerModule = '../../scripts/components/commerce-product-drawer/commerce-product-drawer.js';
    const { default: openProductDrawer } = await import(drawerModule);
    openProductDrawer({ sku, urlKey });
  };
  if (cardAction === 'builder') {
    // the whole card opens the builder (like the source); links stay in the markup for SEO and
    // for opening the product page in a new tab (modified clicks are left alone)
    $productList.addEventListener('click', (e) => {
      const modified = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      if (e.defaultPrevented || e.button !== 0 || modified) return;
      const card = e.target.closest('.dropin-product-item-card');
      const trigger = card?.querySelector('[data-sku]');
      if (!trigger) return;
      e.preventDefault();
      if (trigger.disabled) return; // sold out
      openBuilder(trigger.dataset.sku, trigger.dataset.urlKey);
    });
  }

  const getDetailsButton = (product) => {
    const button = document.createElement('div');
    UI.render(Button, {
      'aria-label': `${labels.Global?.ViewProductDetails ?? 'Ver más'} ${product.name || product.sku}`,
      children: labels.Global?.ViewProductDetails ?? 'Ver más',
      href: getProductLink(product.urlKey, product.sku),
      variant: 'primary',
      size: 'medium',
    })(button);
    return button;
  };

  await Promise.all([
    // Sort By (removed when the author turns it off)
    showSort ? provider.render(SortBy, {})($productSort) : null,

    // Pagination
    provider.render(Pagination, {
      onPageChange: () => {
        // scroll to the top of the page
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    })($pagination),

    // View Facets Button + Facets (removed when the author turns facets off)
    showFacets ? UI.render(Button, {
      children: labels.Global?.Filters,
      icon: Icon({ source: 'Burger' }),
      variant: 'secondary',
      onClick: () => {
        $facets.classList.toggle('search__facets--visible');
      },
    })($viewFacets) : null,

    showFacets ? provider.render(Facets, {})($facets) : null,
    // Product List
    provider.render(SearchResults, {
      routeProduct: (product) => getProductLink(product.urlKey, product.sku),
      slots: {
        ProductImage: (ctx) => {
          const { product, defaultImageProps } = ctx;
          const anchorWrapper = document.createElement('a');
          anchorWrapper.className = 'product-list-page__image-link';
          anchorWrapper.href = getProductLink(product.urlKey, product.sku);
          anchorWrapper.setAttribute('aria-label', product.name || product.sku);

          tryRenderAemAssetsImage(ctx, {
            alias: product.sku,
            imageProps: defaultImageProps,
            wrapper: anchorWrapper,
            params: {
              width: defaultImageProps.width,
              height: defaultImageProps.height,
            },
          });
          // "sello" from the Commerce attribute pj_badge (e.g. "Más vendida")
          const badge = createBadge(product.attributes, 'product-list-page__badge');
          if (badge) ctx.appendChild(badge);
        },
        ProductActions: (ctx) => {
          const actionsWrapper = document.createElement('div');
          actionsWrapper.className = 'product-discovery-product-actions';
          if (cardAction === 'builder') {
            actionsWrapper.appendChild(getBuilderButton(ctx.product));
            // replaceWith: the actions area has no native content to keep; it is fully authored.
            ctx.replaceWith(actionsWrapper);
            return;
          }
          if (cardAction === 'details') {
            const detailsBtn = getDetailsButton(ctx.product);
            detailsBtn.className = 'product-discovery-product-actions__details';
            actionsWrapper.appendChild(detailsBtn);
            // replaceWith: the actions area has no native content to keep; it is fully authored
            // (same as the boilerplate add-to-cart actions below).
            ctx.replaceWith(actionsWrapper);
            return;
          }
          // Add to Cart Button
          const addToCartBtn = getAddToCartButton(ctx.product);
          addToCartBtn.className = 'product-discovery-product-actions__add-to-cart';
          // Wishlist Button
          const $wishlistToggle = document.createElement('div');
          $wishlistToggle.classList.add('product-discovery-product-actions__wishlist-toggle');
          wishlistRender.render(WishlistToggle, {
            product: ctx.product,
            variant: 'tertiary',
          })($wishlistToggle);
          actionsWrapper.appendChild(addToCartBtn);
          actionsWrapper.appendChild($wishlistToggle);
          // replaceWith: boilerplate actions (add to cart + wishlist) replace the empty slot.
          ctx.replaceWith(actionsWrapper);
        },
      },
    })($productList),
  ]);

  // Listen for search results (event is fired before the block is rendered; eager: true)
  events.on('search/result', (payload) => {
    const totalCount = payload.result?.totalCount || 0;

    block.classList.toggle('product-list-page--empty', totalCount === 0);

    // Results Info
    if (showResultsCount) {
      const resultsLabel = labels.Global?.SearchResultsCount ?? '{count} resultados';
      const count = resultsLabel.replace('{count}', totalCount);
      $resultInfo.textContent = '';
      if (payload.request?.phrase) {
        const strong = document.createElement('strong');
        strong.textContent = `"${payload.request.phrase}"`;
        $resultInfo.append(`${count} ${labels.Global?.SearchResultsFor ?? 'para'} `, strong);
      } else {
        $resultInfo.append(count);
      }
    }

    // Update the view facets button with the number of filters
    const viewFacetsButton = $viewFacets.querySelector('button');
    if (viewFacetsButton && payload.request.filter.length > 0) {
      viewFacetsButton.setAttribute('data-count', payload.request.filter.length);
    } else if (viewFacetsButton) {
      viewFacetsButton.removeAttribute('data-count');
    }
  }, { eager: true });

  // Listen for search results (event is fired after the block is rendered; eager: false)
  // URL is owned by this project; update it when search state changes.
  events.on('search/result', (payload) => {
    const url = new URL(window.location.href);
    applySearchStateToUrl(url, payload.request);
    window.history.pushState({}, '', url.toString());
  }, { eager: false });
}
