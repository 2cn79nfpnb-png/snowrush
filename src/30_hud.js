/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 30 HUD / 小地图 / 任务 / 触屏控件 / 菜单
 *   v2.0：移动端优先（浮动虚拟摇杆 + 弧形动作键），HUD 节流到 10Hz 减负
 * ===================================================================== */

const $id = s => document.getElementById(s);
const QUAL_NAMES = { auto: '自动', '4k': '4K 电影', '2k': '2K 极致', '15k': '1.5K 高清', low: '流畅', lite: '低配·极简', ink: '墨水屏·黑白' };

const MIS = { id: null, t: 0, limit: 0, gate: 0, got: 0, baseScore: 0, spin: 0, lastYaw: 0 };
const MISSION_DEFS = {
  race: { name: '云顶速降赛', icon: '🏁', desc: '穿过 12 道旗门冲回小镇', limit: 0 },
  treasure: { name: '雪晶寻宝', icon: '💎', desc: '收集散落全山的 12 颗雪晶', limit: 240 },
  trick: { name: '花式大赛', icon: '🤸', desc: '90 秒内拿到 5000 花式分', limit: 90 },
  sled: { name: '雪橇狂飙', icon: '🛷', desc: '换上雪橇，180 秒内从山顶冲到小镇', limit: 180 },
  ice: { name: '冰湖漂移', icon: '🧊', desc: '滑进镜冰湖，在冰面上转满 3 个 360°', limit: 180 },
};

function sportChipText() {
  const r = (typeof RIDES !== 'undefined' && RIDES[G.ride]) || { emoji: '⛷', name: '双板' };
  if (G.sport === 'climb') return '🧗 攀岩';
  if (G.sport === 'wingsuit') return '🪽 翼装飞行';
  if (G.sport === 'paraglide') return '🪂 滑翔伞';
  if (G.sport === 'skydive') return (typeof SKY !== 'undefined' && SKY.phase === 'canopy') ? '🪂 伞降滑翔' : '🪂 高空跳伞';
  if (G.sport === 'foot' && typeof FW !== 'undefined') {
    const st = FW.state;
    if (st === 'ws') return '🪽 翼装滑翔';
    if (st === 'pg') return '🪂 滑翔伞';
    if (st === 'swim') return '🏊 游泳';
    if (st === 'mount' && FW.mount) return (FW.mount.item.ic || '🛠') + ' ' + (FW.mount.item.name || '载具');
    if (st === 'climb') return '🌳 爬树';
    if (st === 'air') return '🦘 腾空';
    return '🥾 徒步';
  }
  return `${r.emoji} ${r.name}`;
}

