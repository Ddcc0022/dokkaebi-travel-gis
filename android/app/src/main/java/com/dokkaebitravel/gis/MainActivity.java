package com.dokkaebitravel.gis;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.FrameLayout;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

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
            android.webkit.WebView wv = this.bridge.getWebView();
            wv.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            android.webkit.WebSettings ws = wv.getSettings();
            ws.setSupportZoom(false);
            ws.setBuiltInZoomControls(false);
            ws.setDisplayZoomControls(false);
            ws.setDomStorageEnabled(true);
            ws.setDatabaseEnabled(true);
            ws.setGeolocationEnabled(true);
            ws.setCacheMode(android.webkit.WebSettings.LOAD_DEFAULT);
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
}
