/* =====================================================================
 * 极限运动模拟器 XTREME — 05s 自带更新（v3.8）
 *   · 当前版本号由构建注入（APP_VERSION）
 *   · 安卓 APK：经系统桥 SnowRushNative 检查新版本 / 下载新安装包 / 调起系统安装
 *   · 网页版：读取站点 update/latest.json 对比版本号，发现新版一键刷新并更新离线缓存
 *   · 暂停菜单有「检查更新」按钮与当前版本号；启动后静默检查一次，有新版本自动提示
 * ===================================================================== */
const APP_VERSION = { name: '__APP_VER_NAME__', code: __APP_VER_CODE__ };

const UPD = {
  _st: 'idle',        // idle | checking | latest | found | downloading | installing | error
  _info: null,
  _pct: 0,
  _msg: '',
  _auto: false,
  _banner: null,
  _permitHint: '',
  _lastAuto: 0,

  native() { return !!(window.SnowRushNative && window.SnowRushNative.checkUpdate); },

  verText() { return 'v' + APP_VERSION.name + ' · build' + APP_VERSION.code; },

  init() {
    const self = this;
    const vt = document.getElementById('verTxt'); if (vt) vt.textContent = self.verText();
    const bu = document.getElementById('btnUpdate');
    if (bu) bu.addEventListener('click', () => { self.check(false); });
    self._mkBanner();
    /* 原生回调（安卓壳） */
    window.__onUpdateInfo = function (s) {
      let o = null; try { o = typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { o = null; }
      if (!o) return;
      if (o.hasUpdate !== undefined) self._onInfo(o);
      else if (o.msg && o.msg.indexOf('安装未知应用') >= 0) {
        /* 已下载完成但缺少「安装未知应用」权限：保持更新可点状态，授权回来后一键安装 */
        self._st = 'found'; self._permitHint = o.msg; self._msg = o.msg;
        self._toast('⚠ ' + o.msg, '#ffd23f'); self._render();
      } else self._fail(o.msg || '更新失败');
    };
    window.__onUpdateProgress = function (s) {
      let o = null; try { o = typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { o = null; }
      if (!o) return;
      if (o.pct !== undefined) self._pct = Math.max(0, Math.min(100, +o.pct || 0));
      self._render();
    };
    window.__onUpdateInstalled = function (s) {
      self._st = 'installing'; self._msg = '已下载完成，正在打开安装器…'; self._render();
    };
    /* 启动后静默检查一次（6 秒内不重复） */
    if (self._lastAuto === 0) {
      self._lastAuto = Date.now();
      setTimeout(() => { if (self._st === 'idle') self.check(true); }, 2600);
    }
  },

  _mkBanner() {
    if (this._banner || !document.body) return;
    const st = document.createElement('style');
    st.textContent = '#updBanner{position:fixed;left:50%;bottom:10%;transform:translateX(-50%);z-index:65;display:none;align-items:center;gap:10px;padding:8px 14px;border-radius:14px;background:rgba(8,17,34,.94);border:1px solid #5ad1ff;color:#e8f4ff;font-size:13px;font-weight:700;box-shadow:0 8px 30px rgba(0,0,0,.45);max-width:94vw;flex-wrap:wrap;justify-content:center;text-align:center}'
      + '#updBanner button{padding:6px 14px;border-radius:10px;border:1px solid #ffd23f;background:#ffd23f;color:#16233a;font-weight:900;font-size:12.5px;cursor:pointer}'
      + 'html.ink #updBanner,html.ink #updBanner *{background:#fff!important;color:#000!important;border:2px solid #000!important}';
    document.head.appendChild(st);
    const b = document.createElement('div');
    b.id = 'updBanner';
    b.innerHTML = '<span id="updBanTxt"></span><button id="updBanBtn" style="display:none"></button>';
    document.body.appendChild(b);
    this._banner = b;
    const btn = b.querySelector('#updBanBtn');
    btn.addEventListener('click', () => {
      if (this._st === 'found') this.startUpdate();
    });
  },

  _toast(msg, color) { if (window.HUD && HUD.toast) { try { HUD.toast(msg, color || '#9be6ff'); } catch (e) { } } },

  check(userAsked) {
    const self = this;
    if (self._st === 'checking' || self._st === 'downloading' || self._st === 'installing') { if (userAsked) self._toast('⏳ 正在处理中…', '#ffd23f'); return; }
    self._auto = !userAsked;
    self._st = 'checking'; self._msg = ''; self._render();
    if (self.native()) {
      try { window.SnowRushNative.checkUpdate(); } catch (e) { self._fail('系统接口不可用'); }
      return;
    }
    /* 网页版：同源读取 update/latest.json */
    if (!/^https?:$/.test(location.protocol)) {
      if (userAsked) self._toast('当前是离线单文件版，联网版才支持在线检查更新', '#ffd23f');
      self._st = 'idle'; self._render(); return;
    }
    const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = setTimeout(() => { try { if (ctl) ctl.abort(); } catch (e) { } }, 8000);
    fetch('update/latest.json?_=' + Date.now(), { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(j => {
        clearTimeout(timer);
        if (!j || !(+j.versionCode > 0)) throw new Error('bad meta');
        self._onInfo({
          ok: true,
          hasUpdate: (+j.versionCode) > APP_VERSION.code,
          current: APP_VERSION.code, currentName: APP_VERSION.name,
          versionCode: +j.versionCode, versionName: j.versionName || '', size: +j.size || 0,
          notes: j.notes || '', pageUrl: j.pageUrl || '',
        });
      })
      .catch(() => { clearTimeout(timer); self._fail('检查更新失败（网络不可用或暂无更新信息）'); });
  },

  _onInfo(o) {
    this._info = o; this._permitHint = '';
    if (!o.hasUpdate) {
      this._st = 'latest'; this._msg = '已是最新版本';
      if (!this._auto) this._toast('✅ 已是最新版本 ' + this.verText(), '#7dffb0');
      this._render(); return;
    }
    this._st = 'found';
    const vn = o.versionName ? 'v' + o.versionName : ('build ' + o.versionCode);
    this._toast('🆕 发现新版本 ' + vn + '！点下方按钮更新', '#ffd23f');
    this._render();
  },

  _fail(msg) {
    this._st = 'error'; this._msg = msg || '更新失败';
    if (!this._auto) this._toast('⚠ ' + this._msg, '#ff8f6b');
    this._render();
  },

  startUpdate() {
    if (this._st !== 'found') return;
    this._permitHint = '';
    if (this.native()) {
      this._st = 'downloading'; this._pct = 0; this._render();
      try { window.SnowRushNative.downloadUpdate(); } catch (e) { this._fail('下载接口不可用'); }
      return;
    }
    /* 网页版：刷新页面并让离线缓存拉取新版本 */
    this._st = 'installing'; this._msg = '正在刷新到新版本…'; this._render();
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(r => r.update().catch(() => null)))).catch(() => null).then(() => { try { location.reload(); } catch (e) { } });
        setTimeout(() => { try { location.reload(); } catch (e) { } }, 1800);
      } else location.reload();
    } catch (e) { location.reload(); }
  },

  _sizeTxt(n) {
    if (!n) return '';
    if (n > 1048576) return (n / 1048576).toFixed(2) + ' MB';
    return Math.max(1, Math.round(n / 1024)) + ' KB';
  },

  _render() {
    const self = this;
    const st = self._st, info = self._info;
    /* 暂停菜单状态文字 */
    const us = document.getElementById('updState');
    if (us) {
      let t = '';
      if (st === 'checking') t = '检查中…';
      else if (st === 'latest') t = '已是最新';
      else if (st === 'found') t = self._permitHint || ('有新版本 ' + (info && info.versionName ? 'v' + info.versionName : '') + (info && info.size ? ' · ' + self._sizeTxt(info.size) : ''));
      else if (st === 'downloading') t = '下载中 ' + Math.round(self._pct) + '%';
      else if (st === 'installing') t = self._msg || '正在安装…';
      else if (st === 'error') t = self._msg || '更新失败';
      us.textContent = t;
    }
    const bu = document.getElementById('btnUpdate');
    if (bu) {
      bu.textContent = st === 'checking' ? '⏳ 检查中…' : st === 'downloading' ? ('⬇ ' + Math.round(self._pct) + '%') : st === 'found' ? (self._permitHint ? '✅ 继续安装' : '⬇ 立即更新') : '🔄 检查更新';
      bu.disabled = (st === 'checking' || st === 'downloading' || st === 'installing');
    }
    /* 横幅 */
    if (!self._banner) return;
    const b = self._banner, tx = b.querySelector('#updBanTxt'), btn = b.querySelector('#updBanBtn');
    if (st === 'found' && info) {
      const vn = info.versionName ? 'v' + info.versionName : ('build ' + info.versionCode);
      tx.textContent = self._permitHint || ('🆕 发现新版本 ' + vn + ' · ' + vsize(self, info.size));
      btn.style.display = ''; btn.textContent = self._permitHint ? '✅ 继续安装' : '⬇ 立即更新'; b.style.display = 'flex';
    } else if (st === 'downloading') {
      tx.textContent = '⬇ 正在下载更新… ' + Math.round(self._pct) + '%';
      btn.style.display = 'none'; b.style.display = 'flex';
    } else if (st === 'installing') {
      tx.textContent = '✅ ' + (self._msg || '正在打开安装器…');
      btn.style.display = 'none'; b.style.display = 'flex';
    } else {
      b.style.display = 'none';
    }
    function vsize(self2, n) { return n ? self2._sizeTxt(n) : ''; }
  },
};
window.UPD = UPD;
window.APP_VERSION = APP_VERSION;
window.__updCheck = function (auto) { UPD.check(!auto); };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { try { UPD.init(); } catch (e) { } });
else { try { UPD.init(); } catch (e) { } }
