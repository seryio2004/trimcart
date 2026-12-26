# TrimCart — ensayo de cotizaciones reales de importación en AliExpress

**Fecha:** 26/12/2026 · sesión autenticada del operador, España peninsular, EUR. Ensayo de lectura de resumen antes de pagar. No se realizó ningún pedido.

## 1. Resultado

**Se observó un ahorro real de cotización de 6,05 € en los gastos de importación estimados al reunir en el anuncio B dos módulos anunciados como BME280 3,3 V sin soldar, frente a repartirlos entre dos anuncios de vendedores distintos. BB se midió una vez; AA y AB, dos veces cada uno.**

La comparación más clara es **BB frente a AB**. El subtotal de mercancías y el envío coinciden exactamente, y la única diferencia de precio mostrada está en los gastos de importación:

| Alternativa | Subtotal | Envío | Gastos de importación estimados | Total |
|---|---:|---:|---:|---:|
| BB: 2 unidades del anuncio B | 34,58 € | Gratis | 6,05 € | **40,63 €** |
| AB: 1 unidad del anuncio A + 1 del B | 34,58 € | Gratis | 12,10 € | **46,68 €** |

La diferencia es **6,05 €**, un 12,96 % del total AB. Este resultado es una prueba de cotización real, no una simulación ni un precio calculado desde la API. El resumen mostraba un importe agregado de importación: 12,10 € en AB y 6,05 € en BB. Que uno sea el doble del otro no revela cuántas líneas se declararon, cómo se agruparon o qué código tenían. No se certificó que los módulos fueran físicamente idénticos. No se debe presentar la diferencia como una validación de dos clasificaciones aduaneras legales distintas.

## 2. Productos y condiciones

