package cr.libertadfinanciera.offline;

import java.util.regex.Pattern;

final class NativeApiPaths {
    private static final Pattern GMAIL = Pattern.compile(
        "^/google/gmail/users/me/(?:profile|messages(?:/[a-f0-9]+(?:/attachments/[A-Za-z0-9_-]+)?)?)$"
    );
    private static final Pattern SHEETS = Pattern.compile(
        "^/google/sheets/spreadsheets/[A-Za-z0-9_-]{20,150}/values/(?:Movimientos!A1:J|Control!A1:B6|Documentos!A1:E)$"
    );

    static String endpoint(String decodedPath, String encodedPath, String encodedQuery) {
        if (decodedPath == null || encodedPath == null || (encodedQuery != null && encodedQuery.length() > 2200)) return null;
        String base;
        String prefix;
        if (GMAIL.matcher(decodedPath).matches()) {
            base = "https://gmail.googleapis.com/gmail/v1";
            prefix = "/google/gmail";
        } else if (SHEETS.matcher(decodedPath).matches()) {
            base = "https://sheets.googleapis.com/v4";
            prefix = "/google/sheets";
        } else {
            return null;
        }
        if (!encodedPath.startsWith(prefix + "/")) return null;
        return base + encodedPath.substring(prefix.length()) + (encodedQuery == null ? "" : "?" + encodedQuery);
    }

    private NativeApiPaths() {}
}
