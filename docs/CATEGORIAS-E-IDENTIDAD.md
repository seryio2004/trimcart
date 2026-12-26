# TrimCart: un mismo producto, distintas categorías
**26 de diciembre de 2026 · Nota técnica y plan de validación**

## 1. Qué interesa realmente
Encontrar el mismo SKU u otro artículo realmente equivalente, con menor coste total. La etiqueta de una tienda no acredita identidad ni cambia por sí sola el arancel.

| Concepto | Qué significa | Cómo usarlo |
|---|---|---|
| Categoría comercial | Árbol del catálogo del vendedor (p. ej. Electrónica, Robótica, Sensores). | Pista de búsqueda; un modelo puede aparecer en varias ramas. |
| Identidad comercial | GTIN/EAN válido, marca y referencia MPN; variantes, pack, estado. | Determinar si se puede comparar la misma unidad de compra. |
| Clasificación aduanera | HS (SA, 6 dígitos), NC (8 dígitos), TARIC y medidas aplicables. | Solo evidencia oficial o documental, atendiendo a las características reales. |
| Grupo de declaración/envío | Mercancía y agrupación realmente declaradas para ese envío. | No inferir del vendedor, del PID, de una etiqueta ni de una entrega consolidada. |
| Coste comparable | Precio, transporte e importes fiscales/gestión no incluidos todavía, menos descuentos realmente acreditados. | Comparar totales bajo el mismo contexto, sin sumar IVA ni cargos dos veces. |

