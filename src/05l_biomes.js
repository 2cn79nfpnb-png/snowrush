/* =====================================================================
 * 极限运动模拟器 XTREME — 05l 生态大地图（苍翠草原 / 远古森林）
 *   · 两张全新大地图：起伏丘陵 + 湖泊水域（可游泳 / 跳水）+ 可爬可砍的大树
 *   · 按需懒加载（第一次进入才建地形网格），离开时整组显隐切换
 *   · 世界拾取物：自行车 / 越野摩托 / 雪橇 / 滑翔机 / 翼装 / 滑翔伞 / 长剑
 * ===================================================================== */

function biomeOf(mapId) { return mapId === 'grass' ? 'grass' : mapId === 'forest' ? 'forest' : 'snow'; }
function terrainFnOf(biome) { return biome === 'grass' ? terrainH_grass : biome === 'forest' ? terrainH_forest : terrainH_snow; }

/* ---------------- 草原：起伏丘陵 + 镜月湖 + 风车山 + 花海 + 巨石阵 + 跳水崖 ---------------- */
const B_GRASS_SPAWN = { x: 20, z: 980, yaw: Math.PI };
const B_GRASS_LAKE = { x: 180, z: 320, r: 205, wy: 47, planeR: 208 };
const B_GRASS_PEAK = { x: -520, z: -380 };
const B_GRASS_FIELD = { x: -180, z: 560 };
const B_GRASS_STONES = { x: 500, z: -120 };
const B_GRASS_CLIFF = { x: 24, z: 318, top: 73 };

function terrainH_grass(x, z) {
  let h = 62 + (fbm(x * 0.00072 + 3.1, z * 0.00072 - 1.7, 4) - 0.45) * 150;
  h += (fbm(x * 0.0030 - 7.7, z * 0.0030 + 2.2, 3) - 0.5) * 24;
  const dP = Math.hypot(x - B_GRASS_PEAK.x, z - B_GRASS_PEAK.z);
  h += 150 * Math.exp(-(dP * dP) / (2 * 300 * 300));
  // v3.10：三座新雪峰（和雪原同属一片雪世界，可直接飞过来）
  h += peakBump(x, z, 560, 620, 215, 240);
  h += peakBump(x, z, -760, 520, 205, 235);
  h += peakBump(x, z, 700, -760, 230, 245);
  const dL = Math.hypot(x - B_GRASS_LAKE.x, z - B_GRASS_LAKE.z);
  const lf = 1 - smoothstep(B_GRASS_LAKE.r * 0.68, B_GRASS_LAKE.r * 1.10, dL);
  h = lerp(h, B_GRASS_LAKE.wy - 8, lf);
  const dC = Math.hypot(x - B_GRASS_CLIFF.x, z - B_GRASS_CLIFF.z);
  const cf = 1 - smoothstep(21, 24.5, dC);
  if (cf > 0) h = Math.max(h, lerp(h, B_GRASS_CLIFF.top, cf));
  const dS = Math.hypot(x - B_GRASS_SPAWN.x, z - B_GRASS_SPAWN.z);
  h = lerp(h, 76, (1 - smoothstep(60, 200, dS)) * 0.92);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 1486) h = lerp(h, 16, smoothstep(1486, 1528, edge));   // v3.10：衔接带收窄到最外 50 m（v3.7 的 160 m 平环从地面看像一圈突兀的浅蓝"墙"），三图边界仍等高无缝
  return h;
}

/* ---------------- 森林：密林丘陵 + 林中湖 + 古树王高地 + 瞭望山 + 瀑布崖 ---------------- */
const B_FOREST_SPAWN = { x: 40, z: 900, yaw: Math.PI };
const B_FOREST_LAKE = { x: -300, z: 300, r: 175, wy: 56, planeR: 180 };
const B_FOREST_CLIFF = { x: -140, z: 296, top: 86 };
const B_FOREST_KING = { x: 430, z: -330 };
const B_FOREST_HILL = { x: 250, z: -650 };

function terrainH_forest(x, z) {
  let h = 84 + (fbm(x * 0.00085 - 4.1, z * 0.00085 + 6.3, 4) - 0.45) * 160;
  h += (fbm(x * 0.0036 + 1.3, z * 0.0036 - 8.8, 3) - 0.5) * 26;
  const dK = Math.hypot(x - B_FOREST_KING.x, z - B_FOREST_KING.z);
  h += 120 * Math.exp(-(dK * dK) / (2 * 260 * 260));
  const dH = Math.hypot(x - B_FOREST_HILL.x, z - B_FOREST_HILL.z);
  h += 170 * Math.exp(-(dH * dH) / (2 * 280 * 280));
  // v3.10：三座新雪峰（和雪原同属一片雪世界，可直接飞过来）
  h += peakBump(x, z, 600, 560, 220, 240);
  h += peakBump(x, z, -780, -560, 230, 250);
  h += peakBump(x, z, -80, -1060, 215, 230);
  const dL = Math.hypot(x - B_FOREST_LAKE.x, z - B_FOREST_LAKE.z);
  const lf = 1 - smoothstep(B_FOREST_LAKE.r * 0.66, B_FOREST_LAKE.r * 1.10, dL);
  h = lerp(h, B_FOREST_LAKE.wy - 8, lf);
  const dC = Math.hypot(x - B_FOREST_CLIFF.x, z - B_FOREST_CLIFF.z);
  const cf = 1 - smoothstep(19, 22.5, dC);
  if (cf > 0) h = Math.max(h, lerp(h, B_FOREST_CLIFF.top, cf));
  const dS = Math.hypot(x - B_FOREST_SPAWN.x, z - B_FOREST_SPAWN.z);
  h = lerp(h, 86, (1 - smoothstep(55, 190, dS)) * 0.92);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  if (edge > 1486) h = lerp(h, 16, smoothstep(1486, 1528, edge));   // v3.10：衔接带收窄到最外 50 m（v3.7 的 160 m 平环从地面看像一圈突兀的浅蓝"墙"），三图边界仍等高无缝
  return h;
}

/* ---------------- v3.3 全局面板：水波 / 草丛 / 云影共用同一个动画时间 ---------------- */
W.envU = W.envU || { uTime: { value: 0 } };

/* ---------------- 水域查询 ---------------- */
function waterDef(biome) { return biome === 'grass' ? B_GRASS_LAKE : biome === 'forest' ? B_FOREST_LAKE : null; }
function isWaterAt(x, z, biome) {
  const b = biome || biomeOf(G.map);
  const w = waterDef(b); if (!w) return false;
  if (Math.hypot(x - w.x, z - w.z) > w.r * 1.3) return false;
  return terrainFnOf(b)(x, z) < w.wy - 0.25;
}

/* ---------------- 运行数据 ---------------- */
const BIOME = { built: {}, terrain: {}, water: {}, objs: {}, trees: {}, items: {}, thermals: {}, bigCount: 0 };
/* 草原 / 森林的热气流柱（位置 x,z；h = 柱高；lift = 核心上升 m/s）——给滑翔伞爬升用 */
const BIOME_TH = {
  grass: [
    { x: 37, z: 318, r: 42, lift: 4.8, h: 250 },      // 镜月湖跳水崖上空
    { x: 37, z: 392, r: 46, lift: 4.2, h: 210 },      // 湖面上空
    { x: 20, z: 980, r: 36, lift: 4.0, h: 160 },      // 牧场营地
    { x: -180, z: 560, r: 40, lift: 4.2, h: 190 },    // 花海
    { x: -520, z: -380, r: 44, lift: 5.2, h: 280 },   // 风车山
    { x: 500, z: -120, r: 40, lift: 4.4, h: 220 },    // 巨石阵
  ],
  forest: [
    { x: -140, z: 296, r: 42, lift: 4.8, h: 250 },    // 瀑布崖上空
    { x: -300, z: 300, r: 46, lift: 4.2, h: 220 },    // 林中湖上空
    { x: 40, z: 900, r: 36, lift: 4.0, h: 160 },      // 林间营地
    { x: 430, z: -330, r: 44, lift: 5.0, h: 270 },    // 古树王高地
    { x: 250, z: -650, r: 44, lift: 5.2, h: 290 },    // 瞭望山
  ],
};
function buildBiomeThermals(biome) {
  const defs = BIOME_TH[biome]; if (!defs || !defs.length) return null;
  const tex = (typeof getThermalTex === 'function') ? getThermalTex() : null; if (!tex) return null;
  const tf = terrainFnOf(biome);
  const g = new THREE.Group(); W.scene.add(g);
  const list = [];
  for (const d of defs) {
    const top = tf(d.x, d.z) + 10 + d.h;
    list.push(_freeThermal({ x: d.x, z: d.z, r: d.r, lift: d.lift, top }, tex.dotTex, tex.colTex, g));
  }
  BIOME.thermals[biome] = list;
  return g;
}
/* 本地图热气流抬升（滑翔伞用；草原/森林） */
function biomeLiftAt(b, x, z, y) {
  const list = BIOME.thermals[b]; let lift = 0; if (!list) return 0;
  for (const th of list) {
    const d = Math.hypot(x - th.x, z - th.z);
    if (d < th.r * 1.06) {
      const core = smoothstep(th.r * 1.04, th.r * 0.45, d);
      const hf = 1 - smoothstep(th.top - 28, th.top + 4, y);
      const l = th.lift * core * Math.max(0, hf);
      if (l > lift) lift = l;
    }
  }
  return lift;
}
const FTREES = { list: [] };   // 正在倒下 / 已倒下的树

