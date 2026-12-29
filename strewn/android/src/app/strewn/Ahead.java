package app.strewn;

import android.content.Context;
import android.graphics.Bitmap;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;

/** Looks at the photos before anyone asks for a recap, one at a time and quietly, and keeps what it saw in a small file on this phone. */
public final class Ahead {
    private Ahead() { }
    private static Map<String, String> known; private static boolean running;
    private static File file(Context c) { return new File(c.getFilesDir(), "looked.txt"); }
    private static synchronized Map<String, String> known(Context c) {
        if (known != null) return known; Map<String, String> m = new ConcurrentHashMap<>();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(new FileInputStream(file(c)), "UTF-8"))) { for (String l; (l = r.readLine()) != null;) { int i = l.indexOf(','); if (i > 0 && l.split(",").length == 15) m.put(l.substring(0, i), l.substring(i + 1)); } } catch (IOException e) { /* nothing yet */ }
        if (m.size() > 40_000) { m.clear(); file(c).delete(); } return known = m;
    }
    private static synchronized void keep(Context c, String id, String v) { known.put(id, v); try (FileOutputStream o = new FileOutputStream(file(c), true)) { o.write((id + "," + v + "\n").getBytes("UTF-8")); } catch (IOException e) { /* it is looked at again next time */ } }
    /** Everything known: one photo on each line, its id first. */
    static byte[] all(Context c) throws IOException { StringBuilder b = new StringBuilder(); for (Map.Entry<String, String> e : known(c).entrySet()) b.append(e.getKey()).append(',').append(e.getValue()).append('\n'); return b.toString().getBytes("UTF-8"); }
    static String of(Context c, Library l, String id) throws IOException {
        String had = known(c).get(id); if (had != null) return had; Bitmap b = l.thumb(id, 256); int faces = Library.faces(b);
        float k = 256f / Math.max(b.getWidth(), b.getHeight()); int w = Math.max(16, Math.round(b.getWidth() * k)), h = Math.max(16, Math.round(b.getHeight() * k));
        if (b.getConfig() != Bitmap.Config.ARGB_8888) { Bitmap x = b.copy(Bitmap.Config.ARGB_8888, false); b.recycle(); if (x == null) throw new IOException("No picture"); b = x; }
        if (b.getWidth() != w || b.getHeight() != h) { Bitmap x = Bitmap.createScaledBitmap(b, w, h, true); if (x != b) b.recycle(); b = x; }
        int[] d = new int[w * h]; b.getPixels(d, 0, w, 0, 0, w, h); b.recycle(); String v = faces + "," + Look.of(d, w, h); keep(c, id, v); return v;
    }
    /** Starts in the background unless it is at work already, or the phone is saving its battery. */
    public static synchronized void start(Context any) {
        final Context c = any.getApplicationContext(); if (running || c.getSystemService(android.os.PowerManager.class).isPowerSaveMode()) return; running = true;
        Thread t = new Thread(() -> {
            android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_BACKGROUND);
            try {
                Thread.sleep(3500); Calendar from = Calendar.getInstance(); from.set(from.get(Calendar.YEAR) - 1, Calendar.JANUARY, 1, 0, 0, 0); Library l = new Library(c); JSONArray a = new JSONArray(l.list(from.getTimeInMillis(), System.currentTimeMillis() + 86_400_000L)); Map<String, String> k = known(c);
                List<String> todo = new ArrayList<>(); for (int i = 0; i < a.length(); i++) { String id = a.getJSONArray(i).getString(0); if (!k.containsKey(id)) todo.add(id); }
                // In this order any first part of the photos is spread evenly over the whole time.
                int n = todo.size(); Integer[] at = new Integer[n]; for (int i = 0; i < n; i++) at[i] = i; java.util.Arrays.sort(at, (x, y) -> Double.compare(x * .6180339887 % 1, y * .6180339887 % 1));
                for (int i : at) { try { of(c, l, todo.get(i)); } catch (IOException | RuntimeException | OutOfMemoryError e) { /* the next one */ } Thread.sleep(10); }
            } catch (InterruptedException | org.json.JSONException | RuntimeException e) { /* there is always the next start */ } finally { synchronized (Ahead.class) { running = false; } }
        }, "ahead"); t.setDaemon(true); t.start();
    }
}
