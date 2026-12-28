# 雪境狂飙 SNOWRUSH

一个自己写的 3D 开放雪山极限运动游戏，**单文件 HTML**（Three.js r149 内联、贴图 base64 内嵌），断网也能玩；同一份 `index.html` 直接打成 **安卓 APK**。

现在有 **3 张地图 / 3 类运动**：雪山滑雪场、绝壁攀岩、翼装峡谷。

![标题页 · 地图选择](docs/screenshots/06-title-map-select.jpg)

| 雪山滑雪场 | 绝壁攀岩 |
| --- | --- |
| ![](docs/screenshots/01-slopes.jpg) | ![](docs/screenshots/02-climbing-wall.jpg) |

| 翼装起飞台 | 翼装峡谷飞行 |
| --- | --- |
| ![](docs/screenshots/04-wingsuit-launch.jpg) | ![](docs/screenshots/05-wingsuit-flight.jpg) |

## 玩法

### 🏔 雪山滑雪场
- 6 种雪具：双板、单板、雪橇、滑板、雪地摩托、雪圈，每种有自己的极速、转向率、抓地力。
- 开放地形：300×300 解析地形网格，压雪道、裸岩、镜冰湖（`LAKE`）三种材质按坡度与噪声过渡；6 条雪道、缆车、跳台、雪崩晶体、任务点散布其中。
- 挑战任务：竞速（race）、寻宝（treasure）、花式（trick）、雪橇（sled）、冰湖漂移（ice）。
- 时段 / 天气：4 个时段 × 3 种天气，程序化天空、极光、云影。

### 🧗 绝壁攀岩
- 46 m 宽 × 110 m 高的岩壁，约 330 个彩色岩点（低面数八面体，省顶点），每 22 m 一个带金属环的雪檐锚点，顶部平台 + 旗 + 奖杯。
- 操作：横移 / 上爬 / 下退 / 抓跳（带 0.35 s 输入缓冲）/ 冲刺；冲刺与上爬消耗体力，体力见海拔栏。
- 体力耗尽会被退回上一个锚点并回一点体力；登顶 +2500 分并记录最快用时（`G.best.climb`）。
- 人物有交替抬手抬腿的攀爬姿势，登顶后切换站姿。

### 🪂 翼装峡谷
- 719 m 山顶建了一座 22 m 钢架起飞塔（木屋基座 + 斜撑 + 雪顶甲板 + 前伸跳台），塔前 14 个金色发光穿环沿中性滑翔轨迹一路铺到山谷。
- 操作：台上按跳跃起飞 → 左右转向（带滚转）→ 上推拉起 / 下拉俯冲 / 加速冲刺。
- 速度模型：目标速度由俯仰角决定（`26 + 42·sin(pitch)`，冲刺再 +24），失速下限 13 m/s，上限 70 m/s；下沉率随速度变化，滑得越快掉得越少。
- 穿环 +200 并变灰；落地判定：拉起减速到 25 m/s 以下 = 安全着陆 +1200；硬撞 = 摔回起飞台。
- 追尾相机随速度拉远、FOV 变宽。

## 更新日志（最近）

**v1.8.0**
- 修：攀岩 / 翼装地图不再显示「选择你的雪具」——开始界面换成一行运动说明（「🧗 绝壁攀岩 · 不需要载具，空手攀爬」/「🪂 翼装峡谷 · 穿戴翼装，不需要载具」），暂停菜单的载具段整块收起，切图即刻生效。
- 修：**落差腾空**。旧的腾空判定要求「单帧掉 0.75 m 以上」，在平滑陡坡上永远不成立，所以冲出大落差也贴地滑。现在改成「弹道 vs 地面」比较：先按当前竖直速度飞一帧抛物线，若落点低于脚下地形，就真起飞（继承竖直速度，大落差先抬一下），实测从 1.5 m 落差的岩石冲下可滞空 1.6 s、离地 4.5 m。
- 修：**远景雾 / 远山**。地平线那条「白带」来自天空云层平面投影在低仰角被拉成一条线（分母钳制 + 第三层 fbm + 低角度淡出），已消；远景环细分 220×18 → 640×28，加中频山脊、片元中频细节法线，白条纹远山变成锯齿雪峰；雾密度整体降约 25%（`FogExp2` 0.0003 → 0.00019），远景加高度分层的大气透视（山脚浓、峰顶透）。

**v1.7.0** 三张地图：雪山滑雪场 / 绝壁攀岩 / 翼装峡谷，标题页与暂停菜单都能切。

## 操作

**键盘**：A/D 或 ←/→ 转向 · W/↑ 压低加速（攀岩=上爬、翼装=拉起）· S/↓ 刹车（攀岩=下退、翼装=俯冲）· 空格 蓄力跳 / 抓跳 / 起飞 · Shift 加速冲刺 · Q/E 转体 · Z/X 空翻 · C 抓板 · B 翻板 · F 缆车 · V 视角 · T 时段 · Y 天气 · R 回出生点（按地图回到岩壁底 / 塔顶）· M 静音 · Esc/P 暂停。

