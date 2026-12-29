package app.strewn;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Shows the bundled web app and answers its requests for photos. Nothing here touches a network. */
public final class MainActivity extends Activity {
    /** Reserved by Google for pages that live inside an app; it never reaches the internet. */
    private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView web; private Library library; private int asking = -1, reminding = -1; private boolean loaded, seen;
    /** Files arriving from the page in parts, and encoders at work. Only the worker thread touches these. */
    private final Map<Integer, Upload> uploads = new HashMap<>(); private int uploadCount;
    private static final class Upload { final String name, type; final int order; final File file; Coder coder; Upload(String name, String type, int order, File file) { this.name = name; this.type = type; this.order = order; this.file = file; } }

    @SuppressLint({ "SetJavaScriptEnabled", "AddJavascriptInterface" })
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state); library = new Library(this); String hidden = getIntent().getStringExtra("without"); if (hidden != null) library.without = new HashSet<>(Arrays.asList(hidden.split(","))); worker.execute(() -> { File[] old = parts().listFiles(); if (old != null) for (File f : old) f.delete(); });
        if (!access().equals("none")) Ahead.start(this); open(getSystemService(android.app.ActivityManager.class).isLowRamDevice());
    }
    /** Opens the page. `light` asks it to use less memory. */
    @SuppressLint({ "SetJavaScriptEnabled", "AddJavascriptInterface" })
    private void open(boolean light) {
        loaded = false; web = new WebView(this); soft = !light && getIntent().getBooleanExtra("soft", false); web.setBackgroundColor(soft ? 0xFF060607 : Color.BLACK); web.setOverScrollMode(WebView.OVER_SCROLL_NEVER); if (soft) { web.setAlpha(0); web.postDelayed(this::appear, 2500); }
        web.getSettings().setJavaScriptEnabled(true); web.getSettings().setDomStorageEnabled(true); web.getSettings().setAllowFileAccess(false); web.getSettings().setAllowContentAccess(false); web.getSettings().setTextZoom(100); web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "StrewnPhone"); web.setWebViewClient(new Pages()); web.setWebChromeClient(new Picker()); setContentView(web); String a = getIntent().getStringExtra("a"); a = a != null && a.matches("[0-9a-fA-F]{6}") ? "?a=" + a : ""; web.loadUrl(HOME + a + (light ? (a.isEmpty() ? "?" : "&") + "lite=1" : ""));
    }
    /** Opened as a page of another app of ours: that app stays in sight until this page is painted, then this one fades in over it. */
    private boolean soft;
    private void appear() { if (!soft || isDestroyed()) return; soft = false; web.animate().alpha(1).setDuration(240).withEndAction(() -> { if (Build.VERSION.SDK_INT >= 30 && !isDestroyed()) setTranslucent(false); }); }
    @Override protected void onResume() { super.onResume(); web.onResume(); if (loaded && seen) web.evaluateJavascript("window.phoneShown&&phoneShown()", null); seen = true; }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { worker.execute(() -> { for (Integer n : new ArrayList<>(uploads.keySet())) discard(n); }); worker.shutdown(); web.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() { web.evaluateJavascript("!!(window.goBack&&goBack())", done -> { if (!"true".equals(done)) moveTaskToBack(true); }); }

    // ---- when Android takes the page away ----
    private long lost;
    /** The page runs in a process of its own. Without this answer Android would end the whole app together with it. */
    private void gone(android.webkit.RenderProcessGoneDetail d) {
        note(this, (d.didCrash() ? "The page stopped by itself" : "Android closed the page to free memory") + ", priority " + d.rendererPriorityAtExit());
        WebView old = web; android.view.ViewGroup p = (android.view.ViewGroup) old.getParent(); if (p != null) p.removeView(old); old.destroy(); getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); worker.execute(() -> { for (Integer n : new ArrayList<>(uploads.keySet())) discard(n); });
        boolean again = lost > 0 && android.os.SystemClock.elapsedRealtime() - lost < 120_000; lost = android.os.SystemClock.elapsedRealtime(); open(true);
        android.widget.Toast.makeText(this, again ? "This phone is short of memory. Close other apps, or choose fewer days." : "Android stopped this page to free memory. It is open again and uses less now.", android.widget.Toast.LENGTH_LONG).show();
    }
    /** Keeps the last few problems in a small file on this phone, so that someone can be told what happened. */
    static void note(android.content.Context c, String what) {
        File f = new File(c.getFilesDir(), "trouble.txt"); try (FileOutputStream o = new FileOutputStream(f, f.length() < 6000)) { o.write((new java.text.SimpleDateFormat("d MMM HH:mm", java.util.Locale.ENGLISH).format(new java.util.Date()) + "  " + what + "\n").getBytes("UTF-8")); } catch (IOException ignored) { }
    }

    private boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
    /** "all", "some" (only the photos the person selected, Android 14 and newer) or "none". */
    private String access() {
        if (Build.VERSION.SDK_INT < 33) return has(Manifest.permission.READ_EXTERNAL_STORAGE) ? "all" : "none";
        if (has(Manifest.permission.READ_MEDIA_IMAGES)) return "all";
        return Build.VERSION.SDK_INT >= 34 && has("android.permission.READ_MEDIA_VISUAL_USER_SELECTED") ? "some" : "none";
    }
    private String[] wanted() {
        if (Build.VERSION.SDK_INT < 33) return new String[] { Manifest.permission.READ_EXTERNAL_STORAGE };
        if (Build.VERSION.SDK_INT < 34) return new String[] { Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO };
        return new String[] { Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO, "android.permission.READ_MEDIA_VISUAL_USER_SELECTED" };
    }
    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code == 3 && voice != null) { android.webkit.PermissionRequest r = voice; voice = null; if (has(Manifest.permission.RECORD_AUDIO)) r.grant(r.getResources()); else r.deny(); return; }
        if (code == 2 && reminding >= 0) { int id = reminding; reminding = -1; boolean ok = Reminder.allowed(this); Reminder.set(this, ok); answer(id, true, ok ? "on" : "blocked"); return; }
        if (code != 1 || asking < 0) return; int id = asking; asking = -1; String now = access();
        // After two refusals Android stops asking, and only the settings page can help.
        answer(id, true, now.equals("none") && names.length > 0 && !shouldShowRequestPermissionRationale(wanted()[0]) ? "blocked" : now);
    }
    private void answer(int id, boolean ok, String value) { runOnUiThread(() -> { if (!isDestroyed()) web.evaluateJavascript("phoneAnswer(" + id + "," + ok + "," + JSONObject.quote(value) + ")", null); }); }

    /** What the page may ask for. Only the bundled page can load here, so only it can call these. */
    private final class Bridge {
        @JavascriptInterface public String access() { return MainActivity.this.access(); }
        @JavascriptInterface public void ask(int id) { runOnUiThread(() -> { asking = id; requestPermissions(wanted(), 1); }); }
        @JavascriptInterface public void settings() { runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)))); }
        /** The page asks this app what is in a photo, instead of looking itself. */
        @JavascriptInterface public boolean measures() { return true; }
        /** Which reminder was tapped to open the app: "week", "month", "year" or nothing. */
        @JavascriptInterface public String opened() { Intent i = getIntent(); String a = i == null ? null : i.getStringExtra("about"); if (a == null) return ""; i.removeExtra("about"); return a; }
        @JavascriptInterface public boolean reminding() { return Reminder.on(MainActivity.this); }
        @JavascriptInterface public void remind(int id, boolean on) { runOnUiThread(() -> { if (on && !Reminder.allowed(MainActivity.this)) { if (Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS)) { reminding = id; requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 2); } else answer(id, true, "blocked"); return; } Reminder.set(MainActivity.this, on); answer(id, true, on ? "on" : "off"); }); }
        @JavascriptInterface public void awake(boolean on) { runOnUiThread(() -> { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }); }

        @JavascriptInterface public void begin(int id, String name, String type, int order) { work(id, () -> Integer.toString(open(name, type, order))); }
        @JavascriptInterface public void add(int id, int file, String part) { work(id, () -> { try (FileOutputStream o = new FileOutputStream(find(file).file, true)) { o.write(Base64.decode(part, Base64.DEFAULT)); } return ""; }); }
        @JavascriptInterface public void finish(int id, int file) { work(id, () -> { Upload u = find(file); String saved = library.save(u.name, u.type, u.order, u.file).toString(); discard(file); return saved; }); }
        @JavascriptInterface public void drop(int file) { worker.execute(() -> discard(file)); }
        @JavascriptInterface public void share(int id, String list, String type) { work(id, () -> { send(new JSONArray(list), type); return ""; }); }

        @JavascriptInterface public void sound(int id, int file) { work(id, () -> { Upload u = find(file); File to = new File(parts(), u.file.getName() + ".packets"); Coder.sound(u.file, to); if (!u.file.delete() || !to.renameTo(u.file)) throw new IOException("The sound could not be kept"); return ""; }); }
        @JavascriptInterface public void video(int id, int w, int h, int fps) { work(id, () -> { int n = open("film", "video/raw", 0); try { find(n).coder = Coder.video(w, h, fps, find(n).file); } catch (IOException | RuntimeException e) { discard(n); throw e; } return Integer.toString(n); }); }
        @JavascriptInterface public void frame(int id, int file, String jpeg) { work(id, () -> { find(file).coder.frame(Base64.decode(jpeg, Base64.DEFAULT)); return ""; }); }
        @JavascriptInterface public void ended(int id, int file) { work(id, () -> { Upload u = find(file); u.coder.end(); u.coder.close(); u.coder = null; return ""; }); }
    }
    private interface Job { String run() throws IOException, JSONException; }
    /** Runs one request at a time, off the screen's thread, and always answers the page. */
    private void work(int id, Job job) {
        worker.execute(() -> { try { answer(id, true, job.run()); } catch (IOException | JSONException | RuntimeException | OutOfMemoryError | LinkageError e) { note(this, "Could not finish a request: " + e); answer(id, false, getFilesDir().getUsableSpace() < 60_000_000 ? "The phone is full, so nothing was saved" : "That could not be saved. Try again."); } });
    }
    private File parts() { File d = new File(getCacheDir(), "parts"); d.mkdirs(); return d; }
    private int open(String name, String type, int order) throws IOException { int n = ++uploadCount; File f = new File(parts(), n + ".part"); new FileOutputStream(f).close(); uploads.put(n, new Upload(name, type, order, f)); return n; }
    private Upload find(int n) throws IOException { Upload u = uploads.get(n); if (u == null) throw new IOException("Unknown file"); return u; }
    private void discard(int n) { Upload u = uploads.remove(n); if (u == null) return; if (u.coder != null) u.coder.close(); u.file.delete(); }
    /** Other apps need real files to read, so what is shared has been saved to the gallery first. */
    private void send(JSONArray list, String type) throws JSONException {
        ArrayList<Uri> all = new ArrayList<>(); for (int i = 0; i < list.length(); i++) { Uri u = Uri.parse(list.getString(i)); if ("content".equals(u.getScheme()) && "media".equals(u.getAuthority())) all.add(u); }
        if (all.isEmpty()) return; Intent i = new Intent(all.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND).setType(type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (all.size() > 1) i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, all); else i.putExtra(Intent.EXTRA_STREAM, all.get(0));
        ClipData c = ClipData.newRawUri(null, all.get(0)); for (Uri u : all.subList(1, all.size())) c.addItem(new ClipData.Item(u)); i.setClipData(c); runOnUiThread(() -> startActivity(Intent.createChooser(i, null)));
    }

    // ---- the person's own song ----
    private android.webkit.ValueCallback<Uri[]> song;
    private android.webkit.PermissionRequest voice;
    private final class Picker extends android.webkit.WebChromeClient {
        /** Only the microphone, only for this app's own page, and Android asks the person the first time. */
        @Override public void onPermissionRequest(android.webkit.PermissionRequest r) { runOnUiThread(() -> {
            boolean mine = java.util.Arrays.equals(r.getResources(), new String[] { android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE }) && HOME.startsWith(r.getOrigin().toString());
            if (!mine) r.deny(); else if (has(Manifest.permission.RECORD_AUDIO)) r.grant(r.getResources()); else { if (voice != null) voice.deny(); voice = r; requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, 3); }
        }); }
        @Override public boolean onShowFileChooser(WebView v, android.webkit.ValueCallback<Uri[]> to, FileChooserParams p) {
            if (song != null) song.onReceiveValue(null); song = to;
            try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*"), 9); } catch (RuntimeException e) { song = null; to.onReceiveValue(null); } return true;
        }
    }
    @Override protected void onActivityResult(int code, int result, Intent d) { super.onActivityResult(code, result, d); if (code != 9 || song == null) return; Uri u = result == RESULT_OK && d != null ? d.getData() : null; song.onReceiveValue(u == null ? null : new Uri[] { u }); song = null; }
    /** Videos are asked for in pieces. The web view skips to the place it wants by itself, so the stream starts at the beginning. */
    private WebResourceResponse film(String id, Map<String, String> asked) throws IOException {
        final android.content.res.AssetFileDescriptor f = library.film(id); final FileInputStream in = new FileInputStream(f.getFileDescriptor()); final java.nio.channels.FileChannel c = in.getChannel(); long whole = f.getLength() < 0 ? c.size() : f.getLength(); final int size = (int) Math.min(whole, Integer.MAX_VALUE); final long start = f.getStartOffset(); c.position(start);
        long from = 0, to = size - 1; String range = null; for (Map.Entry<String, String> e : asked.entrySet()) if (e.getKey().equalsIgnoreCase("range")) range = e.getValue(); java.util.regex.Matcher m = range == null ? null : java.util.regex.Pattern.compile("bytes=(\\d+)-(\\d*)").matcher(range); boolean part = m != null && m.find();
        if (part) { from = Long.parseLong(m.group(1)); if (!m.group(2).isEmpty()) to = Math.min(to, Long.parseLong(m.group(2))); } if (from > to) { f.close(); throw new IOException("Bad range"); } final long end = to + 1;
        InputStream s = new InputStream() {
            long at; @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
            @Override public int read(byte[] b, int off, int n) throws IOException { if (at >= end) return -1; int r = in.read(b, off, (int) Math.min(n, end - at)); if (r > 0) at += r; return r; }
            @Override public long skip(long n) throws IOException { long k = Math.max(0, Math.min(n, size - at)); at += k; c.position(start + at); return k; }
            @Override public int available() { return (int) (size - at); } @Override public void close() throws IOException { f.close(); }
        };
        Map<String, String> h = new HashMap<>(); h.put("Accept-Ranges", "bytes"); if (part) h.put("Content-Range", "bytes " + from + "-" + to + "/" + size); return new WebResourceResponse(library.type(id), null, part ? 206 : 200, part ? "Partial Content" : "OK", h, s);
    }

    private final class Pages extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
        @Override public void onPageFinished(WebView v, String url) { loaded = true; if (soft) v.postVisualStateCallback(1, new WebView.VisualStateCallback() { @Override public void onComplete(long id) { appear(); } }); }
        @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { if (v == web && !isDestroyed()) gone(d); return true; }
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl(); if ("blob".equals(u.getScheme()) || "data".equals(u.getScheme())) return null;
            String path = u.getPath(); if (!HOST.equals(u.getHost()) || path == null) return reply(403, "text/plain", new byte[0], null);
            try {
                switch (path) {
                    case "/phone/list": return reply(200, "application/json", library.list(Long.parseLong(u.getQueryParameter("from")), Long.parseLong(u.getQueryParameter("to"))).getBytes("UTF-8"), null);
                    case "/phone/thumb": { Bitmap b = library.thumb(u.getQueryParameter("id"), size(u)); String faces = u.getQueryParameter("faces") == null ? null : Integer.toString(Library.faces(b)); return reply(200, "image/jpeg", Library.jpeg(b, 85), faces); }
                    case "/phone/measured": return reply(200, "text/plain", Ahead.all(MainActivity.this), null);
                    case "/phone/measure": return reply(200, "text/plain", Ahead.of(MainActivity.this, library, u.getQueryParameter("id")).getBytes("UTF-8"), null);
                    case "/phone/photo": return reply(200, "image/jpeg", Library.jpeg(library.photo(u.getQueryParameter("id"), size(u)), 93), null);
                    case "/phone/frame": return reply(200, "image/jpeg", Library.jpeg(library.frame(u.getQueryParameter("id"), Long.parseLong(u.getQueryParameter("at")), size(u)), 90), null);
                    case "/phone/video": return film(u.getQueryParameter("id"), r.getRequestHeaders());
                    // Packets from the phone's encoder. The file stays in place until the page says it has read it.
                    case "/phone/encoded": return new WebResourceResponse("application/octet-stream", null, 200, "OK", headers(null), new FileInputStream(new File(parts(), Integer.parseInt(u.getQueryParameter("id")) + ".part")));
                    default: return page(path.equals("/") ? "/index.html" : path);
                }
            } catch (Exception | OutOfMemoryError | LinkageError e) { return reply(404, "text/plain", new byte[0], null); }
        }
        private int size(Uri u) { return Math.max(64, Math.min(2048, Integer.parseInt(u.getQueryParameter("s")))); }
        private WebResourceResponse page(String path) throws IOException {
            String type = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".png") ? "image/png" : path.endsWith(".ttf") ? "font/ttf" : path.endsWith(".woff2") ? "font/woff2" : "application/json";
            InputStream in = getAssets().open("web" + path); return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, 200, "OK", headers(null), in);
        }
        private Map<String, String> headers(String faces) { Map<String, String> h = new HashMap<>(); h.put("Cache-Control", "no-store"); if (faces != null) h.put("X-Faces", faces); return h; }
        private WebResourceResponse reply(int code, String type, byte[] body, String faces) { return new WebResourceResponse(type, type.equals("application/json") ? "utf-8" : null, code, code == 200 ? "OK" : "Not available", headers(faces), new ByteArrayInputStream(body)); }
    }
}
