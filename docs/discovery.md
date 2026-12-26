# Descubrimiento fiscal y de plataforma — AliExpress (Fase 0 / Gate G0)

- **Diseño inicial:** 2026-11-25 · **Última revisión de evidencia:** 2026-12-26
- **Mercado objetivo MVP:** España peninsular (`ES-peninsula`), moneda `EUR`
- **Estado del Gate G0:** no superado. Hay dos ensayos manuales, no una vía validada para cotizar automáticamente cestas nuevas.
- **Producto: Nivel fiscal C** (comparador asistido; modo fiscal y automatización de carrito bloqueados)
- **Responsable de este documento:** `gemini` (W1-disc) · Especificación vinculante: [`docs/ESPECIFICACION.md`](ESPECIFICACION.md) (§2, §3, §8, §9)

> **Cómo leer este documento.** Las secciones 1–7 conservan el protocolo y el inventario inicial del 25/11, cuando aún no había sesión autenticada ni consultas a la API. No son un inventario actual del producto. §8 registra el checkout del 14/12; el [segundo ensayo, 26/12](ENSAYO-REAL-ALIEXPRESS-2026-12-26.md), separa importación, subtotal y portes. El [informe de catálogo](CATEGORIAS-E-IDENTIDAD.md) documenta las respuestas de afiliación. Ninguno identifica códigos internos ni autoriza a predecir la cotización por tienda.

---

## 1. Inventario inicial (25/11, antes de los ensayos reales)

| Ámbito | Estado | Evidencia / Limitación |
|---|---|---|
| Arancel temporal UE de 3 EUR por categoría de artículo en envíos elegibles ≤ 150 EUR (valor intrínseco), del 01/07/2026 al 01/07/2028 | **Verificado (normativa)** | Reglamento (UE) 2026/382 (art. 2), Consejo de la UE y Comisión Europea [S1–S3], citados en `docs/ESPECIFICACION.md` §2 (consultados el 25/11/2026). |
| Tasa de tramitación de 2 EUR aplicable en España por categoría de artículos desde el 01/11/2026 | **Verificado (normativa)** | Agencia Tributaria (AEAT) [S4], citado en `docs/ESPECIFICACION.md` §2 (consultado el 25/11/2026). |
| No equiparar categoría comercial, PID, tienda o envío consolidado a partida aduanera ni codificar 5 EUR como recargo universal | **Verificado (regla de diseño)** | La normativa depende de clasificación aduanera, vigencia y régimen; además la plataforma puede absorber o compensar costes (`docs/ESPECIFICACION.md` §2). |
| Restricción contractual sobre recopilación sistemática en AliExpress | **Verificado (términos)** | Los términos de uso de AliExpress restringen la recopilación sistemática de contenido sin permiso escrito [S10]. |
| Selectores DOM del carrito y de la pantalla de revisión del pedido de AliExpress | **`PENDIENTE DE VERIFICAR`** | Requiere inspección manual en sesión legítima con el operador presente. |
| Respuestas de red del navegador en carrito y checkout (estructura, campos, desglose de IVA/arancel/tasa) | **`PENDIENTE DE VERIFICAR`** | No se han inspeccionado payloads reales. No inventar endpoints ni claves JSON. |
| Exposición de código arancelario (`tariffCode`), identificador de grupo (`groupId`) o envío aduanero (`consignmentId`) | **`PENDIENTE DE VERIFICAR`** | Desconocido si AliExpress expone alguno de estos datos en UI o red. |
| Reproducibilidad del cálculo de checkout ante cambios de selección/variante/vendedor (ensayos E01–E10) | **`PENDIENTE DE VERIFICAR`** | Sin pruebas A/B/A ejecutadas en sesión real. |
| Acceso operativo y cobertura real de `aliexpress.affiliate.product.query` (SKUs, envío, impuestos, cuotas) | **`PENDIENTE DE VERIFICAR`** | La documentación pública muestra catálogo comercial [S5], pero no se ha ejecutado con credenciales reales ni probado su cobertura de SKU (ver [`docs/discovery-marketplaces.md`](discovery-marketplaces.md)). |
| Autorización y viabilidad técnica de modificación controlada del carrito (A6) | **`PENDIENTE DE VERIFICAR`** | Bloqueado hasta evaluar términos vigentes y controles reales en G0. |

