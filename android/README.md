# Libertad Financiera para Android

Versión para Android 8 o posterior. El paquete incluye el tablero, los movimientos, el plan y la consulta sin internet. Los datos guardados en la edición 1.0 permanecen en su sitio al instalar la 1.1 si ambas APK tienen la misma firma. En una primera instalación, **Ajustes → Restaurar respaldo** permite abrir el JSON exportado de la versión anterior.

## Conectar Google desde el APK

El botón **Sincronizar** del APK abre el consentimiento oficial de Google Play. La app solicita lectura de Gmail y, cuando configuraste una hoja, lectura de Google Sheets. La cuenta de Google debe ser la misma a lo largo de las sincronizaciones para mantener separados los datos. El acceso queda en memoria del proceso nativo y la app vuelve a solicitarlo en segundo plano durante el uso, cuando Google lo permite. Al quedar sin internet se siguen mostrando los datos guardados. Un teléfono sin servicios de Google Play puede usar el modo local.

### Configuración única del proyecto de Google

En el proyecto de Google Cloud destinado a Libertad Financiera, habilitá Gmail API y, si usás la hoja privada, Google Sheets API. Creá un cliente OAuth de tipo **Android** para el paquete `cr.libertadfinanciera.offline` y el SHA-1 del certificado que firma la APK. Si la publicación de OAuth está en pruebas, agregá al propietario como usuario de prueba. El APK no incluye una clave OAuth ni acepta contraseñas. Los permisos de Gmail están sujetos a las reglas de verificación y publicación de Google.

La recopilación programada de la hoja sigue en el Apps Script privado ya instalado. La APK consulta esa hoja si está configurada. Gmail y el procesamiento de PDF del dispositivo requieren conectividad y autorización vigente. La conexión lee avisos y determinados estados de tarjeta, no obtiene el saldo en tiempo real directamente de BAC.

## Compilar y firmar

Se necesitan Java, Gradle 8.11.1, Android SDK Platform 35 y Build Tools 35.0.0. Configurá `ANDROID_HOME`, `LF_ANDROID_BUILD_TOOLS`, `LF_ANDROID_KEYSTORE` y `LF_ANDROID_OUTPUT`. Proporcioná `LF_ANDROID_SIGNING_PASSWORD` como variable de entorno. El almacén privado usa el alias `libertad`. Conservá la misma clave para instalar actualizaciones sobre la versión anterior.

Ejecutá `android/build-apk.sh`. El script compila, firma y verifica la APK. El certificado puede inspeccionarse con `apksigner verify --print-certs`. Para repetir la prueba de interfaz, extraé `assets/web` de la APK y ejecutá `node scripts/smoke-offline-apk.cjs RUTA/assets/web` con Playwright y Chromium disponibles.

Para probar qué rutas de Google admite el APK sin una cuenta real, compilá `NativeApiPaths.java` junto con `android/test/cr/libertadfinanciera/offline/NativeApiPathsTest.java` y ejecutá la clase `cr.libertadfinanciera.offline.NativeApiPathsTest`.

### Si Google cierra el consentimiento

La versión 1.1.1 muestra el código de Google cuando se recibe uno. El código 10 indica un problema de configuración. Verificá el cliente Android, el certificado SHA-1 de esta APK y el proyecto que habilita Gmail. Si Android devuelve la ventana cerrada sin detalles, observá el mensaje que muestra Google antes de salir. La hoja privada es opcional para conectar Gmail.

### Historial de Gmail en el APK

La búsqueda inicial abarca 45 días. Los avisos históricos BAC autenticados y sin coincidencias entran en **Por revisar** sin modificar el saldo. Después de una búsqueda completa, el APK consulta los cambios desde la última pasada con una ventana de solapamiento. **Buscar últimos 45 días** reinicia esa búsqueda. El resultado distingue correos encontrados, avisos reconocidos, registros existentes y nuevos.

## Actualizar desde Android

