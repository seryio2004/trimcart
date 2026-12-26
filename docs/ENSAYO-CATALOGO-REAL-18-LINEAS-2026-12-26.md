# TrimCart — cobertura real del catálogo y flujo agente + extensión (26/12/2026)

**Resultado principal:** se ha ejecutado TrimCart contra la API oficial de afiliación de AliExpress con 18 anuncios públicos reales como entradas. Encontró tres candidatos de catálogo sin ofertas aportadas, pero **ninguna alternativa equivalente y con coste final acreditado**. No se demostró ahorro automático. Este ensayo comprueba la búsqueda y el filtro conservador; no es una simulación ni una cesta de compra cotizada.

## 1. Condiciones de ejecución

- 26/12/2026 a las 15:01:17 UTC; código de producción verificado del checkout del operador en `a885b8b`. España peninsular, EUR, `demo:false`, coincidencia exacta y solo proveedor AliExpress habilitado.
- 18 referencias de fichas públicas ya observadas, no selecciones de una nueva cesta. Cantidad de consulta: 1 por línea. En R1 se conservó como variante objetivo BME280 3,3 V del ensayo anterior; no se verificó la variante/pack de las demás en una ficha ni se introdujeron precios de origen, stock o portes no acreditados.
- Llamada a `analyze` de `apps/api/src/comparison.ts` con `AliCatalog` y la configuración autorizada del operador. Es la función que usa el endpoint del panel y el MCP. No se probó la extensión dentro de una sesión real en esta ejecución; el puerto local previsto para el puente no respondió como API de TrimCart y no se cambió ningún servicio.
- Ninguna `customOffer`, ninguna oferta del catálogo sintético; no se invocaron eBay, Amazon ni PcComponentes. No se abrió cesta ni checkout ni se realizó pedido. Los importes de catálogo no son precios de una variante seleccionada.

## 2. Matriz de entrada y cobertura

