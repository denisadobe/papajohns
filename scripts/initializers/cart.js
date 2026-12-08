import { initializers } from '@dropins/tools/initializer.js';
import { initialize, setEndpoint } from '@dropins/storefront-cart/api.js';
import { getConfigValue } from '@dropins/tools/lib/aem/configs.js';
import { initializeDropin } from './index.js';
import { CORE_FETCH_GRAPHQL, fetchPlaceholders } from '../commerce.js';

// Instances without the Magento_SalesRuleFreeGiftGraphQl backend module must not
// enable this, so it's opt-in per site via the commerce-free-gifts-enabled config key.
function isFreeGiftsEnabled() {
  const value = getConfigValue('commerce-free-gifts-enabled');
  return value === true || (typeof value === 'string' && value.toLowerCase() === 'true');
}

await initializeDropin(async () => {
  // Set Fetch GraphQL (Core)
  setEndpoint(CORE_FETCH_GRAPHQL);

  // Fetch placeholders
  const labels = await fetchPlaceholders('placeholders/cart.json');

  const langDefinitions = {
    default: {
      ...labels,
    },
  };

  // Initialize cart
  return initializers.mountImmediately(initialize, {
    langDefinitions,
    models: {
      CartModel: {
        // Pizza bundles: keep each bundle item's quantity ("Doble" = 2), which the default
        // model drops. Read by scripts/components/commerce-bundle-summary.
        transformer: (data) => ({
          bundleSummaries: Object.fromEntries((data?.itemsV2?.items ?? data?.items ?? [])
            .filter((item) => item?.__typename === 'BundleCartItem' && item.bundle_options?.length)
            .map((item) => [item.uid, item.bundle_options.map((option) => ({
              label: option.label,
              values: (option.values ?? [])
                .map((v) => ({ label: v.label, quantity: v.quantity ?? 1 })),
            }))])),
        }),
      },
    },
    features: {
      isFreeGiftsCartPriceRulesEnabled: isFreeGiftsEnabled(),
    },
  });
})();
