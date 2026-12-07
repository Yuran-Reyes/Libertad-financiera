package cr.libertadfinanciera.offline;

import android.app.Activity;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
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
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private static final int IMPORT = 1;
    private static final int EXPORT = 2;
    private static final int MAX_BACKUP = 8 * 1024 * 1024;
    private static final Map<String, String> ASSETS = new HashMap<>();
    static {
        ASSETS.put("/index.html", "text/html");
        ASSETS.put("/interface.css", "text/css");
        ASSETS.put("/balance.js", "text/javascript");
        ASSETS.put("/dashboard.js", "text/javascript");
        ASSETS.put("/recovery.js", "text/javascript");
        ASSETS.put("/statements.js", "text/javascript");
        ASSETS.put("/bac-statement.js", "text/javascript");
        ASSETS.put("/manifest.webmanifest", "application/manifest+json");
        ASSETS.put("/icon.svg", "image/svg+xml");
    }
    private WebView web;
    private ValueCallback<Uri[]> fileSelection;
    private String pendingExport;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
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
            web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                    Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        }
        setContentView(web);
        web.loadUrl(START);
    }

    private final class AssetsClient extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String path = uri.getPath();
            if (!"GET".equals(request.getMethod()) || !"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost()) ||
                    uri.getPort() != -1 || path == null || !ASSETS.containsKey(path)) {
                return blocked();
            }
            try {
                return new WebResourceResponse(ASSETS.get(path), "UTF-8", getAssets().open("web" + path));
            } catch (IOException error) {
                return blocked();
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

    private WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(),
            new ByteArrayInputStream(new byte[0]));
    }

    public final class OfflineBridge {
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
