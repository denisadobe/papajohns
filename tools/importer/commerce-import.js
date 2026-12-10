/* eslint-disable */
/* global WebImporter */

/**
 * Commerce PLP import for https://www.papajohns.cl/pizzas/ → /pizzas
 *
 * Pattern: extract everything from the live DOM → clear main → rebuild sections.
 * The product grid becomes the product-list-page block: products (name, image, description,
 * price) come from Adobe Commerce at runtime; AEM keeps the editorial content around it.
 *
 * PLP_CATEGORY: the Commerce demo store has no pizza category yet, so the block points to the
 * demo "apparel" category. When the pizza category exists in Commerce, set it to its url_path
 * (e.g. "pizzas") and re-import with --force (or edit the block on the page in DA / UE).
 */
const PLP_BLOCK = 'product-list-page';
const PLP_CATEGORY_FIELD = 'urlPath';
// Pizza category in the Commerce environment (ACCS sandbox). PLP_SKUS can list products
// explicitly instead (e.g. before a category exists); with both set, the filters combine.
const PLP_CATEGORY = 'pizzas';
const PLP_SKUS = '';
// Public host of the new site (absolute URLs in JSON-LD).
const SITE_ORIGIN = 'https://main--papajohns--denisadobe.aem.live';

// Category pages of the new site (the source links point to home-page anchors).
const CATEGORY_LINKS = {
  promociones: '/promociones',
  acompañamientos: '/acompanamientos',
  acompanamientos: '/acompanamientos',
  bebidas: '/bebidas',
  postres: '/postres',
  extras: '/extras',
  pizzas: '/pizzas',
};

// FAQ answers are only rendered when an item is open; captured from the live page
// (also published by the source as FAQPage JSON-LD). Used when the DOM has no answer.
const FAQ_FALLBACK = {
  '¿Cuántos tamaños de pizzas de Papa Johns hay?': 'En Papa Johns ofrecemos pizzas en cuatro tamaños diferentes para satisfacer todos los apetitos y necesidades: personal, mediana, familiar y extra grande.',
  '¿De qué tamaño es la pizza mediana de Papa Johns?': 'La pizza mediana en Papa Johns tiene un diámetro de 12 pulgadas.',
  '¿Cuál es el tamaño de la pizza familiar de Papa Johns?': 'La pizza familiar de Papa Johns tiene un generoso tamaño de 14 pulgadas de diámetro, perfecta para compartir en familia o con amigos.',
  '¿Cuál es el tamaño de la pizza extra grande de Papa Johns?': 'La pizza extra grande de Papa Johns es nuestra opción más grande, con un diámetro de 16 pulgadas, ideal para satisfacer grandes apetitos o para juntas especiales.',
  '¿Puedo armar mi propia pizza?': '¡Por supuesto! En Papa Johns te ofrecemos la opción de armar tu propia pizza, eligiendo entre una variedad de deliciosos ingredientes frescos para crear la pizza perfecta según tus preferencias.',
  '¿Qué tipos de masas puedo elegir para mi pizza?': 'En Papa Johns puedes elegir entre nuestras tres opciones de masa: Masa Tradicional, con su sabor clásico y textura esponjosa, Masa Delgada, para aquellos que prefieren una base más ligera y Masa Maestra doblemente amasada y más crujiente.',
  '¿Cuántos sabores distintos hay de pizzas de Papa Johns?': 'Disfruta de una amplia variedad de sabores en nuestras pizzas, desde clásicas como pepperoni o napolitana, hasta opciones más creativas como Chicken BBQ, The Works entre otras. ¡Tenemos para todos los gustos!',
  '¿Hay promociones en las pizzas de Papa Johns?': 'Sí, en Papa Johns ofrecemos regularmente promociones y ofertas especiales en nuestras pizzas y otros productos para que puedas disfrutar de tus sabores favoritos a precios increíbles. ¡Visita nuestro sitio y descubre las ofertas actuales!',
  '¿Cuál es la pizza de especialidad de Papa Johns?': "Nuestra pizza de especialidad más popular es la 'The Works', cargada con una deliciosa combinación de pepperoni, salchicha italiana, cebolla, pimientos verdes, champiñones y aceitunas negras. ¡Una verdadera explosión de sabor en cada bocado!",
};

const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

function sectionByHeading(document, tag, re) {
  const h = [...document.querySelectorAll(tag)].find((el) => re.test(text(el)));
  return h ? { heading: h, section: h.closest('section') || h.parentElement } : null;
}

function para(document, value) {
  const p = document.createElement('p');
  p.textContent = value;
  return p;
}

function heading(document, level, value) {
  const h = document.createElement(`h${level}`);
  h.textContent = value;
  return h;
}

