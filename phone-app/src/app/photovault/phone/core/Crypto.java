package app.photovault.phone.core;

import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.PKCS8EncodedKeySpec;
import javax.crypto.Mac;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;

/** The phone's own certificate, and the maths behind pairing. */
public final class Crypto {
    private Crypto() { }
    static final SecureRandom RANDOM = new SecureRandom();
    static final int ROUNDS = 200_000;
    // No 0/O or 1/I/L: the code is read off one screen and typed on another.
    static final String LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    public static final class Identity {
        public final byte[] key, cert;
        public Identity(byte[] key, byte[] cert) { this.key = key; this.cert = cert; }
        public String fingerprint() throws GeneralSecurityException { return hex(MessageDigest.getInstance("SHA-256").digest(cert)); }
        public SSLContext context() throws Exception {
            PrivateKey k = KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(key));
            Certificate c = CertificateFactory.getInstance("X.509").generateCertificate(new java.io.ByteArrayInputStream(cert));
            KeyStore ks = KeyStore.getInstance(KeyStore.getDefaultType()); ks.load(null, null);
            char[] none = new char[0]; ks.setKeyEntry("phone", k, none, new Certificate[] { c });
            KeyManagerFactory f = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm()); f.init(ks, none);
            SSLContext ctx = SSLContext.getInstance("TLS"); ctx.init(f.getKeyManagers(), null, RANDOM); return ctx;
        }
    }
    /** A self-signed certificate. The laptop trusts this exact one after pairing, so no authority is involved. */
    public static Identity newIdentity() throws GeneralSecurityException {
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC"); g.initialize(new ECGenParameterSpec("secp256r1"), RANDOM); KeyPair p = g.generateKeyPair();
        byte[] algorithm = der(0x30, new byte[] { 6, 8, 0x2A, (byte) 0x86, 0x48, (byte) 0xCE, 0x3D, 4, 3, 2 }); // ecdsa-with-SHA256
        byte[] name = der(0x30, der(0x31, der(0x30, new byte[] { 6, 3, 0x55, 4, 3 }, der(0x0C, "Photo Vault".getBytes(StandardCharsets.UTF_8)))));
        byte[] dates = der(0x30, der(0x17, "200101000000Z".getBytes(StandardCharsets.US_ASCII)), der(0x18, "21000101000000Z".getBytes(StandardCharsets.US_ASCII)));
        byte[] body = der(0x30, der(0xA0, der(2, new byte[] { 2 })), der(2, new BigInteger(120, RANDOM).setBit(119).toByteArray()), algorithm, name, dates, name, p.getPublic().getEncoded());
        Signature s = Signature.getInstance("SHA256withECDSA"); s.initSign(p.getPrivate(), RANDOM); s.update(body); byte[] sig = s.sign(), bits = new byte[sig.length + 1]; System.arraycopy(sig, 0, bits, 1, sig.length);
        return new Identity(p.getPrivate().getEncoded(), der(0x30, body, algorithm, der(3, bits)));
    }
    private static byte[] der(int tag, byte[]... parts) {
        int n = 0; for (byte[] p : parts) n += p.length; ByteArrayOutputStream o = new ByteArrayOutputStream(); o.write(tag);
        if (n < 128) o.write(n); else if (n < 256) { o.write(0x81); o.write(n); } else { o.write(0x82); o.write(n >> 8); o.write(n); }
        for (byte[] p : parts) o.write(p, 0, p.length); return o.toByteArray();
    }
    public static String newCode() { StringBuilder b = new StringBuilder(); for (int i = 0; i < 8; i++) b.append(LETTERS.charAt(RANDOM.nextInt(LETTERS.length()))); return b.toString(); }
    public static String newToken() { byte[] b = new byte[32]; RANDOM.nextBytes(b); return hex(b); }
    public static String sha256(String s) throws GeneralSecurityException { return hex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8))); }
    /** Slow on purpose: someone listening on the Wi-Fi must not be able to try every code. */
    static byte[] stretch(String code, String nonce) throws GeneralSecurityException {
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(new PBEKeySpec(code.toCharArray(), ("photo-vault-pair|" + nonce).getBytes(StandardCharsets.UTF_8), ROUNDS, 256)).getEncoded();
    }
    static String mac(byte[] key, String text) throws GeneralSecurityException { Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(key, "HmacSHA256")); return hex(m.doFinal(text.getBytes(StandardCharsets.UTF_8))); }
    static boolean same(String a, String b) { return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8)); }
    public static String hex(byte[] b) { StringBuilder s = new StringBuilder(b.length * 2); for (byte x : b) s.append(Character.forDigit(x >> 4 & 15, 16)).append(Character.forDigit(x & 15, 16)); return s.toString(); }
}
