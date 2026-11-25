# comparadorPrecios — AliCart Optimizer

Extensión de Chrome (Manifest V3) que analiza el carrito de AliExpress y lo compara con Amazon.es y otros comercios para
recomendar la combinación de compra con menor coste final (incluidos recargos de importación), sin realizar pedidos ni pagos.

Estado: **M0/M1 en curso**. Ver `docs/ESTADO.md`, `docs/PLAN.md` y la especificación en `docs/ESPECIFICACION.md`.

## Estructura
- `packages/core` — dominio, pricing, matching, duties, optimizer, transactions (TypeScript puro, Vitest).
- `apps/extension` — MV3: service worker, content scripts, Side Panel (React + Vite), adaptadores.
- `tests/fixtures` — fixtures sanitizados (los sintéticos se marcan como tales).
- `docs/` — discovery, arquitectura, ADR, privacidad, informe de pruebas.
