/*
 * Checkout side of "¿Delivery o retiro?" (see fulfillment.js):
 *  - address form defaults: the delivery address chosen in the bar, or the pizzería address for
 *    pickup (Commerce needs a shipping address; for pickup the fields are hidden)
 *  - a summary card on top of the form with a "Cambiar" link
 *  - the matching shipping method (Delivery = flat rate, Retiro = free shipping) is selected
 * Uses the form's default values and the shipping methods container only.
 */
import { getFulfillment, openFulfillment } from './fulfillment.js';

// Santiago demo: every pizzería and address is in Región Metropolitana (Commerce region id)
const REGION_RM = { region: 'Región Metropolitana de Santiago', regionCode: 'CL-RM', regionId: 681 };
const DEFAULT_POSTCODE = '7500000';
const METHODS = {
  delivery: { carrierCode: 'flatrate', methodCode: 'flatrate' },
  pickup: { carrierCode: 'freeshipping', methodCode: 'freeshipping' },
};

const clean = (value) => String(value || '').replace(/\s*\(demo\)\s*$/i, '').trim();
const postcode = (value) => (String(value || '').replace(/\D/g, '').slice(0, 7) || DEFAULT_POSTCODE);

/** Address form values (account AddressForm format) for the current choice, or null. */
export function fulfillmentAddressDefaults() {
  const f = getFulfillment();
  if (!f?.store) return null;
  if (f.mode === 'pickup') {
    return {
      countryCode: 'CL',
      street: clean(f.store.address) || f.store.name,
      city: f.store.comuna || 'Santiago',
      postcode: DEFAULT_POSTCODE,
      region: REGION_RM,
    };
  }
  if (f.mode === 'delivery' && f.address) {
    return {
      countryCode: 'CL',
      street: f.address.street || f.address.label,
      city: f.address.comuna || f.address.city || 'Santiago',
      postcode: postcode(f.address.postcode),
      region: REGION_RM,
    };
  }
  return null;
}

/** Card on top of the shipping form + mode class on the block + shipping method selection. */
export function applyCheckoutFulfillment(block, $shippingForm, labels = {}) {
  const f = getFulfillment();
  if (!f?.store || !$shippingForm) return;
  const t = (key, fallback) => labels?.Global?.[key] ?? fallback;

  block.classList.add(`commerce-checkout--${f.mode}`);

  const card = document.createElement('div');
  card.className = `checkout__fulfillment checkout__fulfillment--${f.mode}`;
  const title = document.createElement('p');
  title.className = 'checkout__fulfillment-title';
  const detail = document.createElement('p');
  detail.className = 'checkout__fulfillment-detail';
  if (f.mode === 'pickup') {
    title.textContent = `${t('FulfillmentPickupAt', 'Retiro en')} ${f.store.name}`;
    detail.textContent = [clean(f.store.address), f.store.hours].filter(Boolean).join(' · ');
  } else {
    title.textContent = `${t('FulfillmentDeliveryTo', 'Delivery a')} ${f.address?.street || f.address?.label}`;
    detail.textContent = `${t('FulfillmentServedBy', 'Te atiende')} ${f.store.name} · ${f.store.etaMinutes} min`;
  }
  const change = document.createElement('button');
  change.type = 'button';
  change.className = 'checkout__fulfillment-change';
  change.textContent = t('FulfillmentChange', 'Cambiar');
  change.addEventListener('click', () => openFulfillment());
  // a new choice rebuilds the form with the new defaults
  window.addEventListener('pj:fulfillment', () => window.location.reload());
  const text = document.createElement('div');
  text.append(title, detail);
  card.append(text, change);
  $shippingForm.before(card);

  // select the matching shipping method in the shipping methods container (as a click would),
  // so the container keeps its own state and saves the choice on the cart
  const value = `${METHODS[f.mode].carrierCode} - ${METHODS[f.mode].methodCode}`;
  const $delivery = block.querySelector('.checkout__delivery');
  let done = false;
  const pick = () => {
    const input = $delivery?.querySelector(`input[type="radio"][value="${value}"]`);
    if (!input || done) return;
    done = true;
    if (!input.checked) input.click();
  };
  if ($delivery) {
    const observer = new MutationObserver(pick);
    observer.observe($delivery, { childList: true, subtree: true });
    // stop helping once the shopper changes it themselves
    $delivery.addEventListener('change', (e) => {
      if (e.isTrusted) { done = true; observer.disconnect(); }
    });
    pick();
  }
}

/**
 * "Tarjeta" (an offline method in this demo store): card fields for the demo. Nothing is sent or
 * stored; the order is paid on delivery or pickup. A real card form needs Adobe Payment Services.
 */
export function renderDemoCardForm(ctx, labels = {}) {
  const t = (key, fallback) => labels?.Global?.[key] ?? fallback;
  const form = document.createElement('div');
  form.className = 'checkout-demo-card';
  form.innerHTML = `
    <label class="checkout-demo-card__field checkout-demo-card__field--full">
      <span></span><input type="text" autocomplete="off" inputmode="numeric" maxlength="19" placeholder="0000 0000 0000 0000">
    </label>
    <label class="checkout-demo-card__field checkout-demo-card__field--full">
      <span></span><input type="text" autocomplete="off" placeholder="Nombre Apellido">
    </label>
    <label class="checkout-demo-card__field">
      <span></span><input type="text" autocomplete="off" inputmode="numeric" maxlength="5" placeholder="MM/AA">
    </label>
    <label class="checkout-demo-card__field">
      <span></span><input type="password" autocomplete="off" inputmode="numeric" maxlength="4" placeholder="CVV">
    </label>
    <p class="checkout-demo-card__note"></p>`;
  const [number, name, expiry, cvv] = form.querySelectorAll('span');
  number.textContent = t('CardNumber', 'Número de tarjeta');
  name.textContent = t('CardName', 'Nombre en la tarjeta');
  expiry.textContent = t('CardExpiry', 'Vencimiento');
  cvv.textContent = t('CardCvv', 'CVV');
  form.querySelector('.checkout-demo-card__note').textContent = t('CardDemoNote', 'Pago con tarjeta al recibir tu pedido (demo).');
  const [numberInput, , expiryInput] = form.querySelectorAll('input');
  numberInput.addEventListener('input', () => {
    numberInput.value = numberInput.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ');
  });
  expiryInput.addEventListener('input', () => {
    const v = expiryInput.value.replace(/\D/g, '').slice(0, 4);
    expiryInput.value = v.length > 2 ? `${v.slice(0, 2)}/${v.slice(2)}` : v;
  });
  ctx.replaceHTML(form);
}
