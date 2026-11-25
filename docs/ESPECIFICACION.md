# AliCart Optimizer — especificación de producto y plan de ejecución

**Destinatario:** orquestador de desarrollo y agentes de programación  
**Fecha de referencia:** 25 de noviembre de 2026  
**Versión:** 1.1 · propuesta de MVP multitienda · Chrome Manifest V3  
**Mercado inicial:** España peninsular, EUR; carrito de origen AliExpress y comparación con Amazon.es y otros comercios habilitados  
**Nombre provisional:** AliCart Optimizer (no se ha comprobado disponibilidad de marca).

## 0. Instrucción principal al orquestador

Construir una extensión de Chrome que analice el carrito actual de AliExpress, encuentre ofertas equivalentes y recomiende una combinación que reduzca el coste final de la compra, especialmente los recargos aduaneros derivados de grupos de mercancías y envíos. Mantener los productos, cantidades y variantes que el usuario desea. **Comparar obligatoriamente las alternativas de AliExpress con Amazon.es y otros comercios externos compatibles**, permitiendo recomendar compras repartidas entre plataformas cuando el importe total sea inferior. No limitar la búsqueda a AliExpress ni asumir que una oferta externa es más cara o está exenta de recargos. Permitir aplicar cambios al carrito únicamente tras confirmación explícita, sin realizar pedidos ni pagos.

**Prioridad absoluta: validar el acceso legítimo a los datos de carrito y de cálculo de importación antes de implementar un buscador masivo, un backend complejo o un optimizador basado en supuestos.** No inventar endpoints, selectores, campos, códigos HS, reglas de agrupación ni capacidades de la API. Los datos de pruebas simuladas deben identificarse como tales. Si falta acceso, implementar el modo asistido y declarar el bloqueo.

El orquestador deberá entregar código ejecutable, documentación, pruebas y evidencias de funcionamiento, no únicamente una maqueta. Puede distribuir las tareas descritas abajo entre agentes, pero debe respetar las dependencias y criterios de paso.

## 1. Problema, hipótesis y objetivo

Un comprador puede encontrar varias ofertas del mismo artículo, con distintas combinaciones de precio, vendedor, envío, promociones y cargos de importación. La opción con menor precio unitario no siempre es la mejor opción de compra conjunta.

**Hipótesis pendiente de validación:** AliExpress puede aplicar agrupaciones de recargos diferentes a ofertas equivalentes, debido a la logística, la clasificación declarada u otras reglas comerciales. No está demostrado que el vendedor pueda elegir arbitrariamente el código aduanero, ni que las diferencias de importe demuestren una clasificación diferente.

El objetivo medible es minimizar el total pagadero para una cesta equivalente, preservando las condiciones de calidad y entrega elegidas por el usuario. Minimizar el número de grupos es un objetivo secundario y solo debe afirmarse cuando se haya identificado de manera fiable. No se busca modificar declaraciones, inducir clasificaciones incorrectas ni eludir obligaciones fiscales.

### Alcance

- Lectura del carrito y de las líneas seleccionadas, bajo acción del usuario.
- Descubrimiento de ofertas equivalentes por identificador, modelo, atributos y, posteriormente, similitud visual, tanto en AliExpress como en Amazon.es y otros comercios externos habilitados.
- Comparación de cestas completas multitienda: coste conjunto en AliExpress y en cada comercio externo, incluyendo pedidos separados, entrega, impuestos y descuentos aplicables.
- Comparación de precios efectivos para la variante, cantidades, destino y sesión actuales.
- Identificación de grupos aduaneros/recargos cuando existan datos suficientes; en su defecto, comparación del total observado.
- Recomendación explicable de sustituciones, verificación previa a la aplicación y restauración asistida si procede.
- Interfaz en español; diseño preparado para internacionalización.

Fuera del MVP: pagos, compra automática, gestión de declaraciones aduaneras, integración exhaustiva de todas las tiendas, automatización de carritos externos, cuentas propias, backend de analítica, monetización, scraping masivo, recomendación de productos distintos no autorizada, seguimiento de precios y soporte de todas las regiones fiscales.

### 1.1. Cobertura multitienda obligatoria

El carrito inicial seguirá siendo el de AliExpress. La extensión deberá buscar equivalencias fuera de AliExpress incluso cuando no se conozcan los grupos aduaneros. Comparar Amazon.es será un requisito del MVP. Como objetivo inicial adicional se propone integrar al menos otro comercio con acceso permitido: eBay, Temu, Miravia, PcComponentes u otro relevante para la familia de productos. La selección final dependerá de la disponibilidad y condiciones de acceso, no de asumir que exista una API utilizable. La lista es ampliable por adaptadores.

Distinguir plataforma, vendedor efectivo y origen logístico: una oferta de un marketplace europeo no implica necesariamente envío desde la UE ni ausencia de costes de importación. Un proveedor externo que no esté disponible debe figurar como no consultado o bloqueado, nunca como si no tuviera ofertas. El MVP debe admitir comparación manual por URL para las tiendas sin integración automatizada autorizada.

## 2. Fundamento normativo y restricciones

**Verificado en documentación oficial consultada el 25/11/2026:**

