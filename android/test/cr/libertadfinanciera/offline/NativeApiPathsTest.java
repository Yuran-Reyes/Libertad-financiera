package cr.libertadfinanciera.offline;

public final class NativeApiPathsTest {
    public static void main(String[] arguments) {
        expect("https://gmail.googleapis.com/gmail/v1/users/me/profile",
            NativeApiPaths.endpoint("/google/gmail/users/me/profile", "/google/gmail/users/me/profile", null));
        expect("https://gmail.googleapis.com/gmail/v1/users/me/messages/abc123?format=full",
            NativeApiPaths.endpoint("/google/gmail/users/me/messages/abc123", "/google/gmail/users/me/messages/abc123", "format=full"));
        expect("https://sheets.googleapis.com/v4/spreadsheets/abcdefghijklmnopqrst/values/Movimientos!A1%3AJ",
            NativeApiPaths.endpoint("/google/sheets/spreadsheets/abcdefghijklmnopqrst/values/Movimientos!A1:J",
                "/google/sheets/spreadsheets/abcdefghijklmnopqrst/values/Movimientos!A1%3AJ", null));
        expect(null, NativeApiPaths.endpoint("/google/gmail/users/me/messages/send", "/google/gmail/users/me/messages/send", null));
        expect(null, NativeApiPaths.endpoint("/google/gmail/users/me/settings", "/google/gmail/users/me/settings", null));
        expect(null, NativeApiPaths.endpoint("/google/sheets/spreadsheets/abcdefghijklmnopqrst/values/Secret!A1:J",
            "/google/sheets/spreadsheets/abcdefghijklmnopqrst/values/Secret!A1%3AJ", null));
        expect(null, NativeApiPaths.endpoint("/google/gmail/users/me/profile", "/other/users/me/profile", null));
        System.out.println("Rutas nativas permitidas y bloqueadas verificadas.");
    }

    private static void expect(String expected, String actual) {
        if (!java.util.Objects.equals(expected, actual)) throw new AssertionError("Ruta inesperada: " + actual);
    }
}
