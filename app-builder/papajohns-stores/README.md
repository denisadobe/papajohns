# Papa John's: pizzerias (App Builder)

App Builder app for the Papa John's demo on Adobe Commerce as a Cloud Service:

| Part | What it does |
|---|---|
| **"Papa John's > Pizzerías" screen in the Commerce admin** (Admin UI SDK) | Add, edit, delete and **pause** pizzerias: address, location, delivery radius, time, fee, hours |
| `coverage` action (public) | Given an address (lat/lng): which open pizzeria delivers, the time and the fee. For pickup, the nearest pizzerias |
| `geocode` action (public) | Address autocomplete for Chile (Geoapify or Mapbox when a key is set, otherwise Photon/OpenStreetMap) |
| `order-assign` action (Commerce event) | When an order with pizzas is placed, it assigns the pizzeria and writes a comment on the order in the admin |

Stock stays global in Commerce. The pizzerias decide **who serves** the order, not the stock. The data lives in App Builder State, with no extra database. The first read creates 5 demo pizzerias in Santiago.

## One-time setup

### 1. Workspace in the Developer Console (Porto project)
1. Open the Porto project in the [Adobe Developer Console](https://developer.adobe.com/console) and click **Add workspace** → name it `PapaJohns`.
2. In the workspace, click **Add service → API** and add:
   - **Adobe Commerce as a Cloud Service** (with an **OAuth Server-to-Server** credential);
   - **I/O Management API**.
3. Click **Download all** in the workspace and save the JSON file.

### 2. Secrets in GitHub (repository `denisadobe/papajohns`)
*Settings → Secrets and variables → Actions → New repository secret*:
- `AIO_WORKSPACE_JSON`: paste **the whole contents** of the JSON downloaded in step 1 (required).
- `GEOAPIFY_KEY`: chave gratuita do [Geoapify](https://myprojects.geoapify.com) (3.000 buscas/dia, sem cartão) para o autocomplete de endereço. **Recomendado**: o serviço gratuito sem chave (Photon) é instável.
- `MAPBOX_TOKEN`: alternativa ao Geoapify (chave pública do Mapbox).

Once the secret is saved, run **Actions → "Deploy App Builder (papajohns-stores)" → Run workflow**. After that, every change to this folder deploys on its own.

### 3. Enable the screen in the Commerce admin
1. *Stores → Configuration → Adobe Services → Admin UI SDK*: **Enable Admin UI SDK = Yes**. Keep **Enable local testing = No**.
2. Click **Configure eligible extensions**, choose the `PapaJohns` workspace and select **Papa John's - Pizzerías**.
3. Click **Refresh selected extensions**. The **Papa John's → Pizzerías** menu appears in the admin.

### 4. Order event (assigning the pizzeria)
1. *Stores → Configuration → Adobe Services → Adobe I/O Events*:
   - **General configuration**: paste the same workspace JSON into *Adobe I/O Workspace Configuration*, fill in the *Instance ID* (e.g. `papajohns`) and click **Create Event Provider**. If Porto already has a provider configured, reuse it.
   - **Commerce events**: *Enabled = Yes*, *Merchant ID* `papajohns`, *Environment ID* `demo`.
2. Subscribe to the event **`observer.sales_order_place_after`** (admin events subscription screen).
3. In the Developer Console, in the `PapaJohns` workspace: **Add service → Event** → Commerce provider → choose **sales_order_place_after** → as the destination choose **Runtime action → `papajohns/order-assign`**.

### 5. Shipping methods (native, already exist or are one-click)
- **Flat Rate** = delivery (to the address).
- **Free Shipping** = pickup in store (the order is assigned to the pizzeria nearest the address).

## Checking that it works
- In the admin: **Papa John's → Pizzerías** lists the 5 demo pizzerias. Pause one with the switch.
- Coverage: open `https://<namespace>.adobeio-static.net/api/v1/web/papajohns/coverage?lat=-33.425&lng=-70.611` → `covered: true`, Providencia. With Providencia paused, another pizzeria takes over.
- Order: place an order with pizza → in *Sales → Orders → order → Comments* you'll see "Papa John's: pedido asignado a …".

## Development
- `npm test`: coverage rules, validation, address search and assignment (no Adobe credentials).
- Code: `src/commerce-backend-ui-1/actions` (actions) and `src/commerce-backend-ui-1/web-src` (admin screen).
