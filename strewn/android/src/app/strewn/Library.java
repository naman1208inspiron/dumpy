package app.strewn;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.media.FaceDetector;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.MediaStore.MediaColumns;
import android.util.Size;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import org.json.JSONArray;

/** The phone's photos and videos: listing, small and large copies, and saving finished pictures. */
public final class Library {
    /** Photos that are not on this phone but known to the app around this one. None in the app on its own. */
    public interface More { void add(JSONArray all, long from, long to, java.util.Set<String> here); File picture(String id) throws FileNotFoundException; }
    public static volatile More more;
    static final String ALBUM = Environment.DIRECTORY_PICTURES + "/Strewn/";
    private final ContentResolver resolver;
    Library(Context c) { resolver = c.getApplicationContext().getContentResolver(); }

    private static Uri table(boolean video) { return video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI; }
    /** Ids look like "p123" or "v123". */
    private static Uri uri(String id) throws FileNotFoundException {
        if (id == null || !id.matches("[pv]\\d{1,18}")) throw new FileNotFoundException("Bad id");
        return ContentUris.withAppendedId(table(id.charAt(0) == 'v'), Long.parseLong(id.substring(1)));
    }

    /** Everything taken in a period, newest first: [id, time, width, height, folder, name, favourite]. */
    /** Ids the person does not want to be shown. */
    volatile java.util.Set<String> without = java.util.Collections.emptySet();
    String list(long from, long to) {
        JSONArray all = new JSONArray(); More others = more; java.util.Set<String> here = new java.util.HashSet<>();
        String[] columns = { MediaColumns._ID, MediaColumns.DATE_TAKEN, MediaColumns.DATE_MODIFIED, MediaColumns.WIDTH, MediaColumns.HEIGHT, MediaColumns.ORIENTATION, MediaColumns.RELATIVE_PATH, MediaColumns.DISPLAY_NAME, MediaColumns.IS_FAVORITE, MediaColumns.SIZE };
        // Some apps save pictures without the time they were taken; the time the file was written stands in.
        String taken = MediaColumns.DATE_TAKEN, written = MediaColumns.DATE_MODIFIED, where = "(" + taken + ">=? AND " + taken + "<?) OR ((" + taken + " IS NULL OR " + taken + "<=0) AND " + written + ">=? AND " + written + "<?)";
        String[] period = { Long.toString(Math.max(1, from)), Long.toString(to), Long.toString(from / 1000), Long.toString(to / 1000) };
        for (boolean video : new boolean[] { false, true }) {
            try (Cursor c = resolver.query(table(video), columns, where, period, written + " DESC")) {
                while (c != null && c.moveToNext()) {
                    String path = c.getString(6), name = c.getString(7);
                    if (path == null) path = ""; if (others != null) here.add(name + "|" + c.getLong(9));
                    if (without.contains((video ? "v" : "p") + c.getLong(0)) || path.equalsIgnoreCase(ALBUM) || path.contains("/.")) continue;
                    int turn = c.getInt(5), w = c.getInt(3), h = c.getInt(4);
                    boolean side = turn == 90 || turn == 270;
                    long at = c.getLong(1);
                    all.put(new JSONArray().put((video ? "v" : "p") + c.getLong(0)).put(at > 0 ? at : c.getLong(2) * 1000).put(side ? h : w).put(side ? w : h).put(path).put(name == null ? "" : name).put(c.getInt(8)));
                }
            }
        }
        if (others != null) others.add(all, from, to, here); return all.toString();
    }

