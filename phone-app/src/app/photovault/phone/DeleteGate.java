package app.photovault.phone;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.MediaStore;
import app.photovault.phone.core.Photos;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** One request to delete. Android itself shows the files and asks; this only waits for the answer. */
final class DeleteGate {
    static volatile DeleteGate current;
    private static final Object ONE = new Object();
    final PendingIntent question; private final Context context; private final String laptop; private final int count; private final CountDownLatch answered = new CountDownLatch(1); private boolean shown;
    DeleteGate(Context c, String laptop, List<Uri> files) { context = c; this.laptop = laptop; count = files.size(); question = MediaStore.createDeleteRequest(c.getContentResolver(), files); }

    synchronized boolean claim() { if (shown) return false; shown = true; return true; }
    void answer() { answered.countDown(); }
    void ask(Photos.Cancel cancel) {
        synchronized (ONE) {
            NotificationManager n = context.getSystemService(NotificationManager.class); current = this;
            try {
                Intent open = new Intent(context, DeleteActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); PendingIntent tap = PendingIntent.getActivity(context, 2, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                n.notify(2, new Notification.Builder(context, ShareService.ASK).setSmallIcon(R.drawable.small).setColor(0xFFD63A34).setContentTitle("Delete " + (count == 1 ? "1 file" : String.format("%,d files", count)) + " from this phone?").setContentText(laptop + " has checked copies. Tap to review.").setContentIntent(tap).setCategory(Notification.CATEGORY_REMINDER).setTimeoutAfter(300_000).build());
                if (MainActivity.visible) context.startActivity(open);
                for (int i = 0; i < 600 && !cancel.cancelled(); i++) if (answered.await(500, TimeUnit.MILLISECONDS)) return;
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); } finally { current = null; n.cancel(2); }
        }
    }
}