---

## 2. Procedimiento G0 paso a paso para el operador

Este procedimiento debe ejecutarlo un operador humano con una **sesión de prueba legítima de AliExpress** configurada para **España peninsular (EUR)**, con las Chrome DevTools abiertas, **sin automatización, sin sortear protecciones y sin completar ninguna compra**.

### 2.1. Reglas de seguridad y cumplimiento (obligatorias antes de empezar)

1. **Nunca pulsar** botones de «Realizar pedido», «Pagar», «Confirmar compra» ni introducir o confirmar medios de pago.
2. **No sortear** CAPTCHA, retos anti-bot, firmas de petición, límites de frecuencia ni restricciones de acceso. Si aparece un CAPTCHA o verificación adicional, detener el ensayo y anotarlo como bloqueo.
3. **No reproducir endpoints privados** mediante scripts externos (`curl`, `fetch` fuera de sesión o automatismos). Inspeccionar únicamente la UI visible y las respuestas ya recibidas por el navegador en DevTools durante navegación manual normal.
4. **Revisar términos vigentes** de AliExpress para España/UE antes de diseñar cualquier lectura o interacción automatizada [S10].
5. **Cero acceso a secretos o datos personales:** transcribir solo los campos comerciales necesarios. No leer ni capturar cookies, credenciales, direcciones ni pagos para ocultarlos después. Si no pueden excluirse de una observación, descartar esa vía.

### 2.2. Preparación del entorno y selección de familias piloto

1. Abrir un perfil de Chrome dedicado a pruebas (sin extensiones de terceros que alteren precios o inyecten cupones).
2. Confirmar en la interfaz de AliExpress:
   - País/región de entrega: **España (península)** — registrar provincia/región genérica sin calle ni código postal exacto en el informe.
   - Moneda: **EUR**.
   - Idioma: **Español** (anotar si algún texto aparece en inglés).
   - Anotar si la cuenta tiene suscripción/beneficios activos (p. ej. cupones de bienvenida, monedas, Choice) para fijar el contexto del experimento.
3. Seleccionar **3 familias piloto sencillas** (propuesta §3.2, adaptable si falta stock), con **al menos 3 ofertas por familia** cuando sea posible:
   - **Familia 1:** placas electrónicas (p. ej., placa con referencia concreta + otra incompatible como control negativo).
   - **Familia 2:** accesorios textiles (tallas/colores para aislar variantes).
   - **Familia 3:** cables / conectores (longitudes/conectores, fácil de encontrar con GTIN/MPN o modelo exacto en Amazon.es y tercer comercio).

### 2.3. Checklist de captura en DevTools (SIN SECRETOS)

#### Qué SÍ capturar en cada ensayo
- [ ] **Contexto de ejecución:** fecha y hora ISO-8601 (UTC), mercado (`ES-peninsula`), moneda (`EUR`), versión de Chrome, idioma de interfaz, estado de sesión (autenticada sí/no, sin ID de usuario).
- [ ] **Estado visible del carrito (pantalla carrito):**
  - URL canónica de cada anuncio (sin parámetros de rastreo o sesión).
  - ID de producto y ID de SKU (solo si visibles en URL/UI/payload ya cargado).
  - Nombre comercial del vendedor / tienda (si visible) y tipo logístico visible (p. ej., Choice, envío estándar, almacén UE si se indica).
  - Título exacto, atributos de variante seleccionados (color, talla, conector, longitud, pack), cantidad, estado de selección (marcado/desmarcado).
  - Precio unitario visible, precio tachado/promoción visible, gastos de envío visibles en carrito, fecha estimada de entrega.
