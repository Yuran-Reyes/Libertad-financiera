package cr.libertadfinanciera.offline;

public final class UpdateReleaseTest {
    public static void main(String[] arguments) {
        check(UpdateRelease.isNewer("1.1.10", "1.1.3"));
        check(!UpdateRelease.isNewer("1.1.3", "1.1.3"));
        check(!UpdateRelease.isNewer("1.0.9", "1.1.3"));
        check(!UpdateRelease.isNewer("01.1.3", "1.0.0"));
        String asset = "Libertad-Financiera.apk";
        String url = "https://raw.githubusercontent.com/Yuran-Reyes/Libertad-financiera/apk-distribucion/android-v1.1.3/" + asset;
        String digest = "sha256:" + String.join("", java.util.Collections.nCopies(64, "a"));
        check(UpdateRelease.fromAsset("android-v1.1.3", asset, digest, url) != null);
        check(UpdateRelease.fromAsset("android-v1.1.3", asset, "", url) == null);
        check(UpdateRelease.fromAsset("android-v1.1.3", asset, digest, url + "?alt=1") == null);
        check(UpdateRelease.fromAsset("web-v1.1.3", asset, digest, url) == null);
        check(UpdateRelease.fromAsset("android-v1.1.3", asset, digest, url.replace("raw.githubusercontent.com", "example.test")) == null);
        System.out.println("Versión, origen y huella de actualización verificados.");
    }

    private static void check(boolean result) {
        if (!result) throw new AssertionError("Validación de actualización fallida");
    }
}
