package app.photovault.phone.core;

import java.io.*;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;

/**
 * Answers one kind of client: a laptop running Photo Vault. Everything travels over TLS, and everything
 * except "are you Photo Vault?" and pairing needs the token handed out when that laptop was paired.
 */
public final class VaultServer implements Closeable {
    public static final int PORT = 47800;
    private static final int MAX_CLIENTS = 24, TRIES = 5;

    /** Remembers this phone's identity and the laptops it has been paired with. */
    public interface Memory {
        String id(); String name(); Crypto.Identity identity() throws Exception;
        /** The laptop's name, or null if this token is unknown. */
        String laptop(String tokenHash);
        void paired(String laptop, String tokenHash); void forget(String tokenHash);
        /** What the laptop last said about this phone's backup, for the screen. */
        default void status(String hash, Map<String, String> state) { }
        /** A change of settings that laptop has not picked up yet. It outlives the app, so it can be made while the laptop is away. */
        default String wish(String hash) { return null; } default void wish(String hash, String value) { }
        /** Photos whose copy that laptop has read back and compared, as "id modified". `all` replaces what was known before. */
        default void got(String hash, boolean all, List<String> photos) { }
        /** How many photos that laptop is known to hold. */
        default int got(String hash) { return 0; }
        /** Where that laptop's part of the year is kept, or null when this phone does not keep it. */
        default Year year(String hash) { return null; }
    }
    /** Tells the screen and the notification what is going on. Called from many threads. */
    public interface Watcher { void working(boolean busy); void sent(String name, long bytes, boolean whole); void changed(); }

    private final Photos photos; private final Memory memory; private final Watcher watcher; private final int port;
    private final Set<Socket> open = ConcurrentHashMap.newKeySet(); private final ExecutorService pool = Executors.newCachedThreadPool();
    private ServerSocket server; private String fingerprint; private int busy;
    private String code; private int tries; private boolean scanned; // guarded by this

    public VaultServer(Photos photos, Memory memory, Watcher watcher, int port) { this.photos = photos; this.memory = memory; this.watcher = watcher; this.port = port; }