- [ ] **Estado visible de la revisión del pedido (pantalla checkout, SIN pagar):**
  - Subtotal de artículos.
  - Gastos de envío (totales y por grupo/tienda si se desglosan).
  - Descuentos / cupones / monedas aplicados y su etiqueta exacta en español.
  - Etiquetas textuales **exactas** de cualquier cargo de impuestos, IVA, arancel, tasa de tramitación, importación o recargo, con su importe exacto en céntimos.
  - Total final mostrado a pagar.
  - Indicación visible (si existe) de número de paquetes, almacén de origen o notas aduaneras.
- [ ] **Inspección de red en DevTools (pestaña Network → Fetch/XHR, solo respuestas ya recibidas):**
  - Anotar únicamente nombres de campos relevantes observados en respuestas relacionadas con el carrito o la vista de revisión del pedido (p. ej., si aparecen campos de precio, desglose fiscal, envío, almacén, declaración, agrupación o categoría).
  - **No guardar archivos `.har` en bruto** en el repositorio. Extraer solo el subconjunto mínimo necesario de estructura/esquema y anonimizarlo conforme a la checklist de saneamiento.
- [ ] **Evidencia visual opcional:** solo si puede limitarse desde el origen al recuadro de importes sin datos personales. En caso contrario, conservar únicamente la transcripción del resumen.

#### Qué NUNCA capturar ni conservar (checklist obligatoria de saneamiento)
No inspeccionar ni recopilar estos datos. Revisar que ningún fixture, nota o recorte de importes los contenga:
- [ ] Cabeceras `Cookie`, `Set-Cookie`, `Authorization`, `X-CSRF-Token`, `x-xsrf-token` y cualquier token de sesión o firma de petición.
- [ ] Cookies del navegador, `localStorage`/`sessionStorage` de AliExpress e identificadores de sesión o huella de dispositivo.
- [ ] Dirección postal completa, código postal específico, nombre y apellidos, correo electrónico, teléfono y NIF/DNI.
- [ ] Datos de pago (últimos 4 dígitos de tarjeta, IBAN, saldo de monedero, PayPal, alias de método de pago).
- [ ] Identificadores de cuenta de usuario (`userId`, `buyerId`, `accountId`, `memberSeq`, o equivalentes que aparezcan).
- [ ] Direcciones IP, `User-Agent` completo si no es necesario, y URLs firmadas con tokens temporales.

### 2.4. Secuencia operativa paso a paso

1. **Línea base del carrito:** no vaciar ni eliminar artículos preexistentes. Conservar su selección y cantidades iniciales, aislar solo las líneas temporales y restaurar el estado inicial al terminar. Añadir el conjunto del ensayo `Exx` y marcar exactamente las líneas indicadas. Capturar estado del carrito según §2.3.
2. **Revisión del pedido (sin compra):** usar únicamente la opción de revisión previa que no cree un pedido ni inicie un pago. Si no puede distinguirse de «Pedir» o «Pagar», detener el ensayo. En la pantalla de resumen, **no avanzar**. Registrar todos los importes y etiquetas visibles.
3. **Inspección de red pasiva:** con la pestaña Network abierta antes de entrar en revisión del pedido, revisar únicamente las respuestas JSON ya descargadas buscando evidencia de:
   - Desglose de `IVA`, `arancel`, `tasa de tramitación`, `importación` o `recargo`.
   - Campos de `código aduanero / HS / CN`, `identificador de grupo`, `consignment / paquete / declaración`, `almacén / país de envío`.
   - **Regla estricta:** documentar solo los nombres de campos realmente observados; si no aparece ninguno, dejar constancia explícita de su ausencia.
