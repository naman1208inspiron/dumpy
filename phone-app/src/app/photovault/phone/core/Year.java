package app.photovault.phone.core;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * What one laptop holds of the current year, so that the year in review and Create on this phone also know the photos
 * that have left it: a list, and small copies of some of them. Nothing here is ever sent anywhere.
 */
public final class Year {
    private static final Object LOCK = new Object();
    private final File dir;
    public Year(File dir) { this.dir = dir; }

    private static String text(File f) { try (InputStream in = new FileInputStream(f)) { ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] p = new byte[1 << 16]; for (int n; (n = in.read(p)) > 0; ) b.write(p, 0, n); return b.toString("UTF-8"); } catch (IOException e) { return ""; } }
    private static void write(File f, byte[] b, boolean more) throws IOException { try (OutputStream o = new FileOutputStream(f, more)) { o.write(b); } }
    /** Which list this is; empty when there is none, or when it did not arrive completely. */
    public String stamp() { synchronized (LOCK) { return text(new File(dir, "stamp")).trim(); } }
    /** One JSON array per photo, as the laptop sent them. */
    public List<String> rows() { synchronized (LOCK) { List<String> l = new ArrayList<>(); for (String s : text(new File(dir, "rows")).split("\n")) if (s.startsWith("[") && s.endsWith("]")) l.add(s); return l; } }
    public File picture(String id) { return new File(dir, id + ".jpg"); }

    void add(boolean first, byte[] b) throws IOException { synchronized (LOCK) { dir.mkdirs(); File f = new File(dir, "rows.new"); if (f.length() > 24_000_000) throw new IOException("Too much"); write(f, b, !first); } }
    /** Keeps only the wanted pictures and says which are still missing. */
    List<String> want(List<String> ids) {
        synchronized (LOCK) { Set<String> left = new LinkedHashSet<>(ids); File[] have = dir.listFiles(); if (have != null) for (File f : have) if (f.getName().endsWith(".jpg") && !left.remove(f.getName().substring(0, f.getName().length() - 4))) f.delete(); return new ArrayList<>(left); }
    }
    void picture(String id, byte[] b) throws IOException { File t = new File(dir, id + ".part"); write(t, b, false); if (!t.renameTo(picture(id))) throw new IOException("Not kept"); }
    void done(String stamp) throws IOException { synchronized (LOCK) { File to = new File(dir, "rows"); to.delete(); if (!new File(dir, "rows.new").renameTo(to)) throw new IOException("Not kept"); write(new File(dir, "stamp"), stamp.getBytes(StandardCharsets.UTF_8), false); } }
    public void drop() { synchronized (LOCK) { File[] l = dir.listFiles(); if (l != null) for (File f : l) f.delete(); dir.delete(); } }
}
