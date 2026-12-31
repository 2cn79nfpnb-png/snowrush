package com.snowrush.game;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;

/**
 * v3.8.2 build28：安卓端内置联机房间服务器（手机直接当服务器，别人用手机的 IP 连进来）。
 *
 * 和电脑上的 server/room-server.mjs 同一套协议：ws://<手机IP>:8787/ws?room=房码&name=昵称
 *   - 纯 java.net 实现（零第三方依赖、不用 org.json），同一份代码既能在 APK 里跑，也能在 JVM 上跑单元测试
 *   - 监听 "::"（IPv6 + IPv4 双栈，Android/Linux 默认），失败时退回 IPv4
 *   - 沿用 mjs 版的加固：单帧 ≤16KB、令牌桶限速、字段白名单 + 数值钳制、同 IP 入房限流、人数上限、心跳 Ping
 *   - 另带 GET /health、GET /rooms、GET / 简易 HTTP 查询（给浏览器/测试看状态）
 */
public class RoomServer {
    public static final int DEFAULT_PORT = 8787;
    static final int MAX_ROOM = 16, HB_MS = 15000, DEAD_MS = 45000, JOIN_PER_MIN = 40, MSG_PER_SEC = 80, MAX_FRAME = 16384, MAX_CONN = 256, S_MAX = 640;
    static final String GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

    private final Object lock = new Object();
    private final LinkedHashMap<String, LinkedHashMap<String, Client>> rooms = new LinkedHashMap<String, LinkedHashMap<String, Client>>();
    private final LinkedHashMap<String, long[]> ipHits = new LinkedHashMap<String, long[]>(); // ip -> {t0, n}
    private final List<ServerSocket> sockets = new ArrayList<ServerSocket>();
    private volatile int conns = 0;
    private final long t0 = System.currentTimeMillis();
    private int seq = 0;
    private volatile boolean running = false;
    private int port = DEFAULT_PORT;
    private final boolean verbose;

    public RoomServer() { this(false); }
    public RoomServer(boolean verbose) { this.verbose = verbose; }

    public boolean isRunning() { return running; }
    public int port() { return port; }

    private void log(String s) { if (verbose) System.out.println(s); }

    /** 启动服务器，返回实际端口；已在运行则直接返回当前端口 */
    public synchronized int start(int wantPort) throws IOException {
        if (running) return port;
        int p = wantPort > 0 ? wantPort : DEFAULT_PORT;
        ServerSocket v6 = null;
        try {
            v6 = new ServerSocket();
            v6.setReuseAddress(true);
            v6.bind(new InetSocketAddress(InetAddress.getByName("::"), p), 64);
        } catch (IOException e) {
            try { if (v6 != null) v6.close(); } catch (Exception ig) { }
            v6 = null;
        }
        List<ServerSocket> list = new ArrayList<ServerSocket>();
        if (v6 != null) {
            list.add(v6);
            // 探测 :: 是否双栈（能连 127.0.0.1 就说明 IPv4 也被接住了）；不能就再补一个 IPv4 监听
            if (!probe("127.0.0.1", v6.getLocalPort())) {
                try {
                    ServerSocket v4 = new ServerSocket();
                    v4.setReuseAddress(true);
                    v4.bind(new InetSocketAddress(InetAddress.getByName("0.0.0.0"), v6.getLocalPort()), 64);
                    list.add(v4);
                } catch (IOException e) { /* 端口已被 :: 占用（说明其实是双栈但探测被拦），忽略 */ }
            }
        } else {
            ServerSocket v4 = new ServerSocket();
            v4.setReuseAddress(true);
            v4.bind(new InetSocketAddress(InetAddress.getByName("0.0.0.0"), p), 64);
            list.add(v4);
        }
        sockets.clear();
        sockets.addAll(list);
        port = list.get(0).getLocalPort();
        running = true;
        for (final ServerSocket ss : list) {
            Thread t = new Thread(new Runnable() {
                @Override public void run() { acceptLoop(ss); }
            }, "xtreme-room-accept");
            t.setDaemon(true);
            t.start();
        }
        log("RoomServer started on port " + port);
        return port;
    }