GS1 explica que el GTIN identifica el artículo comercial, no tiene por qué codificar su clase. La Comisión Europea define las clasificaciones [HS](https://taxation-customs.ec.europa.eu/customs/common-customs-tariff-cct/tariff-classification-goods/harmonized-system_en) y [NC/TARIC](https://taxation-customs.ec.europa.eu/customs/common-customs-tariff-cct/tariff-classification-goods_en?prefLang=es); para consultar normativa de clasificación está [CLASS](https://taxation-customs.ec.europa.eu/online-services/online-services-and-databases-customs/classification-information-system-class_en), no el árbol de AliExpress. [GS1: qué es GTIN](https://support.gs1.org/support/solutions/articles/43000734404-what-is-the-global-trade-item-number-gtin-).

**Qué está demostrado al 100 % y qué no.** La [documentación oficial de eBay, CategoryID](https://www.developer.ebay.com/api-docs/user-guides/static/trading-user-guide/category-id.html) permite asignar una categoría primaria y una secundaria al mismo anuncio en el mismo marketplace, publicándolo simultáneamente en ambas. Es prueba directa de que la multiplicidad de categorías comerciales existe. Las fichas de diferentes tiendas que se citan abajo son evidencia de taxonomías de comercio distintas para la misma referencia; no acreditan cómo AliExpress clasifica ese SKU internamente. La API de AliExpress documenta niveles de categoría comercial, no demuestra por sí sola el mismo fenómeno de eBay para un anuncio concreto de AliExpress ni que afecte al arancel. Falta observar y registrar dos ofertas realmente equivalentes de AliExpress con etiquetas/IDs de categoría comercial distintos y, por separado, evidencia de la clasificación fiscal y sus totales estables.

## 2. Ejemplos reales y trampas
- Samsung 990 EVO Plus 1 TB, MZ-V9S1T0BW: la [ficha de DMS](https://dmssistemas.com/tienda/p/iaidso0827/) lo trata como SSD; [PcComponentes](https://www.pccomponentes.com/disco-duro-samsung-990-evo-plus-1tb-disco-ssd-7150mb-s-nvme-pcie-4-0-nvme-2-0-nand) lo sitúa en discos duros Samsung. Misma referencia comercial pese a distinto texto de categoría. No demuestra una clasificación aduanera diferente. La variante de 2 TB no es equivalente.
- Logitech G502 Hero 910-005471: aparece entre ratones/teclados en [DMS](https://dmssistemas.com/tienda/p/ftrrca0651/) y como ratón gaming en [PcComponentes](https://www.pccomponentes.com/logitech-g502-hero-raton-gaming-25600dpi), incluso con vendedor externo a la plataforma. Verificar condición, modelo y portes.
- Brother HL-L2445DW: el 26/12 el proveedor real de AliExpress devolvió fichas de [polvo](https://es.aliexpress.com/item/1005013256704821.html), [chips de tóner](https://es.aliexpress.com/item/1005010756428282.html) y [recarga](https://es.aliexpress.com/item/1005013654587424.html). Incluyen referencias de impresoras en el título, pero no son una impresora equivalente. No deben ganar por precio.

Un anuncio con varias opciones puede anunciar el precio de la opción más barata (pieza suelta, kit, recambio, etc.). No comparar un precio de "desde" con un SKU concreto sin confirmar cuál se vende. Un pack de 5 no es una unidad, ni un reacondicionado un producto nuevo. La categoría no corrige estas diferencias.

## 3. Hipótesis fiscal y datos anteriores
El [Reglamento (UE) 2026/382, art. 2](https://eur-lex.europa.eu/eli/reg/2026/382/oj/eng) establece un derecho temporal de 3 € para los artículos de envíos de escaso valor elegibles, entre el 1/7/2026 y 1/7/2028; hay requisitos de régimen y valor intrínseco. La [AEAT, compras hasta 150 €](https://sede.agenciatributaria.gob.es/Sede/aduanas/comercio-electronico-pipe-envios-particulares/compras-internet-envios-particulares/envios-valor-hasta-150-euros.html) explica su aplicación desde julio de 2026 y una tasa adicional de 2 € por categoría desde noviembre de 2026. Si la mercancía ya está en la UE al pedirla, no se genera ese arancel de importación en la compra. Un dominio .es, mostrar EUR o prometer una entrega rápida no demuestra el origen real del envío. Condiciones comerciales, IVA y cargos ya incluidos afectan al total abonado por el comprador.

Los ensayos del 14/12 están registrados en [discovery.md, §8](https://github.com/seryio2004/trimcart/blob/main/docs/discovery.md#8-primer-ensayo-empírico-real-en-checkout-esaliexpresscom-2026-12-14); estas cifras fueron documentadas por el proyecto y **no se volvieron a medir aquí**.

| Caso histórico | Gastos de importación mostrados | Total |
|---|---:|---:|
| Un BME280 (T1) | 6,04 € | 9,22 € |
| Dos del mismo anuncio (T2) | 6,04 € | 10,41 € |
| Dos BME280 repartidos entre anuncios/vendedores (T3), porte combinado idéntico | 12,09 € | 16,71 € |
| Tres artículos (T5: dos chips de un vendedor y un artículo Choice) | 12,11 € | 32,45 € |

T2 frente a T3 difiere **6,30 € de total**, de los cuales 6,05 € son gastos de importación y 0,25 € precio de productos; el porte era 1,99 € en ambos casos. La hipótesis de 6,04–6,05 € por concepto agrupado en esa revisión es útil. No es una regla universal ni prueba de un código HS, una categoría fiscal diferente, un grupo aduanero concreto o un determinado tratamiento del IVA. T5 muestra dos importes agregados para tres productos, no qué pares se agruparon ni por qué. La plataforma puede cambiar logística, descuentos, condiciones y repercusión de costes. Cambiar o solicitar una descripción aduanera falsa no es una estrategia válida.

El código está deliberadamente en **nivel fiscal C**. El módulo de deberes admite información de grupo solo con evidencia corroborada; no aplica el cálculo de forma automática. La [API oficial del catálogo](https://developer.alibaba.com/docs/api.htm?apiId=45803) documenta categorías comerciales y precios, no acredita clasificación aduanera, grupo o total final.

## 4. Protocolo para comprobar el mismo producto en distintas categorías
Sin realizar compras, y solo con acceso autorizado.
1. Elegir un producto nuevo, unidad y modelo exactos, con marca/GTIN/MPN, fotos o ficha de fabricante y atributos críticos. Registrar el ID de anuncio y vendedor y la ruta comercial original de dos o tres anuncios equivalentes (no alterarla).
2. Confirmar destino peninsular, origen real declarado, moneda, unidades/pack, todos los conceptos de precio y descuentos, y disponibilidad. Si faltan gastos, etiquetar **pendiente**. La consulta en esta fase puede ser manual o mediante API autorizada; no sortear verificaciones.
3. En una revisión asistida futura, comparar A (dos unidades de un anuncio) / B (dos de anuncios distintos) / A de nuevo. Mantener todos los factores constantes. Registrar cada total y desglose mostrado con hora, promociones y evidencia disponible de clasificación/grupo; no enviar pedidos ni pulsar pagar. No conservar información personal, cookies ni credenciales.
4. Si cambia A entre ambas mediciones, declarar inestable. Si se desconoce el grupo fiscal, no atribuir la diferencia de costes a una clasificación. Con el total explícito y contexto estable, TrimCart puede comparar la cotización observada sin inventar el HS.
5. Conservar controles negativos: modelos vecinos, accesorios, packs distintos, productos iguales con distinta logística, dos artículos con misma etiqueta comercial pero funciones diferentes.

La mejora válida es elegir ofertas equivalentes legalmente ofrecidas, comparar almacén/origen y consolidación observada cuando proceda, comprobar costes y dejar que el comprador decida. Nunca recomendar reclasificar mercancía o escoger descripciones incorrectas para eludir tasas.

## 5. Iteración técnica incluida
El comparador no usa categoría comercial para identidad ni fiscalidad. Antes, `voltaje=5 V` contra `voltage=5000 mV` producía una incertidumbre evitable; y una ficha con `Voltage=3 V;voltage=5 V` podía sobreescribir un valor y parecer exacta. Las dos regresiones fallaron antes del cambio. Ahora admite un conjunto acotado de alias explícitos ES/EN (voltaje/voltage, color/colour, longitud/length, ancho/width, altura/height). Compara valores normalizados con unidades; no traduce categorías ni asume equivalencia de variantes ambiguas. Conflictos en atributos no se consideran exactos; el formulario avisa si aparecen variantes contradictorias. Las diferencias de MPN, marca, GTIN, pack/estado o valor de atributo crítico se siguen rechazando.

Se añadieron controles de categoría distinta con idéntica referencia y categoría igual con referencia diferente. No se han creado clasificaciones fiscales automáticas; quedan pendientes la matriz real y la validación del checkout.

**Verificación:** instalación limpia en rama basada en el PR #2; lint, tipos, 185 pruebas unitarias/integración, build/package y 8/8 E2E ejecutables en Chromium Headless. La prueba de perfil MV3 completo se delega al CI del PR. No hubo compras, nuevos ensayos de checkout ni cambios en el servidor.

## 6. Segunda búsqueda: evidencia específica de AliExpress (26/12/2026)

**Resultado provisional, no demostración fiscal.** PriceArchive conserva dos anuncios de AliExpress con el mismo título de módulo BME280 5 V / 3,3 V I²C/SPI, que constan en distintas ramas comerciales:

| ID de anuncio | Categoría comercial registrada por el archivo | Última comprobación del archivo | Evidencia fiscal |
|---|---|---|---|
| [1005007046158154](https://www.pricearchive.org/aliexpress.com/item/1005007046158154) | Electronic Components & Supplies / Active Components | 26/12/2026 | No disponible |
| [1005001827244148](https://www.pricearchive.org/aliexpress.com/item/1005001827244148) | Tools / Measurement & Analysis Instruments | 29/11/2026 | No disponible |

Son fichas de un archivo independiente, no una captura directa y simultánea del checkout de AliExpress. Igual título no garantiza mismo módulo, vendedor, variante, origen ni cantidad. El archivo explica que, cuando existen versiones a distintos precios, recoge el precio de la versión más barata. No se usan dichos precios para calcular ahorro ni se da por hecho que ambos anuncios sigan activos. La ficha histórica mezcla BME280 y BMP280 en el título: deben verificarse las variantes antes de comparar. La consulta directa de la ficha histórica fue rechazada por AliExpress (HTTP 403); no se completó el checkout.

La [API de afiliación de AliExpress](https://developer.alibaba.com/docs/api.htm?apiId=45803) documenta product_id, shop_id, first_level_category_id y second_level_category_id y precios por destino, pero el esquema público no ofrece HS/NC/TARIC ni desglose de importación por variante. Puede corroborar etiquetas comerciales si devuelve ambos IDs, no acreditar el tratamiento fiscal por sí sola. La [AEAT, novedades del comercio electrónico](https://sede.agenciatributaria.gob.es/Sede/en_gb/aduanas/novedades/2026/abril/30/novedades-comercio-electronico-1-julio.html) explica que artículos con clasificación, descripción y, cuando corresponda, origen comunes pueden agruparse en una línea declarada. Por tanto dos líneas cobradas no implican necesariamente dos códigos diferentes. La guía de la [Comisión Europea de octubre de 2026](https://taxation-customs.ec.europa.eu/document/download/053e5b4e-f0be-4f20-9a23-3e3b659a6676_en?filename=Guidance_5_October_2026.pdf) contempla el arancel temporal de 3 € y la tasa de tramitación de 2 € por línea; 6,05 € es aritméticamente compatible con (3 + 2) × 1,21, sin que eso identifique los códigos ni establezca el régimen concreto del ensayo T2/T3.

**Siguiente control:** comparar el mismo SKU exacto A (una unidad), B (una unidad) y A de nuevo, sin pagar; después, AA (dos unidades de A) y AB (una de cada) en el mismo contexto permitido de observación. Si vendedor/origen, promoción, transporte, agrupación declarada o variante difieren, registrarlos como confusores. Conservar capturas del importe de cada concepto sin datos personales. Solo una clasificación fiscal/código declarado corroborado en documentación legítima de cada oferta puede afirmar que los dos grupos de impuestos son distintos; una diferencia de importe estable solo acredita dos cotizaciones. No se recomienda alterar declaraciones, categorías o códigos ni comprar para realizar el ensayo.
