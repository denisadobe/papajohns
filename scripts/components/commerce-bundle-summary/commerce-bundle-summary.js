/*
 * One-line summary of a pizza (bundle) cart item, e.g. "Familiar · Masa Maestra · Pepperoni doble".
 * Used in the cart drop-in's ProductAttributes slot (mini-cart, cart page).
 *  - options whose title starts with "Base" are stock control only and are not shown
 *  - items with quantity 2 ("Doble") get the "doble" suffix
 * Quantities come from the cart model transformer (scripts/initializers/cart.js), which reads the
 * `quantity` field added to the cart fragment in build.mjs.
 */
import { events } from '@dropins/tools/event-bus.js';

const isHidden = (label) => /^base\b/i.test(String(label ?? '').trim());

function parts(item, doubleLabel) {
  const summary = events.lastPayload('cart/data')?.bundleSummaries?.[item.uid];
  if (summary) {
    return summary
      .filter((option) => !isHidden(option.label))
      .flatMap((option) => option.values.map((v) => (
        v.quantity > 1 ? `${v.label} ${doubleLabel}` : v.label)));
  }
  // fallback: the drop-in model (labels only)
  return Object.entries(item.bundleOptions ?? {})
    .filter(([optionLabel]) => !isHidden(optionLabel))
    .map(([, value]) => value);
}

/**
 * Appends the summary to a cart item slot. Does nothing for non-bundle items.
 * @param {object} ctx slot context with `item`
 * @param {object} labels placeholders
 */
export default function renderBundleSummary(ctx, labels) {
  if (!ctx?.item?.bundleOptions) return;
  const doubleLabel = (labels?.Global?.PortionDouble ?? 'Doble').toLowerCase();
  const line = document.createElement('p');
  line.className = 'bundle-summary';
  ctx.appendChild(line);
  // onRender also runs on the first render
  ctx.onRender((next) => {
    if (next?.item) line.textContent = parts(next.item, doubleLabel).join(' · ');
  });
}