    private static boolean probe(String host, int p) {
        Socket s = null;
        try {
            s = new Socket();
            s.connect(new InetSocketAddress(host, p), 600);
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            try { if (s != null) s.close(); } catch (Exception ig) { }
        }
    }

    public synchronized void stop() {
        running = false;
        for (ServerSocket ss : sockets) { try { ss.close(); } catch (Exception e) { } }
        sockets.clear();
        synchronized (lock) {
            for (LinkedHashMap<String, Client> rm : rooms.values()) for (Client c : rm.values()) killConn(c);
            rooms.clear();
        }
    }

    private void acceptLoop(ServerSocket ss) {
        while (running) {
            Socket s;
            try { s = ss.accept(); } catch (IOException e) { if (!running || ss.isClosed()) break; continue; }
            if (conns >= MAX_CONN) { closeQuietly(s); continue; }
            try {
                Thread t = new Thread(new ConnHandler(s), "xtreme-room-conn");
                t.setDaemon(true);
                t.start();
            } catch (Throwable t) { closeQuietly(s); }
        }
    }

    static void closeQuietly(Socket s) { try { if (s != null) s.close(); } catch (Exception e) { } }

    /* ============================ 数据模型 ============================ */
    static final class Client {
        Socket sock; OutputStream out; InputStream in;
        String id, name = "玩家", room = "", ip = "";
        volatile boolean alive = true;
        long lastSeen, lastRefill;
        double tokens = MSG_PER_SEC * 2;
        int dropped = 0;
    }

    private String nid() {
        String s;
        synchronized (this) { s = Integer.toString(seq++, 36); }
        return "p" + Long.toString(System.currentTimeMillis() % 10000000L, 36) + s;
    }

    /* ============================ WebSocket 帧 ============================ */
    static byte[] wsFrame(int op, byte[] payload) {
        int len = payload.length;
        ByteArrayOutputStream b = new ByteArrayOutputStream(len + 10);
        b.write(0x80 | op);
        if (len < 126) b.write(len);
        else if (len < 65536) { b.write(126); b.write((len >> 8) & 0xff); b.write(len & 0xff); }
        else {
            b.write(127);
            for (int i = 7; i >= 0; i--) b.write((int) ((((long) len) >>> (8 * i)) & 0xff));
        }
        b.write(payload, 0, len);
        return b.toByteArray();
    }

    void sendBytes(Client c, byte[] frame) {
        if (c == null || !c.alive) return;
        synchronized (c) {
            try { c.out.write(frame); c.out.flush(); } catch (Exception e) { c.alive = false; }
        }
    }
    void sendStr(Client c, String s) {
        if (c == null || !c.alive) return;
        try { sendBytes(c, wsFrame(0x1, s.getBytes("UTF-8"))); } catch (Exception e) { }
    }

    void killConn(Client c) {
        if (c == null) return;
        c.alive = false;
        closeQuietly(c.sock);
    }