/* ---------------- 地形网格（草地着色器） ---------------- */
function buildBiomeTerrainMesh(biome) {
  const tf = terrainFnOf(biome);
  const N = 250, S = (WORLD * 2) / N;
  const vcount = (N + 1) * (N + 1);
  const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), col = new Float32Array(vcount * 3);
  let p = 0;
  const wd = waterDef(biome);
  for (let iz = 0; iz <= N; iz++) {
    const z = -WORLD + iz * S;
    for (let ix = 0; ix <= N; ix++) {
      const x = -WORLD + ix * S;
      const h = tf(x, z);
      const e = S * 0.5;
      const gx = (tf(x + e, z) - tf(x - e, z)) / (2 * e), gz = (tf(x, z + e) - tf(x, z - e)) / (2 * e);
      const l = Math.hypot(gx, 1, gz), ny = 1 / l;
      pos[p * 3] = x; pos[p * 3 + 1] = h; pos[p * 3 + 2] = z;
      nor[p * 3] = -gx / l; nor[p * 3 + 1] = ny; nor[p * 3 + 2] = -gz / l;
      // v3.10 雪地化：顶点色沿用雪原主图编码——雪(亮 r≈0.8+) / 冰岸(浅蓝) / 岩石(暗 r=0.26)
      const n1 = fbm(x * 0.011 + 1.3, z * 0.011 - 2.1, 3);
      const n2 = fbm(x * 0.05 - 4.4, z * 0.05 + 7.7, 2);
      let r = 0.80 + (n1 - 0.5) * 0.08 + (n2 - 0.5) * 0.04;
      let g = 0.88 + (n1 - 0.5) * 0.06;
      let b = 0.99;
      const rockF = (1 - smoothstep(0.55, 0.78, ny)) * smoothstep(0.35, 0.62, fbm(x * 0.012 - 5.3, z * 0.012 + 2.2, 2) + (1 - ny) * 1.6);
      r = lerp(r, 0.26, rockF); g = lerp(g, 0.29, rockF); b = lerp(b, 0.36, rockF);
      if (wd) {
        const dW = Math.hypot(x - wd.x, z - wd.z);
        const shoreF = (1 - smoothstep(wd.wy + 0.3, wd.wy + 4.2, h)) * (dW < wd.r * 1.42 ? 1 : 0);
        r = lerp(r, 0.76, shoreF); g = lerp(g, 0.86, shoreF); b = lerp(b, 0.97, shoreF);   // v3.10：冰岸只带一点冷蓝，接近雪白——不再是一条扎眼的蓝色湖盆带
      }
      col[p * 3] = r; col[p * 3 + 1] = g; col[p * 3 + 2] = b;
      p++;
    }
  }
  const idx = new Uint32Array(N * N * 6);
  let k = 0;
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const a = iz * (N + 1) + ix, b2 = a + 1, c = a + (N + 1), d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b2; idx[k++] = b2; idx[k++] = c; idx[k++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();

  const tu = W.terrainU || {};
  const detail = W.detailTex || (W.detailTex = {
    snow: ASSETS.snow, snowN: ASSETS.snowN, rock: ASSETS.cliff, rockN: ASSETS.cliffN,
  });
  const u = {
    uSnowMap: { value: detail.snow || ASSETS.snow },
    uSnowNrm: { value: detail.snowN || ASSETS.snow },
    uCliffMap: { value: detail.rock || ASSETS.cliff },
    uCliffNrm: { value: detail.rockN || ASSETS.cliff },
    uSunDir: tu.uSunDir || { value: new THREE.Vector3(0.4, 0.7, -0.5).normalize() },
    uSunCol: tu.uSunCol || { value: new THREE.Color(1, 0.96, 0.88) },
    uNight: tu.uNight || { value: 0 },
    uTime: W.envU.uTime,
  };
  // v3.10 雪地化：和雪原主图同款高清雪地 / 雪岩贴图 + 派生法线 + 冰晶闪点 + 流动云影
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.22 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vWPos;\nvarying vec3 vWNrm;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vWNrm = normalize(mat3(modelMatrix) * objectNormal);'
    );
    sh.fragmentShader = 'uniform sampler2D uSnowMap;\nuniform sampler2D uSnowNrm;\nuniform sampler2D uCliffMap;\nuniform sampler2D uCliffNrm;\nuniform vec3 uSunDir;\nuniform vec3 uSunCol;\nuniform float uNight;\nuniform float uTime;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 tUV = vWPos.xz;
        float rockMask = 1.0 - smoothstep(0.34, 0.52, vColor.r);
        vec2 suv1 = tUV * 0.045;
        vec2 suv2 = tUV * 0.21 + vec2(0.37, 0.11);
        vec3 s1 = texture2D(uSnowMap, suv1).rgb;
        vec3 s2 = texture2D(uSnowMap, suv2).rgb;
        vec3 snowTex = mix(s1, s2, 0.38);
        vec2 ruv = vec2(tUV.x * 0.060 + vWPos.y * 0.050, tUV.y * 0.060 - vWPos.y * 0.012);
        vec3 cTex = texture2D(uCliffMap, ruv).rgb;
        vec3 cTex2 = texture2D(uCliffMap, ruv * 2.6 + vec2(0.21, 0.63)).rgb;
        vec3 cliffTex = mix(cTex, cTex2, 0.30);
        vec3 snowAlbedo = vColor.rgb * mix(vec3(0.72), snowTex * vec3(1.05, 1.06, 1.09), 0.88);
        vec3 rockAlbedo = mix(vColor.rgb, cliffTex * vec3(1.12, 1.09, 1.05), 0.84);
        diffuseColor.rgb = mix(snowAlbedo, rockAlbedo, rockMask);
        // 冰岸 / 压雪道：略偏冷、更紧实
        float tFl = smoothstep(0.76, 0.86, vColor.r) * (1.0 - rockMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.90, 0.95, 1.04), tFl * 0.60);
        // 流动云影：大尺度明暗斑块缓慢飘过雪面
        float cl1 = sin(vWPos.x * 0.0042 + uTime * 0.028 + sin(vWPos.z * 0.0057 + uTime * 0.019) * 1.7) * 0.5 + 0.5;
        float cl2 = sin(vWPos.z * 0.0036 - uTime * 0.024 + vWPos.x * 0.0027) * 0.5 + 0.5;
        float csun = smoothstep(0.26, 0.72, cl1 * 0.62 + cl2 * 0.38);
        diffuseColor.rgb *= mix(0.84, 1.06, csun);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.58 + 0.22 * (1.0 - s1.b), 0.90, rockMask);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sn1 = texture2D(uSnowNrm, suv1).xyz * 2.0 - 1.0;
          vec3 sn2 = texture2D(uSnowNrm, suv2).xyz * 2.0 - 1.0;
          vec3 cn1 = texture2D(uCliffNrm, ruv).xyz * 2.0 - 1.0;
          vec3 cn2 = texture2D(uCliffNrm, ruv * 2.6 + vec2(0.21, 0.63)).xyz * 2.0 - 1.0;
          vec2 sNxy = sn1.xy * 0.80 + sn2.xy * 0.45;
          vec2 cNxy = (cn1.xy + cn2.xy * 0.55) * 1.15;
          vec2 nxy = mix(sNxy, cNxy, rockMask);
          vec3 wn = normalize(vWNrm + vec3(nxy.x, 0.0, nxy.y) * 0.62);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`)
      .replace('#include <output_fragment>', `{
          // 雪面冰晶闪点：随视角闪烁的细碎高光
          vec3 Vw = normalize(cameraPosition - vWPos);
          vec3 snS = texture2D(uSnowNrm, suv2).xyz * 2.0 - 1.0;
          vec3 gN = normalize(vec3(snS.x * 1.4, 1.0, snS.y * 1.4));
          float gl = pow(max(dot(reflect(-normalize(uSunDir), gN), Vw), 0.0), 22.0);
          vec2 sc = vWPos.xz * 1.35 + Vw.xz * 1.6;
          vec2 sf = fract(sc) - 0.5;
          float hs = fract(sin(dot(floor(sc), vec2(127.1, 311.7))) * 43758.5453);
          float sp = step(0.948, hs) * smoothstep(0.30, 0.02, length(sf)) * gl;
          outgoingLight += uSunCol * sp * 3.0 * (1.0 - rockMask) * (1.0 - uNight * 0.88);
        }
        #include <output_fragment>`);
  };
  mat.customProgramCacheKey = () => 'xtreme-biome-snow-v1';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.visible = false;
  W.scene.add(mesh);
  return mesh;
}

