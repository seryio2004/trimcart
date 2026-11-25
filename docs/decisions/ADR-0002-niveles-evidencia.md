# ADR-0002 — Niveles de evidencia (`Evidence`) y su efecto en la UI y el optimizador

- **Fecha:** 2026-11-25
- **Estado:** propuesta (elaborada por `gemini`; pendiente de aceptación por el coordinador `claude`)
- **Referencias:** `docs/ESPECIFICACION.md` (§2, §3.3, §4, §5.3, §7.1, §7.1 bis, AC04, AC10, AC12, AC14), `packages/core/src/domain/types.ts`, `docs/discovery.md`, `docs/decisions/ADR-0001-stack-y-alcance.md`

---

## 1. Contexto

El sistema compara ofertas y cestas en un entorno con incertidumbre estructural:
1. Los precios de búsqueda/API pueden diferir del total real en revisión de pedido (portes condicionados, promociones no aditivas, membresías como Prime, vendedores terceros con envío extra-UE).
2. A fecha 2026-11-25 no se ha verificado si AliExpress expone códigos arancelarios, grupos de recargo ni pertenencia a envíos aduaneros (Gate G0 en **Nivel provisional C**).
3. Mezclar datos verificados en checkout con estimaciones heurísticas o con costes faltantes tratados como `0` induciría a mostrar ahorros falsos, infringiendo §0, §4, AC04, AC10, AC12 y AC14.

El contrato compartido `packages/core/src/domain/types.ts` ya define:
- `Evidence = 'explicit' | 'observed' | 'inferred' | 'unknown'` (usado en `Offer.evidence` y `GroupEvidence.evidence`).
- `Quote.status = 'estimated' | 'checkout-observed'` y `Quote.breakdownComplete: boolean`.
- `PurchasePlan.status = 'estimated' | 'checkout-observed' | 'incomplete'`, `PurchasePlan.totalCents?: Cents`, `PurchasePlan.missingCosts: string[]` y `PurchasePlan.coverage: Record<MarketplaceId, ProviderStatus>`.

Este ADR fija la **semántica vinculante** de cada nivel de `Evidence`, sus reglas de propagación y sus consecuencias obligatorias sobre el motor optimizador y la interfaz del Side Panel.

---

## 2. Decisión

### 2.1. Definición operativa de los cuatro niveles de `Evidence`

| Nivel (`Evidence`) | Definición en `Offer.evidence` (oferta individual) | Definición en `GroupEvidence.evidence` (grupos / aduanas) | Prohibiciones expresas |
|---|---|---|---|
| **`explicit`** | Dato estructurado y completo procedente de una interfaz oficial autorizada o del DOM/checkout exacto de la variante seleccionada con todos los atributos críticos confirmados (precio de esa variante exacta, disponibilidad, vendedor y origen logístico explícitos). | Identificador de clasificación (`tariffCode`), grupo (`groupId`) y/o envío aduanero (`consignmentId`) expuestos directamente por la plataforma con semántica corroborada empíricamente (ensayos E01–E06). | Nunca asignar `explicit` a una categoría comercial, PID, nombre de tienda o envío consolidado sin prueba empírica corroborada (§2). |
| **`observed`** | Dato leído directamente en la pantalla de ficha o revisión del pedido en la sesión actual (o introducido por el usuario tras observar la pantalla real) con marca temporal `retrievedAt` vigente, pero sin estructura semántica completa de API o sin todos los metadatos de catálogo. | Total o desglose de recargos observado de forma reproducible en la revisión del pedido (`Quote.status === 'checkout-observed'`) para una combinación concreta, sin conocer el identificador formal de grupo/partida. | Una observación es válida solo para su `(fingerprint, observedAt)`; no garantiza precios ni agrupaciones futuras (§4). |
| **`inferred`** | Precio, envío o condición deducido parcialmente (p. ej. precio publicitario de listado/API que no garantiza la variante exacta, estimación de envío por regla general o precio sujeto a cupón no comprobado en checkout). | Relación de agrupación sugerida por heurística o comparación parcial de combinaciones previas, sin identificador oficial ni corroboración completa. | **Nunca** ascender a `observed` ni `explicit` sin verificación en checkout. Prohibido construir agrupaciones transitivas (`A~B` y `B~C` ⇏ `A~C`, §7.1). |
| **`unknown`** | Falta el precio efectivo, la variante exacta, el coste de envío aplicable o el origen logístico de un vendedor tercero que puede generar importación. | No existe evidencia sobre grupos, partidas ni recargos de importación aplicables. | **Nunca** imputar `0` céntimos (`undefined !== 0`). Debe registrarse el concepto faltante en `PurchasePlan.missingCosts`. |

### 2.2. Reglas de propagación (álgebra de degradación)

La certeza de un `PurchasePlan` se degrada al **eslabón más débil** de sus selecciones y cotizaciones:

