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

**2026-11-25 (claude): oleada 2 — integración eBay Browse API (W2-ebay) delegada.**
- Las credenciales (`App ID`/`Client ID` y `Cert ID`/`Client Secret`) solo puede obtenerlas el usuario registrándose en
  eBay Developers Program y aceptando el API License Agreement; ningún agente crea cuentas ni acepta términos por él.
- W2-ebay-impl (gpt): proveedor `ebay` en `apps/api` (OAuth client credentials, Browse API `EBAY_ES`, sandbox/producción,
  credenciales solo por variables de entorno `.env` no versionado, caché y presupuesto de llamadas, fallback SINTÉTICO).
- W2-ebay-doc (gemini): `docs/ebay-credenciales.md` (guía paso a paso) + verificación de cláusulas pendientes del License Agreement.
**2026-11-25 (gemini): W2-ebay-doc entregado sin commit.**
- Creado `docs/ebay-credenciales.md`: guía paso a paso en español alineada con `apps/api/.env.example` y `apps/api/src/ebay-check.ts` (alta en `developer.ebay.com`, creación de keysets Sandbox/Production, ubicación de `App ID (Client ID)` y `Cert ID (Client Secret)`, requisito de *Marketplace Account Deletion* y exención *Not persisting eBay data* para Production, límites de 5.000 req/día y *Application Growth Check*, configuración de `apps/api/.env`, verificación con `npm run ebay:check -w apps/api` y advertencia de no versionar ni compartir `.env`).
- Actualizada únicamente la sección **2.3** de `docs/discovery-marketplaces.md` con fuentes primarias consultadas el 2026-11-25 (`developer.ebay.com/join/api-license-agreement`, `marketplace-account-deletion`, `buy-requirements.html`):
  - **Caché/frescura:** anuncios ≤ 6 h y otro *eBay Content* ≤ 24 h (divulgar desfase si no es en vivo; borrar anuncios retirados).
  - **Extensión + proxy backend y comparador:** sin prohibición expresa a extensiones en fuentes consultadas, pero `Cert ID` debe permanecer en servidor; **hallazgo UX crítico:** *Public Display* prohíbe mezclar (*co-mingle*) *eBay Content* con anuncios de terceros — debe mostrarse **visualmente aislado**; distribución a terceros exige sublicencia acotada con eBay como tercero beneficiario.
  - **Atribución y enlaces:** usar `itemWebUrl`, enlace a política de privacidad si se muestra *eBay Content*/vendedor (`seller.username`), restricciones de marca/logos.
  - Mantenidos como **`PENDIENTE DE VERIFICAR`**: requisitos exactos de logotipo para consumo solo-lectura de `Browse API` sin *Order/Checkout* ni *EPN*, encaje jurídico definitivo de *Public Display* en distribución pública multiusuario y validación operativa real E12 en `EBAY_ES`.

**2026-11-25 (gpt/Codex): W2-ebay-impl entregado sin commit.**
- Implementado `apps/api/src/ebay.ts`: proveedor Browse oficial, OAuth client credentials con token
  privado en memoria/renovación anticipada y una sola emisión concurrente; secreto exclusivamente
  desde `EBAY_CLIENT_ID`/`EBAY_CLIENT_SECRET`. Entorno sandbox predeterminado, producción explícita,
  marketplace `EBAY_ES` predeterminado. Lector opcional mínimo de `apps/api/.env`, sin dependencias,
  sin expansión de variables y con prioridad del entorno; `.env.example` sin valores reales y
  excepción local de gitignore para poder versionar únicamente ese ejemplo.
- Consultas mínimas GTIN → marca+MPN → título normalizado, `limit=3`, filtro FIXED_PRICE,
  cabecera de marketplace; no se envían carrito, cantidades, variantes, URLs, buyer context ni
  datos personales. Mapeo explícito de campos documentados: precio EUR entero, país, vendedor,
  estado, URL sin query y fecha de entrega. No se copian identificadores/pack/variante de la
  consulta como evidencia del resultado. Precio oculto/ausente, moneda no EUR y portes desconocidos
  permanecen ausentes; cero solo explícito. Sin IVA/aranceles añadidos ni conversión de moneda.
- `Offer` no tiene portes/porcentaje de feedback: se conservan como metadatos locales del subtipo
  `EbayOffer` (`shippingCents`, `conditionText`, `sellerFeedbackPercentage`), sin cambiar el core ni
  convertir porcentaje en estrellas. Modo real excluye reglas eBay SINTÉTICAS del optimizer:
  no se presentan totales finales completos sin cotización verificable. Matching conservador.
- Caché de ofertas 60 s y máximo 200 consultas, almacena solo datos mapeados. Presupuesto de
  5 llamadas por análisis **incluye OAuth**; cuota local de 4.900 llamadas/día UTC por instancia,
  incluidos fallos. Límite en memoria: reinicios/otros procesos/otras apps no quedan coordinados.
  Timeout 10 s, redirecciones bloqueadas, sin reintentos; error/429 devuelve cobertura `error` y
  consulta sin ofertas, pausa 60 s, sin cuerpos ni excepciones upstream en logs/respuestas.
- Integrado en `/api/offers`, `/api/analyze`, `/api/marketplaces`: eBay publica `mode: synthetic`
  o `ebay-api` y `env`. Sin credenciales mantiene catálogo SINTÉTICO; con credenciales fallidas
  no lo sustituye silenciosamente por ficción. Las otras tiendas continúan SINTÉTICAS.
- `npm run ebay:check -w apps/api`: una búsqueda de prueba y OAuth necesario, resumen exclusivamente
  de modo/entorno/estado/conteos. Probado sin credenciales: cero red, salida explicativa, código 1
  esperado. Prueba autenticada y contraste ficha/checkout pendientes de credenciales del operador.
- `apps/api/README.md` documenta configuración, mapeo, privacidad, límites y operación. Sin nuevas
  dependencias; `package-lock.json` no requiere cambios. Contrato `packages/core/src/domain/types.ts`
  intacto. Modificación documental limitada a este resumen obligatorio.
- Verificación raíz: `npm run typecheck && npm test && npm run build` **VERDES**, **133 tests**
  (106 core + 5 extensión + 22 API). 16 pruebas nuevas eBay: OAuth, TTL/cache, renovación y
  concurrencia de token, GTIN/q, mapeo/ausencias, errores 429/401/500, excepciones saneadas,
  presupuesto, contador diario/reset, fallback, endpoint y lector `.env`. Fetch inyectado/mockeado,
  HTTP del endpoint también simulado; ninguna llamada de red en tests. Suite demo aislada del
  entorno real para impedir llamadas accidentales aunque el operador exporte credenciales.

**2026-12-13 (gemini):** creado backlog de traspaso para `astras 6.3` en `docs/TAREAS-ASTRAS-6.3.md`.
- Objetivo definido por el usuario: producto open-source orientado a visibilidad/post viral en X (sin monetización)
  que funcione en paralelo como **extensión Chrome MV3** (con modo zero-setup + selector libre de cualquier producto
  con botón directo «Opción más barata» comparando AliExpress con otras páginas + ofertas manuales + pulido visual)
  y como **servidor MCP (`apps/mcp`)** para agentes de IA sobre el mismo motor determinista `@cp/core`.
- Incluye Fases 0–3 (integración real del Side Panel, `apps/mcp` con 4 herramientas de solo lectura y tests,
  pulido de extensión y kit de lanzamiento `README.md` + `docs/LAUNCH-X.md`), respetando todas las reglas de
  `ESPECIFICACION.md` y `AGENTS.md`. Sin cambios en código ni en `packages/core/src/domain/types.ts`.

**2026-12-13 (gemini): adelantadas tareas base y kit de lanzamiento (sin commit).**
- **API (`apps/api/src/app.ts`):** implementado `compareProduct()` y endpoint `POST /api/compare-product` (compara un producto libre elegido por el usuario en AliExpress frente a catálogo/eBay/`customOffers` manuales y devuelve la opción más barata verificada usando `@cp/core`). Añadido cliente `api.compareProduct()` en `apps/extension/src/sidepanel/api.ts`.
- **Extensión (`apps/extension/src/sidepanel/App.tsx`):** banner de origen dinámico (`data.label`) + botón **«Copiar Markdown»** en `ShoppingList`.
- **Documentación y lanzamiento X:** reescrito `README.md` (arquitectura `mermaid`, arranque en 60 s, principios técnicos) y creado `docs/LAUNCH-X.md` (3 *hooks*, guion de vídeo de 25 s, hilo de 4 tuits y checklist).
- **Verificación:** `npm run typecheck && npm test && npm run build` **VERDES** (**136 tests**: 106 core + 5 extensión + 25 API, +3 tests nuevos para `compareProduct`). `npm run test:e2e` no pudo arrancar la API de prueba porque el puerto `8787` ya estaba ocupado localmente. Contrato `packages/core/src/domain/types.ts` intacto.
- **Pendiente para `astras 6.3` (tareas complejas):** `T0.3` (modo *zero-setup* offline en extensión), `T1.1–T1.4` (servidor MCP `apps/mcp` + tests stdio), `T2.0–T2.3` (UI selector libre + botón «Opción más barata» + formulario de ofertas manuales + aislamiento visual de eBay) y `T2.4` (empaquetado ZIP + E2E con puerto 8787 libre).

**2026-12-13 (gpt/Codex) — T0.3, T1.1–T1.4, T2.0–T2.4 y configuración MCP entregados en el árbol, sin commit.**

