# TrimCart · Chrome Web Store

Draft for 0.1.0-beta.1 (manifest 0.1.0). Submit only after checking deployment, store terms, publisher contact, data disclosures and the real-world trial. No submission is automated.

## English listing

**TrimCart — Cart optimiser**

Compare your AliExpress Spain basket in euros. Read the active cart when you choose, lock items you want to keep and add offers from other stores. Review known shipping costs, check variants and see which costs still need confirmation.

Try the example cart without an account or API keys. Optional catalogue searches require a local service and your own credentials. With MCP, an assistant can supply listings and complete quotes for comparison. Check each total yourself. TrimCart never orders, pays or changes your basket. Some labelled AliExpress links may earn a commission. Direct links are available. Independent project, unaffiliated with the stores.

## Ficha en español

**TrimCart — Optimizador de carrito**

Compara tu cesta de AliExpress España en euros. Lee la cesta activa cuando quieras, bloquea los artículos que quieras conservar y añade ofertas de otras tiendas. Revisa portes, variantes y gastos pendientes de confirmar.

Prueba el carrito de ejemplo sin cuenta ni claves. Las búsquedas opcionales de catálogo requieren un servicio local y credenciales propias. Con MCP, un asistente puede aportar fichas y cotizaciones completas. Comprueba los totales antes de comprar. TrimCart nunca pide, paga ni cambia tu cesta. Algunos enlaces señalados de AliExpress pueden generar comisión. También hay enlaces directos. Proyecto independiente de las tiendas.

## Reviewer notes

Single purpose — compare the cost of buying the same selected products across stores.

- activeTab grants temporary access after the toolbar click.
- scripting runs bundled extraction functions on the user-selected page.
- storage keeps preferences locally and passes a short-lived tab ID and click timestamp through session storage.
- sidePanel displays comparisons alongside store pages.
- No remote executable code. No persistent host permissions.
- Disclose website content and commercial product URLs processed for comparison. Review purchase-related data and optional local API, catalogue, affiliate and MCP transfers against the actual dashboard questions. Never certify that optional transfers cannot occur.
- Open the toolbar icon on an ordinary webpage, choose Use example cart, inspect Proposals and Products, then Preferences → Clear panel data. No credentials, payment or external service required. The demo is synthetic.
- After deployment check /privacy/, /es/privacy/, /support/ and /es/support/ on trimcart.continuousdisintegration.com. Private support and privacy contact · Continuous Disintegration · [srm.labs@proton.me](mailto:srm.labs@proton.me).

## Assets and beta packaging

Run from the root with Node 22, Playwright Chromium and FFmpeg installed.

```sh
npm ci
npm run package
node docs/store/capture.mjs
bash docs/store/media.sh
```

Upload the root ZIP containing manifest.json, never an outer Actions artifact. Use the 128 px manifest icon and the five 1280×800 screenshots under each language. Clips are silent and use the same synthetic demo. Keep the existing narrated trailer on the landing page.

[Listing guide](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) · [Privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)
