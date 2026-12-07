# Libertad Financiera

PWA en español de Costa Rica para registrar movimientos, deudas, pagos desglosados en capital, intereses y comisiones, y presupuesto. En Android se puede instalar desde el menú de Chrome o mediante el botón de instalación cuando el navegador lo ofrece.

- [Instalación de la bandeja privada y verificación en Android](cloud/README.md)
- [Handoff y requisitos de aceptación](HANDOFF.md)

Ejecute `node --test --test-isolation=none` desde el directorio raíz para probar Gmail, Sheets y la conciliación de CSV con datos sintéticos. Las pruebas no contactan una cuenta Google.

Para repetir la prueba de interfaz, inicie `python3 -m http.server 3000` y, con Playwright y Chromium disponibles, ejecute `node scripts/smoke-browser.cjs`. Se puede indicar el módulo con `LF_PLAYWRIGHT_MODULE` y un Chromium existente con `LF_CHROMIUM`. La prueba usa un perfil móvil aislado y simula las respuestas de Google.


La PWA conserva movimientos, obligaciones y respaldos en el almacenamiento local del navegador. Apps Script puede sincronizar los avisos BAC y catalogar estados de cuenta PDF en Google Sheets privado aunque la PWA esté cerrada. El asistente local responde sobre saldo, presupuesto, intereses y conciliación a partir de los datos guardados. También permite copiar una consulta con un resumen para revisar antes de compartirla.

La aceptación en Android requiere una instalación en la cuenta del propietario y dos ejecuciones observadas del activador. La extracción PDF, la base editable compartida, la conciliación a partir de PDF, la IA integrada y una conexión con el historial personal de Google Wallet siguen pendientes.

## Google Wallet y privacidad

La [API de Google Wallet](https://developers.google.com/wallet/reference/rest) administra pases de emisores. Su referencia pública no ofrece un recurso para consultar el historial personal de pagos con tarjeta. La PWA usa avisos bancarios como evidencia pendiente. Para ampliar la cobertura se requieren formatos verificables del banco.

El respaldo JSON contiene información financiera en texto claro. Manténgalo en almacenamiento privado. Cada instalación guarda sus propios datos en el origen del navegador. Para mover los datos a otro origen, exporte un respaldo y restáurelo allí después de verificar el destino.

## Plan de recuperación
En **Inicio** podés ver el disponible, la meta mensual y el próximo paso. En **Plan → Editar presupuesto y meta** ingresá tus ingresos netos, los gastos esenciales sin cuotas y cuánto querés que quede libre cada mes. Si todavía no definiste una cifra, la meta inicial es cubrir el mes. Registrá las cuotas y los vencimientos en **Deudas**. Las cuotas fuera de planilla forman parte del cálculo; las cuotas en USD usan el tipo de cambio que indiqués.

## Estados de cuenta CSV

En **Movimientos → Importar estado de cuenta CSV**, seleccione el banco e indique un alias estable para la cuenta. Use el mismo alias cada vez que importe movimientos de esa cuenta. El archivo UTF‑8 usa coma como separador y estos encabezados en orden.

```csv
fecha,referencia,moneda,monto,descripcion
2026-05-31,0090,USD,-25.50,"Compra, ejemplo"
2026-06-01,CRED1,CRC,1000.00,Depósito de ejemplo
```

Use fechas ISO, montos positivos para entradas, montos negativos para salidas y referencias de la entidad. Revise los resultados y confirme. Los avisos BAC con coincidencia exacta de referencia, fecha, moneda y monto se vinculan al estado. Las coincidencias ambiguas requieren revisión. Los demás registros se guardan como pendientes de clasificación. El proceso ocurre en el dispositivo y conserva el saldo base.

## Disponible en colones

En **Inicio → Corregir saldo**, escribí el saldo real disponible y tocá **Guardar saldo**. Inicio muestra el monto recién guardado y conserva los movimientos anteriores. Los gastos e ingresos nuevos registrados manualmente en CRC se suman o restan por defecto. Desmarcá esa opción si el movimiento corresponde a otra cuenta. Con Gmail autorizado, una compra BAC en CRC se resta automáticamente si el mensaje indica explícitamente débito y la fecha de la compra es posterior a la fecha del saldo base. Las compras a crédito se registran aparte. Revisá manualmente las coincidencias, los cargos del día del saldo base y los avisos sin información suficiente. Los depósitos sin un formato admitido se pueden registrar desde Inicio.

## Estados de tarjeta BAC y vigencia del saldo

Con Gmail autorizado, la PWA busca adjuntos recientes y muestra la fecha de corte, el vencimiento y los pagos del estado de tarjeta BAC en **Mi plan**. El PDF se lee en el dispositivo. Los montos del corte no modifican automáticamente los saldos de las deudas ni el disponible. Los archivos incompatibles o protegidos pueden quedar sin resumen. Esta lectura requiere que la PWA consulte Gmail con autorización vigente.

Si el saldo base tiene más de dos días, Inicio pide verificarlo antes de calcular cuánto gastar por día. El plan también retiene la sugerencia de abono extra hasta contar con una base reciente.

## Tablero y Android sin conexión

Inicio muestra el saldo, los gastos e ingresos del mes y un listado individual de cuotas vencidas, próximas y sin fecha. En Movimientos podés combinar el tipo, la búsqueda y el mes seleccionado en el tablero. Las compras a crédito aparecen en Gastos y los avisos ambiguos en Por revisar.

La versión web consulta lo guardado sin internet después de cargar la app al menos una vez. La [edición APK](android/README.md) incluye las pantallas en el teléfono y permite importar un respaldo de la versión web para consultar esos datos desde el primer arranque sin conexión.
