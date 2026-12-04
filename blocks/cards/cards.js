import { createOptimizedPicture } from '../../scripts/aem.js';
import {
  moveInstrumentation, replacePicture, isEmptyRow, emptyMediaSlot,
} from '../../scripts/ue-utils.js';

export default function decorate(block) {
  /* change to ul, li — keeping Universal Editor instrumentation on the new elements */
  const ul = document.createElement('ul');
  [...block.children].forEach((row) => {
    if (isEmptyRow(row)) return;
    const li = document.createElement('li');
    moveInstrumentation(row, li);
    const cells = [...row.children];
    const mediaSlot = emptyMediaSlot(cells);
    while (row.firstElementChild) li.append(row.firstElementChild);
    [...li.children].forEach((div) => {
      if ((div.children.length === 1 && div.querySelector('picture')) || div === mediaSlot) div.className = 'cards-card-image';
      else div.className = 'cards-card-body';
    });
    ul.append(li);
  });
  ul.querySelectorAll('picture > img').forEach((img) => {
    replacePicture(img.closest('picture'), createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
  block.replaceChildren(ul);
}
