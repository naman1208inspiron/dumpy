package app.photovault.phone.core;

import java.io.Closeable;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;

/** Where the photos come from. The Android app reads the phone's media index; the tests use a folder. */
public interface Photos {
    final class Item {
        public final String id, path, name; public final long size, modified, taken;
        /** path uses "/" and is relative to the storage; modified is in seconds, taken in milliseconds or 0. */
        public Item(String id, String path, String name, long size, long modified, long taken) { this.id = id; this.path = path; this.name = name; this.size = size; this.modified = modified; this.taken = taken; }
    }
    final class Want {
        public final String id; public final long size, modified;
        public Want(String id, long size, long modified) { this.id = id; this.size = size; this.modified = modified; }
    }
    /** An open original, exactly as stored, with nothing removed from it. */
    abstract class Open implements Closeable {
        public final FileInputStream in; public final long size, modified;
        protected Open(FileInputStream in, long size, long modified) { this.in = in; this.size = size; this.modified = modified; }
    }
    interface Sink { void item(Item i) throws IOException; }
    interface Cancel { boolean cancelled(); }

    /** Null when photos can be read, otherwise what the person has to do on the phone. */
    String problem();
    void list(Sink sink) throws IOException;
    Open open(String id) throws IOException;
    byte[] thumb(String id) throws IOException;
    /** Asks the person, then deletes. Returns deleted, refused, missing or changed for every id. */
    Map<String, String> delete(List<Want> wanted, String laptop, Cancel cancel) throws IOException;
    /** Only what was added or altered since `mark`. False when that cannot be told, so everything has to be listed. */
    default boolean recent(String mark, Sink sink) throws IOException { return false; }
    /** Changes whenever photos were added or altered, without listing them. Null if the phone cannot tell. */
    default String mark() { return null; }
    /** Whether the phone is on its charger, or null if unknown. */
    default Boolean charging() { return null; }
}
