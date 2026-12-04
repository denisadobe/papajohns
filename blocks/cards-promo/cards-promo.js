import { createOptimizedPicture } from '../../scripts/aem.js';

const SKU_PATTERN = /^\s*sku\s*[:#]?\s*(\S+)\s*$/i;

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

/** Authored rows, or the previously decorated cards turned back into rows (idempotent). */
function collectRows(block) {
  const list = block.querySelector(':scope > .cards-promo-list, :scope > ul');
  if (list) {
    const rows = [...list.children].map((li) => {
      const row = document.createElement('div');
      moveInstrumentation(li, row);
      [...li.children].forEach((cell) => {
        // unwrap the image link created on a previous pass
        if (cell.classList.contains('cards-promo-image-link')) row.append(...cell.children);
        else row.append(cell);
      });
      [...row.children].forEach((cell) => { cell.className = ''; });
      row.querySelectorAll('.cards-promo-sku').forEach((p) => p.classList.remove('cards-promo-sku'));
      return row;
    });
    block.replaceChildren(...rows);
  }
  return [...block.querySelectorAll(':scope > div')];
}

function isEmpty(el) {
  return !el.querySelector('picture, img') && !el.textContent.trim();
}

function createCard(row) {
  const li = document.createElement('li');
  li.className = 'cards-promo-card';
  moveInstrumentation(row, li);

  [...row.children].forEach((cell) => {
    if (isEmpty(cell) && !cell.hasAttribute('data-aue-prop')) return;
    const imageOnly = cell.querySelector('picture') && !cell.textContent.trim();
    cell.className = imageOnly ? 'cards-promo-card-image' : 'cards-promo-card-body';
    li.append(cell);
  });

  // optional Commerce SKU: a body paragraph like "SKU: 12345"
  li.querySelectorAll('.cards-promo-card-body p').forEach((p) => {
    const match = p.textContent.match(SKU_PATTERN);
    if (match && !p.querySelector('a')) {
      p.classList.add('cards-promo-sku');
      li.dataset.sku = match[1];
    }
  });

  // make the image open the promo too; the title link stays the accessible link
  const link = li.querySelector('.cards-promo-card-body a[href]');
  const imageCell = li.querySelector('.cards-promo-card-image');
  if (link && imageCell && !imageCell.querySelector('a')) {
    const imageLink = document.createElement('a');
    imageLink.href = link.href;
    imageLink.className = 'cards-promo-image-link';
    imageLink.tabIndex = -1;
    imageLink.setAttribute('aria-hidden', 'true');
    imageCell.replaceWith(imageLink);
    imageLink.append(imageCell);
  }
  return li;
}

function updateButtons(block) {
  const list = block.querySelector('.cards-promo-list');
  const prev = block.querySelector('.cards-promo-prev');
  const next = block.querySelector('.cards-promo-next');
  if (!list || !prev || !next) return;
  const max = list.scrollWidth - list.clientWidth;
  prev.disabled = list.scrollLeft <= 1;
  next.disabled = list.scrollLeft >= max - 1;
  block.classList.toggle('cards-promo-scrollable', max > 1);
}

function scrollByCard(block, direction) {
  const list = block.querySelector('.cards-promo-list');
  const card = list?.querySelector('.cards-promo-card');
  if (!card) return;
  const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
  list.scrollBy({ left: direction * (card.getBoundingClientRect().width + gap), behavior: 'smooth' });
}

export default function decorate(block) {
  const rows = collectRows(block);

  const list = document.createElement('ul');
  list.className = 'cards-promo-list';
  rows.forEach((row) => {
    if (isEmpty(row) && !row.hasAttribute('data-aue-resource')) return;
    list.append(createCard(row));
  });

  const controls = document.createElement('div');
  controls.className = 'cards-promo-controls';
  controls.innerHTML = `
    <button type="button" class="cards-promo-prev" aria-label="Anterior"></button>
    <button type="button" class="cards-promo-next" aria-label="Siguiente"></button>`;

  block.replaceChildren(controls, list);
  optimizeImages(block);

  controls.querySelector('.cards-promo-prev').addEventListener('click', () => scrollByCard(block, -1));
  controls.querySelector('.cards-promo-next').addEventListener('click', () => scrollByCard(block, 1));
  list.addEventListener('scroll', () => updateButtons(block), { passive: true });
  new ResizeObserver(() => updateButtons(block)).observe(list);
  updateButtons(block);
}