    /* ============================ JSON 小工具（手写，零依赖） ============================ */
    static String esc(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder(s.length() + 8);
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '"') b.append("\\\"");
            else if (ch == '\\') b.append("\\\\");
            else if (ch == '\n') b.append("\\n");
            else if (ch == '\r') b.append("\\r");
            else if (ch == '\t') b.append("\\t");
            else if (ch < 0x20) b.append("\\u").append(String.format(Locale.US, "%04x", (int) ch));
            else b.append(ch);
        }
        return b.toString();
    }

    static String fmt(double v, int dec) { return String.format(Locale.US, "%." + dec + "f", v); }

    /** 取 JSON 顶层字段的原始值文本（字符串字段返回已反转义的文本；数字返回原样文本；没有返回 null） */
    static String jField(String js, String key) {
        if (js == null) return null;
        String pat = "\"" + key + "\"";
        int from = 0;
        while (true) {
            int k = js.indexOf(pat, from);
            if (k < 0) return null;
            from = k + pat.length();
            int i = from;
            while (i < js.length() && (js.charAt(i) == ' ' || js.charAt(i) == '\t')) i++;
            if (i >= js.length() || js.charAt(i) != ':') continue;
            i++;
            while (i < js.length() && (js.charAt(i) == ' ' || js.charAt(i) == '\t')) i++;
            if (i >= js.length()) return null;
            char c0 = js.charAt(i);
            if (c0 == '"') {
                StringBuilder b = new StringBuilder();
                i++;
                while (i < js.length()) {
                    char ch = js.charAt(i);
                    if (ch == '\\' && i + 1 < js.length()) {
                        char nx = js.charAt(i + 1);
                        if (nx == 'n') b.append('\n');
                        else if (nx == 'r') b.append('\r');
                        else if (nx == 't') b.append('\t');
                        else if (nx == 'u' && i + 5 < js.length()) {
                            try { b.append((char) Integer.parseInt(js.substring(i + 2, i + 6), 16)); i += 4; } catch (Exception e) { }
                        } else b.append(nx);
                        i += 2;
                        continue;
                    }
                    if (ch == '"') break;
                    b.append(ch);
                    i++;
                }
                return b.toString();
            }
            int j = i;
            while (j < js.length() && ",}] \t\r\n".indexOf(js.charAt(j)) < 0) j++;
            return js.substring(i, j);
        }
    }

    static double jNum(String js, String key, double def) {
        String raw = jField(js, key);
        if (raw == null) return def;
        try {
            double v = Double.parseDouble(raw);
            return Double.isNaN(v) || Double.isInfinite(v) ? def : v;
        } catch (Exception e) { return def; }
    }

    static double clamp(double v, double lo, double hi, double def) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return def;
        return Math.min(hi, Math.max(lo, v));
    }

    static String cleanToken(String v, int maxLen) {
        if (v == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < v.length() && b.length() < maxLen; i++) {
            char c = v.charAt(i);
            if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' || c == '-') b.append(c);
        }
        return b.toString();
    }

    static String cleanName(String v) {
        if (v == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < v.length(); i++) {
            char c = v.charAt(i);
            if (c < 0x20 || c == 0x7f) continue;
            if (c == '<' || c == '>' || c == '&' || c == '"' || c == '\'' || c == '`' || c == '\\') continue;
            b.append(c);
        }
        String s = b.toString().trim();
        if (s.length() > 12) s = s.substring(0, 12);
        return s;
    }

    /* ============================ 业务：入房 / 广播 / 离开 ============================ */
    private boolean joinAllowed(String ip) {
        long now = System.currentTimeMillis();
        synchronized (lock) {
            long[] h = ipHits.get(ip);
            if (h == null || now - h[0] > 60000) { h = new long[]{now, 0}; ipHits.put(ip, h); }
            h[1]++;
            if (ipHits.size() > 800) {
                List<String> dead = new ArrayList<String>();
                for (java.util.Map.Entry<String, long[]> e : ipHits.entrySet()) if (now - e.getValue()[0] > 120000) dead.add(e.getKey());
                for (String k : dead) ipHits.remove(k);
            }
            return h[1] <= JOIN_PER_MIN;
        }
    }

    private void leaveRoom(Client c) {
        if (c.room.length() == 0) return;
        LinkedHashMap<String, Client> rm;
        synchronized (lock) { rm = rooms.get(c.room); }
        if (rm == null) { c.room = ""; return; }
        String out;
        List<Client> rest;
        synchronized (lock) {
            rm.remove(c.id);
            out = "{\"t\":\"leave\",\"id\":\"" + esc(c.id) + "\"}";
            rest = new ArrayList<Client>(rm.values());
            if (rm.isEmpty()) rooms.remove(c.room);
        }
        for (Client o : rest) sendStr(o, out);
        log("[房间 " + c.room + "] " + c.name + " 离开 · 剩 " + rest.size() + " 人");
        c.room = "";
    }

    private void onText(Client c, String txt) {
        long now = System.currentTimeMillis();
        double refill = ((now - c.lastRefill) / 1000.0) * MSG_PER_SEC;
        c.tokens = Math.min(MSG_PER_SEC * 2, c.tokens + Math.max(0, refill));
        c.lastRefill = now;
        if (c.tokens < 1) {
            c.dropped++;
            if (c.dropped > MSG_PER_SEC * 10) killConn(c);
            return;
        }
        c.tokens--;
        if (txt.length() > MAX_FRAME) return;
        String t = jField(txt, "t");
        if ("s".equals(t)) {
            LinkedHashMap<String, Client> rm;
            synchronized (lock) { rm = rooms.get(c.room); }
            if (rm == null) return;
            String mMap = cleanToken(jField(txt, "m"), 10); if (mMap.length() == 0) mMap = "snow";
            String mSp = cleanToken(jField(txt, "sp"), 12); if (mSp.length() == 0) mSp = "snow";
            String rd = cleanToken(jField(txt, "rd"), 16);
            int fs = (int) clamp(jNum(txt, "fs", 0), 0, 9, 0);
            String out = "{\"t\":\"s\",\"id\":\"" + esc(c.id) + "\",\"m\":\"" + mMap + "\",\"sp\":\"" + mSp + "\",\"fs\":" + fs
                    + ",\"x\":" + fmt(clamp(jNum(txt, "x", 0), -6000, 6000, 0), 2)
                    + ",\"y\":" + fmt(clamp(jNum(txt, "y", 0), -200, 3000, 0), 2)
                    + ",\"z\":" + fmt(clamp(jNum(txt, "z", 0), -6000, 6000, 0), 2)
                    + ",\"yaw\":" + fmt(clamp(jNum(txt, "yaw", 0), -10, 10, 0), 3)
                    + ",\"rd\":\"" + rd + "\",\"spd\":" + fmt(clamp(jNum(txt, "spd", 0), 0, 200, 0), 1) + "}";
            if (out.length() > S_MAX) return;
            List<Client> targets = new ArrayList<Client>();
            synchronized (lock) { for (Client o : rm.values()) if (o != c) targets.add(o); }
            for (Client o : targets) sendStr(o, out);
        } else if ("ping".equals(t)) {
            sendStr(c, "{\"t\":\"pong\",\"ts\":" + System.currentTimeMillis() + "}");
        }
    }

    /* ============================ 单连接处理 ============================ */
    final class ConnHandler implements Runnable {
        final Socket sock;
        ConnHandler(Socket s) { sock = s; }

        @Override public void run() {
            Client c = null;
            boolean counted = false;
            try {
                sock.setTcpNoDelay(true);
                sock.setSoTimeout(8000);
                InputStream rawIn = new BufferedInputStream(sock.getInputStream(), 8192);
                OutputStream out = sock.getOutputStream();
                String head = readHead(rawIn);
                if (head == null) { closeQuietly(sock); return; }
                String firstLine = head;
                int nl = head.indexOf("\r\n");
                if (nl >= 0) firstLine = head.substring(0, nl);
                String[] sp = firstLine.split(" ");
                if (sp.length < 2) { http(out, "400 Bad Request", "text/plain", "bad request"); return; }
                String target = sp[1];
                String path = target, query = "";
                int qi = target.indexOf('?');
                if (qi >= 0) { path = target.substring(0, qi); query = target.substring(qi + 1); }
                String key = headerVal(head, "sec-websocket-key");

                if (!path.equals("/ws")) {
                    if (path.equals("/health")) {
                        int rc, cc;
                        synchronized (lock) { rc = rooms.size(); }
                        cc = conns;
                        http(out, "200 OK", "application/json; charset=utf-8",
                                "{\"ok\":true,\"host\":\"android\",\"rooms\":" + rc + ",\"conns\":" + cc + ",\"uptimeS\":" + ((System.currentTimeMillis() - t0) / 1000)
                                        + ",\"limits\":{\"maxRoom\":" + MAX_ROOM + ",\"joinPerMin\":" + JOIN_PER_MIN + ",\"msgPerSec\":" + MSG_PER_SEC + ",\"maxFrame\":" + MAX_FRAME + "}}");
                    } else if (path.equals("/") || path.equals("/rooms")) {
                        StringBuilder sb = new StringBuilder();
                        sb.append("{\"ok\":true,\"name\":\"XTREME room server (android)\",\"version\":\"v3.8.2-b28\",\"port\":").append(port).append(",\"rooms\":[");
                        synchronized (lock) {
                            boolean first = true;
                            for (java.util.Map.Entry<String, LinkedHashMap<String, Client>> e : rooms.entrySet()) {
                                if (!first) sb.append(",");
                                first = false;
                                LinkedHashMap<String, Client> rm = e.getValue();
                                sb.append("{\"code\":\"").append(esc(e.getKey())).append("\",\"players\":").append(rm.size()).append(",\"names\":[");
                                boolean f2 = true;
                                for (Client o : rm.values()) { if (!f2) sb.append(","); f2 = false; sb.append("\"").append(esc(o.name)).append("\""); }
                                sb.append("]}");
                            }
                        }
                        sb.append("]}");
                        http(out, "200 OK", "application/json; charset=utf-8", sb.toString());
                    } else {
                        http(out, "404 Not Found", "text/plain; charset=utf-8", "XTREME room server · WebSocket: /ws?room=CODE&name=NAME");
                    }
                    return;
                }
                if (key == null || key.length() == 0) { http(out, "400 Bad Request", "text/plain", "missing key"); return; }
                String ip = "unknown";
                try { ip = sock.getInetAddress().getHostAddress(); } catch (Exception e) { }
                if (conns >= MAX_CONN) { http(out, "503 Service Unavailable", "text/plain", "too many"); return; }
                if (!joinAllowed(ip)) { http(out, "429 Too Many Requests", "text/plain", "slow down"); return; }

                String room = cleanToken(up(percentDecode(param(query, "room"))), 8);
                if (room.length() == 0) room = "ROOM";
                String name = cleanName(percentDecode(param(query, "name")));
                if (name.length() == 0) name = "玩家";

                String accept = b64(sha1(key + GUID));
                out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n").getBytes("UTF-8"));
                out.flush();

                c = new Client();
                c.sock = sock; c.out = out; c.in = rawIn; c.id = nid(); c.name = name; c.ip = ip;
                c.lastSeen = System.currentTimeMillis(); c.lastRefill = c.lastSeen;

                LinkedHashMap<String, Client> rm;
                synchronized (lock) {
                    rm = rooms.get(room);
                    if (rm != null && rm.size() >= MAX_ROOM) {
                        sendStr(c, "{\"t\":\"err\",\"msg\":\"房间 " + esc(room) + " 已满（上限 " + MAX_ROOM + " 人）\"}");
                        return;
                    }
                    if (rm == null) { rm = new LinkedHashMap<String, Client>(); rooms.put(room, rm); }
                    StringBuilder peers = new StringBuilder();
                    boolean f = true;
                    for (Client o : rm.values()) { if (!f) peers.append(","); f = false; peers.append("{\"id\":\"").append(esc(o.id)).append("\",\"name\":\"").append(esc(o.name)).append("\"}"); }
                    c.room = room;
                    rm.put(c.id, c);
                    conns++;
                    counted = true;
                    sendStr(c, "{\"t\":\"welcome\",\"id\":\"" + esc(c.id) + "\",\"room\":\"" + esc(room) + "\",\"peers\":[" + peers + "]}");
                    String j = "{\"t\":\"join\",\"id\":\"" + esc(c.id) + "\",\"name\":\"" + esc(name) + "\"}";
                    for (Client o : rm.values()) if (o != c) sendStr(o, j);
                    log("[房间 " + room + "] " + name + " 加入 · 当前 " + rm.size() + " 人");
                }

                sock.setSoTimeout(4000);
                while (c.alive && running) {
                    int b0;
                    try { b0 = c.in.read(); } catch (SocketTimeoutException te) {
                        long now = System.currentTimeMillis();
                        if (now - c.lastSeen > DEAD_MS) break;
                        sendBytes(c, wsFrame(0x9, "hb".getBytes("UTF-8")));
                        continue;
                    }
                    if (b0 < 0) break;
                    int b1 = c.in.read();
                    if (b1 < 0) break;
                    c.lastSeen = System.currentTimeMillis();
                    int op = b0 & 0x0f;
                    boolean masked = (b1 & 0x80) != 0;
                    long len = b1 & 0x7f;
                    if (len == 126) { len = ((long) readByte(c.in) << 8) | readByte(c.in); }
                    else if (len == 127) { len = 0; for (int i = 0; i < 8; i++) len = (len << 8) | readByte(c.in); }
                    if (len < 0 || len > MAX_FRAME) break;
                    byte[] mask = null;
                    if (masked) { mask = new byte[4]; readFully(c.in, mask, 0, 4); }
                    byte[] payload = new byte[(int) len];
                    readFully(c.in, payload, 0, (int) len);
                    if (mask != null) for (int i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
                    c.lastSeen = System.currentTimeMillis();
                    if (op == 0x8) break;
                    if (op == 0x9) { sendBytes(c, wsFrame(0xA, payload)); continue; }
                    if (op == 0xA) continue;
                    if (op == 0x1) onText(c, new String(payload, "UTF-8"));
                }
            } catch (Throwable t) {
                // 连接异常：直接清理
            } finally {
                if (c != null) {
                    c.alive = false;
                    if (counted) { synchronized (lock) { conns = Math.max(0, conns - 1); } }
                    leaveRoom(c);
                }
                closeQuietly(sock);
            }
        }
    }

    /* ============================ 协议小工具 ============================ */
    static int readByte(InputStream in) throws IOException {
        int b = in.read();
        if (b < 0) throw new IOException("eof");
        return b;
    }
    static void readFully(InputStream in, byte[] buf, int off, int len) throws IOException {
        int got = 0;
        while (got < len) {
            int n = in.read(buf, off + got, len - got);
            if (n < 0) throw new IOException("eof");
            got += n;
        }
    }
    static String readHead(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int m = 0;   // 连续匹配 "\r\n\r\n" 的进度
        while (b.size() < 8192) {
            int ch = in.read();
            if (ch < 0) return b.size() > 0 ? new String(b.toByteArray(), "UTF-8") : null;
            b.write(ch);
            if (ch == '\r') m = (m == 2) ? 3 : 1;
            else if (ch == '\n') m = (m == 1) ? 2 : (m == 3 ? 4 : 0);
            else m = 0;
            if (m == 4) break;
        }
        return new String(b.toByteArray(), "UTF-8");
    }
    static String headerVal(String head, String nameLower) {
        String[] lines = head.split("\r\n");
        for (int i = 1; i < lines.length; i++) {
            int c = lines[i].indexOf(':');
            if (c <= 0) continue;
            if (lines[i].substring(0, c).trim().toLowerCase(Locale.US).equals(nameLower)) return lines[i].substring(c + 1).trim();
        }
        return null;
    }
    static String param(String query, String key) {
        if (query == null || query.length() == 0) return "";
        String[] parts = query.split("&");
        for (String p : parts) {
            int e = p.indexOf('=');
            String k = e >= 0 ? p.substring(0, e) : p;
            if (k.equals(key)) return e >= 0 ? p.substring(e + 1) : "";
        }
        return "";
    }
    static String percentDecode(String s) {
        if (s == null) return "";
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '%' && i + 2 < s.length()) {
                try { b.write(Integer.parseInt(s.substring(i + 1, i + 3), 16)); i += 2; continue; } catch (Exception e) { }
            }
            if (ch == '+') b.write(' ');
            else { byte[] u = String.valueOf(ch).getBytes(); b.write(u, 0, u.length); }
        }
        try { return new String(b.toByteArray(), "UTF-8"); } catch (Exception e) { return s; }
    }
    static String up(String s) { return s == null ? "" : s.toUpperCase(Locale.US); }

    static String b64(byte[] data) {
        final String TAB = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder sb = new StringBuilder((data.length + 2) / 3 * 4);
        for (int i = 0; i < data.length; i += 3) {
            int n = (data[i] & 0xff) << 16;
            if (i + 1 < data.length) n |= (data[i + 1] & 0xff) << 8;
            if (i + 2 < data.length) n |= data[i + 2] & 0xff;
            sb.append(TAB.charAt((n >> 18) & 63)).append(TAB.charAt((n >> 12) & 63));
            sb.append(i + 1 < data.length ? TAB.charAt((n >> 6) & 63) : '=');
            sb.append(i + 2 < data.length ? TAB.charAt(n & 63) : '=');
        }
        return sb.toString();
    }
    static byte[] sha1(String s) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            return md.digest(s.getBytes("UTF-8"));
        } catch (Exception e) { return new byte[20]; }
    }
    static void http(OutputStream out, String status, String type, String body) {
        try {
            byte[] b = body.getBytes("UTF-8");
            String head = "HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + b.length
                    + "\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n";
            out.write(head.getBytes("UTF-8"));
            out.write(b);
            out.flush();
        } catch (Exception e) { }
    }

    /* ============================ 本机地址枚举（给页面展示“朋友填这个”） ============================ */
    /** 返回 JSON 数组字符串：[{"iface":"wlan0","kind":"wifi","addr":"192.168.x.x","url":"ws://192.168.x.x:8787"}, ...] */
    public static String addrsJson(int port) {
        List<String[]> items = new ArrayList<String[]>();
        try {
            Enumeration<NetworkInterface> nis = NetworkInterface.getNetworkInterfaces();
            while (nis != null && nis.hasMoreElements()) {
                NetworkInterface ni = nis.nextElement();
                try { if (!ni.isUp() || ni.isLoopback()) continue; } catch (Exception e) { continue; }
                String nm = ni.getName() == null ? "" : ni.getName();
                String ln = nm.toLowerCase(Locale.US);
                boolean cell = ln.startsWith("rmnet") || ln.startsWith("ccmni") || ln.startsWith("seth") || ln.startsWith("pdp") || ln.startsWith("clat");
                boolean ap = ln.startsWith("ap") || ln.startsWith("swlan") || ln.contains("softap") || ln.startsWith("wlan1") || ln.startsWith("wlan2");
                boolean wifi = ln.startsWith("wlan0") || ln.startsWith("wifi");
                Enumeration<InetAddress> as = ni.getInetAddresses();
                while (as.hasMoreElements()) {
                    InetAddress a = as.nextElement();
                    if (a.isLoopbackAddress() || a.isMulticastAddress() || a.isAnyLocalAddress()) continue;
                    String host = a.getHostAddress();
                    if (host == null) continue;
                    int pct = host.indexOf('%');
                    if (pct >= 0) host = host.substring(0, pct);   // 去掉 zone id
                    if (a instanceof Inet4Address) {
                        if (a.isLinkLocalAddress()) continue;        // 169.254.x.x 不可用
                        String kind = ap ? "hotspot" : (cell ? "cell4" : (wifi ? "wifi" : "lan"));
                        items.add(new String[]{kind, nm, host, "ws://" + host + ":" + port});
                    } else if (a instanceof Inet6Address) {
                        if (a.isLinkLocalAddress()) continue;        // fe80:: 需要网卡作用域，别家连不了
                        String kind = cell ? "cell6" : "v6";
                        items.add(new String[]{kind, nm, host, "ws://[" + host + "]:" + port});
                    }
                }
            }
        } catch (Throwable t) { }
        Collections.sort(items, new Comparator<String[]>() {
            @Override public int compare(String[] a, String[] b) { return rank(a) - rank(b); }
            private int rank(String[] it) {
                String k = it[0], h = it[2];
                if (k.equals("wifi")) return h.startsWith("192.168.") ? 0 : 1;
                if (k.equals("hotspot")) return 2;
                if (k.equals("lan")) return 3;
                if (k.equals("v6")) return 4;
                if (k.equals("cell6")) return 5;
                return 9;
            }
        });
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < items.size(); i++) {
            String[] it = items.get(i);
            if (i > 0) sb.append(",");
            sb.append("{\"iface\":\"").append(esc(it[1])).append("\",\"kind\":\"").append(esc(it[0])).append("\",\"addr\":\"").append(esc(it[2])).append("\",\"url\":\"").append(esc(it[3])).append("\"}");
        }
        sb.append("]");
        return sb.toString();
    }

    /** 供 JVM 单测直接起服务： java -cp out com.snowrush.game.RoomServer [port] */
    public static void main(String[] args) throws Exception {
        int p = args.length > 0 ? Integer.parseInt(args[0]) : DEFAULT_PORT;
        RoomServer s = new RoomServer(true);
        s.start(p);
        System.out.println("ADDRS " + addrsJson(p));
        System.out.flush();
        Thread.sleep(Long.MAX_VALUE);
    }
}
