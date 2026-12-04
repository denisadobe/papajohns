/*
 * Accordion Block
 * Recreate an accordion
 * https://www.hlx.live/developer/block-collection/accordion
 * Keeps Universal Editor instrumentation: the row's goes to <details>, the label cell's to
 * <summary>, so items stay selectable and editable after decoration.
 */
import { moveInstrumentation, isEmptyRow } from '../../scripts/ue-utils.js';

export default function decorate(block) {
  [...block.children].forEach((row) => {
    if (row.tagName === 'DETAILS') return; // already decorated
    if (isEmptyRow(row)) {
      row.remove();
      return;
    }
    // decorate accordion item label
    const label = row.children[0] || document.createElement('div');
    const summary = document.createElement('summary');
    summary.className = 'accordion-item-label';
    moveInstrumentation(label, summary);
    summary.append(...label.childNodes);
    // decorate accordion item body
    const body = row.children[1] || document.createElement('div');
    body.className = 'accordion-item-body';
    // decorate accordion item
    const details = document.createElement('details');
    details.className = 'accordion-item';
    moveInstrumentation(row, details);
    details.append(summary, body);
    row.replaceWith(details);
  });
}
