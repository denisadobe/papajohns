import { createOptimizedPicture } from '../../scripts/aem.js';
import { fetchPlaceholders } from '../../scripts/commerce.js';

const AUTOPLAY_INTERVAL = 6000;
const timers = new WeakMap();
const observers = new WeakMap();
let carouselId = 0;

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
    const picture = createOptimizedPicture(img.src, img.alt, false, [{ media: '(min-width: 900px)', width: '1600' }, { width: '900' }]);
    moveInstrumentation(img, picture.querySelector('img'));
    img.closest('picture').replaceWith(picture);
  });
}

/**
 * Returns the authored rows. On re-decoration, slides are turned back into plain rows
 * so decoration is idempotent.
 */
function collectRows(block) {
  const existing = block.querySelector('.carousel-hero-slides');
  if (existing) {
    const rows = [...existing.querySelectorAll(':scope > .carousel-hero-slide')].map((slide) => {
      const row = document.createElement('div');
      moveInstrumentation(slide, row);
      [...slide.children].forEach((cell) => {
        cell.className = '';
        row.append(cell);
      });
      return row;
    });
    block.replaceChildren(...rows);
  }
  return [...block.querySelectorAll(':scope > div')];
}

function isEmptyRow(row) {
  return !row.querySelector('picture, img') && !row.textContent.trim();
}

function getSlides(block) {
  return [...block.querySelectorAll('.carousel-hero-slide')];
}

function updateActiveSlide(block, slideIndex) {
  block.dataset.activeSlide = slideIndex;
  getSlides(block).forEach((slide, idx) => {
    const active = idx === slideIndex;
    slide.setAttribute('aria-hidden', String(!active));
    slide.querySelectorAll('a, button').forEach((el) => {
      if (active) el.removeAttribute('tabindex');
      else el.setAttribute('tabindex', '-1');
    });
  });
  block.querySelectorAll('.carousel-hero-indicator button').forEach((button, idx) => {
    if (idx === slideIndex) {
      button.setAttribute('aria-current', 'true');
      button.disabled = true;
    } else {
      button.removeAttribute('aria-current');
      button.disabled = false;
    }
  });
}

function showSlide(block, slideIndex) {
  const slides = getSlides(block);
  if (!slides.length) return;
  const index = ((slideIndex % slides.length) + slides.length) % slides.length;
  const track = block.querySelector('.carousel-hero-slides');
  track.scrollTo({ top: 0, left: slides[index].offsetLeft, behavior: 'smooth' });
  updateActiveSlide(block, index);
}

function stopAutoplay(block) {
  clearInterval(timers.get(block));
  timers.delete(block);
}

function startAutoplay(block) {
  stopAutoplay(block);
  if (getSlides(block).length < 2) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  timers.set(block, setInterval(() => {
    showSlide(block, parseInt(block.dataset.activeSlide || '0', 10) + 1);
  }, AUTOPLAY_INTERVAL));
}

function bindEvents(block) {
  block.querySelector('.carousel-hero-prev')?.addEventListener('click', () => {
    showSlide(block, parseInt(block.dataset.activeSlide || '0', 10) - 1);
  });
  block.querySelector('.carousel-hero-next')?.addEventListener('click', () => {
    showSlide(block, parseInt(block.dataset.activeSlide || '0', 10) + 1);
  });
  block.querySelectorAll('.carousel-hero-indicator button').forEach((button, idx) => {
    button.addEventListener('click', () => showSlide(block, idx));
  });

  observers.get(block)?.disconnect();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        updateActiveSlide(block, parseInt(entry.target.dataset.slideIndex, 10));
      }
    });
  }, { root: block.querySelector('.carousel-hero-slides'), threshold: 0.6 });
  getSlides(block).forEach((slide) => observer.observe(slide));
  observers.set(block, observer);

  // block-level listeners survive re-decoration (the block element is reused): bind once
  if (block.dataset.carouselHeroBound) return;
  block.dataset.carouselHeroBound = 'true';
  // Universal Editor: show the slide the author selected (see ue/scripts/ue.js)
  block.addEventListener('carousel-hero:show', (e) => {
    stopAutoplay(block);
    showSlide(block, e.detail?.index || 0);
  });
  ['mouseenter', 'focusin'].forEach((evt) => block.addEventListener(evt, () => stopAutoplay(block)));
  ['mouseleave', 'focusout'].forEach((evt) => block.addEventListener(evt, (e) => {
    if (evt === 'focusout' && block.contains(e.relatedTarget)) return;
    startAutoplay(block);
  }));
}

