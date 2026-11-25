# comparadorPrecios — AliCart Optimizer

Extensión de Chrome (Manifest V3) que analiza el carrito de AliExpress y lo compara con Amazon.es y otros comercios para
recomendar la combinación de compra con menor coste final (incluidos recargos de importación), sin realizar pedidos ni pagos.

Estado: **demo funcional (oleada 2, datos SINTÉTICOS)**. Ver `docs/ESTADO.md`, `docs/PLAN.md` y la especificación en `docs/ESPECIFICACION.md`.

## Estructura
- `packages/core` — dominio, pricing, matching, duties, optimizer, transactions (TypeScript puro, Vitest).
- `apps/extension` — MV3: service worker, lector del carrito (inyección bajo `activeTab`), Side Panel (React + Vite).
- `apps/api` — servidor local de APIs (127.0.0.1:8787) con catálogo SINTÉTICO; ver ADR-0003.
- `tests/fixtures` — fixtures sanitizados (los sintéticos se marcan como tales).
- `docs/` — discovery, arquitectura, ADR, privacidad, informe de pruebas.

## Probar la demo
1. `npm install`
2. `npm run dev:api` — servidor en http://127.0.0.1:8787 (déjalo abierto).
3. `npm run build -w apps/extension` — genera `apps/extension/dist`.
4. Chrome → `chrome://extensions` → modo desarrollador → «Cargar descomprimida» → `apps/extension/dist`.
5. Abre http://127.0.0.1:8787/demo/carrito-aliexpress, pulsa el icono de la extensión y luego **Analizar carrito**
   (o «Usar carrito de ejemplo» en cualquier pestaña).

Vista previa sin instalar: `npx vite preview -w apps/extension` (o desde `apps/extension`) y abre `sidepanel.html?demo`.
