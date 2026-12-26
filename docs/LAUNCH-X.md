# Preparar la demo de TrimCart para X

Esta secuencia enseña qué hace la versión instalable sin depender de un carrito real, credenciales o una tienda disponible. Los importes son del catálogo **SINTÉTICO**, no precios vigentes. No es una comprobación de las bases del reto.

## Antes de grabar

1. Descomprime el ZIP, abre `chrome://extensions`, activa **Modo desarrollador** y usa **Cargar descomprimida** sobre la carpeta que contiene `manifest.json`.
2. En un perfil de prueba, sin carrito ni datos personales, pulsa el icono en una pestaña web normal. Comprueba que indica **Solo navegador**; para esta toma no se usa un servidor.
3. Ensaya una vez. Mantén visibles el origen de los datos y la moneda. Evita capturar pestañas, favoritos o notificaciones personales.

## Una toma de unos 20 segundos

| Tiempo | Acción | Qué debe poder leer quien vea el vídeo |
|---|---|---|
| 0–5 s | Pulsa **Usar carrito de ejemplo**. | Etiqueta **SINTÉTICO** y resumen de la cesta. |
| 5–10 s | Enseña **Mejor combinación** y abre **Productos**. | El total es una estimación; la herramienta propone cambios, no compra por ti. |
| 10–16 s | Abre **Producto individual**. Introduce `BME280`, marca **Catálogo SINTÉTICO** y pulsa **Buscar opción más barata**. | Modelo y origen de la comparación. |
| 16–20 s | Detente en el resultado, sin abrir la tienda. | **3,80 €** en este ejemplo. No es un precio en directo. |

Si no aparece el importe o la etiqueta, repite el ensayo antes de grabar. En las comparaciones normales, un porte desconocido no equivale a envío gratis. Para una URL manual hay que añadir el nombre o modelo; pegarla no lee la ficha.

## Texto sugerido en inglés (borrador)

> I built TrimCart to compare a cart or a single product without treating unknown shipping as free. Here it is running in Chrome with a sample cart and no server. The €3.80 sensor result uses synthetic offers, not live prices.

Enlace opcional al código: <https://github.com/seryio2004/trimcart>. No presentes un recargo observado en un checkout concreto como impuesto universal, ni atribuyas a la demo un ahorro real. Los proveedores en directo y el servidor MCP son funciones aparte; no hacen falta para esta grabación.
