# Dot · cerrar la validación de la beta

La PR #12 confirmó B-01 y B-02. Quedaba cotejar las líneas una a una y el envío aparecía pendiente en 7 de 11.

- **Envío (B-03):** AliExpress pone juntos el coste y la fecha de entrega, sin espacio, y el lector los leía como un solo texto. Corregido y contrastado con el componente original de la tienda.
- **Cotejo automático:** el panel compara selección y subtotal con el resumen de AliExpress. En la auditoría, «Comprobación de lectura» da un código L01-v1 sin importes ni datos de productos. Ya no hace falta leer cada fila con el lector de accesibilidad.

Usa el [ZIP de validación](../trimcart-validacion.zip) de la raíz y comprueba el SHA-256 del final. Lee AGENTS.md y docs/ESTADO.md. El operador controla la sesión y la selección. No añadas, elimines ni cambies productos. No pidas ni pagues. No consultes cookies, tokens, contraseñas, direcciones ni datos de pago.

## 1. Lectura, en Solo navegador

1. Con la cesta cargada hasta el final, lee tres estados: ninguno, uno y todos marcados. Copia el código L01-v1 de cada uno.
2. Comprueba en cada código:
   - `lines + soldout = rows`, y `rows = total`.
   - `selected = store`.
   - `price` y `item` iguales a `lines`.
3. Con productos marcados, anota si `subtotal` es `match`. Si sale `differs`, indica solo si el resumen muestra descuentos, envío o importación. No es un fallo por sí mismo.
4. Anota `free`, `paid`, `other` y `none`. Si `other` no es 0, describe el tipo de texto sin copiar importes: por ejemplo «gratis a partir de un mínimo».
5. Pide al operador que compare con la tienda tres líneas al azar de Productos: variante, cantidad, precio y envío.

## 2. Catálogo y tiendas, si la lectura cuadra

1. Con la API local y claves autorizadas, si están disponibles, prueba dos tandas. Respeta las pausas y el límite de cinco consultas. Si no hay claves, anótalo y sigue.
2. Busca una alternativa equivalente en Amazon.es, PcComponentes o eBay.es. Contrasta variante, pack, estado, vendedor, disponibilidad y envío.
3. Si es exacta, compara A/B/A con totales completos, sin comprar. Un resultado sin ahorro es válido. Si faltan costes o A cambia, no hay diferencia que informar.

Restaura la selección inicial. Entrega una PR solo de documentación, anonimizada, con los códigos, las incidencias por gravedad y una recomendación: **publicar**, **publicar con límites** o **no publicar**.

SHA-256:
11863ed7381071d741cb7572c10bf32decad0fbdfb63cc349ae3f0b82f08db17  trimcart-validacion.zip
