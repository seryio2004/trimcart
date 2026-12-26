# Diagnóstico B-01 — recaptura real de AliExpress España (26/12/2026)

## Alcance

Se siguió PROMPT-DOT-B01.md (retirado) desde la revisión `a0d8b09c8cb1083a2bceb8b18b7229ee946ce963`. Se utilizó el ZIP de diagnóstico indicado, verificado por SHA-256:

`9378953791d04f7b97c902b44d8b1b16f30ffb8cc97c2176594c080eb9bd1bae`

Extensión diagnóstica MV3 0.1.0, cargada como instalación separada, modo **Solo navegador**, sin API, MCP ni claves. Se conservaron las instalaciones previas. El operador estuvo presente en una sesión autenticada de AliExpress España y realizó las selecciones. No se añadieron ni eliminaron artículos, ni se alteraron cantidades. No se abrió checkout ni se realizó pedido o pago.

## Resultados reales

| Estado | Contador de AliExpress | Indicador Continuar | Panel TrimCart | Reproducibilidad |
| --- | ---: | ---: | --- | --- |
| Inicial, desmarcada | 13 | 0 | Sin snapshot completo ni contador válido; B-01 | 2/2 fallos |
| Selección parcial | 13 | 1 | Sin snapshot completo ni contador válido; B-01 | 2/2 fallos |
| Selección completa | 13 | 11 | Sin snapshot completo ni contador válido; B-01 | 2/2 fallos |
| Restauración | 13 | 0 | Sin recaptura adicional; selección original comprobada | Restauración verificada |

Se esperó a que la tienda reflejara el estado de selección antes de cada lectura. En cada estado fallido se repitió la recaptura una vez, conforme al protocolo. El contador de la tienda, el indicador Continuar y la posición DOM del lector no se interpretan como cantidades de una misma clase.

**Código idéntico en los seis intentos:**

```text
B01-v1 row=12/13 qty=missing controls=0 qtyBox=0 rowBox=1 selection=unknown disabled=0 item=0 price=0 sku=0 group=0 nested=0
```

## Observación e interpretación

| Comprobación solicitada | Resultado |
| --- | --- |
| Correspondencia inequívoca entre posición DOM y fila visual | Desconocida |
| Naturaleza de la fila (comprable, no disponible, duplicada u otra sección) | Desconocida |
| Control de cantidad visible | Desconocido |
| Control editable | Desconocido |
| Fila marcable | Desconocida |

`qty=missing` y `controls=0` indican que el lector no encontró el control de cantidad esperado; no demuestran su ausencia visual. `rowBox=1` indica la existencia de un rectángulo de diseño, no visibilidad efectiva. `selection=unknown` no permite tratar la fila como desmarcada. Los indicadores de producto, precio, SKU y grupo a cero tampoco certifican que el nodo no sea una fila comercial.

**Conclusión:** B-01 se reproduce incluso sin selección; no depende de marcar toda la cesta en esta sesión. El nodo correspondiente a la posición DOM 12/13 sigue sin identificarse inequívocamente. No se ha demostrado la causa raíz. No se propone omitir la fila, asignar cantidad 1 ni deducir su naturaleza de los contadores.

## Cierre

La selección original se restauró y se comprobó `Continuar (0)`; el contador de artículos permaneció en 13. No se consultaron cookies, tokens, contraseñas, direcciones ni pagos. No se adjuntan HTML, capturas, identificadores, enlaces de artículos, nombres, valores de campos ni datos personales de la cesta. No se intentaron las tandas ni A/B/A después del fallo, de acuerdo con el prompt.

**Estado:** B-01 continúa bloqueando la validación real de cestas grandes. Antes de corregir selectores debe obtenerse evidencia positiva y anonimizada que distinga la fila comercial de otros elementos del DOM, y reproducirse esa estructura en un fixture. El siguiente ensayo debe comprobar desmarcado, parcial y completo, sin inventar cantidades ni descartar artículos válidos.

Sin cambios de código ni de landing. Diagnóstico realizado sin commits; publicación documental posterior mediante PR por petición del autor.

## Resolución

**Causa demostrada (26/12/2026).** Se revisó el código público de la página del carrito (`ae-dida/shoppingcart` 1.0.70), sin sesión.

- Un producto agotado usa un componente propio: `.cart-product.activity_cart_invalid_product` dentro de `.cart-product-wrap-group-invalid`. No tiene casilla, precio, cantidad ni tienda, y su título no es un enlace.
- Al ejecutar ese componente original con datos inventados (11 filas normales y 2 agotadas), el lector anterior devolvió **el mismo código que la cesta real, carácter por carácter**. Encaja con el contador 13 y Continuar 11.

**Segundo fallo, B-02.** La lista se carga por páginas al bajar. Con el componente original y páginas pendientes, el lector anterior aceptaba 10 filas como cesta completa. Es compatible con la primera captura real, de 10 líneas con el contador en 13. Los totales de una cesta así no son fiables.

**Corrección**

- Una fila sin cantidad solo queda fuera si la tienda la marca como no disponible y no se puede seleccionar. Se cuenta y se muestra en el panel. Cualquier otra fila ilegible sigue bloqueando la lectura.
- No hay totales sin prueba de cesta completa: el nodo que la tienda añade al terminar la lista, o un contador que coincida con las filas.
- El límite de 50 cuenta productos comprables.

Con el componente original, el lector nuevo da 11 productos y 2 agotados, y rechaza la lista parcial. **Pendiente:** completar la [validación de la beta](PROMPT-DOT-VALIDACION.md). B-01 y B-02 ya se confirmaron en la [cesta real](VALIDACION-B01-B02-2026-12-26.md). Si AliExpress cambia la página, el lector se detiene en lugar de calcular con datos incompletos.