- El Reglamento (UE) 2026/382 establece un arancel temporal de 3 EUR por categoría de artículo en un envío elegible de valor intrínseco no superior a 150 EUR, desde el 01/07/2026 hasta el 01/07/2028, con las condiciones de su artículo 2 (IOSS o envíos postales). La clasificación de mercancías, no el número de unidades ni la categoría comercial de una tienda, es determinante. [S1–S3]
- La Agencia Tributaria española informa de una tasa de tramitación de 2 EUR por categoría de artículos desde el 01/11/2026. [S4]
- IVA, arancel, tasa de tramitación y otros importes deben tratarse por separado cuando el checkout proporcione ese desglose. No sumar IVA o recargos por segunda vez si ya están incluidos. La plataforma puede absorber o compensar costes y la cuantía legal no implica automáticamente el mismo incremento del importe que paga el consumidor.
- Una categoría comercial de AliExpress, un identificador de producto (PID), una tienda o un grupo de entrega no equivalen por sí solos a una partida/subpartida aduanera. Tampoco una entrega consolidada acredita que exista una única declaración o envío aduanero.
- El valor intrínseco y el ámbito de aplicación no deben deducirse sin datos suficientes a partir del total de la cesta. Compras superiores al umbral, impuestos especiales, regímenes especiales y otros territorios fiscales quedan fuera del estimador normativo inicial; se puede mostrar su total observado sin emitir estimación fiscal.

**Decisión de diseño:** mantener reglas fiscales versionadas por fecha y mercado. La función principal debe seguir siendo válida aunque cambien los aranceles o las promociones. No codificar 5 EUR como recargo universal.

## 3. Fase 0 — investigación obligatoria y prueba de viabilidad

### 3.1. Procedimiento

Utilizar una sesión de prueba legítima de AliExpress con el operador presente. Revisar condiciones de uso, permisos y autorización de acceso antes de automatizar. Inspeccionar manualmente la interfaz y las respuestas de red ya recibidas por el navegador mediante DevTools, sin compartir secretos ni reproducir endpoints privados sin autorización. No sortear CAPTCHA, medidas anti-bot, firmas, limitaciones de acceso ni restricciones de frecuencia.

1. Capturar el estado visible del carrito: ID de anuncio/SKU si está disponible, vendedor, variante, cantidad, precio, destino, promociones, líneas seleccionadas y entrega.
2. Acceder a la vista de revisión del pedido sin confirmar ninguna compra. Registrar importes, etiquetas de cargos, descuentos y total.
3. Inspeccionar únicamente datos pertinentes disponibles durante esa navegación. Buscar evidencia de códigos aduaneros, identificadores de agrupación, declaraciones, almacén, envío, recargos o compensaciones. Los nombres de campos son desconocidos: documentar únicamente los encontrados.
4. Repetir comparaciones controladas. Si la plataforma no permite consultas autorizadas de cotización automática, usar selección manual de productos y lectura explícita de la revisión del pedido.
5. Repetir la misma configuración en el mismo contexto para detectar variaciones de precio, promociones o agrupaciones. Conservar fixtures anonimizados y registrar fecha, mercado, versión del adaptador y observaciones.
6. Comprobar acceso y cobertura de la API oficial de ofertas. La documentación pública de `aliexpress.affiliate.product.query` presenta categorías comerciales, precios y datos de producto/tienda; no se ha verificado acceso operativo, datos de SKU fiables para todos los anuncios ni códigos/grupos aduaneros. [S5]

### 3.1 bis. Investigación de fuentes externas

Para Amazon.es y al menos otro comercio candidato, identificar interfaces de búsqueda, catálogo y precios permitidas, requisitos de acceso, condiciones de afiliación, límites de almacenamiento, cobertura de variantes y posibilidad de consultar gastos finales. Validar primero una búsqueda manual por GTIN/EAN/MPN o referencia exacta; después contrastar el precio de la ficha con el de revisión de pedido, sin comprar. No dar por disponibles APIs ni permisos comerciales sin comprobarlos. No extraer información de forma sistemática sin autorización ni sortear protecciones. Registrar fuente, cobertura, fecha y método en `docs/discovery-marketplaces.md`. Si no hay API autorizada, ofrecer introducción de URL y captura manual/asistida de precio y total, dejando explícita la limitación de cobertura.

### 3.2. Matriz experimental mínima propuesta

| ID | Ensayo | Qué debe aislarse |
|---|---|---|
| E01 | Una unidad, después dos del mismo SKU | Cantidad frente a grupos |
| E02 | Dos variantes de un mismo anuncio | Variante y sus atributos |
| E03 | Mismo modelo, anuncios distintos, mismo vendedor | Efecto de anuncio/SKU |
| E04 | Mismo modelo, distintos vendedores | Efecto de vendedor y logística |
| E05 | Dos artículos diferentes de categoría comercial común | Categoría comercial frente a fiscal |
| E06 | Dos productos con clasificación diferente plausible | Control negativo; no dar el código por verificado |
| E07 | Oferta con envío desde UE vs. fuera de UE | Origen logístico, disponibilidad y total |
| E08 | Misma cesta con y sin promoción aplicable | Compensaciones y descuentos |
| E09 | Seleccionar/desseleccionar y repetir cotización A/B/A | Estabilidad, reversibilidad, contexto |
| E10 | Carrito cercano al límite de 150 EUR | Detección de régimen no soportado; sin compra |
| E11 | Mismo GTIN/MPN y variante en AliExpress y Amazon.es | Equivalencia real y precio final comparable |
| E12 | Mismo artículo en un tercer comercio candidato | Cobertura externa y límites de acceso |
| E13 | Compra mixta frente a cesta completa de AliExpress | Envíos por pedido, umbrales de envío gratuito, descuentos y recargos |
| E14 | Oferta externa de vendedor tercero con origen desconocido | Incertidumbre sobre importación y costes finales |
| E15 | Oferta condicionada a Prime, membresía o cupón | Elegibilidad real; no presumir descuentos ni suscripciones |

