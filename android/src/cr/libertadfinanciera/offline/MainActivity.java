package cr.libertadfinanciera.offline;

import android.app.Activity;
import android.content.Intent;
import android.content.IntentSender;
import android.content.ActivityNotFoundException;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.WindowInsets;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.FilterInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private static final int IMPORT = 1;
    private static final int EXPORT = 2;
    private static final int AUTHORIZE = 3;
    private static final String GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
    private static final String SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";
    private static final long TOKEN_LIFETIME_MS = 50 * 60 * 1000L;
    private static final int MAX_BACKUP = 8 * 1024 * 1024;
    private static final Map<String, String> ASSETS = new HashMap<>();
    static {
        ASSETS.put("/index.html", "text/html");
        ASSETS.put("/interface.css", "text/css");
        ASSETS.put("/balance.js", "text/javascript");
        ASSETS.put("/dashboard.js", "text/javascript");
        ASSETS.put("/gmail-history.js", "text/javascript");
        ASSETS.put("/recovery.js", "text/javascript");
        ASSETS.put("/statements.js", "text/javascript");
        ASSETS.put("/bac-statement.js", "text/javascript");
        ASSETS.put("/manifest.webmanifest", "application/manifest+json");
        ASSETS.put("/icon.svg", "image/svg+xml");
        ASSETS.put("/vendor/pdfjs/pdf.min.mjs", "text/javascript");
        ASSETS.put("/vendor/pdfjs/pdf.worker.min.mjs", "text/javascript");
    }
    private WebView web;
    private ApkUpdates updates;
    private ValueCallback<Uri[]> fileSelection;
    private String pendingExport;
    private volatile String googleToken;
    private boolean retriedRejectedToken;
    private volatile long tokenDeadline;
    private boolean authorizationInProgress;
    private int authorizationRequest;
    private boolean sheetPermissionRequested;
    private boolean waitingForGoogle;
    private boolean pageReady;
    private boolean sheetGranted;
    private String pendingGoogleError;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) {
            waitingForGoogle = state.getBoolean("waitingForGoogle");
            authorizationInProgress = waitingForGoogle;
            sheetPermissionRequested = state.getBoolean("sheetPermissionRequested");
        }
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xfff4f7f4);
        web = new WebView(this);
        updates = new ApkUpdates(this, (message, available) -> {
            if (pageReady && START.equals(web.getUrl())) web.evaluateJavascript(
                "window.nativeUpdateStatus?.(" + org.json.JSONObject.quote(message) + "," +
                org.json.JSONObject.quote(available) + ")", null);
        }, () -> { pageReady = false; web.reload(); }, ASSETS);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(true);
        web.addJavascriptInterface(new OfflineBridge(), "LibertadAndroid");
        web.setWebViewClient(new AssetsClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (fileSelection != null) fileSelection.onReceiveValue(null);
                fileSelection = callback;
                try {
                    startActivityForResult(params.createIntent(), IMPORT);
                    return true;
                } catch (ActivityNotFoundException error) {
                    fileSelection = null;
                    return false;
                }
            }
        });
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                    Insets bars = insets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                    view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
                    return WindowInsets.CONSUMED;
                }
            });
        }
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        web.loadUrl(START);
    }

    @Override protected void onResume() {
        super.onResume();
        if (pageReady && START.equals(web.getUrl())) web.evaluateJavascript("window.nativeResumeSync?.()", null);
    }

    @Override protected void onDestroy() {
        updates.close();
        super.onDestroy();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putBoolean("waitingForGoogle", waitingForGoogle);
        state.putBoolean("sheetPermissionRequested", sheetPermissionRequested);
    }

    private final class AssetsClient extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getPath();
            if (!"GET".equals(request.getMethod()) || !"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost()) ||
                    uri.getPort() != -1 || path == null) return blocked();
            if (path.startsWith("/google/")) return readGoogle(uri);
            if (!ASSETS.containsKey(path)) return blocked();
            try {
                return new WebResourceResponse(ASSETS.get(path), "UTF-8", 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-store"), updates.read(path));
            } catch (IOException error) {
                return blocked();
            }
        }

        @Override public void onPageFinished(WebView view, String url) {
            if (!START.equals(url)) return;
            pageReady = true;
            web.evaluateJavascript("window.nativeContentVersion?.(" + org.json.JSONObject.quote(updates.currentVersion()) + ")", null);
            updates.check(false);
            if (googleToken != null || pendingGoogleError != null) {
                dispatchGoogleState();
            } else if (getPreferences(MODE_PRIVATE).getBoolean("syncEnabled", false)) {
                authorize(false, getPreferences(MODE_PRIVATE).getBoolean("includeSheet", false));
            }
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (START.equals(uri.toString())) return false;
            if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme()) && !HOST.equals(uri.getHost())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) {
                    Toast.makeText(MainActivity.this, "No hay navegador disponible.", Toast.LENGTH_SHORT).show();
                }
            }
            return true;
        }
    }

    private WebResourceResponse readGoogle(Uri uri) {
        String target = NativeApiPaths.endpoint(uri.getPath(), uri.getEncodedPath(), uri.getEncodedQuery());
        if (target == null) return blocked();
        String token = googleToken;
        if (token == null || SystemClock.elapsedRealtime() >= tokenDeadline) return apiError(401, "Unauthorized");
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(target).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(20000);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            connection.setRequestProperty("Accept", "application/json");
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                String reason = status == 403 ? googleDeniedReason(connection) : "";
                connection.disconnect();
                if (status == 401) runOnUiThread(() -> {
                    if ("/google/gmail/users/me/profile".equals(uri.getPath())) renewRejectedToken(token);
                    else if (token.equals(googleToken)) googleToken = null;
                });
                if (status == 401 || status == 403 || status == 404 || status == 429)
                    return new WebResourceResponse("application/json", "UTF-8", status, "Google API",
                        Collections.singletonMap("Cache-Control", "no-store"),
                        new ByteArrayInputStream(("{\"reason\":" + org.json.JSONObject.quote(reason) + "}")
                            .getBytes(StandardCharsets.UTF_8)));
                return apiError(502, "Bad Gateway");
            }
            final HttpURLConnection request = connection;
            InputStream stream = new FilterInputStream(connection.getInputStream()) {
                @Override public void close() throws IOException {
                    try { super.close(); } finally { request.disconnect(); }
                }
            };
            return new WebResourceResponse("application/json", "UTF-8", 200, "OK",
                Collections.singletonMap("Cache-Control", "no-store"), stream);
        } catch (IOException error) {
            if (connection != null) connection.disconnect();
            return apiError(503, "Unavailable");
        }
    }

    private String googleDeniedReason(HttpURLConnection connection) {
        try (InputStream stream = connection.getErrorStream()) {
            if (stream == null) return "";
            byte[] buffer = new byte[8192];
            int size = 0;
            while (size < buffer.length) {
                int read = stream.read(buffer, size, buffer.length - size);
                if (read <= 0) break;
                size += read;
            }
            org.json.JSONObject error = new org.json.JSONObject(
                new String(buffer, 0, size, StandardCharsets.UTF_8)).optJSONObject("error");
            if (error == null) return "";
            for (String field : new String[]{"details", "errors"}) {
                org.json.JSONArray reasons = error.optJSONArray(field);
                for (int i = 0; reasons != null && i < reasons.length(); i++) {
                    org.json.JSONObject entry = reasons.optJSONObject(i);
                    if (entry == null) continue;
                    switch (entry.optString("reason")) {
                        case "SERVICE_DISABLED": case "accessNotConfigured": return "api_disabled";
                        case "ACCESS_TOKEN_SCOPE_INSUFFICIENT": case "insufficientPermissions": return "scope";
                        case "domainPolicy": case "ORG_RESTRICTION_VIOLATION": return "policy";
                        case "rateLimitExceeded": case "userRateLimitExceeded": case "quotaExceeded": return "quota";
                    }
                }
            }
        } catch (IOException | org.json.JSONException ignored) {
            // Keep the original HTTP status when Google provides no usable details.
        }
        return "";
    }

    private WebResourceResponse apiError(int status, String reason) {
        return new WebResourceResponse("application/json", "UTF-8", status, reason,
            Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(new byte[0]));
    }

    private void renewRejectedToken(String rejected) {
        if (!rejected.equals(googleToken)) return;
        googleToken = null;
        if (retriedRejectedToken || authorizationInProgress) return;
        retriedRejectedToken = true;
        int request = ++authorizationRequest;
        boolean includeSheet = sheetPermissionRequested;
        authorizationInProgress = true;
        Identity.getAuthorizationClient(this).clearToken(ClearTokenRequest.builder().setToken(rejected).build())
            .addOnCompleteListener(result -> {
                if (request != authorizationRequest) return;
                authorizationInProgress = false;
                if (result.isSuccessful()) authorize(false, includeSheet);
                else authorizationFailed("No se pudo renovar el acceso a Gmail. Tocá Conectar Google.");
            });
    }

    private void authorize(boolean interactive, boolean includeSheet) {
        if (authorizationInProgress || !START.equals(web.getUrl())) return;
        if (interactive) retriedRejectedToken = false;
        int availability = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(this);
        if (availability != ConnectionResult.SUCCESS) {
            authorizationFailed("Los servicios de Google Play no están disponibles o requieren una actualización. Código " + availability + ".");
            return;
        }
        authorizationInProgress = true;
        sheetPermissionRequested = includeSheet;
        int request = ++authorizationRequest;
        List<Scope> scopes = new ArrayList<>();
        scopes.add(new Scope(GMAIL_SCOPE));
        if (includeSheet) scopes.add(new Scope(SHEETS_SCOPE));
        AuthorizationRequest settings = AuthorizationRequest.builder().setRequestedScopes(scopes).build();
        Identity.getAuthorizationClient(this).authorize(settings)
            .addOnSuccessListener(result -> {
                if (request != authorizationRequest) return;
                if (!result.hasResolution()) {
                    finishAuthorization(result, includeSheet);
                } else if (interactive && result.getPendingIntent() != null) {
                    try {
                        waitingForGoogle = true;
                        startIntentSenderForResult(result.getPendingIntent().getIntentSender(), AUTHORIZE, null, 0, 0, 0);
                    } catch (IntentSender.SendIntentException error) {
                        authorizationFailed("No se pudo abrir la autorización de Google.");
                    }
                } else {
                    authorizationFailed("Tocá Conectar Google para renovar el acceso.");
                }
            })
            .addOnFailureListener(error -> {
                if (request == authorizationRequest) explainAuthorizationError(error);
            });
    }

    private void finishAuthorization(AuthorizationResult result, boolean includeSheet) {
        authorizationInProgress = false;
        waitingForGoogle = false;
        authorizationRequest++;
        if (result.getAccessToken() == null || !result.getGrantedScopes().contains(GMAIL_SCOPE)) {
            authorizationFailed("Falta el permiso de lectura de Gmail.");
            return;
        }
        googleToken = result.getAccessToken();
        tokenDeadline = SystemClock.elapsedRealtime() + TOKEN_LIFETIME_MS;
        sheetGranted = includeSheet && result.getGrantedScopes().contains(SHEETS_SCOPE);
        pendingGoogleError = null;
        dispatchGoogleState();
    }

    private void explainAuthorizationError(Exception error) {
        if (error instanceof ApiException) {
            int status = ((ApiException) error).getStatusCode();
            authorizationFailed(GoogleAuthorizationIssue.explain(status) + " Código de Google: " + status + ".");
        } else {
            authorizationFailed("Google no pudo iniciar la conexión. Volvé a intentar.");
        }
    }

    private void authorizationFailed(String message) {
        authorizationInProgress = false;
        waitingForGoogle = false;
        googleToken = null;
        tokenDeadline = 0;
        pendingGoogleError = message;
        dispatchGoogleState();
    }

    private void dispatchGoogleState() {
        if (!pageReady || !START.equals(web.getUrl())) return;
        if (pendingGoogleError != null) {
            String message = pendingGoogleError;
            pendingGoogleError = null;
            web.evaluateJavascript("window.nativeGoogleError?.(" + org.json.JSONObject.quote(message) + ")", null);
        } else if (googleToken != null) {
            web.evaluateJavascript("window.nativeGoogleReady?.(" + sheetGranted + ")", null);
        }
    }

    private WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(),
            new ByteArrayInputStream(new byte[0]));
    }

    public final class OfflineBridge {
        @JavascriptInterface public boolean googleSyncEnabled() {
            return getPreferences(MODE_PRIVATE).getBoolean("syncEnabled", false);
        }

        @JavascriptInterface public void checkForUpdate() {
            runOnUiThread(() -> {
                if (START.equals(web.getUrl())) updates.check(true);
            });
        }

        @JavascriptInterface public void connectGoogle(boolean interactive, boolean includeSheet) {
            runOnUiThread(() -> authorize(interactive, includeSheet));
        }

        @JavascriptInterface public void rememberGoogle(boolean includeSheet) {
            runOnUiThread(() -> {
                if (START.equals(web.getUrl()) && googleToken != null) {
                    retriedRejectedToken = false;
                    getPreferences(MODE_PRIVATE).edit().putBoolean("syncEnabled", true).putBoolean("includeSheet", includeSheet).apply();
                }
            });
        }

        @JavascriptInterface public void disconnectGoogle() {
            runOnUiThread(() -> {
                authorizationRequest++;
                authorizationInProgress = false;
                waitingForGoogle = false;
                googleToken = null;
                tokenDeadline = 0;
                sheetGranted = false;
                pendingGoogleError = null;
                getPreferences(MODE_PRIVATE).edit().remove("syncEnabled").remove("includeSheet").apply();
            });
        }

        @JavascriptInterface public void saveBackup(String contents) {
            if (contents == null || contents.length() > MAX_BACKUP) return;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (!START.equals(web.getUrl()) || pendingExport != null) return;
                    Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    picker.setType("application/json");
                    picker.addCategory(Intent.CATEGORY_OPENABLE);
                    picker.putExtra(Intent.EXTRA_TITLE, "libertad-financiera.json");
                    pendingExport = contents;
                    try {
                        startActivityForResult(picker, EXPORT);
                    } catch (ActivityNotFoundException error) {
                        pendingExport = null;
                        Toast.makeText(MainActivity.this, "No hay selector de archivos disponible.", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == AUTHORIZE) {
            if (!waitingForGoogle) return;
            if (data == null) {
                authorizationFailed("Google cerró la ventana sin devolver un resultado. Si mostró un aviso, revisalo antes de cerrar y volvé a conectar.");
                return;
            }
            try {
                AuthorizationResult authorization = Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data);
                if (result == RESULT_OK) {
                    finishAuthorization(authorization, sheetPermissionRequested);
                } else {
                    authorizationFailed("La ventana se cerró sin confirmar el acceso. Volvé a conectar y aceptá el permiso de lectura.");
                }
            } catch (ApiException error) {
                explainAuthorizationError(error);
            }
            return;
        }
        if (request == IMPORT && fileSelection != null) {
            fileSelection.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileSelection = null;
        }
        if (request != EXPORT) return;
        String backup = pendingExport;
        pendingExport = null;
        if (result != RESULT_OK || data == null || data.getData() == null || backup == null) return;
        try (OutputStream stream = getContentResolver().openOutputStream(data.getData(), "wt")) {
            if (stream == null) throw new IOException("No output stream");
            stream.write(backup.getBytes(StandardCharsets.UTF_8));
            Toast.makeText(this, "Respaldo guardado.", Toast.LENGTH_SHORT).show();
        } catch (IOException error) {
            Toast.makeText(this, "No se pudo guardar el respaldo.", Toast.LENGTH_SHORT).show();
        }
    }
}
