// Placeholder while the kiosk is being built: shows the configuration Vercel injected.
const config = {
  commerce: import.meta.env.VITE_COMMERCE_ENDPOINT,
  stores: import.meta.env.VITE_STORES_ENDPOINT,
  store: import.meta.env.VITE_KIOSK_STORE_ID,
};

document.querySelector('#app').innerHTML = `
  <main style="font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0; background: #2d5d2a; color: #fff; text-align: center;">
    <div>
      <h1 style="font-size: 3rem; margin: 0 0 12px;">Papa John's · Autoservicio</h1>
      <p style="font-size: 1.4rem; opacity: .85;">En construcción</p>
      <pre style="text-align: left; background: rgb(0 0 0 / 25%); padding: 16px; border-radius: 8px; font-size: .9rem;">${JSON.stringify({
    commerce: Boolean(config.commerce), stores: Boolean(config.stores), store: config.store || null,
  }, null, 2)}</pre>
    </div>
  </main>`;