La versión 1.1.3 comprueba periódicamente las publicaciones al abrir la app. **Ajustes → Buscar actualización** comprueba en ese momento. Si hay una nueva versión, podés descargarla y confirmar la instalación en Android. Cuando el sistema lo solicite, permití que Libertad Financiera instale actualizaciones. La actualización usa el mismo paquete y conserva los datos.

Para publicar una compilación destinada al actualizador, colocá la APK firmada en la rama `apk-distribucion` bajo `android-vX.Y.Z/Libertad-Financiera.apk` y actualizá `android-update.json` en el mismo commit. El manifiesto incluye las claves `tag`, `name`, `digest` con prefijo `sha256:` y `url`. Conservá la firma e incrementá `versionCode`. La app comprueba el SHA-256, el paquete, la versión y el certificado instalado antes de abrir el instalador.

Desde 1.1.4, el APK revisa si toca consultar Gmail cuando vuelve a primer plano y vuelve a consultar al recuperar internet. Conserva el consentimiento de Google y pide una renovación silenciosa si vence la sesión. La consulta de la hoja con el APK cerrado sigue dependiendo del activador privado instalado.

Desde 1.1.5, la primera sincronización vuelve a verificar los avisos recientes de BAC para mostrar las compras autenticadas en **Gastos**. Si el aviso no demuestra que la compra fue de débito, aparece como gasto registrado pero no se resta automáticamente del disponible. Los SINPE y los avisos sin clasificación segura se mantienen separados.

Con un respaldo anterior, **Ajustes → Recuperar datos del plan** completa datos faltantes del presupuesto y de las deudas conservando el saldo y los movimientos guardados en el APK. El historial anterior permanece en el respaldo.

Desde 1.1.6, la APK recupera automáticamente avisos recientes de SINPE recibido. Un aviso BAC autenticado y aplicado aparece en **Movimientos → Ingresos**. En colones, se suma al disponible cuando es posterior al saldo base. Para saldos confirmados en versiones anteriores sin hora, la APK señala las transferencias del mismo día que podrían estar incluidas. La captura de este formato se ejecuta al sincronizar Gmail desde la APK.

Desde 1.1.7, si Gmail rechaza el token al comprobar la cuenta (401), Android intenta renovarlo una vez sin pedir autorización de nuevo. Si la comprobación sigue fallando, Ajustes muestra el código de Gmail. Un 403 requiere revisar la habilitación de Gmail API y el acceso de lectura en el proyecto asociado al cliente Android. La verificación sigue impidiendo mezclar dos cuentas en el mismo historial.

Desde 1.1.8, los avisos BAC con asunto «Notificación Transacción SINPE MOVIL» también se reconocen como ingresos cuando el cuerpo confirma que la transferencia fue recibida y aplicada. Al actualizar, el APK vuelve a revisar los SINPE recientes de BAC.

Desde 1.1.11, el botón **Actualizar a…** del tablero descarga y verifica el APK, y abre el instalador de Android. Si el sistema pide habilitar la instalación desde Libertad Financiera, la descarga continúa al volver. Android presenta su confirmación de instalación. El tablero también ofrece recuperar el plan desde un respaldo cuando en el teléfono faltan las deudas.

Desde el APK base 1.1.12, **Actualizar app** descarga contenido firmado, lo guarda en almacenamiento privado y recarga el tablero dentro de la misma pantalla. El origen de los datos locales se conserva. El APK anterior necesita migrar una vez a esta base para obtener el nuevo actualizador. Los cambios en código nativo, permisos o servicios requieren una nueva base de Android.

Para preparar una publicación de contenido, compilá un APK con las pantallas que querés publicar y ejecutá `android/build-content-update.sh APK BASE VERSION DESTINO` con las mismas variables de firma que usa `build-apk.sh`. Publicá el ZIP y el manifiesto generado en la rama de distribución. El manifiesto identifica una base compatible. La firma de los bytes y los metadatos dentro del ZIP se comprueban antes de cambiar la versión activa.
