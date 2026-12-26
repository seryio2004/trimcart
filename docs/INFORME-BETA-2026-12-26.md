# Informe de validación beta de TrimCart — 26/12/2026

**Revisión ensayada:** `origin/main` [`7ebe3e211ece5c5de209f61960c003724f838c0e`](https://github.com/seryio2004/trimcart/commit/7ebe3e211ece5c5de209f61960c003724f838c0e), posterior a la reconciliación de PR #9. Extensión MV3 `0.1.0`. Mercado objetivo España, EUR. Ensayo de lectura y comparación, no de compra. Se distingue cada observación **REAL**, prueba **SINTÉTICA** y resultado **PENDIENTE/NO EJECUTADO**.

## Dictamen

**No aprobar el lanzamiento público general como optimizador automático fiable de cestas reales.** La construcción, empaquetado, pruebas y modo local son válidos en el ámbito ensayado; la nueva extensión se instaló y leyó una cesta auténtica desmarcada, y corrigió una atribución de tiendas. Sin embargo, al seleccionar la cesta, la captura rechaza una cantidad en la posición 12 del lector, de forma repetida. Es un **bloqueante funcional de beta**, no un fallo que se deba ocultar con un valor predeterminado. No llegaron a ejecutarse una búsqueda de tandas con catálogo real ni una comparación A/B/A de esta cesta; tampoco se alcanzaron las 15–20 líneas reales pedidas.

Puede compartirse **una beta técnica asistida, experimental y con aviso de esta limitación**, para reproducir y corregir el fallo; no como producto que ya demostró encontrar ahorro de forma autónoma en una cesta real grande. La fiscalidad sigue en **Nivel C**. No se afirman códigos HS/NC/TARIC internos, tipo impositivo deducido, ahorro fiscal garantizado ni un coste final cuando faltan partidas.

| Criterio | Resultado | Evidencia y alcance |
| --- | --- | --- |
| Instalación limpia y ZIP | **PASA** | Instalación de npm limpia, paquete cotejado; CI de esta revisión carga extensión MV3 EN/ES en perfiles temporales. En Chrome real se instaló una copia distinta de la anterior. |
| Solo navegador, sin credenciales/API/MCP | **PASA (SINTÉTICO + arranque REAL)** | CI verifica ejemplo, oferta manual, ausencia de peticiones al servidor, preferencias y borrado. Beta real muestra «Solo navegador». |
| Captura DOM de prueba, cantidades, bloqueos | **PASA (SINTÉTICO)** | Fixtures y regresiones del motor/E2E, no sustituyen el DOM del comercio real. |
| Cesta autenticada, variantes/vendedores | **PARCIAL (REAL)** | Antes de seleccionar: 10 líneas, 16 unidades, 0 de 10 seleccionadas, vendedores distintos correctos en dos filas conocidas. No se alcanza tamaño requerido. |
| Captura tras seleccionar | **FALLA (REAL, bloqueante)** | Dos intentos con `Continuar (11)`; «No se pudo leer una cantidad válida en la línea 12». No se obtiene snapshot completo de la selección. |
| 15–20 líneas y siguientes tandas, cinco consultas por acción | **PASA (SINTÉTICO); NO EJECUTADO (REAL)** | E2E 17 líneas, continuación y pausa, invalidación si cambia la cesta; no se ejecutó catálogo real, por fallo previo y servidor no activo en esta beta. |
| Alternativa multitienda | **PARCIAL (REAL, asistida por agente)** | Ficha eBay pública válida, modelo/color/stock anunciado/pack/precio y porte observados. No equivalente acreditada ni alternativa de ahorro válida. |
| Cotización A/B/A, ahorro de esta cesta | **NO EJECUTADO** | No existe selección capturada completa ni candidato exacto con total final; no se abrió checkout. |
| Caída/recuperación del proveedor | **PASA (SINTÉTICO); NO EJECUTADO (REAL)** | E2E con servidor ausente y recuperación en búsqueda posterior; 405/pausa/presupuesto. No nueva consulta a producción. |
| Capacidad de respuesta de cesta grande | **PASA (SINTÉTICO, motor local)** | 5 ejecuciones por tamaño; medianas 52,68–87,94 ms para 15–20 líneas. No mide duración de red, DOM ni checkout. |
| Cesta del operador preservada | **PASA (REAL)** | Contador original 13 y `Continuar (0)` de nuevo; ningún alta/baja o cambio de cantidad y ninguna compra. |

## 1. Construcción reproducible y control de procedencia

Clon independiente del repositorio, árbol sin cambios de código en la revisión indicada; sin copiar un perfil de navegador ni importar una configuración `.env`. En la nube: Node `24.24.0`, npm `11.21.3`. `TRIMCART_SKIP_LOCAL_ENV=1` en las pruebas para no utilizar configuración ajena. Desde un checkout independiente (el siguiente bloque no modifica el repositorio de trabajo del operador):

```sh
git clone https://github.com/seryio2004/trimcart.git trimcart-beta-test
cd trimcart-beta-test
git checkout --detach 7ebe3e211ece5c5de209f61960c003724f838c0e
npm ci
npm run typecheck
npm run lint
TRIMCART_SKIP_LOCAL_ENV=1 npm test
npm run build
npm run package
TRIMCART_SKIP_LOCAL_ENV=1 npm run test:e2e
sha256sum comparador-precios-extension.zip
```

En Windows puede usarse `Get-FileHash comparador-precios-extension.zip -Algorithm SHA256` y `$env:TRIMCART_SKIP_LOCAL_ENV='1'`. Para instalar, descomprimir el ZIP en una carpeta nueva y cargar esa carpeta (o `apps/extension/dist` si se compiló), desde `chrome://extensions`, «Modo desarrollador» / «Cargar descomprimida». No reemplazar la carpeta ni preferencias de una instalación existente. Si se usa otra carpeta, Chrome asigna otra identidad; no es una actualización. Para un perfil de prueba aislado se puede usar un perfil nuevo sin cuenta, nunca duplicar el perfil autenticado.

| Comando, nube | Resultado | Tiempo de pared |
| --- | --- | ---: |
| `npm ci` | 157 paquetes instalados; avisos npm de configuración/install-scripts, sin error | 5,767 s |
| `npm run typecheck` | Verde | 3,882 s |
| `npm run lint` | Verde | 3,993 s |
| `npm test` | **222/222**: 113 core, 59 API, 26 extensión, 21 MCP, 3 worker | 9,947 s |
| `npm run build` | Verde | 1,737 s |
| `npm run package` | Verde | 0,837 s |
| `npm run test:e2e` | **20/22** pasan; dos no arrancan el perfil persistente (véase abajo) | 23,669 s |

Paquete de esta ejecución: `comparador-precios-extension.zip`, **132.312 bytes**, SHA-256 `806af8e89e15053bf525cd574d1e47f551de3ba4e2712145f22de2eb0b7e2c75`. Doce archivos coinciden byte a byte con `dist` de esa compilación (sin código fuente ni `.env`). Manifiesto versión 3, permisos `activeTab`, `scripting`, `storage`, `sidePanel`; CSP `script-src 'self'; object-src 'self'`. No se añade permiso ni dominio. El hash identifica esta copia en concreto, no todos los ZIP que puedan volver a empaquetarse.

### Evidencia independiente de Chromium MV3

La ejecución en nube no pudo iniciar los dos contextos persistentes de extensión (ES/EN): `socket() failed: Operation not permitted`. Son errores de infraestructura en arranque, no resultados de aserción; no se omitieron ni modificaron los escenarios ni se sortearon restricciones. En cambio, el [CI de **esta revisión exacta**, job 160707372497](https://github.com/seryio2004/trimcart/actions/runs/51977894527/job/160707372497) figura exitoso (checkout de `7ebe3e2`, instalación, lint, typecheck, unitarias, compilación, E2E y paquete): **22/22 Playwright, 17,9 s**. Incluye los dos perfiles persistentes de extensión. No se disparó una nueva ejecución ni se infiere que el CI visitara tiendas reales.

Se reprodujo adicionalmente la compilación en un clon Windows separado de la misma revisión para probar el Chrome real del operador: Node `24.19.0`, npm `11.17.0`, `npm ci` (155 paquetes, ~7 s) y `npm run package` correctos. Los siete activos compilados JS/CSS/PNG tienen el mismo hash que los de la nube; manifiesto/JSON de locales iguales normalizando finales de línea y HTML con las mismas referencias y contenido. El ZIP Windows (132.338 bytes) no es el ZIP exacto de nube, por diferencias de empaquetado/finales de línea. Se cargó su propio `apps/extension/dist`. En `chrome://extensions` se comprobó la ruta de ese clon aislado, versión `0.1.0`, y que las instalaciones antigua y nueva tenían IDs distintos; ambas siguen habilitadas. El panel nuevo confirma «Solo navegador» y la leyenda «Nivel fiscal C · Sin cálculo automático de aranceles». No se editó ni desinstaló el anterior. Esta prueba real usa el perfil existente del operador, no un perfil limpio: el aislamiento de perfil se acredita por CI, no por una nueva sesión personal en nube o Windows.

## 2. Modo autónomo sin servidor — SINTÉTICO

Pruebas reproducibles de `tests/e2e/sidepanel.spec.ts` (etiquetadas SINTÉTICO o usando únicamente fixture de ejemplo):

- `MV3 descomprimida arranca sin servidor y recalcula un carrito manual`: perfil temporal limpio, ejemplo, oferta manual con marca/MPN/variante/pack/estado/precio/porte ficticios (origen `example.invalid`), recalcula, panel cabe en viewport, estado «Solo navegador», sin peticiones a `127.0.0.1:8787`. Búsqueda individual con catálogo de ejemplo explícito. Después conecta solo a API de prueba, comprueba persistencia de preferencia y vuelve a desactivarla; «Borrar datos del panel» restaura valores iniciales. Sin cuenta o credencial de tienda.
- Captura fixture DOM de AliExpress ES y regresión de vendedores diferentes en agrupación logística, cantidades ausentes, exclusión de recomendados y monedas incompatibles. Es una reconstrucción de DOM en página local, no una captura nueva de AliExpress.
- Oferta manual, exclusión explícita de tienda desactivada, variante contradictoria y ausencia de coste completo. Las pruebas de core y la prueba de carga grande de §6 comprueban que una línea bloqueada conserva producto y cantidad. Los importes de fixture no son oportunidades comerciales reales.
- En el ensayo manual con operador no se modificaron sus preferencias ni se introdujeron ofertas ficticias, locks o borrado en la cesta auténtica; esas operaciones se verifican en el ámbito SINTÉTICO aislado.

## 3. Cesta AliExpress real de operador autenticado

Ensayo por UI visible de carrito de AliExpress, español/EUR, con sesión normal ya iniciada y operador presente/autorizando expresamente las acciones reversibles de selección. No se accedió a cookies, tokens, contraseñas, direcciones ni datos de pago; no hay volcado de DOM/pantalla o listado de artículos personales en el informe. No se pulsó `Continuar`, pedir ni pagar; no se modificaron cantidades ni se añadieron/eliminaron líneas. Sin interpretar contador de canal como cantidad de unidades o líneas comerciales.

| Paso | Tienda, indicador visible | TrimCart beta | Resultado |
| --- | --- | --- | --- |
| 1. Estado inicial | `13 artículos en la cesta`; `Continuar (0)` | `0 de 10` líneas comerciales, suma de 16 unidades capturadas; sin seleccionadas; subtotal/envío pendientes | Captura inicial válida de desmarcadas, aunque no se verifica identidad de todas las filas/coincidencia del contador de canal. |
| 2. Vendedores conocidos | Dos variantes de un modelo electrónico, sellers distintos en la cesta | Dos IDs comerciales de vendedores distintos, SKU naranja/azul y unidades visibles; coincide en las filas comprobadas | Corrección observada respecto a la antigua extensión, que las agrupaba erróneamente. No se certifica todo el carrito. |
| 3. Selección temporal | Seleccionar todos; después de carga `Continuar (11)` | `Volver a optimizar` → «La cesta aún no se puede leer completa»; «No se pudo leer una cantidad válida en la línea 12. Espera a que se carguen los productos y comprueba las cantidades antes de volver a optimizar.» | **Falla**, no hay snapshot seleccionado, ni resultado ni petición de catálogo. |
| 4. Repetir tras carga | `Continuar (11)` | `Optimizar cesta` → el mismo error exacto en línea 12 | **2/2 fallos**, reproducible en esa sesión. |
| 5. Restauración | Desmarcar todas con el mismo control; tras carga `13 artículos en la cesta`; `Continuar (0)` | Se pidió recaptura; no se acreditó recuperación completa antes de devolver control. | Selección original restaurada; no se hizo ninguna otra modificación. |

La diferencia `13`/`11`/`10`/`16`/posición `12` no se equipara ni explica sin prueba; son respectivamente indicadores de UI/canal y datos extraídos/posición en la lista consultada. El tamaño solicitado era **15–20 líneas reales**; solamente se observaron 10 comerciales en captura inicial, y se detuvo antes de añadir temporales al reproducir el fallo de base. Aumentar el tamaño de una cesta cuya selección ya no se extrae no demuestra nada y añade cambios innecesarios. No hay ensayo real de cobertura de 15–20 líneas. La API estaba desactivada (`Solo navegador`); no entramos en el servicio ni usamos claves del operador. No se inspeccionó ni se sorteó ninguna protección del comercio.

### Hallazgo B-01 — captura de selección (bloqueante)

- **Impacto:** impide obtener el conjunto de líneas seleccionadas y, por tanto, calcular, comparar candidatos o continuar tandas. También impide una medición A/B/A reproducible ligada a esa revisión de cesta.
- **Observado:** el mensaje proviene de `background/index.ts` cuando el lector devuelve `kind: 'incomplete', issue: 'quantity', row: 12`. En `apps/extension/src/adapters/cart-capture.ts` (`captureAliExpressCart`) se explora el conjunto `s.line` y se exige `s.quantity` con un valor entero válido antes de leer la selección. Esto explica por qué **se rechaza** el resultado, pero no identifica el nodo/fila real que desencadena el error. La indexación no certifica que sea el duodécimo artículo comprable. Los contadores, recomendados, canales, filas sin stock u otras estructuras DOM podrían diferir; son hipótesis, no causa confirmada.
- **Reproducción:** abrir cesta autenticada con las líneas originales, pulsar icono de la **nueva** beta, registrar `0 de 10`; seleccionar todo con el operador, esperar confirmación `Continuar (11)`, pulsar `Volver a optimizar`, registrar mensaje, repetir una vez y devolver selección a `Continuar (0)`. Si el DOM cambia entre fechas, documentar el resultado nuevo, no fabricar coincidencia.
- **Siguiente corrección:** con operador, recoger solo evidencia comercial mínima del nodo que el lector considera fila 12, controles visibles de cantidad/selección y si la fila corresponde o no a un artículo comprable, sin raw HTML, datos personales o endpoints internos. Añadir un fixture fiel y una regresión antes de cambiar selectores. Distinguir filas ajenas a la cesta con evidencia positiva; para filas comerciales ilegibles conservar `incomplete`. Nunca asumir `qty=1`, inventar vendedor o excluir líneas seleccionadas válidas silenciosamente. Revalidar 0/total, selección total, selección parcial, cantidades >1, agrupaciones Choice y tiendas diferentes. Después realizar el ensayo genuino 15–20 y su cobertura.

## 4. Alternativa multitienda — visita pública real asistida

Búsqueda del agente por el modelo visible, independiente de la extensión y de la API. Se consultó un candidato de eBay.es (índice de buscador indicaba 5.388 céntimos; **no era el precio actual**, por lo que se descarta como base). La página pública pasó por una comprobación del navegador que redirigió automáticamente sin intervención; se rechazaron cookies opcionales. Se seleccionó **Orange** únicamente en el selector de color de la ficha. No se inició sesión, añadió a cesta, contactó al vendedor ni abrió checkout.

| Campo | Original AliExpress, visible en cesta | Candidato eBay, ficha pública |
| --- | --- | --- |
| Fuente | REAL, captura operador | REAL, agente, URL pública: [366615341226](https://www.ebay.es/itm/366615341226) |
| Marca/modelo | M-VAVE FM-1 | M-VAVE / FM-1 (marca y modelo explícitos) |
| Variante/cantidad | `orange`, 1 | `Orange`, 1 seleccionada; anuncio dice 10 disponibles |
| Vendedor/estado | Fila con vendedor inequívoco; estado no confirmado | `goodsky_electronics_official_store`, profesional, nuevo |
| Contenido del pack | No acreditado en cesta | Descripción: 1 sintetizador + manual; no acreditación independiente de accesorios/identidad física |
| Precio mercancía, céntimos EUR | 7539 | 6519, precio visible con Orange seleccionado |
| Envío | 0 observado en cesta | 6292 anunciado, Express International, anuncio localizado en China |
| Importación/otros costes | Pendientes de cotización | La ficha indica tarifas de importación incluidas; no se verificó checkout. Cupones/descuentos adicionales y aplicación al mismo contexto pendientes |
| Suma de importes visibles (NO total de checkout) | 7539 | 12811 |
| Total final / equivalencia exacta / ahorro | **Pendiente** | **Pendiente**; no se acepta candidato como exacto ni de ahorro |

El precio del anuncio eBay es menor en mercancía, pero el porte publicado lo vuelve manifiestamente poco prometedor. El destino mostrado públicamente no se trata como confirmación de idéntico contexto de pedido, y no se conserva su detalle geográfico. No se suma otra vez importación a la cifra publicada por eBay. Dado que no se acreditaron contenido/estado de la línea original y total final comparable, el candidato sigue **INCIERTO**; no se calcula un ahorro ni se elige sustitución. Es una observación que justifica comparar coste completo, no un resultado automático de TrimCart.

Se localizaron índices secundarios públicos para Amazon.es/PcComponentes; acceso a Amazon limitado por lector y la ficha PcComponentes de una placa ESP32 encontrada no era la misma variante/modelo del kit original. No se ingresó a sesiones ni se recurrió a APIs no autorizadas. **Sin datos reales de producción de proveedores multitienda**, no cuentan como cobertura de catálogo o búsqueda automática. El único candidato evaluado en ficha en este ensayo fue el indicado de eBay.

## 5. A/B/A: no ejecutado y criterio para acreditar ahorro

Ninguna cotización A (original), B (alternativa) ni A repetida fue recogida para la cesta de este informe. No hay compromiso de precio, impuesto o diferencia efectiva. Las cifras de §4 son importes visibles de mercancía/porte, no cotizaciones de pedido. Tampoco se utiliza como cotización final el subtotal de otra cesta. El ensayo histórico independiente [BB/AB de AliExpress](ENSAYO-REAL-ALIEXPRESS-2026-12-26.md) mantiene su propio alcance y limitaciones, no se reetiqueta como este ensayo o búsqueda automática.

Condición para retestar: captura de 15–20 líneas seleccionadas coherente; alternativa exacta acreditada (misma referencia, variante, cantidad/pack, estado, vendedor, stock declarado), fuente de la propuesta explícita (API vs agente/operador) y contexto mismo destino/moneda/condiciones. Si se dispone del puente legítimo, usar `review_catalog_candidate` o `review_external_candidate` para capturar **evidencia aportada** de la revisión actual; no es autenticación independiente de la ficha. Operador obtiene, sin pedir/pagar, A/B/A con total, partidas y descuentos. Si B divide comercios, `compare_multistore_checkout` requiere todas las cotizaciones del ámbito B (AliExpress restante y otro comercio). Solo comparar los totales finales en céntimos una vez comprobados, sin duplicar portes/IVA, y con A estable. Si falta una partida, varía A o no coincide contexto/alcance, **PENDIENTE**. La prueba de una sola línea se identifica como tal y jamás se extrapola a toda la cesta.

## 6. Proveedores, continuidad y capacidad de respuesta — SINTÉTICO

El [E2E de tandas](../tests/e2e/sidepanel.spec.ts) comienza con **17 líneas de fixture** a 1.000 céntimos: resultados simulados 5/17 consultadas → acción explícita «Buscar siguiente tanda» → 7/17 (una error, 10 pendientes). Pausa deshabilita siguiente búsqueda; pasar 61 s de reloj de prueba la habilita **sin generar petición automática**. Al cambiar una cantidad el mismo token/huella no basta, se invalida y se limpia la evidencia, sin tercera búsqueda. La prueba de error 405 diferencia error, pausa y presupuesto. El test `sin servidor compara y recupera la API en la próxima búsqueda` verifica recuperación tras una búsqueda explícita. Los fixtures pasan en esta revisión; estas pruebas no verifican stock, latencia ni respuesta de proveedores en comercio real.

Microensayo independiente en la nube con el core `optimize`, cinco ejecuciones secuenciales por tamaño, sobre `tests/fixtures/core.synthetic.ts`. Líneas ficticias identificadas, precio original 1000 céntimos por unidad, `quantity=i%3+1`, `locked=i%7===0` (i comienza en cero). Tres alternativas ficticias por línea: AliExpress 800, Amazon.es 700, PcComponentes 650; reglas ficticias con todos los costes conocidos y envío cero. `beamWidth:30`, `maxEvaluations:120`; tiendas de esas tres habilitadas, exact match, pack 1/nuevo, stock suficiente. Se midió con `performance.now()` la llamada asíncrona de optimización; para cada uno de los 30 planes devueltos en todas las ejecuciones, las cantidades y PID de bloqueadas coincidieron. Valores de total solo verifican las invariantes del fixture matemático.

| Líneas | Unidades | Bloqueadas | 5 tiempos ms | Mediana ms | Original → propuesta SINTÉTICA (céntimos) |
| ---: | ---: | ---: | --- | ---: | ---: |
| 15 | 30 | 3 | 92,23 / 87,85 / 46,36 / 52,68 / 41,47 | 52,68 | 30000 → 21600 |
| 18 | 36 | 3 | 63,65 / 61,40 / 141,43 / 69,04 / 63,77 | 63,77 | 36000 → 25500 |
| 20 | 39 | 3 | 87,94 / 80,71 / 79,94 / 91,25 / 93,76 | 87,94 | 39000 → 27450 |
| 50 | 99 | 8 | 674,77 / 531,05 / 581,85 / 566,89 / 544,38 | 566,89 | 99000 → 69600 |

Reproducción: usar los helpers `line`, `offer` y `capturedAt` de `tests/fixtures/core.synthetic.ts`, crear las líneas según la fórmula anterior, snapshot `market: 'ES-peninsula'`, ofertas por `lineId`, `matching` por línea `{packSize:1, condition:'new'}`, `rules` para cada comercio `{marketplaceId, shippingCents:0, finalCostsKnown:true}`, restricciones `defaultConstraints` con los tres marketplaces habilitados y opciones del párrafo anterior. Ejecutar `await optimize(snapshot, offers, constraints, options)` cinco veces, registrar `result.plans` y comprobar que cada selección coincide con la cantidad original y las bloqueadas con `productId` original. No extrapolar a tiempo de IU ni a respuesta de APIs/cuotas/red. En un checkout real un coste desconocido no es cero.

## 7. Decisiones y próximos criterios de salida

| Hallazgo | Severidad / estado | Criterio para cerrar |
| --- | --- | --- |
| B-01 — recaptura de selección devuelve cantidad inválida fila 12 | **Bloqueante** de comparación de carritos reales | Fixture fiel, regresión y captura real completa tras seleccionar/desmarcar/repetir. |
| B-02 — número real 15–20 y cobertura por tandas | **Alta, no validado** (dependencia B-01, API en Solo navegador) | Cesta real de ese tamaño, cuenta de líneas/unidades/selección conciliada, API legítima disponible y consentimiento para cada tanda; cobertura/error/pendientes registrados, sin superar cinco peticiones ni saltar pausa. |
| B-03 — equivalencia y cotización final multitienda | **Alta, no validado** | Una sustitución exacta y tres cotizaciones completas A/B/A con contexto constante, fuente de evidencia explícita; si no hay ahorro, comunicar el resultado negativo. |
| B-04 — infraestructura de perfiles persistentes de nube | **Media, mitigada por CI exacto** | CI mantiene 2 perfiles en verde; no bloquear corrección por el error de socket externo, sin eludirlo. |
| B-05 — vendedor corregido y estado Solo navegador | **Pasa en muestra observada** | Mantener regresiones y ampliar muestra en siguiente cesta. |

El producto puede decidir que funciona **solo asistido** y que catálogo/puente son opcionales, pero ni la UI de prueba, ni un precio menor de índice, ni una oferta manual ficticia acreditan un ahorro nuevo de producción. Cierre del ensayo: cesta original restaurada, dos instalaciones de extensión separadas, ningún checkout ni compra, únicamente este informe y la entrada de `docs/ESTADO.md` como cambios propuestos. Sin commit, PR ni despliegue. No se cambia código para hacer que pasen ensayos.