    /** A picture from a file, no larger than needed. */
    public static Bitmap scaled(File f, int size) throws IOException { return ImageDecoder.decodeBitmap(ImageDecoder.createSource(f), (d, info, src) -> { int w = info.getSize().getWidth(), h = info.getSize().getHeight(); float k = Math.min(1f, size / (float) Math.max(w, h)); d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE); d.setTargetSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); }); }
    private static boolean away(String id) { return more != null && id != null && id.startsWith("l"); }
    Bitmap thumb(String id, int size) throws IOException { if (away(id)) return scaled(more.picture(id), size); return resolver.loadThumbnail(uri(id), new Size(size, size), null); }

    /** A copy whose longer side is at most `size`, turned the right way up. Videos give a still from near the start. */
    Bitmap photo(String id, int size) throws IOException {
        if (away(id)) return scaled(more.picture(id), size); Uri u = uri(id);
        if (id.charAt(0) == 'v') {
            try (MediaMetadataRetriever r = new MediaMetadataRetriever(); android.content.res.AssetFileDescriptor f = resolver.openAssetFileDescriptor(u, "r")) {
                if (f == null) throw new FileNotFoundException();
                r.setDataSource(f.getFileDescriptor(), f.getStartOffset(), f.getLength() < 0 ? 0x7ffffffffffffffL : f.getLength());
                Bitmap b = r.getScaledFrameAtTime(1_000_000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, size, size);
                if (b != null) return b;
            } catch (RuntimeException e) { /* unusual video: the system thumbnail still works */ }
            return thumb(id, size);
        }
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, u), (decoder, info, source) -> {
            int w = info.getSize().getWidth(), h = info.getSize().getHeight();
            float k = Math.min(1f, size / (float) Math.max(w, h));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            decoder.setTargetSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
        });
    }

    // A recap asks for many frames of the same video in a row, so the last one stays open.
    private MediaMetadataRetriever video; private String videoId; private long videoEnd;
    /** The picture `ms` after the start of a video, or its last one if it is shorter. */
    synchronized Bitmap frame(String id, long ms, int size) throws IOException {
        Uri u = uri(id); if (id.charAt(0) != 'v') throw new FileNotFoundException("Not a video");
        if (!id.equals(videoId)) {
            if (video != null) video.release(); video = null; videoId = null; MediaMetadataRetriever r = new MediaMetadataRetriever();
            try (android.content.res.AssetFileDescriptor f = resolver.openAssetFileDescriptor(u, "r")) { if (f == null) throw new FileNotFoundException(); r.setDataSource(f.getFileDescriptor(), f.getStartOffset(), f.getLength() < 0 ? 0x7ffffffffffffffL : f.getLength()); String d = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION); videoEnd = d == null ? 0 : Long.parseLong(d); video = r; videoId = id; } finally { if (video == null) r.release(); }
        }
        // Recaps start a third of the way in when there is room: the first second is often the phone being raised.
        long start = videoEnd > 9000 ? videoEnd / 3 : 0; Bitmap b = video.getScaledFrameAtTime(Math.max(0, Math.min(start + ms, videoEnd - 120)) * 1000, MediaMetadataRetriever.OPTION_CLOSEST, size, size);
        if (b == null) throw new IOException("No picture there"); return b;
    }

    // One finder for all photos, one photo at a time. A new one for each photo keeps megabytes outside Java's own memory
    // until the system tidies up; after some hundred photos Android ended the app.
    private static final int SEEN = 256; private static FaceDetector finder; private static Bitmap plate; private static boolean blind;
    /** Android's own small face finder. It works offline and sees faces that look at the camera. */
    static synchronized int faces(Bitmap b) {
        if (blind) return 0;
        try {
            if (finder == null) { plate = Bitmap.createBitmap(SEEN, SEEN, Bitmap.Config.RGB_565); finder = new FaceDetector(SEEN, SEEN, 8); }
            Bitmap plain = b.getConfig() == Bitmap.Config.HARDWARE ? b.copy(Bitmap.Config.ARGB_8888, false) : b; if (plain == null) return 0;
            float k = SEEN / (float) Math.max(plain.getWidth(), plain.getHeight()); plate.eraseColor(android.graphics.Color.GRAY);
            new android.graphics.Canvas(plate).drawBitmap(plain, null, new android.graphics.RectF(0, 0, plain.getWidth() * k, plain.getHeight() * k), new android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG)); if (plain != b) plain.recycle();
            int n = 0; FaceDetector.Face[] found = new FaceDetector.Face[8]; finder.findFaces(plate, found);
            for (FaceDetector.Face f : found) if (f != null && f.confidence() > .5f) n++;
            return n;
        } catch (RuntimeException e) { return 0; } catch (LinkageError e) { blind = true; return 0; /* some phones leave the finder out */ }
    }

    /** A video as it is, for watching it before it is chosen. */
    android.content.res.AssetFileDescriptor film(String id) throws IOException { Uri u = uri(id); if (id.charAt(0) != 'v') throw new FileNotFoundException("Not a video"); android.content.res.AssetFileDescriptor f = resolver.openAssetFileDescriptor(u, "r"); if (f == null) throw new FileNotFoundException(); return f; }
    String type(String id) throws IOException { String t = resolver.getType(uri(id)); return t == null || t.equals("video/quicktime") ? "video/mp4" : t; }
    public static byte[] jpeg(Bitmap b, int quality) { ByteArrayOutputStream o = new ByteArrayOutputStream(b.getWidth() * b.getHeight() / 4 + 1024); b.compress(Bitmap.CompressFormat.JPEG, quality, o); b.recycle(); return o.toByteArray(); }

    /** Puts a finished picture or video in the gallery. It only becomes visible once it is completely written. */
    Uri save(String name, String type, int order, File file) throws IOException {
        boolean video = "video/mp4".equals(type); if (!name.matches("[A-Za-z0-9_-]{1,80}\\." + (video ? "mp4" : "jpg")) || !video && !"image/jpeg".equals(type)) throw new IOException("Bad name");
        ContentValues v = new ContentValues();
        v.put(MediaColumns.DISPLAY_NAME, name); v.put(MediaColumns.MIME_TYPE, type); v.put(MediaColumns.RELATIVE_PATH, ALBUM); v.put(MediaColumns.DATE_TAKEN, System.currentTimeMillis() - order * 1000L); v.put(MediaColumns.IS_PENDING, 1);
        Uri u = resolver.insert(table(video), v);
        if (u == null) throw new IOException("The gallery did not accept the file");
        try {
            try (OutputStream o = resolver.openOutputStream(u); InputStream in = new FileInputStream(file)) { if (o == null) throw new IOException("The gallery did not accept the file"); byte[] part = new byte[65536]; for (int n; (n = in.read(part)) > 0;) o.write(part, 0, n); }
            ContentValues ready = new ContentValues(); ready.put(MediaColumns.IS_PENDING, 0); resolver.update(u, ready, null, null);
            return u;
        } catch (IOException | RuntimeException e) { resolver.delete(u, null, null); throw e; }
    }
}
