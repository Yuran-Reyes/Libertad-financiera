package cr.libertadfinanciera.offline;

final class GoogleAuthorizationIssue {
    static String explain(int status) {
        switch (status) {
            case 4:
                return "Elegí la cuenta de Google autorizada para Libertad Financiera.";
            case 7:
                return "Google reportó un problema de conexión. Verificá internet y volvé a intentar.";
            case 10:
                return "Google rechazó la configuración del APK. Verificá el paquete, el certificado SHA-1 y el usuario de prueba en el mismo proyecto.";
            case 16:
            case 12501:
                return "Google cerró la autorización sin conceder acceso. Volvé a abrirla y fijate si muestra otro error antes de cerrar.";
            case 12500:
                return "Google no aceptó el inicio de sesión. Verificá que elegiste la cuenta autorizada y que los permisos estén habilitados.";
            default:
                return "Google no completó la autorización.";
        }
    }

    private GoogleAuthorizationIssue() {}
}