const HUD = {
  baseMap: null, miniCtx: null, fpsHist: [],
  _scoreShown: -1, _comboShown: '', _toastTimer: 0,
  _slowT: 0, _fpsShown: -1, _subShown: '', _prKey: '', _interKey: '',
  _pauseOpen: false,

  init() {
    // 触屏环境判断（必须先于开始界面构建，用于样式分支）
    IS_TOUCH = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
    document.body.classList.toggle('touch', !!IS_TOUCH);
    this.miniCtx = $id('mini').getContext('2d');
    this.baseMap = buildMinimapBase(304);
    this.buildStart();
    this.buildPause();
    this.bindTouch();
    $id('bPause').addEventListener('click', () => { if (G.started && !G.paused) HUD.openPause(); });
    $id('missionQuit').addEventListener('click', () => { HUD.endMission('已放弃挑战'); });
    this.loadBest();
    this.applyTouchUI();
  },
  applyTouchUI() {
    const kbd = $id('kbdTips'), tch = $id('touchTips');
    if (kbd) kbd.style.display = IS_TOUCH ? 'none' : '';
    if (tch) tch.style.display = IS_TOUCH ? '' : 'none';
  },

  /* ---------- 开始界面 ---------- */
  buildStart() {
    const row = $id('rideRow');
    row.innerHTML = '';
    RIDE_ORDER.forEach(id => {
      const r = RIDES[id];
      const b = document.createElement('button');
      b.className = 'rideBtn' + (id === G.ride ? ' on' : '');
      b.dataset.ride = id;
      b.innerHTML = `<span class="em">${r.emoji}</span><div class="nm">${r.name}</div><div class="ds">${r.desc}</div>`;
      b.addEventListener('click', () => {
        G.ride = id;
        row.querySelectorAll('.rideBtn').forEach(x => x.classList.toggle('on', x === b));
        if (P.model) { P.modelRide = null; P.modelOutfit = -1; rebuildRiderModel(true); P.model.root.visible = G.started; }
      });
      row.appendChild(b);
    });
    const orow = $id('outfitRow');
    orow.innerHTML = '';
    OUTFITS.forEach((o, i) => {
      const d = document.createElement('button');
      d.className = 'outfitDot' + (i === G.outfit ? ' on' : '');
      const c1 = '#' + o.jacket.toString(16).padStart(6, '0'), c2 = '#' + o.board.toString(16).padStart(6, '0');
      d.style.background = `linear-gradient(135deg, ${c1} 0 52%, ${c2} 52% 100%)`;
      d.addEventListener('click', () => {
        G.outfit = i;
        orow.querySelectorAll('.outfitDot').forEach((x, k) => x.classList.toggle('on', k === i));
        P.modelOutfit = -1;
        rebuildRiderModel(true);
        if (P.model && !G.started) P.model.root.visible = false;
      });
      orow.appendChild(d);
    });
    if (window.HUD && HUD.syncSportUI) HUD.syncSportUI();
    const mrow = $id('mapRow');
    if (mrow && typeof SPORTS !== 'undefined') {
      mrow.innerHTML = '';
      SPORTS.forEach(m => {
        const b = document.createElement('button');
        b.className = 'pillBtn mapBtn' + (m.id === G.map ? ' on' : '');
        b.dataset.map = m.id;
        b.textContent = `${m.icon} ${m.name}`;
        b.title = m.desc;
        b.addEventListener('click', () => {
          if (window.chooseMap) chooseMap(m.id);
          mrow.querySelectorAll('.mapBtn').forEach(x => x.classList.toggle('on', x.dataset.map === G.map));
        });
        mrow.appendChild(b);
      });
    }
    const srow = $id('spawnRow');
    srow.innerHTML = '';
    [['山顶', 0], ['公园', 1], ['山脚', 2], ['小镇广场', 3], ['冰湖', 4], ['落星峰', 5], ['白鹿峰', 6], ['望北峰', 7]].forEach(([nm, val]) => {
      const b = document.createElement('button');
      b.className = 'pillBtn' + (val === G.spawnAt ? ' on' : '');
      b.textContent = nm;
      b.addEventListener('click', () => {
        G.spawnAt = val;
        srow.querySelectorAll('.pillBtn').forEach((x, k) => x.classList.toggle('on', k === val));
        // 标题镜头里同步切换英雄站位
        if (!G.started && window.placePlayer) { placePlayer(val); if (P.model) P.model.root.visible = true; CAM.orbit = 0.6; }
      });
      srow.appendChild(b);
    });
    this.buildOptRow();
    const adv = $id('advBox'), advT = $id('advToggle');
    if (advT) advT.addEventListener('click', () => adv.classList.toggle('open'));
    $id('btnStart').addEventListener('click', () => startGame());
  },
  buildOptRow() {
    const row = $id('optRow');
    row.innerHTML = '';
    const addGroup = (label, opts, get, set) => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;gap:6px;align-items:center;margin:0 4px;flex-wrap:wrap;justify-content:center';
      const lb = document.createElement('span');
      lb.textContent = label; lb.style.cssText = 'font-size:11px;color:#9bbadc;font-weight:700;letter-spacing:.08em';
      wrap.appendChild(lb);
      const btns = [];
      opts.forEach(([txt, val]) => {
        const b = document.createElement('button');
        b.className = 'optBtn' + (get() === val ? ' on' : '');
        b.textContent = txt;
        b.addEventListener('click', () => { set(val); btns.forEach(([bb, vv]) => bb.classList.toggle('on', vv === val)); });
        btns.push([b, val]); wrap.appendChild(b);
      });
      row.appendChild(wrap);
    };
    addGroup('画质', [['自动', 'auto'], ['4K', '4k'], ['2K', '2k'], ['1.5K', '15k'], ['流畅', 'low'], ['低配', 'lite'], ['墨水屏', 'ink']], () => G.quality, v => { G.quality = v; try { localStorage.setItem('snowrush_qual_v1', v); } catch (e) { } if (window.onQualityChanged) onQualityChanged(); try { HUD.buildOptRow(); } catch (e) { } });
    addGroup('动漫渲染', [['开', true], ['关', false]], () => G.anime !== false, v => { G.anime = v; try { localStorage.setItem('snowrush_anime_v1', v ? '1' : '0'); } catch (e) { } });
    addGroup('帧率上限', [['不限', 0], ['240', 240], ['144', 144], ['120', 120], ['60', 60]], () => G.maxFPS, v => { G.maxFPS = v; });
    addGroup('帧生成', [['关', 0], ['2×', 2], ['3×', 3]], () => (G.fg.on ? G.fg.mul : 0), v => { window.setFrameGen(v); });
    addGroup('帧率显示', [['开', true], ['关', false]], () => G.showFPS, v => { G.showFPS = v; $id('fpsPanel').style.display = v ? '' : 'none'; });
    addGroup('性能守护', [['开', true], ['关', false]], () => (window.PERF ? PERF.guard : true), v => { if (window.PERF) { PERF.guard = v; try { localStorage.setItem('snowrush_guard_v1', v ? '1' : '0'); } catch (e) { } if (window.perfGuardSet) perfGuardSet(0); } });
    addGroup('声音', [['开', true], ['关', false]], () => G.soundOn, v => { G.soundOn = v; });
    // v3.6.0 build24：存档导出 / 导入（JSON，v1 旧存档也能导入并自动迁移）
    {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;gap:6px;align-items:center;margin:0 4px;flex-wrap:wrap;justify-content:center';
      const lb = document.createElement('span');
      lb.textContent = '存档'; lb.style.cssText = 'font-size:11px;color:#9bbadc;font-weight:700;letter-spacing:.08em';
      const bex = document.createElement('button'); bex.className = 'optBtn'; bex.textContent = '💾 导出';
      bex.addEventListener('click', () => {
        try {
          const str = saveExportStr();
          try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(str).catch(() => { }); } catch (e) { }
          const blob = new Blob([str], { type: 'application/json' });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'xtreme-save-v2.json';
          document.body.appendChild(a); a.click();
          setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch (e) { } if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
          HUD.toast('💾 存档已导出（xtreme-save-v2.json，已复制到剪贴板）', '#9be6ff');
        } catch (e) { HUD.toast('导出失败：' + e.message, '#ff8f6b'); }
      });
      const bimp = document.createElement('button'); bimp.className = 'optBtn'; bimp.textContent = '📥 导入';
      bimp.addEventListener('click', () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
        inp.style.display = 'none';
        inp.addEventListener('change', () => {
          const f = inp.files && inp.files[0]; if (!f) { if (inp.parentNode) inp.parentNode.removeChild(inp); return; }
          const rd = new FileReader();
          rd.onload = () => {
            const r = saveImportStr(String(rd.result));
            HUD.toast((r.ok ? '📥 ' : '⚠️ ') + r.msg, r.ok ? '#8fe6a0' : '#ff8f6b');
            if (r.ok) setTimeout(() => location.reload(), 700);
          };
          rd.readAsText(f);
        });
        document.body.appendChild(inp); inp.click();
      });
      wrap.appendChild(lb); wrap.appendChild(bex); wrap.appendChild(bimp);
      row.appendChild(wrap);
    }
    if (window.ARM_TUNE && ARM_TUNE.enabled && ARM_TUNE.settings) {
      const note = document.createElement('div');
      note.id = 'armNote';
      note.style.cssText = 'width:100%;text-align:center;font-size:11px;color:#7fe3a8;font-weight:700;letter-spacing:.04em;margin-top:2px';
      note.textContent = '📱 ARM 芯片优化：' + ARM_TUNE.summary;
      row.appendChild(note);
    }
  },

  /* ---------- 暂停菜单 ---------- */
  buildPause() {
    const misRow = $id('misRow');
    misRow.innerHTML = '';
    Object.keys(MISSION_DEFS).forEach(id => {
      const d = MISSION_DEFS[id];
      const b = document.createElement('button');
      b.className = 'pBtn';
      b.innerHTML = `${d.icon} ${d.name} <small style="opacity:.65;font-weight:600"> ${d.desc}</small>`;
      b.addEventListener('click', () => { HUD.closePause(); startMission(id); });
      misRow.appendChild(b);
    });
    const pmrow = $id('pMapRow');
    if (pmrow && typeof SPORTS !== 'undefined') {
      pmrow.innerHTML = '';
      SPORTS.forEach(m => {
        const b = document.createElement('button');
        b.className = 'pBtn'; b.dataset.map = m.id; b.textContent = `${m.icon} ${m.name}`;
        b.addEventListener('click', () => { if (window.chooseMap) chooseMap(m.id); HUD.closePause(); HUD.refreshPause(); HUD.onRideChanged(); });
        pmrow.appendChild(b);
      });
    }
    const telRow = $id('pTelRow');
    if (telRow && typeof BIOME_SPOTS !== 'undefined') {
      telRow.innerHTML = '';
      const addSpots = (title, mapId, spots) => {
        const lab = document.createElement('span'); lab.className = 'pTelLab'; lab.textContent = title; telRow.appendChild(lab);
        spots.forEach(sp => {
          const b = document.createElement('button'); b.className = 'pBtn'; b.textContent = `${sp.ic} ${sp.name}`;
          b.addEventListener('click', () => { HUD.closePause(); if (window.teleportTo) teleportTo(mapId, sp); });
          telRow.appendChild(b);
        });
      };
      addSpots('❄️ 雪岭原野', 'grass', BIOME_SPOTS.grass);
      addSpots('🌲 雪境松林', 'forest', BIOME_SPOTS.forest);
      addSpots('🥾 雪山', 'snowfoot', BIOME_SPOTS.snow);
    }
    const rideRow = $id('pRideRow');
    rideRow.innerHTML = '';
    RIDE_ORDER.forEach(id => {
      const r = RIDES[id];
      const b = document.createElement('button');
      b.className = 'pBtn' + (id === G.ride ? ' on' : '');
      b.dataset.ride = id;
      b.textContent = `${r.emoji} ${r.name}`;
      b.addEventListener('click', () => { setRide(id); HUD.refreshPause(); HUD.closePause(); });
      rideRow.appendChild(b);
    });
    const envRow = $id('pEnvRow');
    envRow.innerHTML = '';
    TOD.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'pBtn'; b.dataset.tod = i; b.textContent = (i === 1 ? '☀️ ' : i === 0 ? '🌅 ' : i === 2 ? '🌇 ' : '🌌 ') + t.name;
      b.addEventListener('click', () => { applyTimeOfDay(i); HUD.refreshPause(); });
      envRow.appendChild(b);
    });
    [['🌤 晴', 0], ['🌨 小雪', 1], ['❄️ 大雪', 2]].forEach(([txt, v]) => {
      const b = document.createElement('button');
      b.className = 'pBtn'; b.dataset.wx = v; b.textContent = txt;
      b.addEventListener('click', () => { G.weather = v; HUD.refreshPause(); });
      envRow.appendChild(b);
    });
    const vb = document.createElement('button');
    vb.className = 'pBtn'; vb.textContent = '🎥 切换视角';
    vb.addEventListener('click', () => { if (window.toggleCamera) toggleCamera(); });
    envRow.appendChild(vb);
    const qualRow = $id('pQualRow');
    qualRow.innerHTML = '';
    Object.keys(QUAL_NAMES).forEach(q => {
      const b = document.createElement('button');
      b.className = 'pBtn'; b.dataset.q = q; b.textContent = QUAL_NAMES[q];
      b.addEventListener('click', () => { G.quality = q; try { localStorage.setItem('snowrush_qual_v1', q); } catch (e) { } if (window.onQualityChanged) onQualityChanged(); HUD.refreshPause(); HUD.buildOptRow(); });
      qualRow.appendChild(b);
    });
    const fpsRow = $id('pFpsRow');
    fpsRow.innerHTML = '';
    [['📊 帧率显示：开', true], ['📊 帧率显示：关', false]].forEach(([txt, v]) => {
      const b = document.createElement('button');
      b.className = 'pBtn'; b.dataset.fps = v ? '1' : '0'; b.textContent = txt;
      b.addEventListener('click', () => { G.showFPS = v; $id('fpsPanel').style.display = v ? '' : 'none'; HUD.refreshPause(); HUD.buildOptRow(); });
      fpsRow.appendChild(b);
    });
    [['🎯 帧率上限：不限', 0], ['🎯 240', 240], ['🎯 144', 144], ['🎯 120', 120], ['🎯 60', 60]].forEach(([txt, v]) => {
      const b = document.createElement('button');
      b.className = 'pBtn'; b.dataset.fpslim = String(v); b.textContent = txt;
      b.addEventListener('click', () => { G.maxFPS = v; HUD.refreshPause(); HUD.buildOptRow(); });
      fpsRow.appendChild(b);
    });
    [['🎨 动漫渲染：开', true], ['🎨 动漫渲染：关', false]].forEach(([txt, v]) => {
      const b = document.createElement('button');
      b.className = 'pBtn'; b.dataset.anime = v ? '1' : '0'; b.textContent = txt;
      b.addEventListener('click', () => { G.anime = v; try { localStorage.setItem('snowrush_anime_v1', v ? '1' : '0'); } catch (e) { } HUD.refreshPause(); HUD.buildOptRow(); });
      fpsRow.appendChild(b);
    });
    [['🎞 帧生成：关', 0], ['🎞 帧生成 2×', 2], ['🎞 帧生成 3×', 3]].forEach(([txt, v]) => {
      const b = document.createElement('button');
      b.className = 'pBtn'; b.dataset.fg = String(v); b.textContent = txt;
      b.addEventListener('click', () => { window.setFrameGen(v); HUD.refreshPause(); HUD.buildOptRow(); });
      fpsRow.appendChild(b);
    });
    $id('btnResume').addEventListener('click', () => HUD.closePause());
    $id('btnRespawn').addEventListener('click', () => { HUD.closePause(); if (G.sport !== 'snow' && window.placeForSport) { placeForSport(); applySportVisual(); } else placePlayer(G.spawnAt); });
    $id('btnRestart').addEventListener('click', () => { HUD.closePause(); G.score = 0; G.combo = 0; HUD.endMission(null); if (G.sport !== 'snow' && window.placeForSport) { placeForSport(); applySportVisual(); } else placePlayer(G.spawnAt); });
    $id('btnTitle').addEventListener('click', () => HUD.backToTitle());
  },
  /* 非雪上地图（攀岩 / 翼装 / 滑翔伞）不需要选载具：整块隐藏，换成一行说明；滑翔伞同时换触屏按钮文案 */
  syncSportUI() {
    const snow = G.sport === 'snow', pg = G.sport === 'paraglide', foot = G.sport === 'foot', sky = G.sport === 'skydive';
    document.body.classList.toggle('pgmode', pg);
    const rb = $id('rideBox'); if (rb) rb.style.display = snow ? '' : 'none';
    const sn = $id('sportNote');
    if (sn) {
      sn.style.display = snow ? 'none' : '';
      sn.textContent = G.sport === 'climb' ? '🧗 绝壁攀岩 · 不需要载具，空手攀爬'
        : G.sport === 'wingsuit' ? '🪽 翼装峡谷 · 穿戴翼装，不需要载具'
        : pg ? (G.map === 'freefly' ? '🕊 自由飞行 · 没有航线，想去哪就去哪：金色光柱 = 地标 · 蓝色光柱 = 热气流' : '🪂 滑翔伞 · 伞翼与座袋已穿好，不需要雪具')
        : foot ? (G.map === 'grass' ? '❄️ 雪岭原野 · 徒步探索：越野吉普 / 全地形车 / 奔跑 / 爬树 / 刀剑砍树 / 游泳 / 滑翔' : G.map === 'forest' ? '🌲 雪境松林 · 徒步探索：越野吉普 / 全地形车 / 奔跑 / 爬树 / 刀剑砍树 / 游泳 / 滑翔' : '🥾 雪山徒步 · 走出滑雪场：越野车 / 爬树 / 砍树 / 翼装 / 滑翔伞')
        : sky ? '🪂 高空跳伞 · 820 米自由落体，空中按 ⬆ / 空格 开伞' : '';
    }
    const pb = $id('pRideBox'); if (pb) pb.style.display = snow ? '' : 'none';
    const tag = $id('tagLine');
    if (tag) tag.textContent = snow
      ? '电影级写实开放雪山 · 高清材质 · 物理碰撞 · 单板 / 双板 / 雪橇 / 滑板 / 雪地摩托 / 雪圈 · 4K 240Hz'
      : G.sport === 'climb' ? '绝壁攀岩 · 110 米岩壁 · 体力与锚点 · 抓跳冲刺'
      : G.sport === 'wingsuit' ? '翼装峡谷 · 高空俯冲 · 上推俯冲加速 / 下拉拉起窜升 · 自由飞'
      : G.map === 'freefly' ? '自由飞行 · 3072 m 开放雪山 · 13 个地标光柱 · 18 根热气流'
      : foot ? '极限运动模拟器 · 3000 m 开放大地图 · 电影级写实 · 爬树 / 砍树 / 游泳 / 骑行 / 翼装 / 滑翔伞'
      : sky ? '高空跳伞 · 820 m 自由落体 · 开伞滑翔 · 平地着陆'
      : '滑翔伞 · 22 格冲压伞翼 + 伞绳吊带 · 热气流盘升 · 俯冲拉伞荡起来 · 坡面升力';
    const setTxt = (id, ic, lb) => {
      const el = $id(id); if (!el) return;
      const i = el.querySelector('.ic'), s2 = el.querySelector('span:last-child');
      if (i) i.textContent = ic; if (s2) s2.textContent = lb;
    };
    if (pg) {
      setTxt('bJump', '🪂', '起飞'); setTxt('bGrab', '🖐', '拉刹'); setTxt('bBoost', '⚡', '速度杆');
      ['bSpinL', 'bSpinR', 'bFlip'].forEach(id => { const el = $id(id); if (el) el.style.display = 'none'; });
    } else {
      setTxt('bJump', '⬆', '按住蓄力跳'); setTxt('bGrab', '✊', '抓板'); setTxt('bBoost', '⚡', '加速');
      ['bSpinL', 'bSpinR', 'bFlip'].forEach(id => { const el = $id(id); if (el) el.style.display = ''; });
      const bf0 = $id('bFlip'); if (bf0) { const i = bf0.querySelector('.ic'), s3 = bf0.querySelector('span:last-child'); if (i) i.textContent = '🤸'; if (s3) s3.textContent = '空翻'; }
    }
    const bb = $id('bBoardFlip'); if (bb) bb.style.display = '';
    if (foot) {
      const bowW = window.FW && FW.weapon === 'bow', rodW = window.FW && FW.weapon === 'rod';
      setTxt('bJump', '⬆', '跳跃');
      if (rodW) setTxt('bGrab', '🎣', (window.FISH && FISH.state === 'bite') ? '收竿!' : (FISH && FISH.state !== 'idle' ? '收竿' : '抛竿'));
      else setTxt('bGrab', bowW ? '🏹' : '⚔', bowW ? (FW.aim ? '射箭' : '举弓') : '挥砍');
      setTxt('bBoost', '⚡', '冲刺');
      ['bSpinL', 'bSpinR', 'bBoardFlip'].forEach(id => { const el = $id(id); if (el) el.style.display = 'none'; });
      const bf = $id('bFlip'); if (bf) { bf.style.display = ''; const i = bf.querySelector('.ic'), s3 = bf.querySelector('span:last-child'); if (i) i.textContent = '🎒'; if (s3) s3.textContent = '背包'; }
    } else if (sky) {
      setTxt('bJump', '🪂', '开伞'); setTxt('bGrab', '🖐', '展体'); setTxt('bBoost', '⚡', '加速');
      ['bSpinL', 'bSpinR', 'bFlip', 'bBoardFlip'].forEach(id => { const el = $id(id); if (el) el.style.display = 'none'; });
    }
  },

  refreshPause() {
    const pmr = $id('pMapRow'); if (pmr) pmr.querySelectorAll('.pBtn').forEach(b => b.classList.toggle('on', b.dataset.map === G.map));
    $id('pRideRow').querySelectorAll('.pBtn').forEach(b => b.classList.toggle('on', b.dataset.ride === G.ride));
    $id('pQualRow').querySelectorAll('.pBtn').forEach(b => b.classList.toggle('on', b.dataset.q === G.quality));
    $id('pEnvRow').querySelectorAll('.pBtn').forEach(b => {
      if (b.dataset.tod !== undefined) b.classList.toggle('on', +b.dataset.tod === G.timeOfDay);
      if (b.dataset.wx !== undefined) b.classList.toggle('on', +b.dataset.wx === G.weather);
    });
    $id('pFpsRow').querySelectorAll('.pBtn').forEach(b => {
      if (b.dataset.fps !== undefined) b.classList.toggle('on', (b.dataset.fps === '1') === !!G.showFPS);
      if (b.dataset.fpslim !== undefined) b.classList.toggle('on', +b.dataset.fpslim === +G.maxFPS);
      if (b.dataset.fg !== undefined) b.classList.toggle('on', +b.dataset.fg === (G.fg.on ? G.fg.mul : 0));
      if (b.dataset.anime !== undefined) b.classList.toggle('on', (b.dataset.anime === '1') === (G.anime !== false));
    });
    const best = G.best;
    const parts = [];
    if (best.race) parts.push(`🏁 ${best.race.toFixed(1)}s`);
    if (best.sled) parts.push(`🛷 ${best.sled.toFixed(1)}s`);
    if (best.treasure) parts.push(`💎 ${best.treasure.toFixed(1)}s`);
    if (best.trick) parts.push(`🤸 ${best.trick}分`);
    if (best.ice) parts.push(`🧊 ${best.ice.toFixed(1)}s`);
    $id('bestTxt').textContent = parts.length ? parts.join('   ') : '暂无纪录，去挑战吧！';
  },
  openPause() {
    G.paused = true; this._pauseOpen = true;
    if (window.closeBag) { try { closeBag(); } catch (e) { } }
    this.refreshPause();
    $id('pause').classList.remove('hidden');
    KEYS.left = KEYS.right = KEYS.tuck = KEYS.brake = KEYS.jump = KEYS.grab = false;
    TOUCH.left = TOUCH.right = TOUCH.jump = false; TOUCH.tuck = false; TOUCH.brake = false; TOUCH.grab = false; TOUCH.boost = false; TOUCH.steerAnalog = 0;
    const jb = $id('joyBase'); if (jb) jb.classList.remove('on');
  },
  closePause() {
    G.paused = false; this._pauseOpen = false;
    $id('pause').classList.add('hidden');
    audioResume();
  },
  backToTitle() {
    G.started = false; G.paused = false; this._pauseOpen = false;
    document.body.classList.remove('playing');
    $id('pause').classList.add('hidden');
    $id('hud').classList.add('hidden');
    $id('start').classList.remove('hidden');
    $id('advBox').classList.remove('open');
    this.endMission(null);
    if (window.onQualityChanged) onQualityChanged();
  },

  /* ---------- 最佳成绩 ---------- */
  loadBest() {
    try { const s = localStorage.getItem('snowrush_best_v1'); if (s) G.best = JSON.parse(s) || {}; } catch (e) { G.best = {}; }
  },
  saveBest() { try { localStorage.setItem('snowrush_best_v1', JSON.stringify(G.best)); } catch (e) { } },

  /* ---------- 触屏绑定：浮动摇杆 + 动作键 ---------- */
  bindTouch() {
    const hold = (id, setter) => {
      const el = $id(id);
      if (!el) return;
      const down = e => { e.preventDefault(); setter(true); el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (x) { } if (window.audioResume) audioResume(); };
      const up = e => { e.preventDefault(); setter(false); el.classList.remove('on'); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    };
    hold('bJump', v => { TOUCH.jump = v; });
    hold('bGrab', v => { TOUCH.grab = v; });
    hold('bBoost', v => { TOUCH.boost = v; });
    const tap = (id, fn) => {
      const el = $id(id);
      if (!el) return;
      el.addEventListener('pointerdown', e => { e.preventDefault(); el.classList.add('on'); fn(); try { el.setPointerCapture(e.pointerId); } catch (x) { } });
      const up = e => { el.classList.remove('on'); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    };
    tap('bSpinL', () => doSpin(-1));
    tap('bSpinR', () => doSpin(1));
    tap('bFlip', () => { if (G.sport === 'foot') { if (window.toggleBag) toggleBag(); } else if (G.ride === 'skate') doBoardFlip(); else doFlip(1); });
    tap('bBoardFlip', () => doBoardFlip());
    tap('bInteract', () => interactAction());

    /* 左半屏浮动虚拟摇杆：
       down：在触点处出现摇杆底盘；move：dx→转向(-1..1)，dy<0 上推→加速/蹬雪/油门(tuck)，dy>0 下拉→刹车 */
    const pad = $id('padL'), base = $id('joyBase'), knob = $id('joyKnob');
    const R = 46;
    let pid = null, sx = 0, sy = 0;
    const reset = () => {
      pid = null; TOUCH.steerAnalog = 0; TOUCH.tuck = false; TOUCH.brake = false;
      base.classList.remove('on');
      knob.style.transform = 'translate(0px,0px)';
    };
    /* 右半屏第二摇杆：转动视角（像塞尔达的右摇杆），按钮区域除外 */
    const camZ = $id('camZone'), rb = $id('joyRBase'), rk = $id('joyRKnob');
    let rpid = null, rsx = 0, rsy = 0;
    const RR = 42;
    const rreset = () => { rpid = null; if (rb) rb.classList.remove('on'); if (rk) rk.style.transform = 'translate(0px,0px)'; };
    if (camZ && rb && rk) {
      camZ.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (rpid !== null) return;
        rpid = e.pointerId; rsx = e.clientX; rsy = e.clientY;
        const rect = camZ.getBoundingClientRect();
        const bx = clamp(rsx - rect.left, 64, Math.max(64, rect.width - 190));
        const by = clamp(rsy - rect.top, 70, Math.max(70, rect.height - 70));
        rb.style.left = bx + 'px'; rb.style.top = by + 'px';
        rb.classList.add('on'); rk.style.transform = 'translate(0px,0px)';
        rsx = rect.left + bx; rsy = rect.top + by;
        CAM.lookHold = 1.2;
        try { camZ.setPointerCapture(rpid); } catch (x) { }
      });
      camZ.addEventListener('pointermove', e => {
        if (rpid === null || e.pointerId !== rpid) return;
        let dx = e.clientX - rsx, dy = e.clientY - rsy;
        const len = Math.hypot(dx, dy);
        if (len > RR) { dx = dx / len * RR; dy = dy / len * RR; }
        rk.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
        CAM.lookHold = 1.4;
        CAM.lookYaw -= (dx / RR) * 0.045;
        CAM.lookPitch += (dy / RR) * 0.022;
      });
      const rend = e => { if (rpid === null || (e.pointerId !== undefined && e.pointerId !== rpid)) return; CAM.lookHold = 1.2; rreset(); };
      camZ.addEventListener('pointerup', rend); camZ.addEventListener('pointercancel', rend); camZ.addEventListener('lostpointercapture', rend);
      window.addEventListener('blur', () => { if (rpid !== null) rreset(); });
    }
    if (!pad || !base || !knob) return;
    pad.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (pid !== null) return;
      pid = e.pointerId; sx = e.clientX; sy = e.clientY;
      const rect = pad.getBoundingClientRect();
      // 摇杆底盘不顶出屏幕边缘
      const bx = clamp((sx - rect.left), 74, Math.max(74, rect.width - 74));
      const by = clamp((sy - rect.top), 74, Math.max(74, rect.height - 70));
      base.style.left = bx + 'px'; base.style.top = by + 'px';
      base.classList.add('on');
      knob.style.transform = 'translate(0px,0px)';
      TOUCH.steerAnalog = 0; TOUCH.tuck = false; TOUCH.brake = false;
      // 以底盘实际中心为基准，避免边缘按压时手感偏移
      const padRect = pad.getBoundingClientRect();
      sx = padRect.left + bx; sy = padRect.top + by;
      try { pad.setPointerCapture(pid); } catch (x) { }
      if (window.audioResume) audioResume();
    });
    pad.addEventListener('pointermove', e => {
      if (pid === null || e.pointerId !== pid) return;
      let dx = e.clientX - sx, dy = e.clientY - sy;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = dx / len * R; dy = dy / len * R; }
      knob.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
      const nx = dx / R, ny = dy / R;
      const steer = Math.abs(nx) < 0.12 ? 0 : (nx - Math.sign(nx) * 0.12) / 0.88;
      TOUCH.steerAnalog = clamp(steer, -1, 1);
      TOUCH.tuck = ny < -0.28;
      TOUCH.brake = ny > 0.42;
    });
    const end = e => { if (pid === null || (e.pointerId !== undefined && e.pointerId !== pid)) return; reset(); };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end); pad.addEventListener('lostpointercapture', end);
    window.addEventListener('blur', () => { if (pid !== null) reset(); });
  },

  /* ---------- 状态刷新 ---------- */
  onRideChanged() {
    const r = RIDES[G.ride];
    $id('rideChip').textContent = sportChipText();
    $id('bBoardFlip').style.display = (IS_TOUCH && G.ride === 'skate') ? 'flex' : 'none';
    const flipBtn = $id('bFlip');
    flipBtn.classList.toggle('dim', G.ride === 'moto' || G.ride === 'sled');
    const flTxt = flipBtn.querySelector('span:last-child');
    if (flTxt) flTxt.textContent = G.ride === 'skate' ? '翻板' : '空翻';
    const spL = $id('bSpinL'), spR = $id('bSpinR');
    spL.classList.toggle('dim', G.ride === 'moto'); spR.classList.toggle('dim', G.ride === 'moto');
    $id('todChip').textContent = ({ 0: '🌅 ', 1: '☀️ ', 2: '🌇 ', 3: '🌌 ' }[G.timeOfDay]) + TOD[G.timeOfDay].name;
    $id('wxChip').textContent = ['🌤 晴', '🌨 小雪', '❄️ 大雪'][G.weather];
    if (this.syncSportUI) this.syncSportUI();
  },

  toast(text, color) {
    const el = $id('toast');
    el.textContent = text;
    el.style.color = color || '#eef6ff';
    el.style.borderColor = (color || '#9be6ff') + '66';
    el.classList.add('on');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('on'), 1700);
  },
  trickPop(name, pts, mult, air) {
    const feed = $id('trickFeed');
    const d = document.createElement('div');
    d.className = 'trickItem';
    d.innerHTML = `${name} <small>+${pts}${mult > 1 ? ` ×${mult.toFixed(1)}` : ''}</small>`;
    feed.appendChild(d);
    while (feed.children.length > 5) feed.removeChild(feed.firstChild);
    setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 2000);
    const big = $id('bigPop');
    big.textContent = `+${pts}`;
    big.style.color = mult >= 2 ? '#ffd23f' : '#ffffff';
    big.style.transition = 'none'; big.style.opacity = '1'; big.style.transform = 'translate(-50%,-50%) scale(1.25)';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      big.style.transition = 'opacity .9s ease-out, transform .9s ease-out';
      big.style.opacity = '0'; big.style.transform = 'translate(-50%,-90%) scale(1)';
    }));
  },
  shake(v) { if (window.CAM) CAM.shake = Math.max(CAM.shake, v); },

  /* ---------- FPS 面板 ---------- */
  updateFPS(fps, ms, bw, bh, hz, scale, extra) {
    const n = Math.round(fps);
    const num = $id('fpsNum');
    if (n !== this._fpsShown) { this._fpsShown = n; num.textContent = n; }
    const cls = n >= Math.max(55, hz * 0.85) ? '' : n >= 40 ? 'mid' : 'low';
    if (num.className !== cls) num.className = cls;
    const sub = `${ms.toFixed(1)} ms · ${bw}×${bh} · ${hz ? hz + 'Hz 屏' : 'Hz?'} · 缩放${Math.round(scale * 100)}%${extra ? ' · ' + extra : ''}`;
    if (sub !== this._subShown) { this._subShown = sub; $id('fpsSub').textContent = sub; }
    this.fpsHist.push(fps);
    if (this.fpsHist.length > 56) this.fpsHist.shift();
    const cv = $id('fpsGraph'), ctx = cv.getContext('2d');
    const W2 = cv.width, H2 = cv.height;
    ctx.clearRect(0, 0, W2, H2);
    const max = Math.max(60, hz || 60, 144);
    ctx.strokeStyle = 'rgba(125,255,176,.35)'; ctx.lineWidth = 2;
    const ty = H2 - ((hz || 60) / max) * H2;
    ctx.beginPath(); ctx.moveTo(0, ty); ctx.lineTo(W2, ty); ctx.stroke();
    const n2 = this.fpsHist.length, bw2 = W2 / 56;
    for (let i = 0; i < n2; i++) {
      const v = clamp(this.fpsHist[i] / max, 0, 1);
      const h = v * H2;
      ctx.fillStyle = this.fpsHist[i] >= (hz || 60) * 0.85 ? '#7dffb0' : this.fpsHist[i] >= 40 ? '#ffd23f' : '#ff6b5e';
      ctx.fillRect(i * bw2, H2 - h, bw2 - 1.5, h);
    }
  },

  /* ---------- 每帧更新（只做最轻量的 DOM 操作） ---------- */
  update(dt) {
    $id('comboFill').style.width = (G.combo > 0 ? clamp(G.comboTimer / 4, 0, 1) * 100 : 0) + '%';
    this._slowT -= dt;
    if (this._slowT > 0) return;
    this._slowT = 0.1;   // 10Hz 刷新文字与小地图，省掉大量 DOM/Canvas 开销
    const _mw = $id('miniWrap'); if (_mw) _mw.style.display = G.sport === 'snow' ? '' : 'none';
    if (G.score !== this._scoreShown) { this._scoreShown = G.score; $id('scoreNum').textContent = G.score; }
    const comboStr = G.combo > 0 ? `连击 ×${G.combo} · 倍率 ${(1 + 0.5 * Math.min(G.combo - 1, 12)).toFixed(1)}×` : '';
    if (comboStr !== this._comboShown) { this._comboShown = comboStr; $id('comboRow').textContent = comboStr; }
    const kmh = Math.round(P.speed * 3.6);
    $id('spdNum').textContent = kmh;
    $id('spdFill').style.width = clamp(kmh / 250, 0, 1) * 100 + '%';
    { const rct = sportChipText(); if (this._rc !== rct) { this._rc = rct; $id('rideChip').textContent = rct; } }
    if ($id('boostFill')) $id('boostFill').style.width = (clamp(P.boostE, 0, 1) * 100).toFixed(0) + '%';
    if (G.sport === 'climb' && W.climb) $id('altTxt').textContent = `高度 ${Math.max(0, Math.round(P.y - W.climb.baseY))} / ${Math.round(W.climb.topY - W.climb.baseY)} m · 体力 ${Math.round(clamp(P.climbE, 0, 1) * 100)}%`;
    else if (G.sport === 'wingsuit') $id('altTxt').textContent = `离地 ${Math.max(0, Math.round(P.y - terrainH(P.x, P.z)))} m · 升降 ${(P.vy || 0) >= 0 ? '▲ +' : '▼ '}${(P.vy || 0).toFixed(1)} m/s · ${Math.round((P.speed || 0) * 3.6)} km/h`;
    else if (G.sport === 'foot' && window.FW) {
      const stn = { ground: '🚶 步行', air: '🦘 腾空', climb: '🧗 爬树', swim: '🏊 游泳', ws: '🪽 翼装滑翔', pg: '🪂 滑翔伞', mount: FW.mount ? FW.mount.item.ic + ' ' + FW.mount.item.name : '骑行' }[FW.state] || '';
      const bag = '🎒' + (FW.inv.ws ? '🪽' : '') + (FW.inv.pg ? '🪂' : '') + (FW.inv.sword ? '⚔' : '') + '🗡';
      const vTxt = (FW.state === 'ws' || FW.state === 'pg') ? ` · 升降 ${(FW.vy || 0) >= 0 ? '▲ +' : '▼ '}${(FW.vy || 0).toFixed(1)} m/s` : '';
      $id('altTxt').textContent = `海拔 ${Math.round(1180 + P.y)} m · ${Math.round((P.speed || 0) * 3.6)} km/h${vTxt} · ${stn} · ${bag}`;
    }
    else if (G.sport === 'skydive' && window.SKY) {
      const agl = Math.max(0, Math.round(P.y - terrainH(P.x, P.z)));
      $id('altTxt').textContent = `离地 ${agl} m · ${Math.round((P.speed || 0) * 3.6)} km/h · ${SKY.phase === 'free' ? '自由落体 · ⬆/空格 开伞' : '伞降滑翔 · 空格/F 收伞俯冲'}`;
    }
    else if (G.sport === 'paraglide') {
      const cl = P.pgClimb || 0, vz = P.vy || 0;
      const sp2 = (P.pgSpiralT || 0) > 0.45;
      const air = P.pgCut ? '🪂 收伞俯冲' : sp2 ? '🌀 螺旋下降' : cl > 0.4 ? `🌬 上升气流 +${cl.toFixed(1)} m/s` : '气流 —';
      const vTxt = P.pgPhase === 'fly' ? ` · 升降 ${vz >= 0 ? '▲ +' : '▼ '}${vz.toFixed(1)} m/s` : '';
      if (G.map === 'freefly') {
        const nL = W.free ? W.free.landmarks.length : 13, fnd = P.pgLm || 0;
        $id('altTxt').textContent = P.pgPhase === 'fly'
          ? `离地 ${Math.max(0, Math.round(P.y - terrainH(P.x, P.z)))} m · ${air}${vTxt} · 地标 ${fnd}/${nL}`
          : `起飞场 海拔 ${Math.round(1180 + P.y)} m · 地标 ${fnd}/${nL}`;
      } else {
        $id('altTxt').textContent = P.pgPhase === 'fly'
          ? `离地 ${Math.max(0, Math.round(P.y - terrainH(P.x, P.z)))} m · ${air}${vTxt}`
          : `起飞场 海拔 ${Math.round(1180 + P.y)} m · 靶圈 230 m`;
      }
    }
    else $id('altTxt').textContent = `海拔 ${Math.round(1180 + P.y)} m · 落差 ${Math.max(0, Math.round(P.y - 7))} m`;
    let got = 0; for (const c of W.crystals) if (c.got) got++;
    $id('crystalChip').textContent = `❄ ${got}/${W.crystals.length}`;
    // 互动提示（触屏 / 键鼠文案自适应）
    const li = G.sport === 'snow' ? nearLiftBase() : null;
    const sm = G.sport === 'snow' ? nearSnowmobile() : null;
    const pr = $id('prompt'), bi = $id('bInteract'), bt = $id('bInteractTxt');
    const touch = IS_TOUCH;
    let prHtml = '', inter = '', interTxt = '';
    if (P.lift) {
      prHtml = touch ? `🚡 正在乘坐 <b>${P.lift.name}</b> · 点 <b>⬆</b> 可随时跳下` : `🚡 正在乘坐 <b>${P.lift.name}</b> · 按 <b>空格</b> 可随时跳下`;
    } else if (G.sport === 'snow' && G.ride === 'moto') {
      // v3.8.1：骑着雪地摩托随时可以下车（哪怕正停在缆车站台上）
      prHtml = touch ? '🏍 雪地摩托 · 左摇杆转向 · 上推油门 / 下拉刹车 · 点黄色按钮 <b>⤵ 下车</b>' : '🏍 雪地摩托 · <b>A/D</b>转向 · <b>W</b>油门 / <b>S</b>刹车 · <b>F</b> 下车（车留在原地）';
      inter = 'dismount'; interTxt = '⤵ 下车';
    } else if (li) {
      prHtml = touch ? `🚡 点黄色按钮 搭乘 <b>${li.name}</b> 上山` : `🚡 按 <b>E</b> 搭乘 <b>${li.name}</b> 上山`;
      inter = 'lift'; interTxt = '🚡 坐缆车';
    } else if (sm) {
      prHtml = touch ? `🏍 点黄色按钮 骑上 <b>雪地摩托</b>` : `🏍 按 <b>E</b> 骑上 <b>雪地摩托</b>`;
      inter = 'moto'; interTxt = '🏍 骑摩托';
    } else if (G.sport === 'snow') {
      // v3.8.1：双板 / 单板 / 雪橇 / 滑板 / 雪圈 也都能按 F（黄色按钮）脱板下车去徒步
      const rd = RIDES[G.ride] || { emoji: '⛷', name: '雪具' };
      prHtml = touch ? `${rd.emoji} ${rd.name} · 左摇杆转向 · 上推加速 / 下拉刹车 · 点黄色按钮 <b>⤵ 脱板</b>` : `${rd.emoji} ${rd.name} · <b>A/D</b>转向 · <b>W</b>加速 / <b>S</b>刹车 · <b>F</b> 脱板下车（切雪山徒步，雪具留在脚边）`;
      inter = 'dismount'; interTxt = '⤵ 脱板';
    }
    if (P.charging && P.charge > 0.05 && P.grounded) {
      prHtml = `蓄力 <b>${Math.round(P.charge * 100)}%</b> · 松开起跳`;
    }
    if (G.sport === 'climb') {
      prHtml = touch ? '🧗 左摇杆移动 · <b>⬆</b>抓跳 · ⚡冲刺（耗体力）· 每 22m 一个锚点' : '🧗 <b>A/D</b>横移 · <b>W/S</b>上下 · <b>空格</b>抓跳 · <b>Shift</b>冲刺';
    } else if (G.sport === 'wingsuit') {
      prHtml = P.wsFly ? (touch ? '🪽 左右转向 · 上推俯冲加速 / 下拉拉起（俯冲后拉能窜升）' : '🪽 <b>A/D</b>转向 · <b>W</b>俯冲加速 / <b>S</b>拉起（俯冲后拉能窜升）· <b>Shift</b>加速')
        : (touch ? '🪽 点右下 <b>⬆</b> 蓄力跳按钮起飞' : '🪽 按 <b>空格</b> 起飞，开始翼装飞行');
    } else if (G.sport === 'paraglide') {
      if (P.pgPhase === 'fly') {
        if (P.pgCut) prHtml = touch ? '🪂 收伞俯冲中！快速下降 · 点黄色按钮 <b>🪂 开伞</b>（离地太低会摔）' : '🪂 收伞俯冲中！快速下降 · 按 <b>空格 / F</b> 开伞（离地太低会摔）';
        else prHtml = touch ? '🪂 摇杆转向 · 上推加速 / 下拉拉伞 · 点黄色按钮 <b>🪂 收伞</b> 俯冲下降 · 蓝柱=热气流'
          : '🪂 <b>A/D</b> 转向 · <b>W</b> 加速 / <b>S</b> 拉伞 · <b>空格/F</b> 收伞俯冲 → 再按开伞 · 蓝柱=热气流';
        inter = 'pg'; interTxt = P.pgCut ? '🪂 开伞' : '🪂 收伞';
      }
      else if (P.pgPhase === 'run') prHtml = '🏃 助跑拉伞中…';
      else prHtml = touch ? '🪂 点右下 <b>🪂 起飞</b> 按钮助跑起飞' : '🪂 按 <b>空格</b> 助跑起飞（伞翼已经撑在头顶）';
    } else if (G.sport === 'foot' && window.footPrompt) {
      const fp = footPrompt(); prHtml = fp.prHtml; inter = fp.inter; interTxt = fp.interTxt;
    } else if (G.sport === 'skydive') {
      if (window.SKY && SKY.phase === 'free') prHtml = touch ? '🪂 自由落体 / 收伞俯冲 · 上推俯冲 / 下拉展体 · 左右转向 · 点 <b>🚀</b> 开伞' : '🪂 自由落体 / 收伞俯冲 · <b>W</b>俯冲 / <b>S</b>展体减速 · <b>A/D</b>转向 · <b>空格/F</b> 开伞';
      else prHtml = touch ? '🪂 伞降中 · 上推加速 / 下拉减速 · 点黄色按钮 <b>🪂 收伞</b> 俯冲下降 · 雪地落地直接滑雪' : '🪂 伞降中 · <b>W</b>加速 / <b>S</b>减速 · <b>空格/F</b> 收伞俯冲 → 再按开伞 · 雪地落地直接滑雪';
      inter = 'sky'; interTxt = (window.SKY && SKY.phase === 'canopy') ? '🪂 收伞' : '🪂 开伞';
    }
    if (prHtml !== this._prKey) {
      this._prKey = prHtml;
      if (prHtml) { pr.innerHTML = prHtml; pr.classList.remove('hidden'); } else pr.classList.add('hidden');
    }
    const ik = inter + '|' + interTxt;
    if (ik !== this._interKey) {
      this._interKey = ik;
      if (inter) { bi.style.display = 'flex'; bt.textContent = interTxt; } else bi.style.display = 'none';
    }
    this.updateMissionUI(dt);
    this.drawMini();
  },

  /* ---------- 小地图 ---------- */
  drawMini() {
    const ctx = this.miniCtx, S = 304, sc = S / (WORLD * 2);
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(this.baseMap, 0, 0);
    const mx = x => (x + WORLD) * sc, my = z => (z + WORLD) * sc;
    for (const c of W.crystals) {
      if (c.got) continue;
      ctx.fillStyle = '#4de8ff';
      ctx.beginPath(); ctx.arc(mx(c.x), my(c.z), 4.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,40,80,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (W.snowmobile && W.snowmobile.g.visible) {
      ctx.fillStyle = '#ff5a36'; ctx.fillRect(mx(W.snowmobile.x) - 4, my(W.snowmobile.z) - 4, 8, 8);
    }
    if (MIS.id === 'race') {
      W.gates.forEach((g, i) => {
        if (i < MIS.gate) return;
        ctx.fillStyle = i === MIS.gate ? '#ffd23f' : 'rgba(255,210,63,.55)';
        ctx.beginPath(); ctx.arc(mx(g.x), my(g.z), i === MIS.gate ? 6 : 3.5, 0, TAU); ctx.fill();
      });
    }
    if (MIS.id === 'sled') {
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(mx(VILLAGE.x), my(VILLAGE.z), 9 + Math.sin(G.time * 5) * 3, 0, TAU); ctx.stroke();
    }
    for (const l of W.lifts) {
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0a1424'; ctx.lineWidth = 2;
      for (const pt of [l.a3, l.b3]) {
        ctx.beginPath(); ctx.arc(mx(pt.x), my(pt.z), 4.5, 0, TAU); ctx.fill(); ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (const n of NPCS) { ctx.beginPath(); ctx.arc(mx(n.m.root.position.x), my(n.m.root.position.z), 2.2, 0, TAU); ctx.fill(); }
    const px = mx(P.x), py = my(P.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI - P.yaw);
    ctx.fillStyle = '#ff5a36'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9, 10); ctx.lineTo(0, 5); ctx.lineTo(-9, 10); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  },

  updateMissionUI(dt) {
    const bar = $id('missionBar');
    if (!MIS.id) { if (!bar.classList.contains('hidden')) bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    const d = MISSION_DEFS[MIS.id];
    $id('misName').textContent = `${d.icon} ${d.name}`;
    let info = '';
    if (MIS.id === 'race') info = `旗门 ${MIS.gate}/12 · ${MIS.t.toFixed(1)}s`;
    else if (MIS.id === 'treasure') info = `雪晶 ${MIS.got}/12 · ${MIS.t.toFixed(1)}s`;
    else if (MIS.id === 'trick') info = `${Math.min(5000, Math.max(0, G.score - MIS.baseScore))}/5000 分 · 剩 ${Math.max(0, MIS.limit - MIS.t).toFixed(0)}s`;
    else if (MIS.id === 'sled') info = `距小镇 ${Math.round(Math.hypot(P.x - VILLAGE.x, P.z - VILLAGE.z))} m · 剩 ${Math.max(0, MIS.limit - MIS.t).toFixed(0)}s`;
    else if (MIS.id === 'ice') info = `漂移 ${MIS.got || 0}/3 圈 · ${(Math.min(1, (MIS.spin || 0) / (Math.PI * 2)) * 0.5 * 100).toFixed(0)}% · 剩 ${Math.max(0, MIS.limit - MIS.t).toFixed(0)}s`;
    $id('misInfo').textContent = info;
  },

  /* ---------- 更新任务逻辑（由主循环调用） ---------- */
  tickMission(dt) {
    if (!MIS.id || !G.started || G.paused) return;
    MIS.t += dt;
    if (MIS.id === 'race') {
      const g = W.gates[MIS.gate];
      if (g) {
        const d = Math.hypot(P.x - g.x, P.z - g.z);
        if (d < 13) {
          g.passed = true; MIS.gate++; sfxDing(720 + MIS.gate * 30, 0.28);
          if (MIS.gate >= W.gates.length) {
            const t = MIS.t; if (!G.best.race || t < G.best.race) G.best.race = t; this.saveBest();
            HUD.toast(`🏁 完赛！用时 ${t.toFixed(1)} 秒`, '#ffd23f'); sfxDing(880, 0.35);
            G.score += 1000; HUD.endMission(null);
          } else HUD.toast(`旗门 ${MIS.gate}/12  ✓`, '#7dffb0');
        }
      }
    } else if (MIS.id === 'treasure') {
      for (const c of W.crystals) {
        if (!c.got && Math.hypot(P.x - c.x, P.z - c.z) < 4.2 && Math.abs(P.y - c.y) < 6) {
          c.got = true; c.g.visible = false; MIS.got++; G.score += 150; sfxDing(880 + MIS.got * 40, 0.3);
          spawnSpray(c.x, c.y - 1, c.z, 0, 2.5, 0, 20);
          if (MIS.got >= W.crystals.length) {
            const t = MIS.t; if (!G.best.treasure || t < G.best.treasure) G.best.treasure = t; this.saveBest();
            HUD.toast(`💎 全部收集！用时 ${t.toFixed(1)} 秒`, '#4de8ff'); G.score += 1000;
            HUD.endMission(null);
          } else HUD.toast(`雪晶 ${MIS.got}/12  +150`, '#4de8ff');
        }
      }
      if (MIS.t > MIS.limit) HUD.endMission('时间到，寻宝失败');
    } else if (MIS.id === 'trick') {
      const gained = G.score - MIS.baseScore;
      if (gained >= 5000) {
        if (!G.best.trick || gained > G.best.trick) G.best.trick = gained; this.saveBest();
        HUD.toast(`🤸 花式大赛达标！${gained} 分`, '#ffd23f'); sfxDing(990, 0.4);
        HUD.endMission(null);
      } else if (MIS.t > MIS.limit) HUD.endMission(`时间到，${gained}/5000 分`);
    } else if (MIS.id === 'ice') {
      const lf = lakeF(P.x, P.z);
      if (lf > 0.5 && P.speed > 5) {
        let dy = P.yaw - MIS.lastYaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
        MIS.spin = (MIS.spin || 0) + Math.abs(dy);
        if (MIS.spin >= Math.PI * 2) {
          MIS.spin -= Math.PI * 2; MIS.got++;
          sfxDing(720 + MIS.got * 80, 0.3);
          if (MIS.got >= 3) {
            const t = MIS.t; if (!G.best.ice || t < G.best.ice) G.best.ice = t; this.saveBest();
            HUD.toast(`🧊 冰湖漂移王！3 圈用时 ${t.toFixed(1)} 秒`, '#7dffb0'); sfxDing(980, 0.4);
            G.score += 1500; HUD.endMission(null);
          } else HUD.toast(`🧊 漂移圈 ${MIS.got}/3  ✓`, '#7dffb0');
        }
      }
      MIS.lastYaw = P.yaw;
      if (MIS.t > MIS.limit) HUD.endMission('时间到，冰湖漂移失败');
    } else if (MIS.id === 'sled') {
      if (Math.hypot(P.x - VILLAGE.x, P.z - VILLAGE.z) < 30) {
        const t = MIS.t; if (!G.best.sled || t < G.best.sled) G.best.sled = t; this.saveBest();
        HUD.toast(`🛷 雪橇狂飙完成！用时 ${t.toFixed(1)} 秒`, '#ffd23f'); sfxDing(880, 0.35);
        G.score += 1200; HUD.endMission(null);
      } else if (MIS.t > MIS.limit) HUD.endMission('时间到，雪橇挑战失败');
    }
  },

  endMission(msg) {
    if (MIS.id) {
      for (const g of W.gates) { g.g.visible = false; g.passed = false; }
    }
    MIS.id = null; MIS.t = 0; MIS.gate = 0; MIS.got = 0; MIS.spin = 0;
    $id('missionBar').classList.add('hidden');
    if (msg) HUD.toast(msg, '#ffb35e');
  },
};

/* ---------- 任务启动 ---------- */
function startMission(id) {
  if (!G.started) return;
  HUD.endMission(null);
  for (const g of W.gates) { g.g.visible = false; g.passed = false; }
  if (id === 'race') {
    placePlayer(0); setRide(G.ride === 'moto' ? 'ski' : G.ride);
    MIS.id = 'race'; MIS.t = 0; MIS.gate = 0;
    W.gates.forEach(g => { g.g.visible = true; });
    HUD.toast('🏁 云顶速降赛 · 出发！', '#ffd23f');
  } else if (id === 'treasure') {
    for (const c of W.crystals) { c.got = false; c.g.visible = true; }
    placePlayer(0);
    MIS.id = 'treasure'; MIS.t = 0; MIS.limit = MISSION_DEFS.treasure.limit; MIS.got = 0;
    HUD.toast('💎 雪晶寻宝 · 12 颗雪晶已刷新', '#4de8ff');
  } else if (id === 'trick') {
    placePlayer(1);
    MIS.id = 'trick'; MIS.t = 0; MIS.limit = MISSION_DEFS.trick.limit; MIS.baseScore = G.score;
    HUD.toast('🤸 花式大赛 · 90 秒 5000 分！', '#ffd23f');
  } else if (id === 'sled') {
    setRide('sled'); placePlayer(0);
    MIS.id = 'sled'; MIS.t = 0; MIS.limit = MISSION_DEFS.sled.limit;
    HUD.toast('🛷 雪橇狂飙 · 冲回小镇！', '#ffd23f');
  } else if (id === 'ice') {
    if (G.ride === 'moto') setRide('board');
    placePlayer(4);
    MIS.id = 'ice'; MIS.t = 0; MIS.limit = MISSION_DEFS.ice.limit; MIS.got = 0; MIS.spin = 0; MIS.lastYaw = P.yaw;
    HUD.toast('🧊 冰湖漂移 · 滑进镜冰湖转 3 个 360°！', '#8fe6ff');
  }
  sfxDing(660, 0.25);
}

/* ---------- 通用互动（缆车 / 雪地摩托） ---------- */
function interactAction() {
  if (!G.started || G.paused) return;
  if (G.sport === 'foot') { if (window.footInteract) footInteract(); return; }
  if (G.sport === 'skydive') { if (window.skyToggleCanopy) skyToggleCanopy(); return; }   // v3.7：伞降 ↔ 收伞俯冲 切换
  if (G.sport === 'paraglide' && P.pgPhase === 'fly') { if (window.pgToggleCanopy) pgToggleCanopy(); return; }
  // v3.8.1：雪域里“所有器具都能直接下车”
  //   · 骑着雪地摩托：F 永远是下车（不再被缆车站台抢走按键——以前在站台按 F 会被吊上缆车，下不来）
  //   · 其他雪具：靠近缆车站台时 F 先坐缆车，不靠近站台时 F = 脱板下车切雪山徒步
  if (G.sport === 'snow' && window.snowDismount && !P.lift && G.ride === 'moto') { if (snowDismount()) return; }
  if (tryBoardLift()) return;
  if (mountSnowmobile()) return;
  if (G.sport === 'snow' && window.snowDismount) { snowDismount(); return; }
}

/* 全局导出：各模块里都有 if (window.HUD) HUD.toast(...) 这类守卫，const 声明不会自动挂到 window 上，必须显式导出 */
window.HUD = HUD; window.MIS = MIS;
