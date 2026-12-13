# Backlog de tareas para `astras 6.3` — Extensión + MCP + Lanzamiento viral en X

**Fecha:** 2026-12-13  
**Objetivo:** Llevar **AliCart Optimizer** a un estado de producto pulido, instalable sin fricción y demostrable en 30 segundos en **dos formatos sobre el mismo motor determinista (`@cp/core`)**:
1. **Extensión de Chrome (MV3)** con Side Panel.
2. **Servidor MCP (`apps/mcp`)** para agentes de IA (Claude Desktop, Cursor, Claude Code, Antigravity, etc.).

**Dos modos de uso obligatorios (en ambos formatos):**
- **Producto libre ("elige el producto que quieras"):** el usuario puede elegir/escribir/pegar cualquier producto (o tomar el de la pestaña actual) y pulsar un botón directo (**«Opción más barata»**) que compare **AliExpress frente a otras páginas** (Amazon.es, eBay.es, PcComponentes y otras tiendas habilitadas) y devuelva la opción equivalente más barata con su desglose y enlace.
- **Carrito completo:** analizar un carrito de AliExpress y calcular la combinación óptima (incluso dividida entre tiendas).

**Meta de producto:** Proyecto open-source llamativo y técnicamente impecable para generar un **post/hilo viral en X** (sin monetización; enfoque en utilidad real, arquitectura limpia, transparencia y efecto "wow" en demo corta).

---

## Reglas no negociables (leer antes de tocar código)
- Leer [AGENTS.md](../AGENTS.md), [ESTADO.md](./ESTADO.md) y [ESPECIFICACION.md](./ESPECIFICACION.md).
- **No inventar** selectores de AliExpress, endpoints, campos de API ni códigos HS. Todo dato de demo debe etiquetarse como `SINTÉTICO`.
- **Nunca** pulsar pedir/pagar ni leer cookies, tokens, contraseñas, datos de pago o direcciones.
- **No sortear** CAPTCHA, anti-bot ni hacer scraping masivo.
- Importes en **céntimos enteros**; dato ausente ≠ `0`; no duplicar IVA/recargos.
- Permisos MV3 mínimos (`activeTab`, `scripting`, `storage`, `sidePanel`; hosts opcionales). Prohibido `<all_urls>`, `cookies`, `debugger`, `eval` y código remoto.
- **No editar** `packages/core/src/domain/types.ts` sin aprobación explícita.
- **No hacer commits** (dejar los cambios en el árbol y actualizar `docs/ESTADO.md`).
- Verificación obligatoria antes de entregar: `npm run typecheck && npm test && npm run build` (y `npm run test:e2e` si aplica).

---

## Fase 0 — Diagnóstico y cierre de base

- [x] **T0.1 — Verificar línea base:** `npm ci`, `typecheck`, `test` (136 tests unitarios) y `build` verdes. *(Nota: `npm run test:e2e` falló solo porque el puerto `8787` estaba ocupado por una instancia ya activa en el entorno; re-ejecutar con el puerto libre).*
- [x] **T0.2 — Conectar `OptimizationResult` real en el Side Panel:** verificado que `App.tsx` ya consume `/api/analyze` y `OptimizationResult`; actualizado además el banner superior para mostrar dinámicamente `data.label` (no hardcodeado a `SINTÉTICO`) y expuesto `POST /api/compare-product` + `api.compareProduct()` con 3 tests nuevos en `apps/api/tests/api.test.ts` listo para que `T1.2` y `T2.0` lo reutilicen.
- [x] **T0.3 — Modo *zero-setup* en la extensión:** si `apps/api` (`127.0.0.1:8787`) no está levantado, permitir ejecutar el motor `@cp/core` directamente en el Side Panel con el carrito y catálogo `SINTÉTICO` (o con ofertas manuales introducidas por el usuario), y conmutar automáticamente a `apps/api` (incluyendo eBay real) cuando el servidor local esté activo. Esto permite probar la extensión en 10 segundos sin levantar Node.

---

## Fase 1 — Servidor MCP para agentes (`apps/mcp`)

Crear un nuevo workspace `apps/mcp/` que reutilice `@cp/core` (y la lógica de catálogo/eBay de `apps/api` sin duplicar código, extrayendo un módulo compartido si hace falta).

- [x] **T1.1 — Estructura del workspace `apps/mcp`:**
  - Transporte `stdio` usando `@modelcontextprotocol/sdk` (compatible con Claude Desktop, Cursor, Claude Code y Antigravity).
  - Binario ejecutable (`bin` en `apps/mcp/package.json`) y script raíz (`npm run dev:mcp` / `npm run build`).
  - Garantizar que `stdout` sea estrictamente JSON-RPC (cualquier log o aviso solo a `stderr`).