/* ---------------- v3.10 远处雪野裙边：地图方框外一直铺到远山脚下 ---------------- */
// 不做这层时，地面地平线和远山山脚之间会露出一条横贯屏幕的浅蓝天底，从地上看就像一面突兀的"墙"
function buildBiomeFarSkirt(biome) {
  const N = 96, ROWS = 6, H = 1500, ROUT = 5300;
  const vc = (N + 1) * (ROWS + 1);
  const pos = new Float32Array(vc * 3), col = new Float32Array(vc * 3);
  const idx = new Uint32Array(N * ROWS * 6);
  let p = 0;
  for (let ia = 0; ia <= N; ia++) {
    const th = (ia / N) * TAU, cx = Math.cos(th), cz = Math.sin(th);
    const rEdge = H / Math.max(Math.abs(cx), Math.abs(cz), 1e-6);
    for (let ir = 0; ir <= ROWS; ir++) {
      const f = ir / ROWS;
      const r = rEdge + (ROUT - rEdge) * Math.pow(f, 1.25);
      const x = cx * r, z = cz * r;
      const nn = fbm(x * 0.0013 + 5.3, z * 0.0013 - 2.1, 3);
      const rise = smoothstep(1600, 3600, r);
      const h = (ir === 0) ? 14.5 : 14.5 + Math.pow(f, 1.4) * (22 + 58 * nn) * rise;
      pos[p * 3] = x; pos[p * 3 + 1] = h; pos[p * 3 + 2] = z;
      const v = 0.79 + (nn - 0.5) * 0.10;
      col[p * 3] = v; col[p * 3 + 1] = 0.88; col[p * 3 + 2] = 0.99;
      p++;
    }
  }
  let k = 0;
  for (let ia = 0; ia < N; ia++) for (let ir = 0; ir < ROWS; ir++) {
    const A = ia * (ROWS + 1) + ir, B = A + 1, C = A + (ROWS + 1), D = C + 1;
    idx[k++] = A; idx[k++] = C; idx[k++] = B; idx[k++] = B; idx[k++] = C; idx[k++] = D;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const mat = BIOME.terrain[biome] ? BIOME.terrain[biome].material : null;
  if (!mat) return null;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = false; mesh.visible = false;
  W.scene.add(mesh);
  return mesh;
}

/* ---------------- 湖水水面（v3.3：自然岸线 / 浅滩渐变 / 岸边浪花 / 动态波纹 / 天空反射） ---------------- */
function buildBiomeWaterMesh(biome) {
  const wd = waterDef(biome);
  const tf = terrainFnOf(biome);
  const R = wd.r * 1.50, N = clamp(Math.round(wd.r * 0.74), 96, 150);
  const step = (R * 2) / N, vc = (N + 1) * (N + 1);
  const pos = new Float32Array(vc * 3), dep = new Float32Array(vc);
  let p = 0;
  for (let iz = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++) {
    const x = wd.x - R + ix * step, z = wd.z - R + iz * step;
    pos[p * 3] = x - wd.x; pos[p * 3 + 1] = 0; pos[p * 3 + 2] = z - wd.z;
    dep[p] = wd.wy - tf(x, z);   // >0：水下深度（m）；<=0：陆地（片元丢弃 → 岸线自然贴合地形）
    p++;
  }
  const idx = new Uint32Array(N * N * 6);
  let k = 0;
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const a = iz * (N + 1) + ix, b = a + 1, c = a + (N + 1), d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aDepth', new THREE.BufferAttribute(dep, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  // v3.10 雪地化：冰湖配色（深蓝湖心 → 浅青冰岸）
  const deep = biome === 'grass' ? new THREE.Color(0x1c4f74) : new THREE.Color(0x173f60);
  const shallow = biome === 'grass' ? new THREE.Color(0x6cb4d6) : new THREE.Color(0x5fa6c8);
  const u = { uTime: W.envU.uTime, uDeep: { value: deep }, uShallow: { value: shallow } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.0, transparent: true, opacity: 1.0, depthWrite: false, envMapIntensity: 0.75 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute float aDepth;\nvarying float vDepth;\nvarying vec3 vWPos;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vDepth = aDepth;\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    sh.fragmentShader = 'uniform float uTime;\nuniform vec3 uDeep;\nuniform vec3 uShallow;\nvarying float vDepth;\nvarying vec3 vWPos;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vDepth < 0.0) discard;   // 岸线：只在湖盆内画水
        float dep = clamp(vDepth / 5.5, 0.0, 1.0);
        float tt = uTime;
        vec2 p = vWPos.xz;
        // 岸边浪花：越靠岸越白，叠加顺水流动的噪声
        float fn = sin(p.x * 0.85 + tt * 1.6 + sin(p.y * 0.55 + tt * 0.85) * 1.4) * 0.5 + sin(p.y * 1.25 - tt * 1.35 + p.x * 0.4) * 0.5;
        float edge = 1.0 - smoothstep(0.0, 1.15, vDepth);
        float foam = smoothstep(0.46, 0.86, edge * (0.70 + 0.34 * fn) + edge * edge * 0.42);
        vec3 wcol = mix(uShallow, uDeep, smoothstep(0.0, 1.0, dep));
        wcol = mix(wcol, vec3(0.84, 0.91, 0.96), foam);
        diffuseColor.rgb = wcol;
        diffuseColor.a = max(mix(0.62, 0.95, smoothstep(0.0, 0.45, dep)), foam);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.15, 0.55, foam);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 p2 = vWPos.xz; float t2 = uTime;
          // 多层交错波纹（解析梯度当法线扰动）：太阳高光和水面晃动靠它
          float gx = cos(p2.x * 0.30 + t2 * 1.05 + sin(p2.y * 0.17 + t2 * 0.6) * 1.6) * 0.55
                   + cos(p2.x * 0.62 - p2.y * 0.41 + t2 * 1.7) * 0.30
                   + cos(p2.x * 1.45 + p2.y * 1.10 - t2 * 2.3) * 0.15;
          float gz = cos(p2.y * 0.34 - t2 * 0.95 + sin(p2.x * 0.19 - t2 * 0.5) * 1.6) * 0.55
                   + cos(p2.y * 0.58 + p2.x * 0.44 - t2 * 1.5) * 0.30
                   + cos(p2.y * 1.52 - p2.x * 1.28 + t2 * 2.1) * 0.15;
          float damp = (0.35 + 0.65 * smoothstep(0.0, 1.2, vDepth)) * (1.0 - 0.7 * foam);
          vec3 wn = normalize(vec3(gx * 0.105 * damp, 1.0, gz * 0.105 * damp));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`)
  };
  mat.customProgramCacheKey = () => 'xtreme-water-v1';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(wd.x, wd.wy, wd.z); mesh.visible = false; mesh.renderOrder = 2; mesh.frustumCulled = false;
  W.scene.add(mesh);
  return [mesh];
}

/* ---------------- 大树（可爬 / 可砍）几何模板 ---------------- */
let _TREE_GEO = null;
function treeGeoTemplates() {
  if (_TREE_GEO) return _TREE_GEO;
  const trunk = paintGeo(new THREE.CylinderGeometry(0.50, 0.88, 16, 9, 5).translate(0, 8, 0), 0xc9a57a);
  // 树根盘
  const root = paintGeo(new THREE.CylinderGeometry(0.92, 1.35, 1.1, 9).translate(0, 0.45, 0), 0xb08f68);
  const tr = mergeGeos([trunk, root]);
  // 树冠：5 团不规则叶簇
  const rng = mulberry32(4242);
  const blobs = [];
  const cols = [0x5f9488, 0x6ea79b, 0x527f74, 0x7fb5a8, 0x69a193];   // v3.10 雪地化：霜绿树冠
  for (let i = 0; i < 6; i++) {
    const g = new THREE.IcosahedronGeometry(3.0 + rng() * 1.3, 1);
    const pos = g.attributes.position; const v = new THREE.Vector3();
    for (let j = 0; j < pos.count; j++) {
      v.fromBufferAttribute(pos, j);
      const k = 0.80 + 0.4 * fbm(v.x * 0.5 + i * 7.1, v.z * 0.5 + v.y * 0.4, 2);
      pos.setXYZ(j, v.x * k * 1.12, v.y * k * 0.82, v.z * k * 1.12);
    }
    g.computeVertexNormals();
    const ang = i / 6 * TAU + rng() * 0.6, rad = i === 0 ? 0 : 2.3 + rng() * 1.3;
    g.translate(Math.sin(ang) * rad, 15.4 + (i === 0 ? 1.2 : rng() * 2.8), Math.cos(ang) * rad);
    blobs.push(paintGeo(g, i === 0 ? 0xe8f4f8 : cols[i % cols.length]));   // 树冠顶积雪
  }
  const ca = mergeGeos(blobs);
  _TREE_GEO = { trunk: tr, canopy: ca };
  return _TREE_GEO;
}
const _TREE_MATS = {};
function treeMats() {
  if (_TREE_MATS.trunk) return _TREE_MATS;
  const wood = ASSETS.wood ? ASSETS.wood.clone() : null;
  if (wood) { wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(2, 6); wood.needsUpdate = true; }
  _TREE_MATS.trunk = new THREE.MeshStandardMaterial({ vertexColors: true, map: wood || null, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.3 });
  _TREE_MATS.leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.3 });
  return _TREE_MATS;
}

/* 简易针叶树（森林氛围林，不可交互）几何 */
function simpleTreeGeo() {
  const trunk = paintGeo(new THREE.CylinderGeometry(0.16, 0.30, 3.4, 6).translate(0, 1.7, 0), 0x4c3a2a);
  const g1 = paintGeo(new THREE.ConeGeometry(2.5, 4.4, 7).translate(0, 4.4, 0), 0x3f6b5e);
  const g2 = paintGeo(new THREE.ConeGeometry(2.0, 3.8, 7).translate(0, 6.7, 0), 0x4c7d6e);
  const g3 = paintGeo(new THREE.ConeGeometry(1.35, 3.0, 7).translate(0, 8.8, 0), 0xe3f2f6);   // v3.10 雪地化：树梢积雪
  return mergeGeos([trunk, g1, g2, g3]);
}

/* ---------------- 大树布点 ---------------- */
function buildBigTrees(biome) {
  const tf = terrainFnOf(biome); const wd = waterDef(biome);
  const rng = mulberry32(biome === 'grass' ? 9101 : 9202);
  const list = [];
  const want = biome === 'grass' ? 13 : 26;
  const sp = biome === 'grass' ? B_GRASS_SPAWN : B_FOREST_SPAWN;
  let guard = 0;
  while (list.length < want && guard++ < 6000) {
    const x = (rng() * 2 - 1) * 1200, z = (rng() * 2 - 1) * 1200;
    const h = tf(x, z);
    if (h < 20) continue;
    if (wd && Math.hypot(x - wd.x, z - wd.z) < wd.r * 1.25) continue;
    if (Math.hypot(x - sp.x, z - sp.z) < 26) continue;
    const cl = biome === 'grass' ? B_GRASS_CLIFF : B_FOREST_CLIFF;
    if (Math.hypot(x - cl.x, z - cl.z) < 42) continue;
    if (biome === 'grass' && Math.hypot(x - B_GRASS_STONES.x, z - B_GRASS_STONES.z) < 40) continue;
    const g = terrainGradOf(tf, x, z); if (Math.hypot(g[0], g[1]) > 0.55) continue;
    let ok = true; for (const t of list) if (Math.hypot(x - t.x, z - t.z) < 46) { ok = false; break; }
    if (!ok) continue;
    const sc = 0.85 + rng() * 0.55;
    list.push({ x, z, y: h - 0.15, sc, rot: rng() * TAU, top: 16 * sc, r: 0.9 * sc, hp: 3, maxHp: 3, alive: true, idx: list.length, shake: 0 });
  }
  const tg = treeGeoTemplates(), tm = treeMats();
  const n = list.length;
  const trunkInst = new THREE.InstancedMesh(tg.trunk, tm.trunk, n);
  const canopyInst = new THREE.InstancedMesh(tg.canopy, tm.leaf, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), pv = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const t = list[i];
    e.set(0, t.rot, 0); q.setFromEuler(e); s.set(t.sc, t.sc, t.sc); pv.set(t.x, t.y, t.z);
    m4.compose(pv, q, s);
    trunkInst.setMatrixAt(i, m4); canopyInst.setMatrixAt(i, m4);
  }
  for (const inst of [trunkInst, canopyInst]) {
    inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false; inst.castShadow = true; inst.receiveShadow = false;
    inst.visible = false; W.scene.add(inst);
  }
  BIOME.trees[biome] = { list, trunkInst, canopyInst, n };
  return BIOME.trees[biome];
}
function terrainGradOf(tf, x, z) { const e = 1.6; return [(tf(x + e, z) - tf(x - e, z)) / (2 * e), (tf(x, z + e) - tf(x, z - e)) / (2 * e)]; }

/* 找离 (x,z) 最近的大树 */
function nearestBigTree(x, z, maxD, biome) {
  const T = BIOME.trees[biome || biomeOf(G.map)]; if (!T) return null;
  let best = null, bd = maxD * maxD;
  for (const t of T.list) {
    if (!t.alive) continue;
    const d2 = (x - t.x) * (x - t.x) + (z - t.z) * (z - t.z);
    if (d2 < bd) { bd = d2; best = t; }
  }
  return best;
}
/* 隐藏一棵树的实例（被砍倒后） */
function hideBigTreeInstance(biome, t) {
  const T = BIOME.trees[biome]; if (!T) return;
  const z = new THREE.Matrix4().makeScale(0, 0, 0); z.setPosition(t.x, -9999, t.z);
  T.trunkInst.setMatrixAt(t.idx, z); T.canopyInst.setMatrixAt(t.idx, z);
  T.trunkInst.instanceMatrix.needsUpdate = true; T.canopyInst.instanceMatrix.needsUpdate = true;
}
/* 砍倒：生成一棵会倒下的动画树 */
function spawnFallingTree(biome, t, dirYaw) {
  const tg = treeGeoTemplates(), tm = treeMats();
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  g.position.set(t.x, t.y, t.z); g.rotation.y = dirYaw;
  g.scale.setScalar(t.sc);
  const tr = new THREE.Mesh(tg.trunk, tm.trunk); tr.castShadow = true;
  const ca = new THREE.Mesh(tg.canopy, tm.leaf); ca.castShadow = true;
  g.add(tr); g.add(ca);
  W.scene.add(g);
  FTREES.list.push({ g, ang: 0.02, w: 0.5, hold: 0, state: 'fall', biome });
  // 木屑粒子
  for (let i = 0; i < 14; i++) if (window.W && W.spray && W.spray.count) {
    const k = W.spray.head; W.spray.head = (W.spray.head + 1) % W.spray.count;
    const Pz = W.spray; const a = Math.random() * TAU, sp = 2 + Math.random() * 5;
    Pz.pos[k * 3] = t.x + (Math.random() - 0.5) * 0.6; Pz.pos[k * 3 + 1] = t.y + 1.2 + Math.random() * 1.0; Pz.pos[k * 3 + 2] = t.z + (Math.random() - 0.5) * 0.6;
    Pz.vel[k * 3] = Math.sin(a) * sp; Pz.vel[k * 3 + 1] = 2.2 + Math.random() * 3.2; Pz.vel[k * 3 + 2] = Math.cos(a) * sp;
    Pz.life[k] = 0.7 + Math.random() * 0.5; Pz._dirty = true;
  }
}
function updateFallingTrees(dt) {
  for (let i = FTREES.list.length - 1; i >= 0; i--) {
    const f = FTREES.list[i];
    if (f.state === 'fall') {
      f.w += 2.6 * dt; f.ang = Math.min(Math.PI / 2 - 0.05, f.ang + f.w * dt);
      f.g.rotation.x = f.ang;
      if (f.ang >= Math.PI / 2 - 0.06) { f.state = 'rest'; f.g.rotation.x = Math.PI / 2 - 0.05; f.g.position.y = f.g.position.y + 0.9; }
    } else {
      f.hold += dt;
      if (f.hold > 12) { f.g.position.y -= dt * 1.6; if (f.hold > 18) { W.scene.remove(f.g); FTREES.list.splice(i, 1); } }
    }
  }
}

/* ---------------- 花草 / 岩石点缀 ---------------- */
function buildBiomeFlora(biome) {
  const tf = terrainFnOf(biome); const wd = waterDef(biome);
  const rng = mulberry32(biome === 'grass' ? 7001 : 7002);
  const g = new THREE.Group(); g.visible = false; W.scene.add(g);
  // v3.10 雪地化：不再有花海，改成零星的雪绒花 / 冰晶花簇
  const fCount = biome === 'grass' ? 360 : 70;
  const fGeo = new THREE.OctahedronGeometry(0.16, 0);
  const fMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.0 });
  // 用 InstancedMesh + 每实例颜色
  const fCols = [0xffffff, 0xdcefff, 0xc9e6ff, 0xeaf7ff, 0xb7d9f4];
  const POSC = [];
  for (let i = 0; i < fCount; i++) {
    let x, z, h;
    if (biome === 'grass' && i < 220) { const a = rng() * TAU, r = Math.sqrt(rng()) * 120; x = B_GRASS_FIELD.x + Math.cos(a) * r; z = B_GRASS_FIELD.z + Math.sin(a) * r; }
    else { x = (rng() * 2 - 1) * 1200; z = (rng() * 2 - 1) * 1200; }
    h = tf(x, z);
    if (wd && Math.hypot(x - wd.x, z - wd.z) < wd.r * 1.15) continue;
    POSC.push([x, h, z]);
  }
  const fInst = new THREE.InstancedMesh(fGeo, fMat, POSC.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pv = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < POSC.length; i++) {
    const [x, h, z] = POSC[i];
    pv.set(x, h + 0.16, z); const sc = 0.7 + rng() * 0.9; s.set(sc, sc * 0.7, sc);
    m4.compose(pv, q, s); fInst.setMatrixAt(i, m4);
    c.set(fCols[Math.floor(rng() * fCols.length)]); fInst.setColorAt(i, c);
  }
  fInst.instanceMatrix.needsUpdate = true; if (fInst.instanceColor) fInst.instanceColor.needsUpdate = true;
  fInst.frustumCulled = false; g.add(fInst);

  // 岩石
  const rGeo = makeRockGeo(11, biome === 'grass' ? 0x5d6157 : 0x4c5158);
  const rMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 });
  const rItems = [];
  let guard = 0;
  while (rItems.length < (biome === 'grass' ? 46 : 60) && guard++ < 4000) {
    const x = (rng() * 2 - 1) * 1250, z = (rng() * 2 - 1) * 1250, h = tf(x, z);
    if (h < 20) continue;
    if (wd && Math.hypot(x - wd.x, z - wd.z) < wd.r * 1.2) continue;
    rItems.push([x, h, z, 0.6 + rng() * 1.8, rng() * TAU]);
  }
  const rInst = new THREE.InstancedMesh(rGeo, rMat, rItems.length);
  for (let i = 0; i < rItems.length; i++) {
    const [x, h, z, sc, ry] = rItems[i];
    q.setFromEuler(new THREE.Euler(0, ry, 0)); s.set(sc, sc * (0.8 + rng() * 0.4), sc); pv.set(x, h - 0.25 * sc, z);
    m4.compose(pv, q, s); rInst.setMatrixAt(i, m4);
  }
  rInst.instanceMatrix.needsUpdate = true; rInst.castShadow = false; rInst.frustumCulled = false; g.add(rInst);

  // 氛围针叶林（森林密、草原稀）
  const sGeo = simpleTreeGeo();
  const sMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.0 });
  const want = biome === 'forest' ? 1900 : 150;
  const sPos = [];
  guard = 0;
  if (biome === 'forest') {
    // 林间营地四周保证成林：绕营地先铺 260 棵（营地正中心 15 m 内留空地）
    let g2 = 0;
    while (sPos.length < 260 && g2++ < 6000) {
      const a = rng() * TAU, rr = 15 + Math.sqrt(rng()) * 110;
      const x = B_FOREST_SPAWN.x + Math.cos(a) * rr, z = B_FOREST_SPAWN.z + Math.sin(a) * rr, h = tf(x, z);
      if (h < 20) continue;
      if (Math.hypot(x - B_FOREST_CLIFF.x, z - B_FOREST_CLIFF.z) < 26) continue;
      if (wd && Math.hypot(x - wd.x, z - wd.z) < wd.r * 1.22) continue;
      let ok = true; for (const p2 of sPos) if (Math.hypot(x - p2[0], z - p2[2]) < 4.8) { ok = false; break; }
      if (!ok) continue;
      sPos.push([x, h - 0.2, z]);
    }
  }
  while (sPos.length < want && guard++ < 70000) {
    const x = (rng() * 2 - 1) * 1260, z = (rng() * 2 - 1) * 1260, h = tf(x, z);
    if (h < 20) continue;
    if (wd && Math.hypot(x - wd.x, z - wd.z) < wd.r * 1.22) continue;
    const sp = biome === 'grass' ? B_GRASS_SPAWN : B_FOREST_SPAWN;
    if (Math.hypot(x - sp.x, z - sp.z) < (biome === 'grass' ? 34 : 14)) continue;
    const cl = biome === 'grass' ? B_GRASS_CLIFF : B_FOREST_CLIFF;
    if (Math.hypot(x - cl.x, z - cl.z) < (biome === 'grass' ? 30 : 26)) continue;
    const gr = terrainGradOf(tf, x, z); if (Math.hypot(gr[0], gr[1]) > 0.7) continue;
    const dens = fbm(x * 0.0028 + 31.7, z * 0.0028 - 12.3, 3);
    if (dens < (biome === 'forest' ? 0.38 : 0.52) + (rng() - 0.5) * 0.1) continue;
    const spc = biome === 'forest' ? 4.6 : 5.5;
    let ok = true; for (const p2 of sPos) if (Math.hypot(x - p2[0], z - p2[2]) < spc) { ok = false; break; }
    if (!ok) continue;
    sPos.push([x, h - 0.2, z]);
  }
  const sInst = new THREE.InstancedMesh(sGeo, sMat, sPos.length);
  for (let i = 0; i < sPos.length; i++) {
    const [x, h, z] = sPos[i];
    const sc = 0.8 + rng() * 0.75; q.setFromEuler(new THREE.Euler(0, rng() * TAU, 0)); s.set(sc, sc * (0.9 + rng() * 0.25), sc); pv.set(x, h, z);
    m4.compose(pv, q, s); sInst.setMatrixAt(i, m4);
    const v = 0.82 + rng() * 0.3; c.setRGB(v * 0.95, v, v * 0.92); sInst.setColorAt(i, c);
  }
  sInst.instanceMatrix.needsUpdate = true; if (sInst.instanceColor) sInst.instanceColor.needsUpdate = true;
  sInst.castShadow = false; sInst.frustumCulled = false; g.add(sInst);   // v3.1：氛围针叶林不投影（1900 实例 × 每帧阴影 pass 太亏），可交互大树/玩家/载具照常投影
  return g;
}

/* ---------------- 拾取物（可骑 / 可入背包） ---------------- */
const ITEM_DEFS = {
  bike: { ic: '🚲', name: '自行车', kind: 'ride', ride: 'bike' },
  moto: { ic: '🏍', name: '越野摩托', kind: 'ride', ride: 'moto' },
  jeep: { ic: '🚙', name: '越野吉普', kind: 'ride', ride: 'jeep' },
  atv: { ic: '🛻', name: '全地形车', kind: 'ride', ride: 'atv' },
  sled: { ic: '🛷', name: '雪橇', kind: 'ride', ride: 'sled' },
  glider: { ic: '🛩', name: '滑翔机', kind: 'ride', ride: 'glider' },
  ws: { ic: '🪽', name: '翼装', kind: 'bag', bag: 'ws' },
  pg: { ic: '🪂', name: '滑翔伞', kind: 'bag', bag: 'pg' },
  sword: { ic: '🗡', name: '长剑', kind: 'bag', bag: 'sword' },
};
let _PICK_TMPL = null;
function pickupTemplate(type) {
  if (!_PICK_TMPL) _PICK_TMPL = {};
  if (_PICK_TMPL[type]) return _PICK_TMPL[type];
  const g = new THREE.Group();
  const add = (geo, color, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, lam(color)); m.position.set(x || 0, y || 0, z || 0); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; m.castShadow = false; g.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s || 10);
  // 可转车轮：Group(轴心) + 轮胎 + 轮毂 + 十字辐条，userData.wheel 标记给驾驶时转
  const wheel = (r, w, x, y, z) => {
    const wg = new THREE.Group(); wg.position.set(x, y, z); wg.userData.wheel = true; wg.userData.wr = r; g.add(wg);
    const tire = new THREE.Mesh(C(r, r, w, 14), lam(0x15181d)); tire.rotation.z = Math.PI / 2; wg.add(tire);
    const hub = new THREE.Mesh(C(r * 0.46, r * 0.46, w + 0.04, 8), lam(0xc7d0da)); hub.rotation.z = Math.PI / 2; wg.add(hub);
    const bar = new THREE.Mesh(B(w * 0.55, r * 1.05, r * 0.30), lam(0x8a94a0)); wg.add(bar);
    const bar2 = new THREE.Mesh(B(w * 0.55, r * 0.30, r * 1.05), lam(0x8a94a0)); wg.add(bar2);
    return wg;
  };
  if (type === 'jeep') {
    // 敞篷越野吉普：车身 + 机盖 + 挡风玻璃 + 防滚架 + 座椅 + 备胎 + 车灯 + 四个大轮
    const body = 0x4f7a45, dark = 0x22262b, metal = 0x9aa3ad, glassc = 0xaad8f0;
    add(B(1.90, 0.56, 3.90), body, 0, 1.02, 0);                    // 主车身
    add(B(1.76, 0.22, 1.20), body, 0, 1.40, 1.22);                 // 引擎盖
    add(B(1.90, 0.14, 0.26), dark, 0, 0.86, 1.98);                 // 前保险杠
    add(B(1.90, 0.14, 0.24), dark, 0, 0.86, -1.98);                // 后保险杠
    for (const sx of [-1, 1]) {
      add(B(0.30, 0.16, 1.20), dark, sx * 0.94, 1.24, 1.30);       // 前轮眉
      add(B(0.30, 0.16, 1.20), dark, sx * 0.94, 1.24, -1.30);      // 后轮眉
      add(B(0.34, 0.22, 0.08), 0xfff2b0, sx * 0.62, 1.28, 2.0);    // 前大灯
      add(B(0.26, 0.16, 0.06), 0xff4d3a, sx * 0.68, 1.22, -1.96);  // 尾灯
      add(C(0.05, 0.05, 0.92, 6), dark, sx * 0.86, 2.02, 0.62);    // 防滚架前柱
      add(C(0.05, 0.05, 0.92, 6), dark, sx * 0.86, 2.02, -1.26);   // 防滚架后柱
      add(C(0.05, 0.05, 1.92, 6), dark, sx * 0.86, 2.50, -0.32, Math.PI / 2, 0, 0);   // 防滚架顶梁
      add(C(0.04, 0.04, 0.72, 6), metal, sx * 0.82, 1.76, 0.62);   // 挡风框
    }
    add(B(1.78, 0.09, 0.09), dark, 0, 2.50, 0.62);                 // 顶横梁前
    add(B(1.78, 0.09, 0.09), dark, 0, 2.50, -1.26);                // 顶横梁后
    add(B(1.64, 0.64, 0.05), glassc, 0, 1.78, 0.62, -0.16, 0, 0);  // 挡风玻璃
    add(B(1.30, 0.12, 0.62), dark, 0, 1.36, -0.10);                // 座椅坐垫
    add(B(1.30, 0.55, 0.12), dark, 0, 1.66, -0.46);                // 座椅靠背
    add(C(0.46, 0.46, 0.26, 14), 0x15181d, 0, 1.62, -2.04, Math.PI / 2, 0, 0);      // 尾门备胎
    add(C(0.20, 0.20, 0.28, 8), 0xc7d0da, 0, 1.62, -2.04, Math.PI / 2, 0, 0);
    add(B(0.36, 0.05, 0.05), 0xfff2b0, 0, 2.50, 0.62);             // 顶灯条
    add(B(0.30, 0.16, 0.36), 0x8a6a48, 0.62, 2.60, -0.60);         // 行李卷
    wheel(0.52, 0.38, -1.00, 0.52, 1.30); wheel(0.52, 0.38, 1.00, 0.52, 1.30);
    wheel(0.52, 0.38, -1.00, 0.52, -1.30); wheel(0.52, 0.38, 1.00, 0.52, -1.30);
  } else if (type === 'atv') {
    // 全地形四轮车：红车身 + 四个宽胎 + 把手 + 货架
    const body = 0xc23b2a, dark = 0x1d2025;
    add(B(0.82, 0.36, 1.55), body, 0, 0.64, 0.04);
    add(B(0.42, 0.14, 0.78), dark, 0, 0.90, -0.32);
    add(B(0.60, 0.10, 0.75), dark, 0, 0.83, -0.92);
    for (const sx of [-1, 1]) {
      add(B(0.30, 0.10, 0.62), body, sx * 0.52, 0.74, 0.58);
      add(B(0.28, 0.10, 0.58), body, sx * 0.52, 0.74, -0.64);
    }
    add(C(0.035, 0.035, 0.74, 6), dark, 0, 1.12, 0.50, 0, 0, Math.PI / 2);
    add(C(0.04, 0.04, 0.42, 6), dark, 0, 0.94, 0.52, -0.35, 0, 0);
    add(B(0.22, 0.16, 0.06), 0xfff2b0, 0, 0.88, 0.84);
    add(B(0.76, 0.10, 0.14), dark, 0, 0.62, 0.86);
    wheel(0.36, 0.30, -0.58, 0.36, 0.72); wheel(0.36, 0.30, 0.58, 0.36, 0.72);
    wheel(0.36, 0.30, -0.58, 0.36, -0.72); wheel(0.36, 0.30, 0.58, 0.36, -0.72);
  } else if (type === 'bike') {
    const R = 0.34, wg = new THREE.TorusGeometry(R, 0.032, 6, 18);
    add(wg, 0x15181d, 0, R, 0.52, 0, Math.PI / 2, 0); add(wg, 0x15181d, 0, R, -0.52, 0, Math.PI / 2, 0);
    add(C(0.03, 0.03, 0.92, 6), 0x2f8fd8, 0, R + 0.46, 0.02, 0.14, 0, 0);
    add(C(0.03, 0.03, 0.60, 6), 0x2f8fd8, 0, R + 0.30, -0.24, 0.42, 0, 0);
    add(C(0.03, 0.03, 0.66, 6), 0x2f8fd8, 0, R + 0.34, 0.34, -0.36, 0, 0);
    add(C(0.03, 0.03, 0.5, 6), 0x2f8fd8, 0, R + 0.66, -0.40, 0, 0, 0);
    add(B(0.14, 0.05, 0.28), 0x1a1d22, 0, R + 0.94, -0.40);
    add(C(0.03, 0.03, 0.5, 6), 0x2f8fd8, 0, R + 0.62, 0.46, 0, 0, 0);
    add(B(0.52, 0.04, 0.05), 0x1a1d22, 0, R + 0.90, 0.46);
  } else if (type === 'moto') {
    const R = 0.32, wg = new THREE.TorusGeometry(R, 0.085, 7, 16);
    add(wg, 0x121418, 0, R, 0.62, 0, Math.PI / 2, 0); add(wg, 0x121418, 0, R, -0.60, 0, Math.PI / 2, 0);
    add(B(0.34, 0.34, 0.86), 0xd8452a, 0, 0.74, 0.02);
    add(B(0.30, 0.16, 0.52), 0x23262c, 0, 0.98, -0.20);
    add(C(0.035, 0.035, 0.72, 6), 0x9aa3ad, 0, 0.74, 0.60, 0.35, 0, 0);
    add(B(0.56, 0.05, 0.06), 0x23262c, 0, 1.12, 0.48);
    add(C(0.05, 0.05, 0.7, 6), 0x8a929c, 0.24, 0.58, -0.45, Math.PI / 2, 0, 0);
    add(B(0.26, 0.28, 0.5), 0xd8452a, 0, 0.78, -0.60);
  } else if (type === 'sled') {
    add(B(0.62, 0.07, 1.5), 0xa9683a, 0, 0.30, 0);
    add(B(0.07, 0.07, 1.5), 0x6b4a2f, -0.26, 0.2, 0); add(B(0.07, 0.07, 1.5), 0x6b4a2f, 0.26, 0.2, 0);
    add(B(0.62, 0.32, 0.07), 0xa9683a, 0, 0.48, -0.70);
    add(B(0.06, 0.35, 0.06), 0x6b4a2f, -0.26, 0.42, -0.70); add(B(0.06, 0.35, 0.06), 0x6b4a2f, 0.26, 0.42, -0.70);
  } else if (type === 'glider') {
    // 三角翼
    const wing = new THREE.BufferGeometry();
    const v = new Float32Array([0, 3.3, 2.9, -3.3, 3.0, -1.6, 0, 3.35, -2.1, 0, 3.3, 2.9, 0, 3.35, -2.1, 3.3, 3.0, -1.6]);
    wing.setAttribute('position', new THREE.BufferAttribute(v, 3)); wing.computeVertexNormals();
    const wm = new THREE.Mesh(wing, new THREE.MeshStandardMaterial({ color: 0xff6a2a, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide }));
    wm.castShadow = true; g.add(wm);
    // 龙骨 + A 字架
    add(C(0.035, 0.035, 5.0, 6), 0x30343c, 0, 3.15, 0.4, Math.PI / 2, 0, 0);
    add(C(0.03, 0.03, 1.25, 6), 0x30343c, -0.36, 2.45, 0.15, 0, 0, 0.55);
    add(C(0.03, 0.03, 1.25, 6), 0x30343c, 0.36, 2.45, 0.15, 0, 0, -0.55);
    add(C(0.03, 0.03, 0.85, 6), 0xd0d6de, 0, 1.9, 0.15, Math.PI / 2, 0, 0);
    add(new THREE.TorusGeometry(0.34, 0.05, 6, 12), 0xf2f5f9, 0, 1.15, 0.25, Math.PI / 2, 0, 0);
  } else if (type === 'ws') {
    // 挂架 + 翼装
    add(C(0.06, 0.08, 2.3, 6), 0x6b4a2f, 0.55, 1.15, 0); add(C(0.06, 0.08, 2.3, 6), 0x6b4a2f, -0.55, 1.15, 0);
    add(C(0.05, 0.05, 1.4, 6), 0x6b4a2f, 0, 2.25, 0, 0, 0, Math.PI / 2);
    add(B(0.52, 0.86, 0.14), 0xff6a2a, 0, 1.45, 0);
    add(B(0.36, 0.72, 0.12), 0x2b6fd8, 0.52, 1.52, 0, 0, 0, -0.55);
    add(B(0.36, 0.72, 0.12), 0x2b6fd8, -0.52, 1.52, 0, 0, 0, 0.55);
    add(new THREE.SphereGeometry(0.20, 10, 8), 0xf2f5f9, 0, 2.1, 0);
  } else if (type === 'pg') {
    // 卷好的伞包 + 座袋
    add(C(0.24, 0.24, 1.5, 12), 0xff7a3d, 0, 0.26, 0, Math.PI / 2, 0, 0);
    add(C(0.245, 0.245, 0.16, 12), 0x2b6fd8, 0.36, 0.26, 0, Math.PI / 2, 0, 0);
    add(C(0.245, 0.245, 0.16, 12), 0x2b6fd8, -0.36, 0.26, 0, Math.PI / 2, 0, 0);
    add(B(0.5, 0.2, 0.62), 0x28303a, 0.1, 0.14, 0.72);
  } else if (type === 'sword') {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), lam(0x7d8590)); rock.position.y = 0.35; rock.scale.set(1, 0.7, 1); rock.castShadow = true; g.add(rock);
    add(B(0.09, 1.25, 0.025), 0xdfe7f0, 0, 1.25, 0, 0.0, 0, 0.22);
    add(B(0.34, 0.06, 0.06), 0xd9b03c, 0.10, 1.78, 0, 0, 0, 0.22);
    add(C(0.035, 0.035, 0.34, 6), 0x2a2d33, 0.17, 1.98, 0, 0, 0, 0.22);
    add(new THREE.SphereGeometry(0.06, 8, 6), 0xd9b03c, 0.21, 2.14, 0);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; } });   // v3.2：拾取物全部不投影（上版被这行 traverse 盖回 true 了）
  _PICK_TMPL[type] = g;
  return g;
}

const BIOME_ITEM_SPOTS = {
  grass: [
    ['bike', 34, 972, 0.6], ['pg', 6, 992, 1.2], ['ws', 24, 322, 1.56], ['glider', -520, -380, 0.4],
    ['moto', -170, 555, 2.1], ['sled', -492, -336, 0.9], ['sword', 500, -120, 0.3],
    ['jeep', 10, 958, 0.55], ['atv', 32, 1002, 2.4], ['jeep', 34, 334, 1.67], ['atv', -168, 545, 0.9],
    ['atv', 480, -132, 0.5], ['jeep', -505, -365, 1.0],
  ],
  forest: [
    ['bike', 30, 905, 0.8], ['pg', 48, 890, 2.4], ['moto', 64, 874, 1.5], ['ws', 246, -660, 0.2],
    ['glider', 254, -640, 0.1], ['sword', 430, -330, 0.7], ['sled', -100, 600, 1.1], ['pg', -140, 300, -1.5],
    ['jeep', 32, 918, 0.5], ['atv', 52, 906, 1.2], ['jeep', -140, 296, -1.55], ['atv', -162, 282, 1.0],
    ['atv', 400, -300, 0.4], ['jeep', 232, -636, 0.6],
  ],
  snow: [
    ['bike', VILLAGE.x + 26, VILLAGE.z - 34, 0.7], ['moto', VILLAGE.x - 34, VILLAGE.z + 24, 2.2], ['sword', VILLAGE.x + 4, VILLAGE.z - 12, 0.4],
    ['sled', -24, -590, 0.4], ['pg', -40, -610, 1.2], ['ws', -38, -626, 0.2], ['glider', -72, -640, 0.4],
    ['jeep', VILLAGE.x + 14, VILLAGE.z - 22, 0.4], ['atv', VILLAGE.x - 18, VILLAGE.z + 12, 1.8],
  ],
};

function buildBiomeItems(biome) {
  if (BIOME.items[biome]) return BIOME.items[biome];
  const tf = terrainFnOf(biome);
  const grp = new THREE.Group(); grp.visible = false; W.scene.add(grp);
  BIOME.objs[biome + '_items'] = grp;   // 与生物群系一起显隐（applyBiomeScene 里用 objs[k] 数组统一处理）
  const list = [];
  for (const [type, x, z, yaw] of (BIOME_ITEM_SPOTS[biome] || [])) {
    const def = ITEM_DEFS[type];
    const y = terrainHFor(biome, x, z);
    const mesh = pickupTemplate(type).clone(true);
    mesh.position.set(x, y, z); mesh.rotation.y = yaw;
    grp.add(mesh);
    list.push({ type, ic: def.ic, name: def.name, kind: def.kind, ride: def.ride, bag: def.bag, x, y, z, yaw, mesh, taken: false });
  }
  BIOME.items[biome] = list;
  return list;
}
function terrainHFor(biome, x, z) {
  if (biome === 'grass') return terrainH_grass(x, z);
  if (biome === 'forest') return terrainH_forest(x, z);
  return (G.map === 'grass' || G.map === 'forest') ? terrainH_snow(x, z) : terrainH(x, z);
}

/* ---------------- 传送点 ---------------- */
const BIOME_SPOTS = {
  grass: [
    { ic: '🏕', name: '雪岭营地', x: 20, z: 980, yaw: Math.PI },
    { ic: '🧊', name: '镜月冰湖 · 跳水崖', x: 37, z: 318, yaw: 1.5708 },
    { ic: '❄️', name: '雪绒花原野', x: -180, z: 560, yaw: Math.PI * 0.5 },
    { ic: '⛰', name: '风车雪峰', x: -520, z: -380, yaw: Math.PI },
    { ic: '🗿', name: '巨石阵', x: 500, z: -120, yaw: Math.PI },
    { ic: '🗻', name: '新雪峰 · 观景台', x: 560, z: 620, yaw: Math.PI },
  ],
  forest: [
    { ic: '🏕', name: '松林营地', x: 40, z: 900, yaw: Math.PI },
    { ic: '🧊', name: '冰瀑崖 · 跳水点', x: -153, z: 296, yaw: -1.5708 },
    { ic: '🌳', name: '古树王', x: 430, z: -330, yaw: Math.PI },
    { ic: '🗼', name: '瞭望山', x: 245, z: -650, yaw: Math.PI },
    { ic: '🌲', name: '松林雪道', x: -100, z: 600, yaw: Math.PI },
    { ic: '🗻', name: '新雪峰 · 观景台', x: 600, z: 560, yaw: Math.PI },
  ],
  snow: [
    { ic: '🏔', name: '雪山顶峰', spawn: 0 },
    { ic: '⛺', name: '雪山小镇', spawn: 3 },
    { ic: '🧊', name: '镜冰湖', spawn: 4 },
    { ic: '🧗', name: '攀岩绝壁脚', spawn: 2 },
    { ic: '🗻', name: '落星峰', spawn: 5 },
    { ic: '🗻', name: '白鹿峰', spawn: 6 },
    { ic: '🗻', name: '望北峰', spawn: 7 },
  ],
};

/* ---------------- 懒加载 + 场景显隐切换 ---------------- */
function ensureBiome(biome) {
  if (BIOME.built[biome]) return;
  BIOME.built[biome] = true;
  if (biome === 'snow') { buildBiomeItems('snow'); return; }
  BIOME.terrain[biome] = buildBiomeTerrainMesh(biome);
  BIOME.water[biome] = buildBiomeWaterMesh(biome);
  BIOME.objs[biome] = [buildBiomeFlora(biome)];
  const skirt = buildBiomeFarSkirt(biome); if (skirt) BIOME.objs[biome].push(skirt);
  const thg = buildBiomeThermals(biome); if (thg) BIOME.objs[biome].push(thg);
  buildBigTrees(biome);
  buildBiomeItems(biome);
}
function applyBiomeScene() {
  const b = biomeOf(G.map);
  ensureBiome(b);
  const snow = b === 'snow';
  if (W.terrain) W.terrain.visible = snow;
  if (W.farMesh) W.farMesh.visible = snow;   // v3.10：远山环只在雪原主图用；雪岭原野/雪境松林由自己的"远处雪野裙边"接到地平线，不再露出一条浅蓝天底或一整面远山墙
  if (W.snowObjs) for (const o of W.snowObjs) { if (o) o.visible = snow; }
  for (const k of ['grass', 'forest']) {
    if (BIOME.terrain[k]) BIOME.terrain[k].visible = (k === b);
    if (BIOME.water[k]) for (const w of BIOME.water[k]) w.visible = (k === b);
    const objs = BIOME.objs[k] || [];
    for (const o of objs) { if (o) o.visible = (k === b); }
    if (BIOME.trees[k]) {
      const T = BIOME.trees[k]; T.trunkInst.visible = (k === b); T.canopyInst.visible = (k === b);
    }
  }
  // 拾取物组按群系显隐：snow_items 也要跟着
  for (const k of ['snow', 'grass', 'forest']) {
    const g = BIOME.objs[k + '_items']; if (g) g.visible = (k === b);
  }
}

window.applyBiomeScene = applyBiomeScene;
window.ensureBiome = ensureBiome;
window.biomeOf = biomeOf;
window.isWaterAt = isWaterAt;
window.BIOME = BIOME;
window.BIOME_SPOTS = BIOME_SPOTS;
window.BIOME_ITEM_SPOTS = BIOME_ITEM_SPOTS;
window.B_GRASS_SPAWN = B_GRASS_SPAWN; window.B_FOREST_SPAWN = B_FOREST_SPAWN;
window.B_GRASS_LAKE = B_GRASS_LAKE; window.B_FOREST_LAKE = B_FOREST_LAKE;
window.B_GRASS_CLIFF = B_GRASS_CLIFF; window.B_FOREST_CLIFF = B_FOREST_CLIFF;
window.terrainH_grass = terrainH_grass; window.terrainH_forest = terrainH_forest; window.terrainH_snow = terrainH_snow;
window.nearestBigTree = nearestBigTree; window.spawnFallingTree = spawnFallingTree; window.updateFallingTrees = updateFallingTrees; window.hideBigTreeInstance = hideBigTreeInstance;
window.ITEM_DEFS = ITEM_DEFS;
window.biomeLiftAt = biomeLiftAt;
window.updateBiomeThermals = function (dt) {
  const list = BIOME.thermals[biomeOf(G.map)]; if (!list) return;
  const t = G.time || 0;
  for (const th of list) {
    for (let i = 0; i < th.NP; i++) {
      th.yA[i] += dt * (th.lift * 0.75 + 2.2) * th.spdA[i];
      if (th.yA[i] > th.h) th.yA[i] -= th.h;
      const a = th.angA[i] + t * (0.14 + 0.20 * (1 - th.radA[i] / th.r)) + th.yA[i] * 0.008;
      th.posA[i * 3] = th.x + Math.cos(a) * th.radA[i];
      th.posA[i * 3 + 1] = th.bot + th.yA[i];
      th.posA[i * 3 + 2] = th.z + Math.sin(a) * th.radA[i];
    }
    th.pts.geometry.attributes.position.needsUpdate = true;
  }
};

/* =====================================================================
 * v3.3 近景草丛：实例化草叶（5 片/丛，风摆 + 根深叶浅渐变 + 实例色变化）
 *   · 以相机所在 20m 格为中心，铺 5×5 块（100m 见方），只在草原/森林地面视角出现
 *   · 低配（lite）/ 墨水屏（ink）档不铺；飞高/开伞（离地 > 26m）自动收起
 * ===================================================================== */
const GRASS_CARPET = { ready: false, root: null, chunks: [], cell: 20, grid: 3, lastCx: 1e9, lastCz: 1e9, lastBiome: '', uTime: null, perfScale: 1 };
function _tuftGeo() {
  const blades = 6, verts = [], cols = [], idx = [];
  const rng = mulberry32(9917);
  const C = [0.52, 0.68, 0.86, 0.86, 1.00];   // v3.9 动漫渲染：根部别压太黑，叶尖更亮
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI + rng() * 0.7;
    const dx = Math.cos(ang), dz = Math.sin(ang);
    const h = 0.22 + rng() * 0.24, w = 0.030 + rng() * 0.022;
    const bx = (rng() - 0.5) * 0.34, bz = (rng() - 0.5) * 0.34;
    const lean = (rng() - 0.5) * 0.16;
    const v0 = verts.length / 3;
    const P = [
      [bx - dx * w, 0, bz - dz * w],
      [bx + dx * w, 0, bz + dz * w],
      [bx + dx * w * 0.62 + dx * lean * 0.45, h * 0.55, bz + dz * w * 0.62 + dz * lean * 0.45],
      [bx - dx * w * 0.62 + dx * lean * 0.45, h * 0.55, bz - dz * w * 0.62 + dz * lean * 0.45],
      [bx + dx * lean, h, bz + dz * lean],
    ];
    for (let i = 0; i < 5; i++) { verts.push(P[i][0], P[i][1], P[i][2]); cols.push(C[i], C[i], C[i]); }
    idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3, v0 + 3, v0 + 2, v0 + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function initGrassCarpet() {
  if (GRASS_CARPET.ready) return;
  GRASS_CARPET.ready = true;
  const geo = _tuftGeo();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = W.envU.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float wy = max(position.y, 0.0);
        float sw = sin(uTime * 1.6 + ip.x * 0.33 + ip.z * 0.27) * 0.55 + sin(uTime * 2.7 + ip.x * 0.85 - ip.z * 0.6) * 0.22;
        transformed.x += sw * 0.30 * wy * wy;
        transformed.z += sw * 0.16 * wy * wy;
      #endif
    `);
  };
  mat.customProgramCacheKey = () => 'xtreme-grass-v1';
  GRASS_CARPET.mat = mat; GRASS_CARPET.geo = geo;
  const root = new THREE.Group(); root.visible = false; W.scene.add(root);
  GRASS_CARPET.root = root;
  const armS = (window.ARM_TUNE && ARM_TUNE.enabled) ? ARM_TUNE.settings : null;
  if (armS) GRASS_CARPET.grid = armS.grassGrid;
  const G2 = GRASS_CARPET.grid, NC = 2 * G2 + 1, perChunk = armS ? armS.grassPer : 250;
  for (let i = 0; i < NC * NC; i++) {
    const im = new THREE.InstancedMesh(geo, mat, perChunk);
    im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.userData = { cellKey: '', per: perChunk };
    const c = new THREE.Color(); const rng = mulberry32(1234 + i * 17);
    for (let k = 0; k < perChunk; k++) {
      const v = 0.78 + rng() * 0.42, dry = rng() * rng() * 0.5;
      c.setRGB((0.30 + rng() * 0.10 + dry * 0.18) * v, (0.56 + rng() * 0.16) * v, (0.13 + rng() * 0.06) * v);   // v3.9 动漫渲染：更亮更黄的向阳草地
      im.setColorAt(k, c);
    }
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    root.add(im); GRASS_CARPET.chunks.push(im);
  }
}
function _fillGrassChunk(im, biome, cx, cz) {
  const tf = terrainFnOf(biome), wd = waterDef(biome);
  const cell = GRASS_CARPET.cell, per = im.userData.per;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pv = new THREE.Vector3(), eu = new THREE.Euler();
  const rng = mulberry32((((cx * 73856093) ^ (cz * 19349663)) >>> 0));
  const isForest = biome === 'forest';
  for (let k = 0; k < per; k++) {
    const x = cx * cell + rng() * cell, z = cz * cell + rng() * cell;
    const h = tf(x, z);
    const sc = (isForest ? 0.95 : 0.85) + rng() * 0.60, ry = rng() * Math.PI * 2;
    let bad = h < 24;
    if (!bad && wd && h < wd.wy + 1.1) bad = true;                       // 沙滩/水里不长草
    if (!bad) {
      const e = 1.2, gx = (tf(x + e, z) - tf(x - e, z)) / (2 * e), gz = (tf(x, z + e) - tf(x, z - e)) / (2 * e);
      if (Math.hypot(gx, gz) > 0.72) bad = true;                         // 陡坡不长草
      if (!bad && isForest) {                                            // 森林里树荫下更稀
        const dens = fbm(x * 0.0028 + 31.7, z * 0.0028 - 12.3, 3);
        if (dens > 0.6 && rng() < 0.45) bad = true;
      }
      if (!bad) {
      }
    }
    if (bad) { m4.makeScale(0.0001, 0.0001, 0.0001); m4.setPosition(x, h - 0.02, z); }
    else { eu.set(0, ry, 0); q.setFromEuler(eu); s.set(sc, sc * (0.85 + rng() * 0.75), sc); pv.set(x, h - 0.02, z); m4.compose(pv, q, s); }
    im.setMatrixAt(k, m4);
  }
  im.instanceMatrix.needsUpdate = true;
  im.userData.cellKey = biome + ':' + cx + ':' + cz;
}
window.updateBiomeGrassCarpet = function (camPos, time) {
  // v3.10 雪地化：三张图现在都是雪原，草毯整组永不出现（雪地不长草叶）
  if (GRASS_CARPET.root && GRASS_CARPET.root.visible) GRASS_CARPET.root.visible = false;
  return;
  const b = biomeOf(G.map); // eslint-disable-line no-unreachable
  const qok = G.quality !== 'lite' && G.quality !== 'ink';
  const ps = GRASS_CARPET.perfScale === undefined ? 1 : GRASS_CARPET.perfScale;
  if (b === 'snow' || !qok || ps <= 0) { if (GRASS_CARPET.root && GRASS_CARPET.root.visible) GRASS_CARPET.root.visible = false; return; }
  if (!GRASS_CARPET.ready) initGrassCarpet();
  const cam = camPos || CAM.pos;
  const gy = terrainFnOf(b)(cam.x, cam.z);
  if (cam.y - gy > 26) { GRASS_CARPET.root.visible = false; return; }
  GRASS_CARPET.root.visible = true;
  const cell = GRASS_CARPET.cell, G2 = GRASS_CARPET.grid, NC = 2 * G2 + 1;
  const ccx = Math.floor(cam.x / cell), ccz = Math.floor(cam.z / cell);
  if (ccx === GRASS_CARPET.lastCx && ccz === GRASS_CARPET.lastCz && GRASS_CARPET.lastBiome === b && GRASS_CARPET._appliedScale === ps) return;
  GRASS_CARPET.lastCx = ccx; GRASS_CARPET.lastCz = ccz; GRASS_CARPET.lastBiome = b; GRASS_CARPET._appliedScale = ps;
  for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) {
    const im = GRASS_CARPET.chunks[j * NC + i];
    const cx = ccx + i - G2, cz = ccz + j - G2;
    const key = b + ':' + cx + ':' + cz;
    if (im.userData.cellKey !== key) _fillGrassChunk(im, b, cx, cz);
    im.count = Math.max(0, Math.floor(im.userData.per * ps));
  }
};
window.setGrassCarpetPerfScale = function (sc) {
  GRASS_CARPET.perfScale = sc;
  GRASS_CARPET._appliedScale = -1;
  for (const im of GRASS_CARPET.chunks) im.count = Math.max(0, Math.floor(im.userData.per * sc));
};
window.initGrassCarpet = initGrassCarpet;

