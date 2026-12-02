package io.github.watermelon0307.warmth.device;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.media.Image;
import android.net.Uri;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;

/** 圖片小工具：縮小、轉成 JPEG 的 data URL（給頁面、給模型都用這個格式）。 */
final class ImageUtil {

    private ImageUtil() {}

    static Bitmap scale(Bitmap b, int maxSide) {
        int w = b.getWidth(), h = b.getHeight();
        int big = Math.max(w, h);
        if (big <= maxSide) return b;
        float s = maxSide / (float) big;
        return Bitmap.createScaledBitmap(b, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), true);
    }

    static String dataUrl(Bitmap b, int quality) {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, quality, bo);
        return "data:image/jpeg;base64," + Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
    }

    /** 螢幕錄製拿到的一張畫面 → Bitmap（每一行後面可能有補齊的位元組，要裁掉） */
    static Bitmap fromImage(Image img) {
        Image.Plane p = img.getPlanes()[0];
        ByteBuffer buf = p.getBuffer();
        int ps = p.getPixelStride(), rs = p.getRowStride();
        int w = img.getWidth(), h = img.getHeight();
        int padded = rs / ps;
        Bitmap raw = Bitmap.createBitmap(padded, h, Bitmap.Config.ARGB_8888);
        buf.rewind();
        raw.copyPixelsFromBuffer(buf);
        if (padded == w) return raw;
        Bitmap out = Bitmap.createBitmap(raw, 0, 0, w, h);
        raw.recycle();
        return out;
    }

    /** 從別的 App 分享進來的圖（content://）：先只讀尺寸，縮小解碼，照 EXIF 轉正 */
    static Bitmap decode(ContentResolver cr, Uri uri, int maxSide) throws Exception {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream in = cr.openInputStream(uri)) { BitmapFactory.decodeStream(in, null, o); }
        int big = Math.max(o.outWidth, o.outHeight);
        if (big <= 0) throw new IllegalArgumentException("not an image");
        int sample = 1;
        while (big / (sample * 2) >= maxSide) sample *= 2;
        BitmapFactory.Options o2 = new BitmapFactory.Options();
        o2.inSampleSize = sample;
        Bitmap b;
        try (InputStream in = cr.openInputStream(uri)) { b = BitmapFactory.decodeStream(in, null, o2); }
        if (b == null) throw new IllegalArgumentException("decode failed");
        int deg = 0;
        try (InputStream in = cr.openInputStream(uri)) {
            int or = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
            deg = or == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : or == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : or == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
        } catch (Exception e) { /* 沒有 EXIF 就算了 */ }
        if (deg != 0) {
            Matrix m = new Matrix();
            m.postRotate(deg);
            Bitmap r = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            if (r != b) b.recycle();
            b = r;
        }
        return scale(b, maxSide);
    }

    /** 很小的指紋（8×8 灰階和平均比），兩張畫面幾乎一樣時就不用再給 TA 看一次 */
    static long fingerprint(Bitmap b) {
        Bitmap s = Bitmap.createScaledBitmap(b, 8, 8, true);
        int[] px = new int[64];
        s.getPixels(px, 0, 8, 0, 0, 8, 8);
        if (s != b) s.recycle();
        int sum = 0;
        int[] g = new int[64];
        for (int i = 0; i < 64; i++) {
            int c = px[i];
            g[i] = (((c >> 16) & 255) * 30 + ((c >> 8) & 255) * 59 + (c & 255) * 11) / 100;
            sum += g[i];
        }
        int avg = sum / 64;
        long bits = 0;
        for (int i = 0; i < 64; i++) if (g[i] >= avg) bits |= 1L << i;
        return bits;
    }

    static int distance(long a, long b) { return Long.bitCount(a ^ b); }
}
