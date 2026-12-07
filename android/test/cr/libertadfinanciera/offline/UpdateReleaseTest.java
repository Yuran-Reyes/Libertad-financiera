package cr.libertadfinanciera.offline;

import java.net.URI;

public final class UpdateReleaseTest {
    public static void main(String[] arguments) {
        check(UpdateRelease.isNewer("1.1.10", "1.1.3"));
        check(!UpdateRelease.isNewer("1.1.3", "1.1.3"));
        check(!UpdateRelease.isNewer("1.0.9", "1.1.3"));
        check(!UpdateRelease.isNewer("01.1.3", "1.0.0"));
        String asset = "Libertad-Financiera.apk";
        String url = "https://github.com/Yuran-Reyes/Libertad-financiera/releases/download/android-v1.1.3/" + asset;
        String digest = "sha256:" + String.join("", java.util.Collections.nCopies(64, "a"));
        check(UpdateRelease.fromAsset("android-v1.1.3", asset, digest, url) != null);
        check(UpdateRelease.fromAsset("android-v1.1.3", asset, "", url) == null);
        check(UpdateRelease.fromAsset("android-v1.1.3", asset, digest, url + "?alt=1") == null);
        check(UpdateRelease.fromAsset("web-v1.1.3", asset, digest, url) == null);
        check(UpdateRelease.trustedAssetRedirect(URI.create("https://release-assets.githubusercontent.com/example?id=1")));
        check(!UpdateRelease.trustedAssetRedirect(URI.create("https://release-assets.githubusercontent.com.untrusted.test/example")));
        check(!UpdateRelease.trustedAssetRedirect(URI.create("http://release-assets.githubusercontent.com/example")));
        check(!UpdateRelease.trustedAssetRedirect(URI.create("https://user@release-assets.githubusercontent.com/example")));
        System.out.println("Versión, origen y huella de actualización verificados.");
    }

    private static void check(boolean result) {
        if (!result) throw new AssertionError("Validación de actualización fallida");
    }
}
