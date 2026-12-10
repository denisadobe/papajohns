/* eslint-disable */
var CustomImportScript = (() => {
  var __defProp = Object.defineProperty;
  var __defProps = Object.defineProperties;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __spreadValues = (a, b) => {
    for (var prop in b || (b = {}))
      if (__hasOwnProp.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(b)) {
        if (__propIsEnum.call(b, prop))
          __defNormalProp(a, prop, b[prop]);
      }
    return a;
  };
  var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // tools/importer/import-home.js
  var import_home_exports = {};
  __export(import_home_exports, {
    default: () => import_home_default
  });

  // tools/importer/parsers/carousel-hero.js
  var FALLBACK_ALTS = [
    "XL WEEK!",
    "Palitos de canela",
    "Box Navidad",
    "Pizza del Mes Familiar The Works",
    "Pizza por mitades"
  ];
  function parse(element, { document }) {
    const cells = [];
    const seen = /* @__PURE__ */ new Set();
    let slides = [...element.querySelectorAll('div[class*="_slide_1bpp0_"]')];
    if (!slides.length) slides = [...element.querySelectorAll("img")].map((img) => img.parentElement);
    let index = 0;
    slides.forEach((slide) => {
      const img = slide.querySelector("img");
      if (!img) return;
      const src = img.getAttribute("src");
      if (!src || seen.has(src)) return;
      seen.add(src);
      if (!(img.getAttribute("alt") || "").trim() && FALLBACK_ALTS[index]) {
        img.setAttribute("alt", FALLBACK_ALTS[index]);
      }
      index += 1;
      cells.push([img, ""]);
    });
    const block = WebImporter.Blocks.createBlock(document, { name: "carousel-hero", cells });
    element.replaceWith(block);
  }

  // tools/importer/parsers/cards-promo.js
  var FALLBACK = [
    { title: "Box Navide\xF1a", href: "/order-builder/box-navide\xF1a-838" },
    { title: "La Favorita del Pascuero \u{1F385}\u{1F3FC}", href: "/order-builder/la-favorita-del-pascuero-\u{1F385}\u{1F3FC}-833" },
    { title: "Pizza del Mes Familiar The Works", href: "/order-builder/pizza-del-mes-familiar-the-works-512" }
  ];
  function parse2(element, { document }) {
    const cells = [];
    const seen = /* @__PURE__ */ new Set();
    let slides = [...element.querySelectorAll('div[class*="_embla__slide_"]')];
    if (!slides.length) slides = [...element.querySelectorAll("img")].map((img) => img.parentElement);
    let index = 0;
    slides.forEach((slide) => {
      const img = slide.querySelector("img");
      if (!img) return;
      const src = img.getAttribute("src");
      if (!src || seen.has(src)) return;
      seen.add(src);
      const fallback = FALLBACK[index] || {};
      index += 1;
      const srcLink = slide.querySelector("a[href]");
      const title = (srcLink && srcLink.getAttribute("title") || img.getAttribute("alt") || fallback.title || "").trim();
      const href = srcLink && srcLink.getAttribute("href") || fallback.href;
      if (!(img.getAttribute("alt") || "").trim() && title) img.setAttribute("alt", title);
      const textCell = [];
      if (title) {
        const p = document.createElement("p");
        if (href) {
          const a = document.createElement("a");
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
    const block = WebImporter.Blocks.createBlock(document, { name: "cards-promo", cells });
    element.replaceWith(block);
  }

  // tools/importer/parsers/cards-category.js
  var CATEGORIES = [
    { title: "Promociones", href: "/promociones/" },
    { title: "Pizzas", href: "/pizzas/" },
    { title: "Acompa\xF1amientos", href: "/acompanamientos/" },
    { title: "Bebidas", href: "/bebidas/" },
    { title: "Postres", href: "/postres/" },
    { title: "Extras", href: "/extras/" }
  ];
  function parse3(element, { document }) {
    const cells = [];
    let tiles = [...element.querySelectorAll(':scope > div[class*="_category_4roo2_"]')];
    if (!tiles.length) tiles = [...element.querySelectorAll("img")].map((img) => img.parentElement);
    tiles.forEach((tile, i) => {
      const img = tile.querySelector("img");
      if (!img) return;
      const category = CATEGORIES[i];
      const srcLink = tile.querySelector("a[href]");
      const title = category && category.title || (img.getAttribute("alt") || "").trim();
      const href = category && category.href || srcLink && srcLink.getAttribute("href");
      if (title) img.setAttribute("alt", title);
      const textCell = [];
      if (title) {
        const p = document.createElement("p");
        if (href) {
          const a = document.createElement("a");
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
    const block = WebImporter.Blocks.createBlock(document, { name: "cards-category", cells });
    element.replaceWith(block);
  }

  // tools/importer/transformers/papajohns-cleanup.js
  function removeAll(root, selectors) {
    selectors.forEach((sel) => {
      root.querySelectorAll(sel).forEach((el) => el.remove());
    });
  }
  function makeLinkParagraph(document, href, text) {
    const p = document.createElement("p");
    const a = document.createElement("a");
    a.href = href;
    a.textContent = text;
    p.append(a);
    return p;
  }
  function transform(hookName, element, payload) {
    const document = element.ownerDocument || payload.document;
    if (hookName === "beforeTransform") {
      removeAll(element, [
        "div._navbar-and-smartbanner_1ih7o_2111",
        "nav#navbarTop",
        "div._navbarContainer_1ih7o_2156",
        "section#ga-container-menu-nav-sections-container",
        "div._dispatch-type-dropdown_1pwed_2217",
        "button._button-cart_1pwed_2221"
      ]);
      removeAll(element, [
        "div._footer-container_kjtgy_2096",
        "footer",
        "div._container_qa2m7_2092",
        "a._container_18e0g_2092",
        'a[href^="https://wa.me/"]'
      ]);
      removeAll(element, [
        "div.ReactModalPortal",
        "div#criteo-tags-div",
        "iframe",
        '[id^="batBeacon"]',
        'img[src*="bat.bing.com"]'
      ]);
      const root = element.querySelector("#root");
      if (root && root.parentElement) {
        let sib = root.nextElementSibling;
        while (sib) {
          const next = sib.nextElementSibling;
          sib.remove();
          sib = next;
        }
      }
      removeAll(element, [
        "div._carousel-container_1be5a_2124 button._control-button_1bpp0_163",
        "div._carousel-container_1be5a_2124 div._indicator_161zr_18"
      ]);
      removeAll(element, ["section._sectionHeader_yyrwl_2092 div._controls_rymlo_2092"]);
      element.querySelectorAll('section._sectionHeader_yyrwl_2092 a[href="/#Promociones"]').forEach((a) => {
        const btn = a.querySelector("button");
        if (btn) {
          a.textContent = btn.textContent.trim();
        }
      });
      element.querySelectorAll("div._container_1r4s4_2092 button._container_1qckh_1").forEach((btn) => {
        const frag = document.createDocumentFragment();
        const pImg = document.createElement("p");
        pImg.textContent = ":papapuntos:";
        frag.append(pImg);
        const desc = btn.querySelector("p._description_1cejy_2172");
        if (desc) {
          const p = document.createElement("p");
          p.textContent = desc.textContent.trim();
          frag.append(p);
        }
        const action = btn.querySelector("div._action-button_1cejy_2143");
        const actionText = action && action.textContent.trim() || "Ver Papa Puntos";
        frag.append(makeLinkParagraph(document, "/papa-puntos", actionText));
        btn.replaceWith(frag);
      });
      element.querySelectorAll("div._stop-point_1be5a_2228 button").forEach((btn) => {
        const raw = btn.textContent.trim() || "Comenzar pedido";
        const text = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
        const p = makeLinkParagraph(document, "/pizzas", text);
        const strong = document.createElement("strong");
        strong.append(p.firstElementChild);
        p.append(strong);
        btn.replaceWith(p);
      });
      removeAll(element, ["ion-icon", 'i[class^="icon-"]', "span.MuiTouchRipple-root"]);
    }
    if (hookName === "afterTransform") {
      removeAll(element, [
        "script",
        "style",
        "noscript",
        "link",
        "iframe",
        "header",
        "nav",
        "footer",
        "div.ReactModalPortal"
      ]);
      element.querySelectorAll('a[href^="/"]').forEach((a) => {
        const href = a.getAttribute("href");
        const m = href.match(/^(\/[^?#]*?)\/+([?#].*)?$/);
        if (m && m[1]) a.setAttribute("href", `${m[1]}${m[2] || ""}`);
      });
      element.querySelectorAll("button").forEach((btn) => btn.remove());
      element.querySelectorAll("*").forEach((el) => {
        [...el.attributes].forEach((attr) => {
          if (/^(data-(ga|gtm|track|testid)|onclick|onload)/i.test(attr.name)) {
            el.removeAttribute(attr.name);
          }
        });
      });
    }
  }

  // tools/importer/transformers/papajohns-sections.js
  var MARKER = "data-excat-section-id";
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
  function findSectionStart(element, section) {
    const candidates = [];
    const main = findSectionElement(element, section);
    if (main) candidates.push(main);
    toArray(section.defaultContent).forEach((sel) => {
      try {
        const el = element.querySelector(sel);
        if (el) candidates.push(el);
      } catch (e) {
      }
    });
    if (!candidates.length) return null;
    let first = candidates[0];
    candidates.forEach((c) => {
      if (first.compareDocumentPosition(c) & 2) first = c;
    });
    return first;
  }
  function transform2(hookName, element, payload) {
    const document = element.ownerDocument || payload.document;
    const template = payload && payload.template;
    const sections = template && template.sections || [];
    if (sections.length < 2) return;
    if (hookName === "beforeTransform") {
      for (let i = sections.length - 1; i >= 0; i -= 1) {
        const section = sections[i];
        const start = findSectionStart(element, section);
        if (start && start.parentNode) {
          if (i > 0 || section.style) {
            const hr = document.createElement("hr");
            if (section.style) hr.setAttribute(MARKER, section.id);
            if (i === 0) hr.setAttribute("data-excat-section-first", "true");
            start.parentNode.insertBefore(hr, start);
          }
        }
      }
    }
    if (hookName === "afterTransform") {
      for (let i = sections.length - 1; i >= 0; i -= 1) {
        const section = sections[i];
        if (section.style) {
          const marker = element.querySelector(`hr[${MARKER}="${section.id}"]`);
          const metadata = WebImporter.Blocks.createBlock(document, {
            name: "Section Metadata",
            cells: { style: section.style }
          });
          if (marker) {
            let sib = marker.nextElementSibling;
            while (sib && sib.tagName !== "HR") sib = sib.nextElementSibling;
            if (sib) sib.before(metadata);
            else marker.parentNode.append(metadata);
            marker.removeAttribute(MARKER);
            if (marker.hasAttribute("data-excat-section-first")) marker.remove();
          } else {
            const el = findSectionElement(element, section);
            if (el) el.after(metadata);
          }
        }
      }
      element.querySelectorAll("hr[data-excat-section-first]").forEach((hr) => hr.remove());
    }
  }

  // tools/importer/import-home.js
  var PAGE_TEMPLATE = {
    "name": "home",
    "urls": [
      "https://www.papajohns.cl/"
    ],
    "representativeUrl": "https://www.papajohns.cl/",
    "description": "Homepage: hero promo carousel, Papa Puntos callout, featured promos row, menu category tiles with SEO text and start-order CTA",
    "blocks": [
      {
        "name": "carousel-hero",
        "instances": [
          "div._carousel-container_1be5a_2124"
        ]
      },
      {
        "name": "cards-promo",
        "instances": [
          "section._section_1q8rf_301 div._embla_rymlo_2101"
        ]
      },
      {
        "name": "cards-category",
        "instances": [
          "div._categoriesWithImages_4roo2_5"
        ]
      }
    ],
    "urlPattern": "/",
    "sections": [
      {
        "id": "section-1",
        "name": "Hero banner carousel",
        "selector": [
          "div._carousel-container_1be5a_2124"
        ],
        "style": null,
        "blocks": [
          "carousel-hero"
        ],
        "defaultContent": []
      },
      {
        "id": "section-2",
        "name": "Papa Puntos callout",
        "selector": [
          "div._container_1r4s4_2092"
        ],
        "style": "light-lime",
        "blocks": [],
        "defaultContent": [
          "div._container_1r4s4_2092"
        ]
      },
      {
        "id": "section-3",
        "name": "Promos destacadas",
        "selector": [
          "section._section_1q8rf_301"
        ],
        "style": null,
        "blocks": [
          "cards-promo"
        ],
        "defaultContent": [
          "h1._title_1be5a_294",
          "section._sectionHeader_yyrwl_2092 h2",
          "section._sectionHeader_yyrwl_2092 a[href='/#Promociones']"
        ]
      },
      {
        "id": "section-4",
        "name": "Explora nuestro men\xFA",
        "selector": [
          "div.section-title",
          "div._categoriesWithImages_4roo2_5"
        ],
        "style": null,
        "blocks": [
          "cards-category"
        ],
        "defaultContent": [
          "div.section-title h2",
          "p._description_1be5a_2167",
          "div._stop-point_1be5a_2228 button"
        ]
      }
    ]
  };
  var parsers = {
    "carousel-hero": parse,
    "cards-promo": parse2,
    "cards-category": parse3
  };
  var sectionTransformers = [transform2];
  var fragmentTransformers = [];
  var lateTransformers = [...sectionTransformers, ...fragmentTransformers];
  var correctionTransformers = [];
  var transformers = [transform, ...lateTransformers, ...correctionTransformers];
  var earlyTransformers = transformers.filter((fn) => !lateTransformers.includes(fn));
  var CATALOG = Boolean(PAGE_TEMPLATE.pageCleanup || PAGE_TEMPLATE.blocks.some((b) => b.pageInstances));
  function executeTransformers(hookName, element, payload, list = transformers) {
    var _a, _b;
    const enhancedPayload = __spreadProps(__spreadValues({}, payload), { template: ((_b = (_a = payload.params) == null ? void 0 : _a.targets) == null ? void 0 : _b.template) || PAGE_TEMPLATE });
    list.forEach((fn) => {
      try {
        fn(hookName, element, enhancedPayload);
      } catch (e) {
        console.error(`Transformer failed at ${hookName}:`, e);
      }
    });
  }
  function findBlocksOnPage(document, template, url) {
    const pageBlocks = [];
    const pageKey = (u) => {
      try {
        const { origin, pathname } = new URL(u);
        return `${origin}${pathname.replace(/\/$/, "")}`;
      } catch (e) {
        return u;
      }
    };
    const key = pageKey(url);
    const claim = (blockDef, selector) => {
      let matches = [];
      try {
        matches = document.querySelectorAll(selector);
      } catch (e) {
        return;
      }
      matches.forEach((element) => {
        if (pageBlocks.some((b) => b.element === element || b.element.contains(element) || element.contains(b.element))) return;
        pageBlocks.push({ name: blockDef.name, selector, element });
      });
    };
    template.blocks.forEach((blockDef) => {
      const entry = Object.entries(blockDef.pageInstances || {}).find(([u]) => pageKey(u) === key);
      (entry ? entry[1] : []).forEach((selector) => claim(blockDef, selector));
    });
    template.blocks.forEach((blockDef) => (blockDef.instances || []).forEach((selector) => claim(blockDef, selector)));
    return pageBlocks;
  }
  function markPageTargets(payload) {
    const { document, params } = payload;
    executeTransformers("beforeTransform", document.body, payload, earlyTransformers);
    const blocks = findBlocksOnPage(document, PAGE_TEMPLATE, params.originalURL).map(({ name, selector, element }, i) => {
      element.setAttribute("data-excat-block", String(i));
      return { name, selector };
    });
    const sections = (PAGE_TEMPLATE.sections || []).map((section, i) => {
      const target = (section.selector || []).map((s) => {
        try {
          return document.querySelector(s);
        } catch (e) {
          return null;
        }
      }).find(Boolean);
      if (!target) return section;
      target.setAttribute("data-excat-section", String(i));
      return __spreadProps(__spreadValues({}, section), { selector: [`[data-excat-section="${i}"]`] });
    });
    params.targets = { blocks, template: __spreadProps(__spreadValues({}, PAGE_TEMPLATE), { sections }) };
  }
  var import_home_default = {
    preprocess: (payload) => {
      if (CATALOG) markPageTargets(payload);
    },
    transform: (payload) => {
      const { document, url, params } = payload;
      const main = document.body;
      params.fragments = [];
      if (!params.targets) markPageTargets(payload);
      const pageBlocks = params.targets.blocks.map((block, i) => __spreadProps(__spreadValues({}, block), { element: document.querySelector(`[data-excat-block="${i}"]`) })).filter((block) => block.element);
      executeTransformers("beforeTransform", main, __spreadProps(__spreadValues({}, payload), { pageBlocks }), lateTransformers);
      pageBlocks.forEach((block) => {
        if (!main.contains(block.element)) return;
        const parser = parsers[block.name];
        if (!parser) return;
        try {
          parser(block.element, { document, url, params });
        } catch (e) {
          console.error(`Failed to parse ${block.name} (${block.selector}):`, e);
        }
      });
      executeTransformers("afterTransform", main, payload);
      main.appendChild(document.createElement("hr"));
      WebImporter.rules.createMetadata(main, document);
      WebImporter.rules.transformBackgroundImages(main, document);
      WebImporter.rules.adjustImageUrls(main, url, params.originalURL);
      main.querySelectorAll('img[src*="cdn.papajohns.cl/thumbnails/"]').forEach((img) => {
        const file = new URL(img.getAttribute("src")).pathname.split("/").pop();
        img.setAttribute("src", `images/${file}`);
      });
      params.fragments.forEach(({ element }) => {
        executeTransformers("afterTransform", element, payload, earlyTransformers);
        WebImporter.rules.transformBackgroundImages(element, document);
        WebImporter.rules.adjustImageUrls(element, url, params.originalURL);
      });
      const rawPath = new URL(params.originalURL).pathname.replace(/\/$/, "").replace(/\.html?$/, "");
      const path = WebImporter.FileUtils.sanitizePath(rawPath === "" ? "/index" : rawPath);
      return [{
        element: main,
        path,
        report: { title: document.title, template: PAGE_TEMPLATE.name, blocks: pageBlocks.map((b) => b.name) }
      }, ...params.fragments];
    }
  };
  return __toCommonJS(import_home_exports);
})();
