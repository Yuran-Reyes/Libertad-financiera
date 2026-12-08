package cr.libertadfinanciera.offline;

import java.io.File;
import java.io.FileInputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.Signature;
import java.util.Base64;

public final class SignContent {
    public static void main(String[] args) throws Exception {
        File bundle = new File(args[0]);
        char[] password = System.getenv("LF_ANDROID_SIGNING_PASSWORD").toCharArray();
        KeyStore keyStore = KeyStore.getInstance("PKCS12");
        try (FileInputStream input = new FileInputStream(System.getenv("LF_ANDROID_KEYSTORE"))) {
            keyStore.load(input, password);
        }
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign((PrivateKey) keyStore.getKey("libertad", password));
        ContentSignature.read(bundle, signer);
        byte[] signature = signer.sign();
        byte[] certificate = keyStore.getCertificate("libertad").getEncoded();
        if (!ContentSignature.verify(bundle, certificate, signature))
            throw new IllegalStateException("Content signature verification failed");
        byte[] altered = signature.clone();
        altered[0] ^= 1;
        if (ContentSignature.verify(bundle, certificate, altered))
            throw new IllegalStateException("Altered signature accepted");
        System.out.println(Base64.getEncoder().encodeToString(signature));
    }
}