// Section 1: H1 + intro paragraphs (default content)
function extractIntro(document) {
  const found = sectionByHeading(document, 'h1', /./);
  if (!found) {
    console.warn('⚠️ extractIntro: h1 not found');
    return null;
  }
  const nodes = [heading(document, 1, text(found.heading))];
  found.section.querySelectorAll('p').forEach((p) => { if (text(p)) nodes.push(para(document, text(p))); });
  return nodes;
}

// Section 3: "Consulta la carta" h2 + intro + cards (image | title, text, link)
function parseMenuCards(document) {
  const found = sectionByHeading(document, 'h2', /carta/i);
  if (!found) {
    console.warn('⚠️ parseMenuCards: "Consulta la carta" section not found');
    return null;
  }
  const { section } = found;
  const intro = [...section.querySelectorAll('span, p')].map(text).find((t) => t.length > 60);
  const rows = [['cards']];
  section.querySelectorAll('a').forEach((a) => {
    const img = a.querySelector('img');
    const parts = [...a.querySelectorAll('h3, h4, span, p, div')]
      .filter((el) => !el.children.length).map(text).filter(Boolean);
    const title = parts[0] || img?.alt || '';
    const desc = parts.find((t, i) => i > 0 && !/^ver m[aá]s$/i.test(t)) || '';
    const key = title.toLowerCase();
    const href = CATEGORY_LINKS[key] || CATEGORY_LINKS[key.normalize('NFD').replace(/[̀-ͯ]/g, '')] || '/';
    const imgCell = [];
    if (img) {
      const pic = document.createElement('img');
      pic.src = img.getAttribute('src');
      pic.alt = title;
      imgCell.push(pic);
    }
    const body = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = title;
    const pTitle = document.createElement('p');
    pTitle.append(strong);
    body.append(pTitle);
    if (desc) body.append(para(document, desc));
    const pLink = document.createElement('p');
    const link = document.createElement('a');
    link.href = href;
    link.textContent = 'Ver más';
    const linkStrong = document.createElement('strong');
    linkStrong.append(link);
    pLink.append(linkStrong);
    body.append(pLink);
    rows.push([imgCell, body]);
  });
  return {
    heading: heading(document, 2, text(found.heading)),
    intro: intro ? para(document, intro) : null,
    table: rows.length > 1 ? WebImporter.DOMUtils.createTable(rows, document) : null,
  };
}

// Section 4: FAQ → accordion (question | answer)
function parseFaq(document) {
  const found = sectionByHeading(document, 'h2', /preguntas/i);
  if (!found) {
    console.warn('⚠️ parseFaq: FAQ section not found');
    return null;
  }
  const rows = [['accordion']];
  const faq = [];
  found.section.querySelectorAll('h3').forEach((h3) => {
    const q = text(h3);
    if (!q) return;
    const panel = h3.nextElementSibling;
    const a = text(panel) || FAQ_FALLBACK[q] || '';
    faq.push({ q, a });
    rows.push([q, a]);
  });
  return {
    heading: heading(document, 2, text(found.heading)),
    table: rows.length > 1 ? WebImporter.DOMUtils.createTable(rows, document) : null,
    faq,
  };
}

function buildJsonLd(faq) {
  const graph = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Papa Johns', item: `${SITE_ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: 'Pizzas', item: `${SITE_ORIGIN}/pizzas` },
      ],
    },
  ];
  if (faq && faq.length) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: faq.filter((x) => x.a).map((x) => ({
        '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a },
      })),
    });
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
}

// Other menu pages. The source links them to home-page anchors (no page of their own), so these
// are built from this config: a product list when the category exists in Commerce, otherwise a
// "Muy pronto" page so the menu never leads to a 404.
const MENU_PAGES = {
  '/bebidas': {
    title: 'Bebidas', category: 'bebidas', gridTitle: 'Elige tu bebida',
    intro: 'Acompaña tu pizza con una bebida bien helada.',
  },
  '/acompanamientos': { title: 'Acompañamientos', intro: 'Palitos de ajo, alitas y más para acompañar tu pizza.' },
  '/postres': { title: 'Postres', intro: 'El final perfecto para tu pedido.' },
  '/promociones': { title: 'Promociones', intro: 'Las mejores promociones de Papa Johns.' },
  '/extras': { title: 'Extras', intro: 'Salsas, dips y extras para tu pedido.' },
  '/locales': { title: 'Locales', intro: 'Encuentra tu Papa Johns más cercano.' },
  '/papa-puntos': { title: 'Papa Puntos', intro: 'Suma puntos con cada pedido y canjéalos por pizzas y productos.' },
};