/* =====================================================================
 * v3.7 生态衔接：雪原 ↔ 苍翠草原 ↔ 远古森林，边界相连、可以直接飞过去 / 走进去
 *   · 三张图边缘 160 m 都平滑降到 16 m 低地（各 terrainH_* 末尾的衔接带），边界处等高无缝
 *   · 飞行中（滑翔伞 / 自由飞行 / 跳伞 / 徒步翼装·滑翔伞·滑翔机）飞到边界 → 自动切到相邻生态，
 *     从对侧边界同一高度继续飞（速度 / 高度 / 计时都不重置）
 *   · 环序：雪原 →(向东/向南) 草原 →(同向) 森林 →(同向) 雪原；反向飞就倒着走
 *   · 徒步地面跑出边界也会走进相邻生态
 * ===================================================================== */
const CROSS_LIM = WORLD - 2;
const BIOME_RING = ['snow', 'grass', 'forest'];
function snowSportMapId() {
  if (G.sport === 'paraglide') return G._pgMap === 'freefly' ? 'freefly' : 'paraglide';
  if (G.sport === 'skydive') return 'skydive';
  if (G.sport === 'foot') return 'snowfoot';
  if (G.sport === 'wingsuit') return 'wingsuit';
  return 'snow';
}
function mapIdForBiome(b) { return b === 'snow' ? snowSportMapId() : b; }
function biomeDisplayName(b) { return b === 'grass' ? '❄️ 雪岭原野' : b === 'forest' ? '🌲 雪境松林' : '🏔 雪域'; }
function refreshMapButtons() {
  try {
    document.querySelectorAll('#mapRow .mapBtn').forEach(b => b.classList.toggle('on', b.dataset.map === G.map));
    document.querySelectorAll('#pMapRow .pBtn').forEach(b => b.classList.toggle('on', b.dataset.map === G.map));
  } catch (e) { }
}
function crossBiomeByEdge() {
  const from = biomeOf(G.map);
  let dir = 0;
  if (P.x >= CROSS_LIM) { P.x = -CROSS_LIM; dir = 1; }
  else if (P.x <= -CROSS_LIM) { P.x = CROSS_LIM; dir = -1; }
  else if (P.z >= CROSS_LIM) { P.z = -CROSS_LIM; dir = 1; }
  else if (P.z <= -CROSS_LIM) { P.z = CROSS_LIM; dir = -1; }
  else return false;
  const to = BIOME_RING[(BIOME_RING.indexOf(from) + dir + 3) % 3];
  G.map = mapIdForBiome(to);
  if (window.applyBiomeScene) { try { applyBiomeScene(); } catch (e) { console.warn('applyBiomeScene', e); } }
  if (G.sport === 'paraglide' && window.syncSportMapMode) { try { syncSportMapMode(); } catch (e) { } }
  const gy = terrainH(P.x, P.z);
  if (G.sport === 'foot' && window.FW && FW.state === 'ground') P.y = gy + 0.05;
  else if (P.y < gy + 6) P.y = gy + 6;
  if (window.HUD) HUD.toast(`✈ 飞越边界 → ${biomeDisplayName(to)}`, '#9be6ff');
  if (window.HUD && HUD.syncSportUI) { try { HUD.syncSportUI(); } catch (e) { } }
  refreshMapButtons();
  return to;
}

