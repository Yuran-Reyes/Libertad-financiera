# Libertad Financiera

PWA en español de Costa Rica para registrar movimientos, deudas, pagos a capital y presupuesto. En Android se puede instalar desde el menú de Chrome o mediante el botón de instalación cuando el navegador lo ofrece.

- [Instalación de la bandeja privada y verificación en Android](cloud/README.md)
- [Handoff y requisitos de aceptación](HANDOFF.md)

Ejecute `node --test --test-isolation=none` desde el directorio raíz para probar el proceso de Gmail y Sheets con datos sintéticos. Las pruebas no contactan una cuenta Google.

La PWA conserva movimientos, obligaciones y respaldos en el almacenamiento local del navegador. Apps Script puede sincronizar los avisos BAC y catalogar estados de cuenta PDF en Google Sheets privado aunque la PWA esté cerrada. El asistente actual ejecuta reglas locales y permite copiar una consulta con un resumen para revisar antes de compartirla.

La aceptación en Android requiere una instalación en la cuenta del propietario y dos ejecuciones observadas del activador. La extracción PDF, la base editable compartida, la conciliación de estados de cuenta, la IA integrada y una conexión con el historial personal de Google Wallet siguen pendientes.

## Google Wallet y privacidad

La [API de Google Wallet](https://developers.google.com/wallet/reference/rest) administra pases de emisores. Su referencia pública no ofrece un recurso para consultar el historial personal de pagos con tarjeta. La PWA usa avisos bancarios como evidencia pendiente. Para ampliar la cobertura se requieren formatos verificables del banco.

El respaldo JSON contiene información financiera en texto claro. Manténgalo en almacenamiento privado. Cada instalación guarda sus propios datos en el origen del navegador. Para mover los datos a otro origen, exporte un respaldo y restáurelo allí después de verificar el destino.
