#!/usr/bin/env python3
# XTREME 构建脚本 v3.10.2（build32）：拆分构建 + 单文件构建
#   默认输出（拆分版，给 GitHub Pages / 安卓壳内置 127.0.0.1 服务器 / PWA 用）：
#     dist/web/index.html            ~10 KB（HTML + 外链 css/js/manifest/sw 注册）
#     dist/web/app/styles.css        ~34 KB
#     dist/web/app/three.min.js      ~594 KB
#     dist/web/app/game.js           ~513 KB（各 src/*.js 拼接）
#     dist/web/app/tex/*.webp        （贴图：WebP 压缩，二进制独立文件，不再塞 base64）
#     dist/web/app/icons/*.png       （PWA 图标 192/512）
#     dist/web/manifest.webmanifest / dist/web/sw.js（离线缓存 Service Worker）
#   另输出单文件版（file:// 直接双击 / 旧测试兼容；贴图仍 base64 内联）：
#     dist/index.html                 ~8.75 MB（TEXSRC 指向 base64 data URL）
import os, re, sys, base64
from PIL import Image

root = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(root, 'src')
dist = os.path.join(root, 'dist')
web = os.path.join(dist, 'web')            # 拆分版网页（Pages / 安卓 localhost 服务 / PWA）
app = os.path.join(web, 'app')
os.makedirs(os.path.join(app, 'tex'), exist_ok=True)
os.makedirs(os.path.join(app, 'icons'), exist_ok=True)
# 清理上一轮遗留的旧拆分位置（dist/app、dist/sw.js 等）
import shutil
for _old in (os.path.join(dist, 'app'), os.path.join(dist, 'sw.js'), os.path.join(dist, 'manifest.webmanifest'), os.path.join(web, 'xtreme-single.html')):
    if os.path.isdir(_old): shutil.rmtree(_old)
    elif os.path.exists(_old): os.remove(_old)

# ---- 版本号来自安卓清单（保持单一来源） ----
mf = open(os.path.join(root, 'apk', 'AndroidManifest.xml'), encoding='utf-8').read()
VERNAME = re.search(r'android:versionName="([^"]+)"', mf).group(1)
VERCODE = re.search(r'android:versionCode="([^"]+)"', mf).group(1)
VER = 'v%s-b%s' % (VERNAME, VERCODE)

tpl = open(os.path.join(src, 'index.template.html'), encoding='utf-8').read()
three = open(os.path.join(root, 'vendor', 'three.min.js'), encoding='utf-8').read()

# ---- 贴图清单 ----
TEX = [('snow', 'snow.jpg'), ('rock', 'rock.jpg'), ('cliff', 'cliff.jpg'), ('wood', 'wood.jpg'), ('pine', 'pine.png'), ('grass', 'grass.jpg')]

def to_webp(name, fn):
    srcp = os.path.join(src, 'tex', fn)
    dstp = os.path.join(app, 'tex', name + '.webp')
    if os.path.exists(dstp) and os.path.getmtime(dstp) >= os.path.getmtime(srcp):
        return os.path.getsize(dstp)
    im = Image.open(srcp)
    if name == 'pine':
        im = im.convert('RGBA')
        im.save(dstp, 'WEBP', quality=88, method=6, alpha_quality=95)
    else:
        im = im.convert('RGB')
        im.save(dstp, 'WEBP', quality=82, method=6)
    return os.path.getsize(dstp)

tex_bytes = {}
for _n, _f in TEX:
    tex_bytes[_n] = to_webp(_n, _f)

# ---- 图标（PWA 用，从 apk/icon_master.png 缩放） ----
icon_master = os.path.join(root, 'apk', 'icon_master.png')
if os.path.exists(icon_master):
    itsrc = Image.open(icon_master)
    for sz in (192, 512):
        ip = os.path.join(app, 'icons', 'icon-%d.png' % sz)
        if not os.path.exists(ip) or os.path.getmtime(ip) < os.path.getmtime(icon_master):
            itsrc.resize((sz, sz), Image.LANCZOS).save(ip, 'PNG', optimize=True)

# ---- 拼游戏代码 ----
parts = []
for f in ['00_boot.js', '05_post.js', '05f_framegen.js', '08_tex.js', '10_world.js', '20_rider.js', '25_physics.js', '35_sports.js', '05h_freefly.js', '05l_biomes.js', '05i_onfoot.js', '05m_hunt.js', '05n_survival.js', '05o_fishing.js', '05p_goals.js', '05q_armtune.js', '05r_save.js', '05j_skydive.js', '05k_mp.js', '05s_update.js', '30_hud.js', '40_main.js']:
    p = os.path.join(src, f)
    if f == '25_physics.js' and not os.path.exists(p):
        continue
    parts.append(open(p, encoding='utf-8').read())
parts.insert(1, open(os.path.join(src, '07_assets.js'), encoding='utf-8').read())

decl_split = 'const TEXSRC = {\n' + ',\n'.join("  %s: 'app/tex/%s.webp'" % (n, n) for n, _ in TEX) + '\n};'
decl_single_lines = ['const TEXSRC = {']
raw = 0
for n, fn in TEX:
    b = open(os.path.join(src, 'tex', fn), 'rb').read(); raw += len(b)
    mime = 'image/png' if fn.endswith('.png') else 'image/jpeg'
    decl_single_lines.append("  %s: 'data:%s;base64,%s'," % (n, mime, base64.b64encode(b).decode('ascii')))
decl_single_lines.append('};')
decl_single = '\n'.join(decl_single_lines)

