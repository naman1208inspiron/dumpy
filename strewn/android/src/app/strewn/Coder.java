package app.strewn;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;

/**
 * The phone's own video and sound encoders, for web views that have none.
 * Writes packets of: kind (0 settings, 1 packet, 2 full picture), length (4 bytes), bytes. The page packs them into an MP4.
 */
final class Coder {
    private final MediaCodec codec; private final DataOutputStream out; private final MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
    private final int w, h, fps; private int count; private int[] pixels;

    private Coder(MediaFormat f, File to, int w, int h, int fps) throws IOException {
        this.w = w; this.h = h; this.fps = fps; codec = MediaCodec.createEncoderByType(f.getString(MediaFormat.KEY_MIME));
        try { codec.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); codec.start(); } catch (RuntimeException e) { codec.release(); throw e; }
        out = new DataOutputStream(new BufferedOutputStream(new FileOutputStream(to)));
    }

    static Coder video(int w, int h, int fps, File to) throws IOException {
        MediaFormat f = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, w, h);
        f.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
        f.setInteger(MediaFormat.KEY_BIT_RATE, w * h * 6); f.setInteger(MediaFormat.KEY_FRAME_RATE, fps); f.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2);
        f.setInteger(MediaFormat.KEY_COLOR_STANDARD, MediaFormat.COLOR_STANDARD_BT709); f.setInteger(MediaFormat.KEY_COLOR_RANGE, MediaFormat.COLOR_RANGE_LIMITED); f.setInteger(MediaFormat.KEY_COLOR_TRANSFER, MediaFormat.COLOR_TRANSFER_SDR_VIDEO);
        return new Coder(f, to, w, h, fps);
    }

    /** Encodes 16 bit stereo sound at 44100 Hz. */
    static void sound(File pcm, File to) throws IOException {
        MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, 44100, 2);
        f.setInteger(MediaFormat.KEY_BIT_RATE, 160000); f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC); f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
        Coder c = new Coder(f, to, 0, 0, 0); byte[] part = new byte[8192]; long sent = 0;
        try (InputStream in = new BufferedInputStream(new FileInputStream(pcm))) {
            for (int n; (n = in.read(part)) > 0; sent += n) { int i = c.input(); ByteBuffer b = c.codec.getInputBuffer(i); if (b == null) throw new IOException("No room for sound"); b.clear(); b.put(part, 0, n); c.codec.queueInputBuffer(i, 0, n, sent / 4 * 1_000_000 / 44100, 0); }
            c.end();
        } finally { c.close(); }
    }

    /** Waits for a free input buffer, collecting finished packets meanwhile. */
    private int input() throws IOException { for (int tries = 0; tries < 1000; tries++) { drain(false); int i = codec.dequeueInputBuffer(10_000); if (i >= 0) return i; } throw new IOException("The encoder stopped answering"); }

    void frame(byte[] jpeg) throws IOException {
        Bitmap b = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length); if (b == null || b.getWidth() != w || b.getHeight() != h) throw new IOException("Bad frame");
        if (pixels == null) pixels = new int[w * h]; b.getPixels(pixels, 0, w, 0, 0, w, h); b.recycle();
        int i = input(); Image m = codec.getInputImage(i); if (m == null) throw new IOException("This encoder takes no pictures");
        Image.Plane[] p = m.getPlanes(); fill(p[0], 1, 47, 157, 16, 16); fill(p[1], 2, -26, -86, 112, 128); fill(p[2], 2, 112, -102, -10, 128);
        codec.queueInputBuffer(i, 0, w * h * 3 / 2, count++ * 1_000_000L / fps, 0);
    }
    /** Writes one plane (brightness, or one of the two colours at half size) from the pixels, in BT.709 video levels. */
    private void fill(Image.Plane plane, int step, int r, int g, int b, int base) {
        ByteBuffer to = plane.getBuffer(); int row = plane.getRowStride(), gap = plane.getPixelStride(), start = to.position(), wide = w / step; byte[] line = new byte[wide];
        for (int y = 0; y < h / step; y++) {
            int at = y * step * w;
            for (int x = 0; x < wide; x++, at += step) { int c = pixels[at]; line[x] = (byte) (base + ((r * (c >> 16 & 255) + g * (c >> 8 & 255) + b * (c & 255) + 128) >> 8)); }
            int o = start + y * row; if (gap == 1) { to.position(o); to.put(line); } else for (int x = 0; x < wide; x++) to.put(o + x * gap, line[x]);
        }
    }

    void end() throws IOException { int i = input(); codec.queueInputBuffer(i, 0, 0, count * 1_000_000L / Math.max(1, fps), MediaCodec.BUFFER_FLAG_END_OF_STREAM); drain(true); out.flush(); }
    void close() { try { codec.stop(); } catch (IllegalStateException e) { /* it had already failed */ } codec.release(); try { out.close(); } catch (IOException e) { /* nothing more to write */ } }

    private void drain(boolean end) throws IOException {
        for (int idle = 0; idle < 1000;) {
            int i = codec.dequeueOutputBuffer(info, end ? 10_000 : 0);
            if (i == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { MediaFormat f = codec.getOutputFormat(); for (String k : new String[] { "csd-0", "csd-1" }) { ByteBuffer b = f.getByteBuffer(k); if (b != null) write(0, b.duplicate()); } }
            else if (i >= 0) {
                ByteBuffer b = codec.getOutputBuffer(i); boolean settings = (info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0;
                if (b != null && info.size > 0 && !settings) { b.position(info.offset); b.limit(info.offset + info.size); write((info.flags & MediaCodec.BUFFER_FLAG_KEY_FRAME) != 0 ? 2 : 1, b); }
                codec.releaseOutputBuffer(i, false); if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
            } else if (i == MediaCodec.INFO_TRY_AGAIN_LATER) { if (!end) return; idle++; }
        }
        throw new IOException("The encoder stopped answering");
    }
    private void write(int kind, ByteBuffer b) throws IOException { byte[] d = new byte[b.remaining()]; b.get(d); out.writeByte(kind); out.writeInt(d.length); out.write(d); }
}
