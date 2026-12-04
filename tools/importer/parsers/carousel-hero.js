/* eslint-disable */
/* global WebImporter */

/**
 * carousel-hero parser (papajohns.cl home hero banner carousel).
 * Source: div._carousel-container_1be5a_2124 > ... div._slide_1bpp0_182 > div > img
 * Output: one row per slide: [image, ''] (no links in source).
 */
const FALLBACK_ALTS = [
  'XL WEEK!',
  'Palitos de canela',
  'Box Navidad',
  'Pizza del Mes Familiar The Works',
  'Pizza por mitades',
];

export default function parse(element, { document }) {
  const cells = [];
  const seen = new Set();

  let slides = [...element.querySelectorAll('div[class*="_slide_1bpp0_"]')];
  if (!slides.length) slides = [...element.querySelectorAll('img')].map((img) => img.parentElement);

  let index = 0;
  slides.forEach((slide) => {
    const img = slide.querySelector('img');
    if (!img) return;
    const src = img.getAttribute('src');
    if (!src || seen.has(src)) return; // de-duplicate looped/cloned slides
    seen.add(src);
    if (!(img.getAttribute('alt') || '').trim() && FALLBACK_ALTS[index]) {
      img.setAttribute('alt', FALLBACK_ALTS[index]);
    }
    index += 1;
    cells.push([img, '']);
  });

  const block = WebImporter.Blocks.createBlock(document, { name: 'carousel-hero', cells });
  element.replaceWith(block);
}