- [x] **T1.2 — Herramientas MCP (todas de solo lectura, sin compra ni pago):**
  1. `analyze_cart`: recibe líneas de carrito (título, cantidad, precio, variante, URL opcional) + preferencias (`ownedMemberships`, `euOnly`, `allowCompatible`, `minSavingsCents`, `asOf`) y devuelve el `OptimizationResult` estructurado + resumen claro en Markdown (coste actual vs. plan óptimo, ahorro, reparto por tienda, cobertura y avisos de datos `SINTÉTICO`/incompletos).
  2. `compare_product` / `find_cheapest_option`: recibe **cualquier producto elegido por el usuario** (título/modelo, GTIN, marca+MPN, variante opcional o URL) y devuelve directamente **la opción más barata** comparando AliExpress con otras tiendas habilitadas (eBay live, ofertas manuales, catálogo demo), indicando cobertura por tienda, costes pendientes si faltan y por qué cada oferta queda como `exact`, `compatible`, `uncertain` o `rejected` (p. ej. ESP32 vs ESP8266, 3.3 V vs 5 V, pack de 2 vs 1).
  3. `optimize_with_custom_offers`: permite pasar un carrito y una lista de ofertas reales recopiladas por el usuario o el agente (Amazon.es, PcComponentes, AliExpress, etc. con URL, precio, envío, origen y membresía) para ejecutar el optimizador real `@cp/core` sobre datos reales.
  4. `get_status`: devuelve estado de tiendas (`ebay-api` live vs `SINTÉTICO` vs manual), nivel de evidencia fiscal actual (`C` hasta G0) y reglas normativas cargadas (UE 2026 / AEAT 2026).
- [x] **T1.3 — Prompt/Resource de demo inmediata:**
  - Exponer un recurso o prompt de ejemplo (`demo_cart`) con el caso estrella (carrito maker con ESP32, cables y accesorios donde el motor descarta un ESP8266, detecta un pack de 2 falso equivalente, respeta Prime y calcula si conviene dividir el pedido).
- [x] **T1.4 — Tests del MCP:**
  - Tests con Vitest probando las 4 herramientas contra cliente MCP en memoria/stdio, sin llamadas de red reales (mock de eBay igual que en `apps/api`), validando esquemas de entrada/salida y casos límite (precio ausente, moneda no EUR, errores saneados).

---

## Fase 2 — Pulido de la Extensión Chrome (MV3) para demo

- [x] **T2.0 — Selector libre de producto + botón «Opción más barata»:**
  - Permitir al usuario **elegir cualquier producto** en el Side Panel (buscador/campo libre por nombre, modelo, GTIN o URL, además de botón para detectar el producto de la pestaña actual si aplica) sin necesidad de tener un carrito armado.
  - Botón principal claro: **«Buscar opción más barata»**, que compara **AliExpress vs. otras páginas** (eBay.es vía API cuando haya credenciales, Amazon.es/PcComponentes/otras vía ofertas manuales o enlaces de búsqueda asistida, y catálogo `SINTÉTICO` en modo demo) y destaca en primer lugar la opción equivalente más barata con enlace directo para abrirla.
  - Respetar siempre el rigor de `@cp/core`: no dar por más barata una oferta con precio o envío desconocido, no confundir variantes/packs y mostrar la cobertura real de qué páginas se consultaron y cuáles requieren revisión manual.
- [x] **T2.1 — Captura manual de ofertas en el Side Panel:** añadir un formulario mínimo para pegar una oferta externa (tienda, URL, precio, envío, origen UE/no UE, requiere Prime) y recalcular al instante el plan óptimo multitienda.
- [x] **T2.2 — Cumplimiento UX y transparencia:**
  - Separación visual clara para ofertas de eBay (*no co-mingling*, ver `docs/discovery-marketplaces.md` §2.3).
  - Insignias inequívocas por origen de dato: `SINTÉTICO`, `MANUAL` o `eBay API (live)`.
  - Mantener el nivel fiscal en `C` (sin prometer ahorro aduanero no verificado) salvo que el operador aporte sesión real para pasar **G0**.
- [x] **T2.3 — Acabado visual orientado a vídeo/captura:**
  - Cabecera de impacto: **Total actual → Mejor plan** + ahorro en EUR y %.
  - Tarjetas claras de **"Por qué descartamos esta trampa"** (ej. *ESP8266 ≠ ESP32*, *Pack de 2 en vez de 1*, *Precio condicionado a Prime*).
  - Botón **"Copiar plan en Markdown"** para compartir o pegar en notas/chat. *(Hecho en `ShoppingList` de `App.tsx`)*
- [x] **T2.4 — Empaquetado limpio:** verificar `npm run build` y `npm run package` (generación de `comparador-precios-extension.zip`) y E2E con Playwright en verde.

---

## Fase 3 — Kit de lanzamiento para X (producto + narrativa)

- [x] **T3.1 — `README.md` de alto impacto:** actualizado con propuesta de valor, diagrama `mermaid`, guía de 60 s, ejemplo de `/api/compare-product` y principios técnicos. Configuración MCP incluida.
- [x] **T3.2 — Guion y borrador de post/hilo en `docs/LAUNCH-X.md`:** creado con 3 opciones de *hook*, guion de vídeo de 25 s, hilo de 4 tuits y checklist pre-publicación.

---

## Dependencias opcionales del usuario (no bloquean el desarrollo)
- **eBay API en vivo:** si el usuario añade `EBAY_CLIENT_ID` y `EBAY_CLIENT_SECRET` en `apps/api/.env`, validar con `npm run ebay:check -w apps/api` para grabar la demo con ofertas reales de `EBAY_ES`.
- **Puerta G0 (AliExpress real):** si el usuario aporta una sesión real de AliExpress, capturar selectores verificados del carrito y actualizar `docs/discovery.md`; si no, la demo funciona con `/demo/carrito-aliexpress`, modo asistido y ofertas manuales.
- **Idioma del lanzamiento en X:** confirmar con el usuario si prefiere `README.md` y el hilo de X en **español**, **inglés** o **bilingüe**.