**触屏**：左半屏摇杆移动（往左就往左），右半屏第二摇杆转视角；右下按钮：蓄力跳 / 抓板 / 转体 / 空翻 / 加速 / 刹车 / 缆车 / 暂停。

**地图切换**：标题页与暂停菜单都有「地图 / 极限运动」一行，局内切换会重摆出生点与人物外观（非雪上模式自动隐藏雪具与雪杖、隐藏只画雪山的小地图）。

## 画质 / 帧率

- 画质档：`auto`（按设备自动）/ `4k` / `2k` / `1.5k`（旧称 high）/ `lite`（低配）/ `ink`（墨水屏黑白）。
- 帧率上限：不限 / 240 / 120 / 60；墨水屏档默认锁 60 Hz。
- 右上角实时面板：FPS、每帧毫秒、渲染分辨率、估算刷新率、缩放比例、56 柱帧率图（暂停菜单可关）。
- 低端机自动进 `lite`（`deviceMemory ≤ 3GB` 或 `hardwareConcurrency ≤ 4`），墨水屏按 UA（onyx / boox / hanvon / inkos 等）自动进 `ink`；选择记进 `localStorage`（`snowrush_qual_v1`）。

## 构建

只依赖 Python 3（生成内嵌贴图与单文件包）：

```bash
python3 build.py            # src/*.js + vendor/three.min.js → dist/index.html
```

产物 `dist/index.html` 约 7.7 MB，双击即可在桌面浏览器里玩（需支持 WebGL）。

### 打安卓 APK

`apk/` 是一个极简 WebView 壳（原生 Java + `aapt`/`ecj`/`d8`/`zipalign`/`apksigner`，不依赖 Gradle）：

```bash
cp dist/index.html apk/assets/index.html
cd apk && ANDROID_HOME=/path/to/android-sdk ./build_apk.sh
```

`build_apk.sh` 会在缺少 `debug.keystore` 时自动用 `keytool` 生成一个调试签名，产物落在 `dist/`。壳工程要点：`minSdk 24`、`sensorLandscape` 横屏、硬件加速开、`file:///android_asset/index.html` 加载、返回键回调 `window.__handleBack`。

## 目录

```
src/
  00_boot.js          全局常量、地形高度函数 terrainH/lakeF、载具表 RIDES、输入状态
  05_post.js          后期处理
  07_assets.js        材质资源装配
  08_tex.js           贴图 / 程序化纹理
  10_world.js         地形、森林、岩石、村落、跳台、冰湖、缆车、晶体、粒子
  20_rider.js         人物骨架与载具建模、姿势机 poseRider、玩家物理 updatePlayer
  25_physics.js       碰撞与雪雾
  35_sports.js        多地图系统：攀岩 buildClimbZone/updateClimb、翼装 buildWingZone/updateWingsuit
  30_hud.js           HUD、开始/暂停菜单、任务系统、触屏绑定
  40_main.js          相机、画质档、主循环、键盘绑定、启动
  index.template.html 页面骨架与 CSS（含触屏按钮、开始界面、暂停卡）
  tex/                雪 / 岩 / 崖 / 木 / 松 贴图（构建时内嵌成 base64）
vendor/three.min.js   Three.js r149
build.py              构建脚本
apk/                  安卓壳工程与打包脚本
tools/                无头 Chromium 自测脚本（Playwright）
docs/screenshots/     README 用截图
```

## 技术说明

- 单文件策略：`build.py` 把 `vendor/three.min.js`、`src/06_embed.js`（由 `src/tex` 现生成的 base64 贴图）、`src/07_assets.js` 与各模块 JS 依次注入模板占位符，输出一个 `index.html`；安卓壳直接塞进 assets，网页与 APK 内容逐字节一致（可用 md5 校验）。
- 地形是解析函数 `terrainH(x, z)`，物理、贴地阴影、相机、建筑摆放全部共用，不做烘焙。
- 攀岩与翼装不复用滑雪物理，而是各自独立的 `updateClimb` / `updateWingsuit` + `updateSportCamera`，主循环按 `G.sport` 分支。
- 输入统一走 `KEYS`（键盘）与 `TOUCH`（触屏），`P.jumpBufT` 做跳跃输入缓冲，避免手机上一帧内按下抬起被吞。

## 已知限制

- `tools/` 下的截图与逻辑自测跑在云主机无头 Chromium（SwiftShader 软件渲染）里，**帧率数据不代表真机**；真机 2K/240Hz、低配档、墨水屏 60Hz 的实际表现需要用手机验证。
- 还没有音乐（只有 WebAudio 合成的音效）；没有联网、没有存档云同步。
- iOS 壳工程在 `ios/`（WKWebView + XcodeGen），属于早期实验，未随本仓库持续维护。

## 致谢与许可

- [Three.js](https://threejs.org) r149，MIT。
- 代码与游戏设计：本项目作者，**MIT License**（见 [LICENSE](LICENSE)）。
- `src/tex/` 里的贴图是开发期找的占位素材，**不在 MIT 授权范围内**，见 [NOTICE.md](NOTICE.md) 与 [src/tex/README.md](src/tex/README.md)；商用或再分发前请换成自己的素材。
