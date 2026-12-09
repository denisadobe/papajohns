/*
 * Product badge ("sello") from Commerce product attributes:
 *   pj_badge        dropdown, the text shown (e.g. "Más vendida", "Nueva", "Picante 🌶")
 *   pj_badge_color  optional text, a CSS color (e.g. "#ba151a") to override the default tone
 * Tones by keyword: más vendida/top -> red, nueva -> lime, picante -> orange, others -> green.
 */
const TONES = [
  [/vendid|popular|top|favorit/i, 'red'],
  [/nuev|new/i, 'lime'],
  [/picant|spicy|hot/i, 'orange'],
];

function attr(attributes, name) {
  const a = (attributes ?? []).find((x) => x?.name === name);
  const value = Array.isArray(a?.value) ? a.value[0] : a?.value;
  return value == null ? '' : String(value).trim();
}

/** @returns {{ text: string, tone: string, color: string } | null} */
export function getBadge(attributes) {
  const text = attr(attributes, 'pj_badge');
  if (!text || /^(no|none|ninguno|-)$/i.test(text)) return null;
  const tone = TONES.find(([re]) => re.test(text))?.[1] || 'green';
  const color = attr(attributes, 'pj_badge_color');
  return { text, tone, color: /^#[0-9a-f]{3,8}$|^[a-z]+$/i.test(color) ? color : '' };
}

/** Creates the badge element, or null when the product has none. */
export default function createBadge(attributes, className = '') {
  const badge = getBadge(attributes);
  if (!badge) return null;
  const el = document.createElement('span');
  el.className = `product-badge product-badge--${badge.tone} ${className}`.trim();
  el.textContent = badge.text;
  if (badge.color) el.style.setProperty('--product-badge-bg', badge.color);
  return el;
}