/* 平稳着陆后的去向（滑翔伞 / 自由飞行 / 跳伞通用）：
 *   · 雪原 → 收起伞具直接变成滑雪（当前雪具），落点就是起点
 *   · 草原 / 森林 → 切换徒步探索；落在湖里 → 直接游泳 */
function landConvert(mode, gy) {
  const b = biomeOf(G.map);
  const wd = (typeof waterDef === 'function') ? waterDef(b) : null;
  if (window.W && W.pg && W.pg.wing && W.pg.wing.parent) W.pg.wing.parent.remove(W.pg.wing);
  if (wd && Math.hypot(P.x - wd.x, P.z - wd.z) < wd.r * 1.32 && terrainH(P.x, P.z) < wd.wy - 0.3 && P.y <= wd.wy + 1.6) {
    G.sport = 'foot';
    if (window.applySportVisual) applySportVisual();
    if (window.footPlaceAt) footPlaceAt(P.x, P.z, P.yaw);
    if (window.enterSwim) enterSwim(true);
    if (window.HUD) HUD.toast('💦 落进湖里 → 直接游泳！', '#8fe6ff');
  } else {
    // v3.10：三张图都是连续雪世界——落在雪原直接滑雪；落在雪岭原野 / 雪境松林也直接就地切回滑雪（留在当前图，不换图）
    G.map = (b === 'snow') ? 'snow' : mapIdForBiome(b); G.sport = 'snow';
    if (window.applyBiomeScene) { try { applyBiomeScene(); } catch (e) { } }
    P.y = gy; P.vy = 0; P.vx = 0; P.vz = 0; P.speed = 0; P.grounded = true; P.airTime = 0;
    P.spinAngle = P.spinTarget = P.flipAngle = P.flipTarget = 0; P.boardFlipT = 0; P.crashT = 0; P.invuln = 1.5;
    P.charging = false; P.charge = 0; P.grab = false; P.grabTime = 0; P.vyGround = 0; P.prevGY = P.y;
    P.boostT = 0; P.boostE = 1; P.lift = null;
    G.combo = 0; G.comboTimer = 0;
    P.modelRide = null; rebuildRiderModel(true);
    if (P.model) { P.model.root.visible = true; P.model.root.position.set(P.x, P.y, P.z); }
    if (window.resetTrack) resetTrack();
    if (window.W && W.snowmobile) W.snowmobile.g.visible = (b === 'snow');
    CAM.lookYaw = 0; CAM.lookPitch = 0;
    const rd = RIDES[G.ride] || { emoji: '🏂', name: '滑雪' };
    if (window.HUD) HUD.toast(`🪂 平稳落地 → 直接${rd.emoji}${rd.name}滑雪！落点即起点`, '#7dffb0');
  }
  if (window.HUD) { try { HUD.onRideChanged(); } catch (e) { } try { HUD.syncSportUI(); } catch (e) { } try { HUD.refreshPause(); } catch (e) { } }
  refreshMapButtons();
}

