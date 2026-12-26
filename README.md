# TrimCart

![TrimCart — Tu carrito de AliExpress, por menos](docs/trimcart-hero.png)

TrimCart compara una cesta de AliExpress España o un producto individual en euros. El panel de Chrome muestra alternativas, costes pendientes y una lista de compra por tienda. Tú revisas las ofertas y haces cualquier cambio en la tienda. La extensión nunca modifica la cesta ni inicia pedidos o pagos.

![Caso real medido el 14/12/2026: dos BME280 en dos vendedores (16,71 €) frente al mismo anuncio (10,41 €, −38 %)](docs/trimcart-customs.png)

**Para empezar basta con la extensión.** La API y el servidor MCP son opcionales. El modo predeterminado es **Solo navegador**, también al actualizar desde una versión que solo guardaba la dirección del servidor.

| Qué quieres hacer | Qué necesitas | Qué debes activar |
| --- | --- | --- |
| Leer la cesta, comparar ofertas manuales o probar el ejemplo | [Extensión](#instalar-la-extensión) | Nada |
| Buscar en catálogos de AliExpress o eBay sin asistente | [API local](#api-local-sin-mcp) y [credenciales](#proveedores-opcionales) del comercio | Conexión en el panel |
| Consultar desde un asistente la última cesta del panel | [MCP con puente](#mcp-con-puente-a-chrome) | `--extension` y conexión en el panel |
| Comparar productos que das al asistente sin abrir Chrome | [MCP independiente](#mcp-independiente) | Cliente MCP por stdio |

> **¿Necesito claves de API hoy?** En **Solo navegador** no necesitas claves ni servidor para leer tu cesta de AliExpress, capturar fichas en 1 clic o comparar ofertas manuales. **Hoy**, para la búsqueda automática en los catálogos de AliExpress (y eBay), **sí es necesario** solicitar tus propias claves de API y levantar la API local.  
> **★ Meta — 100 estrellas en GitHub:** si el repositorio llega a **100 ★**, me plantearé subir TrimCart a la Chrome Web Store y alojar la API en mi servidor para que nadie tenga que solicitar su propia API de AliExpress.

## Instalar la extensión

Usa Chrome de escritorio 116 o superior. Si ya tienes **`comparador-precios-extension.zip`**, descomprímelo en una carpeta permanente y salta al paso 1. Para usar solo ese paquete no necesitas Node.js.

Para compilar desde el repositorio instala Node.js 22 o superior y npm. Ejecuta los comandos de esta guía desde la raíz del proyecto. Si ya tienes una copia, empieza por `npm ci`.

```bash
git clone https://github.com/seryio2004/trimcart.git
cd trimcart
npm ci
npm run build
```

1. Abre `chrome://extensions` y activa **Modo desarrollador**.
2. Pulsa **Cargar descomprimida** y elige `apps/extension/dist/` o la carpeta extraída que contiene directamente `manifest.json`.
3. Fija TrimCart en la barra de Chrome. Pulsa el icono en una pestaña web normal para abrir el panel.
4. Comprueba que aparece **Solo navegador**. Pulsa **Usar carrito de ejemplo**. Deberías ver propuestas, un total en euros y el origen **SINTÉTICO**.

Para actualizar una instalación desde el código, recompila, pulsa **Recargar** en la tarjeta de TrimCart y vuelve a abrir el panel. Para distribuir una copia local ejecuta `npm run package`. El ZIP contiene únicamente la extensión. La API y el MCP necesitan el repositorio y las dependencias instaladas.

## Solo navegador

En este modo el panel ejecuta el motor en Chrome sin contactar con la API ni con MCP. Visitar tiendas y abrir enlaces sí requiere conexión a internet.

### Comparar una cesta

1. Abre [el carrito de AliExpress España](https://es.aliexpress.com/p/shoppingcart/index.html), selecciona los productos y espera a que se carguen. Pulsa el icono de TrimCart en esa pestaña para conceder acceso puntual e iniciar la lectura.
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

Si el puerto está ocupado, usa por ejemplo `PORT=8788 npm run dev:api` en Bash y cambia la dirección del panel a `http://127.0.0.1:8788`. En PowerShell ejecuta `$env:PORT = "8788"` antes de iniciar la API.

La API y el puente MCP escuchan en el propio equipo. Ejecuta el servidor en el equipo donde usas Chrome. El panel solo admite direcciones HTTP en `127.0.0.1` o `localhost`.

### Proveedores opcionales

Crea `apps/api/.env` copiando [la plantilla](apps/api/.env.example) **solo si aún no existe**. Configura únicamente los proveedores autorizados que vayas a usar. Quita el prefijo de comentario de las variables elegidas y reinicia el proceso de API o MCP después de editar el archivo. Nunca incluyas claves en el panel, el ZIP o Git.

| Proveedor | Configuración en `apps/api/.env` | Prueba con acceso al proveedor |
| --- | --- | --- |
| AliExpress Open Platform | `ALIEXPRESS_GATEWAY=open-platform`, `ALIEXPRESS_APP_KEY` y `ALIEXPRESS_APP_SECRET` de una aplicación autorizada | `npm run aliexpress:check -w apps/api` |
| [eBay Browse](docs/ebay-credenciales.md) | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_MARKETPLACE_ID=EBAY_ES` y `EBAY_ENV=sandbox` para pruebas o `production` con claves de producción | `npm run ebay:check -w apps/api` |

Para buscar en AliExpress usa una consulta real con el catálogo sintético desmarcado. La búsqueda se limita al contexto de España peninsular. TrimCart realiza hasta cinco consultas a AliExpress por análisis. Si se alcanza el límite, en **Productos** pulsa **Buscar primero** en una línea omitida para darle prioridad en un nuevo análisis. El orden de la cesta se conserva. La búsqueda prioriza el GTIN o la marca y el MPN. Si solo tiene un título largo, extrae hasta tres términos para buscar y conserva el título completo para comprobar la equivalencia.

eBay puede recibir consultas incluso durante la demo si está configurado y habilitado. Para una prueba completamente local usa **Solo navegador**.

La afiliación de AliExpress es opcional. Requiere un `ALIEXPRESS_TRACKING_ID` autorizado y `ALIEXPRESS_AFFILIATE_LINKS=enabled`. El panel identifica los enlaces de afiliado y ofrece acceso directo alternativo.

## MCP con puente a Chrome

El proceso MCP puede servir también la API. **Detén la API independiente** con Ctrl+C si usa el mismo puerto. Necesitas el repositorio compilado con `npm run build` y un cliente que admita servidores MCP por stdio.

1. Añade esta entrada a la configuración de servidores de tu cliente, conservando las demás. Sustituye la ruta por la ruta absoluta de `apps/mcp/cli.js`. Si el cliente no encuentra `node`, usa la ruta que imprime `node -p "process.execPath"`. En Windows puedes usar barras `/` en la ruta JSON.
2. Reinicia el cliente o recarga sus servidores MCP. El cliente inicia el proceso y debe mantenerlo activo.
3. Sigue los pasos para [conectar el panel](#conectar-el-panel). Optimiza una cesta desde la extensión. Busca el aviso **Resultado disponible en el MCP durante 5 min.**
4. Pide al asistente «Usa `get_optimized_cart` y muéstrame los enlaces, el ahorro y los costes pendientes». Solo se comparte el último resultado de **Carrito** de ese proceso. **Producto individual** no lo actualiza.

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

El puente escucha en `127.0.0.1:8787`. Para elegir otro puerto añade `"env": {"ALICART_PORT": "8788"}` como propiedad de `trimcart` junto a `args` y ajusta la dirección del panel. El resultado se guarda en memoria hasta cinco minutos, hasta que otra cesta lo sustituya o hasta que termine el proceso. Los datos que ya haya recibido el asistente se rigen por la configuración de tu cliente.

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
| Falta permiso, la cesta está vacía o la página cambió | Pulsa el icono sobre el carrito cargado y comprueba la selección. Si falla la lectura, usa Producto individual y ofertas manuales. |
| Aparece **Sin servidor** | La conexión está habilitada pero falló. Comprueba el proceso, el puerto y `/health`. Ante un fallo de conexión el panel calcula localmente y reintenta en la próxima búsqueda. |
| MCP devuelve `cart: null` | Comprueba `bridge` en `get_optimized_cart`. `disabled` indica que falta `--extension`, `unavailable` indica un problema de puerto. Con `connected`, comprueba que el puerto coincida y vuelve a optimizar desde Chrome. |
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

Para trabajar en el panel, `npm run dev:ext` recompila al guardar. Recarga la extensión en Chrome para aplicar los cambios. Las pruebas E2E usan Chromium y datos SINTÉTICOS.
