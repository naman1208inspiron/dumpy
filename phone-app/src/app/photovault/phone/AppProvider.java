package app.photovault.phone;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** Hands this app's own installation file, and nothing else, to whatever the person chose to send it with. */
public final class AppProvider extends ContentProvider {
    static final Uri APP = Uri.parse("content://app.photovault.phone.app/Dumpy-Phone.apk");
    static Intent gift() { Intent i = new Intent(Intent.ACTION_SEND).setType("application/vnd.android.package-archive").putExtra(Intent.EXTRA_STREAM, APP).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri("Dumpy", APP)); return Intent.createChooser(i, null); }
    private File file() { return new File(getContext().getApplicationInfo().sourceDir); }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return "application/vnd.android.package-archive"; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException { if (!APP.equals(u) || !"r".equals(mode)) throw new FileNotFoundException(); return ParcelFileDescriptor.open(file(), ParcelFileDescriptor.MODE_READ_ONLY); }
    @Override public Cursor query(Uri u, String[] want, String w, String[] a, String s) {
        if (!APP.equals(u)) return null; String[] c = want == null ? new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE } : want; MatrixCursor m = new MatrixCursor(c); Object[] r = new Object[c.length]; for (int i = 0; i < c.length; i++) r[i] = OpenableColumns.DISPLAY_NAME.equals(c[i]) ? "Dumpy-Phone.apk" : OpenableColumns.SIZE.equals(c[i]) ? file().length() : null; m.addRow(r); return m;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