1. **Condición necesaria para `PurchasePlan.status = 'checkout-observed'`:**
   - Todas las líneas del plan tienen una `Quote` asociada con `status === 'checkout-observed'`, `breakdownComplete === true` y `fingerprint` vigente (no caducado ni alterado).
   - Ninguna oferta ni componente de coste tiene precio, envío ni importe de importación aplicable en estado `unknown` (`missingCosts.length === 0`).
   - `totalCents` es exactamente la suma en céntimos enteros de `quote.totalCents` de todos los pedidos del plan (tolerancia **0 céntimos**, AC04).
2. **Condición para `PurchasePlan.status = 'estimated'`:**
   - Todos los componentes principales de coste tienen importe numérico (`totalCents` presente y `missingCosts.length === 0`), pero al menos una `Quote` es `'estimated'` o depende de datos `inferred` (p. ej. precio de API o suma de componentes independientes sin revisar checkout).
   - No volver a sumar componentes que ya figuren en `Quote.includedInTotal` (spec §2, §7.1).
3. **Condición obligatoria para `PurchasePlan.status = 'incomplete'`:**
   - Existe al menos un coste desconocido (`missingCosts.length > 0`, p. ej. envío no disponible, oferta sin precio de variante o vendedor tercero con origen fuera de UE/desconocido sin cálculo de importación), o `totalCents === undefined`.
   - Un plan `'incomplete'` **no puede tener** ahorro verificado ni encabezar la clasificación de menor coste verificado.

### 2.3. Efecto obligatorio en el optimizador (`@cp/core`)

| Nivel / Estado | Uso permitido en el optimizador (`packages/core/src/optimizer/` y `duties/`) | Restricciones vinculantes |
|---|---|---|
| **`explicit`** *(solo Gate G0 = Nivel A)* | Puede activar el modelo de coste fijo por par `(consignmentId, groupId/tariffCode)` para regímenes elegibles y vigentes por fecha/mercado; puede generar el plan `kind: 'fewest-groups'` y usar grupos confirmados como criterio secundario de desempate. | La función objetivo principal sigue siendo `min coste_final`; si menos grupos encarece el total, gana el menor coste salvo que el usuario elija explícitamente el modo «priorizar menos grupos» (§7.1, §7.3). |
| **`observed`** *(Gate G0 = Nivel B o A)* | Trata cada `Quote` como caja negra usando directamente `quote.totalCents`. Permite clasificar y comparar planes monotienda y multitienda (`original`, `aliexpress-optimized`, `single-external`, `mixed`, `fewest-changes`) con ahorro observado. | **Prohibido** generar `kind: 'fewest-groups'` como confirmado y prohibido sumar IVA/aranceles encima de `quote.totalCents` si ya están en `includedInTotal`. |
| **`inferred`** | Permitido únicamente para **preselección heurística** de candidatos (hasta 3 por comercio y línea, §7.2) y para generar planes etiquetados `status: 'estimated'` pendientes de verificación. | Nunca promover un plan `'estimated'` por encima de un plan `'checkout-observed'` bajo la etiqueta de «ahorro verificado». Cuando la búsqueda sea heurística (beam search) o falten cotizaciones, etiquetar como *«mejor combinación evaluada»*, nunca *«óptimo global»* (§7.2). |
| **`unknown`** | Permite conservar la oferta/plan solo con fines informativos (p. ej. listado asistido para que el usuario complete el dato faltante). | **Prohibido** sustituir `undefined` por `0`. El optimizador debe poblar `missingCosts`, marcar `status: 'incomplete'` y excluir el plan de ganadores verificados (AC12). |

Además, el optimizador **nunca** debe:
- Trasladar grupos aduaneros de AliExpress a Amazon.es ni a otros comercios, ni asumir consolidación entre plataformas (§7.1 bis).
- Computar descuentos de membresía (p. ej. Amazon Prime) salvo que estén declarados en `UserConstraints.ownedMemberships` (§7.1 bis, E15).

### 2.4. Efecto obligatorio en la interfaz de usuario (Side Panel)