- Extraída la comparación común en `apps/api/src/comparison.ts`. API, extensión sin servidor y MCP usan el mismo motor. El navegador no incluye OAuth ni código Node. La extensión vuelve a intentar la API en cada comparación y conserva los errores de validación.
- Panel MV3 con selector por producto, GTIN o URL, captura del enlace de una ficha de AliExpress bajo acción del usuario, ofertas manuales por producto y línea, porcentaje de ahorro, motivos de descarte, secciones separadas de eBay y etiquetas de origen. El catálogo del selector libre es optativo. Una URL por sí sola no acredita identidad ni extrae precios. Se eliminan parámetros y fragmentos de los enlaces.
- `apps/mcp` con SDK y Zod, binario `alicart-mcp`, cuatro herramientas de lectura y recurso `alicart://demo_cart`. La optimización manual funciona sin red. Las ofertas manuales son pedidos independientes y solo se indican portes cuando el usuario confirma todos los costes. Sin portes no heredan tarifas de demo. Una alternativa compatible requiere permiso y aprobación individual. Contrato del core intacto.
- README con configuración, CI Node 22, pruebas con puertos efímeros y empaquetado con fflate sin comando zip. Comprobados `npm ci`, lint, typecheck, 143 pruebas Vitest (106 core, 25 API, 5 extensión, 7 MCP), build, package y 4 E2E Playwright. Una prueba carga la extensión descomprimida en Chromium y recalcula un carrito sin servidor. ZIP verificado contra los cinco archivos del build. Prueba stdio del binario compilado con datos SINTÉTICOS sin Prime, 46,38 € → 43,07 €.
- Sin pruebas autenticadas ni compras. G0 de AliExpress sigue pendiente del operador y el nivel fiscal se mantiene en C. eBay probado con respuestas simuladas, sin validación de producción. Amazon.es y PcComponentes requieren aportación manual fuera de la demo. No se ha publicado ni distribuido el paquete.

**2026-12-13 (gpt/Codex) — intento de prueba real G0, AliExpress España.** La portada mostró verificación CAPTCHA antes de acceder al carrito. Se detuvo la navegación automatizada, sin sortear la verificación, modificar líneas ni iniciar pedido. Sin cotizaciones reales comparables, grupos y ahorro fiscal desconocidos (nivel C). Para E04/E09 se necesita al operador con sesión legítima o capturas recortadas A/B/A de los importes, manteniendo referencias, variantes, cantidades y contexto. La reducción del recargo por sí sola no acredita menos grupos. Control separado SINTÉTICO sin Prime: artículos −332 céntimos, portes +1 céntimo, ahorro neto 331 céntimos, sin grupos confirmados. Typecheck y 143 pruebas Vitest verdes.

**2026-12-13 (gpt/Codex) — MCP de compra conversacional asistida.** Añadidos el prompt `comprar_en_aliexpress` y la quinta herramienta de lectura `assist_aliexpress`. Genera una lista con variantes, packs, cantidades y enlaces públicos aportados, pausa ante verificación y retoma con observaciones manuales A/B/A reenviadas por el cliente. Exige contexto confirmado y estabilidad de la cesta original, distingue ahorro total y diferencia de recargo incluido, y conserva grupos desconocidos. Sin navegación, evasión de CAPTCHA, persistencia de sesiones, cambios de carrito, pedidos ni pagos. G0 sigue bloqueado, nivel C. README actualizado. Typecheck, 147 pruebas Vitest (11 MCP), build y lint verdes. Probados prompt y pausa del CLI compilado por stdio sin conexión a la tienda. Sin commit.

**2026-12-13 (gpt/Codex) — prueba MCP con la lista del sampler ESP32-S3.** Ejecutado el binario compilado por stdio con `assist_aliexpress`. Lista manual de 27 líneas en `apps/mcp/examples/sampler-esp32.md` y entrada reutilizable en `sampler-esp32.json`, basadas en el diseño local del 29/10/2026, versión de pulsadores simples, cuatro salidas y batería. Resultado `find_items`: tres enlaces históricos sin verificar y 24 líneas pendientes de ficha. Estimación del diseño de 101–187 € en piezas, sin cotización, carrito ni ahorro fiscal observado. Typecheck y 147 pruebas verdes.

**2026-12-13 (gpt/Codex) — revisión de compras desde el navegador y MCP.** Nuevas herramientas `open_aliexpress_review` y `get_aliexpress_review`. Página local en 127.0.0.1 con apertura opcional en el navegador, revisión por producto, enlaces públicos aportados, comparación A/B/A manual en EUR, borrado y caducidad en una hora. `npm run sampler` abre el ejemplo mediante un cliente stdio. Probado con la lista de 27 partidas y 32 enlaces en navegador compartido, sin consultar tiendas. Comprobados el envío, la recuperación, la inestabilidad de importes y el borrado en pruebas SINTÉTICAS. Typecheck, 149 tests Vitest, build, 5 E2E y lint verdes. El usuario añade productos en AliExpress y comunica los importes. No se automatizan carrito, pedidos, pagos ni verificación. G0 sigue bloqueado y no hay evidencia de ahorro fiscal ni validación por país. Sin commit.

**2026-12-13 (gpt/Codex) — investigación de acceso y flujo directo extensión + MCP.** El icono «Optimizar cesta» abre el panel y dispara el análisis de la pestaña indicada mediante un aviso efímero. `--extension` sirve la API local desde el proceso MCP y permite consultar durante cinco minutos `get_optimized_cart`. La respuesta directa de `analyze_cart` incluye `optimizedCart.links` con las sustituciones exactas del plan seleccionado y sus cantidades. Las fichas de demo, búsquedas, sustituciones inciertas y planes incompletos no se publican como enlaces ganadores. Revisión A/B/A opcional fuera del flujo principal. Cerrado el proceso de revisión manual anterior.

Investigación y fuentes en `apps/api/README.md`. El catálogo TOP documenta precios y enlaces, pero su guía está marcada como obsoleta. Adaptador experimental apagado por defecto y probado con respuestas SINTÉTICAS. La operación social de consulta de carrito requiere autorización y la de confirmación consultada se documenta para OK.ru. No se verificó acceso a una API general de escritura o cotización para compradores europeos. El CAPTCHA previo no se ha eludido. G0, captura real y modificación de carrito siguen bloqueados. Sin evidencia de ahorro fiscal. Prueba stdio del binario compilado con origen de extensión simulado, 331 céntimos de ahorro SINTÉTICO y cero enlaces ficticios publicados. Seis E2E verdes, incluido el aviso del icono simulado. Sin commit.
Verificación final de esta entrega: lint, typecheck, 154 pruebas Vitest, build y package verdes. ZIP regenerado.

**2026-12-13 (gpt/Codex) — instalación descomprimida comprobada.** El usuario confirma que ya ha resuelto la carga. Verificados por separado el ZIP extraído en una carpeta temporal y apps/extension/dist en dos perfiles limpios de Chromium 159. Los cinco archivos coinciden byte a byte. En ambos arrancaron el worker y el panel con la demo SINTÉTICA sin servidor (46,38 € → 43,07 €). Typecheck y 154 pruebas Vitest verdes. Sin cambios de código. Quedan la lectura y cotización reales G0, la validación del ahorro en cestas equivalentes y, para publicar como código abierto, elegir licencia.

**2026-12-13 (gemini) — lectura real del carrito de AliExpress España implementada y verificada (sin commit).**
- Con autorización explícita del operador, se añadieron dos productos de prueba en `es.aliexpress.com` (`1005007334673200` de tienda `4704089` y `1005013410896570` de tienda `1105388916`), se inspeccionó la estructura DOM real de `https://es.aliexpress.com/p/shoppingcart/index.html` (incluyendo estado seleccionado/deseleccionado y cesta vacía) y se retiraron ambos artículos al terminar, dejando la cesta vacía.
- Implementado `ALIEXPRESS_SELECTORS` y `captureAliExpressCart` (función autocontenida inyectada por `activeTab` + `chrome.scripting.executeScript`) en `apps/extension/src/adapters/cart-capture.ts`: acota la lectura a `.cart-list` dentro de `.cart-wrap` para excluir `.cart-recommend` («Seguro que te gusta»), lee `productId`, `sellerId`, título, URL limpia sin parámetros/hash, variante (`.cart-product-sku`), cantidad (`.comet-v2-input-number-input`), estado de selección (`selected`) y precio unitario estrictamente en EUR (cualquier divisa distinta como USD o precio ausente queda `undefined`, nunca `0`).
- Actualizados `apps/extension/src/background/index.ts`, `apps/extension/src/shared/messages.ts` (`toSnapshot` respeta `selected` e incluye selección en `fingerprint`) y `apps/extension/src/sidepanel/App.tsx` (etiqueta «AliExpress España» y aviso de línea «sin seleccionar»). Contrato `packages/core/src/domain/types.ts` y permisos MV3 intactos.
- Verificación: `npm run typecheck && npm run lint && npm test && npm run build && npm run package && npm run test:e2e` **VERDES** (**157 tests Vitest**: 106 core + 15 MCP + 8 extensión + 28 API; **7 tests E2E Playwright**, incluido test real de DOM de `captureAliExpressCart`; ZIP regenerado).
- Pendiente: búsqueda/cotización automática de alternativas reales para las líneas capturadas, demostración empírica de ahorro fiscal (nivel sigue en **C**) y validación de modificación asistida del carrito.

**2026-12-13 (gemini) — investigación de estado del arte + captura de envío/importación + pasarela oficial AliExpress Open Platform (sin commit).**
- **Investigación:** existen piezas sueltas (comerciales cerradas como AliHelper/AliPrice/Alitools con bases propias y enlaces de afiliado; scripts OSS como `toonvank/aliexpress-price-peek`, `joshwand/aliexpress-real-price-userscript`, `sysmesh/coupon-wizard-for-aliexpress`; optimizadores de cesta para Taobao/JD como `harrylabsj/cart-optimizer`; y MCPs como `justinritchie/aliexpress-mcp-server` basado en extracción de cookies y APIs MTOP internas). **No existe ningún proyecto open-source que combine extensión MV3 sin robo de cookies + optimizador determinista multitienda/envíos/aduanas UE + servidor MCP.**
- **Captura real ampliada (`apps/extension`):** `captureAliExpressCart` ahora lee también `shippingCents` desde `.cart-product-ship-freight` (solo EUR o `0` explícito con «Envío gratis», nunca «a partir de…» ni USD) y `importDutyNotice` desde `.cart-product-block-tax` («cargos de importación»). `toSnapshot` los conserva para que `apps/api/src/comparison.ts` calcule el coste base real con envío. El Side Panel muestra envío, aviso de cargos de importación y enlaces públicos de búsqueda rápida (`AliExpress ES`, `eBay ES`, `Amazon ES`) por línea.
- **Conector oficial AliExpress (`apps/api/src/aliexpress.ts`):** añadida compatibilidad con la pasarela oficial vigente `https://api-sg.aliexpress.com/sync` con firma `HMAC-SHA256` (`ALIEXPRESS_GATEWAY=open-platform`), cargador `.env` seguro (`loadAliEnv` en `apps/api/src/server.ts`) y variables documentadas en `apps/api/.env.example`. Sin credenciales activas no realiza llamadas de red.
- **Verificación:** `npm run typecheck && npm run lint && npm test && npm run build && npm run package && npm run test:e2e` **VERDES** (**158 tests Vitest** + **7 E2E Playwright**; ZIP regenerado). Sigue pendiente probar contra API real con claves del operador (eBay y/o AliExpress Open Platform) y demostrar ahorro fiscal (nivel **C**).