Empezar con tres familias sencillas (p. ej., placas electrónicas, accesorios textiles y cables), al menos tres ofertas por familia cuando sea posible. Registrar los ensayos que no sean reproducibles, no reemplazarlos por datos inventados.

### 3.3. Niveles de evidencia y decisión de continuidad

| Nivel | Evidencia disponible | Producto que se puede ofrecer |
|---|---|---|
| A | Código/grupo y pertenencia al envío identificados, semántica corroborada, vía de acceso autorizada | Optimización por grupos y total, con confirmación final |
| B | Desglose o total de checkout reproducible para combinaciones, sin identificador explícito | Optimización por coste observado, grupos desconocidos o inferidos claramente |
| C | Solo ofertas y precios visibles; no se puede obtener cotización conjunta fiable | Comparador asistido; sin promesas de ahorro arancelario |

**Gate G0:** entregar `docs/discovery.md` con matriz, capturas sanitizadas, esquemas de datos, mecanismos de acceso y limitaciones, y recomendar A/B/C. Si se alcanza C, no declarar completada la funcionalidad fiscal ni fabricar equivalencias de grupos. Se puede continuar con componentes genéricos y fixtures, dejando el modo fiscal bloqueado.

## 4. Experiencia de usuario

Flujo: abrir carrito → pulsar «Analizar carrito» en la extensión → revisar productos detectados → seleccionar restricciones → buscar/añadir alternativas → mostrar propuestas → verificar total → confirmar sustituciones → revisar carrito final en AliExpress y, si hay compras externas, abrir las ofertas o listas de compra correspondientes en cada tienda.

Panel lateral de Chrome (Side Panel), sin imitar la interfaz oficial de AliExpress:

- Resumen: productos seleccionados, total original, recargos observados (si disponibles), total propuesto, diferencia y estado de validación.
- Lista de líneas: imagen, modelo, variante, cantidad, vendedor, precio efectivo, entrega, alternativa recomendada y explicación.
- Restricciones: solo coincidencias exactas por defecto; vendedor/valoración mínimos si disponibles; fecha máxima de entrega opcional; bloquear líneas; incluir almacenes UE; ahorro mínimo configurable.
- Comparativa por plataforma: AliExpress original, AliExpress optimizado, Amazon.es, otros comercios y combinación multitienda; mostrar precio total de cada plan cuando sea comparable, cobertura de tiendas, vendedor, envío, impuestos, fecha de actualización, condiciones de devolución/garantía cuando estén disponibles y costes pendientes.
- Acciones: analizar, buscar alternativas dentro y fuera de AliExpress, comparar, verificar, abrir oferta, aplicar cambios confirmados en AliExpress, cancelar y restaurar cuando sea posible. En compras externas, ofrecer enlaces y listas por comercio; no confirmar pedidos ni eliminar originales automáticamente.
- Estados: sin permiso, carrito vacío, datos parciales, buscando, verificando, resultado estimado, resultado verificado en checkout, precio cambiado, operación parcial, error y modo asistido.

No mostrar un ahorro «verificado» a partir de un precio publicitario, una tarifa teórica o una captura antigua. Un total visto en checkout es una observación de una sesión/instante, no una garantía futura. Si se conoce el total pero no los grupos, mostrar «grupos desconocidos».

## 5. Arquitectura propuesta

### 5.1. Stack y principios

MVP local-first: TypeScript estricto, React, Vite, Chrome Manifest V3, Vitest y Playwright para fixtures/E2E. Usar un workspace npm/pnpm con lockfile. Evitar dependencias pesadas de IA y un servidor propio hasta confirmar viabilidad.

| Componente | Responsabilidad |
|---|---|
| Content script / adaptador DOM | Leer datos visibles, identificar líneas, interactuar con controles permitidos |
| Service worker MV3 | Mensajería tipada, permisos, coordinación y recuperación de trabajos |
| Side Panel | Interfaz, restricciones, revisión y consentimiento |
| Cart adapter | Normalizar estado y preparar operaciones sobre el carrito |
| Offer provider | Interfaz común multitienda, proveedores AliExpress, Amazon.es y otros; ofertas manuales o APIs autorizadas |
| Matching engine | Equivalencia de referencia, variante y características |
| Quote provider | Cotizaciones independientes por comercio/pedido, observadas o asistidas; adaptadores autorizados cuando existan |
| Duty/group model | Reglas versionadas, niveles de evidencia, hipótesis explícitas |
| Optimizer | Generar combinaciones y ordenarlas por coste final |
| Transaction planner | Plan, confirmación, aplicación, comprobación y recuperación |

Permisos mínimos iniciales: `activeTab`, `scripting`, `storage`, `sidePanel`. Acceso limitado a dominios de los comercios explícitamente soportados cuando sea necesario, preferentemente mediante permisos opcionales solicitados al activar cada integración. No exigir acceso a Amazon ni a otras tiendas para utilizar solo AliExpress. Comprobar compatibilidad de navegación entre orígenes y versión mínima de Chrome. No pedir `<all_urls>`, `cookies` ni `debugger` para el MVP. El permiso `activeTab` es temporal y no permite cualquier navegación o acceso a respuestas HTTP; usar DevTools manual en investigación. [S6–S8]

