# Estado — traspaso de contexto

**2026-11-25 (claude):** proyecto creado. Esqueleto de carpetas, `package.json` (npm workspaces), `tsconfig.base.json`,
contratos comunes en `packages/core/src/domain/types.ts`, `AGENTS.md`, `docs/PLAN.md`, ADR-0001.
Oleada 1 delegada: W1-core (gpt) y W1-disc (gemini). W1-ext se lanza al integrar W1-core (comparten package-lock). Nivel fiscal provisional: **C** (sin acceso verificado).
**2026-11-25 (gemini):** W1-disc entregado (`docs/discovery.md`, `docs/discovery-marketplaces.md`, `docs/privacy.md`, `docs/decisions/ADR-0002-niveles-evidencia.md`). Nivel fiscal provisional confirmado en **C** (G0 bloqueado sin sesión real de AliExpress). Hallazgo crítico: Amazon PA-API 5 retirada (15/05/2026) y sustituida por Creators API (≥10 ventas/30 d), pero Amazon Associates prohíbe su uso en extensiones sin permiso escrito → Amazon.es arranca en modo manual por URL. 2.º comercio recomendado para futura API autorizada: **eBay.es** (Browse API, GTIN, `itemLocation`, 5.000 req/d; requiere proxy backend para `Client Secret`), complementado con **PcComponentes** en modo manual para España.
Pendiente: revisar entregas de la oleada 1, integrar y hacer commit.

**2026-11-25 (gpt/Codex): W1-core entregado sin commit.** Implementado `@cp/core` en
`packages/core/`: configuración TS estricta extendiendo `tsconfig.base.json`, scripts
`typecheck/test/lint`, exportaciones, documentación de API y módulos `pricing`, `matching`,
`optimizer`, `duties`, `transactions`. **Contrato `src/domain/types.ts` sin cambios.**
Instalación exclusivamente con `npm install -D -w packages/core vitest typescript`;
`package-lock.json` generado (listo para W1-ext).

- Pricing: enteros seguros, cantidades/packs, ausencia distinta de cero, totales por pedido,
  metadatos `includedInTotal` obligatorios cuando hay desglose, sin duplicar IVA/importación.
- Matching: GTIN con dígito de control, MPN/marca, texto/unidades, variantes, pack y estado;
  ESP32/ESP8266 y atributos incompatibles rechazados. Falta crítica → `uncertain` y exige
  aprobación por línea además de permitir coincidencias no exactas. IDs/ASIN no acreditan identidad.
- Optimizer: original siempre disponible; una oferta por línea seleccionada; bloqueos,
  restricciones y stock agregado; pedidos separados por plataforma/vendedor/logística;
  reglas explícitas para portes/mínimos/envío gratuito/cupones no acumulables/IVA/importación.
  Precios condicionados a membresías solo con `ownedMemberships`. Enumeración pequeña,
  beam acotado, desempates deterministas. `QuoteProvider` inyectado, caché local y máximo
  predeterminado de 5 solicitudes; sin cotización requerida → `incomplete`, total ausente.
  Referencia y cotizaciones vinculadas al contexto/fecha. Hasta cuatro vistas de objetivos,
  todos los escenarios en `evaluatedPlans` y etiqueta «mejor combinación evaluada».
  Menos grupos solo con evidencia por envío; prevalece coste como primer objetivo.
- Duties: datos versionados por mercado/fecha de la especificación (300 céntimos/categoría
  2026-07-01..2028-07-01 exclusivo; AEAT 200 desde 2026-11-01), inmutables; modo apagado
  por defecto, puerta de elegibilidad conservadora y **sin cálculo fiscal integrado**.
- Transactions: solo tipos, planificador y reductor puros pending/applied/verified/failed,
  confirmación/contexto, añadir/verificar antes de retirar, fallo detiene, recuperación
  asistida. Externos → lista; retirar originales exige confirmación separada. Sin ejecutor.
- Fixtures `tests/fixtures/core.synthetic.ts` marcados **SINTÉTICO**: §7.3/§7.4 y variantes
  donde pierde el mixto por portes, mínimo, stock o pérdida de cupón.
- Verificación raíz: `npm run typecheck && npm test` y `npm run lint` pasan;
  **106 tests / 3 archivos**, incluidos AC02, AC03 (40 cestas contra fuerza bruta independiente),
  AC12, límites beam con 50 líneas, presupuesto de cotizaciones, grupos y cambios de contexto/fecha.

