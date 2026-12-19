package com.dokkaebitravel.gis;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private View statusScrim;

    private void applySystemBarAppearance() {
        Window window = getWindow();
        if (window == null) return;
        window.setStatusBarColor(Color.parseColor("#07192F"));
        window.setNavigationBarColor(Color.WHITE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(true);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView wv = this.bridge.getWebView();
            wv.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            WebSettings ws = wv.getSettings();
            ws.setSupportZoom(false);
            ws.setBuiltInZoomControls(false);
            ws.setDisplayZoomControls(false);
            ws.setDomStorageEnabled(true);
            ws.setDatabaseEnabled(true);
            ws.setGeolocationEnabled(true);
            ws.setCacheMode(WebSettings.LOAD_DEFAULT);
            wv.addJavascriptInterface(new PdfNativeBridge(), "DokkaebiNative");
        }

        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        applySystemBarAppearance();

        FrameLayout content = findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(Color.WHITE);
            final View bridgeContainer = content.getChildCount() > 0 ? content.getChildAt(0) : null;

            statusScrim = new View(this);
            statusScrim.setBackgroundColor(Color.parseColor("#07192F"));
            content.addView(statusScrim, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, Gravity.TOP
            ));

            ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                if (bridgeContainer != null) {
                    bridgeContainer.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                } else {
                    v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                }
                if (statusScrim != null) {
                    ViewGroup.LayoutParams slp = statusScrim.getLayoutParams();
                    if (slp.height != bars.top) {
                        slp.height = bars.top;
                        statusScrim.setLayoutParams(slp);
                    }
                }
                return WindowInsetsCompat.CONSUMED;
            });
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applySystemBarAppearance();
        }
    }

    private final class PdfNativeBridge {
        @JavascriptInterface
        public String savePdfBase64(String base64, String rawFilename) {
            JSONObject res = new JSONObject();
            try {
                if (base64 == null || base64.isEmpty()) {
                    res.put("ok", false);
                    res.put("error", "Dữ liệu PDF trống.");
                    return res.toString();
                }
                String safeName = (rawFilename == null || rawFilename.trim().isEmpty())
                    ? "Dokkaebi_BaoCao.pdf"
                    : rawFilename.replaceAll("[^A-Za-z0-9_.-]", "_");
                if (!safeName.toLowerCase().endsWith(".pdf")) {
                    safeName = safeName + ".pdf";
                }
                byte[] pdfBytes = Base64.decode(base64, Base64.DEFAULT);
                if (pdfBytes == null || pdfBytes.length < 16) {
                    res.put("ok", false);
                    res.put("error", "Tệp PDF không hợp lệ.");
                    return res.toString();
                }

                // 1. Save a persistent copy to Downloads/DokkaebiTravel (Android 10+ MediaStore, zero permission)
                String savedTo = "";
                Uri publicUri = null;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/DokkaebiTravel");
                    values.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri inserted = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (inserted != null) {
                        try (OutputStream out = resolver.openOutputStream(inserted)) {
                            if (out != null) out.write(pdfBytes);
                        }
                        ContentValues done = new ContentValues();
                        done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                        resolver.update(inserted, done, null, null);
                        publicUri = inserted;
                        savedTo = "Downloads/DokkaebiTravel/" + safeName;
                    }
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir != null) {
                        File sub = new File(dir, "DokkaebiTravel");
                        if (!sub.exists()) sub.mkdirs();
                        File f = new File(sub, safeName);
                        try (FileOutputStream fos = new FileOutputStream(f)) {
                            fos.write(pdfBytes);
                        }
                        savedTo = f.getAbsolutePath();
                    }
                }

                // 2. Always write FileProvider cache copy for reliable open/share chooser on Android 8–15
                File cacheDir = new File(getCacheDir(), "pdfs");
                if (!cacheDir.exists()) cacheDir.mkdirs();
                File cacheFile = new File(cacheDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(cacheFile)) {
                    fos.write(pdfBytes);
                }
                final Uri shareUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    cacheFile
                );
                if (savedTo.isEmpty()) {
                    savedTo = "Tệp tạm ứng dụng/" + safeName;
                }
                final Uri openUri = publicUri != null ? publicUri : shareUri;
                final String finalTitle = safeName;

                runOnUiThread(() -> {
                    try {
                        Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                        viewIntent.setDataAndType(openUri, "application/pdf");
                        viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        if (viewIntent.resolveActivity(getPackageManager()) != null) {
                            startActivity(Intent.createChooser(viewIntent, "Mở tệp PDF: " + finalTitle));
                        } else {
                            Intent sendIntent = new Intent(Intent.ACTION_SEND);
                            sendIntent.setType("application/pdf");
                            sendIntent.putExtra(Intent.EXTRA_STREAM, shareUri);
                            sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(Intent.createChooser(sendIntent, "Lưu / Chia sẻ PDF: " + finalTitle));
                        }
                    } catch (Exception e1) {
                        try {
                            Intent sendIntent = new Intent(Intent.ACTION_SEND);
                            sendIntent.setType("application/pdf");
                            sendIntent.putExtra(Intent.EXTRA_STREAM, shareUri);
                            sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            startActivity(Intent.createChooser(sendIntent, "Lưu / Chia sẻ PDF: " + finalTitle));
                        } catch (Exception ignored) { }
                    }
                });

                res.put("ok", true);
                res.put("filename", safeName);
                res.put("savedTo", savedTo);
                res.put("bytes", pdfBytes.length);
                return res.toString();
            } catch (Exception ex) {
                try {
                    res.put("ok", false);
                    res.put("error", ex.getMessage() != null ? ex.getMessage() : "Lỗi lưu tệp PDF trên Android.");
                } catch (Exception ignored) { }
                return res.toString();
            }
        }
    }
}
