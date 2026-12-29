package app.photovault.phone;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.util.*;
import org.json.*;

/**
 * Shows the screens in assets/web (built from phone-app/web) and gives them what they ask for: photos, the state of the
 * backup, and a few actions. The pages come from the app itself; anything that is not part of the app gets no answer,
 * so nothing here can reach the internet.
 */
public final class MainActivity extends Activity {
    static volatile boolean visible;
    private static final String HOME = "app.invalid";
    private WebView web; private MediaPhotos photos; private Store store; private Far far; private volatile boolean asked, adding; private volatile int before; private volatile int[] insets = { 0, 0, 0, 0 }; private boolean troubled; private final StringBuilder wrong = new StringBuilder();
    private final Handler main = new Handler(Looper.getMainLooper());

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); photos = new MediaPhotos(this); store = new Store(this); far = new Far(this); if (b != null) { asked = b.getBoolean("asked"); adding = b.getBoolean("adding"); }
        getWindow().setDecorFitsSystemWindows(false); web = new WebView(this); web.setBackgroundColor(Color.BLACK); web.setOverScrollMode(View.OVER_SCROLL_NEVER); setContentView(web);
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setGeolocationEnabled(false); s.setMediaPlaybackRequiresUserGesture(false); s.setTextZoom(100); s.setSupportZoom(false); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setOnApplyWindowInsetsListener((v, i) -> { android.graphics.Insets x = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); float d = getResources().getDisplayMetrics().density; insets = new int[] { Math.round(x.top / d), Math.round(x.right / d), Math.round(x.bottom / d), Math.round(x.left / d) }; news(); return WindowInsets.CONSUMED; });
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return answer(r); }
            // Android may take the page's process away when memory is short; then the screen simply starts again.
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { App.note(MainActivity.this, d.didCrash() ? "The screens stopped by themselves" : "Android closed the screens to free memory"); recreate(); return true; }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) trouble("" + e.getDescription()); }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) { if (r.isForMainFrame()) trouble("The first page is missing (" + e.getStatusCode() + ")"); }
        });
        web.setWebChromeClient(new WebChromeClient() { @Override public boolean onConsoleMessage(ConsoleMessage m) { if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR && wrong.length() < 900) wrong.append(m.message()).append(" (").append(m.lineNumber()).append(")\n"); return true; }
            // The camera is asked for only to read the code on the laptop.
            @Override public void onPermissionRequest(PermissionRequest r) { boolean cam = Arrays.equals(r.getResources(), new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE }) && HOME.equals(r.getOrigin().getHost()); if (!cam) r.deny(); else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) r.grant(r.getResources()); else { eye = r; requestPermissions(new String[] { Manifest.permission.CAMERA }, 3); } } });
        main.postDelayed(() -> { if (!isDestroyed()) web.evaluateJavascript("!!document.querySelector('#root>*')", r -> { if (!"true".equals(r)) trouble(wrong.toString()); }); }, 12000);
        web.loadUrl("https://" + HOME + "/index.html");
    }
    private PermissionRequest eye;
    /** Says in words that the screens could not open, with what a helper needs to know, instead of staying black. */
    private void trouble(String why) {
        if (troubled || isDestroyed()) return; troubled = true; android.content.pm.PackageInfo w = WebView.getCurrentWebViewPackage(); int p = Math.round(26 * getResources().getDisplayMetrics().density);
        android.widget.LinearLayout l = new android.widget.LinearLayout(this); l.setOrientation(android.widget.LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER_VERTICAL); l.setPadding(p, p, p, p); l.setBackgroundColor(Color.BLACK);
        android.widget.TextView t = new android.widget.TextView(this); t.setTextColor(Color.WHITE); t.setTextSize(17); t.setTextIsSelectable(true); t.setText(getString(R.string.trouble) + "\n\nAndroid " + Build.VERSION.RELEASE + ", " + Build.MODEL + "\nWebView " + (w == null ? "missing" : w.versionName) + "\n" + why); l.addView(t);
        android.widget.Button b = new android.widget.Button(this); b.setText(R.string.again); b.setOnClickListener(v -> recreate()); l.addView(b); setContentView(l);
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putBoolean("asked", asked); b.putBoolean("adding", adding); }
    @Override protected void onStart() { super.onStart(); visible = true; web.onResume(); web.evaluateJavascript("window.away&&window.away(false)", null); ShareService.screen = this::news; if (MediaPhotos.allowed(this)) app.strewn.Ahead.start(this); if (MediaPhotos.allowed(this) && wanted() && store.on() && ShareService.live == null) ShareService.start(this); news(); }
    /** Coming back from Create to one of the other pages. */
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); String p = i.getStringExtra("page"); if (p != null && p.matches("[a-z]{1,12}")) web.evaluateJavascript("window.goPage&&window.goPage('" + p + "')", null); }
    @Override protected void onStop() { visible = false; web.onPause(); ShareService.screen = null; ShareService s = ShareService.live; if (s != null && !isChangingConfigurations()) s.server.hideCode(); super.onStop(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
    @Override public void onBackPressed() { web.evaluateJavascript("!!(window.back&&window.back())", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }
    private void news() { main.post(() -> { if (!visible) return; ShareService s = ShareService.live; if (s != null && s.sending) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); web.evaluateJavascript("window.news&&window.news()", null); }); }

    // ---- what the page may ask for ----
    private WebResourceResponse none(int code) { return new WebResourceResponse("text/plain", "utf-8", code, code == 404 ? "Not found" : "No", new HashMap<>(), new ByteArrayInputStream(new byte[0])); }
    private static WebResourceResponse ok(String type, byte[] b, boolean keep) { Map<String, String> h = new HashMap<>(); h.put("Cache-Control", keep ? "max-age=86400" : "no-store"); return new WebResourceResponse(type, type.startsWith("text") || type.endsWith("json") ? "utf-8" : null, 200, "OK", h, new ByteArrayInputStream(b)); }
    private WebResourceResponse answer(WebResourceRequest r) {
        Uri u = r.getUrl(); if (!HOME.equals(u.getHost()) || !"https".equals(u.getScheme())) return none(404); List<String> p = u.getPathSegments(); if (p.isEmpty()) return none(404);
        try {
            switch (p.get(0)) {
                case "list": return ok("application/json", photos.rows().getBytes("UTF-8"), false);
                case "got": { StringBuilder b = new StringBuilder(); for (Store.Laptop l : store.laptops()) for (String x : store.gotAll(l.hash)) b.append(x).append('\n'); return ok("text/plain", b.toString().getBytes("UTF-8"), false); }
                case "spots": return ok("application/json", photos.spots(p.get(1)).getBytes("UTF-8"), false);
                case "far": return ok("application/json", far.rows().getBytes("UTF-8"), false);
                case "tiny": if (p.get(1).startsWith("l")) return ok("image/jpeg", far.small(p.get(1), 96), true); return ok("image/jpeg", photos.tiny(p.get(1)), true);
                case "thumb": if (p.get(1).startsWith("l")) return ok("image/jpeg", far.small(p.get(1), 640), true); return ok("image/jpeg", photos.thumb(p.get(1)), true);
                case "view": if (p.get(1).startsWith("l")) return ok("image/jpeg", far.whole(p.get(1)), true); return p.get(1).startsWith("v") ? film(p.get(1), r.getRequestHeaders()) : ok("image/jpeg", photos.big(p.get(1), 2200), true);
                default: { String f = String.join("/", p); if (f.contains("..")) return none(404); String e = f.substring(f.lastIndexOf('.') + 1), type = e.equals("html") ? "text/html" : e.equals("js") ? "text/javascript" : e.equals("css") ? "text/css" : e.equals("woff2") ? "font/woff2" : "application/octet-stream"; return new WebResourceResponse(type, e.equals("woff2") ? null : "utf-8", getAssets().open("ui/" + f)); }
            }
        } catch (IOException | RuntimeException e) { return none(404); }
    }
    /**
     * Videos are asked for in pieces, so that they start at once and can be moved through. The web view itself skips to
     * the place it asked for, using skip() and the length from available(), so the stream has to start at the beginning.
     */
    private WebResourceResponse film(String id, Map<String, String> head) throws IOException {
        app.photovault.phone.core.Photos.Open o = photos.open(id); final int size = (int) Math.min(o.size, Integer.MAX_VALUE); long from = 0, to = size - 1; String range = null; for (Map.Entry<String, String> e : head.entrySet()) if (e.getKey().equalsIgnoreCase("range")) range = e.getValue();
        java.util.regex.Matcher m = range == null ? null : java.util.regex.Pattern.compile("bytes=(\\d+)-(\\d*)").matcher(range); boolean part = m != null && m.find(); if (part) { from = Long.parseLong(m.group(1)); if (!m.group(2).isEmpty()) to = Math.min(to, Long.parseLong(m.group(2))); }
        if (from > to) { o.close(); return none(416); } final java.nio.channels.FileChannel c = o.in.getChannel(); final long start = c.position(), end = to + 1;
        InputStream in = new InputStream() {
            long at; @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
            @Override public int read(byte[] b, int off, int n) throws IOException { if (at >= end) return -1; int r = o.in.read(b, off, (int) Math.min(n, end - at)); if (r > 0) at += r; return r; }
            @Override public long skip(long n) throws IOException { long k = Math.max(0, Math.min(n, size - at)); at += k; c.position(start + at); return k; }
            @Override public int available() { return (int) (size - at); } @Override public void close() throws IOException { o.close(); }
        };
        Map<String, String> h = new HashMap<>(); h.put("Accept-Ranges", "bytes"); if (part) h.put("Content-Range", "bytes " + from + "-" + to + "/" + size); return new WebResourceResponse(photos.type(id), null, part ? 206 : 200, part ? "Partial Content" : "OK", h, in);
    }

    /** Called by the page, on a thread of its own. */
    private final class Bridge {
        @JavascriptInterface public String state() {
            try {
                boolean ok = MediaPhotos.allowed(MainActivity.this); ShareService s = ShareService.live; String address = ShareService.address(); List<Store.Laptop> laptops = store.laptops(); JSONObject o = new JSONObject();
                if (adding && laptops.size() > before) adding = false; if (laptops.isEmpty() && !adding && s != null) stopService(new Intent(MainActivity.this, ShareService.class)); boolean pairing = ok && s != null && address != null && visible && adding; if (s != null) { if (!pairing) s.server.hideCode(); else if (s.server.code() == null) { before = laptops.size(); s.server.showCode(); } }
                o.put("photos", ok).put("asked", asked).put("on", s != null || (store.on() && ShareService.failure == null)).put("failure", ShareService.failure).put("wifi", address).put("code", pairing ? s.server.code() : null).put("scanned", pairing && s.server.scanned()).put("adding", adding).put("battery", getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())).put("notes", Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
                o.put("sending", s != null && s.sending).put("files", s == null ? 0 : s.files).put("bytes", s == null ? 0 : s.bytes).put("sent", new JSONArray(s == null ? Collections.emptyList() : s.names())).put("mark", ok ? photos.mark() : "").put("version", getPackageManager().getPackageInfo(getPackageName(), 0).versionName).put("bin", new JSONObject(binned)).put("prefs", new JSONObject(store.prefs())).put("insets", new JSONArray(insets));
                JSONArray a = new JSONArray(); for (Store.Laptop l : laptops) { JSONObject asks = new JSONObject(); if (s != null) for (String k : new String[] { "backup", "clean", "plan", "share" }) { String v = s.server.asked(l.hash, k); if (v != null) asks.put(k, v); } else if (store.wish(l.hash) != null) asks.put("plan", store.wish(l.hash)); a.put(new JSONObject().put("hash", l.hash).put("name", l.name).put("here", s != null && s.server.here(l.hash)).put("got", store.got(l.hash)).put("year", store.year(l.hash).stamp()).put("status", new JSONObject(store.status(l.hash))).put("asks", asks)); }
                return o.put("laptops", a).toString();
            } catch (JSONException | PackageManager.NameNotFoundException e) { return "{}"; }
        }
        @JavascriptInterface public void act(String what, String arg) { if (what.equals("ask")) { ask(arg); return; } main.post(() -> run(what, arg == null ? "" : arg)); }
    }
    private void ask(String arg) { String[] p = arg.split("\\|", 3); ShareService s = ShareService.live; if (p.length == 3 && s == null && p[1].equals("plan") && store.laptop(p[0]) != null) { store.wish(p[0], p[2]); news(); } else if (p.length == 3 && s != null && store.laptop(p[0]) != null && p[1].matches("backup|clean|plan|share")) { s.server.ask(p[0], p[1], p[2]); news(); } }
    private void open(Intent i) { try { startActivity(i); } catch (RuntimeException e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); } }
    private void run(String what, String arg) {
        Uri me = Uri.fromParts("package", getPackageName(), null);
        switch (what) {
            case "photos": askPhotos(); break;
            case "appsettings": open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me)); break;
            case "wifi": open(new Intent(Settings.ACTION_WIFI_SETTINGS)); break;
            case "notes": open(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())); break;
            case "battery": try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, me)); } catch (RuntimeException e) { open(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } break;
            case "on": ShareService.start(this); main.postDelayed(this::news, 700); break;
            case "off": startService(new Intent(this, ShareService.class).setAction(ShareService.STOP)); main.postDelayed(this::news, 500); break;
            case "pair": adding = !arg.isEmpty(); before = store.laptops().size(); if (adding) { if (ShareService.live == null) { ShareService.start(this); main.postDelayed(this::news, 700); } if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 2); } break;
            case "scanned": { ShareService s = ShareService.live; if (s != null && adding) s.server.scanned(arg); break; }
            case "forget": store.forget(arg); break;
            case "prefs": store.prefs(arg); break;
            case "create": web.evaluateJavascript("window.away&&window.away(true)", null); { String[] p = arg.split("\\|", -1); startActivity(new Intent(this, app.strewn.MainActivity.class).putExtra("without", p[0]).putExtra("soft", true).putExtra("a", p.length > 1 ? p[1] : null).putExtra("about", p.length > 2 && !p[2].isEmpty() ? p[2] : null)); overridePendingTransition(0, 0); } break;
            case "bin": case "unbin": case "erase": bin(arg, what); break;
            case "send": try { Uri u = photos.link(arg); startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType(photos.type(arg)).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)); } catch (IOException | RuntimeException e) { /* it is gone */ } break;
            case "picture": picture(arg); break;
            case "giveapp": startActivity(AppProvider.gift()); break;
            default: return;
        }
        news();
    }
    // ---- the phone's own bin ----
    // Android asks the person, then keeps the files for 30 days, during which they can be brought back.
    private volatile String binned = "{}"; private int asking; private String how = "";
    private void bin(String ids, String what) {
        List<Uri> l = new ArrayList<>(); for (String i : ids.split(",")) try { l.add(photos.link(i)); } catch (IOException ignored) { } if (l.isEmpty() || l.size() > 2000) return; asking = l.size(); how = what;
        try { startIntentSenderForResult((what.equals("erase") ? android.provider.MediaStore.createDeleteRequest(getContentResolver(), l) : android.provider.MediaStore.createTrashRequest(getContentResolver(), l, what.equals("bin"))).getIntentSender(), 7, null, 0, 0, 0); } catch (android.content.IntentSender.SendIntentException | RuntimeException e) { App.note(this, "The bin did not open: " + e); done(false); }
    }
    private void done(boolean ok) { binned = "{\"at\":" + System.currentTimeMillis() + ",\"ok\":" + ok + ",\"n\":" + asking + ",\"how\":\"" + how + "\"}"; news(); }
    @Override protected void onActivityResult(int code, int result, Intent d) { super.onActivityResult(code, result, d); if (code == 7) done(result == RESULT_OK); }
    /** Saves a finished picture (name|share or save|base64) to Pictures/Dumpy, and offers to send it. */
    private void picture(String arg) {
        String[] p = arg.split("\\|", 3); if (p.length != 3) return;
        new Thread(() -> {
            try {
                android.content.ContentValues v = new android.content.ContentValues(); v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, p[0].replaceAll("[^A-Za-z0-9 ._-]", "") + ".jpg"); v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "image/jpeg"); v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, "Pictures/Dumpy");
                Uri u = getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v); if (u == null) throw new IOException("no place"); try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(android.util.Base64.decode(p[2], android.util.Base64.DEFAULT)); }
                main.post(() -> { if (p[1].equals("share")) startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null)); else android.widget.Toast.makeText(this, "Saved in Pictures, Dumpy", android.widget.Toast.LENGTH_SHORT).show(); });
            } catch (IOException | RuntimeException e) { App.note(this, "A picture could not be saved: " + e); main.post(() -> android.widget.Toast.makeText(this, "The picture could not be saved", android.widget.Toast.LENGTH_LONG).show()); }
        }).start();
    }
    /** The part that talks to a laptop runs only for someone who has one, or is connecting one now. */
    private boolean wanted() { return adding || !store.laptops().isEmpty(); }
    private void askPhotos() { List<String> l = new ArrayList<>(Arrays.asList(MediaPhotos.permissions())); if (Build.VERSION.SDK_INT >= 34) l.add("android.permission.READ_MEDIA_VISUAL_USER_SELECTED"); requestPermissions(l.toArray(new String[0]), 1); }
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { super.onRequestPermissionsResult(code, p, r); if (code == 3 && eye != null) { if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) eye.grant(eye.getResources()); else eye.deny(); eye = null; } if (code == 1) asked = true; if (MediaPhotos.allowed(this) && wanted() && ShareService.live == null) { ShareService.start(this); main.postDelayed(this::news, 700); } news(); }
}
