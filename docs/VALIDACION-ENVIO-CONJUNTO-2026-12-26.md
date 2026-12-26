# Validación real L01-v2 — envío conjunto de AliExpress

Fecha: 26/12/2026, 21:26–21:30 CET. Protocolo [PROMPT-DOT-VALIDACION.md](PROMPT-DOT-VALIDACION.md), main `6fda5138170c2cb09e508dda9f1d806d7fa8c5bc`.

## Preparación

- ZIP de raíz `trimcart-validacion.zip` SHA-256 `0ceac75e887f07dea712fecbe9e80cfca53ff3ffecc85fa7cb9634e625dfc7aa` verificado. 12 archivos de la instalación de prueba cotejados con el ZIP, extensión recargada individualmente en Chrome Windows (MV3 0.1.0; activeTab, scripting, storage, sidePanel). Versión previa preservada.
- **Solo navegador**, nivel fiscal C. Cesta real de 13 filas. Selección inicial cero. Cargada hasta el final antes de las lecturas; no se modificaron líneas, cantidades ni variantes. Se usaron exclusivamente las casillas de selección temporal, con el permiso del operador para ejecutar el ensayo autónomamente. No se pulsó Continuar, pedir o pagar, ni se consultaron credenciales, cookies, direcciones ni datos de pago.
- Se omiten todos los importes, títulos, identificadores y datos de productos del carrito y no se adjuntan capturas.

## 1. Tres lecturas reales

| Estado | Código exacto L01-v2 | Envío según AliExpress coincide con la fila de tienda |
| --- | --- | --- |
| Ninguno | `L01-v2 rows=13 total=13 end=1 lines=11 soldout=2 selected=0 store=0 price=11 sku=10 item=11 free=1 paid=3 other=0 blank=0 none=7 ship=none subtotal=unknown` | No aplicable: no había fila «Envío» en el resumen, solo «Estimación total». |
| Uno (línea Choice sin porte individual) | `L01-v2 rows=13 total=13 end=0 lines=11 soldout=2 selected=1 store=1 price=11 sku=10 item=11 free=1 paid=3 other=0 blank=0 none=7 ship=read subtotal=match` | **Sí**, importe de pago: coincidencia visual exacta. |
| Todos | `L01-v2 rows=13 total=13 end=1 lines=11 soldout=2 selected=11 store=11 price=11 sku=10 item=11 free=1 paid=3 other=0 blank=0 none=7 ship=read subtotal=match` | **Sí**, importe de pago: coincidencia visual exacta. |

Los tres diagnósticos cumplen `rows = total = 13`, `lines + soldout = 11 + 2 = 13`, `selected = store`, `price = item = lines`. En el estado individual `end=0` se registró tras volver desde el final de la cesta al grupo Choice; no faltaban filas, los recuentos completos coinciden y la aplicación aceptó la lectura. Con selección, el subtotal también coincide. En ninguno, no hay subtotal comprobable ni fila de envío; no se convierte ausente en cero. No se observó `ship=unread`. En ambos estados seleccionados, la etiqueta exacta de la tienda es «Envío» y el panel muestra «Envío según AliExpress». La selección total incluye también una indicación separada de descuento extra y el envío muestra un importe de ahorro auxiliar; no se confundió este último con el porte del resumen.

## 2. Bloques de envío y Choice

- En las tres lecturas: `free=1 paid=3 other=0 blank=0 none=7`; las once filas se reparten entre esas categorías. Ninguna fila con bloque vacío.
- **Sí, las siete filas `none` pertenecen al grupo Choice.** Comprobado visualmente recorriendo la lista en cuatro vistas solapadas, desde cabecera «Choice / Enviado por AliExpress» y aviso de envío gratis condicionado a un mínimo hasta el grupo de dos no disponibles; no hay otra cabecera intermedia. Las primeras cuatro líneas del grupo de vendedores muestran un envío propio; las siete de Choice no lo muestran. El recuento coincide con el código. Esto da soporte directo a la explicación del envío de grupo en esta cesta, sin inferir detalles internos no visibles.
- Para una sola línea Choice (sin envío individual) se mostró el envío conjunto de pago de la selección, y también para las once líneas conjuntamente. El panel advirtió que la cifra puede cambiar al retirar productos; en la selección total señaló explícitamente que siete de once no muestran un envío propio. Los totales finales de comparación permanecen pendientes, no se inventan los costes por línea ni se comunica ahorro.
- No se ha certificado el precio de checkout ni las reglas internas de logística, el caso de envío conjunto gratis con selección, la extrapolación a otras cestas ni una optimización real de catálogo.

## 3. Cierre

**PASA el ensayo L01-v2 de lectura del envío conjunto (2/2 estados seleccionados coincidentes, 3/3 conteos).** B-03, en el alcance del resumen del carrito de esta cesta, queda cerrado: los siete portes sin coste propio son Choice y el agregado está leído y coincide. No es un cierre de cotización fiscal ni de optimización; nivel fiscal C y recomendación de beta experimental asistida de la PR #13 se mantienen.

Restaurada selección inicial: tienda `Continuar (0)`, 13 filas; recaptura final del panel 0/11 y dos no disponibles, sin envío conjunto residual. No se compró, inició checkout, alteraron productos ni ejecutó catálogo real. Sin cambios de código ni despliegue. Pruebas automáticas previas reportadas en ESTADO (222 y 28 E2E); este ensayo es validación en vivo del ZIP, no una nueva ejecución de las suites.
