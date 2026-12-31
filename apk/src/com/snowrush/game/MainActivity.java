package com.snowrush.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private WebView web;
    // v3.6.0 build24：应用内 127.0.0.1 静态服务器，用 http 同源加载拆分版网页（assets/web/）
    // —— 解决 file:// 下贴图跨源污染 canvas 导致 getImageData 失败的问题，同时让拆分资源可被浏览器缓存
    private ServerSocket httpSrv;
    private ExecutorService httpPool;
    private int httpPort = 0;
    private UpdateManager updater;   // v3.8：自带更新（检查新版本 / 下载新安装包 / 调起安装）
    private RoomServer roomSrv;      // v3.8.2：安卓端直接当联机房间服务器（手机自带 IP，别人连手机）
    private static final String LOCAL_ORIGIN_PREFIX = "http://127.0.0.1:";

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        getWindow().setStatusBarColor(Color.parseColor("#0b1220"));
        getWindow().setNavigationBarColor(Color.parseColor("#0b1220"));
        applyBestRefreshRate();

        if (Build.VERSION.SDK_INT >= 19 && (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        try { startLocalServer(); } catch (Throwable t) { httpPort = 0; }
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b1220"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        if (Build.VERSION.SDK_INT >= 21) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        // v3.6：把 ARM 芯片 / 手机信息（SoC、核心数、内存、低内存标记、刷新率、ABI）交给页面做专版优化
        // v3.8：同一桥上加自带更新接口（appVersion / checkUpdate / downloadUpdate）
        updater = new UpdateManager(this, web);
        web.addJavascriptInterface(new DeviceBridge(), "SnowRushNative");
        web.addJavascriptInterface(new HostBridge(), "XtremeHost");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !(url.startsWith("file:///android_asset/") || (httpPort > 0 && url.startsWith(LOCAL_ORIGIN_PREFIX + httpPort + "/")));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                android.util.Log.d("SnowRush", m.message() + " @ " + m.lineNumber());
                return true;
            }
        });
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0b1220"));
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        web.loadUrl(httpPort > 0 ? (LOCAL_ORIGIN_PREFIX + httpPort + "/index.html") : "file:///android_asset/index.html");
        hideSystemUI();
    }

    /* ---------- 应用内本地 HTTP 服务器（127.0.0.1 随机端口，只读 assets/web/） ---------- */
    private void startLocalServer() throws Exception {
        final android.content.res.AssetManager am = getAssets();
        InputStream probe = am.open("web/index.html");
        probe.close();
        httpSrv = new ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"));
        httpPort = httpSrv.getLocalPort();
        httpPool = Executors.newFixedThreadPool(4);
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                while (true) {
                    try {
                        final Socket s = httpSrv.accept();
                        httpPool.execute(new Runnable() {
                            @Override
                            public void run() { serveAsset(s, am); }
                        });
                    } catch (Exception e) {
                        if (httpSrv == null || httpSrv.isClosed()) break;
                    }
                }
            }
        });
        t.setDaemon(true);
        t.start();
    }

    private static String mimeOf(String p) {
        String q = p.toLowerCase();
        if (q.endsWith(".html")) return "text/html; charset=utf-8";
        if (q.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (q.endsWith(".css")) return "text/css; charset=utf-8";
        if (q.endsWith(".webp")) return "image/webp";
        if (q.endsWith(".png")) return "image/png";
        if (q.endsWith(".jpg")) return "image/jpeg";
        if (q.endsWith(".webmanifest")) return "application/manifest+json; charset=utf-8";
        if (q.endsWith(".json")) return "application/json; charset=utf-8";
        return "application/octet-stream";
    }

    private void serveAsset(Socket s, android.content.res.AssetManager am) {
        try {
            s.setSoTimeout(5000);
            BufferedReader br = new BufferedReader(new InputStreamReader(s.getInputStream(), "UTF-8"));
            String first = br.readLine();
            if (first == null) return;
            String line;
            while ((line = br.readLine()) != null && line.length() > 0) { }
            String[] sp = first.split(" ");
            if (sp.length < 2) return;
            String path = sp[1];
            int qi = path.indexOf('?');
            if (qi >= 0) path = path.substring(0, qi);
            if (path.equals("/")) path = "/index.html";
            OutputStream out = s.getOutputStream();
            if (path.contains("..")) {
                out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes("US-ASCII"));
                out.flush();
                return;
            }
            InputStream in = null;
            try { in = am.open("web" + path); } catch (IOException e) { in = null; }
            if (in == null) {
                out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes("US-ASCII"));
                out.flush();
                return;
            }
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            in.close();
            byte[] data = bos.toByteArray();
            String head = "HTTP/1.1 200 OK\r\nContent-Type: " + mimeOf(path) + "\r\nContent-Length: " + data.length
                    + "\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n";
            out.write(head.getBytes("US-ASCII"));
            out.write(data);
            out.flush();
        } catch (Exception e) {
        } finally {
            try { s.close(); } catch (Exception e) { }
        }
    }

    /* v3.6：同分辨率下挑最高刷新率（≤144Hz）——高刷屏手机直接解锁 90/120Hz，画面更跟手 */
    private void applyBestRefreshRate() {
        if (Build.VERSION.SDK_INT < 23) return;
        try {
            Display d = getWindowManager().getDefaultDisplay();
            Display.Mode cur = d.getMode();
            float best = cur.getRefreshRate();
            for (Display.Mode m : d.getSupportedModes()) {
                if (m.getPhysicalWidth() == cur.getPhysicalWidth() && m.getPhysicalHeight() == cur.getPhysicalHeight()
                        && m.getRefreshRate() > best && m.getRefreshRate() <= 144.0f) {
                    best = m.getRefreshRate();
                }
            }
            if (best > cur.getRefreshRate() + 0.5f) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.preferredRefreshRate = best;
                getWindow().setAttributes(lp);
            }
        } catch (Exception e) { }
    }

    /* 给页面 JS 读的设备信息（只读、不含隐私）+ 自带更新接口 */
    public class DeviceBridge {
        @JavascriptInterface
        public String appVersion() { return updater == null ? "{}" : updater.versionInfo(); }

        @JavascriptInterface
        public void checkUpdate() { if (updater != null) updater.check(); }

        @JavascriptInterface
        public void downloadUpdate() { if (updater != null) updater.downloadAndInstall(); }

        @JavascriptInterface
        public String deviceInfo() {
            try {
                JSONObject o = new JSONObject();
                o.put("native", true);
                o.put("sdk", Build.VERSION.SDK_INT);
                o.put("model", Build.MODEL == null ? "" : Build.MODEL);
                o.put("hardware", Build.HARDWARE == null ? "" : Build.HARDWARE);
                try {
                    Object soc = Build.class.getField("SOC_MODEL").get(null);
                    if (soc != null) o.put("soc", String.valueOf(soc));
                } catch (Throwable ignore) { }
                o.put("cores", Runtime.getRuntime().availableProcessors());
                ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
                if (am != null) {
                    ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                    am.getMemoryInfo(mi);
                    o.put("ramMB", mi.totalMem / 1048576L);
                    o.put("lowRam", am.isLowRamDevice());
                }
                o.put("maxHeapMB", Runtime.getRuntime().maxMemory() / 1048576L);
                if (Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0) {
                    o.put("abi", Build.SUPPORTED_ABIS[0]);
                    o.put("abis", new JSONArray(Arrays.asList(Build.SUPPORTED_ABIS)));
                }
                Display d = getWindowManager().getDefaultDisplay();
                DisplayMetrics dm = new DisplayMetrics();
                d.getMetrics(dm);
                o.put("hz", d.getRefreshRate());
                o.put("w", dm.widthPixels);
                o.put("h", dm.heightPixels);
                o.put("density", dm.densityDpi);
                return o.toString();
            } catch (Exception e) {
                return "{}";
            }
        }
    }

    /* v3.8.2：安卓端「本机架设房间」桥 —— 页面调 hostStart(8787) 在手机上开房间服务器，返回可分享的地址列表 */
    public class HostBridge {
        @JavascriptInterface
        public String hostStart(int wantPort) {
            try {
                if (roomSrv == null) roomSrv = new RoomServer(false);
                int p = roomSrv.start(wantPort > 0 ? wantPort : RoomServer.DEFAULT_PORT);
                JSONObject o = new JSONObject();
                o.put("ok", true);
                o.put("running", true);
                o.put("port", p);
                o.put("addrs", new JSONArray(RoomServer.addrsJson(p)));
                return o.toString();
            } catch (Throwable t) {
                try {
                    JSONObject o = new JSONObject();
                    o.put("ok", false);
                    o.put("err", t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage());
                    return o.toString();
                } catch (Throwable ig) { return "{\"ok\":false,\"err\":\"start failed\"}"; }
            }
        }

        @JavascriptInterface
        public String hostStop() {
            try { if (roomSrv != null) roomSrv.stop(); } catch (Throwable t) { }
            return "{\"ok\":true,\"running\":false}";
        }

        @JavascriptInterface
        public String hostStatus() {
            try {
                JSONObject o = new JSONObject();
                boolean run = roomSrv != null && roomSrv.isRunning();
                o.put("ok", true);
                o.put("running", run);
                int p = run ? roomSrv.port() : RoomServer.DEFAULT_PORT;
                o.put("port", p);
                o.put("addrs", new JSONArray(run ? RoomServer.addrsJson(p) : "[]"));
                return o.toString();
            } catch (Throwable t) { return "{\"ok\":false}"; }
        }
    }

    private void hideSystemUI() {
        View d = getWindow().getDecorView();
        d.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUI();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        hideSystemUI();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        try { if (roomSrv != null) roomSrv.stop(); } catch (Exception e) { }
        try { if (httpSrv != null) httpSrv.close(); } catch (Exception e) { }
        if (httpPool != null) httpPool.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web != null) {
            web.evaluateJavascript("(window.__handleBack ? window.__handleBack() : false)", new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    if (!"true".equals(value)) {
                        finish();
                    }
                }
            });
        } else {
            super.onBackPressed();
        }
    }
}
