import { render as provider } from '@dropins/storefront-cart/render.js';
import MiniCart from '@dropins/storefront-cart/containers/MiniCart.js';
import { events } from '@dropins/tools/event-bus.js';
import { tryRenderAemAssetsImage } from '@dropins/tools/lib/aem/assets.js';
import {
  InLineAlert,
  Icon,
  provider as UI,
  Button,
} from '@dropins/tools/components.js';
import { h } from '@dropins/tools/preact.js';

import createModal from '../modal/modal.js';
import createMiniPDP from '../../scripts/components/commerce-mini-pdp/commerce-mini-pdp.js';
import renderBundleSummary from '../../scripts/components/commerce-bundle-summary/commerce-bundle-summary.js';

// Initializers
import '../../scripts/initializers/cart.js';

import { readBlockConfig } from '../../scripts/aem.js';
import {
  fetchPlaceholders,
  rootLink,
  getProductLink,
  renderCartItemPromotions,
} from '../../scripts/commerce.js';

export default async function decorate(block) {
  const {
    'start-shopping-url': startShoppingURL = '',
    'cart-url': cartURL = '',
    'checkout-url': checkoutURL = '',
    'enable-updating-product': enableUpdatingProduct = 'false',
    'undo-remove-item': undo = 'false',
    'enable-item-quantity-update': enableQuantityUpdate = 'false',
  } = readBlockConfig(block);

  // Get translations for custom messages
  const placeholders = await fetchPlaceholders();

  const MESSAGES = {
    ADDED: placeholders?.Global?.MiniCartAddedMessage,
    UPDATED: placeholders?.Global?.MiniCartUpdatedMessage,
  };

  // Modal state
  let currentModal = null;
  let currentCartNotification = null;

  // Create a container for the update message
  const updateMessage = document.createElement('div');
  updateMessage.className = 'commerce-mini-cart__update-message';
  updateMessage.setAttribute('role', 'status');
  updateMessage.setAttribute('aria-live', 'polite');

  // Create shadow wrapper
  const shadowWrapper = document.createElement('div');
  shadowWrapper.className = 'commerce-mini-cart__message-wrapper';
  shadowWrapper.appendChild(updateMessage);

  const showMessage = (message) => {
    updateMessage.textContent = message;
    updateMessage.classList.add('commerce-mini-cart__update-message--visible');
    shadowWrapper.classList.add('commerce-mini-cart__message-wrapper--visible');
    setTimeout(() => {
      updateMessage.classList.remove(
        'commerce-mini-cart__update-message--visible',
      );
      shadowWrapper.classList.remove(
        'commerce-mini-cart__message-wrapper--visible',
      );
    }, 3000);
  };

  // Handle Edit Button Click
  async function handleEditButtonClick(cartItem) {
    try {
      // Create mini PDP content
      const miniPDPContent = await createMiniPDP(
        cartItem,
        async (_updateData) => {
          const productName = cartItem.name
            || cartItem.product?.name
            || placeholders?.Global?.CartUpdatedProductName;
          const message = placeholders?.Global?.CartUpdatedProductMessage?.replace(
            '{product}',
            productName,
          );

          // Show message in the main cart page
          const cartNotification = document.querySelector(
            '.cart__notification',
          );
          if (cartNotification) {
            // Clear any existing cart notifications
            currentCartNotification?.remove();

            currentCartNotification = await UI.render(InLineAlert, {
              heading: message,
              type: 'success',
              variant: 'primary',
              icon: h(Icon, { source: 'CheckWithCircle' }),
              'aria-live': 'assertive',
              role: 'alert',
              onDismiss: () => {
                currentCartNotification?.remove();
              },
            })(cartNotification);

            // Auto-dismiss after 5 seconds
            setTimeout(() => {
              currentCartNotification?.remove();
            }, 5000);
          }

          // Also trigger message in the mini-cart
          showMessage(message);
        },
        () => {
          if (currentModal) {
            currentModal.removeModal();
            currentModal = null;
          }
        },
      );

      currentModal = await createModal([miniPDPContent]);

      if (currentModal.block) {
        currentModal.block.setAttribute('id', 'mini-pdp-modal');
      }

      currentModal.showModal();
    } catch (error) {
      console.error('Error opening mini PDP modal:', error);

      // Show error message using mini-cart's message system
      showMessage(
        placeholders?.Global?.ProductLoadError,
      );
    }
  }

  // Add event listeners for cart updates
  events.on('cart/product/added', () => showMessage(MESSAGES.ADDED), {
    eager: true,
  });
  events.on('cart/product/updated', () => showMessage(MESSAGES.UPDATED), {
    eager: true,
  });

  // Prevent mini cart from closing when undo is enabled
  if (undo === 'true') {
    // Add event listener to prevent event bubbling from remove buttons
    block.addEventListener('click', (e) => {
      // Check if click is on a remove button or within an undo-related element
      const isRemoveButton = e.target.closest('[class*="remove"]')
        || e.target.closest('[data-testid*="remove"]')
        || e.target.closest('[class*="undo"]')
        || e.target.closest('[data-testid*="undo"]');

      if (isRemoveButton) {
        // Stop the event from bubbling up to document level
        e.stopPropagation();
      }
    });
  }

  block.innerHTML = '';

  // Render MiniCart
  const createProductLink = (product) => getProductLink(product.url.urlKey, product.topLevelSku);
  await provider.render(MiniCart, {
    routeEmptyCartCTA: startShoppingURL ? () => rootLink(startShoppingURL) : undefined,
    routeCart: cartURL ? () => rootLink(cartURL) : undefined,
    routeCheckout: checkoutURL ? () => rootLink(checkoutURL) : undefined,
    routeProduct: createProductLink,
    undo: undo === 'true',
    // +/- steppers on each item (Papa John's "Tu pedido"); 0 removes the item
    enableQuantityUpdate: enableQuantityUpdate === 'true' ? { removeOnZero: true } : false,

    slots: {
      // Drawer title from its own placeholder (Cart.MiniCart.heading, e.g. "Tu pedido"),
      // so the cart page keeps Cart.Cart.heading ("Carro de compras (n)").
      Heading: (ctx) => {
        const label = placeholders?.Cart?.MiniCart?.heading;
        if (!label) return;
        const format = (count) => label
          .replace(/\s*\(?\{count\}\)?/, count ? ` (${count})` : '')
          .trim();
        const heading = document.createElement('h2');
        heading.className = 'cart-cart-summary-list__heading-text';
        heading.textContent = format(ctx.count);
        ctx.onRender((next) => { heading.textContent = format(next.count); });
        // replaceWith: the default heading text is fixed to Cart.Cart.heading (shared with the cart page)
        ctx.replaceWith(heading);
      },

      Thumbnail: (ctx) => {
        const { item, defaultImageProps } = ctx;
        const anchorWrapper = document.createElement('a');
        anchorWrapper.href = createProductLink(item);

        tryRenderAemAssetsImage(ctx, {
          alias: item.sku,
          imageProps: defaultImageProps,
          wrapper: anchorWrapper,

          params: {
            width: defaultImageProps.width,
            height: defaultImageProps.height,
          },
        });

        if (item?.itemType === 'ConfigurableCartItem' && enableUpdatingProduct === 'true') {
          const editLinkContainer = document.createElement('div');
          editLinkContainer.className = 'cart-item-edit-container';

          const editLink = document.createElement('div');
          editLink.className = 'cart-item-edit-link';

          UI.render(Button, {
            children: placeholders?.Global?.CartEditButton,
            // Every cart item renders its own Edit button, so the accessible
            // name must include the product name to distinguish them.
            'aria-label': `${placeholders?.Global?.CartEditButton} ${item.name}`,
            variant: 'tertiary',
            size: 'medium',
            icon: h(Icon, { source: 'Edit' }),
            onClick: () => handleEditButtonClick(item),
          })(editLink);

          editLinkContainer.appendChild(editLink);
          ctx.appendChild(editLinkContainer);
        }
      },

      // pizzas (bundles): "Familiar · Masa Maestra · Pepperoni doble" instead of the
      // option list (which can't show "Doble" or hide the stock-control "Base" option)
      ProductAttributes: (ctx) => renderBundleSummary(ctx, placeholders),

      // "Agrégale más sabor": Cross-Sell products of the options chosen in the pizzas (e.g. the
      // size, latest pizza first), then of the items in the cart (fallback: Bebidas)
      ProductListFooter: (ctx) => {
        const $upsell = document.createElement('div');
        $upsell.className = 'commerce-mini-cart__upsell';
        ctx.appendChild($upsell);
        let lastKey;
        ctx.onRender(() => {
          const cart = events.lastPayload('cart/data');
          const items = cart?.items ?? [];
          const skus = [...new Set(items.map((i) => i.topLevelSku || i.sku))];
          const chosen = [...items].reverse().flatMap((i) => (cart?.bundleSummaries?.[i.uid] ?? [])
            .filter((o) => !/^base\b/i.test(String(o.label || '').trim()))
            .flatMap((o) => o.values.map((v) => v.label)));
          const key = `${skus.slice().sort().join('|')}#${chosen.join('|')}`;
          if (!skus.length || key === lastKey) return;
          lastKey = key;
          import('../../scripts/components/commerce-upsell/commerce-upsell.js')
            .then(({ default: renderUpsell }) => renderUpsell($upsell, {
              title: placeholders?.Global?.UpsellCartTitle ?? 'Agrégale más sabor',
              skus,
              exclude: skus,
              chosen,
            }));
        });
      },

      Footer: (ctx) => {
        renderCartItemPromotions(ctx);
      },
    },
  })(block);

  // Find the products container and add the message div at the top
  const productsContainer = block.querySelector('.cart-mini-cart__products');
  if (productsContainer) {
    productsContainer.insertBefore(shadowWrapper, productsContainer.firstChild);
  } else {
    console.info('Products container not found, appending message to block');
    block.appendChild(shadowWrapper);
  }

  return block;
}