Persistir estado de tareas no sensible de forma explícita: el service worker puede suspenderse. Validar origen, esquema y contexto de mensajes. No cargar código remoto ejecutable, usar `eval` ni introducir secretos en el paquete MV3. [S8–S9]

### 5.2. Estructura sugerida del repositorio

```text
alicart-optimizer/
  apps/extension/
    manifest.json
    src/background/
    src/content/
    src/sidepanel/
    src/adapters/aliexpress/
    src/adapters/amazon/
    src/adapters/marketplaces/
    src/providers/
  packages/core/src/
    domain/
    matching/
    pricing/
    duties/
    optimizer/
    transactions/
  tests/fixtures/
  tests/e2e/
  docs/
    discovery.md
    discovery-marketplaces.md
    architecture.md
    decisions/
    privacy.md
    test-report.md
  .github/workflows/ci.yml
  README.md
  package.json
  pnpm-lock.yaml
```

### 5.3. Contratos mínimos propuestos (no son campos de AliExpress)

```ts
type Cents = number; // integer; currency EUR for MVP
type Evidence = 'explicit' | 'observed' | 'inferred' | 'unknown';
interface CartLine {
  lineId: string; productId: string; skuId?: string;
  sellerId?: string; title: string; variant: Record<string, string>;
  quantity: number; selected: boolean; url: string; locked: boolean;
  unitPriceCents?: Cents;
}
interface Offer {
  marketplaceId: string; // aliexpress, amazon-es, etc.
  gtin?: string; mpn?: string; brand?: string;
  productId: string; skuId?: string; sellerId?: string;
  url: string; title: string; variant: Record<string, string>;
  unitPriceCents?: Cents; availableQuantity?: number;
  shipFrom?: string; deliveryEstimate?: string; rating?: number;
  match: 'exact' | 'compatible' | 'uncertain' | 'rejected';
  retrievedAt: string; evidence: Evidence;
}
interface GroupEvidence {
  tariffCode?: string; groupId?: string; consignmentId?: string;
  evidence: Evidence; source: string; observedAt: string;
}
interface Quote {
  marketplaceId: string; orderGroupId: string;
  fingerprint: string; market: string; currency: 'EUR';
  totalCents: Cents; itemsCents?: Cents; shippingCents?: Cents;
  vatCents?: Cents; dutyCents?: Cents; handlingCents?: Cents;
  discountsCents?: Cents; otherCents?: Cents;
  groups?: GroupEvidence[]; breakdownComplete: boolean;
  status: 'estimated' | 'checkout-observed'; observedAt: string;
}
interface PurchasePlan {
  selections: { lineId: string; offer: Offer; quantity: number }[];
  quotes: Quote[];
  totalCents?: Cents; // absent if final total cannot be determined
  missingCosts: string[];
  status: 'estimated' | 'checkout-observed' | 'incomplete';
}
interface CartSnapshot {
  fingerprint: string; lines: CartLine[]; market: string;
  capturedAt: string; baseline?: Quote;
}
```

Los identificadores de anuncio y vendedor se deben acotar por plataforma; no asumir unicidad entre tiendas. Todos los importes en céntimos enteros; ausencia de dato no es cero. El contrato debe distinguir componentes ya incluidos en el total de cargos adicionales mediante metadatos en el adaptador de precios. El fingerprint debe incluir líneas/SKU/cantidades, selección, mercado, contexto promocional y logístico disponible, sin tokens ni identificadores personales innecesarios. No almacenar dirección postal, credenciales ni identificadores de sesión.

## 6. Motor de equivalencia de productos

Pipeline: extraer referencias/MPN/GTIN cuando existan → normalizar texto/unidades → buscar candidatos → comparar características obligatorias → comprobar variante seleccionada, cantidad por pack y stock → descartar incompatibilidades → ordenar.

Coincidencias exactas requieren evidencia suficiente del mismo modelo y atributos relevantes. Un título parecido o una fotografía igual no bastan. Los productos genéricos sin referencia inequívoca deben quedar como compatibles/inciertos y requerir selección manual. No sustituir una placa ESP32 por una ESP8266 como si fuesen el mismo producto. Comprobar dimensiones, tensión, conectores, color/talla, accesorios incluidos, estado, autenticidad cuando proceda y unidades del pack. Si falta un atributo crítico, no aceptar automáticamente.

MVP: reglas deterministas y similitud textual; imágenes/embeddings solo en una fase posterior si se justifica y hay permisos. Ofertas de la API pueden mostrar precios orientativos o incompletos; verificar la variante y la disponibilidad en el contexto de compra. Proveedor manual permite pegar URL o seleccionar oferta abierta por el usuario. Backend opcional para firmar llamadas oficiales sin exponer credenciales; no enviar carrito completo ni datos personales si solo se necesita una búsqueda textual.

### 6.1. Equivalencias entre marketplaces

Buscar por GTIN/EAN/UPC, marca y referencia de fabricante cuando estén disponibles, y por descripción normalizada cuando no lo estén. Los ASIN de Amazon y los identificadores de AliExpress son específicos de cada plataforma: no equivalen a una referencia universal. Verificar variante, número de unidades del pack, estado nuevo/usado/reacondicionado, accesorios, dimensiones y características críticas. Una oferta genérica aparentemente idéntica no debe presentarse como equivalencia exacta si faltan pruebas. No mostrar precios de otras variantes como si fueran los del producto elegido.