game_split = '\n;\n'.join(parts[:1] + [decl_split] + parts[1:])
game_single = '\n;\n'.join(parts[:1] + [decl_single] + parts[1:])
# v3.8：把构建版本号注入自带更新模块
game_split = game_split.replace('__APP_VER_NAME__', VERNAME).replace('__APP_VER_CODE__', VERCODE)
game_single = game_single.replace('__APP_VER_NAME__', VERNAME).replace('__APP_VER_CODE__', VERCODE)
# v3.8：把最新的更新清单同步进站点目录（仓库根 update/latest.json → dist/web/update/latest.json）
_latest = os.path.join(root, 'update', 'latest.json')
os.makedirs(os.path.join(web, 'update'), exist_ok=True)
if os.path.exists(_latest):
    shutil.copyfile(_latest, os.path.join(web, 'update', 'latest.json'))

# ---- 拆分 HTML：抽 CSS、换成外链脚本 ----
m = re.search(r'<style>\n?(.*?)\n?</style>', tpl, re.S)
assert m, 'template <style> not found'
css = m.group(1)
head_extra = '<link rel="stylesheet" href="app/styles.css">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="app/icons/icon-192.png">'
split_html = tpl[:m.start()] + head_extra + tpl[m.end():]
assert '<script>/*__THREE__*/</script>' in split_html and '<script>/*__GAME__*/</script>' in split_html
sw_reg = ("<script>if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){"
          "addEventListener('load',function(){setTimeout(function(){navigator.serviceWorker.register('sw.js').catch(function(){});},900);});}</script>")
split_html = split_html.replace('<script>/*__THREE__*/</script>', '<script src="app/three.min.js"></script>')
split_html = split_html.replace('<script>/*__GAME__*/</script>', '<script src="app/game.js"></script>\n' + sw_reg)

# ---- 单文件 HTML（内联 CSS / three / 游戏 / base64 贴图）----
single_html = tpl.replace('/*__THREE__*/', three).replace('/*__GAME__*/', game_single)

# ---- 写文件 ----
open(os.path.join(app, 'styles.css'), 'w', encoding='utf-8').write(css)
open(os.path.join(app, 'three.min.js'), 'w', encoding='utf-8').write(three)
open(os.path.join(app, 'game.js'), 'w', encoding='utf-8').write(game_split)
open(os.path.join(web, 'index.html'), 'w', encoding='utf-8').write(split_html)
open(os.path.join(dist, 'index.html'), 'w', encoding='utf-8').write(single_html)

manifest = '''{
  "name": "极限运动模拟器 XTREME",
  "short_name": "XTREME",
  "start_url": "./index.html",
  "scope": "./",
  "display": "fullscreen",
  "orientation": "landscape",
  "background_color": "#0b1220",
  "theme_color": "#0b1220",
  "icons": [
    { "src": "app/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "app/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable" }
  ]
}
'''
open(os.path.join(web, 'manifest.webmanifest'), 'w', encoding='utf-8').write(manifest)

CORE = ['./', './index.html', './manifest.webmanifest', './app/styles.css', './app/three.min.js', './app/game.js',
        './app/icons/icon-192.png', './app/icons/icon-512.png'] + ['./app/tex/%s.webp' % n for n, _ in TEX]
sw = '''/* XTREME Service Worker — 离线缓存（构建时自动生成，版本随构建号） */
const VER = '%s';
const CACHE = 'xtreme-' + VER;
const CORE = %s;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf('xtreme-') === 0 && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) return;
  if (req.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('index.html')) {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', cp)); return r; }).catch(() => caches.match('./index.html')));
    return;
  }
  if (u.pathname.indexOf('/app/tex/') >= 0 || u.pathname.indexOf('/app/icons/') >= 0) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(resp => { if (resp.ok) { const cp = resp.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return resp; })));
    return;
  }
  if (u.pathname.endsWith('/app/game.js') || u.pathname.endsWith('/app/three.min.js') || u.pathname.endsWith('/app/styles.css')) {
    e.respondWith(caches.match(req).then(cached => {
      const net = fetch(req).then(resp => { if (resp.ok) { const cp = resp.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return resp; }).catch(() => cached);
      return cached || net;
    }));
  }
});
''' % (VER, '[' + ', '.join("'%s'" % c for c in CORE) + ']')
open(os.path.join(web, 'sw.js'), 'w', encoding='utf-8').write(sw)

# 旧产物清理（v3.5 及之前的 06_embed.js 不再使用）
old_embed = os.path.join(src, '06_embed.js')
if os.path.exists(old_embed):
    os.remove(old_embed)

def kb(n): return round(n / 1024)
idx_sz = os.path.getsize(os.path.join(web, 'index.html'))
js_sz = os.path.getsize(os.path.join(app, 'game.js'))
three_sz = os.path.getsize(os.path.join(app, 'three.min.js'))
css_sz = os.path.getsize(os.path.join(app, 'styles.css'))
tex_sz = sum(tex_bytes.values())
sing_sz = os.path.getsize(os.path.join(dist, 'index.html'))
print('version:', VER)
print('split  : index.html %d KB · game.js %d KB · three %d KB · css %d KB · tex(webp) %d KB (raw %d KB) · 首屏 HTML+JS+CSS %d KB'
      % (kb(idx_sz), kb(js_sz), kb(three_sz), kb(css_sz), kb(tex_sz), kb(raw), kb(idx_sz + js_sz + three_sz + css_sz)))
print('single : dist/index.html %d KB（iOS / 直接发文件用）' % kb(sing_sz))
print('built', os.path.join(web, 'index.html'), '+', os.path.join(dist, 'index.html'))