| ID | Ficha pública de origen | Referencia anunciada, no identidad certificada | Resultado |
| --- | --- | --- | --- |
| R1 | [1005008728942141](https://es.aliexpress.com/item/1005008728942141.html) | BME280/BMP280 · variante de referencia BME280 3,3 V | Consultada OK · 3 candidatos |
| R2 | [1005005708510866](https://es.aliexpress.com/item/1005005708510866.html) | LED 3–5 mm, pack anunciado 100 | Consultada · error |
| R3 | [1005012499001058](https://es.aliexpress.com/item/1005012499001058.html) | Sintetizador M-VAVE FM-1 | No consultada · pausa |
| R4 | [1005009033110595](https://es.aliexpress.com/item/1005009033110595.html) | Placa Javino ESP32-S3 (N8R2/N16R8) | No consultada · pausa |
| R5 | [1005005400130647](https://es.aliexpress.com/item/1005005400130647.html) | Radar LD2410C | No consultada · pausa |
| R6 | [1005003161558340](https://es.aliexpress.com/item/1005003161558340.html) | Potenciómetro 3 pines | No consultada · pausa |
| R7 | [1005012677008972](https://es.aliexpress.com/item/1005012677008972.html) | OLED SSD1322 3,12 pulgadas | No consultada · pausa |
| R8 | [1005007714306585](https://es.aliexpress.com/item/1005007714306585.html) | Resistencias película metálica | No consultada · pausa |
| R9 | [1005010806533215](https://es.aliexpress.com/item/1005010806533215.html) | Protoboard 432 agujeros | No consultada · pausa |
| R10 | [1005005127057518](https://es.aliexpress.com/item/1005005127057518.html) | Módulo ToF VL53L0X | No consultada · pausa |
| R11 | [1005008194967488](https://es.aliexpress.com/item/1005008194967488.html) | Cable PCB 24 AWG, pack anunciado 120 | No consultada · pausa |
| R12 | [1005006132178072](https://es.aliexpress.com/item/1005006132178072.html) | Sensor IR GP2Y0A21YK0F | No consultada · pausa |
| R13 | [1005008831035935](https://es.aliexpress.com/item/1005008831035935.html) | Teclado de membrana 4×4 | No consultada · pausa |
| R14 | [1005005343485818](https://es.aliexpress.com/item/1005005343485818.html) | Sensores de gas MQ | No consultada · pausa |
| R15 | [1005007015407514](https://es.aliexpress.com/item/1005007015407514.html) | MAX30102 | No consultada · pausa |
| R16 | [1005004774840078](https://es.aliexpress.com/item/1005004774840078.html) | Termistor NTC 10K | No consultada · pausa |
| R17 | [1005008750168723](https://es.aliexpress.com/item/1005008750168723.html) | Sensores proximidad inductivos LJ12A3/NJK | No consultada · pausa |
| R18 | [1005007409274326](https://es.aliexpress.com/item/1005007409274326.html) | Módulo corriente AEAK 5 A | No consultada · pausa |

**Resultado de una sola ejecución:** 2 consultas efectivas de un máximo de 5, una exitosa y otra con error; 16 líneas no consultadas debido a la pausa. No equivalen a 16 búsquedas sin resultados. La etiqueta de respuesta fue `AliExpress API · catálogo · MANUAL`: el componente MANUAL se añade al modo real aunque no haya ofertas aportadas; en este caso se verificó que las tres ofertas procedían de la API. Cobertura AliExpress incompleta, otras tiendas no consultadas.

| Candidato encontrado automáticamente para R1 | Mínimo de catálogo EUR | Resultado del motor |
| --- | ---: | --- |
| [1005008754365359](https://es.aliexpress.com/item/1005008754365359.html) | 0,34 € | Incierto: SKU, pack y estado sin confirmar |
| [1005012641464863](https://es.aliexpress.com/item/1005012641464863.html) | 0,37 € | Incierto: SKU, pack y estado sin confirmar |
| [1005013043359073](https://es.aliexpress.com/item/1005013043359073.html) | 2,24 € | Incierto: SKU, pack y estado sin confirmar |

Todos anuncian BME280/BMP280 y varias tensiones, sin identificar el seleccionado en este resultado. El motor evaluó un plan, sin sustituciones, con los dos totales pendientes y sin ahorro calculable. No se tomaron los importes mínimos como coste del BME280 objetivo ni se confundió un recambio con el producto que se buscaba. Un candidato real de catálogo no equivale a una alternativa comprobada.

### 2.1 Diagnóstico y detalle de catálogo

En la siguiente comprobación de R2, realizada después de transcurrir la pausa de 60 s, se registró únicamente HTTP 200, código de negocio 405 y correspondencia exacta del mensaje con «The result is empty». La respuesta no demuestra inexistencia de ese producto en el marketplace. La [referencia oficial de product.query](https://developer.alibaba.com/docs/api.htm?apiId=45803) documenta campos de estado y ejemplos de éxito, pero no define esa semántica 405. Se conserva la protección; no se equipara a búsqueda exhaustiva ni se ignora la pausa.

Se consultó también el [método oficial productdetail.get](https://developer.alibaba.com/docs/api.htm?apiId=48595) para los tres IDs que devolvió el motor, en lote y con el contexto ES/EUR: una primera respuesta HTTP 200 no se interpretó en el esquema esperado por el lector de diagnóstico; en una segunda lectura normalizada y tras la pausa se observaron HTTP 200, código de negocio 200 y tres filas, con los mismos mínimos 0,34 €, 0,37 € y 2,24 €. De la lista de campos comprobada solo aparecieron `sku_id`, `tax_rate`, `target_sale_price`, moneda y `shop_id`. No aparecieron atributos de variante seleccionada, cantidad disponible, pack, condición, marca/MPN/GTIN, flete ni origen. Un SKU del proveedor sin los atributos/variante y condiciones del pedido no valida equivalencia; el tipo fiscal tampoco prueba HS. Ninguno habilitó un ahorro comparado.

Total: 5 solicitudes oficiales (2 del análisis, 1 réplica del fallo ya transcurrida la pausa, 2 lotes de detalle). No se repitieron búsquedas durante el enfriamiento, no se emplearon métodos de compra, ni se guardaron credenciales, firmados o cuerpos de respuesta completos.

Una única visita ordinaria desde el navegador en la nube a la primera ficha candidata devolvió HTTP 403 («Site Unavailable»). No se acreditó un CAPTCHA ni la causa del rechazo. No se reintentó ni se usaron rutas alternativas. Por tanto no se pudieron verificar allí las variantes/stock ni pasar a checkout. La sesión del navegador del operador no se utilizó en este ensayo.

## 3. Reproducción del análisis

Ejecutar desde una copia de la revisión indicada con dependencias instaladas y **solo credenciales propias autorizadas ya configuradas**. El siguiente comando usa el adaptador y el motor de producción, no cambia el archivo de claves ni inicia servicios. Incluye los títulos usados para consultar (algunos abreviados), no supuestos de precio/portes finales. No repetir automáticamente ante bloqueo; respetar límites y contexto. La disponibilidad de anuncios y las respuestas pueden haber cambiado.

```bash
node --import tsx --input-type=module <<'TRIMCART_EOF'
import { AliCatalog, loadAliEnv } from './apps/api/src/aliexpress.ts';
import { analyze } from './apps/api/src/comparison.ts';

const refs = [
  ["1005008728942141", "1 Uds GY-BME280-3.3 GY-BMP280-3.3 5V Módulo Sensor de presión atmosférica de alta precisión BME280 para Arduino", {"sku": "BME280-3.3v"}],
  ["1005005708510866", "100 unids/lote 3mm 5mm F3 F5 LED redondo Ultra brillante blanco verde amarillo azul blanco rojo diodo emisor de luz para Kit Diy", {}],
  ["1005012499001058", "Sintetizador M-VAVE (SK15) FM-1, Fuente de Sonido Portátil, 128 Presets, Altavoz Integrado, Funciona con Batería", {}],
  ["1005009033110595", "Placa de desarrollo Javino ESP32-S3, módulo Wifi 2,4G para Arduino ESP IDF ESP32-S3WROOM1 N8R2 N16R8 44 pines tipo C 8M PSRAM ESP32 S3", {}],
  ["1005005400130647", "Sensor de presencia humana LD2410C de 24GHz, módulo de inducción de Radar de onda FMCW, sensores de detección de latido del corazón corporal de alta precisión", {}],
  ["1005003161558340", "Potenciómetro de resistencia para Arduino, potenciómetro rotativo cónico lineal con tapa, 1K, 2K, 5K, 10K, 20K, 50K, 100K, 500K Ohm, 3 pines, 5 unidades por lote", {}],
  ["1005012677008972", "Módulo de Pantalla LCD OLED de 3.12 Pulgadas, 7 Pines, Controlador SSD1322, Pantalla de Puerto Serie 256*64 SPI", {}],
  ["1005007714306585", "Juego de resistencias de película metálica, Kit de componentes electrónicos de resistencia de 1/4W, 300/600 piezas 1%", {}],
  ["1005010806533215", "Kit de prototipo de placa PCB, placa de circuito Protoboard, placas de pruebas de 432 agujeros, placa de pruebas de circuito impreso Universal, 10 Uds.", {}],
  ["1005005127057518", "Sensor de rango láser VL53L0X, módulo de distancia láser de tiempo de vuelo (ToF), GY-VL53L0XV2, I2C, IIC, 3,3 V/5V para Arduino", {}],
  ["1005008194967488", "120 unids/set 24AWG placa de pruebas chapada en estaño Cable de soldadura PCB 24AWG 8cm Cable de puente", {}],
  ["1005006132178072", "Sensor de proximidad infrarrojo, distancia analógica IR, VE713 P, GP2Y0A21YK0F", {}],
  ["1005008831035935", "16 teclas 4 x 4 teclado con interruptor de membrana 4x4 4*4 teclado Matrix Matrix", {}],
  ["1005005343485818", "Módulo de Sensor de Gas Licuado de humo y metano para Arduino, MQ-2 MQ-3 MQ-4 MQ-5 MQ-6 MQ-7 MQ-8 MQ-9", {}],
  ["1005007015407514", "MAX30102 Módulo de Sensor de frecuencia cardíaca, detección Puls para Arduino STM32", {}],
  ["1005004774840078", "Sensor de temperatura del Termistor NTC, cable de sonda impermeable 10K 1% 3950 W1209 W1401", {}],
  ["1005008750168723", "Nuevo Sensor de proximidad inductivo LJ12A3-4-Z/BX LJ12A3-4-Z/BY NJK-5002C interruptor de detección NPN DC 6-36V", {}],
  ["1005007409274326", "Sensor de detección de corriente AEAK 5A Módulo de detección de protección contra sobrecorriente/cortocircuito de CA", {}]
];

loadAliEnv();
const ali = new AliCatalog();
if (!ali.enabled) {
  console.error('Catálogo no configurado; no se realiza ninguna búsqueda.');
  process.exitCode = 1;
} else {
  const lines = refs.map(([productId, title, variant], i) => ({
    lineId: 'R' + (i + 1), marketplaceId: 'aliexpress',
    productId, title, variant, quantity: 1, selected: true, locked: false,
    url: 'https://es.aliexpress.com/item/' + productId + '.html',
  }));
  const out = await analyze({
    demo: false, snapshot: { market: 'ES-peninsula', lines },
    constraints: { enabledMarketplaces: ['aliexpress'], exactMatchesOnly: true },
  }, undefined, ali);
  console.log(JSON.stringify({
    date: new Date().toISOString(), inputLines: lines.length, manualOffers: 0,
    label: out.label, coverage: out.result.original.coverage,
    originalTotal: out.result.original.totalCents ?? null,
    proposedTotal: out.result.plans[0]?.totalCents ?? null,
    plans: out.result.evaluated,
    lines: lines.map(l => ({
      lineId: l.lineId, productId: l.productId, status: out.aliQueries[l.lineId],
      offers: (out.offersByLine[l.lineId] ?? []).map(o => ({
        productId: o.productId, title: o.title,
        catalogPriceCents: o.unitPriceCents ?? null,
        match: o.match, reasons: o.matchReasons, source: o.source,
        publicUrl: 'https://es.aliexpress.com/item/' + o.productId + '.html',
      })),
    })),
  }, null, 2));
}
TRIMCART_EOF
```

## 4. Qué falta para la prueba de ahorro asistida por agente

**Arquitectura de producto: agente de IA + extensión + MCP/core determinista.** La extensión captura el carrito visible tras un gesto y presenta datos/alternativas; las APIs autorizadas aportan anuncios candidatos; un agente con navegador y permiso puede inspeccionar los candidatos para recuperar datos de identidad, cantidad por pack, estado, variante seleccionada, stock, precio y portes. Si el navegador no tiene acceso o esos datos no aparecen, hay que abstenerse de completar la ficha; nunca sortear verificaciones.

En la versión auditada ya existen `get_optimized_cart` (último resultado del panel, 5 min), `analyze_cart` (lista aportada al MCP y candidatos de catálogo), `compare_product`, `optimize_with_custom_offers` (datos verificados aportados, no búsqueda) y `assist_aliexpress` (comparación A/B/A de totales observados y contexto confirmado). El agente puede coordinarlos con una lectura legítima, o el operador puede revisar una ficha de catálogo en el panel. Hoy no existe un traspaso automático de la evidencia de navegador al MCP o de la propuesta del MCP al carrito/panel; el MCP tampoco navega por sí solo ni comprueba el stock privado. Las confirmaciones de oferta se procesan como MANUAL incluso si el anuncio procede de la API.

**Hoja de ruta propuesta durante la prueba del 26/12 (estado inicial):**

1. Exponer temporalmente al agente la cesta capturada y los candidatos/estado de búsqueda por línea, con ID de anuncio, fuente, hora y versión, sin datos personales. Conservar durante la confianza limitada del análisis la procedencia catálogo→ficha y no confundir candidatos omitidos por presupuesto, pausa o error.
2. Registrar evidencia explícita de la ficha sobre marca/MPN o GTIN, variante/pack, estado, disponibilidad, cantidad y precio. La lectura del agente debe referirse al PID candidato encontrado por el motor; no recomponer campos ausentes ni llamar a endpoints que no están autorizados. Añadir búsqueda por tandas con acción del operador y límites vigentes solo cuando haya evidencia y candidatos que lo justifiquen.
3. Comparar únicamente identidades equivalentes confirmadas y costes coherentes. Para una cesta real de 15–20 partidas (o una cesta genuina de tamaño comparable), revisar originales A, alternativa B y A de nuevo, mismas variantes/cantidades/destino y contexto controlado; leer subtotal, portes, descuentos, importación estimada y total en la UI; nunca pedir/pagar. Si la alternativa no conserva el artículo o faltan cargos, dejarla pendiente.
4. Prueba de aceptación positiva: al menos una sustitución descubierta por TrimCart, verificada con evidencia de catálogo/ficha/checkout y un total cotizado menor para toda la cesta en el mismo contexto, con A estable y carrito original intacto. Pruebas negativas: variante o pack incompatible, sin stock, total ausente, cotización caducada o inestable. Si no alcanza el criterio, no publicar como ahorro automático.

## 5. Segundo ensayo: cesta auténtica del operador (10 líneas, 16 unidades)

Se usó Chrome con sesión del operador y su permiso. La cabecera decía 13 artículos, pero el cuerpo del carrito y el panel de TrimCart presentaron **10 líneas comerciales, 16 unidades** (variantes distintas de un anuncio cuentan como líneas distintas). No se publicó la cesta personal completa ni su captura. No se leyeron cookies, credenciales de tienda, direcciones ni datos de pago.

- **Captura real:** el panel mostró los títulos, cantidades, variantes y algunos portes a partir de las 10 líneas desmarcadas. Se observó una atribución de vendedor incorrecta: dos anuncios FM-1 de tiendas distintas se etiquetaron en el panel con la misma tienda, la primera del grupo logístico. Al seleccionar temporalmente todo, la página pasó de `Continuar (0)` a `Continuar (11)`; al pedir la recaptura, TrimCart mostró «La cesta aún no se puede leer completa» y «Sin servidor». Se restauró la selección inicial, se comprobó `Continuar (0)` y no se cambió ninguna cantidad, artículo, dirección ni pedido. La causa exacta de la lectura incompleta no se ha aislado; ni el contador de cabecera ni el de Continuar equivalen necesariamente al número de filas. No se relaja el rechazo de cantidades incompletas.
- **Corrección derivada:** el adaptador prioriza los enlaces de tienda inequívocos de cada fila y solo admite una tienda de cabecera no atribuida a una fila hermana cuando las referencias del grupo son coherentes. Si falta o contradice esa evidencia, el vendedor queda sin determinar. La prueba de regresión reproduce la estructura logística mixta con datos **SINTÉTICOS**. No constituye una segunda prueba de la extensión compilada en vivo.
- **Catálogo real:** se transcribieron solo títulos, variantes, cantidades y precios de línea visibles a las 10 entradas de `analyze` en la versión `a885b8b` (código API/core sin diferencias). Cuatro líneas tenían PID inequívoco (tres anuncios distintos); en las seis no leídas se conservaron títulos y variante, dejando PID desconocido, sin atribuirles un vendedor. No se convirtió el envío observado en coste confirmado ni se añadieron ofertas manuales, ni se rellenaron marca/MPN/GTIN, pack o estado por suposición. Esto prueba el motor con datos reales de la cesta, no el envío automático de esa captura desde la extensión o el MCP.

| Ejecución UTC (26/12/2026) | Cobertura real | Candidatos / exactos | Totales original / propuesta |
| --- | --- | --- | --- |
| 15:13:37 · orden capturado | FM-1: error; 9 líneas omitidas por pausa | 0 / 0 | Pendiente / pendiente |
| 15:14:58 · DHT22 priorizado tras la pausa de 60 s | DHT22: éxito; FM-1: error; 8 líneas omitidas por pausa | 3 / 0 | Pendiente / pendiente |

La segunda ejecución usa la función de prioridad ya existente (`priorityLineId`, equivalente a «Buscar primero» en el panel), no otra fuente, ni ofertas introducidas a mano, ni una ampliación de presupuesto. El original de interés era el módulo **DHT22 Module Black**, cantidad 5, precio unitario observado en cesta 1,44 €, porte mostrado 2,12 € (no confirmado como total final). Estos tres PID los devolvió **TrimCart** sin selección de ofertas por parte del agente:

| PID de catálogo | Precio unitario anunciado en el catálogo | Identidad |
| --- | ---: | --- |
| [1005009083858445](https://es.aliexpress.com/item/1005009083858445.html) | 0,78 € | Incierta |
| [1005009084096799](https://es.aliexpress.com/item/1005009084096799.html) | 0,78 € | Incierta |
| [1005009077562145](https://es.aliexpress.com/item/1005009077562145.html) | 0,77 € | Incierta |

Los títulos mezclaban DHT22, AM2302 y DHT11/DHT12. Los tres se rechazaron como exactos por atributo SKU ausente, pack y estado sin confirmar. Los precios de catálogo pueden corresponder a otra variante; no son ahorros. La conexión SSH autorizada se cerró y no se alteraron los servicios ni credenciales del servidor.

### 5.1. Comprobación por agente de los tres PID encontrados automáticamente

Se abrieron las tres fichas en Chrome autenticado con permiso del operador, mediante sus enlaces públicos limpios, sin CAPTCHA, sin endpoints privados y sin modificar la cesta. Se seleccionó únicamente la opción de ficha «DHT22 module» para leer su precio (no se añadió al carrito). En la ficha original [4001253056515](https://es.aliexpress.com/item/4001253056515.html) se comprobó también la variante «DHT22 Module Black». La imagen de esta variante muestra PCB negra con tres pines y cable; esa misma ficha ofrece por separado una opción DHT22 de PCB roja. El precio visible de una unidad negra en ficha era 1,45 € y en cesta 1,44 €, porte mostrado 2,12 €, 237 disponibles indicados en ficha.

| PID descubierto por TrimCart | Variante inicial / precio | Variante elegida / precio | Porte indicado | Disponibilidad indicada | Comparación con original |
| --- | --- | --- | ---: | ---: | --- |
| 1005009077562145 | DHT11 · 0,77 € | DHT22 module · 1,42 € | 2,12 € | 1954 | PCB roja de 39 × 23 mm; no muestra cable |
| 1005009083858445 | DHT11 · 0,78 € | DHT22 module · 1,44 € | 2,12 € | 101854 | PCB roja de 39 × 23 mm; no muestra cable |
| 1005009084096799 | DHT11 · 0,78 € | DHT22 module · 1,44 € | 2,12 € | 1976 | PCB roja de 39 × 23 mm; no muestra cable |

**Resultado:** los tres mínimos de catálogo sí se observaron en tienda, pero eran de la variante DHT11, no de la DHT22 objetivo. Y el modelo DHT22 disponible en los tres anuncios es la alternativa de PCB roja, distinta de la variante de PCB negra con cable que el operador tenía seleccionada originalmente. Ninguna sustituye de forma acreditada la línea. No se extrapola el importe de envío a otro contexto ni se calcula un ahorro. En este control, la combinación búsqueda automática + revisión visual por agente detectó tres falsos candidatos baratos, sin sustituir el producto.

### 5.2. Búsqueda asistida independiente del catálogo

Tras descartar los tres, se hizo una única búsqueda visible por el agente: `DHT22 Module Black cable`. Los primeros resultados pertinentes con cable anunciado tenían precios de 2,00 €, 2,74 € o más por unidad (el de cinco piezas a 12,29 €). Otro resultado de 1,72 € ofrecía envío gratuito a partir de 10 € y al abrirlo [32759901711](https://es.aliexpress.com/item/32759901711.html) era de PCB roja. Se abrió asimismo [1005008472752426](https://es.aliexpress.com/item/1005008472752426.html) y se seleccionó **5pcs**: imagen de cinco sensores de PCB negra con cable, precio del pack 8,89 € (1,78 €/ud), envío Choice gratuito condicionado a 10 €. Es un candidato visualmente compatible, descubierto por el agente y **no** por la API de TrimCart. No acredita fabricante/identidad exacta, estado y disponibilidad suficientes, el pack comercial es distinto y la mercancía cuesta más que las cinco unidades originales (7,20 €). El umbral de portes no equivale a una cotización de la cesta alternativa. Por ello no se presentó como coincidencia exacta o ahorro confirmado.

**Cierre de la prueba:** sin alternativa equivalente y más barata acreditada no procede A/B/A de checkout. No se pulsó Continuar para iniciar pedido ni se añadió/quitó ninguna línea; todas las pestañas temporales se cerraron y se verificó la cesta original en `Continuar (0)`. Si se dispone en el futuro de una variante verdaderamente equivalente, realizar A/B/A sin quitar la línea original, con mismos productos/cantidades y contexto de entrega, anotando subtotal, portes, descuentos, importación estimada y total. Una eventual mejora en una línea no demostraría por sí sola el ahorro para las diez líneas.

**Conclusión:** el comparador se comportó de modo conservador frente a datos realmente incompletos; la prueba adicional con una cesta autenticada encontró tres candidatos más tras priorizar una línea; la revisión de las fichas por el agente confirmó que los mínimos correspondían al DHT11 y que las placas DHT22 ofertadas no eran la variante negra solicitada. Falta validar una sustitución equivalente con una cotización de checkout inferior, sin comprar. La evidencia de **6,05 €** del [ensayo manual BB/AB](ENSAYO-REAL-ALIEXPRESS-2026-12-26.md) sí existe, pero es independiente de este análisis. **Nivel fiscal C** en ambos casos.


### Seguimiento técnico tras integrar el informe

Se implementó el puente efímero `get_cart_evidence` y `review_catalog_candidate`: el primero conserva fuente, ID de candidato, URL directa, resultado de consulta y selección por línea durante cinco minutos; el segundo contrasta la observación aportada por agente/usuario, vinculada a esa revisión y candidato, con el motor exacto. Los precios de catálogo siguen pendientes de comprobar para la variante. Se exige cantidad de la selección, evidencia de pack/estado, referencia inequívoca y disponibilidad aportada suficiente para el estado `ready-for-quote`. No se autentican observaciones de navegador, no se calculan totales o ahorros desde esa herramienta ni se modifica el carrito. Una prueba **SINTÉTICA** del flujo reproduce el caso de mínimo DHT11 barato y variante DHT22 objetivo; el contraste de SKU/pack y stock rechaza o mantiene pendientes los incompatibles. Falta ejecutar con sesión legítima las cotizaciones A/B/A de sustituciones realmente equivalentes y automatizar su traslado al panel. No se repitió la prueba real porque el PC quedó apagado y el servidor Tailscale no era accesible desde la nube (sin ruta); no se sortearon restricciones.


### Iteración 2: búsqueda comercial de variante y cotización vinculada

El fallo del mínimo DHT11 motivó priorizar el SKU cuando un modelo inequívoco coincide con el título y los restantes términos pertenecen a una lista comercial cerrada; no se envía personalización. Las pruebas **SINTÉTICAS** muestran `DHT22 Module Black` en lugar de mezclas de modelos del título y conservan la prioridad GTIN/MPN. La respuesta 405 de negocio con el mensaje observado se distingue de las omisiones por pausa y presupuesto, pero sigue siendo un error que activa la pausa de un minuto; su significado no ha sido documentado de modo suficiente para tratarlo como búsqueda vacía exitosa. El usuario puede priorizar explícitamente tras la pausa, sin bucles de red ni aumento del presupuesto de cinco consultas.

`compare_checkout_evidence` vuelve a contrastar los datos del candidato con la revisión vigente y comprueba tres manifiestos de cotización, el ámbito explícito (todas las líneas seleccionadas o una sola), la sustitución exclusiva de una partida y la confirmación del operador. Si A y A repetida no son estables, o falta identidad, stock, contexto, cantidad, variante o una partida, no informa diferencia. No autentica la sesión ni las observaciones; importes y contextos aportados por agente/usuario. En un ejercicio **SINTÉTICO** una sola línea pasa de 932 a 922 céntimos (diferencia 10), con candidato y fuente de catálogo preservados, sin consultar una tienda. Otro ejercicio **SINTÉTICO** por stdio controla la cesta completa y rechaza variantes, cantidades y revisiones modificadas. No se ha repetido una cotización real: no hay ruta al servidor desde nube y el PC está apagado. El dato empírico de 6,05 € permanece independiente de estos tests y nivel fiscal C permanece sin cambios.


### Iteración 3: cobertura acumulada autorizada por tandas

En una prueba **SINTÉTICA** de 17 líneas, se obtuvieron 5 + 5 + 5 + 2 consultas, sin volver a consultar las anteriores. Se conservaron PID, fecha y fuente de los candidatos y su incertidumbre original; las líneas no consultadas por presupuesto/pausa no se convierten en ausencia de ofertas. Ante un error 405 tras una búsqueda correcta, se conservó el error como intento fallido, se respetó la pausa y una nueva acción explícita consultó partidas pendientes. El botón revalida la misma captura comercial por lectura bajo gesto; las divergencias de cantidad, variante, precio, vendedor, captura, selección, filtros y ofertas invalidan el contexto. Una tanda existe en RAM por proveedor/origen y dura cinco minutos como máximo desde su primera consulta. No se validan ahorros reales con estos fixtures. La siguiente prueba de campo requiere sesión legítima, API local configurada, cargar una cesta auténtica de 15–20 líneas, avanzar las tandas explícitas y revisar los candidatos por MCP; solo una sustitución inequívoca y tres totales A/B/A estables permiten reportar una diferencia cotizada, con ámbito de cesta seleccionada o partida individual. No se abre checkout sin equivalencia acreditada ni se pide/paga. El servidor Tailscale sigue sin ruta desde la nube y el PC está apagado, por lo que la prueba de campo queda pendiente. Nivel fiscal C.
