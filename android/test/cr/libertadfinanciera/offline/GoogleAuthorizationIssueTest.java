package cr.libertadfinanciera.offline;

public final class GoogleAuthorizationIssueTest {
    public static void main(String[] arguments) {
        expect(10, "SHA-1");
        expect(7, "conexión");
        expect(4, "cuenta");
        expect(12501, "cerró");
        expect(12500, "inicio de sesión");
        expect(999, "no completó");
        System.out.println("Mensajes de diagnóstico de Google verificados.");
    }

    private static void expect(int status, String fragment) {
        String message = GoogleAuthorizationIssue.explain(status);
        if (!message.contains(fragment)) throw new AssertionError("Mensaje inesperado para " + status);
    }
}