**2026-12-13 (gemini) — marca TrimCart, README renovado y publicación en GitHub (a petición del usuario).**
- Renombrado visible a **TrimCart** en `README.md`, `apps/extension/public/manifest.json` y `apps/extension/src/sidepanel/App.tsx`.
- Verificación completa verde (158 Vitest + 7 E2E Playwright + build + ZIP). Publicado en `git@github.com:seryio2004/trimcart.git` (`main`). README traducido a inglés para GitHub/AliExpress Portals.

**2026-12-13 (gemini) — captura de oferta en 1 clic, auditoría de cesta, iconos TrimCart, licencia MIT y `aliexpress:check` (sin commit).**
- **Captura de ficha en 1 clic (`apps/extension/src/adapters/offer-capture.ts`, `background/index.ts`, `shared/messages.ts`, `sidepanel/Product.tsx`):** nuevo mensaje validado `{ type: 'capture-offer' }` bajo `activeTab` que extrae metadatos públicos (`JSON-LD schema.org/Product`, OpenGraph y H1: tienda, URL limpia HTTPS, título, marca, MPN, GTIN, estado y precio/envío estrictamente en EUR) y rellena automáticamente el formulario de oferta manual para revisión y recálculo sin servidor.
- **Auditoría instantánea del carrito (`apps/extension/src/sidepanel/App.tsx`, `styles.css`):** componente `CartAudit` que resume productos seleccionados, subtotal en EUR, envíos reales observados (y número de vendedores con portes separados) y recuento de artículos con aviso de «cargos de importación» (fuera de UE, manteniendo nivel fiscal C).
- **Lanzamiento open-source y diagnóstico:** añadida licencia MIT en `LICENSE`, iconos PNG propios de TrimCart (`apps/extension/public/icons/icon-{16,48,128}.png`, declarados en `manifest.json` y permitidos en `apps/extension/package.mjs`) y comando `npm run aliexpress:check -w apps/api` (`apps/api/src/aliexpress-check.ts`).
- **Verificación:** `npm run typecheck && npm run lint && npm test && npm run build && npm run package && npm run test:e2e` **VERDES** (**158 tests Vitest** + **8 E2E Playwright**; ZIP regenerado; `aliexpress:check` probado sin credenciales con 0 llamadas de red y código 1 esperado). Sin commit.

**2026-12-14 (gemini + gpt-6.3-astra) — rediseño UI Side Panel (Astra 6.3) + landing `stageshow` + borrador de vídeo MP4 (sin commit).**
- **Rediseño Side Panel (Astra 6.3):** nuevos `apps/extension/src/sidepanel/Icon.tsx`, `App.tsx`, `Product.tsx`, `styles.css` y `sidepanel.html` con jerarquía editorial-técnica esmeralda/pizarra para 360 px.
- **Landing estática (`landing/`, excluida del repo público por `.gitignore`):** rediseñada por completo por Astra 6.3 (`impeccable` + `stageshow`) con tipografías locales (`Bricolage Grotesque`, `DM Sans`, `Fraunces`), imágenes WebP, recibo animado y tres demos interactivas con cursor medido. Verificada en Chromium 1280×800 y 390×844 sin desbordamiento ni errores (contraste ≥ 4,9:1). Servida en vivo en `http://100.101.31.91:4173`.
- **Vídeo promocional (`video/`):** `storyboard.html`, `render.mjs` y primer borrador `video/trimcart-promo.mp4` (1280×720 H.264, 15,4 s, 827 KB) listo para pulir cuando haya datos reales de APIs.
- **Verificación integral:** `npm run typecheck && npm test && npm run package && npm run test:e2e` **VERDES** (**158 Vitest + 8 E2E Playwright**; ZIP regenerado). Sin commit.