**Decisiones auxiliares / integración pendiente:** al faltar pack/estado original en `CartLine`,
el consumidor debe aportar `options.matching[lineId]` con evidencia; no se presupone nuevo ni
pack de una unidad. `OrderRule.finalCostsKnown` es garantía explícita del adaptador, no inferencia;
para promociones complejas usar cotización conjunta. `asOf` por defecto es el instante del
snapshot; el consumidor debe pasar hora actual para revalidar y renovar fingerprint con cambios
de contexto. `coverage` lo declara el consumidor (tiendas no consultadas por defecto).
Beam usa precios parciales y no garantiza óptimo global; una misma asignación puede satisfacer
varios objetivos. Pendientes: revisión de claude, integración UI/adaptadores W1-ext y datos reales
G0; nivel fiscal sigue **C**. No se ha tocado `clasRo`, hecho commit ni integrado nada.

**2026-11-25 (claude): oleada 1 integrada (commit) y demo de la extensión + servidor local.**
- Revisión W1-core/W1-disc: typecheck y 106 tests verdes → commit `9df7fec`.
- Usuario autoriza un servidor pequeño con las APIs → **ADR-0003**: `apps/api` (Node http + tsx, solo 127.0.0.1:8787,
  catálogo SINTÉTICO de 4 productos y 3 tiendas, usa `@cp/core`). Casos de demo: ESP8266, pack de 2 y 5 V rechazados
  por el motor; precio ausente en eBay → planes incompletos; precio Prime solo si el usuario declara Prime. 6 tests.
- `apps/extension` (MV3, React + Vite): permisos `activeTab, scripting, storage, sidePanel`; hosts solo opcionales.
  Service worker con mensaje validado `capture-cart` que inyecta `captureCart` (función autocontenida) en la pestaña
  activa. Selectores: página de prueba local; **AliExpress real = `null` (pendiente G0) → modo asistido**.
  Side Panel: resumen (actual → mejor, ahorro), propuestas, «Cómo comprarlo» por tienda con enlaces, comparativa por
  tienda con cobertura, productos con ofertas y motivos de descarte, bloqueo por línea, preferencias persistidas
  (tiendas, almacenes UE, Prime, ahorro mínimo, valoración, fecha). Estados: sin servidor, sin permiso, no es carrito,
  vacío, modo asistido, analizando. 5 tests. Build → `apps/extension/dist` (background.js sin imports ni eval).
- Pendiente: E2E con Playwright cargando la extensión (no instalado), CI, `npm run package` (requiere `zip`),
  G0 con sesión real de AliExpress, eBay Browse API real vía `apps/api` (credenciales del usuario).

**2026-11-25 (claude): W1-ext + API + demo comprometidos.** `npm run demo` arranca el servidor de demo en
`http://127.0.0.1:8787`. Para cargar la extensión: Chrome → Extensiones → Modo desarrollador → Cargar sin empaquetar → `apps/extension/dist/`.
Flujo de demo: (1) `npm run demo`, (2) abrir Chrome con la extensión cargada, (3) ir a `http://127.0.0.1:8787/demo/carrito-aliexpress`,
(4) pulsar el icono AliCart → «Analizar carrito» o «Usar carrito de ejemplo».

**2026-11-25 (claude): OLEADA 1 CERRADA.** Commit `36b7c15` añade:
- `tests/e2e/sidepanel.spec.ts` + `playwright.config.ts`: 1 test E2E que arranca la API, sirve el build y verifica el Side Panel. **1 E2E verde.**
- `.github/workflows/ci.yml`: pipeline CI completo (typecheck → test → build ext + api).
- `package.json`: `test:e2e = playwright test`, `package` empaqueta con zip.
- Checks finales: typecheck + 117 tests unitarios + 1 E2E **verdes**.

**Estado oleada 2 (bloqueada hasta G0):**
- Bloqueo G0: selectores reales de AliExpress requieren sesión con el operador presente.
- eBay Browse API: requiere credenciales del usuario (`Client ID` + proxy backend).
- `npm run package` requiere `zip` instalado en el sistema.
- Siguiente paso disponible sin G0: integración optimizer ↔ Side Panel (pasar OptimizationResult real al componente React, hoy usa datos mock).
