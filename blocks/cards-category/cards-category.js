import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * Moves Universal Editor instrumentation (data-aue-*, data-richtext-*) to another element.
 * Kept local: blocks may only import fragment/fragment.js across blocks.
 */
function moveInstrumentation(from, to) {
  if (!from || !to || from === to) return;
  [...from.attributes]
    .filter(({ name }) => name.startsWith('data-aue-') || name.startsWith('data-richtext-'))
    .forEach(({ name, value }) => {
      to.setAttribute(name, value);
      from.removeAttribute(name);
    });
}

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    const picture = createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]);
    moveInstrumentation(img, picture.querySelector('img'));
    img.closest('picture').replaceWith(picture);
  });
}

/** Authored rows, or the previously decorated tiles turned back into rows (idempotent). */
function collectRows(block) {
  const list = block.querySelector(':scope > .cards-category-list, :scope > ul');
  if (list) {
    const rows = [...list.children].map((li) => {
      const row = document.createElement('div');
      moveInstrumentation(li, row);
      [...li.children].forEach((cell) => {
        // unwrap the image link created on a previous pass
        if (cell.classList.contains('cards-category-image-link')) row.append(...cell.children);
        else row.append(cell);
      });
      [...row.children].forEach((cell) => { cell.className = ''; });
      return row;
    });
    block.replaceChildren(...rows);
  }
  return [...block.querySelectorAll(':scope > div')];
}

function isEmpty(el) {
  return !el.querySelector('picture, img') && !el.textContent.trim();
}

function createTile(row) {
  const li = document.createElement('li');
  li.className = 'cards-category-card';
  moveInstrumentation(row, li);

  [...row.children].forEach((cell) => {
    if (isEmpty(cell) && !cell.hasAttribute('data-aue-prop')) return;
    const imageOnly = cell.querySelector('picture') && !cell.textContent.trim();
    cell.className = imageOnly ? 'cards-category-card-image' : 'cards-category-card-body';
    li.append(cell);
  });

  // the category name is baked into the image: the image opens the category,
  // the (visually hidden) title link remains the accessible link
  const link = li.querySelector('.cards-category-card-body a[href]');
  const imageCell = li.querySelector('.cards-category-card-image');
  if (link && imageCell && !imageCell.querySelector('a')) {
    const imageLink = document.createElement('a');
    imageLink.href = link.href;
    imageLink.className = 'cards-category-image-link';
    imageLink.tabIndex = -1;
    imageLink.setAttribute('aria-hidden', 'true');
    imageCell.replaceWith(imageLink);
    imageLink.append(imageCell);
  }
  // no title link but a plain title: use it as the image alt fallback
  const img = li.querySelector('.cards-category-card-image img');
  const body = li.querySelector('.cards-category-card-body');
  if (img && !img.alt && body) img.alt = body.textContent.trim();
  return li;
}

export default function decorate(block) {
  const rows = collectRows(block);
  const list = document.createElement('ul');
  list.className = 'cards-category-list';
  rows.forEach((row) => {
    if (isEmpty(row) && !row.hasAttribute('data-aue-resource')) return;
    list.append(createTile(row));
  });
  block.replaceChildren(list);
  optimizeImages(block);
}
