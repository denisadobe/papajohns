/* eslint-disable */
/* global WebImporter */

/**
 * cards-category parser (papajohns.cl home category tiles).
 * Source: div._categoriesWithImages_4roo2_5 > div._category_4roo2_11 > img
 * The tiles have the label baked into the image (no text, no links), so a
 * title + link is added per tile in source order.
 * Output: one row per tile: [image, title link].
 */
const CATEGORIES = [
  { title: 'Promociones', href: '/promociones/' },
  { title: 'Pizzas', href: '/pizzas/' },
  { title: 'Acompañamientos', href: '/acompanamientos/' },
  { title: 'Bebidas', href: '/bebidas/' },
  { title: 'Postres', href: '/postres/' },
  { title: 'Extras', href: '/extras/' },
];

export default function parse(element, { document }) {
  const cells = [];

  let tiles = [...element.querySelectorAll(':scope > div[class*="_category_4roo2_"]')];
  if (!tiles.length) tiles = [...element.querySelectorAll('img')].map((img) => img.parentElement);

  tiles.forEach((tile, i) => {
    const img = tile.querySelector('img');
    if (!img) return;
    const category = CATEGORIES[i];
    const srcLink = tile.querySelector('a[href]');
    const title = (category && category.title) || (img.getAttribute('alt') || '').trim();
    const href = (category && category.href) || (srcLink && srcLink.getAttribute('href'));
    if (title) img.setAttribute('alt', title);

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

  const block = WebImporter.Blocks.createBlock(document, { name: 'cards-category', cells });
  element.replaceWith(block);
}
