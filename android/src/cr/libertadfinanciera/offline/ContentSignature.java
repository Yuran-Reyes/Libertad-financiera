package cr.libertadfinanciera.offline;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.security.Signature;
import java.security.cert.CertificateFactory;

final class ContentSignature {
    static void read(File file, Signature signature) throws Exception {
        try (FileInputStream stream = new FileInputStream(file)) {
            byte[] buffer = new byte[8192];
            for (int count; (count = stream.read(buffer)) != -1;) signature.update(buffer, 0, count);
        }
    }

    static boolean verify(File file, byte[] certificate, byte[] signed) throws Exception {
        Signature verifier = Signature.getInstance("SHA256withRSA");
        verifier.initVerify(CertificateFactory.getInstance("X.509")
            .generateCertificate(new ByteArrayInputStream(certificate)));
        read(file, verifier);
        return verifier.verify(signed);
    }

    private ContentSignature() {}
}