## 7. Optimización económica y agrupaciones

### 7.1. Modelo de objetivo

Sea `x[i,j]` la elección de una oferta j para la línea i. Debe elegirse exactamente una oferta por línea (incluida la original), respetando la cantidad y los bloqueos. La función objetivo principal es `min coste_final(cesta, contexto)`, con los grupos confirmados y el número de cambios como criterios secundarios de desempate. Mantener restricciones de entrega, vendedor, equivalencia y disponibilidad. Si el usuario desea expresamente priorizar el número de grupos, ofrecer ese modo por separado, mostrando el coste asociado y solo cuando el dato esté confirmado.

Cuando se disponga de una cotización completa, usar directamente `quote.totalCents`, no sumar aranceles/IVA otra vez. Si solo hay estimaciones y componentes independientes con semántica conocida, el modelo puede sumar productos, envío, impuestos, recargos y otros costes netos de descuentos, evitando dobles contabilizaciones. Los cupones pueden depender de la combinación y del vendedor; no asumir aditividad universal.

En nivel A, y solo para regímenes elegibles, se puede modelar un coste fijo por par `(envío aduanero, clasificación/grupo confirmado)` con variables binarias de activación. La tasa de tramitación se modela según las líneas de declaración aplicables; no suponer que coincide siempre con todos los grupos de arancel. Las tarifas legales no representan necesariamente el recargo repercutido al comprador. Aplicar filtros de vigencia y régimen. No agrupar por vendedor o Choice salvo evidencia empírica de la relación, y no convertir una inferencia en código aduanero.

En nivel B, tratar la función de cotización autorizada o asistida como caja negra. Una reducción del recargo conjunto es evidencia de un ahorro en ese contexto, no prueba de una clasificación común. Las promociones y las decisiones logísticas pueden afectar al resultado. No construir agrupaciones transitivas a partir de comparaciones por pares no corroboradas.

### 7.1 bis. Optimización multitienda

Extender el conjunto de candidatos de cada línea a todos los comercios habilitados. Para cada plan, dividir las líneas por comercio, vendedor o pedido cuando corresponda y obtener su coste completo de forma independiente. La función objetivo es la suma de los totales de todos los pedidos necesarios, no la suma de los precios publicitarios individuales. Considerar portes, mínimos de compra, envío gratuito, IVA, importación, descuentos, membresías realmente disponibles y otros cargos aplicables. No imputar una suscripción que el usuario no posee como descuento gratuito; si comprarla fuera necesario, mostrar su coste incremental explícitamente. No trasladar grupos aduaneros de AliExpress a Amazon u otros comercios ni presuponer que se consolidan entre plataformas.

Evaluar como mínimo cuatro escenarios cuando haya datos: cesta original, cesta solo AliExpress optimizada, cesta en una única tienda externa si cubre todos los artículos, y cesta mixta. Si una tienda solo cubre algunas líneas, conservar las restantes en el plan. Se permiten planes estimados claramente etiquetados, pero una oferta con cargos desconocidos no puede proclamarse como la más barata de forma verificada. Mostrar por separado los resultados observados y los incompletos; revalidar todos los pedidos de un plan antes de mostrar su ahorro como observado. No prometer precios bloqueados ni cobertura exhaustiva.

### 7.2. Algoritmo MVP

1. Conservar snapshot y cotización de referencia; fijar contexto.
2. Por línea, mantener original y hasta 3 alternativas válidas por comercio habilitado como límite inicial configurable; conservar diversidad de plataformas y evitar que una sola tienda monopolice los candidatos por precio publicitario.
3. Enumerar combinaciones pequeñas en memoria (sin efectuar solicitudes por cada combinación); para grandes cestas, usar beam search/greedy con mejoras locales y presupuesto acotado.
4. Si se conocen grupos y costes fiables, ordenar con ese modelo. En caso contrario ordenar candidatos con precio y envío observados, conservando diversidad de vendedores/orígenes sin asumir agrupación.
5. Solicitar cotización de las mejores combinaciones únicamente por un mecanismo autorizado y con interacción explícita cuando se requiera. Propuesta de límite para experimentos: 5 combinaciones por ejecución, ajustado a permisos y restricciones de la plataforma. En modo asistido pedir al usuario que verifique cada candidata.
6. Cachear temporalmente solo datos permitidos y vinculados al contexto; invalidar al cambiar selección, destino, promociones o SKU. Revalidar la cesta inicial y final. Descartar comparaciones si el contexto cambia sin control.
7. Devolver hasta cuatro propuestas cuando existan datos: menor coste global multitienda, mejor opción solo AliExpress, menos cambios y menos grupos confirmados (esta última solo si hay evidencia). Mostrar «mejor combinación evaluada», no «óptimo global» cuando el algoritmo sea heurístico o falten ofertas/cotizaciones.

Si el modelo resulta realmente aditivo con costes fijos conocidos, considerar programación entera/OR-Tools en una fase posterior. No es requisito del primer MVP.

### 7.3. Ejemplo sintético de validación

| Cesta ficticia | Productos | Recargos repercutidos | Total simplificado |
|---|---:|---:|---:|
| Original | 12,50 EUR | 25,00 EUR | 37,50 EUR |
| Alternativa | 13,60 EUR | 10,00 EUR | 23,60 EUR |