4. **Ejecución controlada de la matriz E01–E15:** ejecutar los ensayos en orden, aislando una sola variable por ensayo. Para E11–E15, abrir el comercio externo correspondiente en una pestaña separada y contrastar precio de ficha frente a vista de revisión del pedido sin comprar (ver [`docs/discovery-marketplaces.md`](discovery-marketplaces.md)).
5. **Control de estabilidad A/B/A (E09):** para configuraciones clave, capturar estado A → cambiar a B → volver a A en la misma sesión y anotar si cambian precios, promociones, envío o recargos. Si cambia sin causa conocida, registrar la inestabilidad.
6. **Comprobación de la API oficial de afiliados (paso separado):** si el operador dispone de credenciales autorizadas en AliExpress Open Platform / Portals, ejecutar una consulta controlada a `aliexpress.affiliate.product.query` para los mismos artículos piloto y registrar qué campos devuelve realmente (en particular, si incluye `skuId`, precio por variante, envío a ES o algún campo aduanero). Si no hay credenciales, marcar como bloqueado.
7. **Saneamiento y archivo:** volcar resultados en la tabla §3, generar fixtures anonimizados según §4 y evaluar el Gate G0 según §5.

---

## 3. Plantilla de la matriz experimental E01–E15

> **Estado actual (2026-11-25):** Todos los ensayos figuran en **`PENDIENTE DE VERIFICAR`** por ausencia de sesión real de AliExpress. No sustituir ensayos no reproducibles por datos inventados (spec §3.2, AC05).
> **Objetivo AC05:** completar al menos **10 comparaciones A/B manuales reproducibles** o documentar formalmente la causa del bloqueo.

| ID | Ensayo (spec §3.2) | Qué debe aislarse | Familia / Artículos probados | Estado | Total carrito (cént.) | Total checkout (cént.) | Desglose observado (artículos / envío / IVA / arancel / tasa / desc.) | Evidencia de grupos / códigos | Fixture ID | Observaciones y reproducibilidad |
|---|---|---|---|---|---:|---:|---|---|---|---|
| **E01** | Una unidad, después dos del mismo SKU | Cantidad frente a grupos | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Comprobar si los recargos escalan por unidad o permanecen constantes. |
| **E02** | Dos variantes de un mismo anuncio | Variante y sus atributos | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Aislar si dos SKUs del mismo anuncio comparten o separan recargo. |
| **E03** | Mismo modelo, anuncios distintos, mismo vendedor | Efecto de anuncio/SKU | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Mantener mismo vendedor y destino. |
| **E04** | Mismo modelo, distintos vendedores | Efecto de vendedor y logística | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Distinguir Choice / estándar / envío propio del vendedor. |
| **E05** | Dos artículos diferentes de categoría comercial común | Categoría comercial frente a fiscal | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | No asumir que misma categoría comercial = misma partida aduanera. |
| **E06** | Dos productos con clasificación diferente plausible | Control negativo; no dar el código por verificado | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | P. ej. electrónica vs. textil; verificar si el recargo difiere o se desglosa. |
| **E07** | Oferta con envío desde UE vs. fuera de UE | Origen logístico, disponibilidad y total | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Verificar si almacén UE elimina recargos de importación y su stock real. |
| **E08** | Misma cesta con y sin promoción aplicable | Compensaciones y descuentos | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Comprobar si cupones/monedas alteran base imponible o absorben recargo. |
| **E09** | Seleccionar/desseleccionar y repetir cotización A/B/A | Estabilidad, reversibilidad, contexto | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Registrar cualquier variación de precio/promoción entre A1 y A2. |
| **E10** | Carrito cercano al límite de 150 EUR | Detección de régimen no soportado; sin compra | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Probar justo por debajo y por encima de 150 EUR; sin compra. |
| **E11** | Mismo GTIN/MPN y variante en AliExpress y Amazon.es | Equivalencia real y precio final comparable | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | N/A (externo) | — | Comparar ficha vs. checkout sin comprar en ambos comercios (AC11). |
| **E12** | Mismo artículo en un tercer comercio candidato | Cobertura externa y límites de acceso | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | N/A (externo) | — | Priorizar `ebay.es` o `pccomponentes.com` según [`docs/discovery-marketplaces.md`](discovery-marketplaces.md). |
| **E13** | Compra mixta frente a cesta completa de AliExpress | Envíos por pedido, umbrales de envío gratuito, descuentos y recargos | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Verificar impacto de dividir pedidos en portes y mínimos gratuitos. |
| **E14** | Oferta externa de vendedor tercero con origen desconocido | Incertidumbre sobre importación y costes finales | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | Comprobar si un marketplace UE tiene vendedor tercero fuera de UE. |
| **E15** | Oferta condicionada a Prime, membresía o cupón | Elegibilidad real; no presumir descuentos ni suscripciones | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | — | — | `PENDIENTE DE VERIFICAR` | N/A (externo) | — | Contrastar precio con y sin Prime/cupón; no computar membresía no poseída. |

