/*
 * Pizza (bundle) details for a cart item, one line per option:
 *   Tamaño: Familiar
 *   Tipo de masa: Tradicional
 *   Carnes: Pepperoni, Jamón doble
 * Used in the cart drop-in's ProductAttributes slot (mini-cart, cart page, checkout summary).
 *  - options whose title starts with "Base" are stock control only and are not shown
 *  - items with quantity 2 get the "doble" suffix
 * Quantities come from the cart model transformer (scripts/initializers/cart.js), which reads the
 * `quantity` field added to the cart fragment in build.mjs.
 */
import { events } from '@dropins/tools/event-bus.js';

const isHidden = (label) => /^base\b/i.test(String(label ?? '').trim());

function rows(item, doubleLabel) {
  const summary = events.lastPayload('cart/data')?.bundleSummaries?.[item.uid];
  if (summary) {
    return summary
      .filter((option) => !isHidden(option.label))
      .map((option) => ({
        label: option.label,
        value: option.values
          .map((v) => (v.quantity > 1 ? `${v.label} ${doubleLabel}` : v.label))
          .join(', '),
      }))
      .filter((r) => r.value);
  }
  // fallback: the drop-in model (labels only)
  return Object.entries(item.bundleOptions ?? {})
    .filter(([optionLabel]) => !isHidden(optionLabel))
    .map(([label, value]) => ({ label, value }));
}

/**
 * Appends the details to a cart item slot. Does nothing for non-bundle items.
 * @param {object} ctx slot context with `item`
 * @param {object} labels placeholders
 */
export default function renderBundleSummary(ctx, labels) {
  if (!ctx?.item?.bundleOptions) return;
  const doubleLabel = (labels?.Global?.PortionDouble ?? 'Doble').toLowerCase();
  const list = document.createElement('ul');
  list.className = 'bundle-summary';
  ctx.appendChild(list);
  // onRender also runs on the first render
  ctx.onRender((next) => {
    if (!next?.item) return;
    list.textContent = '';
    rows(next.item, doubleLabel).forEach(({ label, value }) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'bundle-summary__label';
      name.textContent = `${label}:`;
      li.append(name, ` ${value}`);
      list.append(li);
    });
  });
}
