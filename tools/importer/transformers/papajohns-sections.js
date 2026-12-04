/* eslint-disable */
/* global WebImporter */

/**
 * Papa Johns Chile sections transformer.
 * beforeTransform: inserts <hr> section breaks (reverse order) while parser
 * targets still exist; styled sections get a temporary marker on their <hr>.
 * afterTransform: adds Section Metadata blocks for styled sections and
 * removes temporary markers.
 */

const MARKER = 'data-excat-section-id';

function toArray(sel) {
  if (!sel) return [];
  return Array.isArray(sel) ? sel : [sel];
}

function findSectionElement(element, section) {
  const selectors = toArray(section.selector);
  for (let i = 0; i < selectors.length; i += 1) {
    const el = element.querySelector(selectors[i]);
    if (el) return el;
  }
  return null;
}

// Section start = earliest (document order) among the section element and its
// default-content elements (e.g. the h1 that precedes "Promos destacadas").
function findSectionStart(element, section) {
  const candidates = [];
  const main = findSectionElement(element, section);
  if (main) candidates.push(main);
  toArray(section.defaultContent).forEach((sel) => {
    try {
      const el = element.querySelector(sel);
      if (el) candidates.push(el);
    } catch (e) { /* ignore invalid selector */ }
  });
  if (!candidates.length) return null;
  let first = candidates[0];
  candidates.forEach((c) => {
    // DOCUMENT_POSITION_PRECEDING (2): c comes before the current first.
    // Ancestors also precede descendants, so a section element always wins
    // over default content nested inside it.
    // eslint-disable-next-line no-bitwise
    if (first.compareDocumentPosition(c) & 2) first = c;
  });
  return first;
}

export default function transform(hookName, element, payload) {
  const document = element.ownerDocument || payload.document;
  const template = payload && payload.template;
  const sections = (template && template.sections) || [];
  if (sections.length < 2) return;

  if (hookName === 'beforeTransform') {
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      const section = sections[i];
      const start = findSectionStart(element, section);
      if (start && start.parentNode) {
        if (i > 0 || section.style) {
          const hr = document.createElement('hr');
          if (section.style) hr.setAttribute(MARKER, section.id);
          if (i === 0) hr.setAttribute('data-excat-section-first', 'true');
          start.parentNode.insertBefore(hr, start);
        }
      }
    }
  }

  if (hookName === 'afterTransform') {
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      const section = sections[i];
      if (section.style) {
        const marker = element.querySelector(`hr[${MARKER}="${section.id}"]`);
        const metadata = WebImporter.Blocks.createBlock(document, {
          name: 'Section Metadata',
          cells: { style: section.style },
        });
        if (marker) {
          // Place metadata at the end of the section: before the next <hr>
          // sibling, or at the end of the marker's parent.
          let sib = marker.nextElementSibling;
          while (sib && sib.tagName !== 'HR') sib = sib.nextElementSibling;
          if (sib) sib.before(metadata);
          else marker.parentNode.append(metadata);
          marker.removeAttribute(MARKER);
          if (marker.hasAttribute('data-excat-section-first')) marker.remove();
        } else {
          const el = findSectionElement(element, section);
          if (el) el.after(metadata);
        }
      }
    }
    element.querySelectorAll('hr[data-excat-section-first]').forEach((hr) => hr.remove());
  }
}