Ahorro: 13,90 EUR (37,1 %). Fixture que demuestra el objetivo matemático; no es una compra real ni prueba del cálculo de AliExpress. Se supone que los importes ya contienen cualquier otro componente aplicable y no existen diferencias de envío. Si una opción reduce grupos pero aumenta el coste total, la opción de menor coste debe ganar por defecto.

### 7.4. Fixture multitienda sintético

| Plan ficticio | Total AliExpress | Total Amazon.es | Total otro comercio | Total conjunto |
|---|---:|---:|---:|---:|
| Carrito original | 37,50 EUR | — | — | 37,50 EUR |
| Solo AliExpress optimizado | 23,60 EUR | — | — | 23,60 EUR |
| Cesta mixta | 11,50 EUR | 8,00 EUR | — | 19,50 EUR |

Los importes son datos ficticios que incluyen todos los costes de sus respectivos pedidos. El plan mixto ahorra 18,00 EUR frente al original y 4,10 EUR frente a la optimización interna. Añadir variantes del fixture donde los portes, mínimos, falta de stock o pérdida de cupones hagan que el plan mixto deje de ser ganador.

## 8. Aplicación de cambios y seguridad

- Modo lectura por defecto. Para alternativas externas, generar una lista de compra por comercio y enlaces directos a la variante cuando se disponga de ellos. Las operaciones de compra y pago quedan en manos del usuario. No eliminar productos de AliExpress por una recomendación externa sin confirmación separada y revalidación de disponibilidad; no automatizar carritos externos en el MVP. Mostrar diferencias exactas de SKU, cantidad y vendedor antes de cualquier modificación.
- Crear plan local de transacción y snapshot. Revalidar disponibilidad, variantes y estado de la cesta. Si cambió desde la autorización, detenerse y solicitar nueva confirmación.
- Solo utilizar controles de interfaz o interfaces autorizadas. Añadir y verificar sustituto antes de eliminar original cuando sea factible. No modificar líneas no seleccionadas/bloqueadas. No permitir operaciones paralelas sobre la misma cesta.
- Registrar cada operación con estado `pending/applied/verified/failed`; operaciones idempotentes en lo posible. Ante error detener, informar y ofrecer restauración asistida. La restauración puede no recuperar promociones/stock: no prometer reversibilidad completa.
- No pulsar botones de realizar pedido, pagar o confirmar compra. No almacenar ni acceder a datos de pago, contraseñas, cookies, tokens, direcciones completas ni cabeceras de autenticación. Si aparece CAPTCHA, detener y devolver control al usuario.
- En caso de falta de permiso para modificaciones automatizadas, ofrecer instrucciones de sustitución y enlaces normales a productos; no construir un automatismo alternativo que sortee restricciones.

## 9. Cumplimiento, privacidad y modelo comercial

AliExpress restringe la recopilación sistemática de contenido sin permiso escrito. [S10] Revisar condiciones regionales vigentes, condiciones de API, límites de uso, permisos de conservación y redistribución antes de publicar. La disponibilidad técnica de datos no equivale a autorización. La investigación manual no autoriza automáticamente una versión comercial. Aplicar la misma revisión individual a Amazon y a cada comercio externo: uso de catálogo, precios, imágenes, enlaces, APIs, conservación de datos y publicación. No reutilizar credenciales, sesiones ni permisos de un comercio en otro.

MVP local sin telemetría, sin cuenta y sin envío del carrito a terceros. Guardar configuraciones y snapshots mínimos con caducidad, ofrecer borrado de datos y documentar retención. Revisar RGPD y publicación en Chrome Web Store (finalidad única, transparencia, justificación de permisos, política de privacidad y tratamiento de datos). [S9, S11]

Monetización futura, no requisito del MVP: afiliación autorizada o suscripción por funciones adicionales. No insertar enlaces/cookies de afiliado silenciosamente. Chrome exige divulgación, beneficio directo y acción pertinente del usuario para cada inclusión. [S12] Mantener ranking independiente de comisión, verificar elegibilidad de afiliación y no asumir que todo ahorro da derecho a monetizar. No usar nombre/logo que sugiera afiliación oficial con AliExpress.

## 10. Reparto de trabajo para el orquestador

| Agente / paquete | Entregable | Depende de |
|---|---|---|
| A0 — investigación fiscal y plataforma | `discovery.md`, fixtures sanitizados, matriz A/B/C, revisión de permisos | Acceso de prueba legítimo |
| A1 — infraestructura extensión | Proyecto MV3 instalable, CI, tipos y mensajes | Contratos comunes |
| A2 — adaptadores carrito/checkout | Lectura, normalización, errores y cotizaciones observadas | A0 para selectores reales |
| A3 — catálogo y equivalencias | Proveedor manual + reglas de matching; proveedor oficial condicional | Contratos; acceso API para automatizar |
| A4 — optimizador | Motor puro, fixtures, búsqueda acotada, trazabilidad y pruebas | Contratos; A0 para modelo real |
| A5 — UX | Panel lateral, configuración, resultados y confirmación | A1; contratos |
| A6 — cambios en carrito | Plan, aplicación controlada y recuperación | A0, A2, A5; autorización |
| A7 — QA / seguridad | E2E local, pruebas de fallos, privacidad y revisión de lanzamiento | Integración progresiva |
| A8 — integraciones multitienda | `discovery-marketplaces.md`, adaptador Amazon.es, proveedor adicional, cotizaciones y enlaces externos | Contratos comunes; permisos por comercio; coordinación con A3/A4 |

