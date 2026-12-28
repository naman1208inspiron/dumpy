package app.photovault.phone;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a restart or an update the phone becomes reachable again by itself, unless the person had turned Photo Vault off. */
public final class StartReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        String a = i.getAction(); if (!Intent.ACTION_BOOT_COMPLETED.equals(a) && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) return; Store s = new Store(c);
        if (s.on() && !s.laptops().isEmpty() && MediaPhotos.allowed(c)) try { ShareService.start(c); } catch (RuntimeException ignored) { /* Android said no; opening the app starts it */ }
    }
}
