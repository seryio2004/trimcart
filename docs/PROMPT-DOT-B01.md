# Dot · B-01 · recaptura de AliExpress España

Descarga el [ZIP de diagnóstico](../trimcart-B01-diagnostico.zip) de la raíz del repositorio. La revisión de la PR #10 por sí sola no incluye esta función. Comprueba el SHA-256 del final del documento antes de cargar la carpeta descomprimida en Chrome. Usa Solo navegador, sin API, MCP ni claves. Distingue la instalación de prueba de las anteriores. Lee AGENTS.md, docs/ESTADO.md, docs/PLAN.md y docs/ESPECIFICACION.md.

Con el operador presente, en su sesión autorizada, deja que él controle la selección. No añadas ni elimines productos, no cambies cantidades, no avances al checkout. Si falta acceso o aparece una comprobación, para y documenta el bloqueo. No consultes cookies, tokens, contraseñas, direcciones ni pagos.

1. Anota los contadores agregados de la tienda y del panel en el estado inicial. Pide al operador que pruebe primero una selección parcial y luego la selección completa. Espera a que termine la carga antes de cada lectura. Si falla, repite una sola vez.
2. En cada fallo de cantidad abre «Diagnóstico de la fila» y copia solo la línea B01-v1. No envíes HTML, capturas, identificadores, enlaces, nombres, valores de campos ni datos personales. Si no aparece el diagnóstico, anota la versión del paquete y el tipo de error.
3. Comprueba visualmente si la posición indicada por el lector corresponde a una fila comprable, una fila no disponible, un duplicado o una sección distinta. La posición DOM puede diferir del orden visual. Si no puedes confirmarlo, indica «desconocido». Describe solo si hay control de cantidad visible, si es editable y si la fila se puede marcar. No deduzcas la causa por el contador.
4. Que el operador restaure su selección inicial. Devuelve una tabla por estado con los contadores, el código, la observación y la reproducibilidad. No cambies código. Si falla, no continúes con las tandas ni con A/B/A.

Los indicadores rowBox y qtyBox solo señalan la existencia de un rectángulo de diseño. No prueban visibilidad efectiva. selection=unknown indica ausencia de evidencia, no una fila desmarcada. disabled se refiere a la casilla de selección. No propongas omitir filas ni usar cantidad uno por defecto.
9378953791d04f7b97c902b44d8b1b16f30ffb8cc97c2176594c080eb9bd1bae  trimcart-B01-diagnostico.zip