A1, A3 (proveedor manual), A4 (fixtures), A5 y A8 (investigación y adaptadores manuales) pueden avanzar en paralelo a A0. La comparación externa no queda bloqueada por la falta de grupos aduaneros de AliExpress. A2 real, integración fiscal y A6 quedan sujetos al resultado de A0. Los agentes no deben editar contratos compartidos sin coordinarse. El orquestador debe resolver conflictos, consolidar pruebas y mantener un registro de decisiones (ADR). No introducir dependencias externas o backend sin necesidad documentada.

### Hitos y puertas de aceptación

| Hito | Resultado | Puerta |
|---|---|---|
| M0 | Evidencia experimental y revisión de acceso | G0: nivel A/B/C explícito |
| M1 | Extensión local instalable, lectura de cesta, demo con fixtures | Cesta normalizada y UI funcional |
| M2 | Comparación de ofertas equivalentes multitienda | AliExpress y Amazon.es funcionales al menos en modo asistido; otro proveedor propuesto, validado o bloqueo documentado; APIs opcionales verificadas |
| M3 | Motor de optimización integrado | Comparación interna y multitienda, costes por pedido, resultados etiquetados y cotejo de total real para A/B |
| M4 | Aplicación de cambios controlada | Confirmación, gestión de errores, no compra |
| M5 | Candidato a beta privada | Pruebas, permisos, condiciones y documentación revisados |
| M6 | Distribución pública (opcional) | Autorizaciones, privacidad y revisión de Chrome Web Store |

No declarar M3 fiscal completado en nivel C. No publicar ni automatizar operaciones sin autorización adecuada. No hay calendario comprometido; estimar tras M0 con el alcance realmente viable.

## 11. Pruebas y definición de terminado

Pruebas unitarias: importes en céntimos, campos ausentes vs cero, cantidades y packs, duplicados, variantes incompatibles, líneas bloqueadas, ahorro negativo, costes de envío, descuentos no aditivos, IVA incluido, régimen no soportado, grupos distintos por envío, grupos desconocidos, cambios de fecha y de contexto. Comparar el optimizador contra enumeración exhaustiva en fixtures pequeños; probar límites de búsqueda y desempates.

Pruebas de integración/E2E con páginas locales simuladas y fixtures sanitizados: lectura del carrito, errores de selector, SPA y contenido dinámico, suspensión del worker, mensajes inválidos, ofertas sin stock, cambio de precio, fallo al añadir/eliminar, operación interrumpida, restauración parcial y navegación fuera del dominio autorizado. No ejecutar pruebas automáticas de carga o compras contra producción.

Criterios propuestos (objetivos de desarrollo, no resultados medidos):

- AC01: reconocer todas las líneas y cantidades seleccionadas en fixtures soportados; conservar las no seleccionadas.
- AC02: rechazar todos los casos incompatibles de la batería de pruebas; ninguna sustitución incierta sin aprobación.
- AC03: el optimizador obtiene el mínimo conocido en todos los fixtures exhaustivos de prueba.
- AC04: cero diferencias de céntimos entre el total presentado como observado y el total de la misma cotización capturada; no etiquetar estimaciones como reales.
- AC05: al menos 10 comparaciones A/B manuales reproducibles o documentar por qué no pueden completarse; una discrepancia no resuelta impide afirmar agrupación verificada para ese caso.
- AC06: ninguna modificación sin confirmación, ninguna compra o pago en ninguna ruta de ejecución.
- AC07: los fallos parciales preservan el registro de cambios y ofrecen recuperación; no hay eliminaciones ajenas al plan.
- AC08: permisos mínimos justificados, sin secretos en logs, fixtures, repositorio o paquete; prueba de borrado local.
- AC09: `lint`, `typecheck`, pruebas unitarias, E2E de fixtures y build pasan en CI. Instalación descomprimida documentada y comprobada.
- AC10: si solo se alcanza nivel C, interfaz sin afirmaciones fiscales engañosas y documentación explícita de la funcionalidad pendiente.

- AC11: comparar al menos un producto de referencia idéntica entre AliExpress y Amazon.es, con prueba asistida real si se dispone de acceso permitido; documentar cobertura y limitaciones del proveedor adicional.
- AC12: el optimizador elige correctamente planes monotienda y multitienda en fixtures con envío gratuito condicionado, portes por pedido, descuentos, membresía, IVA y costes de importación. No computar un cargo desconocido como cero.
- AC13: mostrar enlaces y lista de compra por tienda, preservar cantidades/variantes y no modificar carritos externos ni iniciar pagos.
- AC14: informar de plataformas no consultadas y ofertas no comparables; no afirmar que un plan es el más barato del mercado sin cobertura suficiente.

## 12. Entregables finales exigidos

