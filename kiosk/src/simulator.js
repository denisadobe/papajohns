/*
 * Showroom around the totem (landscape screens only): what this demo is, how it is built,
 * the pizzería of the kiosk, where the shopper is in the journey and the demo controls.
 */
const JOURNEY = [
  { id: 'attract', label: 'Espera' },
  { id: 'mode', label: 'Aquí o para llevar' },
  { id: 'menu', label: 'Menú' },
  { id: 'builder', label: 'Arma tu pizza' },
  { id: 'review', label: 'Revisa y cupón' },
  { id: 'name', label: 'Nombre' },
  { id: 'pay', label: 'Pago' },
  { id: 'done', label: 'Ticket' },
];

let refs = null;

export function initSimulator(actions) {
  const info = document.querySelector('.sim--info');
  if (!info) return;

  info.innerHTML = `
    <img class="sim__logo" src="/logo.svg" alt="Papa John's">
    <p class="sim__eyebrow">Demo · Adobe Commerce headless</p>
    <h1 class="sim__title">Totem de autoservicio</h1>
    <p class="sim__text">Así se pide en un totem vertical de 32" dentro de la pizzería: el cliente arma su pizza, aplica su cupón, paga y retira en el mesón.</p>
    <ul class="sim__stack">
      <li><span class="sim__dot sim__dot--commerce"></span><div><strong>Adobe Commerce</strong><span>Menú, stock, carro, cupones y pedido por GraphQL</span></div></li>
      <li><span class="sim__dot sim__dot--appbuilder"></span><div><strong>App Builder</strong><span>La pizzería del totem y su cobertura</span></div></li>
      <li><span class="sim__dot sim__dot--web"></span><div><strong>App web en Vercel</strong><span>Sin AEM: la misma tienda, otro canal</span></div></li>
    </ul>
    <section class="sim__card sim__card--store">
      <p class="sim__label">Pizzería del totem</p>
      <p class="sim__store" data-ref="store">Cargando…</p>
      <p class="sim__muted" data-ref="storeInfo"></p>
    </section>
    <section class="sim__card">
      <p class="sim__label">Recorrido</p>
      <ol class="sim__journey" data-ref="journey"></ol>
    </section>
    <p class="sim__tip"><strong>Tip de demo:</strong> en «Revisa tu pedido» usa el cupón <code>BIENVENIDA10</code>.</p>
    <div class="sim__controls">
      <button type="button" data-action="restart">Reiniciar totem</button>
      <button type="button" data-action="idle">Simular inactividad</button>
      <button type="button" data-action="reach">Modo accesible</button>
      <a href="?frame=0">Pantalla completa</a>
    </div>`;

  refs = {};
  info.querySelectorAll('[data-ref]').forEach((n) => { refs[n.dataset.ref] = n; });
  refs.journey.append(...JOURNEY.map((j) => {
    const li = document.createElement('li');
    li.className = 'sim__step';
    li.dataset.id = j.id;
    li.textContent = j.label;
    return li;
  }));
  info.querySelectorAll('[data-action]').forEach((b) => {
    b.addEventListener('click', () => actions[b.dataset.action]?.());
  });
}

export function simUpdate(state) {
  if (!refs) return;
  const current = JOURNEY.findIndex((j) => j.id === state.screen);
  [...refs.journey.children].forEach((li, i) => {
    li.classList.toggle('is-current', i === current);
    li.classList.toggle('is-done', i < current);
  });
  if (state.store) {
    refs.store.textContent = state.store.name;
    refs.storeInfo.textContent = [state.store.address?.replace(/\s*\(demo\)\s*$/i, ''), state.store.hours].filter(Boolean).join(' · ');
  }
}
