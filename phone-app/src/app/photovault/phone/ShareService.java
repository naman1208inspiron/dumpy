package app.photovault.phone;

import android.app.*;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.database.ContentObserver;
import android.net.wifi.WifiManager;
import android.os.*;
import android.provider.MediaStore;
import app.photovault.phone.core.VaultServer;
import java.net.*;
import java.util.*;

/** Keeps the phone reachable for the paired laptop, also when the app is not on screen. */
public final class ShareService extends Service implements VaultServer.Watcher {
    static final String STOP = "stop", ON = "on", ASK = "ask";
    static volatile ShareService live; static volatile Runnable screen; static volatile String failure;
    Store store; VaultServer server; volatile boolean sending; volatile int files; volatile long bytes; volatile String last = "";
    private final Handler main = new Handler(Looper.getMainLooper()); private PowerManager.WakeLock awake; private WifiManager.WifiLock wifi; private boolean queued;

    static void start(Context c) { failure = null; new Store(c).on(true); c.startForegroundService(new Intent(c, ShareService.class)); }
    @Override public IBinder onBind(Intent i) { return null; }
    @Override public void onCreate() {
        super.onCreate(); store = new Store(this); NotificationManager n = getSystemService(NotificationManager.class);
        n.createNotificationChannel(new NotificationChannel(ON, "Ready for your laptop", NotificationManager.IMPORTANCE_LOW)); NotificationChannel ask = new NotificationChannel(ASK, "Delete requests", NotificationManager.IMPORTANCE_HIGH); ask.setDescription("Asks before anything is deleted from this phone"); n.createNotificationChannel(ask);
        awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "photovault:send"); awake.setReferenceCounted(false);
        wifi = getApplicationContext().getSystemService(WifiManager.class).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "photovault:send"); wifi.setReferenceCounted(false);
        // New photos and the charger are news for the laptop. Bursts are gathered for a few seconds.
        getContentResolver().registerContentObserver(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, true, news); getContentResolver().registerContentObserver(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, true, news);
        IntentFilter f = new IntentFilter(Intent.ACTION_POWER_CONNECTED); f.addAction(Intent.ACTION_POWER_DISCONNECTED); registerReceiver(plug, f);
    }
    private final Runnable ring = () -> { VaultServer s = server; if (s != null) s.ring(); count(); };
    private final ContentObserver news = new ContentObserver(main) { @Override public void onChange(boolean self) { main.removeCallbacks(ring); main.postDelayed(ring, 1200); } };
    private final BroadcastReceiver plug = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { main.postDelayed(ring, 1500); } };
    /** How many photos arrived since the last good backup, counted away from the screen. */
    volatile int fresh; private final java.util.concurrent.ExecutorService side = java.util.concurrent.Executors.newSingleThreadExecutor();
    void count() { if (!side.isShutdown()) side.execute(() -> { long last = 0; for (Store.Laptop l : store.laptops()) last = Math.max(last, number(store.status(l.hash).get("last"))); int n = last > 0 && MediaPhotos.allowed(this) ? new MediaPhotos(this).since(last) : 0; if (n != fresh) { fresh = n; redraw(); } }); }
    static long number(String s) { try { return s == null || s.isEmpty() ? 0 : Long.parseLong(s); } catch (NumberFormatException e) { return 0; } }
    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && STOP.equals(i.getAction())) { store.on(false); stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); return START_NOT_STICKY; }
        try { startForeground(1, note(), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE); } catch (RuntimeException e) { failure = "Android did not let Dumpy stay ready. Open the app again."; stopSelf(); return START_NOT_STICKY; }
        if (server == null) { VaultServer s = server = new VaultServer(new MediaPhotos(this), store, this, VaultServer.PORT); new Thread(() -> { try { s.start(); live = this; count(); } catch (Exception e) { failure = "Dumpy could not start: " + e.getMessage(); main.post(this::stopSelf); } redraw(); }).start(); }
        return START_STICKY;
    }
    @Override public void onDestroy() { live = null; getContentResolver().unregisterContentObserver(news); unregisterReceiver(plug); side.shutdown(); if (server != null) { VaultServer s = server; new Thread(s::close).start(); } main.removeCallbacksAndMessages(null); if (awake.isHeld()) awake.release(); if (wifi.isHeld()) wifi.release(); Runnable r = screen; if (r != null) new Handler(Looper.getMainLooper()).post(r); super.onDestroy(); }

    private Notification note() {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE), stop = PendingIntent.getService(this, 1, new Intent(this, ShareService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, ON).setSmallIcon(R.drawable.small).setColor(0xFF0C7F6C).setOngoing(true).setOnlyAlertOnce(true).setContentTitle(sending ? "Sending to your laptop" : "Ready for your laptop").setContentText(sending && files > 0 ? sentText() : "New photos go to your laptop on your own Wi-Fi.").setContentIntent(open).addAction(new Notification.Action.Builder(null, "Turn off", stop).build()).build();
    }
    private final Set<String> names = new LinkedHashSet<>(); List<String> names() { synchronized (names) { return new ArrayList<>(names); } }
    String sentText() { return (files == 1 ? "1 file" : String.format("%,d files", files)) + " sent, " + size(bytes); }
    static String size(long b) { return b < 1_000_000 ? Math.max(b > 0 ? 1 : 0, b / 1000) + " KB" : b < 1_000_000_000 ? b / 1_000_000 + " MB" : String.format("%.1f GB", b / 1e9); }

    private final Runnable rest = () -> { sending = false; if (awake.isHeld()) awake.release(); if (wifi.isHeld()) wifi.release(); redraw(); };
    @Override public void working(boolean busy) { main.post(() -> { main.removeCallbacks(rest); if (busy) { if (!sending) { files = 0; bytes = 0; last = ""; } sending = true; awake.acquire(3_600_000); if (!wifi.isHeld()) wifi.acquire(); redraw(); } else main.postDelayed(rest, 20_000); }); }
    @Override public synchronized void sent(String name, long n, boolean whole) { bytes += n; if (whole) { files++; if (!name.isEmpty()) synchronized (names) { names.add(name); if (names.size() > 300) names.remove(names.iterator().next()); } } if (!name.isEmpty()) last = name; redraw(); }
    @Override public void changed() { count(); redraw(); }
    /** At most once a second, however fast files go by. */
    void redraw() { synchronized (this) { if (queued) return; queued = true; } main.postDelayed(() -> { synchronized (this) { queued = false; } if (live == this) getSystemService(NotificationManager.class).notify(1, note()); Runnable r = screen; if (r != null) r.run(); }, sending ? 1000 : 100); }

    /** This phone's address on the home network, or null when it is on none. */
    static String address() {
        String best = null;
        try { for (NetworkInterface i : Collections.list(NetworkInterface.getNetworkInterfaces())) { if (!i.isUp() || i.isLoopback()) continue; String n = i.getName(); if (n.startsWith("rmnet") || n.startsWith("tun") || n.startsWith("ccmni") || n.startsWith("dummy")) continue; for (InetAddress a : Collections.list(i.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress() && (best == null || n.startsWith("wlan"))) best = a.getHostAddress(); } } catch (SocketException ignored) { }
        return best;
    }
}
