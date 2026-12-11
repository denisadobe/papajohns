/*
 * Demo panel next to the totem (landscape screens only), for the Papa John's team: what
 * self-service in the store is, the journey in numbered steps, the connected pizzería and the
 * demo controls.
 */
const JOURNEY = [
  { id: 'attract', label: 'Pantalla de espera' },
  { id: 'mode', label: 'Comer aquí o para llevar' },
  { id: 'menu', label: 'Menú' },
  { id: 'builder', label: 'Arma tu pizza' },
  { id: 'review', label: 'Revisa tu pedido y cupón' },
  { id: 'name', label: 'Nombre' },
  { id: 'pay', label: 'Pago' },
  { id: 'done', label: 'Ticket' },
];

const PANEL = `
  <img class="sim__logo" src="/logo.svg" alt="Papa John's">
  <p class="sim__eyebrow">Demo · Autoservicio en tienda</p>
  <h1 class="sim__title">Totem de<br><span>autoservicio</span></h1>
  <p class="sim__lead">Así se vería el pedido en las tiendas Papa John's: el cliente arma su pizza, usa sus cupones y paga solo; el equipo recibe el pedido listo para preparar.</p>
  <ul class="sim__chips">
    <li>Menos filas en hora punta</li>
    <li>Ticket más alto con sugerencias</li>
    <li>Mismo menú y precios que la web</li>
  </ul>
  <section>
    <p class="sim__label">Así se pide</p>
    <ol class="sim__journey" data-ref="journey">
      ${JOURNEY.map((j) => `<li class="sim__step" data-id="${j.id}">${j.label}</li>`).join('')}
    </ol>
  </section>
  <p class="sim__tip"><strong>Para probar:</strong> en «Revisa tu pedido» usa el cupón <code>BIENVENIDA10</code>.</p>
  <p class="sim__where">Conectado a <strong data-ref="store">Papa John's</strong></p>
  <div class="sim__controls">
    <button type="button" data-action="restart">Reiniciar</button>
    <button type="button" data-action="idle">Simular inactividad</button>
    <button type="button" data-action="reach">Modo accesible</button>
    <a href="?frame=0">Pantalla completa</a>
  </div>`;

let refs = null;

export function initSimulator(actions) {
  const panel = document.querySelector('.sim');
  if (!panel) return;
  panel.innerHTML = PANEL;
  refs = {
    journey: panel.querySelector('[data-ref="journey"]'),
    store: panel.querySelector('[data-ref="store"]'),
  };
  panel.querySelectorAll('[data-action]').forEach((b) => {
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
  if (state.store) refs.store.textContent = state.store.name;
}
