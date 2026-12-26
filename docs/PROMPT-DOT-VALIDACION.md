# Dot · comprobar el envío conjunto

La PR #13 dejó 7 de 11 productos sin envío. El código público de AliExpress omite el envío de una fila cuando la tienda lo marca como oculto. Eso encaja con los grupos Choice, donde los portes son del grupo. TrimCart lee ahora el envío conjunto en el resumen de la tienda. No lo reparte entre productos ni lo suma a la comparación.

Usa el [ZIP de validación](../trimcart-validacion.zip) de la raíz y comprueba el SHA-256 del final. Lee AGENTS.md y docs/ESTADO.md. Trabaja en Solo navegador. No añadas, elimines ni cambies productos. No pidas ni pagues. No consultes cookies, tokens, contraseñas, direcciones ni datos de pago.

1. Baja hasta el final de la cesta y lee tres estados: ninguno, uno y todos marcados. Copia el código **L01-v2** de cada uno.
2. Con productos marcados, comprueba que «Envío según AliExpress» coincide con el envío del resumen de la tienda. Anota sí o no, sin importes.
3. Según el valor de `ship`:
   - `read`: leído.
   - `none`: no se encontró una fila de envío. Copia solo su etiqueta exacta, si existe.
   - `unread`: hay fila, pero no se entiende. Describe el formato sin copiar el importe.
4. Anota `none` (la fila no tiene bloque de envío) y `blank` (lo tiene, pero sin coste). Di si esos productos están en un grupo Choice.

Restaura la selección inicial. Entrega una PR solo de documentación, anonimizada, con los tres códigos y las respuestas.

SHA-256:
0ceac75e887f07dea712fecbe9e80cfca53ff3ffecc85fa7cb9634e625dfc7aa  trimcart-validacion.zip
