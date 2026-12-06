# Libertad Financiera — motor privado
El proceso se ejecuta en su cuenta Google cada 15 minutos, incluso con el navegador cerrado. No despliegue una app web pública ni comparta la hoja. El código no incluye datos privados.

## Activar (una vez)
1. Cree una hoja privada en https://sheets.new y llámela Libertad Financiera - Base privada. Copie su enlace.
2. Extensiones → Apps Script. Sustituya Code.gs por el contenido de [Code.gs](Code.gs). En Configuración del proyecto active Mostrar archivo de manifiesto appsscript.json; sustituya ese archivo por [appsscript.json](appsscript.json). Guarde. El manifiesto activa el servicio avanzado Gmail v1 con permiso de lectura y permite escribir la hoja y crear el activador. Use el proyecto Cloud predeterminado de Apps Script.
3. Seleccione instalarLibertad en el editor y pulse Ejecutar. Autorice su cuenta. Verifique pestañas Movimientos, Documentos y Control; Control debe indicar OK y un intervalo de 15. No necesita publicar ni desplegar Apps Script.
4. En el proyecto Google Cloud que ya utiliza el cliente OAuth de la app web, habilite Google Sheets API (https://console.cloud.google.com/apis/library/sheets.googleapis.com). En Google Auth Platform → Data Access agregue https://www.googleapis.com/auth/spreadsheets.readonly. Mantenga Gmail readonly y su usuario de prueba.
5. En la app web actualice, abra Ajustes → Conexión Gmail → Sincronización en la nube, pegue el enlace de su hoja privada, guarde y vuelva a Autorizar Gmail. La aplicación solicita lectura de Gmail y de Sheets; los tokens no se guardan.
6. Verifique la última ejecución en Control. En la app, concilie una sola vez los avisos históricos. Los avisos nuevos sin coincidencias se incorporan como salidas pendientes cuando vuelva a autorizar y recuperar los registros. La hoja funciona como bandeja privada de avisos y documentos. Los cambios a movimientos y deudas continúan guardándose en el dispositivo.

## Alcance
- Reconoce avisos aprobados BAC y SINPE salientes en formatos soportados. Conserva referencia y evita duplicar ID. Los SINPE se dejan por clasificar; las compras no cambian el saldo de débito sin evidencia. La primera carga es de 45 días; las siguientes tienen solapamiento de 48 horas y límite de ejecución. La pestaña Control indica errores o búsqueda parcial. El script guarda la ventana y la página siguiente para continuar en el próximo turno. Una ejecución parcial puede mostrar filas ya escritas sin adelantar el límite de búsqueda.
- Localiza PDF, no extrae todavía su contenido ni cambia saldos de deuda o salario sin confirmación. No sustituye la conciliación bancaria. No envía mensajes, no cambia etiquetas y no realiza pagos.
- El permiso del script para Sheets abarca hojas de su cuenta y el código solo escribe en la hoja vinculada. El permiso del navegador spreadsheets.readonly permite leer hojas de la cuenta; el código consulta únicamente el ID configurado. No comparta la hoja ni los datos en GitHub.
- Para detener el proceso, ejecute detenerLibertad o elimine su activador en Apps Script. La app web requiere una autorización temporal al volver a abrirla si expiró el token.

## Verificar y recuperar

- Antes de actualizar la PWA, exporte el respaldo JSON desde Ajustes y guárdelo en privado. La actualización usa la misma clave de almacenamiento. Los avisos ya clasificados mantienen su clasificación. Los avisos que se eliminen después de actualizar quedan descartados dentro del respaldo.
- En Android cierre la PWA y espere dos ejecuciones del activador. Compruebe ambas en el panel Ejecuciones de Apps Script. Google programa el activador cada 15 minutos y puede variar la hora exacta de inicio.
- Con un aviso real admitido y recibido después de habilitar la importación automática, compruebe que aparece una sola vez en la hoja. Reabra la PWA, autorice la lectura y compruebe que aparece una sola vez como salida pendiente. Compruebe que el saldo base y el capital de las deudas conservan sus valores.
- Vuelva a consultar, expire o revoque el token del navegador y autorice otra vez. Compruebe que la hoja sigue recibiendo avisos aunque la PWA requiera autorización. Detenga el activador y revise el estado DETENIDA. Para reanudar, ejecute instalarLibertad.
- Los documentos figuran con estado pendiente de extracción. Puede conciliar avisos desde un CSV normalizado en Movimientos. La extracción de PDF, la validación de formatos nativos de otros bancos y la edición compartida siguen pendientes.

## Actualizar la lectura de BAC

En el proyecto de Apps Script ya vinculado a la hoja privada, reemplazá `Code.gs` con la versión actual y guardá. Los activadores instalados usan el código guardado. La actualización conserva las pestañas y el cursor.
