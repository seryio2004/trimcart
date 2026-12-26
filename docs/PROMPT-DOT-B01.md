# Dot · B-01 y B-02 · validar la corrección en una cesta real

**Causa de B-01:** las filas 12 y 13 eran productos agotados. AliExpress los pinta con otro componente, sin casilla, precio ni cantidad. El lector los cuenta y los deja fuera, y lo indica en el panel.

**B-02, encontrado al investigarlo:** AliExpress carga la cesta por páginas al bajar. El lector anterior daba por completa una cesta a medias, como la captura de 10 líneas con el contador en 13. Ahora lo rechaza y pide bajar hasta el final.

Detalle y pruebas en [DIAGNOSTICO-B01-2026-12-26.md](DIAGNOSTICO-B01-2026-12-26.md#resolución).

Descarga el [ZIP corregido](../trimcart-B01-corregido.zip) de la raíz del repositorio y comprueba el SHA-256 del final. Usa Solo navegador, sin API, MCP ni claves. Lee AGENTS.md y docs/ESTADO.md. El operador controla la selección en su sesión autorizada. No añadas, elimines ni cambies productos, no abras el checkout y no consultes cookies, tokens, contraseñas, direcciones ni pagos.

1. **Carga parcial:** recarga el carrito y, sin bajar, pulsa Optimizar cesta. Si hay más productos por cargar, debe pedir que bajes y no mostrar totales. Si carga todo de golpe, anótalo como no aplicable.
2. **Cesta completa:** baja hasta el final. Lee la cesta desmarcada, con un producto marcado y con todos. Dos lecturas por estado.
3. Anota en cada estado: contador de la tienda, Continuar, productos y seleccionados del panel, y agotados que indica. Los productos del panel más los agotados deben sumar el contador de la tienda. Confirma visualmente que los agotados lo están.
4. Compara con la tienda cantidad, variante y precio de cada línea.
5. Si algo falla, copia solo el código B01-v2 y para. No propongas omitir filas ni suponer cantidades.
6. Si todo cuadra, continúa con las tandas de catálogo y la comparación multitienda pendientes en INFORME-BETA-2026-12-26.md.

Que el operador restaure su selección. Entrega una tabla anonimizada en una PR nueva, sin HTML, capturas, enlaces, nombres ni identificadores. No cambies código.

SHA-256:
438c49bc151d20848b10bf054ac98f06306d36b922d024502cac67e2481a4ec2  trimcart-B01-corregido.zip
