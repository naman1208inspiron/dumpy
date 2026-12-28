package app.photovault.phone;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Size;
import app.photovault.phone.core.Photos;
import java.io.*;
import java.util.*;

/** The phone's own index of photos and videos. */
final class MediaPhotos implements Photos {
    private final Context context; private final ContentResolver resolver;
    MediaPhotos(Context c) { context = c.getApplicationContext(); resolver = context.getContentResolver(); }

    static String[] permissions() {
        List<String> l = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) { l.add(Manifest.permission.READ_MEDIA_IMAGES); l.add(Manifest.permission.READ_MEDIA_VIDEO); } else l.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        l.add(Manifest.permission.ACCESS_MEDIA_LOCATION); return l.toArray(new String[0]);
    }
    static boolean allowed(Context c) { for (String p : permissions()) if (c.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false; return true; }
    @Override public String problem() { return allowed(context) ? null : "Open Dumpy on the phone and allow access to all photos and videos."; }

    /** The newest change to any photo or video. Android counts these up by itself. */
    @Override public String mark() {
        // Each storage (the phone itself, an SD card) counts on its own.
        StringBuilder m = new StringBuilder(); for (String v : new TreeSet<>(MediaStore.getExternalVolumeNames(context))) { long t = top(v); if (t < 0) return null; m.append(m.length() > 0 ? ";" : "").append(v).append('~').append(MediaStore.getVersion(context, v)).append('~').append(t); } return m.toString();
    }
    private static Uri table(boolean video, String volume) { return video ? MediaStore.Video.Media.getContentUri(volume) : MediaStore.Images.Media.getContentUri(volume); }
    private long top(String volume) {
        long top = 0; for (boolean video : new boolean[] { false, true }) { Bundle q = new Bundle(); q.putStringArray(ContentResolver.QUERY_ARG_SORT_COLUMNS, new String[] { MediaStore.MediaColumns.GENERATION_MODIFIED }); q.putInt(ContentResolver.QUERY_ARG_SORT_DIRECTION, ContentResolver.QUERY_SORT_DIRECTION_DESCENDING); q.putInt(ContentResolver.QUERY_ARG_LIMIT, 1);
            try (Cursor c = resolver.query(table(video, volume), new String[] { MediaStore.MediaColumns.GENERATION_MODIFIED }, q, null)) { if (c != null && c.moveToFirst()) top = Math.max(top, c.getLong(0)); } catch (RuntimeException e) { return -1; } }
        return top;
    }
    @Override public Boolean charging() { return context.getSystemService(android.os.BatteryManager.class).isCharging(); }
    /** Photos and videos that arrived on this phone after the given moment. */
    int since(long ms) { int n = 0; for (boolean video : new boolean[] { false, true }) try (Cursor c = resolver.query(table(video), new String[] { MediaStore.MediaColumns._ID }, MediaStore.MediaColumns.DATE_ADDED + ">?", new String[] { Long.toString(ms / 1000) }, null)) { if (c != null) n += c.getCount(); } catch (RuntimeException ignored) { } return n; }

    private static Uri table(boolean video) { return video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI; }
    /** Ids look like "p123" or "v123". */
    private static Uri uri(String id) throws FileNotFoundException {
        if (id == null || !id.matches("[pv]\\d{1,18}")) throw new FileNotFoundException("Bad id"); return ContentUris.withAppendedId(table(id.charAt(0) == 'v'), Long.parseLong(id.substring(1)));
    }
    /** Size and time as the index has them now, or null if the file is gone. */
    private long[] state(Uri u) { try (Cursor c = resolver.query(u, new String[] { MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.DATE_MODIFIED }, null, null, null)) { return c != null && c.moveToFirst() ? new long[] { c.getLong(0), c.getLong(1) } : null; } }

    @Override public boolean recent(String mark, Sink sink) throws IOException {
        Map<String, Long> from = new HashMap<>(); Set<String> here = new TreeSet<>(MediaStore.getExternalVolumeNames(context));
        for (String s : mark.split(";")) { String[] p = s.split("~"); if (p.length != 3 || !here.contains(p[0]) || !p[1].equals(MediaStore.getVersion(context, p[0]))) return false; try { from.put(p[0], Long.parseLong(p[2])); } catch (NumberFormatException e) { return false; } }
        if (!from.keySet().equals(here)) return false;
        for (Map.Entry<String, Long> e : from.entrySet()) for (boolean video : new boolean[] { false, true }) read(table(video, e.getKey()), video, MediaStore.MediaColumns.GENERATION_MODIFIED + ">?", new String[] { Long.toString(e.getValue()) }, sink); return true;
    }
    @Override public void list(Sink sink) throws IOException { for (boolean video : new boolean[] { false, true }) read(table(video), video, null, null, sink); }
    private void read(Uri table, boolean video, String where, String[] args, Sink sink) throws IOException {
        String[] want = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.RELATIVE_PATH, MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns.DATE_TAKEN, MediaStore.MediaColumns.VOLUME_NAME };
        try (Cursor c = resolver.query(table, want, where, args, null)) {
            if (c == null) throw new IOException("The phone's photo list is not available");
            while (c.moveToNext()) {
                String name = c.getString(1), dir = c.getString(2), volume = c.getString(6); if (name == null) continue; if (dir == null) dir = ""; if (!dir.isEmpty() && !dir.endsWith("/")) dir += "/";
                if (volume != null && !volume.equals(MediaStore.VOLUME_EXTERNAL_PRIMARY)) dir = "SD card " + volume + "/" + dir;
                sink.item(new Item((video ? "v" : "p") + c.getLong(0), dir + name, name, c.getLong(3), c.getLong(4), c.getLong(5)));
            }
        }
    }
    @Override public Open open(String id) throws IOException {
        Uri u = uri(id); long[] s = state(u); if (s == null) throw new FileNotFoundException(); AssetFileDescriptor f;
        try {
            // Ask for the file exactly as stored: with its location, and without converting newer video formats.
            Uri whole = MediaStore.setRequireOriginal(u);
            if (Build.VERSION.SDK_INT >= 31) { Bundle o = new Bundle(); o.putBoolean(MediaStore.EXTRA_ACCEPT_ORIGINAL_MEDIA_FORMAT, true); f = resolver.openTypedAssetFileDescriptor(whole, "*/*", o); } else f = resolver.openAssetFileDescriptor(whole, "r");
        } catch (SecurityException | UnsupportedOperationException e) { throw new IOException("The phone did not allow reading this file"); }
        if (f == null) throw new FileNotFoundException(); long size = f.getParcelFileDescriptor().getStatSize();
        return new Open(new FileInputStream(f.getFileDescriptor()), size, s[1]) { @Override public void close() throws IOException { f.close(); } };
    }
    @Override public byte[] thumb(String id) throws IOException {
        Bitmap b = resolver.loadThumbnail(uri(id), new Size(640, 640), null); ByteArrayOutputStream o = new ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.JPEG, 82, o); b.recycle(); return o.toByteArray();
    }
    /** One picture for the screen: turned the right way, in any format this phone can read, no larger than needed. */
    byte[] big(String id, int max) throws IOException {
        Bitmap b = android.graphics.ImageDecoder.decodeBitmap(android.graphics.ImageDecoder.createSource(resolver, uri(id)), (d, info, src) -> { d.setAllocator(android.graphics.ImageDecoder.ALLOCATOR_SOFTWARE); int w = info.getSize().getWidth(), h = info.getSize().getHeight(); float k = Math.min(1, (float) max / Math.max(w, h)); d.setTargetSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); });
        ByteArrayOutputStream o = new ByteArrayOutputStream(1 << 19); b.compress(Bitmap.CompressFormat.JPEG, 90, o); b.recycle(); return o.toByteArray();
    }
    String type(String id) throws IOException { String t = resolver.getType(uri(id)); return t == null || t.equals("video/quicktime") ? "video/mp4" : t; }
    /** Everything for the screen: [id, time, width, height, seconds, name, size, modified, screenshot], times as people know them. */
    String rows() {
        StringBuilder o = new StringBuilder("["); String[] base = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DATE_TAKEN, MediaStore.MediaColumns.WIDTH, MediaStore.MediaColumns.HEIGHT, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns.ORIENTATION, MediaStore.MediaColumns.DURATION, MediaStore.MediaColumns.RELATIVE_PATH };
        for (boolean video : new boolean[] { false, true }) try (Cursor c = resolver.query(table(video), base, null, null, null)) {
            while (c != null && c.moveToNext()) {
                long t = c.getLong(1); if (t <= 0) t = c.getLong(6) * 1000; boolean side = c.getInt(7) % 180 != 0; int w = c.getInt(side ? 3 : 2), h = c.getInt(side ? 2 : 3); String name = c.getString(4);
                o.append(o.length() > 1 ? "," : "").append("[\"").append(video ? 'v' : 'p').append(c.getLong(0)).append("\",").append(t).append(',').append(w).append(',').append(h).append(',').append(c.getLong(8) / 1000).append(',').append(org.json.JSONObject.quote(name == null ? "" : name)).append(',').append(c.getLong(5)).append(',').append(c.getLong(6)).append(',').append(shot(name, c.getString(9)) ? 1 : 0).append(']');
            }
        } catch (RuntimeException ignored) { }
        return o.append(']').toString();
    }
    private static boolean shot(String name, String dir) { return (dir != null && dir.toLowerCase(Locale.ROOT).contains("screenshot")) || (name != null && name.toLowerCase(Locale.ROOT).startsWith("screenshot")); }
    Uri link(String id) throws FileNotFoundException { return uri(id); }
    byte[] tiny(String id) throws IOException { Bitmap b = resolver.loadThumbnail(uri(id), new Size(96, 96), null); ByteArrayOutputStream o = new ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.JPEG, 70, o); b.recycle(); return o.toByteArray(); }

    // ---- where photos were taken, for the year in review ----
    private static final Object SPOTS = new Object();
    /**
     * Reads the place out of each photo of a year, as [id, latitude, longitude]. What was read once is remembered in a
     * file, and one call works for a few seconds at most, so the page asks again until "left" is 0.
     */
    String spots(String year) {
        synchronized (SPOTS) {
            File f = new File(context.getFilesDir(), "spots.txt"); Map<String, String> known = new HashMap<>(); try (BufferedReader r = new BufferedReader(new FileReader(f))) { for (String l; (l = r.readLine()) != null; ) { String[] p = l.split(" ", 2); if (p.length == 2) known.put(p[0], p[1]); } } catch (IOException ignored) { }
            Calendar c0 = Calendar.getInstance(); c0.clear(); c0.set(Integer.parseInt(year), 0, 1); long from = c0.getTimeInMillis(); c0.add(Calendar.YEAR, 1); long to = c0.getTimeInMillis(), until = System.currentTimeMillis() + 2500; int left = 0, all = 0; StringBuilder o = new StringBuilder(), add = new StringBuilder();
            try (Cursor c = resolver.query(table(false), new String[] { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns.RELATIVE_PATH, MediaStore.MediaColumns.DISPLAY_NAME }, MediaStore.MediaColumns.DATE_TAKEN + ">=? and " + MediaStore.MediaColumns.DATE_TAKEN + "<?", new String[] { Long.toString(from), Long.toString(to) }, null)) {
                while (c != null && c.moveToNext()) {
                    if (shot(c.getString(3), c.getString(2))) continue; all++; String key = c.getLong(0) + "_" + c.getLong(1), at = known.get(key);
                    if (at == null) { if (System.currentTimeMillis() > until) { left++; continue; } at = place(c.getLong(0)); add.append(key).append(' ').append(at).append('\n'); }
                    if (!at.equals("-")) o.append(o.length() > 0 ? "," : "").append("[\"p").append(c.getLong(0)).append("\",").append(at).append(']');
                }
            } catch (RuntimeException ignored) { }
            if (add.length() > 0) try (FileWriter w = new FileWriter(f, f.length() < 4_000_000)) { w.write(add.toString()); } catch (IOException ignored) { }
            return "{\"left\":" + left + ",\"all\":" + all + ",\"spots\":[" + o + "]}";
        }
    }
    private String place(long id) {
        try (InputStream in = resolver.openInputStream(MediaStore.setRequireOriginal(ContentUris.withAppendedId(table(false), id)))) { float[] at = new float[2]; if (in != null && new android.media.ExifInterface(in).getLatLong(at) && (Math.abs(at[0]) > .01 || Math.abs(at[1]) > .01)) return String.format(Locale.ROOT, "%.4f,%.4f", at[0], at[1]); } catch (IOException | RuntimeException ignored) { }
        return "-";
    }
    @Override public Map<String, String> delete(List<Want> wanted, String laptop, Cancel cancel) {
        Map<String, String> r = new HashMap<>(); Map<String, Uri> ask = new LinkedHashMap<>();
        for (Want w : wanted) { Uri u; try { u = uri(w.id); } catch (FileNotFoundException e) { r.put(w.id, "missing"); continue; } long[] s = state(u); if (s == null) r.put(w.id, "missing"); else if (s[0] != w.size || s[1] != w.modified) r.put(w.id, "changed"); else ask.put(w.id, u); }
        if (ask.isEmpty()) return r;
        new DeleteGate(context, laptop, new ArrayList<>(ask.values())).ask(cancel);
        // Report what is really gone, whatever the dialog said.
        for (Map.Entry<String, Uri> e : ask.entrySet()) r.put(e.getKey(), state(e.getValue()) == null ? "deleted" : "refused"); return r;
    }
}
