import app.photovault.phone.core.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** The real phone server, with a folder instead of a phone. Commands on stdin: code, refuse, allow, problem X, ok, cut N (drop the next N transfers midway). */
public class FakePhone {
    static volatile boolean allow = true; static volatile String problem; static volatile int cut; static volatile Boolean charging = false; static volatile Map<String, String> told = new TreeMap<>(); static final Map<String, Set<String>> got = new ConcurrentHashMap<>();
    public static void main(String[] a) throws Exception {
        Path root = Paths.get(a[0]).toRealPath(); int port = Integer.parseInt(a[1]); Map<String, String> known = new ConcurrentHashMap<>(); Crypto.Identity me = Crypto.newIdentity();
        Photos photos = new Photos() {
            Path at(String id) throws IOException { Path p = root.resolve(new String(Base64.getUrlDecoder().decode(id), "UTF-8")).normalize(); if (!p.startsWith(root) || !Files.exists(p)) throw new FileNotFoundException(); return p; }
            long mod(Path p) throws IOException { return Files.getLastModifiedTime(p).toMillis() / 1000; }
            public String problem() { return problem; }
            public Boolean charging() { return charging; }
            public String mark() { String m = sum(); Set<String> now = new HashSet<>(); try { list(i -> now.add(i.path + i.modified)); } catch (IOException e) { return null; } marks.put(m, now); return m; }
            final Map<String, Set<String>> marks = new ConcurrentHashMap<>();
            String sum() { try (java.util.stream.Stream<Path> w = Files.walk(root)) { long n = 0; for (Path p : w.filter(Files::isRegularFile).toList()) n = n * 31 + mod(p) + p.hashCode(); return Long.toString(n, 36); } catch (IOException e) { return null; } }
            public boolean recent(String mark, Sink s) throws IOException { Set<String> old = marks.get(mark); if (old == null) return false; list(i -> { if (!old.contains(i.path + i.modified)) s.item(i); }); return true; }
            public void list(Sink s) throws IOException { List<Path> l; try (java.util.stream.Stream<Path> w = Files.walk(root)) { l = w.filter(Files::isRegularFile).sorted().toList(); } for (Path p : l) { String r = root.relativize(p).toString().replace('\\', '/'); s.item(new Item(Base64.getUrlEncoder().withoutPadding().encodeToString(r.getBytes("UTF-8")), r, p.getFileName().toString(), Files.size(p), mod(p), 0)); } }
            public Open open(String id) throws IOException { Path p = at(id); boolean drop = cut > 0 && Files.size(p) > 300_000; if (drop) cut--; FileInputStream in = drop ? new FileInputStream(p.toFile()) { long n; public int read(byte[] b, int o, int c) throws IOException { if (n > 150_000) throw new IOException("cut"); int r = super.read(b, o, c); n += r; return r; } } : new FileInputStream(p.toFile()); return new Open(in, Files.size(p), mod(p)) { public void close() throws IOException { in.close(); } }; }
            public byte[] thumb(String id) throws IOException {
                if (at(id).toString().endsWith(".mp4")) throw new IOException("No picture of a video here");
                java.awt.image.BufferedImage i = javax.imageio.ImageIO.read(at(id).toFile()); if (i == null) return Files.readAllBytes(at(id)); // the tests use random bytes for photos
                int w = 640, h = Math.max(1, 640 * i.getHeight() / i.getWidth()); java.awt.image.BufferedImage o = new java.awt.image.BufferedImage(w, h, java.awt.image.BufferedImage.TYPE_INT_RGB); o.getGraphics().drawImage(i, 0, 0, w, h, null);
                java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream(); javax.imageio.ImageIO.write(o, "jpg", b); return b.toByteArray();
            }
            public Map<String, String> delete(List<Want> w, String laptop, Cancel c) throws IOException { Map<String, String> r = new HashMap<>(); try { Thread.sleep(300); } catch (InterruptedException e) { } for (Want x : w) { Path p; try { p = at(x.id); } catch (FileNotFoundException e) { r.put(x.id, "missing"); continue; } if (Files.size(p) != x.size || mod(p) != x.modified) r.put(x.id, "changed"); else if (!allow) r.put(x.id, "refused"); else { Files.delete(p); r.put(x.id, "deleted"); } } return r; }
        };
        VaultServer.Memory memory = new VaultServer.Memory() { public String id() { return "test-phone-" + (a.length > 2 ? a[2].hashCode() : 1); } public String name() { return a.length > 2 ? a[2] : "Test \"phone\" é"; } public Crypto.Identity identity() { return me; } public String laptop(String h) { return known.get(h); } public void paired(String l, String h) { known.put(h, l); } public void forget(String h) { known.remove(h); } public void status(String h, Map<String, String> m) { told = new TreeMap<>(m); } public synchronized void got(String h, boolean all, List<String> l) { if (all) got.remove(h); got.computeIfAbsent(h, k -> new TreeSet<>()).addAll(l); } public synchronized int got(String h) { return got.getOrDefault(h, new TreeSet<>()).size(); } public Year year(String h) { return new Year(new File(root.getParent().toFile(), "year")); } };
        VaultServer s = new VaultServer(photos, memory, new VaultServer.Watcher() { public void working(boolean b) { } public void sent(String n, long b, boolean w) { } public void changed() { } }, port); s.start(); System.out.println("ready");
        BufferedReader r = new BufferedReader(new InputStreamReader(System.in)); for (String l; (l = r.readLine()) != null; ) { switch (l.split(" ")[0]) { case "code": System.out.println(s.showCode()); break; case "scanned": s.scanned(l.split(" ")[1]); System.out.println("ok"); break; case "year": { Year y = new Year(new File(root.getParent().toFile(), "year")); File[] f = new File(root.getParent().toFile(), "year").listFiles((d, n) -> n.endsWith(".jpg")); System.out.println(y.rows().size() + " " + (f == null ? 0 : f.length) + " " + y.stamp().length()); break; } case "ring": s.ring(); System.out.println("ok"); break; case "charger": charging = l.endsWith("on"); s.ring(); System.out.println("ok"); break; case "told": System.out.println(told); break; case "got": { Set<String> names = new TreeSet<>(); for (Set<String> x : got.values()) for (String y : x) { String f = new String(Base64.getUrlDecoder().decode(y.split(" ")[0]), "UTF-8"); names.add(f.substring(f.lastIndexOf('/') + 1)); } System.out.println(names); break; }
            case "ask": { String[] w = l.split(" "); for (String h : known.keySet()) s.ask(h, w[1], w[2]); System.out.println("ok"); break; } case "refuse": allow = false; System.out.println("ok"); break; case "allow": allow = true; System.out.println("ok"); break; case "problem": problem = l.substring(8); System.out.println("ok"); break; case "ok": problem = null; System.out.println("ok"); break; case "cut": cut = Integer.parseInt(l.substring(4)); System.out.println("ok"); break; } } System.exit(0);
    }
}
