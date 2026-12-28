package app.photovault.phone;

import android.app.Application;
import android.content.Context;
import android.webkit.WebView;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.*;

/**
 * Create runs in a process of its own, so that whatever happens there cannot stop a backup. This class also keeps
 * notes about sudden stops on the phone; they are shown only when the screens cannot open, and never leave it.
 */
public final class App extends Application {
    private static final String FILE = "trouble.txt";
    @Override public void onCreate() {
        super.onCreate(); String name = Application.getProcessName(); boolean create = name != null && name.endsWith(":create");
        if (create) { WebView.setDataDirectorySuffix("create"); app.strewn.Library.more = new Far(this); } // two processes may not share one web view folder
        Thread.UncaughtExceptionHandler was = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> { try { StringWriter w = new StringWriter(); e.printStackTrace(new PrintWriter(w)); String s = w.toString(); note(this, (create ? "Create" : "The app") + " stopped: " + (s.length() > 1800 ? s.substring(0, 1800) : s)); } catch (Throwable ignored) { } if (was != null) was.uncaughtException(t, e); });
    }
    static void note(Context c, String what) {
        File f = new File(c.getFilesDir(), FILE); try (FileOutputStream o = new FileOutputStream(f, f.length() < 6000)) { o.write((new SimpleDateFormat("d MMM HH:mm", Locale.ENGLISH).format(new Date()) + "  " + what + "\n").getBytes(StandardCharsets.UTF_8)); } catch (IOException ignored) { }
    }
}