function buildMenuPage(document, main, config, rawPath) {
  main.innerHTML = '';
  const s1 = document.createElement('div');
  s1.append(heading(document, 1, config.title), para(document, config.intro));
  main.append(s1);
  main.append(document.createElement('hr'));

  const s2 = document.createElement('div');
  if (config.category) {
    s2.append(heading(document, 2, config.gridTitle || config.title));
    s2.append(WebImporter.DOMUtils.createTable([
      [PLP_BLOCK],
      [PLP_CATEGORY_FIELD, config.category],
      ['pageSize', '24'],
      ['facets', 'false'],
      ['sort', 'false'],
      ['resultsCount', 'false'],
      ['cardAction', 'builder'],
      ['skus', ''],
    ], document));
  } else {
    s2.append(heading(document, 2, 'Muy pronto en la tienda online'));
    s2.append(para(document, 'Estamos preparando esta sección. Mientras tanto, arma tu pizza favorita.'));
    const p = document.createElement('p');
    const strong = document.createElement('strong');
    const a = document.createElement('a');
    a.href = '/pizzas';
    a.textContent = 'Ver pizzas';
    strong.append(a);
    p.append(strong);
    s2.append(p);
  }
  main.append(s2);

  main.append(document.createElement('hr'));
  const metaRows = [
    ['Metadata'],
    ['Title', `${config.title} | Papa Johns Chile`],
    ['Description', config.intro],
    ['breadcrumb', 'auto'],
  ];
  if (config.category) metaRows.push(['template', 'plp']);
  else metaRows.push(['Robots', 'noindex']);
  main.append(WebImporter.DOMUtils.createTable(metaRows, document));

  return [{
    element: main,
    path: WebImporter.FileUtils.sanitizePath(rawPath),
    report: {
      title: config.title,
      template: config.category ? 'PLP Template' : 'Coming soon',
      blocks: config.category ? ['product-list-page'] : [],
    },
  }];
}

export default {
  transform: ({ document, url, params }) => {
    const main = document.body;
    const originalURL = params.originalURL || url;
    const menuPath = new URL(originalURL).pathname.replace(/\.html?$/i, '').replace(/\/+$/, '');
    if (MENU_PAGES[menuPath]) return buildMenuPage(document, main, MENU_PAGES[menuPath], menuPath);

    // STEP 1: extract while the DOM is intact
    const intro = extractIntro(document);
    const gridHeading = sectionByHeading(document, 'h2', /descubre/i);
    const gridTitle = gridHeading ? text(gridHeading.heading) : 'Descubre las mejores pizzas';
    const menuCards = parseMenuCards(document);
    const faq = parseFaq(document);
    const title = text(document.querySelector('title')) || 'Pizzas';
    const description = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';

    // Source shows a single grid of 24 cards linking to the product page: no filters,
    // no sort bar, no result count.
    const plpBlock = WebImporter.DOMUtils.createTable([
      [PLP_BLOCK],
      [PLP_CATEGORY_FIELD, PLP_CATEGORY],
      ['pageSize', '24'],
      ['facets', 'false'],
      ['sort', 'false'],
      ['resultsCount', 'false'],
      ['cardAction', 'builder'],
      ['skus', PLP_SKUS],
    ], document);

    // STEP 2: clear
    main.innerHTML = '';

    // STEP 3: rebuild sections in page order
    const s1 = document.createElement('div');
    (intro || [heading(document, 1, 'Pizzas')]).forEach((n) => s1.append(n));
    main.append(s1);
    main.append(document.createElement('hr'));

    const s2 = document.createElement('div');
    s2.append(heading(document, 2, gridTitle));
    s2.append(plpBlock);
    main.append(s2);

    if (menuCards) {
      main.append(document.createElement('hr'));
      const s3 = document.createElement('div');
      s3.append(menuCards.heading);
      if (menuCards.intro) s3.append(menuCards.intro);
      if (menuCards.table) s3.append(menuCards.table);
      main.append(s3);
    }

    if (faq) {
      main.append(document.createElement('hr'));
      const s4 = document.createElement('div');
      s4.append(faq.heading);
      if (faq.table) s4.append(faq.table);
      main.append(s4);
    }

    // STEP 4: metadata (page template plp, auto breadcrumb, one JSON-LD for the page)
    main.append(document.createElement('hr'));
    const meta = WebImporter.DOMUtils.createTable([
      ['Metadata'],
      ['Title', title],
      ['Description', description],
      ['breadcrumb', 'auto'],
      ['template', 'plp'],
      ['json-ld', buildJsonLd(faq?.faq)],
    ], document);
    main.append(meta);

    WebImporter.rules.transformBackgroundImages(main, document);
    WebImporter.rules.adjustImageUrls(main, url, originalURL);

    const rawPath = new URL(originalURL).pathname.replace(/\.html?$/i, '').replace(/\/+$/, '') || '/index';
    return [{
      element: main,
      path: WebImporter.FileUtils.sanitizePath(rawPath),
      report: { title, template: 'PLP Template', blocks: ['product-list-page', 'cards', 'accordion'] },
    }];
  },
};
