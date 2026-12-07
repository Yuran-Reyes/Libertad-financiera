package cr.libertadfinanciera.offline;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class UpdateRelease {
    static final String REPOSITORY = "Yuran-Reyes/Libertad-financiera";
    static final String CHANNEL = "https://raw.githubusercontent.com/" + REPOSITORY + "/apk-distribucion/";
    static final String ASSET = "Libertad-Financiera.apk";
    private static final Pattern VERSION = Pattern.compile("(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})");
    final String version;
    final String digest;
    final String url;

    private UpdateRelease(String version, String digest, String url) {
        this.version = version;
        this.digest = digest;
        this.url = url;
    }

    static boolean isNewer(String candidate, String installed) {
        Matcher next = VERSION.matcher(candidate);
        Matcher current = VERSION.matcher(installed);
        if (!next.matches() || !current.matches()) return false;
        for (int position = 1; position <= 3; position++) {
            int comparison = Integer.compare(Integer.parseInt(next.group(position)), Integer.parseInt(current.group(position)));
            if (comparison != 0) return comparison > 0;
        }
        return false;
    }

    static UpdateRelease fromAsset(String tag, String name, String digest, String url) {
        if (!tag.startsWith("android-v") || !VERSION.matcher(tag.substring(9)).matches() || !ASSET.equals(name)) return null;
        String canonical = CHANNEL + tag + "/" + ASSET;
        if (!canonical.equals(url) || !digest.matches("sha256:[0-9a-f]{64}")) return null;
        return new UpdateRelease(tag.substring(9), digest.substring(7), url);
    }

}