---

## 4. Plantilla de fixture anonimizado (`SINTÉTICO`)

> **AVISO (`SINTÉTICO`):** El JSON siguiente es **únicamente una plantilla estructural sintética** alineada con `packages/core/src/domain/types.ts`. Los identificadores, títulos e importes son ficticios y **no corresponden a ninguna observación real de AliExpress**. Todo campo cuyo valor real falte en una captura debe omitirse (`undefined`) o marcarse explícitamente como no disponible, **nunca `0`**.

```json
{
  "$schemaComment": "SINTÉTICO — PLANTILLA DE FIXTURE ANONIMIZADO PARA GATE G0",
  "synthetic": true,
  "meta": {
    "fixtureId": "g0-e01-ejemplo-sintetico",
    "experimentId": "E01",
    "family": "placas-electronicas",
    "capturedAt": "2026-11-25T00:00:00Z",
    "market": "ES-peninsula",
    "currency": "EUR",
    "uiLanguage": "es-ES",
    "adapterVersion": "PENDIENTE DE VERIFICAR",
    "selectorsStatus": "PENDIENTE DE VERIFICAR",
    "sanitized": true,
    "redactedFields": [
      "cookies",
      "authHeaders",
      "csrfTokens",
      "userId",
      "shippingAddress",
      "paymentMethods"
    ],
    "notes": "SINTÉTICO: sustituir por observación real tras sesión G0 con operador."
  },
  "snapshot": {
    "fingerprint": "sha256:SINTETICO_CONTEXTO_SIN_PII",
    "market": "ES-peninsula",
    "capturedAt": "2026-11-25T00:00:00Z",
    "lines": [
      {
        "lineId": "ae-line-01",
        "marketplaceId": "aliexpress",
        "productId": "SINTETICO-PROD-001",
        "skuId": "SINTETICO-SKU-001",
        "sellerId": "SINTETICO-SELLER-001",
        "title": "Placa ejemplo SINTÉTICO (no real)",
        "variant": {
          "version": "USB-C",
          "pack": "1 unidad"
        },
        "quantity": 1,
        "selected": true,
        "url": "https://es.aliexpress.com/item/SINTETICO.html",
        "locked": false,
        "unitPriceCents": 450
      }
    ],
    "baseline": {
      "marketplaceId": "aliexpress",
      "orderGroupId": "ae-order-01",
      "fingerprint": "sha256:SINTETICO_CONTEXTO_SIN_PII",
      "market": "ES-peninsula",
      "currency": "EUR",
      "totalCents": 950,
      "itemsCents": 450,
      "shippingCents": 0,
      "discountsCents": 0,
      "otherCents": 500,
      "includedInTotal": ["items", "shipping", "discounts", "other"],
      "groups": [
        {
          "evidence": "unknown",
          "source": "checkout-ui-sin-desglose-grupos",
          "observedAt": "2026-11-25T00:00:00Z"
        }
      ],
      "breakdownComplete": false,
      "status": "estimated",
      "observedAt": "2026-11-25T00:00:00Z"
    }
  },
  "omittedUnknownQuoteFieldsNote": "vatCents, dutyCents y handlingCents se omiten (undefined en TS) porque no fueron desglosados; NUNCA asignar 0 si el dato falta.",
  "rawLabelsObserved": {
    "status": "PENDIENTE DE VERIFICAR",
    "checkoutLineLabels": []
  },
  "networkSchemaObserved": {
    "status": "PENDIENTE DE VERIFICAR",
    "relevantFieldPathsOnly": []
  }
}
```

