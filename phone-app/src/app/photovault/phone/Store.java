package app.photovault.phone;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import app.photovault.phone.core.Crypto;
import app.photovault.phone.core.VaultServer;
import java.util.*;

/** What this phone remembers: who it is, and which laptops may talk to it. Kept in the app's private storage only. */
final class Store implements VaultServer.Memory {
    static final class Laptop { final String hash, name; Laptop(String h, String n) { hash = h; name = n; } }
    private final Context context; private final SharedPreferences prefs;
    Store(Context c) { context = c.getApplicationContext(); prefs = context.getSharedPreferences("vault", Context.MODE_PRIVATE); }

    @Override public synchronized String id() { String s = prefs.getString("id", null); if (s == null) { s = UUID.randomUUID().toString(); prefs.edit().putString("id", s).commit(); } return s; }
    @Override public String name() { String s = Settings.Global.getString(context.getContentResolver(), Settings.Global.DEVICE_NAME); return s == null || s.trim().isEmpty() ? Build.MODEL : s; }
    @Override public synchronized Crypto.Identity identity() throws Exception {
        String k = prefs.getString("key", null), c = prefs.getString("cert", null);
        if (k != null && c != null) return new Crypto.Identity(Base64.decode(k, Base64.NO_WRAP), Base64.decode(c, Base64.NO_WRAP));
        Crypto.Identity i = Crypto.newIdentity(); prefs.edit().putString("key", Base64.encodeToString(i.key, Base64.NO_WRAP)).putString("cert", Base64.encodeToString(i.cert, Base64.NO_WRAP)).commit(); return i;
    }
    @Override public String laptop(String hash) { return prefs.getString("laptop." + hash, null); }
    @Override public void paired(String name, String hash) { prefs.edit().putString("laptop." + hash, name).commit(); }
    @Override public void forget(String hash) { prefs.edit().remove("laptop." + hash).remove("status." + hash).remove("wish." + hash).commit(); synchronized (GOT) { GOT.remove(hash); file(hash).delete(); } year(hash).drop(); }
    @Override public String wish(String hash) { return prefs.getString("wish." + hash, null); }
    @Override public void wish(String hash, String v) { if (v == null) prefs.edit().remove("wish." + hash).apply(); else prefs.edit().putString("wish." + hash, v).apply(); }
    /** What a laptop last said about this phone's backup. */
    @Override public synchronized void status(String hash, Map<String, String> m) { Map<String, String> all = status(hash); all.putAll(m); prefs.edit().putString("status." + hash, new org.json.JSONObject(all).toString()).apply(); }
    synchronized Map<String, String> status(String hash) { Map<String, String> m = new HashMap<>(); try { org.json.JSONObject o = new org.json.JSONObject(prefs.getString("status." + hash, "{}")); for (Iterator<String> i = o.keys(); i.hasNext(); ) { String k = i.next(); m.put(k, o.getString(k)); } } catch (org.json.JSONException ignored) { } return m; }
    // Photos each laptop has confirmed, one "id modified" per line. Shared by the service and the screen.
    private static final Map<String, Set<String>> GOT = new HashMap<>();
    private java.io.File file(String hash) { return new java.io.File(context.getFilesDir(), "got-" + hash); }
    private Set<String> known(String hash) {
        Set<String> s = GOT.get(hash); if (s != null) return s; s = new LinkedHashSet<>(); GOT.put(hash, s);
        try (java.io.BufferedReader r = new java.io.BufferedReader(new java.io.InputStreamReader(new java.io.FileInputStream(file(hash)), java.nio.charset.StandardCharsets.UTF_8))) { for (String l; (l = r.readLine()) != null; ) if (!l.isEmpty()) s.add(l); } catch (java.io.IOException ignored) { /* none yet; the laptop sends them again */ } return s;
    }
    @Override public void got(String hash, boolean all, List<String> photos) {
        synchronized (GOT) {
            Set<String> s = known(hash); if (all) s.clear(); s.addAll(photos);
            try (java.io.Writer w = new java.io.OutputStreamWriter(new java.io.FileOutputStream(file(hash), !all), java.nio.charset.StandardCharsets.UTF_8)) { StringBuilder b = new StringBuilder(); for (String p : photos) b.append(p).append('\n'); w.write(b.toString()); } catch (java.io.IOException e) { GOT.remove(hash); }
        }
    }
    @Override public int got(String hash) { synchronized (GOT) { return known(hash).size(); } }
    List<String> gotAll(String hash) { synchronized (GOT) { return new ArrayList<>(known(hash)); } }
    @Override public app.photovault.phone.core.Year year(String hash) { return new app.photovault.phone.core.Year(new java.io.File(context.getFilesDir(), "year-" + hash)); }
    String prefs() { return prefs.getString("look", "{}"); }
    void prefs(String json) { try { new org.json.JSONObject(json); prefs.edit().putString("look", json).apply(); } catch (org.json.JSONException ignored) { } }
    boolean on() { return prefs.getBoolean("on", true); }
    void on(boolean yes) { prefs.edit().putBoolean("on", yes).apply(); }
    List<Laptop> laptops() { List<Laptop> l = new ArrayList<>(); for (Map.Entry<String, ?> e : prefs.getAll().entrySet()) if (e.getKey().startsWith("laptop.")) l.add(new Laptop(e.getKey().substring(7), String.valueOf(e.getValue()))); l.sort((a, b) -> a.name.compareToIgnoreCase(b.name)); return l; }
}