1. Repositorio TypeScript con código fuente, lockfile y configuración de desarrollo.
2. Extensión compilada en `dist/` y ZIP apto para pruebas de distribución, con Manifest V3.
3. README: instalación desde `chrome://extensions`, modo desarrollador, configuración, permisos, pruebas y limitaciones.
4. Informe de descubrimiento fiscal y multitienda, ADR de agrupaciones, documentación de arquitectura, modelos de datos, permisos por comercio y privacidad.
5. Fixtures sanitizados, resultados de pruebas, ejemplos etiquetados y evidencias del comportamiento real cuando exista acceso.
6. Lista de bugs/riesgos pendientes y matriz de requisitos cumplidos, parciales y bloqueados.
7. Demo del flujo completo sin pago, incluyendo comparación AliExpress/Amazon y un plan de compra multitienda; si faltan permisos/datos, demo asistida y descripción precisa de lo que no se ha validado.

Comandos propuestos para la CI y el README (implementar scripts correspondientes): `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`, `pnpm build`, `pnpm package`.

## 13. Riesgos principales

| Riesgo | Mitigación |
|---|---|
| No se exponen grupos aduaneros | Nivel B por total observado o nivel C asistido |
| No se permite consultar automáticamente checkout | Cotización iniciada manualmente; no sortear controles |
| Ofertas API incompletas/no accesibles | Proveedor manual, sin promesa de cobertura total |
| Cambios de interfaz y traducción | Adaptadores versionados, fixtures y errores visibles |
| Precios personalizados/promociones variables | Fingerprint, cotización final y caducidad |
| Equivalencia incorrecta de genéricos | Restricciones estrictas y validación humana |
| Cambios fiscales después de 2028 | Reglas versionadas y objetivo de coste total |
| Restricciones de uso/Chrome Web Store | Revisión previa, permisos mínimos, sin scraping masivo |
| API de Amazon u otro comercio no accesible | Proveedor asistido; documentar cobertura y autorización pendiente |
| Precio externo incompleto o condicionado | Cotización por pedido y etiquetado de importes pendientes |
| Costes de entrega duplicados al dividir compras | Optimización conjunta de todos los pedidos y verificación final |

## 14. Fuentes primarias consultadas

- **[S1] Reglamento (UE) 2026/382, especialmente art. 2:** https://eur-lex.europa.eu/eli/reg/2026/382/oj/eng
- **[S2] Consejo de la UE, aprobación de arancel por categoría, 11/02/2026:** https://www.consilium.europa.eu/es/press/press-releases/2026/02/11/council-gives-final-green-light-to-new-customs-duty-rules-for-small-parcels/
- **[S3] Comisión Europea, orientación sobre arancel temporal y PID:** https://taxation-customs.ec.europa.eu/news/guidance-and-legal-text-temporary-flat-fee-low-value-imports-which-will-apply-until-1-july-2028-2026-06-08_en
- **[S4] AEAT, envíos por valor de hasta 150 EUR:** https://sede.agenciatributaria.gob.es/Sede/aduanas/comercio-electronico-pipe-envios-particulares/compras-internet-envios-particulares/envios-valor-hasta-150-euros.html
- **[S5] Alibaba Developer, documentación de consulta de productos afiliados:** https://developer.alibaba.com/docs/api.htm?apiId=45803
- **[S6] Chrome, API Side Panel:** https://developer.chrome.com/docs/extensions/reference/api/sidePanel
- **[S7] Chrome, inyección mediante activeTab:** https://developer.chrome.com/docs/extensions/get-started/tutorial/scripts-activetab
- **[S8] Chrome, permisos y desarrollo de extensiones:** https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions ; https://developer.chrome.com/docs/extensions/develop
- **[S9] Chrome Web Store, requisitos MV3:** https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements
- **[S10] AliExpress, términos de uso:** https://terms.alicdn.com/legal-agreement/terms/platform_service/20220531142242826/20220531142242826.html
- **[S11] Chrome Web Store, políticas y privacidad:** https://developer.chrome.com/docs/webstore/program-policies/ ; https://developer.chrome.com/docs/webstore/cws-dashboard-privacy
- **[S12] Chrome Web Store, afiliación:** https://developer.chrome.com/docs/webstore/program-policies/affiliate-ads

## 15. Supuestos, decisiones y limitaciones del informe

La comparación con Amazon y otros comercios es un requisito añadido expresamente por el usuario. El nombre, mercado inicial, arquitectura local-first, límites de búsqueda, familias de ensayo, elección del proveedor adicional y criterios de aceptación son propuestas de diseño. Se han escogido para reducir complejidad y dependencia externa en el MVP.

No se ha inspeccionado un carrito autenticado de AliExpress, ni ejecutado la API de afiliados, ni realizado compras, ni confirmado acceso a datos aduaneros internos, ni probado selectores o automatizaciones reales. No se ha auditado la totalidad del mercado de competidores. Por tanto, la viabilidad de optimizar grupos reales y modificar automáticamente el carrito permanece sin verificar. La parte normativa está contrastada con fuentes oficiales; el resto es especificación propuesta y debe validarse en la ejecución. No constituye asesoramiento fiscal o jurídico. En esta revisión 1.1 no se han comprobado de nuevo las fuentes normativas anteriores, ni se ha verificado la disponibilidad de APIs, permisos o cotizaciones de Amazon.es u otros comercios; son tareas explícitas de A8.

**Orden inicial para el orquestador:** ejecutar A0 y A8 y producir los informes de evidencia fiscal y multitienda; en paralelo iniciar el esqueleto local y las pruebas sintéticas. Tras G0 elegir el modo fiscal viable y continuar con el resto de hitos. Si no hay acceso legítimo, entregar una versión asistida funcional y declarar el bloqueo sin inventar resultados.