### Reglas de validación antes de archivar un fixture real en `tests/fixtures/`
1. Cambiar `"synthetic": false` solo cuando el archivo proceda de una captura real verificada por el operador.
2. Confirmar que **todos los importes están en céntimos enteros** (`Cents`) y que cualquier concepto no desglosado por la pantalla se omite (no poner `0` si el dato falta; `0` solo significa «confirmado explícitamente como 0,00 EUR»).
3. Confirmar con `includedInTotal` qué componentes ya forman parte de `totalCents` para evitar doble cómputo de IVA o recargos.
4. Ejecutar una revisión textual (p. ej. búsqueda de `@`, `Cookie`, `Bearer`, `token`, códigos postales, teléfonos, nombres propios) para garantizar **cero secretos y cero PII** (AC08).

---

## 5. Criterios A / B / C y decisión provisional de Gate G0

### 5.1. Tabla de criterios y alcance desbloqueado (spec §3.3 y ADR-0002)

| Nivel | Evidencia requerida para alcanzarlo | Qué producto se puede ofrecer | Qué módulos desbloquea | Qué permanece prohibido |
|---|---|---|---|---|
| **Nivel A** | Código/grupo y pertenencia al envío identificados (`GroupEvidence.evidence === 'explicit'`), semántica corroborada en ensayos E01–E10 (≥10 comparaciones A/B reproducibles sin discrepancias no resueltas, AC05), y vía de acceso autorizada. | Optimización por grupos confirmados y coste total final, con verificación en checkout y confirmación previa. | A2 real completo, modelo de grupos fijos en `packages/core/src/duties/`, plan `fewest-groups` en optimizador, M3 fiscal. | Asumir tarifas legales como importe repercutido sin cotejo; automatizar compra/pago; eludir obligaciones fiscales. |
| **Nivel B** | Desglose o total de checkout reproducible para combinaciones (`Quote.status === 'checkout-observed'`), sin identificador explícito de grupo/código aduanero (`GroupEvidence.evidence` = `observed` / `inferred` / `unknown`), mediante vía autorizada o asistida. | Optimización por **coste total observado** como caja negra; UI muestra «grupos desconocidos» (o inferencia claramente etiquetada). | A2 de lectura/observación en checkout, optimización por total observado (M3 parcial por coste), comparativa multitienda. | Afirmar grupos aduaneros verificados, construir agrupaciones transitivas no corroboradas, activar plan `fewest-groups` como verificado. |
| **Nivel C** | Solo ofertas y precios visibles (o ninguna sesión real verificada); no existe cotización conjunta fiable ni vía autorizada para obtenerla. | **Comparador asistido** (AliExpress + Amazon.es + otros comercios por URL/asistido); **sin promesas de ahorro arancelario**. | Core puro con fixtures sintéticos, Side Panel con estados asistidos, proveedor manual por URL, listas de compra por tienda. | Declarar completado M3 fiscal, mostrar ahorros arancelarios «verificados», fabricar equivalencias de grupos o selectores no probados, automatizar carrito (A6). |

### 5.2. Decisión inicial: **Nivel C** (25/11)

A fecha **2026-11-25**, se asigna formalmente el **Nivel provisional C**:

1. **Ausencia de sesión real de AliExpress:** no se ha inspeccionado ningún carrito ni vista de revisión de pedido reales; por tanto, no existe evidencia ni de grupos aduaneros (`A`) ni de reproducibilidad de cotizaciones conjuntas de checkout (`B`).
2. **Selectores y respuestas de red no verificados:** el adaptador DOM real de AliExpress (A2) y cualquier automatización controlada del carrito (A6) carecen de base verificada y permanecen bloqueados hasta completar G0 con el operador.
3. **Acceso API y términos de uso pendientes:** no se ha validado acceso operativo a `aliexpress.affiliate.product.query` ni su cobertura de SKU/flete, y los términos generales de AliExpress restringen la extracción sistemática sin permiso escrito [S10].
4. **Conformidad con §0, §3.3 y AC10:** mientras rija el Nivel C, el producto no puede declarar completada la funcionalidad fiscal ni emitir promesas de ahorro arancelario. El proyecto puede avanzar legítimamente en:
   - Motor puro `@cp/core` con fixtures sintéticos etiquetados.
   - Extensión MV3 instalable con Side Panel en modo asistido y proveedor manual por URL.
   - Comparación multitienda asistida (AliExpress vs. Amazon.es y 2.º comercio candidato).

