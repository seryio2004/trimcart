# TrimCart

[English](README.md) · **Español**

![TrimCart — Ilustración de dos cotizaciones reales del checkout, 26/12/2026 (Nivel fiscal C)](docs/trimcart-hero.png)

*Ilustración: las cifras proceden de una comparación manual en el checkout del 26/12/2026, no de una búsqueda automática en la extensión.*

**TrimCart está diseñado como un combo de agente de IA + extensión de Chrome + servidor MCP**, con el mismo motor determinista de comparación en céntimos. La extensión lee una cesta de AliExpress España o un producto individual en euros bajo tu acción; muestra candidatos, costes pendientes y una lista de compra por tienda. El MCP permite consultar los resultados y comparar referencias y ofertas que un asistente aporta. Un agente con acceso autorizado a un navegador **puede ayudarte a buscar y contrastar fichas y cotizaciones visibles**, incluso si el catálogo no devuelve suficientes datos. Tú autorizas y revisas cualquier acción sobre la tienda. La extensión y el MCP no modifican tu cesta ni inician pedidos o pagos.

**Estado actual:** el flujo combinado es asistido. El MCP no navega por sí solo ni la extensión verifica automáticamente todas las variantes, disponibilidad, portes o totales de checkout. El puente ya conserva la procedencia de los candidatos por línea y permite contrastar los datos aportados por un agente; falta automatizar y validar el ciclo completo de la cotización.

El panel sigue el idioma de Chrome: español si Chrome está en español o catalán e inglés en los demás casos.

**Para empezar basta con la extensión.** La API y el servidor MCP son opcionales. El modo predeterminado es **Solo navegador**, también al actualizar desde una versión que solo guardaba la dirección del servidor.

