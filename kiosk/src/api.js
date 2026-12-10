/*
 * Headless calls of the kiosk:
 *  - Adobe Commerce (one GraphQL endpoint: Catalog Service for products, Commerce for the cart)
 *  - App Builder (papajohns-stores): the pizzería of this kiosk
 */
const ENDPOINT = import.meta.env.VITE_COMMERCE_ENDPOINT;
const STORES = (import.meta.env.VITE_STORES_ENDPOINT || '').replace(/\/$/, '');

const HEADERS = {
  'Content-Type': 'application/json',
  Store: 'default',
  'Magento-Store-Code': 'main_website_store',
  'Magento-Store-View-Code': 'default',
  'Magento-Website-Code': 'base',
};

/* every call is announced (kiosk:api) so the simulator panel can show it live */
function announce(detail) {
  window.dispatchEvent(new CustomEvent('kiosk:api', { detail: { at: new Date(), ...detail } }));
}

export async function gql(query, variables = {}) {
  const op = query.match(/{\s*(\w+)/)?.[1] || 'graphql';
  const kind = /^\s*mutation/.test(query) ? 'mutation' : 'query';
  const started = performance.now();
  try {
    const res = await fetch(ENDPOINT, { method: 'POST', headers: HEADERS, body: JSON.stringify({ query, variables }) });
    const json = await res.json();
    if (json.errors?.length) {
      const error = new Error(json.errors[0].message);
      error.errors = json.errors;
      throw error;
    }
    announce({ service: 'Commerce', op, kind, ms: Math.round(performance.now() - started), ok: true });
    return json.data;
  } catch (e) {
    announce({ service: 'Commerce', op, kind, ms: Math.round(performance.now() - started), ok: false });
    throw e;
  }
}

/* ---------- catalog (Catalog Service) ---------- */

const PRODUCT_FIELDS = `
  __typename sku name urlKey inStock shortDescription
  images { url roles }
  attributes(roles: []) { name value }
  ... on SimpleProductView { price { final { amount { value currency } } } }
  ... on ComplexProductView {
    priceRange { minimum { final { amount { value currency } } } }
    options {
      id title required multi
      values {
        id title inStock
        ... on ProductViewOptionValueProduct {
          quantity isDefault canEditQuantity
          product { sku name price { final { amount { value currency } } } }
        }
      }
    }
  }
`;

export async function categoryProducts(category) {
  const data = await gql(`query($filter: [SearchClauseInput!]) {
    productSearch(phrase: "", page_size: 40, filter: $filter) {
      items { productView { ${PRODUCT_FIELDS} } }
    }
  }`, { filter: [{ attribute: 'categoryPath', eq: category }] });
  return (data.productSearch?.items ?? []).map((i) => i.productView).filter(Boolean);
}

export async function productsBySku(skus) {
  const data = await gql(`query($skus: [String]) { products(skus: $skus) { ${PRODUCT_FIELDS} } }`, { skus });
  return data.products ?? [];
}

const LINK_FIELDS = `
  __typename sku name inStock images { url roles }
  ... on SimpleProductView { price { final { amount { value currency } } } }
`;

/**
 * Commerce Cross-Sells of a product and of each of its option values (e.g. the size products
 * TAM-IND, TAM-FAM…, set in the admin), in one request.
 */
export async function crossSells(sku) {
  const data = await gql(`query($skus: [String]) {
    products(skus: $skus) {
      links(linkTypes: ["crosssell"]) { product { ${LINK_FIELDS} } }
      ... on ComplexProductView {
        options { values { title ... on ProductViewOptionValueProduct {
          product { sku links(linkTypes: ["crosssell"]) { product { ${LINK_FIELDS} } } }
        } } }
      }
    }
  }`, { skus: [sku] });
  const p = data.products?.[0];
  const linked = (links) => (links ?? []).map((l) => l.product).filter(Boolean);
  return {
    products: linked(p?.links),
    options: (p?.options ?? []).flatMap((o) => o.values ?? [])
      .map((v) => ({
        sku: v.product?.sku,
        title: String(v.title || '').trim().toLowerCase(),
        products: linked(v.product?.links),
      }))
      .filter((v) => v.sku && v.products.length),
  };
}

/* ---------- cart (Commerce) ---------- */

const CART_FIELDS = `
  id total_quantity
  applied_coupons { code }
  prices {
    grand_total { value currency }
    subtotal_excluding_tax { value currency }
    discounts { label amount { value currency } }
  }
  itemsV2 {
    items {
      uid quantity
      product { sku name }
      prices { row_total { value currency } }
      ... on BundleCartItem { bundle_options { label values { label quantity } } }
    }
  }
`;

export async function createCart() {
  const data = await gql('mutation { createGuestCart { cart { id } } }');
  return data.createGuestCart.cart.id;
}

export async function getCart(cartId) {
  const data = await gql(`query($id: String!) { cart(cart_id: $id) { ${CART_FIELDS} } }`, { id: cartId });
  return data.cart;
}

export async function addToCart(cartId, item) {
  const data = await gql(`mutation($id: String!, $items: [CartItemInput!]!) {
    addProductsToCart(cartId: $id, cartItems: $items) {
      user_errors { code message }
      cart { ${CART_FIELDS} }
    }
  }`, { id: cartId, items: [item] });
  const { user_errors: errors, cart } = data.addProductsToCart;
  if (errors?.length) throw new Error(errors[0].message);
  return cart;
}

export async function updateQuantity(cartId, uid, quantity) {
  if (quantity <= 0) {
    const data = await gql(`mutation($id: String!, $uid: ID!) {
      removeItemFromCart(input: { cart_id: $id, cart_item_uid: $uid }) { cart { ${CART_FIELDS} } }
    }`, { id: cartId, uid });
    return data.removeItemFromCart.cart;
  }
  const data = await gql(`mutation($id: String!, $uid: ID!, $q: Float!) {
    updateCartItems(input: { cart_id: $id, cart_items: [{ cart_item_uid: $uid, quantity: $q }] }) {
      cart { ${CART_FIELDS} }
    }
  }`, { id: cartId, uid, q: quantity });
  return data.updateCartItems.cart;
}

/** Discount coupon (Commerce Cart Price Rules), e.g. BIENVENIDA10. Messages in Spanish. */
export async function applyCoupon(cartId, code) {
  try {
    const data = await gql(`mutation($id: String!, $code: String!) {
      applyCouponToCart(input: { cart_id: $id, coupon_code: $code }) { cart { ${CART_FIELDS} } }
    }`, { id: cartId, code });
    return data.applyCouponToCart.cart;
  } catch (e) {
    const msg = String(e.message || '');
    if (/already applied/i.test(msg)) throw new Error('Ya tienes un cupón aplicado. Quítalo para usar otro.');
    if (/isn't valid|not valid|invalid|doesn't exist|does not exist/i.test(msg)) throw new Error('Este cupón no es válido o ya fue usado.');
    throw new Error('No pudimos aplicar el cupón. Pide ayuda en el mesón.');
  }
}

export async function removeCoupon(cartId) {
  const data = await gql(`mutation($id: String!) {
    removeCouponFromCart(input: { cart_id: $id }) { cart { ${CART_FIELDS} } }
  }`, { id: cartId });
  return data.removeCouponFromCart.cart;
}

/**
 * Pickup order at this pizzería, paid at the counter ("Pago al recibir").
 * Commerce needs an email and a shipping address: the pizzería's own address is used.
 */
export async function placePickupOrder(cartId, {
  name, phone, store, payment = 'cashondelivery', mode = '',
}) {
  const [firstname, ...rest] = String(name).trim().split(/\s+/);
  const address = {
    firstname: firstname || 'Cliente',
    lastname: rest.join(' ') || 'Totem',
    // 2nd street line: where the order comes from and "comer aquí / para llevar" (visible in the admin)
    street: [String(store.address || store.name).replace(/\s*\(demo\)\s*$/i, ''), ['Totem', mode].filter(Boolean).join(' · ')],
    city: store.comuna || 'Santiago',
    region_id: 681, // Región Metropolitana de Santiago
    postcode: '7500000',
    country_code: 'CL',
    telephone: phone || '+56200000000',
    save_in_address_book: false,
  };
  const email = `totem.${store.id || 'local'}@papajohns-demo.cl`;
  await gql('mutation($id: String!, $email: String!) { setGuestEmailOnCart(input: { cart_id: $id, email: $email }) { cart { id } } }', { id: cartId, email });
  await gql('mutation($id: String!, $a: CartAddressInput!) { setShippingAddressesOnCart(input: { cart_id: $id, shipping_addresses: [{ address: $a }] }) { cart { id } } }', { id: cartId, a: address });
  await gql('mutation($id: String!, $a: CartAddressInput!) { setBillingAddressOnCart(input: { cart_id: $id, billing_address: { address: $a } }) { cart { id } } }', { id: cartId, a: address });
  await gql('mutation($id: String!) { setShippingMethodsOnCart(input: { cart_id: $id, shipping_methods: [{ carrier_code: "freeshipping", method_code: "freeshipping" }] }) { cart { id } } }', { id: cartId });
  await gql('mutation($id: String!, $code: String!) { setPaymentMethodOnCart(input: { cart_id: $id, payment_method: { code: $code } }) { cart { id } } }', { id: cartId, code: payment });
  const data = await gql('mutation($id: String!) { placeOrder(input: { cart_id: $id }) { errors { code message } orderV2 { number } } }', { id: cartId });
  const { errors, orderV2 } = data.placeOrder;
  if (errors?.length) throw new Error(errors[0].message);
  return orderV2.number;
}

/* ---------- App Builder ---------- */

export async function kioskStore(storeId) {
  const started = performance.now();
  const res = await fetch(`${STORES}/coverage?mode=pickup&lat=-33.44&lng=-70.65`);
  const json = await res.json();
  announce({ service: 'App Builder', op: 'coverage (pickup)', kind: 'action', ms: Math.round(performance.now() - started), ok: res.ok });
  return (json.stores ?? []).find((s) => s.id === storeId) || json.stores?.[0] || null;
}