### 5.3. Condiciones exactas para reevaluar G0 (salir del Nivel C)

Para promocionar de **C → B** se requiere:
- Sesión real documentada por el operador con al menos 10 comparaciones A/B reproducibles (E01–E10, AC05) y fixtures anonimizados en `tests/fixtures/`.
- Verificación de que el total de revisión de pedido es observable y reproducible sin sortear protecciones, y revisión explícita de condiciones de uso.

Para promocionar de **B → A** se requiere adicionalmente:
- Evidencia directa y corroborada de identificadores de grupo/clasificación y envío (`tariffCode`, `groupId`, `consignmentId`) con semántica comprobada en E01–E06 (incluido control negativo E06).
- Confirmación de vía de acceso autorizada y actualización del ADR de evidencia/agrupaciones.

---

## 6. Inventario de elementos `PENDIENTE DE VERIFICAR` en AliExpress

| Elemento | Estado | Impacto si sigue bloqueado |
|---|---|---|
| Selectores DOM de líneas del carrito (`lineId`, `productId`, `skuId`, variante, cantidad, selección, precio) | `PENDIENTE DE VERIFICAR` | A2 solo puede funcionar contra fixtures locales; usuario usa modo manual. |
| Selectores DOM de la pantalla de revisión del pedido (subtotal, envío, descuentos, IVA, arancel, tasa, total) | `PENDIENTE DE VERIFICAR` | Sin `Quote.status === 'checkout-observed'` automático; captura manual asistida. |
| Estructura de respuestas XHR/Fetch del carrito y checkout | `PENDIENTE DE VERIFICAR` | No se conoce si hay metadatos de almacén/paquete/grupo no visibles en UI. |
| Presencia de campos fiscales/aduaneros (`tariffCode`, `groupId`, `consignmentId`) | `PENDIENTE DE VERIFICAR` | Mantiene bloqueado el Nivel A y el plan `fewest-groups`. |
| Estabilidad de precios/promociones/Choice en repetición A/B/A (E09) | `PENDIENTE DE VERIFICAR` | Determina el TTL real del `fingerprint` y la necesidad de revalidación estricta. |
| Comportamiento cerca del umbral de 150 EUR (E10) | `PENDIENTE DE VERIFICAR` | Necesario para confirmar cómo detecta y etiqueta el estimador un régimen no soportado. |
| Viabilidad contractual y técnica de acciones sobre el carrito (añadir/quitar sustituto en A6) | `PENDIENTE DE VERIFICAR` | Si no está permitido o es frágil, A6 entrega solo enlaces e instrucciones manuales (§8). |

---

## 7. Fuentes primarias consultadas

- **[S1]** Reglamento (UE) 2026/382 (especialmente art. 2): https://eur-lex.europa.eu/eli/reg/2026/382/oj/eng *(referenciado en `docs/ESPECIFICACION.md` §2, fecha de referencia 2026-11-25)*.
- **[S2]** Consejo de la UE, aprobación del arancel por categoría (11/02/2026): https://www.consilium.europa.eu/es/press/press-releases/2026/02/11/council-gives-final-green-light-to-new-customs-duty-rules-for-small-parcels/ *(fecha de referencia 2026-11-25)*.
- **[S3]** Comisión Europea, orientación sobre arancel temporal y PID (08/06/2026): https://taxation-customs.ec.europa.eu/news/guidance-and-legal-text-temporary-flat-fee-low-value-imports-which-will-apply-until-1-july-2028-2026-06-08_en *(fecha de referencia 2026-11-25)*.
- **[S4]** Agencia Tributaria (AEAT), envíos por valor de hasta 150 EUR: https://sede.agenciatributaria.gob.es/Sede/aduanas/comercio-electronico-pipe-envios-particulares/compras-internet-envios-particulares/envios-valor-hasta-150-euros.html *(fecha de referencia 2026-11-25)*.
- **[S5]** Alibaba Developer / AliExpress Open Platform, `aliexpress.affiliate.product.query`: https://developer.alibaba.com/docs/api.htm?apiId=45803 *(consultado el 2026-11-25)*.
- **[S10]** AliExpress, Términos de Uso de la plataforma: https://terms.alicdn.com/legal-agreement/terms/platform_service/20220531142242826/20220531142242826.html *(consultado el 2026-11-25)*.

