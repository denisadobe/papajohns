/* eslint-disable */
/* global WebImporter */

/**
 * cards-promo parser (papajohns.cl home promos slider, Embla).
 * Source: div._embla_rymlo_2101 ... div._embla__slide_rymlo_2132 > ... a[href^="/order-builder/"] > img
 * Output: one row per card: [image, title link to /order-builder/...].
 * The source link wraps only the image (no text), so the title link is
 * rebuilt on the visible title from the link title / image alt.
 */
const FALLBACK = [
  { title: 'Box Navideña', href: '/order-builder/box-navideña-838' },
  { title: 'La Favorita del Pascuero 🎅🏼', href: '/order-builder/la-favorita-del-pascuero-🎅🏼-833' },
  { title: 'Pizza del Mes Familiar The Works', href: '/order-builder/pizza-del-mes-familiar-the-works-512' },
];

export default function parse(element, { document }) {
  const cells = [];
  const seen = new Set();

  let slides = [...element.querySelectorAll('div[class*="_embla__slide_"]')];
  if (!slides.length) slides = [...element.querySelectorAll('img')].map((img) => img.parentElement);

  let index = 0;
  slides.forEach((slide) => {
    const img = slide.querySelector('img');
    if (!img) return;
    const src = img.getAttribute('src');
    if (!src || seen.has(src)) return; // de-duplicate cloned slides
    seen.add(src);

    const fallback = FALLBACK[index] || {};
    index += 1;
    const srcLink = slide.querySelector('a[href]');
    const title = ((srcLink && srcLink.getAttribute('title')) || img.getAttribute('alt') || fallback.title || '').trim();
    const href = (srcLink && srcLink.getAttribute('href')) || fallback.href;
    if (!(img.getAttribute('alt') || '').trim() && title) img.setAttribute('alt', title);

    const textCell = [];
    if (title) {
      const p = document.createElement('p');
      if (href) {
        const a = document.createElement('a');
        a.href = href;
        a.textContent = title;
        p.append(a);
      } else {
        p.textContent = title;
      }
      textCell.push(p);
    }

    cells.push([img, textCell]);
  });

  const block = WebImporter.Blocks.createBlock(document, { name: 'cards-promo', cells });
  element.replaceWith(block);
}