**2026-12-14 (gemini) — búsqueda directa desde Europa (UE) en extensión + investigación subpartidas HS/TARIC y ajuste `#tasas-ue` (sin commit).**
- **Investigación normativa e hipótesis inicial:** el derecho temporal y la tasa de tramitación pueden intervenir en envíos elegibles. Su aplicación no se deduce de la tienda, el plazo o el catálogo. Las cotizaciones observadas no acreditan un código, una línea ni una exención: [evidencia y límites](discovery.md#82-qué-dicen-esos-importes).
- **Extensión (`apps/extension/src/sidepanel/App.tsx`):** añadidos enlaces directos de búsqueda desde Europa (`AliExpress UE` con `shipFromCountry=ES`, `eBay UE` con `LH_PrefLoc=3` y `PcComponentes`), más aviso de verificar entrega 3–7 días cuando la línea tiene aviso de cargos de importación.
- **Landing histórica (fuera de Git):** el borrador ilustraba una hipótesis sobre recargos. No usarlo como evidencia de una tarifa por tienda ni de que el plazo por sí solo acredite origen.
- **Verificación:** `npm run typecheck && npm test && npm run package && npm run test:e2e` **VERDES** (**158 Vitest + 8 E2E Playwright**; ZIP regenerado). Sin commit.

**2026-12-14 (gemini) — ensayo empírico real en checkout de AliExpress España (`confirm.html`, sesión autenticada del operador, sin pagar ni leer datos personales).**
- **Productos de prueba (retirados al terminar):** dos módulos anunciados como BME280 en anuncios distintos (`1005008728942141`, vendedor `1102297373`, 1,19 €; y `1005007306812689`, vendedor `1103882519`, 1,44 €). No se certificó identidad física.
- **Resultados medidos directamente en el resumen de `confirm.html` (EUR, destino España):**
  1. `1 × BME280` (vendedor A): Subtotal `1,19 €`, Envío `1,99 €`, **Gastos de importación estimados `6,04 €`**.
  2. `2 × BME280` en el **mismo anuncio** (vendedor A): Subtotal `2,38 €`, Envío `1,99 €`, **Gastos de importación estimados `6,04 €`**.
  3. `1 × BME280` (vendedor A) + `1 × BME280` (vendedor B) — **dos módulos anunciados bajo la misma referencia por distintos vendedores**: Subtotal `2,63 €`, Envío `1,99 €` (envío combinado), **Gastos de importación estimados `12,09 €`**.
  4. **Control con cesta de 7 artículos:** subtotal `108,34 €`, envío `15,83 €`, gastos de importación estimados `36,30 €`. Al añadir ambos módulos, el importe agregado subió `+12,09 €` hasta `48,39 €`. No consta un desglose por línea.
- **Conclusión empírica demostrada:**
  - Los gastos mostrados son cotizaciones agregadas, no pagos ni un desglose legal en arancel, tramitación e IVA.
  - En T2/T3 hubo 6,05 € de diferencia en importación y 0,25 € en mercancía; mismo porte. No se aisló vendedor, anuncio ni agrupación de envío.
  - Sin cambios en código; el motor mantiene nivel fiscal C hasta definir si se promueve a nivel B con observación de checkout. Sin commit.

**2026-12-14 (gemini) — contraste de cotizaciones reales de AliExpress + test de optimizador `beam` minimizando categorías en carrito grande (10 líneas, sin commit).**
- **Lectura en checkout real:** T4 mostró 24,19 € de importación estimada (4 artículos) y T5, 12,11 € (2 chips de un vendedor y otro artículo Choice). Ningún resumen indicaba qué artículos, si alguno, compartían línea de declaración.
- **Test de optimizador de carrito grande (`packages/core/tests/optimizer.test.ts`):** añadido test SINTÉTICO de 10 líneas (`3^10 = 59.049` combinaciones, búsqueda `beam`) usando un supuesto de ensayo, no una regla real: `605` céntimos por `(vendedor/envío, subpartida HS)` no UE y `0` en almacén UE. El motor reduce el carrito original de `81,90 €` (10 categorías) a `< 44,00 €` (`≤ 3` categorías o `0` en UE), ahorrando más de `38 €`.
- **Verificación:** `npm run typecheck && npm test -w packages/core` **VERDES** (**107 tests en `@cp/core`**, **159 tests Vitest en total**). Sin commit.

**2026-12-14 (gemini) — caso empírico documentado en `discovery.md`, integrado en `landing/` y reglas de reducción de costes añadidas al MCP (sin commit).**
- **`docs/discovery.md` (§8):** tabla de siete cotizaciones reales, con importes agregados. No se observaron códigos internos ni la composición de una línea de declaración.
- **Landing (`landing/index.html`, excluida de Git):** bloque `#tasas-ue` actualizado con el caso real medido (14/12/2026: `16,71 € → 10,41 €`, −38 %) y enlaces a `AliExpress UE`, `eBay UE`, `Amazon.es` y `PcComponentes`, manteniendo el recibo sintético y el nivel fiscal C debidamente etiquetados.
- **MCP (`apps/mcp/src/assisted.ts`):** recurso `alicart://cost_reduction_rules` y orientación para comparar ofertas y comprobar totales manualmente. Seleccionar un vendedor o filtrar por origen anunciado no predice un importe de importación.
- **Verificación:** `npm run typecheck && npm run lint && npm test && npm run build` **VERDES** (**160 tests Vitest**: 107 core + 16 MCP + 8 extensión + 29 API). Sin commit.

**2026-12-14 (gemini) — soporte opcional de `tracking_id` / `promotion_link` en AliExpress Open Platform y aviso de coste cero en landing (sin commit).**
- `apps/api/src/aliexpress.ts` + `.env.example` + `tests/aliexpress.test.ts`: soporte opt-in `ALIEXPRESS_TRACKING_ID` y `ALIEXPRESS_AFFILIATE_LINKS=enabled` (valida que `promotion_link` pertenezca a `s.click.aliexpress.com` o `*.aliexpress.com`; apagado por defecto mantiene enlaces limpios).
- `landing/index.html` (`#privacidad`): aclarado explícitamente que los enlaces de afiliado **no suponen ningún coste extra ni cambian el precio para el usuario**.
- Verificación: `npm run typecheck && npm test -w apps/api` **VERDES** (**30 tests en `apps/api`**, **161 Vitest en total**). Sin commit.

**2026-12-14 (gemini) — API oficial de AliExpress Open Platform conectada y verificada en vivo (`api-sg.aliexpress.com/sync`).**
- Configurado `apps/api/.env` en local (`chmod 600`, ignorado por Git) con las credenciales del operador mediante `request_secret` (`ALIEXPRESS_GATEWAY=open-platform`, `ALIEXPRESS_TRACKING_ID=default`, `ALIEXPRESS_AFFILIATE_LINKS=enabled`).
- `npm run aliexpress:check -w apps/api` → **VERDE** (`{"gateway":"open-platform","status":"ok","offers":3,"pricedOffers":3}`, precios reales en EUR con `ship_to_country=ES` y `promotion_link` oficial verificado). Sin commit.

**2026-12-14 (gemini + gpt-6.3-astra) — proxy Cloudflare Workers (`apps/worker/`), hilo de lanzamiento en inglés (`docs/LAUNCH-X.md`) y repaso final pre-lanzamiento (Astra 6.3).**
- **Proxy público (`apps/worker/`):** Cloudflare Worker sin dependencias Node (`Web Crypto` HMAC-SHA256 contra `api-sg.aliexpress.com/sync`), caché compartida de 4 h (`caches.default`), rate-limit por IP (20 req/min), tope diario suave (`DAILY_LIMIT`), CORS estricto, guía de despliegue en 3 comandos y 3 tests Vitest verdes.
- **Kit X (`docs/LAUNCH-X.md`):** hilo de 6 tuits en inglés (todos verificados ≤ 266 caracteres, apto sin X Premium) con las cifras reales medidas el 14/12/2026.
- **Repaso pre-lanzamiento (Astra 6.3):** mejoras de captura en extensión (precios ambiguos, portes condicionados, conservación de formulario al conceder permiso), aviso explícito de afiliación sin coste extra + enlace directo alternativo, corrección de inicialización de AliExpress en API y marca unificada TrimCart en MCP.
- **Verificación integral:** `typecheck`, `lint`, **177 pruebas unitarias Vitest**, `build`, `package` (ZIP actualizado), **8 E2E Playwright** y `aliexpress:check` en vivo **VERDES**. Publicado en `git@github.com:seryio2004/trimcart.git` (`main`). Sin secretos ni `landing/`/`video/` en el repo público.

**2026-12-14 (gpt/Codex) — nuevo logotipo de TrimCart, sin commit.**
- Carrito blanco con un corte diagonal que separa una pieza menta sobre una insignia esmeralda. Maestro en `landing/assets/trimcart-logo.svg`, PNG promocional de 512 px y favicon `trimcart.png` idéntico al icono de 128 px. Sustituidos los PNG de 16, 48 y 128 px en `apps/extension/public/icons/`. La versión de 16 px ajusta el asa y las ruedas a la cuadrícula.
- Inspeccionada la hoja `landing/trimcart-logo-proof.png` en Chromium con Playwright a 16, 32, 48, 128 y 512 px sobre blanco y pizarra. La muestra de 32 px usa el PNG de 128 px. Cabecera real centrada en escritorio (36 px) y móvil (30 px). La carpeta `landing/` sigue excluida de Git.
- Pasaron `npm run typecheck && npm test && npm run build && npm run package` con 177 pruebas Vitest. Los ocho archivos de `comparador-precios-extension.zip` coinciden byte a byte con `apps/extension/dist/` y los tres iconos con sus originales. Sin cambios de lógica ni contratos.

**2026-12-16 (gpt/Codex) — conexión opcional en TrimCart y guía de uso para main.**
- El panel arranca en «Solo navegador», también con preferencias antiguas. Sin activación explícita no consulta la salud de la API, no envía análisis ni solicita borrar resultados al servidor. «Usar API local o puente MCP» recuerda la elección, informa del envío de la cesta abierta y conserva el cálculo local de respaldo. «Borrar datos del panel» elimina las preferencias y recarga el panel tras confirmar. La copia ya compartida con el MCP caduca por separado.
- README en español con instalación desde ZIP o fuentes, prueba BME280 SINTÉTICA, cesta y ofertas manuales, proveedores opcionales, API independiente, MCP por stdio con y sin puente, privacidad y diagnóstico.
- Verificados typecheck, 178 pruebas Vitest, lint, build, package y 8 E2E Chromium. El E2E MV3 comprueba ausencia de llamadas al servidor predeterminado, activación con puerto alternativo, persistencia y borrado. MCP compilado probado en ambos modos con datos SINTÉTICOS y sin credenciales. ZIP contrastado con dist, 8 archivos idénticos. Sin consultas a proveedores reales en esta tarea. Nivel fiscal C.

**2026-12-16 (gpt/Codex) — revisión e integración de cambios pendientes.**
- Incorporados los tres iconos y la abreviación de títulos largos en el proveedor AliExpress. Se conservan las referencias explícitas y la validación con la línea original. README actualizado.
- Descartados el aumento de 5 a 12 consultas, la clasificación de 405 como éxito sin evidencia y la exposición por LAN o Tailscale sin autenticación. API y puente MCP siguen en loopback según ADR-0003.
- Pasaron typecheck, 180 pruebas Vitest, lint, build, package y 8 E2E Chromium. ZIP verificado byte a byte frente a dist. Pruebas de búsqueda con datos SINTÉTICOS, sin consultas en vivo.

**2026-12-16 (gpt/Codex) — revisión de pendientes, sin cambios de código.**
- Caso SINTÉTICO en `analyze` sin red ni catálogo. Original de 10 € con variante y alternativa manual de 7 € con envío gratuito. Sin pack ni estado originales, la coincidencia es incierta. Con marca, MPN, pack y estado confirmados se obtiene una alternativa exacta, pero falta la referencia económica. Con envío original confirmado gratis para ese pedido independiente, los totales son 10 € y 7 €.
- Prioridad propuesta para el panel de cesta: completar los datos del original y confirmar costes por pedido sin duplicar portes. Revisar también la política de privacidad para API y MCP opcionales.

**2026-12-16 (gpt/Codex) — prioridad 1, comparación asistida en el carrito, sin commit.**
- Productos admite completar o restaurar el original por línea (referencia, pack, estado, atributos y precio), preserva el SKU capturado y separa los portes observados de los confirmados para pedidos independientes. Se mantiene la identidad del vendedor. Un aviso de importación impide validar el original solo con precio y portes.
- El total manual de la selección original admite cupones, IVA, portes compartidos y recargos ya incluidos. Las ofertas manuales independientes admiten un total para su cantidad concreta. Caducidad de 15 minutos, sin doble suma ni traslado del total a otras combinaciones. Resultados estimados. Las ediciones solo viven en memoria y se reinician al capturar de nuevo.
- Catálogo asistido con enlace directo, confirmación de datos pendientes y prioridad para líneas omitidas tras cinco consultas a AliExpress. README actualizado. Contrato compartido sin cambios.
- Typecheck, 184 pruebas Vitest, lint, build, package y 11 E2E Chromium en verde. ZIP cotejado con los 8 archivos de dist. Ejemplo SINTÉTICO en navegador y API con ahorros de 3 €, 1,25 € y 1,75 € según los importes confirmados. Sin pruebas de sesión real ni consultas en vivo. Pendientes las comparaciones de campo de G0. El cálculo aduanero y la obtención automática de promociones privadas siguen fuera del alcance verificado (nivel C).

**2026-12-26 (gemini + gpt-6.3-astra) — paquete Reto X (`@adrian_dev`): mascota oficial, tráiler 1080p/60 fps, landing mejorada, tarjeta OG, imágenes del README y kit X (sin commit).**
- **Mascota oficial de TrimCart (3 poses transparentes):** generadas con `image-generator` y recortadas por componentes conexos sin halo (verificadas sobre `#f8f6ee` y `#092f2b`) en `landing/assets/mascot-{snip,inspect,wave}.png` y copiadas a `trailer/public/`.
- **Tráiler (`trailer/`, 49,5 s, 1080p 60 fps + copia web 720p):** pipeline determinista estilo Gantry (`src/pelicula.js`, `src/estilo.js`, `src/tiempos.json`, `src/guion.json`, `scripts/musica.py` procedural 124 BPM normalizada a -14 LUFS, `scripts/voz.mjs` lista para ElevenLabs opcional, `scripts/grabar.cjs`, `scripts/pelicula.sh` y `trailer/README.md`). Generados `trailer/salida/trimcart-trailer.mp4` (1920×1080 60 fps, 15,7 MB), `trailer/salida/trimcart-trailer-720p.mp4` (1280×720 30 fps, 2,87 MB, copiado a `landing/assets/`) y `trailer/salida/portada-x.png` (1920×1080, copiado a `landing/assets/`). Todos los datos reales de checkout corresponden al 14/12/2026; los ejemplos de motor/MCP llevan etiqueta `SINTÉTICO` y `Nivel fiscal C`.
- **Landing (`landing/`, excluida de Git por `.gitignore`):** actualizada por `gpt-6.3-astra` con las 3 poses de la mascota, modal nativo «Ver tráiler» con carga perezosa de `trimcart-trailer-720p.mp4`, laboratorio interactivo de 4 recibos en `#tasas-ue` (3 medidos el 14/12/2026 + 1 almacén UE ilustrativo), banda de cierre para el Reto `@adrian_dev`, etiquetas OpenGraph/Twitter Card y generador `landing/scripts/generar-social.mjs` (`og-trimcart.png` 1200×630 + `readme-hero.png` + `readme-customs.png`). Verificada con `landing/scripts/verificar.mjs` en 1440×900, 1280×800, 768×1024 y 390×844 (0 errores, contraste mínimo 4,90:1, modal con vídeo real y fallback verificados).
- **README y kit X:** añadidas `docs/trimcart-hero.png` y `docs/trimcart-customs.png` en `README.md`; reescrito `docs/LAUNCH-X.md` para el reto de `@adrian_dev` (hilo en español ≤ 280 chars/tuit, alternativa en inglés, tabla de activos, metadatos de GitHub y checklist).
- **Verificación raíz:** `npm run typecheck && npm test` **VERDES** (**184 pruebas Vitest**). Contrato `packages/core/src/domain/types.ts` y código de producción intactos. Sin commit.

**2026-12-26 (gemini) — integración de PR #1 (`8982c15`, *Fix clean installation and verify comparison totals*) sobre el árbol local (sin commit).**
- Integrados los 13 archivos de `origin/pr-1` preservando íntegro el trabajo local de Prioridad 1 (`manual-total.ts`, `CartReview.tsx`, `Fields.tsx`): registro de `@cp/worker` en `package-lock.json`; reemplazo completo de planes provisionales incompletos en `packages/core/src/optimizer/index.ts`; `marketplaceForUrl` y atribución real de tienda/referencia (`reference` / `Precio de partida`) sin heredar reglas de demo en `apps/api/src/{winners,comparison}.ts` y `apps/mcp/src/index.ts`; exigencia de destino `ES` sin restricciones y `@type` en lista en `apps/extension/src/adapters/offer-capture.ts`; `Total pendiente` para cotizaciones parciales en `ShoppingList` (`App.tsx`) y selector «Detectar por el enlace» en `Product.tsx`.
- **Verificación completa:** `npm run typecheck && npm run lint && npm test && npm run build && npm run package && npm run test:e2e` **VERDES** (**197 tests Vitest**: 110 core + 3 worker + 17 MCP + 20 extensión + 47 API; **13 E2E Playwright** en Chromium; ZIP regenerado). Contrato `packages/core/src/domain/types.ts` intacto. Sin commit.

**2026-12-26 (gemini) — integración selectiva de PR #2 (`93f2715`) y PR #3 (`f475d1f`) sobre el árbol local (sin commit).**
- **PR #2 (`fix/trimcart-demo-catalog-coverage`):** integrado `skipped: 'budget' | 'cooldown'` en `apps/api/src/aliexpress.ts`, `aliQueries` por línea en `apps/api/src/comparison.ts` (conviviendo con `skippedAliLines`), validación de coincidencia tienda/URL mediante `marketplaceForUrl` y `reference` obligatorio para URL en `apps/extension/src/sidepanel/Product.tsx`, más 2 tests en `apps/api/tests/aliexpress.test.ts`. Descartada la reversión de `docs/LAUNCH-X.md`.
- **PR #3 (`fix/trimcart-variant-identity`, actualizado a `c2adce6`):** integrados `normalizeVariantKey` (alias ES/EN) y detección de atributos contradictorios (`uncertain`) en `packages/core/src/matching/index.ts`, 3 tests en `packages/core/tests/pricing-matching.test.ts`, validación de variantes contradictorias en `apps/extension/src/sidepanel/Fields.tsx`, `docs/CATEGORIAS-E-IDENTIDAD.md` completo (§1–§8, incluidos precedentes externos y contrato AliExpress) y 1 nuevo test E2E en `tests/e2e/sidepanel.spec.ts`.
- **PR #4 (`docs/live-aliexpress-import-quote`, `af7573b`):** integrado `docs/ENSAYO-REAL-ALIEXPRESS-2026-12-26.md` (segunda medición controlada en vivo en AliExpress España observando 6,05 € de diferencia en cotización de importación entre BB y AB con subtotal y envío iguales; AA y AB se repitieron, BB se midió una vez, sin datos personales ni compra).
- **Verificación completa:** `npm run typecheck && npm run lint && npm test && npm run build && npm run package && npm run test:e2e` **VERDES** (**202 tests Vitest**: 113 core + 3 worker + 17 MCP + 20 extensión + 49 API; **14 E2E Playwright** en Chromium; ZIP regenerado). Contrato `packages/core/src/domain/types.ts` intacto. Sin commit.

**2026-12-26 · Auditoría para el Reto X, iniciada en `495f3ee` e integrada sobre `a885b8b` (último README del autor).**
- README, hilo ES/EN, discovery, informe de categorías y panel distinguen el ahorro **medido en la cotización de importación** de una estimación del comparador. El motor permanece en **Nivel fiscal C**; no se conocen códigos HS/NC/TARIC internos ni líneas declaradas. No se ha tocado el contrato compartido.
- **Resultado publicable:** BB 40,63 € frente a AB 46,68 €; 34,58 € de mercancía y envío gratis en ambos. Diferencia íntegra de 6,05 € en los gastos estimados del checkout. BB se leyó una vez; AA y AB se repitieron. Sin compra, prueba automática de la app ni identidad física certificada.
- **Control A/C del mismo vendedor:** [búsqueda y candidatos descartados](ENSAYO-REAL-ALIEXPRESS-2026-12-26.md#7-control-ac-del-mismo-vendedor-no-ejecutado). Con sesión autenticada disponible se inspeccionaron tres candidatos: pertenecían a vendedores diferentes; las búsquedas de BME280 dentro de A y B devolvieron un solo anuncio pertinente por tienda. No se ejecutó la matriz ni se manipuló la cesta (13 artículos antes/después). No hay nuevas cotizaciones. Landing y vídeo de producción no forman parte del árbol Git; el [kit para publicar](LAUNCH-X.md) indica qué rótulos contrastar antes de usarlos.
- **Arranque local documentado:** desde clon limpio o ZIP, carpeta exacta para Chrome, comprobación SINTÉTICA sin cuenta y API/MCP opcionales. Se conserva la meta de 100 estrellas para plantear la publicación en Chrome Web Store y alojar la API, así como el requisito actual de credenciales para catálogo. Se comprobó el manifiesto MV3 y que el ZIP contiene exactamente los ocho archivos de `dist/`. La API sin vigilancia de archivos respondió en loopback a `/health` y a la página de demostración.
- **Pruebas previas a la PR:** `npm run typecheck && npm run lint && npm test` en verde (202 pruebas); compilación y empaquetado correctos. 13 de 14 E2E ejecutados con éxito en Chromium. En esta nube el E2E de perfil de extensión MV3 no pudo iniciar el navegador por restricción de socket local; se deja la ejecución completa al CI, sin saltarse ni relajar ese test.
- **CI de la PR #5:** la revisión `9ac062d` pasó las 202 pruebas Vitest y las 14 E2E (incluido perfil de extensión MV3), compilación y empaquetado. [Comprobaciones de PR #5](https://github.com/seryio2004/trimcart/pull/5/checks). El seguimiento del control A/C solo modifica documentación.

**2026-12-26 · Prueba real de catálogo y cesta; posicionamiento agente + extensión.**
- [Informe reproducible](ENSAYO-CATALOGO-REAL-18-LINEAS-2026-12-26.md): motor real de `a885b8b` con 18 anuncios públicos, sin demo ni ofertas manuales. Dos llamadas: tres candidatos inciertos de BME280/BMP280, respuesta de negocio 405 (repetición sanitizada «The result is empty») y 16 líneas no consultadas por pausa. `productdetail.get` devolvió IDs y mínimos pero no evidencia de variante, pack, disponibilidad ni portes adecuados. Sin oferta exacta ni total ni ahorro acreditado.
- Cesta autenticada del operador: 10 líneas comerciales/16 unidades. Captura inicial de extensión correcta en cantidad y variante, pero atribución de vendedor repetida entre tiendas de un grupo logístico; recaptura tras seleccionar todo rechazada como incompleta y API local ausente. Selección inicial restaurada (Continuar (0)). Se corrige conservadoramente el vendedor por fila/cabecera inequívoca y se añade regresión sintética; no se relajan las comprobaciones ante datos incompletos.
- Dos análisis reales adicionales con los títulos, cantidades y variantes capturados: primero una consulta FM-1 errónea y 9 omisiones; tras 60 s, prioridad DHT22, tres PID candidatos de catálogo (0,77–0,78 € de mínimo, SKU/pack/estado no confirmados), FM-1 error y 8 omisiones. 0 equivalencias exactas y totales pendientes en ambos. No se afirma un ahorro automático.
- README y kit X describen el producto como combo de extensión y agente externo mediante MCP, con confirmación asistida por fichas y cotizaciones visibles. Falta integrar automáticamente la evidencia de identidad y el total de cesta; nivel fiscal C. Se mantiene la comparación manual BB/AB de 6,05 € como evidencia separada. Se preserva meta de 100 estrellas e hilo del reto.
- Comprobaciones del cambio: `npm run typecheck && npm run lint && npm test && npm run build` en verde (203 pruebas: 113 core, 49 API, 21 extensión, 17 MCP, 3 worker). Contrato compartido y permisos MV3 intactos.
- Comprobación por agente de los tres candidatos DHT22 en Chrome del operador: los precios mínimos 0,77–0,78 € eran para DHT11. DHT22 disponible 1,42–1,44 €, pero PCB roja sin cable mostrado frente a la variante original negra con cable. No se sustituyó. Búsqueda ordinaria del agente (independiente de API): un anuncio de PCB roja descartado y un pack negro con cinco cables por 8,89 € frente a mercancía original 7,20 €, portes condicionados, identidad/stock y total no acreditados. No se abrió checkout sin alternativa exacta. Cesta original intacta, desmarcada, y pestañas temporales cerradas.

**2026-12-26 · Iteración 1 del flujo agente + extensión desde `3a0c78b` (sin commit).**
- CI de PR #5 había fallado por resolver `//www.aliexpress.com/store/…` contra `about:blank`. El autor corrigió la base del enlace en `3a0c78b`; se verificó la prueba que falló y se agregó un E2E DOM SINTÉTICO con dos tiendas distintas dentro de un grupo logístico, una sin vendedor demostrable y una cabecera inequívoca. No se toca la corrección del autor.
- La captura incompleta indica si faltan filas o qué posición tiene una cantidad ilegible, sin transmitir valores crudos ni inferir cantidades ni selección. No se ha identificado la causa precisa de la recaptura incompleta de AliExpress en vivo; se mantienen las barreras conservadoras.
- Puente MCP: `get_cart_evidence` devuelve en memoria durante cinco minutos la selección y sus candidatos con fuente, PID, URL pública limpia, precio anunciado, coincidencia y cobertura. Una nueva captura o borrado invalida la revisión, y no se comparten líneas desmarcadas, huella de cesta ni datos HTTP crudos. `review_catalog_candidate` comprueba observaciones comerciales aportadas, vinculadas al candidato y revisión, preserva identidad/variante/pack/estado/cantidad e indica disponibilidad aportada insuficiente o ausente. No verifica independientemente las fichas, no calcula ahorro ni modifica la cesta. El precio observado no se reemplaza por mínimos de catálogo. Modo Solo navegador y permisos MV3 intactos. README, aviso de privacidad y guía para agentes actualizados.
- Pruebas: `npm run typecheck && npm run lint && npm test && npm run build && npm run package` verdes (205 Vitest: 113 core, 49 API, 21 extensión, 19 MCP, 3 worker). En Chromium 14 de 15 E2E pasan, incluido el caso de vendedor corregido y el nuevo escenario; el test de perfil MV3 no arranca en la nube por `socket() failed: Operation not permitted`, pendiente de CI completa, sin omitir ni modificar dicha prueba. Sin cambios en `packages/core/src/domain/types.ts`.
- Sin sesión real adicional (PC del operador apagado; acceso directo Tailscale desde nube sin ruta). No se relajan el circuito de pausa ni el límite de cinco consultas; no se demuestran ahorros nuevos ni códigos HS. La revisión de datos y cotización A/B/A sigue asistida y en nivel fiscal C.

**2026-12-26 · Iteración 2 del flujo agente + extensión desde `64ac679` (sin commit).**
- [CI inicial PR #6](https://github.com/seryio2004/trimcart/pull/6/checks): head `64ac679` verificado por el coordinador, 205 Vitest, 15/15 E2E y paquete. Job `160680565781`. Se conserva íntegra la corrección del autor a los enlaces de tienda.
- Búsqueda dirigida por modelo y SKU: GTIN/MPN conservan prioridad; si un modelo de SKU coincide literalmente con el título, se añaden solo calificadores comerciales admitidos y unidades acotadas (sin texto libre/personalización). API y enlaces asistidos comparten el filtro. Prueba SINTÉTICA cubre DHT22 Module Black frente a título mezclado con DHT11 y datos privados que se descartan. No se altera el límite de cinco consultas ni la pausa de 60 s.
- El mensaje de negocio 405 «The result is empty» previamente observado se identifica como error de catálogo específico, no ausencia verificada; UI diferencia error, pausa y presupuesto. El usuario puede volver a priorizar una línea por acción explícita tras la pausa, con barrera interna intacta. E2E comprueba los avisos y dos solicitudes con la misma prioridad; no se hacen consultas reales.
- MCP `compare_checkout_evidence`: una sustitución de candidato exacto en revisión vigente, tres cotizaciones A/B/A aportadas, manifestación completa de partidas según ámbito explícito (selección completa o línea sola), cronología, vínculo de ID/URL, cantidades, pack, estado y variantes, disponibilidad reportada y confirmación de contexto/total por el operador. Se rechazan revisiones, datos o partidas no correspondientes, caducidad y stock insuficiente. A inestable produce diferencia pendiente. Se etiquetan siempre importes aportados o SINTÉTICOS, sin autenticar el checkout, sin alterar carrito y sin afirmar HS ni ahorro garantizado.
- Verificación: `npm run typecheck && npm run lint && npm test && npm run build && npm run package` verdes (208 Vitest: 113 core, 51 API, 21 extensión, 20 MCP, 3 worker). Chromium 15/16 pasan, nuevo E2E de diagnóstico/prioridad y los dos de cart DOM correctos. El perfil MV3 no arranca en la nube por `socket() failed: Operation not permitted`, sin modificar ni saltar esa prueba; se deja al CI. Contrato `types.ts` y manifiesto intactos.
- No se ha abierto la sesión autenticada ni hecho nuevas consultas reales: PC apagado, servidor sin ruta desde nube. La evidencia de 6,05 € manual sigue separada de las simulaciones, no se valida ahorro automático nuevo. Nivel fiscal C.

**2026-12-26 · Iteración 3: cestas grandes por tandas explícitas desde `bd60fd3` (sin commit).**
- [CI inicial PR #7](https://github.com/seryio2004/trimcart/pull/7/checks): head `bd60fd3` verificado por el coordinador, 208 Vitest, 16/16 E2E y paquete (job `160684482753`).
- API: una tanda efímera por proveedor/origen, huella estricta de contexto de petición sin guardar su cuerpo, solo resultados comerciales públicos y estados de líneas realmente intentadas. Cada continuación explícita consulta hasta cinco líneas pendientes; `attempted` describe la tanda actual y `reused` los intentos previos. Errores se mantienen como errores, omisiones no significan ausencia de resultados. La prueba SINTÉTICA de 17 líneas cubre 5+5+5+2, conserva PID/fecha, no calcula ahorro con mínimos, respeta 405/pausa y continúa sin consultas duplicadas. Token ajeno, captura/selección/variante/importe/vendedor/cantidad/filtros/ofertas/proveedor distintos, borrado o caducidad absoluta de cinco minutos impiden reutilización. No se activa si eBay Browse real está habilitado para la selección; no se envían consultas de ese proveedor fuera de lo solicitado.
- Panel: **Buscar siguiente tanda** revalida bajo nuevo gesto la página de carrito (huella y líneas comerciales completas) antes de consultar; ante cambio o lectura fallida borra contexto y pide optimizar de nuevo. Se muestran cobertura, errores, pendientes y consultas de esta tanda. El temporizador solo habilita el control tras pausa y avisa de caducidad; no consulta en segundo plano. Los errores concretos pueden reintentarse reiniciando tanda mediante acción explícita. El puente MCP comparte candidatos acumulados y cobertura, sin exponer el token de continuación, con caducidad acotada a la primera tanda.
- Pruebas integral: `npm run typecheck && npm run lint && npm test && npm run build && npm run package` verdes (212 Vitest: 113 core, 55 API, 21 extensión, 20 MCP, 3 worker). Chromium 16/17 E2E pasan, incluido el caso de 17 líneas que confirma recaptura y ausencia de peticiones automáticas incluso si cambia cantidad conservando huella. Único bloqueo del perfil MV3 por `socket() failed: Operation not permitted` en nube; sin modificar prueba, pendiente del CI. Contrato `types.ts` y manifiesto intactos.
- No se hicieron nuevas consultas reales ni se utilizó el PC apagado/servidor sin ruta. Paso pendiente de campo: cesta auténtica con extensión actualizada, API autorizada, tandas explícitas, evidencia exacta y A/B/A vinculada. No se reivindica ahorro automático nuevo ni códigos HS; nivel fiscal C.

**2026-12-26 (gemini + claude) — claves de API y meta de 100 estrellas.**
- Aclarado en `README.md` (commit `a885b8b`, en `origin/main`) y al pie de `landing/index.html`: Solo navegador no necesita claves; la búsqueda automática en AliExpress/eBay requiere hoy claves propias y API local. Con 100 estrellas se planteará publicar en Chrome Web Store y alojar la API.
- Landing de prueba y puente de subida activos en la red privada como unidades de usuario temporales `trimcart-landing` y `trimcart-bridge`; no sobreviven a un reinicio.

**2026-12-26 (claude) — landing en inglés y español, y despliegue en Cloudflare (sin commit).**
- `landing/index.html` en inglés (portada) y `landing/es/index.html` en español, con selector, `hreflang`, tarjeta social propia y `demos.js` común. Los cambios de contenido hay que hacerlos en ambos HTML. `landing/` deja de estar ignorada en Git, salvo los recursos sin uso.
- `.github/workflows/deploy-landing.yml`: comprueba las dos versiones y publica desde `main` el Worker `trimcart-landing` en `trimcart.continuousdisintegration.com` (`landing/wrangler.jsonc`). Requiere los secretos `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`.
- `verificar.mjs` en verde en 6 tamaños por idioma; `wrangler deploy --dry-run` y `wrangler dev` correctos. Sin despliegue real todavía. Tráiler v2 recibido (SHA256 comprobado) e instalado: inglés en la portada, español en `/es/`. Los másteres 1080p siguen en el portátil; el borrador v1 está en `trailer/salida/v1-borrador/`.

**2026-12-26 (claude) — logotipo e iconos nuevos (sin commit).**
- Carrito con la cara de la mascota y el trozo recortado en amarillo limón. Versión aparte ajustada a la rejilla de píxeles para 16 px. Todo sale de `landing/scripts/generar-iconos.mjs`: SVG, `favicon.svg`, `favicon.ico`, `apple-touch-icon.png` y los tres iconos de la extensión. Regeneradas las tarjetas sociales y las imágenes del README. Los tráileres conservan el logotipo anterior.

**2026-12-26 (claude) — README en inglés (sin commit).** `README.md` pasa a inglés y el español queda en `README.es.md`; los cambios de contenido van en ambos. Imágenes propias por idioma (`docs/trimcart-*-en.png`) y enlaces de la landing ajustados a cada versión.

**2026-12-26 (claude) — extensión en español e inglés (sin commit).** `apps/extension/src/i18n.ts` usa el texto español como clave tipada: una cadena sin traducción no compila. `public/_locales/{en,es,ca}` traduce nombre, descripción y botón, y fija el idioma del panel (`ca` usa los textos en español). Motor, API y MCP siguen emitiendo español; el panel traduce sus motivos y etiquetas. Pruebas unitarias y E2E en ambos idiomas.

**2026-12-26 (claude) — tráileres sin el reto (sin commit).** Sustituidos en la landing por la versión con logotipo nuevo, sin menciones al reto y con «202 tests» (SHA256 comprobado). Los anteriores quedan en `trailer/salida/v2-reto/` y los másteres 1080p en el portátil.

**2026-12-26 (claude) — PR #5 integrado en `main` (`a499512` + `3a0c78b`).** Su E2E de captura fallaba, también en CI, porque los enlaces de tienda sin protocolo se resolvían contra la página actual; ahora se usa AliExpress como base. Los textos nuevos del panel están traducidos y sus secciones del README, en ambos idiomas. El resto del trabajo local sigue sin commit.

**2026-12-26 (claude) — PR #6 integrado en `main` (`9a2f924`).** Textos nuevos del panel y del README traducidos; el resto del trabajo local sigue sin commit.

**2026-12-26 (claude) — tráiler v3 encargado al portátil.** Guion nuevo ajustado a las pruebas: cotización manual BB/AB (6,05 €), candidato real de 0,77 € que era un DHT11 y no el DHT22 pedido, panel actual y flujo con agente. Fuera «−38 %», «1 tasa» y el reparto por cargos. Voces EN regrabadas (ElevenLabs). Pendiente de render, revisión e instalación en la landing.

**2026-12-26 (claude) — PR #7 integrado en `main`.** Textos nuevos del panel y del README traducidos; el resto del trabajo local sigue sin commit.

**2026-12-26 (claude) — web, imágenes y lanzamiento alineados con las pruebas (sin commit).**
- Landing ES/EN, tarjetas sociales e imágenes del README usan el contraste del 26/12 (46,68 € frente a 40,63 €, 6,05 € en importación), indicado como cotización manual. Retirados «−38 %», «una tasa menos» y el reparto por cargos. Añadidos el caso real DHT11/DHT22 y el límite de la búsqueda automática; la demo MCP muestra `review_catalog_candidate`.
- `docs/LAUNCH-X.md` reescrito como lanzamiento propio en inglés y español (todos los mensajes ≤ 280 caracteres). Sin menciones al reto.
- Pendiente: instalar el tráiler v3, hacer commit y push, y desplegar en `trimcart.continuousdisintegration.com`.

**2026-12-26 (claude) — PR #8 integrado en `main` (`e7629f3`).** Textos nuevos del panel y del README traducidos. Se mantiene el `LAUNCH-X.md` reescrito. El resto del trabajo local sigue sin commit.

**2026-12-26 (claude) — tráiler v3 instalado y todo el trabajo local subido a `main`.** SHA256 comprobado y las siete escenas revisadas en ambos idiomas (ES 73,3 s, EN 86,7 s). El push activa el despliegue de `landing/`; requiere los secretos de Cloudflare en GitHub.

**2026-12-26 · Iteración 4: evidencia asistida Amazon.es, PcComponentes y eBay desde `f6113db` (sin commit).**
- [CI PR #8](https://github.com/seryio2004/trimcart/pull/8/checks): head `f6113db` verificado por el coordinador, 212 Vitest, 17/17 E2E y paquete (job `160689642394`). La regresión de tandas sigue pasando.
- Se detectó que PcComponentes no figuraba en el catálogo de comercios habilitables ni en Preferencias: aunque admitía ofertas manuales, el filtro podía descartar su ID. Se incorpora como comercio asistido/manual, con cobertura `not-queried` hasta recibir oferta, sin API inventada ni catálogo SINTÉTICO nuevo. Las preferencias v1 se migran una vez a v2 habilitando PcComponentes; una desactivación explícita posterior se conserva y se advierte en las ofertas excluidas. En panel y puente `externalSearch` por línea seleccionada/desbloqueada se facilitan rutas públicas de navegación que ya usaba el panel; consulta por referencia/SKU o título comercial abreviado, nunca solo calibre/unidad, con portada si contiene datos privados. Nunca se ejecuta una búsqueda en segundo plano. Los enlaces no acreditan acceso real ni disponibilidad.
- MCP: `review_external_candidate` admite ficha nueva aportada de Amazon.es/PcComponentes/eBay de la revisión vigente, o un candidato existente con su procedencia. Reusa matching determinista, valida comercio habilitado, ficha/identificador, vendedor, variante, cantidad/pack/estado, referencia, stock aportado y restricciones disponibles. No autentica la ficha ni la evidencia. `compare_multistore_checkout` compara A/B/A de UNA sustitución exacta; B exige cotización final de cada comercio para todas las partidas del ámbito, incluido AliExpress restante, sin sumar de nuevo desgloses ni restar un precio al carrito antiguo. No informa diferencia si A cambia, no hay contexto confirmado o faltan partidas/total. Pruebas SINTÉTICAS por stdio para cada tienda, incl. ámbito de línea vs cesta, stock insuficiente, pack diferente, vendedor alterado, pedido ausente y divisa no EUR. No modifica carrito ni traslada automáticamente cotizaciones al panel. Nivel fiscal C.
- Browse API: [contrato OAS v1.20.4](https://developer.ebay.com/api-docs/master/buy/browse/openapi/3/buy_browse_v1_oas3.json) contrastado. `getItem` de ID REST de anuncio y variación ya devuelto por búsqueda, máximo una ficha por búsqueda sin caché dentro de cinco llamadas contando OAuth y búsquedas. Solo referencias/aspectos explícitos (TypedNameValue `type`, `name`, `value`); lote y existencias estimados etiquetados, sin deducir pack físico, stock confirmado, porte final o códigos HS. Si detalle falla/contradice el ID, conserva resumen parcial y pausa 60 s; caché 60 s y tope diario anterior. `ebay:check` mantiene presupuesto de dos llamadas. Pruebas con fetch inyectado SINTÉTICO, no se consultó proveedor real.
- Verificación: `npm run typecheck && npm run lint && npm test && npm run build && npm run package` verdes, 216 Vitest (113 core, 58 API, 21 extensión, 21 MCP, 3 worker). Chromium 17/18 E2E, incluida nueva regresión de PcComponentes habilitable, enlaces y ausencia de peticiones a tiendas; único bloqueo en lanzamiento del perfil MV3 por `socket() failed: Operation not permitted` de la nube, sin alterar ni omitir la prueba, pendiente de CI. `types.ts` y manifiesto intactos.
- No se hicieron compras ni nueva consulta al servidor sin ruta ni al PC apagado. El lector web no pudo abrir búsquedas públicas reales de estas tiendas; no se sortearon protecciones. Amazon.es/PcComponentes quedan asistidos, Browse producción y cesta/checkout multitienda reales pendientes. No se reivindica ahorro real nuevo ni se amplía la evidencia de 6,05 € de AliExpress BB/AB.

**2026-12-26 · Revisión de PR #9 y reconciliación con `origin/main` `795d324` (sin commit).**
- Resueltos los cinco conflictos de README, App, Product, ESTADO y E2E, conservando el main bilingüe, README ES/EN, logo, landing y despliegue. Los nuevos textos del panel usan `t()` y tienen traducción inglesa; no se reintroduce el lanzamiento antiguo ni se toca `docs/LAUNCH-X.md`. Se mantienen los cinco consumos, caché y pausa de cada proveedor y las tandas existentes.
- `commercialSearchTerm` conserva GTIN, marca/MPN (incluidos modelos compuestos) y SKU comercial seleccionado. En títulos de catálogo con varios o ningún modelo usa `titleKeywords` (hasta seis términos acotados), sin considerar calibres, unidades o dimensiones como modelo, y sin degradar a portada ante títulos comerciales corrientes. Bloquea correos, teléfonos, enlaces/dominios, personalización y datos de contacto. Regresión offline de los 18 títulos públicos literales del ensayo: 18/18 consultas útiles; R11 incluye Cable, no solo 24AWG. El enlace eBay conserva exactamente `_sop=15&LH_BIN=1&LH_PrefLoc=3`; filtros de navegación, no garantía de origen de envío.
- Preferencias `settings.v1` → `settings.v2`: PcComponentes se habilita una vez porque no existía su interruptor; las demás decisiones se preservan, una desactivación posterior se guarda y no se revierte al cargar. Borrar preferencias elimina ambos esquemas. La oferta manual excluida por tienda deshabilitada sigue visible con aviso ES/EN. Regresión unitaria del motor local y dos E2E ES/EN: misma oferta SINTÉTICA de 5 € vence a original 10 €, al desactivar se excluye y se conserva la decisión.
- Relectura del [OAS oficial v1.20.4](https://developer.ebay.com/api-docs/master/buy/browse/openapi/3/buy_browse_v1_oas3.json): `Item.localizedAspects.items` referencia `TypedNameValue`, no `Aspect`; se extraen `name`, `value` y `type: STRING`. Fixture fiel con color/talla, rechazo de `STRING_ARRAY`, duplicados contradictorios y estructura ajena `localizedName/localizedValues`. Ninguna cantidad estimada sustituye stock confirmado; origen/costes siguen pendientes de cotización real.
- Verificación final del árbol reconciliado: typecheck, lint, npm test (222 Vitest: 113 core, 59 API, 26 extensión, 21 MCP, 3 worker), build y package verdes. ZIP cotejado byte a byte con los 12 archivos de dist, incluidos locales ES/EN/CA; CSP `script-src 'self'; object-src 'self'` y permisos MV3 intactos. Chromium 20/22 E2E verdes, incluidos los dos nuevos ES/EN; ambos perfiles persistentes MV3 (ES e inglés) bloqueados al iniciar por `socket() failed: Operation not permitted`, no saltados/modificados, pendientes de CI. `node landing/scripts/verificar.mjs` verde 12/12 vistas (6 tamaños por idioma), contraste mínimo 4,90, cero errores y vídeo/fallback probados. Manifiesto, contrato `types.ts`, landing y workflow intactos. No nuevas consultas reales ni ahorros nuevos; nivel fiscal C.

**2026-12-26 · Informe de validación beta de `origin/main` `7ebe3e2` (solo documentación, sin commit).**
- [Informe beta reproducible y matriz de aceptación](INFORME-BETA-2026-12-26.md). Clon limpio: typecheck, lint, 222 Vitest, build y package verdes; ZIP de 132.312 bytes/12 archivos cotejado. Nube 20/22 E2E (dos perfiles persistentes no arrancan por restricción de socket); [CI de la revisión exacta](https://github.com/seryio2004/trimcart/actions/runs/51977894527/job/160707372497) 22/22, incluidos perfiles MV3 ES/EN. Beta real compilada de esa revisión e instalada como extensión separada, Solo navegador y Nivel fiscal C. Ejemplo, oferta manual, borrado, bloqueos, recuperación y tandas de 17 líneas acreditados con pruebas SINTÉTICAS; motor local 15/18/20 líneas mediana 52,68/63,77/87,94 ms, no latencia real.
- **Bloqueante en vivo:** cesta desmarcada 10 líneas/16 unidades, 0/10 seleccionadas y tienda distinta correctamente en las dos filas contrastadas. Al seleccionar todo (`Continuar (11)`) dos recapturas rechazan cantidad válida en posición 12; no se acreditó la causa DOM ni snapshot completo. No se alcanzaron 15–20 comerciales, no hubo nuevas consultas reales de catálogo. Restaurada selección inicial (`Continuar (0)`, contador del comercio 13), sin añadir/eliminar líneas/modificar cantidades, sin checkout ni compra.
- Una ficha pública eBay del modelo FM-1 Orange (agente, no API) muestra 6.519 céntimos, 6.292 de porte, nuevo y 10 disponibles según anuncio; no coincide con precio anterior indexado. Pack/estado original y coste final no acreditados; no candidato exacto/ahorro, ninguna cotización A/B/A. El ensayo histórico BB/AB de 6,05 € permanece separado. Recomendación: beta técnica asistida y limitada con aviso, **no lanzamiento general como optimizador fiable de cesta grande** hasta corregir B-01 y repetir validación real de captura, tandas, equivalencia y cotización. Sin cambios de código, landing, assets, commit, PR ni despliegue.

**2026-12-26 (Codex) — PR #9 integrada en main por avance rápido (7ebe3e2), confirmada en GitHub.** Verificados los 18 títulos, preferencias y variantes eBay. Typecheck, lint, 222 tests, build, ZIP y 22/22 E2E (incluidos ambos perfiles MV3) correctos. Landing 12/12 y vídeo alternativo correctos. Sin nuevas cotizaciones reales.

**2026-12-26 (Codex) — Revisión previa al lanzamiento.** Sin releases en GitHub, último despliegue de landing fallido y dominio sin resolver desde este entorno. Pendientes política pública ES/EN, distribución, revisión de permisos opcionales y ficha de tienda. Mantener el tráiler v3 por ahora. Sin cambios de producto.

**2026-12-26 (Codex) — Preparación y presentación de beta, fases 1 y 2, sin commit ni publicación.** Retirados permisos opcionales de host sin uso. Políticas ES/EN y soporte en landing, diseño anterior archivado. Demo multitienda SINTÉTICA con tres opciones, descarga ZIP preparada por npm run package:landing y workflow, README, changelog, plantillas y lanzamiento X actualizados. Ficha en docs/store, diez capturas, dos GIF y dos clips mudos de 25 s a partir del panel de ejemplo. Tráiler v3 intacto. Prompt en docs/PROMPT-DOT-BETA.md. Typecheck, lint, 222 tests, build, 22 E2E y comparación byte a byte del ZIP con los 12 archivos de dist correctos. Landing verificada en 12 vistas y cuatro guías. Pendientes ensayo real, revisión de condiciones y datos del editor, Cloudflare, release y envío a tienda.

**2026-12-26 (Codex) — Beta preparada para commit local por petición del usuario.** Contacto privado de TrimCart elegido por el usuario e incluido en soporte, privacidad, README y ficha de tienda. Typecheck, tests, build y verificación web correctos. Sin push ni publicación.

**2026-12-26 (Codex) — Revisión PR #10 (0d772d0), sin fusionar.** B-01 bloquea lanzamiento general. Dot probó la base 7ebe3e2, con el mismo lector que la beta local. Falta evidencia mínima anonimizada de la fila 12, regresión y repetición real antes de validar tandas y cotizaciones. Conflicto local solo en ESTADO.md.

**2026-12-26 (Codex) — PR #10 integrada en GitHub por avance rápido a 0d772d0.** Conflicto local de ESTADO resuelto, merge local pendiente de commit. Diagnóstico B01-v1 ES/EN en el panel para cantidades ausentes, vacías o inválidas, sin valores de producto ni envío automático. Se mantiene el rechazo íntegro. Typecheck, lint, 222 tests, build, 24 E2E y ZIP verificado. Reproducción real pendiente con docs/PROMPT-DOT-B01.md y trimcart-B01-diagnostico.zip. No publicar como corrección de B-01.

**2026-12-26 (Codex) — Integración local de la beta y PR #10 para Dot.** Por petición del usuario se incluye el ZIP de diagnóstico B01-v1 en la raíz, con SHA-256 en las instrucciones. Pendiente la reproducción real.

**2026-12-26 · Reproducción real del diagnóstico B-01 con el ZIP verificado.** [Informe B-01](DIAGNOSTICO-B01-2026-12-26.md). Mismo código `B01-v1 row=12/13 qty=missing controls=0 qtyBox=0 rowBox=1 selection=unknown disabled=0 item=0 price=0 sku=0 group=0 nested=0` en 6/6 intentos: estado inicial `Continuar (0)`, parcial `(1)` y completo `(11)`, dos lecturas por estado. El operador restauró la selección inicial `(0)`, contador del comercio 13. No se pudo identificar visualmente la posición DOM 12/13, ni confirmar fila comprable, control visible/editable o marcable; causa raíz aún desconocida. No omitir filas ni usar cantidad uno por defecto. Sin código, checkout, tandas ni cotización A/B/A; el bloqueo de validación real permanece. Publicación de los resultados exclusivamente en documentación.

**2026-12-26 (claude) — B-01 y B-02 corregidos, pendientes de validación real.** PR #11 integrada. B-01: las filas 12 y 13 eran productos agotados, con un componente propio de AliExpress. B-02: la lista se carga por páginas y se aceptaban cestas a medias. Causa reproducida con el componente público original, que devuelve el mismo código que la cesta real. [Resolución](DIAGNOSTICO-B01-2026-12-26.md#resolución). 222 tests y 27 E2E en verde. Siguiente paso: PROMPT-DOT-B01.md con `trimcart-B01-corregido.zip`.

**2026-12-26 · Validación real del ZIP corregido B-01/B-02 sobre `7f98f42` (solo documentación).** [Informe de validación](VALIDACION-B01-B02-2026-12-26.md). SHA-256 `438c49bc151d20848b10bf054ac98f06306d36b922d024502cac67e2481a4ec2` comprobado, extensión separada, Solo navegador/Nivel fiscal C. B-02 pasa: tras F5 sin bajar detecta 10/13, pide bajar hasta el final y no presenta totales; diagnóstico esperado `B01-v2 rows=10 total=13 end=0`. Tras cargar todos, B-01 pasa en captura agregada: 11 disponibles + 2 agotados = 13, 2/2 lecturas en cada estado (0/11, 1/11, 11/11), sin error de cantidad B01-v2. El operador confirma visualmente dos agotados; en selección total `Continuar (11)` coincide con panel en ambas lecturas. Subtotal mostrado, envío parcial/pendiente y ningún total final comparable. Contraste cantidad/variante/precio 2/11 sin discrepancia; 9 restantes y contador de la tienda en parcial no verificados por limitación del lector de accesibilidad, de modo que no se completa la aceptación línea por línea ni se ejecutan nuevas tandas, multitienda o A/B/A. Restaurada selección inicial `Continuar (0)` y contador 13, sin recapturar el panel (snapshot anterior), sin cambios de productos/cantidades, checkout o compra. No se acreditan ahorros nuevos ni lanzamiento general. Sin cambios de código, landing, assets o despliegue.

**2026-12-26 (claude) — PR #12 integrada y B-03 corregido.** B-01 y B-02 confirmados en la cesta real (6/6 lecturas, 11 + 2 agotados = 13). B-03: el envío quedaba pendiente porque el coste y la fecha de entrega comparten bloque sin separación; ahora se lee solo el coste. Verificado con los componentes públicos originales de AliExpress. El panel contrasta selección y subtotal con el resumen de la tienda y ofrece el código anónimo L01-v1. Solo lee el recuento y los importes del resumen del carrito, nunca el checkout. 222 tests y 28 E2E en verde. Siguiente: [PROMPT-DOT-VALIDACION.md](PROMPT-DOT-VALIDACION.md) con `trimcart-validacion.zip`.


**2026-12-26 (gemini) — despliegue de `landing/` cambiado a GitHub Pages (`trimcart.continuousdisintegration.com`).**
- Actualizado `.github/workflows/deploy-landing.yml` para publicar mediante `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3` y `actions/deploy-pages@v4` (empaquetando `landing/` + `trimcart.zip` + `.nojekyll`, excluyendo `scripts/`, `wrangler.jsonc`, `_headers` y `.assetsignore`), y añadido `landing/CNAME` con `trimcart.continuousdisintegration.com`.
- Verificación: `npm run typecheck`, `npm test` (222 pruebas Vitest), `npm run package:landing` (12 archivos verificados) y `node landing/scripts/verificar.mjs` (12/12 vistas ES/EN, contraste mínimo 4,90, vídeo + fallback) en verde.
