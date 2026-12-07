# Android sin conexión

El APK incluye el tablero, el historial y el plan en el teléfono y está dirigido a Android 8.0 o posterior. Se puede abrir aunque nunca haya tenido una conexión. Guarda datos en el almacenamiento de la aplicación y su manifiesto carece del permiso de internet.

Para trasladar los datos ya guardados, abrí **Ajustes → Exportar respaldo** en la versión web. En el APK seleccioná **Ajustes → Restaurar respaldo** y elegí ese archivo JSON. Mantené el archivo en una carpeta privada. Restaurar reemplaza los datos de esa copia. La web y el APK guardan copias independientes. La consulta a Gmail y la recepción de avisos siguen en la web con internet.

## Compilación reproducible

Se necesitan Android SDK Platform 35, Build Tools 35.0.0, Java y zip. Con una instalación de Java sin javac, se admite Eclipse ECJ 3.38.0 mediante `LF_ANDROID_ECJ`. Indicá las rutas mediante `LF_ANDROID_PLATFORM`, `LF_ANDROID_BUILD_TOOLS`, `LF_ANDROID_KEYSTORE` y `LF_ANDROID_OUTPUT`. Proporcioná la contraseña mediante la variable de entorno `LF_ANDROID_SIGNING_PASSWORD`. Usá un almacén privado con alias `libertad` y conservá su clave para firmar las futuras actualizaciones.

Ejecutá `android/build-apk.sh`. El script empaqueta solo los archivos de interfaz, alinea la aplicación y verifica su firma.
