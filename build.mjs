import { overrideGQLOperations } from '@dropins/build-tools/gql-extend.js';

overrideGQLOperations([
  // ACCS does not have Downloadable Items
  {
    npm: '@dropins/storefront-cart',
    skipFragments: ['DOWNLOADABLE_CART_ITEMS_FRAGMENT'],
    operations: [
      // Pizza bundles: the quantity of each bundle item ("Doble" = 2), used for the cart
      // item summary (see scripts/initializers/cart.js and blocks/commerce-mini-cart)
      `
      fragment CART_ITEM_FRAGMENT on CartItemInterface {
        ... on BundleCartItem {
          bundle_options {
            uid
            values {
              uid
              quantity
            }
          }
        }
      }
      `,
    ],
  },
  {
    npm: '@dropins/storefront-order',
    skipFragments: ['DOWNLOADABLE_ORDER_ITEMS_FRAGMENT'],
    operations: [],
  },
  // {
  //   npm: '@dropins/storefront-checkout',
  //   operations: [],
  // },
  // {
  //   npm: '@dropins/storefront-pdp',
  //   operations: [
  //     `
  //     fragment PRODUCT_FRAGMENT on ProductView {
  //       lowStock
  //     }
  //     `,
  //   ],
  // },
]);
