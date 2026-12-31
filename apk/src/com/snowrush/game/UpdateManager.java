package com.snowrush.game;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * v3.8 自带更新（安卓壳）：
 *   check()                —— 依次尝试多条线路拉取版本清单，对比 versionCode
 *   downloadAndInstall()   —— 依次尝试多条下载线路（慢/断了自动换下一条），校验 SHA-256 后调起系统安装器
 * 结果通过 window.__onUpdateInfo / __onUpdateProgress / __onUpdateInstalled 回调页面
 */
public class UpdateManager {
    private static final String OWNER = "2cn79nfpnb-png";
    private static final String REPO = "snowrush";
    private static final String BRANCH = "main";
    private static final String RAW_META = "https://raw.githubusercontent.com/" + OWNER + "/" + REPO + "/" + BRANCH + "/update/latest.json";

    private final Activity act;
    private final WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private volatile boolean busy = false;
    private volatile boolean cancel = false;
    private volatile JSONObject meta;

    public UpdateManager(Activity a, WebView w) { act = a; web = w; }

    public String versionInfo() {
        try {
            PackageInfo pi = act.getPackageManager().getPackageInfo(act.getPackageName(), 0);
            int code = (Build.VERSION.SDK_INT >= 28) ? (int) pi.getLongVersionCode() : pi.versionCode;
            JSONObject o = new JSONObject();
            o.put("code", code);
            o.put("name", pi.versionName == null ? "" : pi.versionName);
            o.put("pkg", act.getPackageName());
            return o.toString();
        } catch (Throwable t) {
            return "{}";
        }
    }

    /* 版本清单线路（多线路自动回退，不在界面上展示） */
    private List<String> metaSources() {
        List<String> l = new ArrayList<String>();
        l.add("https://cdn.jsdelivr.net/gh/" + OWNER + "/" + REPO + "@" + BRANCH + "/update/latest.json");
        l.add("https://fastly.jsdelivr.net/gh/" + OWNER + "/" + REPO + "@" + BRANCH + "/update/latest.json");
        l.add("https://gh-proxy.com/" + RAW_META);
        l.add("https://ghproxy.net/" + RAW_META);
        l.add("https://ghfast.top/" + RAW_META);
        l.add("https://github.moeyy.xyz/" + RAW_META);
        l.add("https://" + OWNER + ".github.io/" + REPO + "/update/latest.json");
        l.add(RAW_META);
        return l;
    }

    /* 安装包下载线路（多线路自动择优/回退，不在界面上展示） */
    private List<String> apkSources(String apkUrl) {
        List<String> l = new ArrayList<String>();
        l.add("https://gh-proxy.com/" + apkUrl);
        l.add("https://ghproxy.net/" + apkUrl);
        l.add("https://ghfast.top/" + apkUrl);
        l.add("https://github.moeyy.xyz/" + apkUrl);
        l.add(apkUrl);
        return l;
    }

