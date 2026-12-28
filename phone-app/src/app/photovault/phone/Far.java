package app.photovault.phone;

import android.content.Context;
import app.photovault.phone.core.Year;
import java.io.*;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;
import org.json.*;

/** Photos of this year that a laptop holds, for the screens. Their ids look like "l1a2b3c4d_567". */
final class Far implements app.strewn.Library.More {
    private final Store store;
    Far(Context c) { store = new Store(c); }

    private static String head(String hash) { return "l" + hash.substring(0, 8) + "_"; }
    /** Everything for the page: the laptop's own rows, with ids that are different from the phone's. A picture that is still on its way counts as none. */
    String rows() {
        StringBuilder o = new StringBuilder("["); for (Store.Laptop l : store.laptops()) for (String r : store.year(l.hash).rows()) { int c = r.indexOf(','), p = r.lastIndexOf("\",") + 2; if (c > 1 && p > c && !store.year(l.hash).picture(r.substring(1, c)).exists()) r = r.substring(0, p) + '0' + r.substring(p + 1); if (c > 1) o.append(o.length() > 1 ? "," : "").append("[\"").append(head(l.hash)).append(r, 1, c).append('"').append(r, c, r.length()); } return o.append(']').toString();
    }
    @Override public File picture(String id) throws FileNotFoundException {
        if (id != null && id.matches("l[0-9a-f]{8}_\\d{1,15}")) for (Store.Laptop l : store.laptops()) if (id.startsWith(head(l.hash))) { File f = store.year(l.hash).picture(id.substring(10)); if (f.exists()) return f; } throw new FileNotFoundException("No copy here");
    }
    /** For Create: only those with a picture here, and none that is still on the phone (`here` has their names and sizes). */
    @Override public void add(JSONArray all, long from, long to, Set<String> here) {
        try { if (!new JSONObject(store.prefs()).optBoolean("link", true)) return; } catch (JSONException e) { return; }
        for (Store.Laptop l : store.laptops()) for (String s : store.year(l.hash).rows()) try {
            JSONArray r = new JSONArray(s); String name = r.optString(7), id = r.getString(0); if (r.optInt(10) != 1 || here.contains(name + "|" + r.optLong(8)) || !store.year(l.hash).picture(id).exists()) continue;
            long at = LocalDateTime.parse(r.getString(1).substring(0, 19)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(); if (at < from || at >= to) continue;
            all.put(new JSONArray().put(head(l.hash) + id).put(at).put(r.optInt(3)).put(r.optInt(4)).put("DCIM/Camera/").put(name).put(r.optInt(5)).put(r.optInt(2)));
        } catch (JSONException | RuntimeException e) { /* one odd line does not matter */ }
    }
    /** A copy whose longer side is at most `max`. */
    byte[] small(String id, int max) throws IOException { return app.strewn.Library.jpeg(app.strewn.Library.scaled(picture(id), max), 84); }
    byte[] whole(String id) throws IOException { try (InputStream in = new FileInputStream(picture(id))) { ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] p = new byte[1 << 16]; for (int n; (n = in.read(p)) > 0; ) b.write(p, 0, n); return b.toByteArray(); } }
}
