package cr.libertadfinanciera.offline;

import android.app.Activity;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

final class ApkUpdates {
    interface Display {
        void show(String message, String available);
    }

    private static final int MAX_BUNDLE = 16 * 1024 * 1024;
    private static final String CHANNEL = UpdateRelease.CHANNEL;
    private final Activity activity;
    private final Display display;
    private final Runnable reload;
    private final Map<String, String> assets;
    private final SharedPreferences preferences;
    private final File directory;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile File active;
    private final String installedVersion;
    private volatile String version;
    private boolean busy;
    private boolean applyRequested;

    ApkUpdates(Activity activity, Display display, Runnable reload, Map<String, String> assets) {
        this.activity = activity;
        this.display = display;
        this.reload = reload;
        this.assets = assets;
        preferences = activity.getSharedPreferences("content-updates", Activity.MODE_PRIVATE);
        directory = new File(activity.getFilesDir(), "content-updates");
        installedVersion = installedVersion(activity);
        version = installedVersion;
        String saved = preferences.getString("version", "");
        if (installedVersion.equals(preferences.getString("base", "")) && UpdateRelease.isNewer(saved, version)) {
            File candidate = bundle(saved);
            if (candidate.isFile()) {
                active = candidate;
                version = saved;
            }
        }
    }

    String currentVersion() {
        return version;
    }

    InputStream read(String path) throws IOException {
        File selected = active;
        if (selected == null) return activity.getAssets().open("web" + path);
        ZipFile zip = new ZipFile(selected);
        ZipEntry entry = zip.getEntry("web" + path);
        if (entry == null) {
            zip.close();
            throw new IOException("Missing verified content");
        }
        try {
            return new FilterInputStream(zip.getInputStream(entry)) {
                @Override public void close() throws IOException {
                    try { super.close(); } finally { zip.close(); }
                }
            };
        } catch (IOException error) {
            zip.close();
            throw error;
        }
    }

    void check(boolean manual) {
        if (activity.isFinishing() || activity.isDestroyed()) return;
        if (busy) {
            if (manual) applyRequested = true;
            return;
        }
        busy = true;
        applyRequested = manual;
        if (manual) display.show("Buscando actualización…", "");
        executor.execute(() -> {
            try {
                JSONObject metadata = new JSONObject(readRemote(CHANNEL + "android-content-update.json", 16384));
                String candidate = metadata.getString("version");
                String base = metadata.getString("base");
                // Only apply UI bundles built for the installed native shell.
                boolean available = installedVersion.equals(base) &&
                    UpdateRelease.isNewer(candidate, version);
                byte[] signature = Base64.decode(metadata.getString("signature"), Base64.DEFAULT);
                activity.runOnUiThread(() -> {
                    busy = false;
                    if (activity.isDestroyed() || activity.isFinishing()) return;
                    boolean apply = applyRequested;
                    applyRequested = false;
                    if (!available) {
                        if (apply) display.show("Versión " + version + " al día.", "");
                    } else if (apply) {
                        apply(candidate, base, signature);
                    } else {
                        display.show("Versión " + candidate + " disponible.", candidate);
                    }
                });
            } catch (Exception error) {
                activity.runOnUiThread(() -> {
                    busy = false;
                    boolean report = applyRequested;
                    applyRequested = false;
                    if (report && !activity.isDestroyed()) display.show("No se pudo consultar la actualización. Volvé a intentar.", "");
                });
            }
        });
    }

    void close() {
        executor.shutdownNow();
    }

    private void apply(String candidate, String base, byte[] signature) {
        busy = true;
        display.show("Descargando y verificando la actualización…", candidate);
        executor.execute(() -> {
            try {
                File verified = download(candidate, base, signature);
                activity.runOnUiThread(() -> {
                    busy = false;
                    applyRequested = false;
                    if (activity.isDestroyed() || activity.isFinishing()) return;
                    if (!preferences.edit().putString("version", candidate).putString("base", base).commit()) {
                        display.show("No se pudo guardar la actualización.", candidate);
                        return;
                    }
                    active = verified;
                    version = candidate;
                    reload.run();
                });
            } catch (Exception error) {
                activity.runOnUiThread(() -> {
                    busy = false;
                    applyRequested = false;
                    if (!activity.isDestroyed()) display.show("La descarga falló o no pasó la verificación. Seguís en la versión anterior.", candidate);
                });
            }
        });
    }

    private File bundle(String release) {
        return new File(directory, release + ".zip");
    }

    private File download(String candidate, String base, byte[] signature) throws Exception {
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Storage unavailable");
        File partial = File.createTempFile("bundle-", ".part", directory);
        HttpURLConnection connection = null;
        try {
            connection = open(CHANNEL + "content-v" + candidate + "/Libertad-Contenido.zip");
            if (connection.getResponseCode() != 200) throw new IOException("Download unavailable");
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(partial)) {
                transfer(in, out, MAX_BUNDLE);
            }
            PackageManager manager = activity.getPackageManager();
            int flag = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            PackageInfo apk = manager.getPackageInfo(activity.getPackageName(), flag);
            android.content.pm.Signature[] signers = Build.VERSION.SDK_INT >= 28
                ? apk.signingInfo.getApkContentsSigners() : apk.signatures;
            if (signers == null || signers.length != 1 ||
                    !ContentSignature.verify(partial, signers[0].toByteArray(), signature))
                throw new IOException("Invalid content signature");
            try (ZipFile zip = new ZipFile(partial)) {
                ZipEntry metadata = zip.getEntry("version.json");
                if (metadata == null) throw new IOException("Missing bundle version");
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = zip.getInputStream(metadata)) { transfer(in, out, 4096); }
                JSONObject identity = new JSONObject(out.toString(StandardCharsets.UTF_8.name()));
                if (!candidate.equals(identity.optString("version")) || !base.equals(identity.optString("base")))
                    throw new IOException("Bundle version mismatch");
                for (String path : assets.keySet()) {
                    ZipEntry entry = zip.getEntry("web" + path);
                    if (entry == null || entry.isDirectory() || entry.getSize() < 0 || entry.getSize() > MAX_BUNDLE)
                        throw new IOException("Incomplete bundle");
                }
            }
            File target = bundle(candidate);
            if (!partial.renameTo(target)) throw new IOException("Failed to store verified content");
            return target;
        } finally {
            if (connection != null) connection.disconnect();
            partial.delete();
        }
    }

    private String readRemote(String url, int limit) throws IOException {
        HttpURLConnection connection = open(url);
        try {
            if (connection.getResponseCode() != 200) throw new IOException("Update list unavailable");
            ByteArrayOutputStream contents = new ByteArrayOutputStream();
            try (InputStream stream = connection.getInputStream()) { transfer(stream, contents, limit); }
            return contents.toString(StandardCharsets.UTF_8.name());
        } finally {
            connection.disconnect();
        }
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(25000);
        connection.setRequestProperty("User-Agent", "Libertad-Financiera-Android");
        return connection;
    }

    private static void transfer(InputStream in, OutputStream out, int limit) throws IOException {
        byte[] buffer = new byte[8192];
        int size = 0;
        for (int count; (count = in.read(buffer)) != -1;) {
            size += count;
            if (size > limit) throw new IOException("File too large");
            out.write(buffer, 0, count);
        }
    }

    @SuppressWarnings("deprecation")
    private static String installedVersion(Activity activity) {
        try {
            String version = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
            return version == null ? "" : version;
        } catch (PackageManager.NameNotFoundException error) {
            return "";
        }
    }
}