| Estado / Evidencia | Etiqueta obligatoria en UI (ES) | Microcopy / aviso obligatorio | Microcopy PROHIBIDO | Acciones permitidas |
|---|---|---|---|---|
| `PurchasePlan.status = 'checkout-observed'` + `GroupEvidence = 'explicit'` *(Nivel A)* | **Total observado en checkout · Grupos confirmados** | Mostrar fecha/hora `observedAt` y nota: *«Observación de esta sesión e instante; los precios y recargos pueden variar antes de pagar»*. | *«Precio garantizado»*, *«Óptimo global»*, *«Ahorro fiscal garantizado»*. | Revisar diferencias, abrir ofertas externas y (si A6 autorizado) confirmar cambios en AliExpress tras revalidar `fingerprint`. |
| `PurchasePlan.status = 'checkout-observed'` + `GroupEvidence ≠ 'explicit'` *(Nivel B)* | **Total observado en checkout · Grupos desconocidos** | Mostrar `observedAt`, aclarar *«Grupos aduaneros desconocidos; comparación basada únicamente en el total observado»*. | *«Grupos verificados»*, *«Menos partidas aduaneras confirmado»*. | Revisar diferencias, abrir ofertas externas y (si A6 autorizado) confirmar cambios tras revalidar. |
| `PurchasePlan.status = 'estimated'` *(o `Offer.evidence = 'inferred'`)* | **Estimado (pendiente de verificar en checkout)** | Indicar qué se estima (p. ej. precio de ficha/API, portes estimados) e invitar a verificar en revisión de pedido sin comprar. | *«Ahorro verificado»*, *«Total final confirmado»*. | Verificar en checkout / modo asistido; abrir oferta; **bloqueada** la confirmación de ahorro como verificado. |
| `PurchasePlan.status = 'incomplete'` *(o algún coste `unknown`)* | **Incompleto — faltan costes** | Listar explícitamente cada elemento de `missingCosts` (p. ej. *«Envío pendiente»*, *«Origen de vendedor tercero desconocido: posibles costes de importación»*). | Mostrar el subtotal parcial como total comparable o proclamarlo *«Más barato»*. | Permitir al usuario abrir la oferta y completar manualmente el coste observado. |
| `coverage[marketplaceId]` ∈ `{ 'not-queried', 'blocked', 'error' }` | **No consultado / Bloqueado / Error** (por tienda) | Explicar motivo (p. ej. *«Sin API autorizada — añade oferta por URL»* o *«Permiso no concedido»*). | Mostrar *«Sin ofertas»* o *«0 resultados»* cuando no se consultó (AC14). | Botón para activar integración / añadir oferta manual por URL. |

### 2.5. Correspondencia con los niveles del Gate G0 (A / B / C)

| Nivel G0 | `GroupEvidence.evidence` permitido en AliExpress | `Quote.status` alcanzable en AliExpress | Funcionalidad fiscal habilitada |
|---|---|---|---|
| **Nivel A** | `explicit`, `observed`, `inferred`, `unknown` | `checkout-observed`, `estimated` | Modelo de grupos fijos versionado + plan `fewest-groups` + coste total. |
| **Nivel B** | `observed`, `inferred`, `unknown` *(nunca `explicit`)* | `checkout-observed`, `estimated` | Optimización por total observado (caja negra); UI siempre indica *«grupos desconocidos»*. |
| **Nivel C** *(provisional actual)* | Solo `unknown` (o ausente) | `estimated` (o `checkout-observed` únicamente si el usuario introduce manualmente el total visto) | **Bloqueada.** Comparador asistido multitienda sin afirmaciones ni promesas de ahorro arancelario (AC10). |

---

## 3. Consecuencias

- **Positivas:**
  - Elimina el riesgo de mostrar ahorros falsos, dobles sumas de IVA o costes faltantes ocultos como `0`.
  - Permite desarrollar y probar `@cp/core` y el Side Panel desde la Oleada 1 sin depender de datos reales de AliExpress, con contratos ya compatibles en `packages/core/src/domain/types.ts` (no requiere cambios de tipos).
  - Facilita la auditoría de los criterios **AC04, AC10, AC12 y AC14**.
- **Costes / compromisos:**
  - La UI debe mantener badges diferenciados, listados explícitos de `missingCosts` y cobertura por comercio (`coverage`), lo que añade densidad informativa que deberá diseñarse con claridad en el Side Panel.
  - Un plan prometedor pero con algún coste `unknown` no podrá aparecer como ganador verificado hasta que el usuario o un proveedor autorizado complete el dato.

---

## 4. Criterios de verificación

1. **Pruebas unitarias en `@cp/core`:**
   - Un plan con cualquier coste ausente (`undefined`) genera `missingCosts.length > 0`, `status: 'incomplete'` y no vence a un plan completo en ranking verificado (AC12).
   - Un plan con `Quote.status === 'estimated'` nunca produce `PurchasePlan.status === 'checkout-observed'` (AC04).
   - En Nivel C, el modelo fiscal no emite `GroupEvidence.evidence === 'explicit'` ni planes `fewest-groups` verificados (AC10).
   - `totalCents` coincide al céntimo con la suma de `quote.totalCents` sin re-sumar elementos en `includedInTotal` (AC04).
2. **Pruebas de UI / E2E en Side Panel:**
   - Verificar que la UI muestra *«grupos desconocidos»* cuando falta evidencia explícita de grupos y nunca imprime *«verificado»* en planes `'estimated'` o `'incomplete'` (AC04, AC10).
   - Verificar que los comercios en estado `not-queried` / `blocked` se muestran con su estado real y nunca como «sin ofertas» (AC14).