| Qué quieres hacer | Qué necesitas | Qué debes activar |
| --- | --- | --- |
| Leer la cesta, comparar ofertas manuales o probar el ejemplo | [Extensión](#instalar-la-extensión) | Nada |
| Buscar en catálogos de AliExpress o eBay sin asistente | [API local](#api-local-sin-mcp) y [credenciales](#proveedores-opcionales) del comercio | Conexión en el panel |
| Consultar desde un asistente la última cesta del panel | [MCP con puente](#mcp-con-puente-a-chrome) | `--extension` y conexión en el panel |
| Contrastar candidatos con ayuda de un agente | [Flujo agente + extensión](#flujo-agente--extensión) | MCP opcional y acceso autorizado a las fichas visibles |
| Comparar productos que das al asistente sin abrir Chrome | [MCP independiente](#mcp-independiente) | Cliente MCP por stdio |

> **¿Necesito claves de API hoy?** En **Solo navegador** no necesitas claves ni servidor para leer tu cesta de AliExpress, capturar fichas compatibles en 1 clic o comparar ofertas manuales. **Hoy**, para la búsqueda automática desde la extensión en los catálogos de AliExpress (y eBay), **sí es necesario** solicitar tus propias claves de API y levantar la API local.
>
> **★ Meta de 100 estrellas** · Estudiaré alojar la API opcional cuando lleguemos a esa cifra.

![Panel de TrimCart · SINTÉTICO](docs/store/es/preview.gif)

[Capturas](docs/store/es/) · [Cambios](CHANGELOG.md) · [Soporte](https://github.com/seryio2004/trimcart/issues)

## Instalar la extensión

Necesitas **Chrome de escritorio 116 o superior**. Elige **una** vía:

- **Ya tienes el ZIP de la extensión:** extrae `trimcart.zip` o `comparador-precios-extension.zip` en una carpeta permanente. No necesitas Node, un servidor ni claves. Usa la carpeta extraída en el paso de Chrome.
- **Partes del código (también en Windows/PowerShell):** instala Git, Node.js **22 o superior** y npm. Desde una terminal ejecuta:

```bash
git clone https://github.com/seryio2004/trimcart.git
cd trimcart
npm ci
npm run build -w apps/extension
```

Si ya tienes el repositorio, abre la terminal en la raíz (donde está `package-lock.json`) y ejecuta solo los dos comandos de npm. El resultado debe incluir **`apps/extension/dist/manifest.json`**. La compilación no deja un servidor abierto.

**Cargar y comprobar en Chrome:**

1. Escribe `chrome://extensions` en la barra de direcciones y activa **Modo desarrollador**.
2. Pulsa **Cargar descomprimida** y selecciona **`apps/extension/dist/`** (en Windows, `apps\extension\dist`) o la carpeta extraída del ZIP que contiene directamente `manifest.json`. No selecciones el ZIP, la raíz del repo ni `apps/extension/src/`.
3. En el menú de extensiones de Chrome, fija **TrimCart**. Abre una pestaña web normal, no `chrome://extensions`, y pulsa el icono. Se abre el panel lateral en **Solo navegador**.
4. **Prueba sin cuenta ni tienda:** pulsa **Usar carrito de ejemplo**. El panel debe mostrar **SINTÉTICO**, un total en euros y propuestas. Eso valida el arranque local, no una cotización real de AliExpress. Para una cesta tuya, sigue [Comparar una cesta](#comparar-una-cesta).

**Durante el desarrollo:** `npm run dev:ext` recompila al guardar (no es un servidor web). Tras cada cambio pulsa **Recargar** en la tarjeta de la extensión y vuelve a abrir el panel. Para crear tu propio ZIP ejecuta `npm run package` desde la raíz: produce `comparador-precios-extension.zip` junto a `package.json`, sin API ni MCP. Para compilar también el MCP, usa `npm run build`.

## Qué se midió en AliExpress

El 26/12/2026, en España peninsular, se compararon dos formas de pedir dos módulos anunciados como BME280 3,3 V sin soldar. **BB** reúne ambas unidades en el anuncio B; **AB** reparte las unidades entre dos anuncios de vendedores distintos.

| Cotización del checkout | Subtotal | Envío | Gastos de importación estimados | Total |
| --- | ---: | ---: | ---: | ---: |
| BB: dos unidades de B | 34,58 € | Gratis | 6,05 € | 40,63 € |
| AB: una de A y una de B | 34,58 € | Gratis | 12,10 € | 46,68 € |

**6,05 € menos en la cotización real de importación**, con el mismo subtotal y los mismos portes. Fue una comparación manual antes de pagar, independiente de la extensión. No se compró nada. No se observaron códigos HS/NC/TARIC ni se aisló el efecto del vendedor, del anuncio o del envío. **Nivel fiscal C:** TrimCart compara costes disponibles; no calcula aranceles ni garantiza ese ahorro en otra cesta. [Siete lecturas, variantes y límites](docs/ENSAYO-REAL-ALIEXPRESS-2026-12-26.md).

**Búsqueda automática real, prueba independiente:** TrimCart consultó la API oficial con 18 referencias de anuncios públicos. Un resultado devolvió tres candidatos; ninguno pudo acreditar equivalencia de variante/pack/estado y coste final. El segundo intento recibió un error, y las otras 16 líneas no se consultaron por la pausa prevista. En una cesta autenticada de 10 líneas se encontraron tres candidatos adicionales: los mínimos anunciados resultaron ser DHT11, no el DHT22 original, y la revisión por agente descartó las placas DHT22 de variante distinta. Por tanto, sigue sin demostrarse el ahorro automático extremo a extremo. [Informe reproducible de búsqueda y límites](docs/ENSAYO-CATALOGO-REAL-18-LINEAS-2026-12-26.md).

Un ensayo anterior (14/12) dio 6,30 € de diferencia total entre dos unidades de un anuncio y una de cada vendedor: 6,05 € de importación y 0,25 € de mercancía. No acredita la identidad física de los módulos ni una detección automática del ahorro. [Tabla histórica T2/T3](docs/discovery.md#81-resultados-medidos-eur).

![Cotizaciones manuales del 26/12/2026: 46,68 € con dos vendedores y 40,63 € en un anuncio, con el mismo subtotal y envío gratis; Nivel fiscal C](docs/trimcart-customs.png)

## Solo navegador

En este modo el panel ejecuta el motor en Chrome sin contactar con la API ni con MCP. Visitar tiendas y abrir enlaces sí requiere conexión a internet.

### Comparar una cesta

1. Abre [el carrito de AliExpress España](https://es.aliexpress.com/p/shoppingcart/index.html), selecciona los productos y baja hasta el final para que se carguen todos. Pulsa el icono de TrimCart en esa pestaña para conceder acceso puntual e iniciar la lectura.
2. En **Productos** revisa selección, cantidad, variante, vendedor y portes. Bloquea las líneas que quieras conservar. En **Preferencias** puedes ajustar tiendas, Prime, almacenes UE, valoración, fecha límite y ahorro mínimo.
3. En cada artículo seleccionado pulsa **Completar datos del producto**. Revisa el precio unitario y rellena GTIN o marca y MPN, unidades por pack y estado. La variante capturada se conserva. Puedes añadir atributos como `color=azul; talla=M`. **Restaurar datos capturados** deshace esa edición.
4. Abre **Añadir oferta manual**. Pega la URL HTTPS o, en una ficha de la misma ventana, pulsa el icono y elige **Capturar oferta de esta pestaña**. Con proveedores activos, **Revisar oferta del catálogo** permite partir de un anuncio. Contrasta los datos en la tienda, incluida la variante con las mismas claves que el original (por ejemplo `sku=azul`). Pulsa **Guardar y recalcular**.
5. En **Propuestas** revisa la combinación, las tiendas consultadas y los enlaces. Si cambias la cesta en la tienda, vuelve a su pestaña y pulsa **Volver a optimizar**. La nueva captura sustituye las ediciones, ofertas, totales y bloqueos anteriores.

#### Confirmar costes en una cesta de AliExpress

- **Pedido independiente**. Introduce el envío total para la cantidad indicada solo cuando el precio por unidad multiplicado por la cantidad más esos portes cubra el coste completo. Confirma los portes gratuitos con `0`. La lectura de portes por línea es informativa.
- **Portes compartidos, cupones o importación**. Tras completar los originales, abre **Confirmar total de la cesta** bajo la auditoría. Introduce el total final en euros de la selección con todos los descuentos y cargos incluidos. Si queda un recargo desconocido, deja el total pendiente. Cada cambio de datos del original invalida esta referencia.
- **Alternativa con precio final distinto**. En el formulario de la oferta deja vacío el envío, indica el precio unitario y abre **¿Hay cupones o recargos en esta oferta?**. Introduce el total final para toda la cantidad. Usa solo condiciones disponibles para ese pedido independiente. Evita aplicar el mismo cupón de un solo uso en varias ofertas.

Los totales manuales caducan a los 15 minutos. El motor usa cada total una sola vez, sin repartirlo entre combinaciones diferentes. El ahorro sigue siendo estimado. El panel no calcula automáticamente aranceles ni obtiene cupones privados.

**Ejemplo SINTÉTICO**. Si el original cuesta 10 € y una oferta idéntica cuesta 7 €, ambos con envío gratuito confirmado, el ahorro es 3 €. Si el total original con cupón es 8,25 €, el ahorro baja a 1,25 €. Con un total alternativo confirmado de 6,50 €, pasa a 1,75 €.

### Comparar un producto

En **Producto individual** escribe el nombre, modelo, GTIN o una URL pública HTTPS. Si pegas una URL, añade el nombre o modelo. Pegar el enlace por sí solo no lee la ficha.

- **Prueba reproducible SINTÉTICA**. Escribe `BME280`, deja los demás campos vacíos, marca **Catálogo SINTÉTICO** y pulsa **Buscar opción más barata**. En Solo navegador verás **3,80 €**. Desmarca el catálogo para comparar productos reales.
- **Oferta real**. En **Identificación, variante y precio de partida** indica GTIN o marca y MPN, unidades por pack, estado y variante (por ejemplo `color=rojo; talla=M`). Completa esos mismos datos en la alternativa. Introduce el precio unitario y el envío total en euros. Escribe `0` solo si has confirmado que el envío es gratis. Déjalo vacío si desconoces el coste final.

Amazon.es y PcComponentes se comparan de forma asistida. Si una ficha no ofrece datos utilizables, rellena los campos manualmente. Un precio anunciado o un enlace no prueban que coincidan el modelo, la variante o los costes.

## API local sin MCP

Tras instalar las dependencias, ejecuta en una terminal y déjala abierta durante el uso.

```bash
npm run dev:api
```

`npm run demo` arranca el mismo servidor. Abre [la comprobación de estado](http://127.0.0.1:8787/health) y verifica que devuelve `"ok":true`. También hay un [carrito de prueba SINTÉTICO](http://127.0.0.1:8787/demo/carrito-aliexpress). Sin credenciales puedes probar la conexión, la demo y las ofertas manuales.

### Conectar el panel

1. Abre **Preferencias y servidor local** al pie del panel o **Preferencias** si ya tienes una cesta.
2. En **Conexión** comprueba la dirección `http://127.0.0.1:8787`, sin ruta ni `/health`. Para editarla, desactiva primero la conexión.
3. Marca **Usar API local o puente MCP**. El panel recuerda la elección y **envía la cesta abierta al recalcular**, incluso si estás en Producto individual. También envía filtros, ofertas manuales y búsquedas al servidor elegido. Los proveedores habilitados pueden recibir consultas de productos.
4. Comprueba **Conectado** y revisa **Origen de ofertas** y la cobertura. La conexión solo acredita que responde el servidor. Desmarca la casilla para volver a **Solo navegador**.

Si el entorno bloquea el canal local de `tsx watch` con `listen EPERM`, puedes arrancar la misma API sin recarga automática: `node --import tsx apps/api/src/server.ts` desde la raíz. Detén el proceso con Ctrl+C.

Si el puerto está ocupado, usa por ejemplo `PORT=8788 npm run dev:api` en Bash y cambia la dirección del panel a `http://127.0.0.1:8788`. En PowerShell ejecuta `$env:PORT = "8788"` antes de iniciar la API.

La API y el puente MCP escuchan en el propio equipo. Ejecuta el servidor en el equipo donde usas Chrome. El panel solo admite direcciones HTTP en `127.0.0.1` o `localhost`.

### Proveedores opcionales

Crea `apps/api/.env` copiando [la plantilla](apps/api/.env.example) **solo si aún no existe**. Configura únicamente los proveedores autorizados que vayas a usar. Quita el prefijo de comentario de las variables elegidas y reinicia el proceso de API o MCP después de editar el archivo. Nunca incluyas claves en el panel, el ZIP o Git.

| Proveedor | Configuración en `apps/api/.env` | Prueba con acceso al proveedor |
| --- | --- | --- |
| AliExpress Open Platform | `ALIEXPRESS_GATEWAY=open-platform`, `ALIEXPRESS_APP_KEY` y `ALIEXPRESS_APP_SECRET` de una aplicación autorizada | `npm run aliexpress:check -w apps/api` |
| [eBay Browse](docs/ebay-credenciales.md) | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_MARKETPLACE_ID=EBAY_ES` y `EBAY_ENV=sandbox` para pruebas o `production` con claves de producción | `npm run ebay:check -w apps/api` |

Para buscar en AliExpress usa una consulta real con el catálogo sintético desmarcado. La búsqueda se limita al contexto de España peninsular. TrimCart realiza hasta cinco consultas a AliExpress por análisis. Si se alcanza el límite, en **Productos** pulsa **Buscar primero** en una línea omitida para darle prioridad en un nuevo análisis. El orden de la cesta se conserva. Si el proveedor devuelve un error, espera al menos un minuto antes de usar **Buscar primero tras la pausa**; las líneas omitidas no se presentan como búsquedas sin resultados. La respuesta de negocio 405 «The result is empty» observada en la API sigue tratándose como error, no como prueba de que no existan ofertas. El presupuesto y la pausa interna se mantienen aunque vuelvas a solicitar la búsqueda.

**Cestas grandes con API conectada:** tras la primera búsqueda verás cuántas líneas se consultaron, cuántas tuvieron error y cuántas siguen pendientes. Pulsa **Buscar siguiente tanda** para continuar hasta cinco peticiones nuevas cada vez. La extensión vuelve a leer de forma explícita la misma página del carrito y comprueba la huella y todas las líneas comerciales antes de continuar. Si cualquier dato o preferencia cambia, si falla la lectura o si se desconecta el servidor, hay que optimizar de nuevo. La API conserva solo los resultados públicos de consultas previas (incluidos errores, nunca omisiones como ausencia de ofertas), ligados al mismo contexto y origen, durante un máximo absoluto de cinco minutos. No hace reintentos automáticos ni amplía la cuota. En un ejercicio SINTÉTICO de 17 líneas, las tandas fueron 5 + 5 + 5 + 2 sin volver a consultar las anteriores. Si hay una pausa, el botón espera; para reintentar un error concreto usa **Reintentar consulta (reinicia la tanda)**. El resultado depende de la cobertura y de costes verificables. Las tandas de AliExpress están disponibles cuando la API de AliExpress está configurada y eBay Browse real no está habilitada para esa selección, para no volver a consultar otro proveedor sin necesidad.

La búsqueda prioriza el GTIN o la marca y el MPN. En su defecto, usa el SKU comercial seleccionado cuando contiene un modelo que aparece literalmente en el título y hasta tres términos reconocidos (por ejemplo, `DHT22 Module Black`). No añade texto libre de personalizaciones ni descriptores desconocidos; para otros casos recurre al título. La misma selección de términos se usa en los enlaces de búsqueda del panel. Ninguna consulta acredita por sí sola el precio de la variante seleccionada.

eBay puede recibir consultas incluso durante la demo si está configurado y habilitado. Para una prueba completamente local usa **Solo navegador**.

La afiliación de AliExpress es opcional. Requiere un `ALIEXPRESS_TRACKING_ID` autorizado y `ALIEXPRESS_AFFILIATE_LINKS=enabled`. El panel identifica los enlaces de afiliado y ofrece acceso directo alternativo.

## MCP con puente a Chrome

El proceso MCP puede servir también la API. **Detén la API independiente** con Ctrl+C si usa el mismo puerto. Necesitas el repositorio compilado con `npm run build` y un cliente que admita servidores MCP por stdio.

1. Añade esta entrada a la configuración de servidores de tu cliente, conservando las demás. Sustituye la ruta por la ruta absoluta de `apps/mcp/cli.js`. Si el cliente no encuentra `node`, usa la ruta que imprime `node -p "process.execPath"`. En Windows puedes usar barras `/` en la ruta JSON.
2. Reinicia el cliente o recarga sus servidores MCP. El cliente inicia el proceso y debe mantenerlo activo.
3. Sigue los pasos para [conectar el panel](#conectar-el-panel). Optimiza una cesta desde la extensión. Busca el aviso **Resultado disponible en el MCP durante 5 min.**
4. Pide al asistente «Usa `get_cart_evidence` para ver las líneas seleccionadas, candidatos y cobertura; después `get_optimized_cart` para los enlaces ganadores y costes pendientes». Solo se comparte el último resultado de **Carrito** de ese proceso. **Producto individual** no lo actualiza.

```json
{
  "mcpServers": {
    "trimcart": {
      "command": "node",
      "args": ["/ruta/absoluta/trimcart/apps/mcp/cli.js", "--extension"]
    }
  }
}
```

El puente escucha en `127.0.0.1:8787`. Para elegir otro puerto añade `"env": {"ALICART_PORT": "8788"}` como propiedad de `trimcart` junto a `args` y ajusta la dirección del panel. El resultado y la evidencia comercial de las líneas seleccionadas se guardan en memoria hasta cinco minutos, hasta que otra cesta los sustituya o hasta que termine el proceso. Los datos que ya haya recibido el asistente se rigen por la configuración de tu cliente.

## Flujo agente + extensión

1. **Captura:** selecciona las líneas de AliExpress con Chrome y pulsa TrimCart. Comprueba identidad, variante y cantidades. Activa el puente MCP o una API con credenciales propias solamente si deseas compartir la captura con el servidor local.
2. **Descubrimiento:** el motor consulta los catálogos configurados. El asistente puede usar `analyze_cart` con las líneas comerciales verificadas para consultar candidatos y cobertura, o `get_cart_evidence` para obtener los candidatos por línea del último análisis del panel (sin reconsultar catálogos). `get_optimized_cart` conserva el resumen de ganadores. Si un catálogo no sirve, el agente puede ayudarte a buscar anuncios públicamente visibles; estos últimos son candidatos descubiertos por el agente, no por el catálogo de TrimCart.
3. **Verificación:** con acceso explícitamente autorizado a un navegador, el agente o tú podéis comprobar que las referencias y variantes, pack, estado, cantidad, disponibilidad, precio y portes coinciden. En la extensión usa **Revisar oferta del catálogo** o **Añadir oferta manual**, o suministra los datos comprobados al MCP. Un candidato sin evidencia sigue siendo incierto. Con `review_catalog_candidate` puedes enviar observaciones comerciales de fichas vinculadas a la revisión efímera, a la línea y al candidato: modelo/GTIN o marca y MPN, variante, pack, estado, cantidad, precio de la variante seleccionada, fecha y disponibilidad. La herramienta comprueba la coherencia de los datos aportados, no autentica la ficha ni el stock, no sustituye productos ni calcula ahorro. El MCP no tiene navegador propio.
4. **Cotización vinculada:** si `review_catalog_candidate` devuelve `ready-for-quote`, con el permiso del operador reúne tres cotizaciones en la pantalla de revisión del pedido, sin comprar: original A, alternativa B con **una sola línea sustituida**, y original A repetida. Usa `compare_checkout_evidence` con la revisión y las tres lecturas (EUR, España peninsular, hora, total final y partidas con identificador de línea/anuncio, URL, variante, pack, estado y cantidad). Declara `scope: "selected-cart"` solo si todas las líneas seleccionadas están en cada lectura; usa `"single-line"` si se compara únicamente esa partida. Los recargos y portes desglosados se aportan solo si se observan. El operador debe confirmar que los importes son totales finales comparables y el contexto es el mismo; no se solicitan direcciones ni datos de pago. Si A cambió, el candidato no es exacto, la revisión ha caducado o faltan partidas/confirmaciones, no se emite diferencia. El resultado identifica las cotizaciones como **AGENTE/USUARIO · APORTADA**, o **SINTÉTICO** en pruebas, y la diferencia no prueba códigos HS ni garantiza otro ahorro. **Nivel fiscal C.** Las herramientas anteriores `assist_aliexpress`, `open_aliexpress_review` y `get_aliexpress_review` siguen disponibles para una comparación manual independiente del candidato.

5. **Amazon.es, PcComponentes y eBay:** en **Productos** tienes enlaces de navegación asistida; activa cada comercio en **Tiendas** (las preferencias antiguas se migran una sola vez para incluir PcComponentes; al desactivarla después se respeta tu decisión y las ofertas de esa tienda muestran un aviso de exclusión). `get_cart_evidence` devuelve `externalSearch` por línea desbloqueada y seleccionada para comercios habilitados, con GTIN, marca/MPN, SKU seleccionado o palabras clave comerciales del título y estado `not-queried`; eBay conserva los filtros de precio, compra inmediata y ubicación UE (no acreditan origen logístico). Si no hay término seguro se ofrece la portada de la tienda, para buscar manualmente sin texto personal. No abre enlaces ni consulta un catálogo de Amazon o PcComponentes. Con la autorización del operador, usa búsqueda normal y ficha visible respetando las condiciones de la tienda. Si se bloquea, detente. Conserva vendedor efectivo, referencia, identificación de variante/pack/estado, cantidad, precio EUR seleccionado, disponibilidad y portes observados o pendientes.
   - `review_external_candidate` contrasta esos datos con la revisión reciente (como `review_catalog_candidate`, pero admite una ficha externa nueva). Indica `marketplaceId` (`amazon-es`, `pccomponentes`, `ebay-es`), `currency: "EUR"`, `market: "ES-peninsula"`, `revisionId`, `lineId`, `original`, `candidate` (incluyendo `title`, `sellerId` comercial y `availableQuantity` de los packs seleccionados si existe), `operatorConfirmsConditions: true`. Si viene de catálogo, incluye `candidateId` y el PID ofertado; si no, omítelo y usa como `candidate.productId` el ASIN (Amazon), número de anuncio (eBay.es) o slug de la ficha (PcComponentes). Esta clave de ficha no es GTIN. Se devuelve **AGENTE/USUARIO · BÚSQUEDA PÚBLICA** si no procede de catálogo; nunca una atribución a una API ficticia. La herramienta verifica consistencia, no existencia ni autenticidad de ficha, stock o vendedor; no calcula total ni ahorro.
   - `compare_multistore_checkout` recibe esa misma revisión, `scope`, `operatorConfirmsSameContext`, `original`, `alternativeOrders` y `originalAgain`. Las tres fases son A, B y A repetida. B incluye **un total final nuevo de AliExpress para todas las partidas que se quedan** y **un total final de la tienda externa para la partida sustituida** (uno solo si el ámbito es de una línea), con `marketplaceId` por pedido; manifiestos de partidas, hora, moneda/destino y total confirmado igual que arriba. B suma los pedidos completos, no el precio unitario ni una resta de la antigua cesta; portes o importación desconocidos impiden confirmar el total. Un vendedor, variante, cantidad, pack, revisión o ámbito distinto se rechaza. Si A varía, no hay diferencia. Etiqueta **AGENTE/USUARIO · APORTADA**, nunca ahorro garantizado. El resultado permanece en MCP, no cambia tu carrito ni se convierte automáticamente en una oferta del panel.
   - eBay Browse con credenciales autorizadas puede aportar detalles de una variante concreta mediante `getItem` (referencia, aspectos y estimación de disponibilidad, si aparecen). Máximo una ficha por búsqueda sin caché dentro del límite total de cinco llamadas incluido OAuth. El lote de eBay no acredita pack físico y la cantidad estimada no acredita stock exacto; se mantienen pendientes de contraste. No añade pedidos ni API de checkout. La integración se ha probado con respuestas **SINTÉTICAS**; producción y totales multitienda reales siguen pendientes de validación.

El puente comparte el último resultado y las referencias comerciales minimizadas de las líneas seleccionadas y sus candidatos durante cinco minutos como máximo (si se acumulan tandas, hasta la caducidad absoluta de esa tanda) (origen, PID, URL limpia, precio anunciado, resultado de consulta y coincidencia). Las observaciones de fichas se distinguen como **AGENTE/USUARIO · APORTADA**. `ready-for-quote` significa datos aportados coherentes con identidad exacta y disponibilidad suficiente, nunca un ganador ni un ahorro. Las cotizaciones vinculadas se comparan en MCP sin autenticar las observaciones; todavía no hay verificación automática de la ficha ni traspaso extremo a extremo de la cotización al panel. La comparación de una línea no demuestra ahorro para la cesta completa. [Ensayo real y próximos pasos](docs/ENSAYO-CATALOGO-REAL-18-LINEAS-2026-12-26.md).

## MCP independiente

Usa la configuración anterior eliminando `"--extension"` de `args` y la coma que lo precede. Así puedes trabajar sin Chrome y sin servidor HTTP para la extensión. El MCP carga el mismo archivo de proveedores opcionales. Para omitir ese archivo añade `"env": {"TRIMCART_SKIP_LOCAL_ENV": "1"}`. Las variables de entorno que proporciones directamente siguen disponibles.

- `get_status` informa de proveedores y nivel fiscal sin consultar tiendas.
- `compare_product` y `analyze_cart` comparan un producto o una cesta. Para un ejemplo pide «Usa `compare_product` con `{"product":{"title":"BME280"},"demo":true}`». Los importes de entrada en campos `*Cents` son céntimos enteros.
- `optimize_with_custom_offers` calcula solo con las ofertas aportadas, sin consultar catálogos.
- `assist_aliexpress`, `open_aliexpress_review` y `get_aliexpress_review` permiten preparar listas y revisar totales manualmente.

## Diagnóstico y límites

| Síntoma | Qué revisar |
| --- | --- |
| Chrome no encuentra el manifiesto | Selecciona la carpeta que contiene `manifest.json`. Descomprime primero el ZIP. |
| Se abre una página en blanco al hacer doble clic en `sidepanel.html` | El panel no se inicia como un HTML local. Carga la extensión en Chrome y pulsa su icono en una pestaña web. |
| Falta permiso, la cesta está vacía o la página cambió | Pulsa el icono sobre el carrito cargado y comprueba la selección. Si falla la lectura, usa Producto individual y ofertas manuales. |
| Aparece **Sin servidor** | La conexión está habilitada pero falló. Comprueba el proceso, el puerto y `/health`. Ante un fallo de conexión el panel calcula localmente y reintenta en la próxima búsqueda. |
| MCP devuelve `cart: null` o `evidence: null` | Comprueba `bridge` en `get_optimized_cart`. `disabled` indica que falta `--extension`, `unavailable` indica un problema de puerto. Con `connected`, comprueba que el puerto coincida y vuelve a optimizar desde Chrome. |
| No aparece ahorro o hay costes pendientes | Revisa modelo, pack, estado, variante, tiendas habilitadas, portes y filtros. Los portes visibles por línea pueden ser compartidos. El motor evita sumarlos como si fueran pedidos independientes. |

El motor [`@cp/core`](packages/core/) calcula en céntimos y conserva los costes desconocidos como pendientes. En cestas grandes limita las combinaciones evaluadas. La mejor propuesta depende de la cobertura disponible. **Nivel fiscal C** significa que el cálculo aduanero automático está desactivado. Verifica los importes finales, descuentos e impuestos en cada tienda antes de decidir.

## Privacidad y desarrollo

La extensión usa `activeTab`, `scripting`, `storage` y `sidePanel`. Lee la pestaña bajo acción del usuario. No lee cookies, contraseñas, direcciones ni datos de pago. Guarda las preferencias localmente. **Borrar datos del panel** elimina las preferencias y recarga ese panel para descartar la cesta y los formularios. Los resultados enviados previamente al MCP caducan por separado.

Consulta la [política de privacidad](docs/privacy.md), la [especificación](docs/ESPECIFICACION.md) y el [estado del proyecto](docs/ESTADO.md).

```bash
npm run typecheck
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
npm run package
```

Las pruebas E2E usan Chromium y datos SINTÉTICOS; no necesitan una sesión de AliExpress.

Contacto privado y privacidad · Continuous Disintegration · [srm.labs@proton.me](mailto:srm.labs@proton.me)