    public void start() throws Exception {
        Crypto.Identity me = memory.identity(); fingerprint = me.fingerprint();
        ServerSocket s = me.context().getServerSocketFactory().createServerSocket(); s.setReuseAddress(true); s.bind(new InetSocketAddress(port), 32); server = s;
        Thread t = new Thread(() -> { while (!s.isClosed()) try { accept(s.accept()); } catch (IOException e) { if (s.isClosed()) return; pause(200); } }, "photo-vault-accept"); t.setDaemon(true); t.start();
    }
    private static void pause(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
    private void accept(Socket c) throws IOException { if (open.size() >= MAX_CLIENTS) { c.close(); return; } open.add(c); try { pool.execute(() -> serve(c)); } catch (RejectedExecutionException e) { c.close(); } }
    @Override public void close() { try { if (server != null) server.close(); } catch (IOException ignored) { } for (Socket c : open) quietly(c); pool.shutdownNow(); }
    private static void quietly(Closeable c) { try { c.close(); } catch (IOException ignored) { } }

    /** Pairing is possible only while a code is on the screen. */
    public synchronized String showCode() { code = Crypto.newCode(); tries = 0; scanned = false; return code; }
    /** The code was read from the laptop's screen, so that laptop may call at once. */
    public synchronized void scanned(String c) { if (!c.matches("[A-HJKMNP-Z2-9]{8}")) return; code = c; tries = 0; scanned = true; }
    public synchronized boolean scanned() { return code != null && scanned; }
    public synchronized void hideCode() { code = null; }
    public synchronized String code() { return code; }

    // ---- HTTP, just enough of it ----
    private static final class Request { String method, path, token = ""; final Map<String, String> query = new HashMap<>(); byte[] body = new byte[0]; boolean keep = true;
        long number(String k) throws Refused { try { return Long.parseLong(query.getOrDefault(k, "0")); } catch (NumberFormatException e) { throw new Refused(400, "Bad number"); } } }
    private static final class Refused extends IOException { final int status; Refused(int status, String why) { super(why); this.status = status; } }

    private void serve(Socket c) {
        try {
            c.setTcpNoDelay(true); c.setSoTimeout(90_000); InputStream in = new BufferedInputStream(c.getInputStream(), 1 << 14); OutputStream out = c.getOutputStream();
            for (Request q; (q = read(in)) != null; ) {
                boolean keep; try { keep = answer(q, out) && q.keep; } catch (Refused e) { reply(out, e.status, "application/json", ("{\"error\":" + quote(e.getMessage()) + "}").getBytes(StandardCharsets.UTF_8)); keep = q.keep; }
                if (!keep) break;
            }
        } catch (Exception ignored) { /* the laptop went away, or was not a Photo Vault */ } finally { open.remove(c); quietly(c); }
    }
    private static String line(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream(); for (int x; (x = in.read()) != '\n'; ) { if (x < 0) return b.size() == 0 ? null : b.toString("UTF-8"); if (b.size() > 8192) throw new IOException("Line too long"); if (x != '\r') b.write(x); } return b.toString("UTF-8");
    }
    private static Map<String, String> fields(String s) throws IOException { Map<String, String> m = new HashMap<>(); for (String p : s.split("&")) { int e = p.indexOf('='); if (e > 0) try { m.put(p.substring(0, e), URLDecoder.decode(p.substring(e + 1), "UTF-8")); } catch (IllegalArgumentException x) { throw new IOException("Bad encoding"); } } return m; }
    private static Request read(InputStream in) throws IOException {
        String first = line(in); if (first == null) return null; String[] w = first.split(" "); if (w.length != 3) throw new IOException("Not HTTP");
        Request q = new Request(); q.method = w[0]; int cut = w[1].indexOf('?'); q.path = cut < 0 ? w[1] : w[1].substring(0, cut); if (cut >= 0) q.query.putAll(fields(w[1].substring(cut + 1)));
        int length = 0, count = 0;
        for (String h; !(h = String.valueOf(line(in))).isEmpty(); ) {
            if (h.equals("null") || ++count > 60) throw new IOException("Bad headers"); int colon = h.indexOf(':'); if (colon < 0) continue; String k = h.substring(0, colon).trim().toLowerCase(Locale.ROOT), v = h.substring(colon + 1).trim();
            if (k.equals("content-length")) try { length = Integer.parseInt(v); } catch (NumberFormatException e) { throw new IOException("Bad length"); }
            else if (k.equals("authorization") && v.startsWith("Bearer ")) q.token = v.substring(7); else if (k.equals("connection") && v.equalsIgnoreCase("close")) q.keep = false;
        }
        if (length < 0 || length > 1 << 20) throw new IOException("Too large"); q.body = new byte[length]; for (int n = 0; n < length; ) { int r = in.read(q.body, n, length - n); if (r < 0) throw new EOFException(); n += r; } return q;
    }
    private static void head(OutputStream out, int status, String type, long length, String more) throws IOException {
        out.write(("HTTP/1.1 " + status + (status < 300 ? " OK" : " No") + "\r\nContent-Type: " + type + "\r\n" + (length >= 0 ? "Content-Length: " + length + "\r\n" : "Connection: close\r\n") + more + "\r\n").getBytes(StandardCharsets.US_ASCII));
    }
    private static void reply(OutputStream out, int status, String type, byte[] b) throws IOException { head(out, status, type, b.length, ""); out.write(b); out.flush(); }
    private static void json(OutputStream out, String s) throws IOException { reply(out, 200, "application/json", s.getBytes(StandardCharsets.UTF_8)); }
    static String quote(String s) {
        StringBuilder b = new StringBuilder("\""); for (char c : String.valueOf(s).toCharArray()) { if (c == '"' || c == '\\') b.append('\\').append(c); else if (c < 32 || c == 0x2028 || c == 0x2029 || Character.isSurrogate(c)) b.append(String.format("\\u%04x", (int) c)); else b.append(c); } return b.append('"').toString();
    }

    // ---- what a laptop can ask ----
    private boolean answer(Request q, OutputStream out) throws Exception {
        if (q.path.equals("/hello")) { boolean pairing = code() != null; json(out, "{\"app\":\"photo-vault\",\"v\":1,\"id\":" + quote(memory.id()) + ",\"pairing\":" + pairing + (pairing ? ",\"name\":" + quote(memory.name()) + ",\"scanned\":" + scanned() : "") + "}"); return true; }
        if (q.path.equals("/pair") && q.method.equals("POST")) { pair(q, out); return true; }
        String hash = Crypto.sha256(q.token), laptop = q.token.isEmpty() ? null : memory.laptop(hash); if (laptop == null) throw new Refused(401, "UNPAIRED"); boolean back = !here(hash); seen.put(hash, System.nanoTime()); if (back) watcher.changed();
        if (q.path.equals("/ready")) { String p = photos.problem(); json(out, "{\"name\":" + quote(memory.name()) + ",\"problem\":" + (p == null ? "null" : quote(p)) + "}"); return true; }
        if (q.path.equals("/watch")) { watch(q, hash, out); return true; }
        if (q.path.equals("/status") && q.method.equals("POST")) { status(q, hash); json(out, "{}"); return true; }
        if (q.path.equals("/got") && q.method.equals("POST")) { List<String> l = new ArrayList<>(); for (String s : new String(q.body, StandardCharsets.UTF_8).split("\n")) if (s.matches("\\S{1,400} \\d{1,18}")) l.add(s); memory.got(hash, q.number("all") == 1, l); watcher.changed(); json(out, "{\"got\":" + memory.got(hash) + "}"); return true; }
        if (q.path.equals("/unpair") && q.method.equals("POST")) { memory.forget(hash); watcher.changed(); json(out, "{}"); return true; }
        if (q.path.startsWith("/year") && q.method.equals("POST") && memory.year(hash) != null) { year(q, memory.year(hash), out); return true; }
        String problem = photos.problem(); if (problem != null) throw new Refused(403, problem);
        work(1);
        try {
            switch (q.path) {
                case "/scan": scan(out); return false;
                case "/recent": recent(q, out); return false;
                case "/file": file(q, out); return true;
                case "/hash": hash(q, out); return true;
                case "/thumb": { byte[] b; try { b = photos.thumb(q.query.get("id")); } catch (Exception e) { throw new Refused(404, "No thumbnail"); } reply(out, 200, "image/jpeg", b); return true; }
                case "/delete": if (q.method.equals("POST")) { delete(q, laptop, out); return false; } // else fall through
                default: throw new Refused(404, "Unknown request");
            }
        } finally { work(-1); }
    }
    /** The laptop hands over its part of the year: the list in pieces, then the pictures that are missing, then "that was all". */
    private void year(Request q, Year y, OutputStream out) throws IOException {
        switch (q.path) {
            case "/year": y.add(q.number("first") == 1, q.body); json(out, "{}"); return;
            case "/yearwant": { List<String> l = new ArrayList<>(); for (String s : new String(q.body, StandardCharsets.UTF_8).split("\n")) if (s.matches("\\d{1,15}")) l.add(s); if (l.size() > 1000) throw new Refused(400, "Bad request"); json(out, "{\"need\":[" + String.join(",", y.want(l)) + "]}"); return; }
            case "/yearpic": { String id = q.query.getOrDefault("id", ""); if (!id.matches("\\d{1,15}") || q.body.length < 100 || (q.body[0] & 255) != 0xFF || (q.body[1] & 255) != 0xD8) throw new Refused(400, "Bad request"); y.picture(id, q.body); json(out, "{}"); return; }
            case "/yeardone": { String s = q.query.getOrDefault("stamp", ""); if (!s.matches("[0-9a-f]{8,64}")) throw new Refused(400, "Bad request"); y.done(s); watcher.changed(); json(out, "{}"); return; }
            default: throw new Refused(404, "Unknown request");
        }
    }
    // ---- the open line ----
    // The laptop keeps one question open here. It is answered at once when something changes, otherwise after a while,
    // so new photos, a tap on "Back up now" or the charger reach the laptop without either side asking all the time.
    private final Object bell = new Object(); private int turn = 1; private final Map<String, Map<String, String>> asks = new HashMap<>(); // both guarded by bell
    /** Something the laptop should know about has changed. */
    public void ring() { synchronized (bell) { turn++; bell.notifyAll(); } }
    /** Leaves a wish for one laptop. It stays until that laptop says it is taken care of. */
    public void ask(String laptop, String key, String value) { if (key.equals("plan")) { memory.wish(laptop, value); ring(); return; } synchronized (bell) { asks.computeIfAbsent(laptop, k -> new TreeMap<>()).put(key, value); turn++; bell.notifyAll(); } }
    private final Map<String, Long> seen = new ConcurrentHashMap<>();
    /** Whether that laptop has been in touch just now. Its open question lasts up to 50 seconds. */
    public boolean here(String laptop) { Long t = seen.get(laptop); return t != null && System.nanoTime() - t < 65_000_000_000L; }
    /** A wish that the laptop has not picked up yet, or null. */
    public String asked(String laptop, String key) { if (key.equals("plan")) return memory.wish(laptop); synchronized (bell) { return asks.getOrDefault(laptop, Collections.emptyMap()).get(key); } }
    private void watch(Request q, String hash, OutputStream out) throws IOException, InterruptedException {
        long seen = q.number("seen"), until = System.nanoTime() + Math.max(0, Math.min(50, q.number("wait"))) * 1_000_000_000L; int n; StringBuilder a = new StringBuilder();
        synchronized (bell) {
            for (long left; turn == seen && (left = (until - System.nanoTime()) / 1_000_000) > 0; ) bell.wait(left);
            n = turn; for (Map.Entry<String, String> e : asks.getOrDefault(hash, Collections.emptyMap()).entrySet()) a.append(a.length() > 0 ? "," : "").append(quote(e.getKey())).append(':').append(quote(e.getValue()));
        }
        String plan = memory.wish(hash); if (plan != null) a.append(a.length() > 0 ? "," : "").append("\"plan\":").append(quote(plan));
        if (memory.laptop(hash) == null) throw new Refused(401, "UNPAIRED"); String p = photos.problem(), mark = p == null ? photos.mark() : null; Boolean c = photos.charging();
        json(out, "{\"n\":" + n + ",\"name\":" + quote(memory.name()) + ",\"problem\":" + (p == null ? "null" : quote(p)) + ",\"mark\":" + (mark == null ? "null" : quote(mark)) + ",\"charging\":" + c + ",\"got\":" + memory.got(hash) + (memory.year(hash) == null ? "" : ",\"year\":" + quote(memory.year(hash).stamp())) + ",\"asks\":{" + a + "}}");
    }
    private void status(Request q, String hash) throws IOException {
        Map<String, String> m = fields(new String(q.body, StandardCharsets.UTF_8));
        synchronized (bell) { Map<String, String> w = asks.get(hash); if (w != null) for (Map.Entry<String, String> e : m.entrySet()) if (e.getKey().startsWith("done.")) w.remove(e.getKey().substring(5), e.getValue()); }
        String plan = m.get("done.plan"); if (plan != null && plan.equals(memory.wish(hash))) memory.wish(hash, null);
        m.keySet().removeIf(k -> k.startsWith("done.")); memory.status(hash, m); watcher.changed();
    }
    private void work(int by) { boolean now, before; synchronized (this) { before = busy > 0; busy += by; now = busy > 0; } if (now != before) watcher.working(now); }

    // Both sides prove they know the code on the phone's screen, tied to the certificate each of them sees.
    // Someone in the middle has a different certificate, so the proofs do not match.
    private void pair(Request q, OutputStream out) throws Exception {
        Map<String, String> f = fields(new String(q.body, StandardCharsets.UTF_8)); String nonce = f.getOrDefault("nonce", ""), proof = f.getOrDefault("proof", ""), name = f.getOrDefault("name", "Laptop"), now;
        if (nonce.length() < 32 || nonce.length() > 128) throw new Refused(400, "Bad request");
        synchronized (this) { if (code == null) throw new Refused(403, "NO_CODE"); if (++tries > TRIES) { code = Crypto.newCode(); scanned = false; tries = 1; watcher.changed(); } now = code; }
        byte[] key = Crypto.stretch(now, nonce); if (!Crypto.same(proof, Crypto.mac(key, "laptop|" + fingerprint))) throw new Refused(403, "WRONG_CODE");
        synchronized (this) { if (!now.equals(code)) throw new Refused(403, "WRONG_CODE"); code = null; }
        String token = Crypto.newToken(); memory.paired(name.length() > 40 ? name.substring(0, 40) : name, Crypto.sha256(token)); watcher.changed();
        json(out, "{\"token\":" + quote(token) + ",\"name\":" + quote(memory.name()) + ",\"id\":" + quote(memory.id()) + ",\"proof\":" + quote(Crypto.mac(key, "phone|" + fingerprint + "|" + token)) + "}");
    }
    private void scan(OutputStream out) throws IOException {
        head(out, 200, "application/x-ndjson", -1, ""); Writer w = new BufferedWriter(new OutputStreamWriter(out, StandardCharsets.UTF_8), 1 << 16); int[] n = { 0 };
        photos.list(i -> { w.write(row(i)); if (++n[0] % 200 == 0) w.flush(); });
        w.write("{\"done\":" + n[0] + "}\n"); w.flush(); // without this last line the laptop knows the list was cut off
    }
    private static String row(Photos.Item i) { return "{\"uid\":" + quote(i.id) + ",\"path\":" + quote(i.path) + ",\"name\":" + quote(i.name) + ",\"size\":" + i.size + ",\"modified\":" + i.modified + ",\"taken\":" + i.taken + "}\n"; }
    /** A new photo should be on the laptop seconds later, without going through all the others. */
    private void recent(Request q, OutputStream out) throws IOException {
        StringBuilder b = new StringBuilder(); int[] n = { 0 }; if (!photos.recent(q.query.getOrDefault("mark", ""), i -> { b.append(row(i)); n[0]++; })) throw new Refused(404, "FULL");
        head(out, 200, "application/x-ndjson", -1, ""); out.write(b.append("{\"done\":").append(n[0]).append("}\n").toString().getBytes(StandardCharsets.UTF_8)); out.flush();
    }
    private Photos.Open original(Request q) throws IOException {
        Photos.Open o; try { o = photos.open(q.query.get("id")); } catch (FileNotFoundException e) { throw new Refused(404, "MISSING"); }
        if (o.size != q.number("size") || o.modified != q.number("modified")) { quietly(o); throw new Refused(409, "CHANGED"); } return o;
    }
    private void file(Request q, OutputStream out) throws IOException {
        try (Photos.Open o = original(q)) {
            long from = q.number("from"); if (from < 0 || from > o.size) throw new Refused(416, "Bad start"); if (from > 0) o.in.getChannel().position(o.in.getChannel().position() + from);
            head(out, 200, "application/octet-stream", o.size - from, ""); byte[] b = new byte[1 << 17]; long left = o.size - from, told = 0; String name = q.query.getOrDefault("name", "");
            for (int r; left > 0; left -= r) { r = o.in.read(b, 0, (int) Math.min(b.length, left)); if (r < 0) throw new EOFException("File got shorter"); out.write(b, 0, r); told += r; if (told > 4 << 20) { watcher.sent(name, told, false); told = 0; } }
            out.flush(); watcher.sent(name, told, true);
        }
    }
    private void hash(Request q, OutputStream out) throws Exception {
        try (Photos.Open o = original(q)) { MessageDigest d = MessageDigest.getInstance("SHA-256"); byte[] b = new byte[1 << 17]; long n = 0; for (int r; (r = o.in.read(b)) > 0; n += r) d.update(b, 0, r); if (n != o.size) throw new Refused(409, "CHANGED"); json(out, "{\"sha256\":\"" + Crypto.hex(d.digest()) + "\"}"); }
    }
    private void delete(Request q, String laptop, OutputStream out) throws Exception {
        List<Photos.Want> want = new ArrayList<>(); for (String l : new String(q.body, StandardCharsets.UTF_8).split("\n")) { String[] p = l.trim().split(" "); if (p.length == 3) try { want.add(new Photos.Want(p[0], Long.parseLong(p[1]), Long.parseLong(p[2]))); } catch (NumberFormatException e) { throw new Refused(400, "Bad request"); } }
        if (want.isEmpty() || want.size() > 2000) throw new Refused(400, "Bad request");
        head(out, 200, "application/x-ndjson", -1, ""); boolean[] gone = { false }; Future<Map<String, String>> f = pool.submit(() -> photos.delete(want, laptop, () -> gone[0]));
        Map<String, String> r;
        for (;;) try { r = f.get(2, TimeUnit.SECONDS); break; } catch (TimeoutException e) { try { out.write("{\"waiting\":true}\n".getBytes(StandardCharsets.US_ASCII)); out.flush(); } catch (IOException x) { gone[0] = true; throw x; } }
        StringBuilder b = new StringBuilder("{\"results\":{"); for (Map.Entry<String, String> e : r.entrySet()) { if (b.charAt(b.length() - 1) != '{') b.append(','); b.append(quote(e.getKey())).append(':').append(quote(e.getValue())); } out.write(b.append("}}\n").toString().getBytes(StandardCharsets.UTF_8)); out.flush();
    }
}