function createSlide(row, idx, id) {
  const slide = document.createElement('li');
  slide.className = 'carousel-hero-slide';
  slide.dataset.slideIndex = idx;
  slide.id = `carousel-hero-${id}-slide-${idx}`;
  moveInstrumentation(row, slide);

  [...row.children].forEach((cell) => {
    const hasImage = !!cell.querySelector('picture, img');
    const hasText = !!cell.textContent.trim();
    if (!hasImage && !hasText && !cell.hasAttribute('data-aue-prop')) {
      // empty optional content cell: keep it (UE may target it) but mark it empty
      cell.className = 'carousel-hero-slide-content carousel-hero-slide-content-empty';
    } else if (hasImage && !hasText) {
      cell.className = 'carousel-hero-slide-image';
    } else {
      cell.className = 'carousel-hero-slide-content';
    }
    slide.append(cell);
  });

  // a single link in an image-only slide makes the whole banner clickable
  const image = slide.querySelector('.carousel-hero-slide-image picture');
  const links = slide.querySelectorAll('.carousel-hero-slide-content a[href]');
  if (image && links.length === 1 && !image.closest('a')) {
    const link = document.createElement('a');
    link.href = links[0].href;
    link.className = 'carousel-hero-slide-link';
    link.setAttribute('aria-label', links[0].textContent.trim() || image.querySelector('img')?.alt || '');
    image.replaceWith(link);
    link.append(image);
  }

  const heading = slide.querySelector('h1, h2, h3, h4, h5, h6');
  if (heading?.id) slide.setAttribute('aria-labelledby', heading.id);
  else {
    const alt = slide.querySelector('img')?.alt;
    if (alt) slide.setAttribute('aria-label', alt);
  }
  return slide;
}

export default async function decorate(block) {
  stopAutoplay(block);
  const rows = collectRows(block).filter((row) => {
    if (isEmptyRow(row) && !row.hasAttribute('data-aue-resource')) {
      row.remove();
      return false;
    }
    return true;
  });

  if (!block.id) {
    carouselId += 1;
    block.id = `carousel-hero-${carouselId}`;
  }
  const id = block.id.replace(/^carousel-hero-/, '');

  let placeholders = {};
  try {
    placeholders = (await fetchPlaceholders()) || {};
  } catch {
    placeholders = {};
  }

  block.setAttribute('role', 'region');
  const { carousel: roleDescription } = placeholders;
  block.setAttribute('aria-roledescription', roleDescription || 'Carousel');

  const container = document.createElement('div');
  container.className = 'carousel-hero-slides-container';
  const track = document.createElement('ul');
  track.className = 'carousel-hero-slides';
  container.append(track);

  rows.forEach((row, idx) => {
    track.append(createSlide(row, idx, id));
    row.remove();
  });

  const children = [container];
  if (rows.length > 1) {
    const nav = document.createElement('div');
    nav.className = 'carousel-hero-navigation';
    nav.innerHTML = `
      <button type="button" class="carousel-hero-prev" aria-label="${placeholders.previousSlide || 'Previous Slide'}"></button>
      <button type="button" class="carousel-hero-next" aria-label="${placeholders.nextSlide || 'Next Slide'}"></button>`;
    container.append(nav);

    const indicatorsNav = document.createElement('nav');
    indicatorsNav.className = 'carousel-hero-indicators-nav';
    indicatorsNav.setAttribute('aria-label', placeholders.carouselSlideControls || 'Carousel Slide Controls');
    const indicators = document.createElement('ol');
    indicators.className = 'carousel-hero-indicators';
    rows.forEach((_, idx) => {
      const li = document.createElement('li');
      li.className = 'carousel-hero-indicator';
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', `${placeholders.showSlide || 'Show Slide'} ${idx + 1} ${placeholders.of || 'of'} ${rows.length}`);
      button.setAttribute('aria-controls', `carousel-hero-${id}-slide-${idx}`);
      li.append(button);
      indicators.append(li);
    });
    indicatorsNav.append(indicators);
    children.push(indicatorsNav);
  }

  block.replaceChildren(...children);
  optimizeImages(block);

  // first slide is the LCP candidate
  const firstImg = block.querySelector('.carousel-hero-slide img');
  if (firstImg) {
    firstImg.loading = 'eager';
    firstImg.setAttribute('fetchpriority', 'high');
  }

  updateActiveSlide(block, 0);
  if (rows.length > 1) {
    bindEvents(block);
    startAutoplay(block);
  }
}
