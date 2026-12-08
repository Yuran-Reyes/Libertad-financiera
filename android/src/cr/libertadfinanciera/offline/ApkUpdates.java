package cr.libertadfinanciera.offline;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class ApkUpdates {
    interface Display {
        void show(String message, String available);
    }

    private static final int MAX_METADATA = 512 * 1024;
    private static final int MAX_APK = 32 * 1024 * 1024;
    private static final long CHECK_INTERVAL = 6 * 60 * 60 * 1000L;
    private static final String RELEASES = UpdateRelease.CHANNEL + "android-update.json";
    private final Activity activity;
    private final Display display;
    private final SharedPreferences preferences;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    static final int INSTALL_PERMISSION = 4;
    private boolean busy;
    private boolean installRequested;
    private UpdateRelease permissionRelease;

    ApkUpdates(Activity activity, Display display) {
        this.activity = activity;
        this.display = display;
        preferences = activity.getSharedPreferences("apk-updates", Activity.MODE_PRIVATE);
    }

    void check(boolean manual) {
        if (activity.isFinishing() || activity.isDestroyed() || permissionRelease != null) return;
        if (busy) {
            if (manual) installRequested = true;
            return;
        }
        String saved = preferences.getString("available", "");
        long elapsed = System.currentTimeMillis() - preferences.getLong("checked", 0);
        if (!manual && elapsed >= 0 && elapsed < CHECK_INTERVAL) {
            if (UpdateRelease.isNewer(saved, installedVersion())) display.show("Hay una actualización disponible.", saved);
            return;
        }
        busy = true;
        installRequested = manual;
        if (manual) display.show("Buscando actualización…", saved);
        executor.execute(() -> {
            try {
                UpdateRelease release = latestRelease();
                activity.runOnUiThread(() -> {
                    busy = false;
                    if (activity.isFinishing() || activity.isDestroyed()) return;
                    boolean install = installRequested;
                    installRequested = false;
                    String version = release == null ? "" : release.version;
                    preferences.edit().putLong("checked", System.currentTimeMillis()).putString("available", version).apply();
                    if (release == null) {
                        if (install) display.show("Ya tenés la última versión.", "");
                    } else {
                        display.show("Versión " + version + " disponible.", version);
                        if (install) prepareInstall(release);
                    }
                });
            } catch (Exception error) {
                activity.runOnUiThread(() -> {
                    busy = false;
                    boolean report = installRequested;
                    installRequested = false;
                    if (report && !activity.isDestroyed()) display.show("No se pudieron comprobar las actualizaciones. Revisá la conexión e intentá de nuevo.", saved);
                });
            }
        });
    }

    void close() {
        executor.shutdownNow();
    }

    void resumeAfterPermission() {
        UpdateRelease release = permissionRelease;
        permissionRelease = null;
        if (activity.getPackageManager().canRequestPackageInstalls()) {
            if (release != null) prepareInstall(release);
            else check(true);
        } else {
            display.show("Android necesita permiso para instalar la actualización.", release == null ? "" : release.version);
        }
    }

    private void prepareInstall(UpdateRelease release) {
        if (busy) return;
        if (!activity.getPackageManager().canRequestPackageInstalls()) {
            new AlertDialog.Builder(activity)
                .setTitle("Permitir actualizaciones")
                .setMessage("Permití instalar desde Libertad Financiera. Al volver, la actualización continúa.")
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Abrir ajustes", (dialog, which) -> {
                    try {
                        permissionRelease = release;
                        activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + activity.getPackageName())), INSTALL_PERMISSION);
                    } catch (ActivityNotFoundException | SecurityException error) {
                        permissionRelease = null;
                        display.show("Este teléfono no permite iniciar la instalación desde la app.", release.version);
                    }
                }).show();
            return;
        }
        busy = true;
        display.show("Descargando y verificando la actualización…", release.version);
        executor.execute(() -> {
            try {
                File apk = download(release);
                activity.runOnUiThread(() -> {
                    busy = false;
                    if (activity.isFinishing() || activity.isDestroyed()) return;
                    Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".updates", apk);
                    Intent installer = new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try {
                        activity.startActivity(installer);
                        display.show("Confirmá la instalación en Android.", release.version);
                    } catch (ActivityNotFoundException | SecurityException error) {
                        display.show("Android no pudo abrir el instalador.", release.version);
                    }
                });
            } catch (Exception error) {
                activity.runOnUiThread(() -> {
                    busy = false;
                    if (!activity.isDestroyed()) display.show("La descarga no pasó la verificación o se interrumpió. Intentá de nuevo.", release.version);
                });
            }
        });
    }

    private UpdateRelease latestRelease() throws Exception {
        HttpURLConnection connection = open(RELEASES);
        try {
            if (connection.getResponseCode() != 200) throw new IOException("Release list unavailable");
            ByteArrayOutputStream contents = new ByteArrayOutputStream();
            try (InputStream stream = connection.getInputStream()) {
                transfer(stream, contents, MAX_METADATA, null);
            }
            JSONObject entry = new JSONObject(contents.toString(StandardCharsets.UTF_8.name()));
            UpdateRelease release = UpdateRelease.fromAsset(entry.optString("tag"), entry.optString("name"),
                entry.optString("digest"), entry.optString("url"));
            if (release == null) throw new IOException("Invalid update metadata");
            return UpdateRelease.isNewer(release.version, installedVersion()) ? release : null;
        } finally {
            connection.disconnect();
        }
    }

    private File download(UpdateRelease release) throws Exception {
        File directory = new File(activity.getCacheDir(), "apk-updates");
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cache unavailable");
        File partial = File.createTempFile("libertad-", ".download", directory);
        HttpURLConnection connection = null;
        try {
            connection = open(release.url);
            int status = connection.getResponseCode();
            if (status != 200) throw new IOException("Download unavailable");
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream stream = connection.getInputStream(); FileOutputStream out = new FileOutputStream(partial)) {
                transfer(stream, out, MAX_APK, digest);
            }
            StringBuilder sum = new StringBuilder();
            for (byte value : digest.digest()) sum.append(Character.forDigit((value & 255) >>> 4, 16)).append(Character.forDigit(value & 15, 16));
            if (!release.digest.contentEquals(sum)) throw new IOException("Checksum mismatch");
            File verified = new File(directory, "Libertad-Financiera.apk");
            if (!partial.renameTo(verified)) throw new IOException("Failed to store APK");
            if (!matchesInstalledApp(verified, release.version)) {
                verified.delete();
                throw new IOException("APK identity mismatch");
            }
            return verified;
        } finally {
            if (connection != null) connection.disconnect();
            partial.delete();
        }
    }

    @SuppressWarnings("deprecation")
    private boolean matchesInstalledApp(File apk, String expectedVersion) throws PackageManager.NameNotFoundException {
        PackageManager pm = activity.getPackageManager();
        int flag = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo before = pm.getPackageInfo(activity.getPackageName(), flag);
        PackageInfo update = pm.getPackageArchiveInfo(apk.getAbsolutePath(), flag);
        if (update == null || !before.packageName.equals(update.packageName) || !expectedVersion.equals(update.versionName)) return false;
        long oldCode = Build.VERSION.SDK_INT >= 28 ? before.getLongVersionCode() : before.versionCode;
        long newCode = Build.VERSION.SDK_INT >= 28 ? update.getLongVersionCode() : update.versionCode;
        Signature[] original = signatures(before);
        Signature[] candidate = signatures(update);
        return newCode > oldCode && original != null && original.length > 0 && candidate != null &&
            new HashSet<>(Arrays.asList(original)).equals(new HashSet<>(Arrays.asList(candidate)));
    }

    private static Signature[] signatures(PackageInfo apk) {
        if (Build.VERSION.SDK_INT >= 28) return apk.signingInfo == null ? null : apk.signingInfo.getApkContentsSigners();
        return apk.signatures;
    }

    private String installedVersion() {
        try {
            String version = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
            return version == null ? "" : version;
        } catch (PackageManager.NameNotFoundException error) {
            return "";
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

    private static void transfer(InputStream in, java.io.OutputStream out, int limit, MessageDigest digest) throws IOException {
        byte[] buffer = new byte[8192];
        int size = 0;
        for (int count; (count = in.read(buffer)) != -1;) {
            size += count;
            if (size > limit) throw new IOException("File too large");
            out.write(buffer, 0, count);
            if (digest != null) digest.update(buffer, 0, count);
        }
    }
}