| Referencia experimental | Anuncio directo | Vendedor | Variante seleccionada | 1 unidad | Precio por unidad en lote de dos observado |
|---|---|---|---|---:|---:|
| A | [1005008728942141](https://es.aliexpress.com/item/1005008728942141.html) | AEAK Store | BME280-3.3v | 14,19 € | 12,59 € |
| B | [1005007306812689](https://es.aliexpress.com/item/1005007306812689.html) | NEVER GIVE UP Store | BME280 3.3V, sin soldar (distinto de la opción Solder) | 20,39 € | 17,29 € en la cesta |

Ambos anuncios mostraban categoría comercial superior 502 en su título de página, modalidad Choice, gestión de envío por AliExpress, mismo plazo anunciado (4–11 de enero) y envío gratis para la variante de prueba. Imágenes de selección: placa morada de formato prácticamente idéntico con pines sueltos. En B se descartó expresamente la opción con pines soldados. No hay GTIN ni referencia única de fabricante de la placa; no se verificó la autenticidad del sensor físico ni el origen o régimen de la declaración real. La similitud anunciada es alta; la equivalencia física exacta sigue pendiente.

**Corrección importante de identidad:** por defecto, ambos anuncios seleccionaban BMP280 3,3 V, no BME280; el método de afiliados devolvió aproximadamente 1,20 € para A, mientras que el BME280 3,3 V elegido costó 14,19 € en la página y cesta. No comparar el precio mínimo sin SKU. B no se devolvió en el API de afiliación en §7 de [CATEGORIAS-E-IDENTIDAD.md](CATEGORIAS-E-IDENTIDAD.md); en su página autenticada el encabezado del programa de afiliados indicaba que el anuncio no era elegible o no estaba disponible para la región en ese canal. Sin embargo, la ficha se abrió normalmente y se pudo añadir la variante comercial al carrito. La ausencia en el API **no** implicaba que el producto hubiera sido retirado.

## 3. Matriz de ensayos efectuados en orden

Se midieron exclusivamente los conceptos visibles del recuadro Resumen en la pantalla `Confirma tu pedido`. Se cambiaron cantidades y selecciones únicamente de dos líneas nuevas de prueba. Los artículos previos permanecieron sin seleccionar, no se escribieron códigos promocionales ni se cambiaron domicilio, logística u otros datos de la cuenta.

| Orden | Composición | Subtotal | Envío | Gastos de importación estimados | Total |
|---:|---|---:|---:|---:|---:|
| 1 | A | 14,19 € | Gratis | 6,05 € | 20,24 € |
| 2 | AA | 25,18 € | Gratis | 6,06 € | 31,24 € |
| 3 | AB | 34,58 € | Gratis | 12,10 € | 46,68 € |
| 4 | B | 20,39 € | Gratis | 6,05 € | 26,44 € |
| 5 | BB | 34,58 € | Gratis | 6,05 € | 40,63 € |
| 6 | AA (repetición) | 25,18 € | Gratis | 6,06 € | 31,24 € |
| 7 | AB (repetición) | 34,58 € | Gratis | 12,10 € | 46,68 € |

No se mostró una línea separada de descuento de arancel ni se introdujo cupón manual; los subtotales ya reflejaban el precio por cantidad cuando aplicaba. Todos los totales cuadran con la suma observada. AA y AB fueron idénticos al repetirlos en la misma sesión. BB se midió una sola vez. La diferencia de 0,01 € entre A y AA debe preservarse; es compatible con redondeos, pero no se dispone del cálculo interno. La variación de precio unitario por cantidad impide atribuir todo el diferencial AB→AA a fiscalidad: 15,44 € de ahorro total, de los que 9,40 € son de subtotal y 6,04 € de gastos de importación. Por eso BB versus AB es el contraste preferente, con subtotal y envío exactamente iguales.

## 4. Qué explicó la propia plataforma

Se abrió el icono de información junto al recuadro de gastos. El texto explica que la tramitación de mercancías de fuera de la UE se cobra una vez por categoría de producto, identificada con código HS, más el IVA aplicable. Extracto breve de la interfaz: «Se cobra una vez por categoría de producto (código HS), más el IVA aplicable.» También indica que para pedidos elegibles la tarifa fija de arancel es 3 € por tipo distinto, y varias unidades del mismo artículo cuentan como un tipo. El texto es una explicación general, no expone el HS concreto de A ni B. El importe de 6,05 € es aritméticamente compatible con (3+2) × 1,21.

Con la documentación primaria [AEAT sobre comercio electrónico desde julio de 2026](https://sede.agenciatributaria.gob.es/Sede/en_gb/aduanas/novedades/2026/abril/30/novedades-comercio-electronico-1-julio.html), [Comisión Europea, Access2Markets](https://trade.ec.europa.eu/access-to-markets/en/news/eu-applies-eu3-customs-duty-item-low-value-e-commerce-consignments) y [acuerdo logístico de AliExpress, anexo §1.14](https://cdn.contract.alibaba.com/terms/b_platform_service_agreement/20240710161002714/20240710161002714.html), una línea declarada no depende únicamente de HS: importan descripción, origen y envío real. Incluso igual servicio/plazo/porte mostrado no garantiza una declaración o paquete común.

## 5. Evidencia y límites de la conclusión

- **Verificado:** AA y AB se reprodujeron en la misma sesión. El contraste con subtotal y envío idénticos es **BB frente a AB**; BB no se repitió. La diferencia de 6,05 € es el valor de uso demostrado para el comprador que compara estas ofertas, siempre sujeto a que la variante coincida con su necesidad.
- **Verificado por inspección:** los anuncios A y B son multivariante; la opción por defecto era BMP280; se seleccionó BME280 3,3 V en ambos. Las fichas se anuncian bajo la misma categoría comercial superior; ésta por sí sola no predice la agrupación de cargos.
- **Sin demostrar:** que dos ofertas de un mismo producto tengan distinto número HS/NC/TARIC ni que la diferencia provenga exclusivamente de ese código. Aunque el origen anunciado y la logística sean similares, hay diferentes vendedores y no se conoce el envío/agrupación efectiva. La identidad física de los módulos no se certificó. No se obtuvo una pareja de anuncios del mismo vendedor con identidad inequívoca que permita aislar esa variable. Se priorizó respetar la disponibilidad del operador y no se extendió el ensayo.
- **Próxima comprobación ideal:** A/C del mismo vendedor y variante, misma logística/origen documentados, comparando AA, AC, CC con repeticiones. Para afirmar cambio de clasificación fiscal exigir código y línea en documentos aduaneros legítimos de ambos anuncios, no una deducción por el precio final.
- **Para TrimCart:** incorporar cotizaciones observadas con subtotales, descuentos, transporte, importación y total explícitos, contexto de destino/variante/fecha y controles repetidos. Etiquetarlas como ahorro de cotización, no como ahorro garantizado ni clasificación fiscal. El buscador de afiliados sigue sin aportar los códigos necesarios. Nunca manipular ni inducir declaraciones aduaneras incorrectas.

Este ensayo es una segunda medición independiente en tiempo y más controlada de la pauta histórica [T2/T3 del 14/12/2026](https://github.com/seryio2004/trimcart/blob/main/docs/discovery.md#8-primer-ensayo-empírico-real-en-checkout-esaliexpresscom-2026-12-14); no se presupone que los importes de diciembre sean permanentes. Para la demo se puede citar el ahorro real de cotización aquí medido y la necesidad de validar la variante, sin afirmar una doble clasificación no probada.

## 6. Registro de seguridad y reproducibilidad

La primera visita sin identificar no mostraba importación cuantificada en la cesta (14,19 €, porte gratis); solicitar el desglose exigía identificarse. El usuario resolvió la comprobación de la plataforma e inició sesión directamente. No se recogieron ni compartieron credenciales, domicilios, identificadores de sesión, pagos ni capturas completas del checkout; esta tabla es la transcripción del recuadro Resumen de las siete lecturas, no una captura redaccionada. No se pulsó Realizar pedido, ni se cambió método de pago o datos de cuenta. Se retiraron únicamente las dos líneas temporales. Antes y después del ensayo, la cabecera de la cesta mostraba **13 artículos y 0 seleccionados**. Las preexistentes no se modificaron. No hubo compra.

## 7. Control A/C del mismo vendedor: no ejecutado

**Búsqueda de candidatos realizada, cotizaciones pendientes (26/12/2026).** Al principio no había una sesión de comprador accesible; más tarde el operador abrió Chrome con su sesión ya iniciada. Se realizó una comprobación acotada de fichas y de los buscadores de tienda, en España y EUR, antes de introducir ninguna línea de prueba. A y B volvieron a mostrar el vendedor documentado en §2, y ambos eran anuncios multivariante.

| Anuncio o tienda inspeccionados | Vendedor confirmado por enlace de tienda | Resultado |
|---|---|---|
| [1005008511564094](https://es.aliexpress.com/item/1005008511564094.html) | HNX DIY Electronic Store, `1100125009` | Ofrece BME280 3,3 V de una unidad; vendedor distinto. |
| [1005001827244148](https://es.aliexpress.com/item/1005001827244148.html) | Javino Store, `5258094` | La ficha archivada de Herramientas se abrió en la sesión; vende BME280 3,3 V, pero tiene vendedor y plazo de entrega diferentes. |
| [1005010220554970](https://es.aliexpress.com/item/1005010220554970.html) | AEAK AEAK Store, `1100036123` | El [archivo externo](https://sv.pricearchive.org/aliexpress.com/item/1005010220554970) sugería un título muy parecido a A; pese al nombre comercial similar, tiene otro ID de tienda, y otro plazo anunciado. No es C. |
| [AEAK Store](https://es.aliexpress.com/store/1102297373) | `1102297373` (A) | La búsqueda interna `BME280` devolvió como único anuncio pertinente `1005008728942141` (A). |
| [NEVER GIVE UP Store](https://es.aliexpress.com/store/1103882519) | `1103882519` (B) | La búsqueda interna `BME280` devolvió como único anuncio pertinente `1005007306812689` (B). |

**Resultado:** ninguno de los candidatos satisface el criterio del mismo vendedor. Esto documenta una limitación de esta búsqueda, no demuestra que tal pareja no exista. No se verificaron los demás controles de identidad, origen y logística una vez descartado el vendedor. No se ejecutó la matriz A/C (ni un contraste sustitutivo B/C): no hay lecturas de checkout nuevas ni una conclusión sobre agrupación en el mismo vendedor. Las siete filas de §3 corresponden exclusivamente al contraste A/B anterior.

**Seguridad:** se abrieron únicamente fichas y buscadores de tiendas, no la cesta ni la pantalla de confirmación. La cabecera mostraba 13 artículos antes y después; no se añadieron o retiraron líneas ni se cambiaron cantidades, selección, cuenta, destino o pagos. No fue necesaria ninguna restauración de cesta. Se cerraron las pestañas temporales y se dejó la portada en la pestaña inicial. No hubo intento de sortear verificaciones ni compra; no se consultaron páginas de cuenta ni datos de dirección/pago y no se conservaron capturas del navegador.

**Protocolo pendiente:** identificar dos anuncios distintos de un mismo vendedor, confirmar la misma variante y cantidad por pack, así como origen anunciado, servicio logístico y condiciones promocionales comparables. La etiqueta Choice no acredita por sí sola el origen ni un envío aduanero común. Con la misma sesión, destino peninsular y EUR, leer subtotal, envío, importación estimada y total para A, AA, C, CC, AC y después AA y AC otra vez. Si falta un control necesario, no hay acceso o aparece una verificación, detenerse sin introducir datos personales ni pulsar pedir/pagar. Mantener intacta la selección anterior y retirar solo las líneas temporales.

Tanto si AC muestra el mismo importe de importación como si muestra uno distinto, registrar el importe, no un número de grupos deducido de él. El resultado sería evidencia de cotización, no de códigos arancelarios. **Nivel fiscal C: sin cálculo aduanero automático.**