    private static String httpGetText(String urlStr, int connectMs, int readMs) throws Exception {
        HttpURLConnection c = null;
        try {
            URL u = new URL(urlStr);
            for (int hop = 0; hop < 6; hop++) {
                c = (HttpURLConnection) u.openConnection();
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(connectMs);
                c.setReadTimeout(readMs);
                c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) XTREME");
                c.setRequestProperty("Accept", "*/*");
                c.setRequestProperty("Accept-Encoding", "identity");
                int code = c.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String loc = c.getHeaderField("Location");
                    c.disconnect();
                    if (loc == null) throw new Exception("redirect");
                    if (loc.startsWith("/")) loc = u.getProtocol() + "://" + u.getHost() + loc;
                    u = new URL(loc);
                    continue;
                }
                if (code != 200) throw new Exception("http " + code);
                InputStream in = c.getInputStream();
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] b = new byte[8192];
                int n, tot = 0;
                while ((n = in.read(b)) > 0) {
                    tot += n;
                    if (tot > 262144) break;
                    bo.write(b, 0, n);
                }
                in.close();
                return new String(bo.toByteArray(), "UTF-8");
            }
            throw new Exception("redirect loop");
        } finally {
            if (c != null) try { c.disconnect(); } catch (Exception e) { }
        }
    }

    public void check() {
        if (busy) return;
        busy = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject best = null;
                    for (String s : metaSources()) {
                        if (cancel) break;
                        try {
                            String txt = httpGetText(s, 4000, 6000);
                            int i = txt.indexOf('{'), j = txt.lastIndexOf('}');
                            if (i < 0 || j <= i) continue;
                            JSONObject o = new JSONObject(txt.substring(i, j + 1));
                            if (o.optInt("versionCode", 0) > 0 && o.optString("apkUrl", "").length() > 0) { best = o; break; }
                        } catch (Throwable ignore) { }
                    }
                    if (best == null) { emit("__onUpdateInfo", errJson("检查更新失败：网络不可用")); return; }
                    JSONObject cur = new JSONObject(versionInfo());
                    int cc = cur.optInt("code", 0);
                    int nc = best.optInt("versionCode", 0);
                    JSONObject out = new JSONObject();
                    out.put("ok", true);
                    out.put("hasUpdate", nc > cc);
                    out.put("current", cc);
                    out.put("currentName", cur.optString("name", ""));
                    out.put("versionCode", nc);
                    out.put("versionName", best.optString("versionName", ""));
                    out.put("size", best.optLong("size", 0));
                    out.put("notes", best.optString("notes", ""));
                    out.put("pageUrl", best.optString("pageUrl", ""));
                    meta = (nc > cc) ? best : null;
                    emit("__onUpdateInfo", out.toString());
                } catch (Throwable t) {
                    emit("__onUpdateInfo", errJson("检查更新失败"));
                } finally {
                    busy = false;
                }
            }
        }).start();
    }

    public void downloadAndInstall() {
        if (busy) return;
        final JSONObject m = meta;
        if (m == null) { emit("__onUpdateInfo", errJson("请先检查更新")); return; }
        busy = true;
        cancel = false;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String apkUrl = m.optString("apkUrl", "");
                    String sha = m.optString("sha256", "").toLowerCase(Locale.US);
                    long total = m.optLong("size", 0);
                    File dir = act.getCacheDir();
                    File part = new File(dir, "update.apk.part");
                    File dest = new File(dir, "update.apk");
                    /* 上次已下好且校验通过（例如刚授权「安装未知应用」回来）→ 直接装，不重复下载 */
                    if (dest.exists() && sha.length() == 64 && sha.equalsIgnoreCase(sha256(dest))) {
                        emitProgress(100, dest.length(), dest.length());
                        emit("__onUpdateProgress", "{\"done\":true,\"pct\":100}");
                        install(dest);
                        return;
                    }
                    boolean ok = false;
                    String lastErr = "下载失败";
                    List<String> list = apkSources(apkUrl);
                    for (int k = 0; k < list.size(); k++) {
                        if (cancel) break;
                        String s = list.get(k);
                        boolean canDrop = k < list.size() - 1;
                        try {
                            if (part.exists()) part.delete();
                            long got = downloadOne(s, part, total, canDrop, m);
                            if (got <= 0) { lastErr = "下载失败"; continue; }
                            if (sha.length() == 64) {
                                String h = sha256(part);
                                if (!sha.equalsIgnoreCase(h)) { lastErr = "校验不一致"; part.delete(); continue; }
                            }
                            if (dest.exists()) dest.delete();
                            if (!part.renameTo(dest)) { lastErr = "保存失败"; continue; }
                            ok = true;
                            break;
                        } catch (Throwable t) {
                            lastErr = (t.getMessage() == null || t.getMessage().length() == 0) ? "网络中断" : ("下载失败：" + t.getMessage());
                        }
                    }
                    if (!ok) { emit("__onUpdateInfo", errJson("下载失败，请稍后重试（" + lastErr + "）")); return; }
                    emitProgress(100, dest.length(), dest.length());
                    emit("__onUpdateProgress", "{\"done\":true,\"pct\":100}");
                    install(dest);
                } catch (Throwable t) {
                    emit("__onUpdateInfo", errJson("下载失败"));
                } finally {
                    busy = false;
                }
            }
        }).start();
    }

    private long downloadOne(String urlStr, File out, long total, boolean canDrop, JSONObject m) throws Exception {
        HttpURLConnection c = null;
        InputStream in = null;
        FileOutputStream fo = null;
        long got = 0, lastEmit = 0;
        long declared = -1;
        long t0 = System.currentTimeMillis();
        try {
            URL u = new URL(urlStr);
            for (int hop = 0; hop < 6; hop++) {
                c = (HttpURLConnection) u.openConnection();
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(7000);
                c.setReadTimeout(12000);
                c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) XTREME");
                c.setRequestProperty("Accept", "*/*");
                c.setRequestProperty("Accept-Encoding", "identity");
                int code = c.getResponseCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String loc = c.getHeaderField("Location");
                    c.disconnect();
                    if (loc == null) throw new Exception("redirect");
                    if (loc.startsWith("/")) loc = u.getProtocol() + "://" + u.getHost() + loc;
                    u = new URL(loc);
                    continue;
                }
                if (code != 200 && code != 206) throw new Exception("http " + code);
                long cl = c.getContentLength();
                if (cl > 0) { declared = cl; if (total <= 0) total = cl; }
                break;
            }
            if (c == null) throw new Exception("conn");
            in = c.getInputStream();
            fo = new FileOutputStream(out);
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) {
                fo.write(buf, 0, n);
                got += n;
                long now = System.currentTimeMillis();
                long el = now - t0;
                /* 线路太慢（前 4.5 秒均值 < 20 KB/s 且剩余充足）→ 放弃换下一条 */
                if (canDrop && el > 4500 && got / Math.max(1, el) < 20000L && (total <= 0 || got < total * 3 / 4)) {
                    throw new Exception("too slow");
                }
                if (now - lastEmit > 180) {
                    lastEmit = now;
                    long pct = total > 0 ? Math.min(99, got * 100 / total) : 0;
                    emitProgress(pct, got, total);
                }
                if (got > 130L * 1024 * 1024) throw new Exception("too large");
            }
            fo.flush();
            if (declared > 0 && got != declared) throw new Exception("incomplete");
            return got;
        } finally {
            try { if (fo != null) fo.close(); } catch (Exception e) { }
            try { if (in != null) in.close(); } catch (Exception e) { }
            if (c != null) try { c.disconnect(); } catch (Exception e) { }
        }
    }

    private void emitProgress(long pct, long got, long total) {
        try {
            JSONObject o = new JSONObject();
            o.put("pct", pct);
            o.put("got", got);
            o.put("total", total);
            emit("__onUpdateProgress", o.toString());
        } catch (Throwable ignore) { }
    }

    private void install(final File apk) {
        if (Build.VERSION.SDK_INT >= 26) {
            boolean can = true;
            try { can = act.getPackageManager().canRequestPackageInstalls(); } catch (Throwable ignore) { }
            if (!can) {
                emit("__onUpdateInfo", errJson("请在系统设置里允许「安装未知应用」后再点更新"));
                try {
                    Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName()));
                    s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    act.startActivity(s);
                } catch (Throwable ignore) { }
                return;
            }
        }
        final Uri uri = Uri.parse("content://" + act.getPackageName() + ".updater/update.apk");
        ui.post(new Runnable() {
            @Override
            public void run() {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    act.startActivity(i);
                    emit("__onUpdateInstalled", "{\"launched\":true}");
                } catch (Throwable t) {
                    emit("__onUpdateInfo", errJson("无法打开安装器"));
                }
            }
        });
    }

    private static String errJson(String msg) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("msg", msg);
            return o.toString();
        } catch (Throwable t) { return "{\"ok\":false,\"msg\":\"error\"}"; }
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new java.io.FileInputStream(f);
        try {
            byte[] b = new byte[65536];
            int n;
            while ((n = in.read(b)) > 0) md.update(b, 0, n);
        } finally { in.close(); }
        byte[] d = md.digest();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < d.length; i++) sb.append(String.format(Locale.US, "%02x", d[i] & 0xff));
        return sb.toString();
    }

    private void emit(final String fn, final String json) {
        ui.post(new Runnable() {
            @Override
            public void run() {
                WebView w = web;
                if (w == null) return;
                try {
                    w.evaluateJavascript("window." + fn + " && window." + fn + "(" + JSONObject.quote(json) + ")", null);
                } catch (Throwable ignore) { }
            }
        });
    }
}