---

## 8. Primer ensayo empírico real en checkout (`es.aliexpress.com`, 2026-12-14)

Ejecutado en una sesión autenticada del operador en **España peninsular (EUR)**, leyendo exclusivamente el recuadro **Resumen** de `https://www.aliexpress.com/p/trade/confirm.html` (sin pulsar pagar, sin leer datos personales, dirección ni pagos; artículos de prueba retirados al terminar).

### 8.1 Resultados medidos (EUR)

| Ensayo | Composición | Subtotal | Envío | Gastos de importación estimados | Total |
|---|---|---:|---:|---:|---:|
| **T1** | 1 × BME280 (`1005008728942141`, vendedor `1102297373`) | 1,19 € | 1,99 € | **6,04 €** | 9,22 € |
| **T2** | 2 × BME280 en el **mismo anuncio** (`1005008728942141`) | 2,38 € | 1,99 € | **6,04 €** | 10,41 € |
| **T3** | 1 × BME280 (vendedor `1102297373`) + 1 × BME280 (vendedor `1103882519`, `1005007306812689`) | 2,63 € | 1,99 € *(envío combinado)* | **12,09 €** | 16,71 € |
| **T4** | 4 artículos propios de vendedores distintos | 95,22 € | 10,60 € | **24,19 €** | 130,01 € |
| **T5** | 3 artículos propios: **2 chips distintos del mismo vendedor (`AGUHAJSU Chinese chip Store`)** + 1 artículo Choice | 13,12 € | 7,22 € | **12,11 €** | 32,45 € |
| **T6** | Control completo: 7 artículos propios (T4 + T5) | 108,34 € | 15,83 € | **36,30 €** | 160,47 € |
| **T7** | Control completo + ambos BME280 (9 artículos) | 110,97 € | 15,83 € | **48,39 €** | 175,19 € |

### 8.2 Qué dicen esos importes

- **T2 frente a T3:** al reunir las dos unidades en el mismo anuncio, la cotización de importación pasó de 12,09 € a 6,04 € (6,05 € menos). El total bajó 6,30 €: los otros 0,25 € eran mercancía. Los portes se mantuvieron en 1,99 €. No hubo compra. Los modelos de la tabla son los anunciados, no identificaciones físicas verificadas; ambos anuncios ofrecían variantes.
- **T4–T7:** se transcribió un importe agregado por cesta. Por ejemplo, T5 mostró 12,11 € para tres artículos. No muestra qué artículos se declararon juntos ni revela un número de cargos, exenciones o códigos HS.
- **Cotización frente a clasificación:** que algunos importes se aproximen a múltiplos de 6,05 € no demuestra su desglose jurídico. El vendedor, el anuncio, el origen y el envío real no quedaron aislados. No deducir una tarifa universal, ni códigos HS/NC/TARIC internos, del precio o de la categoría de catálogo.
- **Seguimiento del 26/12:** BB y AB tenían el mismo subtotal (34,58 €) y envío gratis; se observaron totales de 40,63 € y 46,68 €. Los 6,05 € de diferencia eran íntegramente de importación estimada en checkout. [Siete lecturas y estado del control A/C](ENSAYO-REAL-ALIEXPRESS-2026-12-26.md). **Nivel fiscal C:** estos ensayos manuales no habilitan cálculo aduanero automático, ni garantizan el ahorro de otra cesta.
