/* eslint-disable */
/* global WebImporter */

/**
 * Papa Johns Chile (papajohns.cl) cleanup transformer.
 * Source is an Ionic/React SPA. Removes non-authorable chrome and converts
 * button-based CTAs into authorable links. All selectors come from
 * migration-work/cleaned.html.
 */

function removeAll(root, selectors) {
  selectors.forEach((sel) => {
    root.querySelectorAll(sel).forEach((el) => el.remove());
  });
}

function makeLinkParagraph(document, href, text) {
  const p = document.createElement('p');
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  p.append(a);
  return p;
}

export default function transform(hookName, element, payload) {
  const document = element.ownerDocument || payload.document;

  if (hookName === 'beforeTransform') {
    // Header / navigation chrome (top navbar, fixed navbar with category
    // menu + delivery address bar + cart button, sticky category menu).
    // NOTE: the main content wrapper also carries `_navbar_1ih7o_2111`,
    // so only target the specific header wrappers.
    removeAll(element, [
      'div._navbar-and-smartbanner_1ih7o_2111',
      'nav#navbarTop',
      'div._navbarContainer_1ih7o_2156',
      'section#ga-container-menu-nav-sections-container',
      'div._dispatch-type-dropdown_1pwed_2217',
      'button._button-cart_1pwed_2221',
    ]);

    // Footer, floating cart/checkout bar, WhatsApp floating button.
    removeAll(element, [
      'div._footer-container_kjtgy_2096',
      'footer',
      'div._container_qa2m7_2092',
      'a._container_18e0g_2092',
      'a[href^="https://wa.me/"]',
    ]);

    // Popups, tracking iframes/beacons, and stray SPA nodes after #root.
    removeAll(element, [
      'div.ReactModalPortal',
      'div#criteo-tags-div',
      'iframe',
      '[id^="batBeacon"]',
      'img[src*="bat.bing.com"]',
    ]);
    const root = element.querySelector('#root');
    if (root && root.parentElement) {
      let sib = root.nextElementSibling;
      while (sib) {
        const next = sib.nextElementSibling;
        sib.remove();
        sib = next;
      }
    }

    // Hero carousel controls (prev/next arrows and dot indicators).
    removeAll(element, [
      'div._carousel-container_1be5a_2124 button._control-button_1bpp0_163',
      'div._carousel-container_1be5a_2124 div._indicator_161zr_18',
    ]);

    // Promos slider control buttons (prev/next) in the section header.
    removeAll(element, ['section._sectionHeader_yyrwl_2092 div._controls_rymlo_2092']);

    // "Ver todas" link wraps a <button>: unwrap to a plain link.
    element.querySelectorAll('section._sectionHeader_yyrwl_2092 a[href="/#Promociones"]').forEach((a) => {
      const btn = a.querySelector('button');
      if (btn) {
        a.textContent = btn.textContent.trim();
      }
    });

    // Papa Puntos callout: the whole box is a <button>. Rebuild as
    // logo image + paragraph + link so it is authorable default content.
    element.querySelectorAll('div._container_1r4s4_2092 button._container_1qckh_1').forEach((btn) => {
      const frag = document.createDocumentFragment();
      // The logo is an inline SVG data URI that the importer cannot upload:
      // reference the project icon /icons/papapuntos.svg instead.
      const pImg = document.createElement('p');
      pImg.textContent = ':papapuntos:'; // no hyphen: the Universal Editor cuts icon names at '-' on save
      frag.append(pImg);
      const desc = btn.querySelector('p._description_1cejy_2172');
      if (desc) {
        const p = document.createElement('p');
        p.textContent = desc.textContent.trim();
        frag.append(p);
      }
      const action = btn.querySelector('div._action-button_1cejy_2143');
      const actionText = (action && action.textContent.trim()) || 'Ver Papa Puntos';
      frag.append(makeLinkParagraph(document, '/papa-puntos', actionText));
      btn.replaceWith(frag);
    });

    // "Comenzar pedido" start-order CTA is a MUI <button> without href.
    element.querySelectorAll('div._stop-point_1be5a_2228 button').forEach((btn) => {
      const raw = btn.textContent.trim() || 'Comenzar pedido';
      const text = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
      // Bold link = primary button in this project (scripts.js decorateButtons).
      const p = makeLinkParagraph(document, '/pizzas', text);
      const strong = document.createElement('strong');
      strong.append(p.firstElementChild);
      p.append(strong);
      btn.replaceWith(p);
    });

    // Empty icon elements.
    removeAll(element, ['ion-icon', 'i[class^="icon-"]', 'span.MuiTouchRipple-root']);
  }

  if (hookName === 'afterTransform') {
    // Final cleanup of non-authorable leftovers (keep HTML comments).
    removeAll(element, [
      'script',
      'style',
      'noscript',
      'link',
      'iframe',
      'header',
      'nav',
      'footer',
      'div.ReactModalPortal',
    ]);
    // Internal links: Edge Delivery pages have no trailing slash
    // (/pizzas/ would 404), so normalize /path/ to /path.
    element.querySelectorAll('a[href^="/"]').forEach((a) => {
      const href = a.getAttribute('href');
      const m = href.match(/^(\/[^?#]*?)\/+([?#].*)?$/);
      if (m && m[1]) a.setAttribute('href', `${m[1]}${m[2] || ''}`);
    });
    // Leftover buttons are non-authorable UI controls.
    element.querySelectorAll('button').forEach((btn) => btn.remove());
    // Tracking/data attributes.
    element.querySelectorAll('*').forEach((el) => {
      [...el.attributes].forEach((attr) => {
        if (/^(data-(ga|gtm|track|testid)|onclick|onload)/i.test(attr.name)) {
          el.removeAttribute(attr.name);
        }
      });
    });
  }
}