/* 摔了之后把地图切回雪域（飞过界再摔时用） */
function restoreSnowMapForSport() {
  if (biomeOf(G.map) === 'snow') return G.map;
  G.map = snowSportMapId();
  if (window.applyBiomeScene) { try { applyBiomeScene(); } catch (e) { } }
  if (G.sport === 'paraglide' && window.syncSportMapMode) { try { syncSportMapMode(); } catch (e) { } }
  return G.map;
}

/* v3.7：雪域里骑雪地摩托冲过地图边界 → 进入草原/森林，直接换成越野摩托继续骑（速度保留） */
function crossToFootMoto() {
  const px = P.x, pz = P.z, pyaw = P.yaw;
  const spd = Math.hypot(P.vx || 0, P.vz || 0) || 0;
  // 雪地摩托留在雪场边沿（下次回雪域还能骑）
  if (window.W && W.snowmobile) {
    W.snowmobile.x = clamp(px, -CROSS_LIM, CROSS_LIM); W.snowmobile.z = clamp(pz, -CROSS_LIM, CROSS_LIM);
    W.snowmobile.yaw = pyaw; W.snowmobile.g.visible = true;
    W.snowmobile.g.position.set(W.snowmobile.x, terrainH(W.snowmobile.x, W.snowmobile.z), W.snowmobile.z);
    W.snowmobile.g.rotation.y = pyaw;
  }
  const to = crossBiomeByEdge();
  if (!to) return false;
  G.sport = 'foot';
  if (window.applySportVisual) { try { applySportVisual(); } catch (e) { console.warn('applySportVisual', e); } }
  if (window.spawnFootMotoMount) {
    spawnFootMotoMount(P.x, P.z, pyaw, Math.min(spd, 69.5));
  } else if (window.footPlaceAt) footPlaceAt(P.x, P.z, pyaw);
  if (window.HUD) { try { HUD.onRideChanged(); } catch (e) { } try { HUD.syncSportUI(); } catch (e) { } try { HUD.refreshPause(); } catch (e) { } }
  refreshMapButtons();
  return true;
}
window.crossToFootMoto = crossToFootMoto;
window.buildBiomeItems = buildBiomeItems;
window.crossBiomeByEdge = crossBiomeByEdge;
window.landConvert = landConvert;
window.restoreSnowMapForSport = restoreSnowMapForSport;
window.snowSportMapId = snowSportMapId;
window.CROSS_LIM = CROSS_LIM;
window.refreshMapButtons = refreshMapButtons;
