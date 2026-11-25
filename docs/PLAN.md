# Plan de ejecución (coordinador: claude) — 2026-11-25

Fuente: `docs/ESPECIFICACION.md` §10–§12. Orden: A0 + A8 (investigación) en paralelo con A1/A3/A4 (esqueleto y motor
sintético). A2 real, modo fiscal y A6 quedan bloqueados hasta la puerta G0.

## Oleada 1 (en curso)

| ID | Agente | Encargo | Rutas exclusivas | Criterio de paso |
| --- | --- | --- | --- | --- |
| W1-core | gpt | Paquete `@cp/core`: pricing (céntimos, ausente≠0, no doble IVA), matching determinista (GTIN/MPN/marca/variante/pack; rechazos ESP32≠ESP8266), optimizer (enumeración exhaustiva + beam acotado, multitienda, coste por pedido, envío gratis condicionado, membresías no presupuestas), duties versionado por fecha (solo reglas, nivel bloqueado), fixtures sintéticos §7.3 y §7.4 + variantes donde el mixto pierde | `packages/core/**`, `tests/fixtures/**` | `npm run typecheck && npm test` verdes; AC02, AC03, AC12 cubiertos por tests |
| W1-ext (tras W1-core: comparten lockfile) | gpt + UI claude | Extensión MV3 instalable (Vite + React + TS): manifest con permisos mínimos y host permissions opcionales, service worker con mensajería tipada y validada, estado persistido, Side Panel con estados de §4, proveedor **manual por URL** (AliExpress/Amazon.es), content script de AliExpress que solo lee el DOM bajo acción del usuario detrás de un adaptador con selectores **pendientes de G0** (usar páginas fixture locales), lista de compra por tienda; `npm run build` → `apps/extension/dist`, `npm run package` → ZIP; Playwright E2E contra fixtures locales; CI en `.github/workflows/ci.yml` | `apps/extension/**`, `tests/e2e/**`, `.github/**`, `package-lock.json` | build + typecheck + test + test:e2e verdes; AC06, AC08, AC13 |
| W1-disc | gemini | `docs/discovery.md` (plantilla de matriz E01–E15, procedimiento G0, qué puede/no puede saberse sin sesión real, nivel provisional C) y `docs/discovery-marketplaces.md` (Amazon.es: PA-API/Creators API y condiciones de afiliación; eBay Browse API, Miravia, PcComponentes, Temu: acceso, límites, términos; recomendación del 2.º comercio). Además `docs/privacy.md` y `docs/decisions/ADR-0002-niveles-evidencia.md`. Citar fuentes con fecha; marcar lo no verificado | `docs/discovery*.md`, `docs/privacy.md`, `docs/decisions/ADR-0002*` | Fuentes primarias enlazadas; nada presentado como verificado sin evidencia |

## Oleada 2 (tras revisar W1)
- Integración core ↔ extensión (optimizer en el Side Panel), comparativa por plataforma, AC14 (cobertura).
- G0 con el operador (sesión real de AliExpress): selectores reales del adaptador, decisión A/B/C.
- Proveedor Amazon.es asistido / API si hay credenciales autorizadas.

## Oleada 3
- A6 (cambios en carrito con confirmación) solo si G0 lo permite; QA/seguridad (A7); `docs/test-report.md`, matriz de requisitos.

## Bloqueos que requieren al usuario
- Sesión legítima de AliExpress con el operador presente (G0).
- Credenciales de Amazon Associates / PA-API y del 2.º comercio, si se quieren integraciones automáticas.
