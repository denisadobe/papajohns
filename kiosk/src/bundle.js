/*
 * Pizza (Commerce bundle) rules, same as the website drawer:
 *  - "Base*" options are stock control only: always selected, never shown
 *  - required options are single choices; optional ones are checkboxes
 *  - "Grupo - Item" titles are grouped under "Grupo"
 *  - price = sum of the selected items (dynamic bundle)
 */
export const isHidden = (title) => /^base\b/i.test(String(title || '').trim());

export function money(value, currency = 'USD') {
  if (currency === 'CLP') return `$${new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 }).format(value)}`;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value || 0);
}

export function imageOf(product) {
  const images = product?.images ?? [];
  const pick = ['image', 'small_image', 'thumbnail'].map((r) => images.find((i) => i.roles?.includes(r))).find(Boolean)
    || images[0];
  const url = pick?.url || '';
  return url.startsWith('//') ? `https:${url}` : url;
}

export function priceOf(product) {
  return product?.price?.final?.amount || product?.priceRange?.minimum?.final?.amount || null;
}

export function badgeOf(product) {
  const a = (product?.attributes ?? []).find((x) => x?.name === 'pj_badge');
  const value = Array.isArray(a?.value) ? a.value[0] : a?.value;
  const text = value == null ? '' : String(value).trim();
  if (!text) return null;
  let tone = 'green';
  if (/vendid|popular|top/i.test(text)) tone = 'red';
  else if (/nuev|new/i.test(text)) tone = 'lime';
  else if (/picant|spicy/i.test(text)) tone = 'orange';
  return { text, tone };
}

export function isBundle(product) {
  return product?.__typename === 'ComplexProductView' && product.options?.length
    && product.options.every((o) => o.values?.every((v) => v.product));
}

export function toModel(product) {
  return product.options.map((o) => {
    const [group, ...rest] = o.title.split(' - ');
    return {
      id: o.id,
      title: o.title,
      group: rest.length ? group.trim() : o.title.trim(),
      required: !!o.required,
      multi: !!o.multi,
      hidden: isHidden(o.title),
      values: o.values.map((v) => ({
        id: v.id,
        sku: v.product?.sku,
        title: v.title || v.product?.name,
        inStock: v.inStock !== false,
        price: v.product?.price?.final?.amount?.value ?? 0,
        isDefault: !!v.isDefault,
        quantity: Number(v.quantity) > 0 ? Number(v.quantity) : 1,
      })),
    };
  });
}

export function initialSelection(model) {
  const selection = new Map();
  model.forEach((o) => {
    const chosen = new Map();
    o.values.filter((v) => v.isDefault && v.inStock).forEach((v) => {
      if (o.multi || !chosen.size) chosen.set(v.id, v.quantity);
    });
    if (o.hidden && o.required && !chosen.size) {
      const v = o.values.find((x) => x.inStock);
      if (v) chosen.set(v.id, v.quantity);
    }
    selection.set(o.id, chosen);
  });
  return selection;
}

export function total(model, selection) {
  return model.reduce((sum, o) => {
    const chosen = selection.get(o.id);
    return sum + o.values.filter((v) => chosen.has(v.id)).reduce((s, v) => s + v.price * chosen.get(v.id), 0);
  }, 0);
}

export function missingRequired(model, selection) {
  return model.find((o) => o.required && !selection.get(o.id).size) || null;
}

export function soldOut(product, model) {
  return product.inStock === false || model.some((o) => o.hidden && o.required && !o.values.some((v) => v.inStock));
}

// Catalog Service value ids are base64("bundle/<option>/<selection>/<qty>")
export function cartOptionUids(selection) {
  const uids = [];
  selection.forEach((chosen) => chosen.forEach((qty, id) => {
    try {
      const parts = atob(id).split('/');
      if (parts[0] === 'bundle' && parts.length >= 4) {
        parts[3] = String(qty);
        uids.push(btoa(parts.join('/')));
        return;
      }
    } catch (e) { /* keep the id as is */ }
    uids.push(id);
  }));
  return uids;
}

/** Visible groups: consecutive options with the same group name are merged. */
export function groups(model) {
  const out = [];
  model.filter((o) => !o.hidden).forEach((o) => {
    const last = out[out.length - 1];
    if (last && last.name === o.group && !o.required && !last.required) last.options.push(o);
    else out.push({ name: o.group, required: o.required, options: [o] });
  });
  return out;
}
