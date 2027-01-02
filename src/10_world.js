/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 10 世界搭建（地形 / 森林 / 岩石 / 雪场设施 / 缆车 / 天气）
 * ===================================================================== */

const W = {
  scene: null, camera: null, renderer: null,
  sun: null, hemi: null, sky: null,
  terrain: null, treeMesh: null, rocks: null, chalets: [], lifts: [], ramps: [], gates: [], crystals: [],
  snow: null, spray: null, shadow: null,
  treeHash: new Map(), rockHash: new Map(),
  skyU: null, terrainU: null,
  snowmobile: null,
  time: 0,
};
const HASH_CELL = 16;
const hkey = (x, z) => ((Math.floor(x / HASH_CELL) + 512) * 1024 + (Math.floor(z / HASH_CELL) + 512));

const TOD = [
  { name: '清晨', sun: [0.62, 0.30, -0.55], sunCol: [1.00, 0.78, 0.56], top: [0.10, 0.28, 0.64], bot: [1.00, 0.72, 0.52], fog: [0.80, 0.72, 0.72], fogD: 0.000132, hemiSky: [0.58, 0.68, 0.92], hemiGnd: [0.52, 0.45, 0.48], hemiI: 0.34, dirI: 0.86, stars: 0.10, glow: 1.0, expo: 0.92, bloom: 0.28, tint: [1.03, 0.99, 0.95] },
  { name: '正午', sun: [0.35, 0.82, -0.42], sunCol: [1.00, 0.96, 0.88], top: [0.05, 0.27, 0.80], bot: [0.62, 0.82, 1.00], fog: [0.72, 0.85, 1.00], fogD: 0.00017, hemiSky: [0.66, 0.82, 1.00], hemiGnd: [0.62, 0.70, 0.84], hemiI: 0.27, dirI: 0.72, stars: 0.0, glow: 0.5, expo: 0.83, bloom: 0.18, tint: [1.00, 1.00, 1.03] },
  { name: '黄金时刻', sun: [-0.64, 0.17, -0.50], sunCol: [1.00, 0.56, 0.34], top: [0.07, 0.12, 0.38], bot: [1.00, 0.52, 0.32], fog: [0.62, 0.46, 0.52], fogD: 0.000185, hemiSky: [0.46, 0.42, 0.68], hemiGnd: [0.40, 0.34, 0.46], hemiI: 0.37, dirI: 0.88, stars: 0.22, glow: 1.3, expo: 0.93, bloom: 0.36, tint: [1.05, 0.97, 0.94] },
  { name: '极光夜', sun: [0.25, 0.55, -0.55], sunCol: [0.56, 0.72, 1.00], top: [0.005, 0.012, 0.05], bot: [0.03, 0.07, 0.16], fog: [0.035, 0.06, 0.13], fogD: 0.000215, hemiSky: [0.22, 0.34, 0.60], hemiGnd: [0.10, 0.14, 0.26], hemiI: 0.30, dirI: 0.50, stars: 1.0, glow: 1.5, expo: 1.04, bloom: 0.46, tint: [0.96, 0.99, 1.06] },
];

/* ---------------- 小工具：合并几何体（带顶点色） ---------------- */
function paintGeo(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  const col = new THREE.Color(color);
  for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
function mergeGeos(list) {
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  const hasUv = list.every(g => !!g.attributes.uv);
  const uv = hasUv ? new Float32Array(total * 2) : null;
  let o = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.color) col.set(g.attributes.color.array, o * 3);
    if (hasUv) uv.set(g.attributes.uv.array, o * 2);
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (hasUv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
function softDotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

/* ---------------- 共享材质 / 单位几何 / 小屋工具（写实化） ---------------- */
const G_UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 18, 14),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cone: new THREE.ConeGeometry(1, 1, 14),
};
const _stdCache = new Map();
function stdMat(color, rough, metal) {
  rough = rough === undefined ? 0.82 : rough; metal = metal || 0;
  const k = color + '|' + rough + '|' + metal;
  let m = _stdCache.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); _stdCache.set(k, m); }
  return m;
}
function glowMat(color, key) {
  const k = 'glow|' + (key || color);
  let m = _stdCache.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial({ color }); _stdCache.set(k, m); }
  return m;
}
/* v3.6.0 build24：统一的 3D 对象资源释放（几何体 + 可选材质/贴图），用于运行时动态创建后移除的对象 */
function disposeObj3D(root, withMat) {
  if (!root || !root.traverse) return;
  root.traverse(o => {
    if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return;
    if (o.geometry && o.geometry.dispose) { try { o.geometry.dispose(); } catch (e) { } }
    if (withMat && o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const mm of ms) {
        if (!mm) continue;
        if (withMat === 'deep' && mm.map && mm.map.dispose) { try { mm.map.dispose(); } catch (e) { } }
        try { mm.dispose(); } catch (e) { }
      }
    }
  });
}
window.disposeObj3D = disposeObj3D;
function mkPart(geo, mat, sx, sy, sz, x, y, z, rx, ry, rz) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x || 0, y || 0, z || 0);
  if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
  return m;
}
/* 山墙三棱柱（脊线沿 X 轴），底 y=0，顶点 y=rise，跨度 span 沿 Z */
function gableGeo(len, span, rise) {
  const hw = len / 2, hs = span / 2;
  const v = [
    [-hw, 0, hs], [hw, 0, hs], [hw, rise, 0], [-hw, 0, hs], [hw, rise, 0], [-hw, rise, 0],
    [hw, 0, -hs], [-hw, 0, -hs], [-hw, rise, 0], [hw, 0, -hs], [-hw, rise, 0], [hw, rise, 0],
    [hw, 0, hs], [hw, 0, -hs], [hw, rise, 0],
    [-hw, 0, -hs], [-hw, 0, hs], [-hw, rise, 0],
  ];
  const pos = new Float32Array(v.length * 3);
  for (let i = 0; i < v.length; i++) { pos[i * 3] = v[i][0]; pos[i * 3 + 1] = v[i][1]; pos[i * 3 + 2] = v[i][2]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/* ---------------- 地形网格（300² + 风蚀雪脊法线扰动 + GGX 高光 + 云影） ---------------- */
function buildTerrain(scene) {
  const N = 300, S = (WORLD * 2) / N;
  const vcount = (N + 1) * (N + 1);
  const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), col = new Float32Array(vcount * 3);
  let p = 0;
  for (let iz = 0; iz <= N; iz++) {
    const z = -WORLD + iz * S;
    for (let ix = 0; ix <= N; ix++) {
      const x = -WORLD + ix * S;
      const h = terrainH(x, z);
      const e = S * 0.5;
      const gx = (terrainH(x + e, z) - terrainH(x - e, z)) / (2 * e);
      const gz = (terrainH(x, z + e) - terrainH(x, z - e)) / (2 * e);
      const l = Math.hypot(gx, 1, gz);
      const ny = 1 / l;
      pos[p * 3] = x; pos[p * 3 + 1] = h; pos[p * 3 + 2] = z;
      nor[p * 3] = -gx / l; nor[p * 3 + 1] = ny; nor[p * 3 + 2] = -gz / l;
      // 顶点色：雪(亮) / 压雪道(稍蓝) / 岩石(暗)
      const td = trailDist(x, z);
      const noise = fbm(x * 0.02 + 1.7, z * 0.02 - 3.1, 2);
      let r = 0.78 + noise * 0.12, g = 0.84 + noise * 0.10, b = 0.985;
      const trailF = (1 - smoothstep(4.5, 10.5, td.d)) * (h > 4 && h < 720 ? 1 : 0);
      r = lerp(r, 0.70, trailF); g = lerp(g, 0.80, trailF); b = lerp(b, 0.96, trailF);
      const rockF = (1 - smoothstep(0.60, 0.80, ny)) * smoothstep(0.44, 0.68, fbm(x * 0.012 - 5.3, z * 0.012 + 2.2, 2) + (1 - ny) * 1.75);
      r = lerp(r, 0.26, rockF); g = lerp(g, 0.29, rockF); b = lerp(b, 0.36, rockF);
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 12) { r = 0.62; g = 0.77; b = 0.88; }
      col[p * 3] = r; col[p * 3 + 1] = g; col[p * 3 + 2] = b;
      p++;
    }
  }
  const idx = new Uint32Array(N * N * 6);
  let k = 0;
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const a = iz * (N + 1) + ix, b2 = a + 1, c = a + (N + 1), d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b2;
      idx[k++] = b2; idx[k++] = c; idx[k++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();

  const detail = W.detailTex || (W.detailTex = {
    snow: ASSETS.snow, snowN: ASSETS.snowN, rock: ASSETS.cliff, rockN: ASSETS.cliffN,
  });
  const u = {
    uSnowMap: { value: detail.snow },
    uSnowNrm: { value: detail.snowN },
    uCliffMap: { value: detail.rock },
    uCliffNrm: { value: detail.rockN },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.5).normalize() },
    uSunCol: { value: new THREE.Color(1, 0.96, 0.88) },
    uNight: { value: 0 },
  };
  W.terrainU = u;
  // v3.0 电影级：内嵌高清写实雪地/雪岩贴图 + 派生法线贴图；双尺度采样破除平铺重复；真实起伏、粗糙度与雪面闪点
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.45 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vWPos;\nvarying vec3 vWNrm;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vWNrm = normalize(mat3(modelMatrix) * objectNormal);'
    );
    sh.fragmentShader = 'uniform sampler2D uSnowMap;\nuniform sampler2D uSnowNrm;\nuniform sampler2D uCliffMap;\nuniform sampler2D uCliffNrm;\nuniform vec3 uSunDir;\nuniform vec3 uSunCol;\nuniform float uNight;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\n' + sh.fragmentShader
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
        // 压雪道：略偏冷、更紧实
        float tFl = smoothstep(0.76, 0.86, vColor.r) * (1.0 - rockMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.90, 0.95, 1.04), tFl * 0.60);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.30 + 0.30 * (1.0 - s1.b), 0.86, rockMask);`)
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
          // 雪面冰晶闪点：随视角闪烁的细碎高光（泛光会把它晕成星芒）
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
  mat.customProgramCacheKey = () => 'snowrush-terrain-v3';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  scene.add(mesh);
  W.terrain = mesh;
}

/* ---------------- 天空（太阳/月亮 + 光晕 + 体积云 fbm + 星空 + 多层极光） ---------------- */
function buildSky(scene) {
  const u = {
    uTop: { value: new THREE.Color(0.1, 0.34, 0.82) },
    uBot: { value: new THREE.Color(0.72, 0.86, 1) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, -0.5) },
    uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
    uStars: { value: 0 },
    uGlow: { value: 0.6 },
    uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 uTop, uBot, uSunCol, uSunDir; uniform float uStars, uGlow, uTime;
      varying vec3 vD;
      float hash3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float hash2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm2(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise2(p); p = p * 2.03 + vec2(13.1, 7.7); a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vD);
        float h = d.y;
        float day = 1.0 - smoothstep(0.25, 0.9, uStars);
        // v3.10：地平线渐变收陡、亮带减弱——原来地平线上一条均匀浅蓝亮带，远看像一堵"墙"
        vec3 col = mix(uBot, uTop, smoothstep(-0.015, 0.075, h));   // v3.10：地平线浅色区压到 ~4° 以内，只留一层薄薄的地平线光，不再是一条宽亮带
        vec3 sd = normalize(uSunDir);
        float s = max(dot(d, sd), 0.0);
        /* 太阳 / 月亮圆盘 + 多层光晕 */
        float disc = smoothstep(0.99935, 0.99975, s);
        col += uSunCol * (disc * mix(3.2, 1.6, uStars) + pow(s, 90.0) * 0.55 * uGlow + pow(s, 14.0) * 0.28 * uGlow + pow(s, 3.0) * 0.12 * uGlow);
        col += uBot * 0.025 * exp(-abs(h) * 45.0) * (0.6 + 0.4 * day);
        /* 星星 */
        if (uStars > 0.01 && h > 0.0) {
          vec3 q = floor(d * 340.0);
          float r = hash3(q);
          float tw = 0.6 + 0.4 * sin(uTime * 2.6 + r * 60.0);
          float mag = step(0.9965, r) * (0.5 + 0.5 * hash3(q + 3.1));
          col += vec3(0.86, 0.92, 1.0) * mag * uStars * tw * smoothstep(0.0, 0.22, h) * 2.2;
        }
        /* 云层：平面投影 fbm，随时间缓慢飘动 */
        if (h > 0.015) {
          /* 云层：平面投影。近地平线时 cp 会被拉爆成一条亮带，这里钳住分母并让云在低角度快速淡出 */
          float hh = max(h, 0.055);
          vec2 cp = d.xz / (hh + 0.85);
          float t = uTime * 0.006;
          float c1 = fbm2(cp * 0.85 + vec2(t, t * 0.35));
          float c2 = fbm2(cp * 2.3 - vec2(t * 1.6, 0.0));
          float c3 = fbm2(cp * 5.7 + vec2(-t * 2.2, t));
          float cover = smoothstep(0.42, 0.70, c1 * 0.62 + c2 * 0.24 + c3 * 0.14);
          float fade = smoothstep(0.035, 0.30, h) * (1.0 - smoothstep(0.55, 0.98, h) * 0.55);
          vec3 cLit = mix(vec3(0.84, 0.88, 0.94), vec3(1.06, 1.03, 1.0), smoothstep(0.30, 0.80, c1));
          cLit = mix(cLit, uSunCol * 1.08, pow(s, 5.0) * 0.55);
          vec3 cNight = vec3(0.05, 0.07, 0.12) + uSunCol * 0.04;
          vec3 cCol = mix(cNight, cLit, day);
          col = mix(col, cCol, cover * fade * 0.96);
        }
        /* 极光：多层光幕 + 竖直光柱 */
        if (uStars > 0.4 && h > 0.03) {
          float b1 = sin(d.x * 3.6 + uTime * 0.25 + sin(d.z * 2.3 + uTime * 0.14) * 2.0);
          float b2 = sin(d.x * 6.8 - uTime * 0.18 + sin(d.z * 4.1 - uTime * 0.1) * 1.6 + 1.3);
          float curtains = smoothstep(0.35, 0.95, b1) * 0.62 + smoothstep(0.55, 0.98, b2) * 0.38;
          float rays = 0.62 + 0.38 * sin(d.x * 72.0 + d.z * 21.0 + uTime * 0.9);
          float a = curtains * rays * smoothstep(0.02, 0.20, h) * (1.0 - smoothstep(0.62, 0.98, h));
          vec3 ac = mix(vec3(0.12, 0.98, 0.55), vec3(0.25, 0.55, 1.0), smoothstep(0.15, 0.6, h));
          ac = mix(ac, vec3(0.62, 0.32, 0.95), smoothstep(0.55, 0.9, h));
          col += ac * a * uStars * 0.95;
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  mat.depthTest = true;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(5600, 40, 20), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 12;
  scene.add(mesh);
  W.sky = mesh; W.skyU = u;
}

/* ---------------- 森林（多层枝盘 + 积雪树冠，3 种树形实例化） ---------------- */
function _tierGeo(seg, rTop, yTop, rBot, yBot, jitter, color, rnd, snowMode) {
  const pos = [], col = [];
  const c = new THREE.Color(color);
  const ringsSpec = [[rTop, yTop], [rBot * 0.78, (yTop + yBot) * 0.5 + (yBot - yTop) * 0.10], [rBot, yBot]];
  const rings = [];
  for (let ri = 0; ri < 3; ri++) {
    const rr = ringsSpec[ri][0], yy = ringsSpec[ri][1];
    const arr = [];
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * TAU + ri * 0.21;
      const j = ri === 2 ? 1.0 + (rnd() - 0.5) * jitter : 1.0;
      const droop = ri === 2 ? (rnd() - 0.5) * 0.26 * Math.max(0.2, yTop - yBot) : 0;
      arr.push([Math.cos(a) * rr * j, yy + droop, Math.sin(a) * rr * j]);
    }
    rings.push(arr);
  }
  const hh = Math.max(0.001, yTop - yBot);
  const tri = (a, b, c2, shade) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c2[0], c2[1], c2[2]);
    for (const p of [a, b, c2]) {
      const f = clamp((p[1] - yBot) / hh, 0, 1);
      let k = snowMode ? (0.78 + 0.24 * f) : (0.42 + 0.86 * f);
      k *= shade;
      col.push(c.r * k, c.g * k, c.b * k);
    }
  };
  for (let ri = 0; ri < 2; ri++) {
    const A = rings[ri], B = rings[ri + 1];
    for (let s = 0; s < seg; s++) {
      const s2 = (s + 1) % seg;
      tri(A[s], A[s2], B[s], 1.0);
      tri(A[s2], B[s2], B[s], 0.90);
    }
  }
  const apex = [0, yTop + hh * 0.30, 0];
  const A = rings[0];
  for (let s = 0; s < seg; s++) tri(apex, A[(s + 1) % seg], A[s], 1.06);
  return { pos, col };
}
function makeConiferGeo(seed, tiers, baseR, baseH, hue) {
  const rnd = mulberry32(seed * 7919 + 13);
  const P = [], C = [];
  const addT = (t) => { for (let i = 0; i < t.pos.length; i++) P.push(t.pos[i]); for (let i = 0; i < t.col.length; i++) C.push(t.col[i]); };
  const GREEN = [0x0f3527, 0x134434, 0x184e3b, 0x0c2c20];
  const SNOWC = [0xe9f1fb, 0xf2f7fe, 0xe2ecf8];
  const trunkH = 1.55 * (baseH / 2.5);
  const tg = paintGeo(new THREE.CylinderGeometry(0.10, 0.29, trunkH + 0.6, 7).translate(0, (trunkH + 0.6) * 0.5 - 0.1, 0), 0x3b2a1f);
  for (let i = 0; i < tg.attributes.position.array.length; i++) P.push(tg.attributes.position.array[i]);
  for (let i = 0; i < tg.attributes.color.array.length; i++) C.push(tg.attributes.color.array[i]);
  let y = trunkH * 0.42;
  const seg = 7;
  for (let i = 0; i < tiers; i++) {
    const t = tiers > 1 ? i / (tiers - 1) : 0;
    const r = baseR * Math.pow(1 - t * 0.72, 0.95);
    const h = baseH * (1 - t * 0.30) * 1.06;
    addT(_tierGeo(seg, r * 0.10, y + h * 0.94, r, y, 0.34, GREEN[(i + hue) % 4], rnd, false));
    if (t < 0.90) addT(_tierGeo(seg, r * 0.06, y + h * 1.02, r * 0.74, y + h * 0.26, 0.52, SNOWC[(i + hue) % 3], rnd, true));
    y += h * 0.48;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));
  geo.computeVertexNormals();
  return geo;
}
function buildForest(scene) {
  // v3.0：写实雪杉立牌（内嵌高清透明 PNG，交叉双面片）+ 同款实例化，树影用 alphaTest 深度材质
  const pineTex = ASSETS.pine;
  function makeCardGeo(w, h) {
    const P = [], U = [], N = [], I = [];
    const addQuad = (ry) => {
      const c = Math.cos(ry), sn = Math.sin(ry);
      const hw = w * 0.5, base = P.length / 3;
      const pts = [[-hw, 0], [hw, 0], [hw, h], [-hw, h]];
      for (const [x, y] of pts) { P.push(x * c, y, x * sn); U.push(x < 0 ? 0 : 1, y / h); N.push(-sn * 0.35, 0.9, c * 0.35); }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    addQuad(0); addQuad(Math.PI / 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(U), 2));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
    g.setIndex(I);
    return g;
  }
  const mat = new THREE.MeshStandardMaterial({
    map: pineTex, alphaTest: 0.30, side: THREE.DoubleSide, roughness: 0.82, alphaToCoverage: true, metalness: 0.0, envMapIntensity: 0.38,
    color: 0xffffff,
  });
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: pineTex, alphaTest: 0.30 });
  const geos = [makeCardGeo(4.4, 6.6), makeCardGeo(4.9, 7.6), makeCardGeo(3.9, 6.9)];
  const rng = mulberry32(20261226);
  const buckets = [[], [], []];
  const items = [];
  let guard = 0;
  while (items.length < 2050 && guard++ < 40000) {
    const x = (rng() * 2 - 1) * 1420, z = (rng() * 2 - 1) * 1420;
    const h = terrainH(x, z);
    if (h < 14 || h > 640) continue;
    const [gx, gz] = terrainGrad(x, z);
    if (Math.hypot(gx, gz) > 0.78) continue;
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 110) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 16) continue;
    if (Math.abs(x - 200) < 44 && Math.abs(z - 1215) < 46) continue;   // 攀岩墙基座
    if (Math.abs(x - 245) < 46 && z > 70 && z < 420) continue;
    if (trailDist(x, z).d < 12) continue;
    const dens = fbm(x * 0.0028 + 31.7, z * 0.0028 - 12.3, 3);
    if (dens < 0.47 + (rng() - 0.5) * 0.08) continue;
    items.push([x, h, z, 0.75 + rng() * 0.9, rng() * TAU, rng()]);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color();
  for (const it of items) {
    const [x, h, z, sc, rot, r2] = it;
    const bi = r2 < 0.45 ? 0 : r2 < 0.78 ? 1 : 2;
    buckets[bi].push([x, h, z, sc * (bi === 2 ? 1.05 : 1), rot, r2]);
    const key = hkey(x, z);
    let arr = W.treeHash.get(key); if (!arr) { arr = []; W.treeHash.set(key, arr); }
    arr.push([x, z, 0.8 * sc]);
  }
  const insts = [];
  buckets.forEach((list, bi) => {
    const inst = new THREE.InstancedMesh(geos[bi], mat, list.length);
    inst.customDepthMaterial = depthMat;
    inst.userData.fullCount = list.length;
    for (let i = 0; i < list.length; i++) {
      const [x, h, z, sc, rot, r2] = list[i];
      e.set((r2 - 0.5) * 0.05, rot, (r2 - 0.33) * 0.05);
      q.setFromEuler(e); s.set(sc, sc * (0.94 + (i % 7) * 0.025), sc); pv.set(x, h - 0.25, z);
      m4.compose(pv, q, s); inst.setMatrixAt(i, m4);
      const v = 0.82 + ((i * 37) % 23) / 23 * 0.24;
      col.setRGB(v * (0.94 + r2 * 0.08), v, v * (0.92 + r2 * 0.10));
      inst.setColorAt(i, col);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.frustumCulled = false;
    inst.castShadow = true;
    inst.receiveShadow = false;
    scene.add(inst);
    insts.push(inst);
  });
  W.treeMesh = insts[0];
  W.forestMat = mat; W.forestDepthMat = depthMat; W.forestMeshes = insts;
}

/* ---------------- 岩石（噪声位移二十面体 + 朝上面积雪，3 种形态） ---------------- */
function makeRockGeo(seed, baseColor) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 0.70 + 0.55 * fbm(v.x * 1.6 + seed * 3.7, v.z * 1.6 + v.y * 1.15 + seed * 1.3, 3)
                + 0.12 * vnoise(v.x * 4.1 + seed, v.z * 4.1 + v.y * 3.7);
    pos.setXYZ(i, v.x * k * 1.15, v.y * k * 0.78 + 0.18, v.z * k * 1.0);
  }
  g.computeVertexNormals();
  const ng = g.toNonIndexed();
  const n = ng.attributes.position.count;
  const col = new Float32Array(n * 3);
  const rock = new THREE.Color(baseColor), snow = new THREE.Color(0xedf4fc), tmp = new THREE.Color();
  const p = ng.attributes.position, nn = ng.attributes.normal;
  for (let f = 0; f < n; f += 3) {
    const ny = (nn.getY(f) + nn.getY(f + 1) + nn.getY(f + 2)) / 3;
    const cy = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3;
    const cx = (p.getX(f) + p.getZ(f + 2)) * 0.5;
    const shade = 0.78 + 0.42 * fbm(cx * 2.3 + seed, cy * 2.7 + seed * 0.7, 2);
    tmp.copy(rock).multiplyScalar(shade);
    const snowF = smoothstep(0.42, 0.72, ny + (fbm(p.getX(f) * 3.1 + seed, p.getZ(f) * 3.1, 2) - 0.5) * 0.5);
    tmp.lerp(snow, snowF);
    for (let k2 = 0; k2 < 3; k2++) {
      col[(f + k2) * 3] = tmp.r; col[(f + k2) * 3 + 1] = tmp.g; col[(f + k2) * 3 + 2] = tmp.b;
    }
  }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return ng;
}
function buildRocks(scene) {
  const rng = mulberry32(777);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.03, envMapIntensity: 0.45 });
  const geos = [makeRockGeo(1, 0x4d5666), makeRockGeo(2, 0x5a5f66), makeRockGeo(3, 0x444d5c)];
  const items = [];
  let guard = 0;
  while (items.length < 140 && guard++ < 6000) {
    const x = (rng() * 2 - 1) * 1350, z = (rng() * 2 - 1) * 1300;
    const h = terrainH(x, z);
    if (h < 8 || h > 700) continue;
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 100) continue;
    if (trailDist(x, z).d < 13) continue;
    const sc = 0.7 + rng() * 2.2;
    items.push([x, h, z, sc, rng() * TAU, rng()]);
  }
  const buckets = [[], [], []];
  for (const it of items) buckets[it[5] < 0.4 ? 0 : it[5] < 0.75 ? 1 : 2].push(it);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  buckets.forEach((list, bi) => {
    if (!list.length) return;
    const inst = new THREE.InstancedMesh(geos[bi], mat, list.length);
    for (let i = 0; i < list.length; i++) {
      const [x, h, z, sc, rot] = list[i];
      q.setFromAxisAngle(Y, rot); s.set(sc * 1.15, sc * (0.62 + (i % 5) * 0.11), sc); pv.set(x, h + sc * 0.12, z);
      m4.compose(pv, q, s); inst.setMatrixAt(i, m4);
      const key = hkey(x, z);
      let arr = W.rockHash.get(key); if (!arr) { arr = []; W.rockHash.set(key, arr); }
      arr.push([x, z, sc * 0.95]);
    }
    inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false;
    inst.castShadow = true; inst.receiveShadow = true;
    scene.add(inst);
  });
  W.rocks = true;
}

/* ---------------- 小镇木屋（原木叠墙 + 出挑阳台 + 双坡厚雪顶 + 暖光窗 + 炊烟 + 灯柱 + 篝火） ---------------- */
function buildVillage(scene) {
  const rng = mulberry32(4242);
  W.windowMat = new THREE.MeshStandardMaterial({ color: 0x2a2014, emissive: 0xffc062, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.0 });
  W.fairyMat = new THREE.MeshStandardMaterial({ color: 0x3a2c18, emissive: 0xffd28a, emissiveIntensity: 0.6, roughness: 0.5 });
  W.lampMat = new THREE.MeshStandardMaterial({ color: 0x3a2c18, emissive: 0xffd28a, emissiveIntensity: 0.7, roughness: 0.5 });
  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02 });
  const WOOD = [0x6e4a2e, 0x5f3f27, 0x7a5334, 0x573a22];
  const SNOW = 0xf2f7fd, STONE = 0x6d7683, DARKW = 0x38271b, FRAME = 0xd9d2c4, SHUT = 0x8c3a2a;

  function makeChaletGeo() {
    const parts = [], gparts = [], fparts = [];
    const add = (geo, color, x, y, z, rx, ry, rz) => {
      const g = paintGeo(geo, color);
      if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
      g.translate(x || 0, y || 0, z || 0);
      parts.push(g);
    };
    const gadd = (geo, x, y, z, rx, ry, rz) => {
      const g = paintGeo(geo, 0xffffff);
      if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
      g.translate(x || 0, y || 0, z || 0);
      gparts.push(g);
    };
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    // 石砌地基 + 散水
    add(B(8.6, 0.95, 7.6), STONE, 0, 0.475, 0);
    add(B(9.0, 0.16, 8.0), 0x7f8895, 0, 0.05, 0);
    // 一层：横向叠木
    const logW = 7.2, logD = 6.2;
    for (let i = 0; i < 6; i++) add(B(logW + 0.10, 0.43, logD + 0.10), WOOD[i % 4], 0, 1.16 + i * 0.44, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(B(0.36, 2.85, 0.36), DARKW, sx * (logW / 2 + 0.04), 2.45, sz * (logD / 2 + 0.04));
    // 二层出挑
    add(B(8.4, 0.20, 7.3), DARKW, 0, 3.72, 0);
    for (let i = 0; i < 5; i++) add(B(7.9, 0.39, 6.8), WOOD[(i + 1) % 4], 0, 3.98 + i * 0.40, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(B(0.34, 2.10, 0.34), DARKW, sx * 3.96, 4.86, sz * 3.4);
    // 山墙 + 双坡屋面 + 厚雪
    add(gableGeo(9.3, 9.2, 2.95), WOOD[0], 0, 5.92, 0);
    const slope = Math.atan2(2.95, 4.6), slen = Math.hypot(2.95, 4.6) + 1.1;
    for (const sgn of [-1, 1]) {
      add(B(9.9, 0.26, slen), 0x3b2a1e, 0, 5.92 + 1.48 + 0.14, sgn * 2.33, sgn * slope, 0, 0);
      add(B(10.15, 0.44, slen + 0.18), SNOW, 0, 5.92 + 1.48 + 0.47, sgn * 2.36, sgn * slope, 0, 0);
    }
    add(new THREE.CylinderGeometry(0.34, 0.34, 10.3, 10).rotateZ(Math.PI / 2), SNOW, 0, 5.92 + 2.95 + 0.42, 0);
    // 烟囱（带雪帽）
    add(B(1.0, 2.7, 1.0), STONE, 2.7, 8.05, 0.9);
    add(B(1.22, 0.24, 1.22), SNOW, 2.7, 9.5, 0.9);
    add(B(0.62, 0.1, 0.62), 0x1f242c, 2.7, 9.65, 0.9);
    // 阳台 + 栏杆
    add(B(8.3, 0.16, 1.2), DARKW, 0, 3.86, 3.95);
    add(B(8.3, 0.11, 0.11), DARKW, 0, 4.72, 4.5);
    for (let i = 0; i <= 8; i++) add(B(0.09, 0.86, 0.09), DARKW, -4.05 + i * 1.0125, 4.29, 4.5);
    for (const sgn of [-1, 1]) add(B(0.11, 0.11, 1.15), DARKW, sgn * 4.1, 4.72, 3.98);
    // 门 + 门框 + 台阶 + 把手
    add(B(1.3, 2.1, 0.1), FRAME, 1.75, 1.98, 3.16);
    add(B(1.08, 1.9, 0.12), 0x4a2f1c, 1.75, 1.92, 3.2);
    add(B(0.09, 0.09, 0.09), 0xd9b45a, 2.18, 1.95, 3.28);
    add(B(1.9, 0.5, 1.1), STONE, 1.75, 0.25, 3.85);
    // 窗（带窗框、十字窗棂、百叶窗、暖光玻璃）
    const winAt = (x, y, z, ry, w, h, shut) => {
      const ox = Math.sin(ry), oz = Math.cos(ry);       // 朝外方向
      const tx = Math.cos(ry), tz = -Math.sin(ry);      // 窗面横向
      add(B(w + 0.26, h + 0.26, 0.09), FRAME, x, y, z, 0, ry, 0);
      gadd(B(w, h, 0.06), x + ox * 0.03, y, z + oz * 0.03, 0, ry, 0);
      add(B(0.055, h, 0.035), DARKW, x + ox * 0.07, y, z + oz * 0.07, 0, ry, 0);
      add(B(w, 0.055, 0.035), DARKW, x + ox * 0.07, y, z + oz * 0.07, 0, ry, 0);
      add(B(w + 0.3, 0.12, 0.14), FRAME, x, y - h / 2 - 0.14, z, 0, ry, 0);  // 窗台
      if (shut) for (const sd of [-1, 1]) {
        const dx = x + tx * sd * (w / 2 + 0.20), dz = z + tz * sd * (w / 2 + 0.20);
        add(B(0.24, h + 0.12, 0.07), SHUT, dx, y, dz, 0, ry, 0);
      }
    };
    winAt(-1.9, 2.2, 3.17, 0, 1.05, 1.12, true);
    winAt(-0.2, 2.2, 3.17, 0, 1.05, 1.12, true);
    winAt(-2.3, 4.95, 3.44, 0, 0.95, 1.05, true);
    winAt(0.0, 4.95, 3.44, 0, 0.95, 1.05, true);
    winAt(2.3, 4.95, 3.44, 0, 0.95, 1.05, true);
    winAt(-1.6, 2.2, -3.17, Math.PI, 1.0, 1.05, true);
    winAt(1.6, 2.2, -3.17, Math.PI, 1.0, 1.05, true);
    winAt(-1.6, 4.95, -3.44, Math.PI, 0.95, 1.0, true);
    winAt(1.6, 4.95, -3.44, Math.PI, 0.95, 1.0, true);
    winAt(-3.65, 4.95, 0.0, -Math.PI / 2, 1.6, 1.0, false);
    winAt(3.65, 4.95, 0.0, Math.PI / 2, 1.6, 1.0, false);
    winAt(-3.65, 2.2, 0.0, -Math.PI / 2, 1.3, 1.0, true);
    // 山墙小圆窗（阁楼）
    gadd(B(0.75, 0.75, 0.06), 0, 7.25, 3.1, 0, 0, Math.PI / 4);
    gadd(B(0.75, 0.75, 0.06), 0, 7.25, -3.1, 0, 0, Math.PI / 4);
    // 阳台串灯（暖色小灯珠）
    for (let i = 0; i < 17; i++) {
      const x = -4.0 + i * 0.5;
      const g = paintGeo(new THREE.SphereGeometry(0.055, 6, 5), 0xffffff);
      g.translate(x, 4.82 - Math.abs(Math.sin(i * 1.7)) * 0.10, 4.52);
      fparts.push(g);
    }
    return { solid: mergeGeos(parts), glow: mergeGeos(gparts), fairy: mergeGeos(fparts) };
  }

  const geo = makeChaletGeo();
  const N = 7;
  const smokeBases = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + 0.4;
    const r = 60 + (i % 2) * 14;
    const x = VILLAGE.x + Math.cos(a) * r, z = VILLAGE.z + Math.sin(a) * r * 0.9;
    const y = terrainH(x, z);
    const g = new THREE.Group();
    const mSolid = new THREE.Mesh(geo.solid, solidMat); mSolid.castShadow = true; mSolid.receiveShadow = true; g.add(mSolid);
    g.add(new THREE.Mesh(geo.glow, W.windowMat));
    g.add(new THREE.Mesh(geo.fairy, W.fairyMat));
    g.position.set(x, y - 0.1, z);
    const ry = Math.atan2(VILLAGE.x - x, VILLAGE.z - z);
    g.rotation.y = ry;
    const sc = 0.88 + rng() * 0.36;
    g.scale.setScalar(sc);
    scene.add(g);
    W.chalets.push(g);
    // 烟囱口世界坐标（用于炊烟）
    const lx = 2.7, ly = 9.8, lz = 0.9;
    const wx = x + (lx * Math.cos(ry) + lz * Math.sin(ry)) * sc;
    const wz = z + (-lx * Math.sin(ry) + lz * Math.cos(ry)) * sc;
    smokeBases.push([wx, y - 0.1 + ly * sc, wz]);
  }

  // 村口灯柱（暖光灯头）
  const lampGeo = mergeGeos([
    paintGeo(new THREE.CylinderGeometry(0.09, 0.13, 3.6, 8).translate(0, 1.8, 0), 0x2b313b),
    paintGeo(new THREE.CylinderGeometry(0.22, 0.16, 0.12, 8).translate(0, 3.66, 0), 0x2b313b),
    paintGeo(new THREE.BoxGeometry(0.4, 0.4, 0.4).translate(0, 3.95, 0), 0x2b313b),
    paintGeo(new THREE.ConeGeometry(0.36, 0.32, 4).rotateY(Math.PI / 4).translate(0, 4.30, 0), 0x2b313b),
  ]);
  const lampGlowGeo = paintGeo(new THREE.BoxGeometry(0.30, 0.32, 0.30).translate(0, 3.95, 0), 0xffffff);
  const lampMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.2;
    const x = VILLAGE.x + Math.cos(a) * 34, z = VILLAGE.z + Math.sin(a) * 30;
    const lg = new THREE.Group();
    const lm = new THREE.Mesh(lampGeo, lampMat); lm.castShadow = true; lg.add(lm);
    lg.add(new THREE.Mesh(lampGlowGeo, W.lampMat));
    lg.position.set(x, terrainH(x, z), z);
    scene.add(lg);
  }

  // 篝火：石圈 + 交叉木柴 + 双层火焰
  const fx = VILLAGE.x - 6, fz = VILLAGE.z - 34, fy = terrainH(fx, fz);
  const fg = new THREE.Group();
  fg.position.set(fx, fy, fz);
  const ringParts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const rg = paintGeo(new THREE.IcosahedronGeometry(0.26 + (i % 3) * 0.05, 0), 0x5c6470);
    rg.scale(1.15, 0.8, 1.0); rg.translate(Math.cos(a) * 1.0, 0.12, Math.sin(a) * 1.0);
    ringParts.push(rg);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    const lg2 = paintGeo(new THREE.CylinderGeometry(0.09, 0.11, 1.15, 7), 0x4a3222);
    lg2.rotateZ(1.15); lg2.rotateY(a); lg2.translate(Math.cos(a) * 0.12, 0.42, Math.sin(a) * 0.12);
    ringParts.push(lg2);
  }
  const fRing = new THREE.Mesh(mergeGeos(ringParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
  fRing.castShadow = true; fRing.receiveShadow = true; fg.add(fRing);
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.9, 8), new THREE.MeshBasicMaterial({ color: 0xff7a1e }));
  fire.position.y = 1.25; fg.add(fire);
  const fire2 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.25, 8), new THREE.MeshBasicMaterial({ color: 0xffe27a }));
  fire2.position.y = 1.0; fg.add(fire2);
  scene.add(fg);
  W.fire = fire; W.fire2 = fire2; W.fireBaseY = 1.25;
  // 篝火暖光（有限半径的橙色点光源，夜里氛围）
  const fl = new THREE.PointLight(0xffa040, 1.4, 38, 2.0); fl.position.set(0, 1.6, 0); fg.add(fl); W.fireLight = fl;

  // 炊烟粒子（从每个烟囱口循环上升扩散）
  const PPER = 12, total = smokeBases.length * PPER;
  const spos = new Float32Array(total * 3);
  const sdata = [];
  for (let c = 0; c < smokeBases.length; c++) {
    for (let j = 0; j < PPER; j++) {
      sdata.push({ x: smokeBases[c][0], y: smokeBases[c][1], z: smokeBases[c][2], ph: j / PPER, sp: 0.085 + Math.random() * 0.03, seed: Math.random() * 6.28 });
    }
  }
  const sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  const smat = new THREE.PointsMaterial({ size: 1.5, map: softDotTexture(), transparent: true, opacity: 0.30, depthWrite: false, sizeAttenuation: true, color: 0xdfe7f0 });
  const spts = new THREE.Points(sgeo, smat); spts.frustumCulled = false;
  scene.add(spts);
  W.smoke = { pts: spts, pos: spos, data: sdata };
}

/* ---------------- 跳台 ---------------- */
function wedgeGeo() {
  // 单位楔形：x∈[-.5,.5] 横向, z∈[0,1] 前进方向, y 0→1
  const v = [
    // 斜面
    [-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 1], [-0.5, 0, 0], [0.5, 1, 1], [-0.5, 1, 1],
    // 底面
    [-0.5, 0, 0], [0.5, 0, 1], [0.5, 0, 0], [-0.5, 0, 0], [-0.5, 0, 1], [0.5, 0, 1],
    // 后壁 (lip 垂直面)
    [-0.5, 0, 1], [0.5, 0, 1], [0.5, 1, 1], [-0.5, 0, 1], [0.5, 1, 1], [-0.5, 1, 1],
    // 左侧
    [-0.5, 0, 0], [-0.5, 1, 1], [-0.5, 0, 1],
    // 右侧
    [0.5, 0, 0], [0.5, 0, 1], [0.5, 1, 1],
  ];
  const pos = new Float32Array(v.length * 3);
  for (let i = 0; i < v.length; i++) { pos[i * 3] = v[i][0]; pos[i * 3 + 1] = v[i][1]; pos[i * 3 + 2] = v[i][2]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function buildRamps(scene) {
  const list = [];
  const rng = mulberry32(99);
  // 地形公园（山顶下方平台附近）
  const park = { x: 245, z: 185 };
  const add = (x, z, yaw, len, w, h) => list.push({ x, z, yaw, len, w, h, y: terrainH(x, z), name: '跳台' });
  // 公园 6 连跳（大致沿 +z 下坡）
  for (let i = 0; i < 5; i++) {
    add(park.x + (i % 2 ? 9 : -9), park.z + i * 42 - 60, 0.2 * (i % 2 ? 1 : -1), 12 + (i % 3) * 3, 11, 2.6 + (i % 3) * 0.8);
  }
  // 大道沿线跳台
  const trailIdx = [0, 2, 3, 1, 4, 5];
  for (let i = 0; i < 8; i++) {
    const tr = TRAILS[trailIdx[i % 6]];
    const seg = Math.min(tr.pts.length - 2, 2 + (i % 3));
    const a = tr.pts[seg], b = tr.pts[seg + 1];
    const t = 0.3 + rng() * 0.5;
    const x = lerp(a[0], b[0], t) + (rng() - 0.5) * 14;
    const z = lerp(a[1], b[1], t);
    const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    add(x, z, yaw, 11 + rng() * 5, 10 + rng() * 3, 2.3 + rng() * 1.2);
  }
  // 大跳台（公园最下方）
  add(park.x, park.z + 190, 0, 20, 16, 5.2);
  add(-160, -120, 0.5, 16, 12, 4.2);
  // 镜冰湖岸跳台群：冲下湖岸腾空
  add(LAKE.x - 30, LAKE.z - LAKE.r - 42, 0.10, 15, 11, 3.6);
  add(LAKE.x + 26, LAKE.z - LAKE.r - 26, -0.16, 14, 10, 3.2);
  add(LAKE.x + 6, LAKE.z + LAKE.r - 30, Math.PI, 16, 12, 4.0);
  W.ramps = list;

  const geo = wedgeGeo();
  const mat = new THREE.MeshStandardMaterial({ color: 0x7d93ad, roughness: 0.72, metalness: 0.0, flatShading: true });
  const matLip = new THREE.MeshStandardMaterial({ color: 0xe05a22, roughness: 0.5, metalness: 0.1 });
  for (const r of list) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(r.x, r.y - 0.02, r.z);
    m.rotation.y = r.yaw;
    m.scale.set(r.w, r.h, r.len);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    // 台口红条
    const lip = new THREE.Mesh(new THREE.BoxGeometry(r.w * 1.04, 0.3, 0.7), matLip);
    lip.position.set(r.x + Math.sin(r.yaw) * r.len, r.y + r.h - 0.1, r.z + Math.cos(r.yaw) * r.len);
    lip.rotation.y = r.yaw;
    lip.castShadow = true;
    scene.add(lip);
  }
}
/* ---------------- 镜冰湖（冰面漂移区） ---------------- */
function buildLake(scene) {
  const g = new THREE.Group();
  const iceGeo = new THREE.CircleGeometry(LAKE.r + 8, 64); iceGeo.rotateX(-Math.PI / 2);
  const iceMat = new THREE.MeshStandardMaterial({ color: 0x9ad3ea, roughness: 0.07, metalness: 0.34, envMapIntensity: 1.3 });
  const ice = new THREE.Mesh(iceGeo, iceMat);
  ice.position.set(LAKE.x, LAKE.y + 0.05, LAKE.z); ice.receiveShadow = true; g.add(ice);
  const rng = mulberry32(4242);
  // 冰裂纹
  const crMat = new THREE.MeshBasicMaterial({ color: 0x6ea8c2, transparent: true, opacity: 0.5 });
  for (let i = 0; i < 18; i++) {
    const ang = rng() * TAU, rad = 12 + rng() * (LAKE.r - 22), len = 10 + rng() * 32;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, len), crMat);
    b.position.set(LAKE.x + Math.cos(ang) * rad, LAKE.y + 0.08, LAKE.z + Math.sin(ang) * rad);
    b.rotation.y = rng() * TAU; g.add(b);
  }
  // 冰晶柱
  const cMat = new THREE.MeshStandardMaterial({ color: 0xc8f0ff, roughness: 0.12, metalness: 0.22, transparent: true, opacity: 0.86 });
  for (let i = 0; i < 8; i++) {
    const ang = rng() * TAU, rad = LAKE.r * (0.5 + rng() * 0.42), hgt = 2.0 + rng() * 3.4;
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.5 + rng() * 0.5, hgt, 5), cMat);
    c.position.set(LAKE.x + Math.cos(ang) * rad, LAKE.y + hgt * 0.5, LAKE.z + Math.sin(ang) * rad);
    c.rotation.y = rng() * TAU; c.castShadow = true; g.add(c);
  }
  // 岸边雪堆
  const bankMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.85 });
  for (let i = 0; i < 28; i++) {
    const ang = i / 28 * TAU + rng() * 0.12, rad = LAKE.r + 7 + rng() * 8;
    const bx = LAKE.x + Math.cos(ang) * rad, bz = LAKE.z + Math.sin(ang) * rad;
    const s = new THREE.Mesh(G_UNIT.sph, bankMat);
    s.position.set(bx, terrainH(bx, bz) + 0.2, bz);
    s.scale.set(4 + rng() * 5, 0.9 + rng() * 1.1, 4 + rng() * 5);
    s.receiveShadow = true; g.add(s);
  }
  scene.add(g); W.lake = { g, ice };
}

function rampExtra(x, z) {
  let e = 0;
  for (const r of W.ramps) {
    const dx = x - r.x, dz = z - r.z;
    if (Math.abs(dx) > r.len + 2 || Math.abs(dz) > r.len + 2) continue;
    const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
    const u = dx * s + dz * c;            // 前进方向
    const v = dx * c - dz * s;            // 横向
    if (u < 0 || u > r.len || Math.abs(v) > r.w * 0.5) continue;
    const h = r.h * Math.pow(u / r.len, 1.25);
    if (h > e) e = h;
  }
  return e;
}

// v3.6.0 build24：跳台坡度解析梯度（与 rampExtra 同一条曲线 h = h·(u/len)^1.25 求导），
// 车速沿坡垂直速度靠它算；不能用“朝前采样 rampExtra”去差——跳台顶端是截断的，采样跨过边沿会算出 -80 m/s 的假坡度
function rampGrad(x, z) {
  let ex = 0, ez = 0, eh = -1;
  for (const r of W.ramps) {
    const dx = x - r.x, dz = z - r.z;
    if (Math.abs(dx) > r.len + 2 || Math.abs(dz) > r.len + 2) continue;
    const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
    const u = dx * s + dz * c, v = dx * c - dz * s;
    if (u < 0 || u > r.len || Math.abs(v) > r.w * 0.5) continue;
    const h = r.h * Math.pow(u / r.len, 1.25);
    if (h > eh) { eh = h; const d = r.h * 1.25 * Math.pow(Math.max(u / r.len, 1e-4), 0.25) / r.len; ex = d * s; ez = d * c; }
  }
  return [ex, ez];
}

/* ---------------- 缆车 ---------------- */
const LIFT_DEFS = [
  { name: '云顶索道', a: [150, 905], b: [-20, -520] },
  { name: '东谷索道', a: [268, 610], b: [700, -225] },
  { name: '西岭索道', a: [60, 700], b: [-755, -105] },
];
function cablePoint(lift, t, out) {
  const a = lift.a3, b = lift.b3;
  out = out || new THREE.Vector3();
  out.set(lerp(a.x, b.x, t), lerp(a.y, b.y, t) + 11 - Math.sin(Math.PI * t) * 5.0, lerp(a.z, b.z, t));
  return out;
}
function buildLifts(scene) {
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x3c4450, roughness: 0.55, metalness: 0.55 });
  const towerGeo = mergeGeos([
    paintGeo(new THREE.CylinderGeometry(0.45, 0.75, 12, 6).translate(0, 6, 0), 0x48505e),
    paintGeo(new THREE.BoxGeometry(6.5, 0.45, 0.45).translate(0, 11.6, 0), 0x48505e),
  ]);
  const chairGeo = mergeGeos([
    paintGeo(new THREE.BoxGeometry(1.9, 0.25, 1.4).translate(0, -2.3, 0), 0xff5a36),
    paintGeo(new THREE.BoxGeometry(0.12, 2.3, 0.12).translate(0, -1.2, 0), 0x48505e),
  ]);
  const cableMat = new THREE.LineBasicMaterial({ color: 0x2c3440 });
  const stationGeo = mergeGeos([
    paintGeo(new THREE.BoxGeometry(9, 0.6, 7).translate(0, 0.3, 0), 0x5c4636),
    paintGeo(new THREE.BoxGeometry(9.6, 0.5, 7.6).translate(0, 6.2, 0), 0x3a4250),
    paintGeo(new THREE.BoxGeometry(0.5, 6, 0.5).translate(-4.2, 3, 3), 0x3a4250),
    paintGeo(new THREE.BoxGeometry(0.5, 6, 0.5).translate(4.2, 3, 3), 0x3a4250),
    paintGeo(new THREE.BoxGeometry(0.5, 6, 0.5).translate(-4.2, 3, -3), 0x3a4250),
    paintGeo(new THREE.BoxGeometry(0.5, 6, 0.5).translate(4.2, 3, -3), 0x3a4250),
  ]);
  const stationMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.08 });
  const towerMatrices = [], stationMatrices = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  for (const def of LIFT_DEFS) {
    const lift = { name: def.name, a: { x: def.a[0], z: def.a[1] }, b: { x: def.b[0], z: def.b[1] }, a3: new THREE.Vector3(), b3: new THREE.Vector3(), chairs: [], len: 0, line: null };
    const ha = terrainH(def.a[0], def.a[1]), hb = terrainH(def.b[0], def.b[1]);
    lift.a3.set(def.a[0], ha + 1, def.a[1]);
    lift.b3.set(def.b[0], hb + 1, def.b[1]);
    lift.len = Math.hypot(def.b[0] - def.a[0], def.b[1] - def.a[1], hb - ha);
    const yawL = Math.atan2(lift.b3.x - lift.a3.x, lift.b3.z - lift.a3.z);
    // 缆绳（两条线）
    const dx = lift.b3.x - lift.a3.x, dz = lift.b3.z - lift.a3.z;
    const l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l, nz = dx / l;
    for (const off of [-1.6, 1.6]) {
      const pts = [];
      for (let i = 0; i <= 30; i++) {
        const t = i / 30;
        const p = cablePoint(lift, t);
        pts.push(new THREE.Vector3(p.x + nx * off, p.y, p.z + nz * off));
      }
      const lg = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(lg, cableMat);
      line.frustumCulled = false;
      scene.add(line);
      if (off < 0) lift.line = line;
    }
    // 支架（实例化矩阵）
    const nT = Math.max(3, Math.round(lift.len / 95));
    for (let i = 1; i < nT; i++) {
      const t = i / nT;
      const p = cablePoint(lift, t);
      const gy = terrainH(p.x, p.z);
      const hgt = Math.max(6, p.y - gy + 1.5);
      q.setFromAxisAngle(Y, yawL); sv.set(1, hgt / 12, 1); pv.set(p.x, gy - 0.3, p.z);
      towerMatrices.push(m4.compose(pv, q, sv).clone());
    }
    // 站台
    for (const [pt, hh] of [[lift.a3, ha], [lift.b3, hb]]) {
      q.setFromAxisAngle(Y, yawL); sv.set(1, 1, 1); pv.set(pt.x, hh, pt.z);
      stationMatrices.push(m4.compose(pv, q, sv).clone());
    }
    // 吊椅（每部 10 个，单网格）
    const chairMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 });
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const cm = new THREE.Mesh(chairGeo, chairMat); cm.castShadow = true; g.add(cm);
      g.userData.t = i / 10; g.userData.dir = 1;
      scene.add(g);
      lift.chairs.push(g);
    }
    W.lifts.push(lift);
  }
  const tInst = new THREE.InstancedMesh(towerGeo, towerMat, towerMatrices.length);
  towerMatrices.forEach((m, i) => tInst.setMatrixAt(i, m));
  tInst.instanceMatrix.needsUpdate = true; tInst.frustumCulled = false; tInst.castShadow = true; tInst.receiveShadow = true;
  scene.add(tInst);
  const sInst = new THREE.InstancedMesh(stationGeo, stationMat, stationMatrices.length);
  stationMatrices.forEach((m, i) => sInst.setMatrixAt(i, m));
  sInst.instanceMatrix.needsUpdate = true; sInst.frustumCulled = false; sInst.castShadow = true; sInst.receiveShadow = true;
  scene.add(sInst);
}
function nearestLiftBase(x, z) {
  let best = null, bd = 20;
  for (const l of W.lifts) {
    const d = Math.hypot(x - l.a.x, z - l.a.z);
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}

/* ---------------- 收集物：雪晶 ---------------- */
const CRYSTAL_SPOTS = [
  [-20, -560], [220, -420], [-330, -340], [520, -150], [-520, -60], [390, 240],
  [-230, 380], [260, 560], [-420, 560], [70, 140], [660, 20], [-700, 160],
];
function buildCrystals(scene) {
  const geo = new THREE.IcosahedronGeometry(1.0, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0x4de8ff });
  const haloGeo = new THREE.IcosahedronGeometry(1.65, 0);
  const haloMat = new THREE.MeshBasicMaterial({ color: 0x9ff4ff, wireframe: true, transparent: true, opacity: 0.45 });
  for (const [x, z] of CRYSTAL_SPOTS) {
    const y = terrainH(x, z) + 2.2;
    const g = new THREE.Group();
    const m = new THREE.Mesh(geo, mat); g.add(m);
    const h = new THREE.Mesh(haloGeo, haloMat); g.add(h);
    g.position.set(x, y, z);
    scene.add(g);
    W.crystals.push({ g, x, z, y, got: false });
  }
}

/* ---------------- 竞速旗门 ---------------- */
function buildGates(scene) {
  const tr = TRAILS[0].pts;
  const poleGeo = new THREE.CylinderGeometry(0.16, 0.16, 5, 5);
  const matA = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const matB = new THREE.MeshBasicMaterial({ color: 0x2f7df6 });
  const bannerGeo = new THREE.BoxGeometry(18, 0.9, 0.2);
  const bMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9 });
  const total = 12;
  // 沿折线按累计长度取点
  const segLens = []; let tot = 0;
  for (let i = 0; i < tr.length - 1; i++) { const l = Math.hypot(tr[i + 1][0] - tr[i][0], tr[i + 1][1] - tr[i][1]); segLens.push(l); tot += l; }
  for (let k = 0; k < total; k++) {
    const target = (k + 0.6) / (total + 0.4) * tot;
    let acc = 0, si = 0;
    while (si < segLens.length - 1 && acc + segLens[si] < target) { acc += segLens[si]; si++; }
    const t = (target - acc) / segLens[si];
    const x = lerp(tr[si][0], tr[si + 1][0], t), z = lerp(tr[si][1], tr[si + 1][1], t);
    const y = terrainH(x, z);
    const yaw = Math.atan2(tr[si + 1][0] - tr[si][0], tr[si + 1][1] - tr[si][1]);
    const lat = [Math.cos(yaw), -Math.sin(yaw)];
    const g = new THREE.Group();
    const p1 = new THREE.Mesh(poleGeo, matA), p2 = new THREE.Mesh(poleGeo, matB);
    p1.position.set(-9, 2.5, 0); p2.position.set(9, 2.5, 0);
    const ban = new THREE.Mesh(bannerGeo, bMat); ban.position.set(0, 5.0, 0);
    g.add(p1, p2, ban);
    g.position.set(x, y, z); g.rotation.y = yaw;
    g.visible = false;
    scene.add(g);
    W.gates.push({ g, x, z, y, yaw, lat, passed: false });
  }
}

/* ---------------- 降雪粒子 ---------------- */
function buildSnow(scene, camera) {
  const COUNT = 1500;
  const pos = new Float32Array(COUNT * 3);
  const vel = new Float32Array(COUNT * 2);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 90;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 55;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    vel[i * 2] = 0.6 + Math.random() * 1.2; vel[i * 2 + 1] = 1.6 + Math.random() * 2.6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.22, map: softDotTexture(), transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true, color: 0xffffff });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  W.snow = { pts, pos, vel, count: COUNT, origin: new THREE.Vector3() };
}

/* ---------------- 雪雾粒子池 ---------------- */
function buildSpray(scene) {
  const COUNT = 420;
  const pos = new Float32Array(COUNT * 3);
  const life = new Float32Array(COUNT);
  const vel = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) { pos[i * 3 + 1] = -9999; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.7, map: softDotTexture(), transparent: true, opacity: 0.85, depthWrite: false, sizeAttenuation: true, color: 0xffffff });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  W.spray = { pts, pos, vel, life, count: COUNT, head: 0 };
}
function spawnSpray(x, y, z, vx, vy, vz, n) {
  const S = W.spray; if (!S) return;
  for (let i = 0; i < n; i++) {
    const k = S.head; S.head = (S.head + 1) % S.count;
    S.pos[k * 3] = x + (Math.random() - 0.5) * 0.5;
    S.pos[k * 3 + 1] = y + Math.random() * 0.25;
    S.pos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
    S.vel[k * 3] = vx + (Math.random() - 0.5) * 3.5;
    S.vel[k * 3 + 1] = vy + Math.random() * 2.8;
    S.vel[k * 3 + 2] = vz + (Math.random() - 0.5) * 3.5;
    S.life[k] = 0.45 + Math.random() * 0.45;
  }
}

/* ---------------- 雪地摩托模型（细模；停在村口 & 骑乘共用） ---------------- */
function buildSnowmobileModel(bodyColor) {
  bodyColor = bodyColor || 0xd8362a;
  const g = new THREE.Group();
  const body = stdMat(bodyColor, 0.36, 0.35), accent = stdMat(0xf1f4f8, 0.4, 0.15), dark = stdMat(0x1d222b, 0.65, 0.25), black = stdMat(0x0d1014, 0.92, 0.02);
  const metal = stdMat(0xa9b3c0, 0.32, 0.88);
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.38, side: THREE.DoubleSide });
  const P = (geo, mat, sx, sy, sz, x, y, z, rx, ry, rz) => g.add(mkPart(geo, mat, sx, sy, sz, x, y, z, rx, ry, rz));
  const B = G_UNIT.box, C = G_UNIT.cyl, S = G_UNIT.sph, CO = G_UNIT.cone;
  // 车体 / 引擎盖 / 前杠
  P(B, body, 0.68, 0.38, 1.36, 0, 0.64, 0.0);
  P(B, body, 0.58, 0.24, 0.46, 0, 0.74, 0.80, 0.30, 0, 0);
  P(B, body, 0.50, 0.20, 0.30, 0, 0.64, 1.05, 0.55, 0, 0);
  P(B, dark, 0.62, 0.12, 0.12, 0, 0.50, 1.17, 0.2, 0, 0);
  P(B, dark, 0.06, 0.26, 1.10, -0.37, 0.56, 0.0); P(B, dark, 0.06, 0.26, 1.10, 0.37, 0.56, 0.0);
  P(B, accent, 0.695, 0.055, 0.92, 0, 0.76, 0.02);
  P(B, dark, 0.56, 0.22, 1.02, 0, 0.84, -0.28);           // 座下副车架
  P(B, dark, 0.34, 0.22, 0.06, 0, 0.93, 0.50, -0.35, 0, 0); // 仪表台
  // 座椅 + 靠背
  P(B, black, 0.50, 0.15, 0.92, 0, 0.99, -0.30);
  P(B, black, 0.48, 0.22, 0.14, 0, 1.06, -0.78, -0.22, 0, 0);
  // 履带 + 齿块 + 后轮 + 雪挡
  P(B, black, 0.56, 0.34, 1.25, 0, 0.24, -0.44);
  for (let i = 0; i < 8; i++) P(B, black, 0.58, 0.05, 0.08, 0, 0.055, -1.0 + i * 0.17);
  P(C, black, 0.11, 0.10, 0.11, -0.30, 0.12, -1.04, 0, 0, Math.PI / 2);
  P(C, black, 0.11, 0.10, 0.11, 0.30, 0.12, -1.04, 0, 0, Math.PI / 2);
  P(B, dark, 0.60, 0.06, 1.38, 0, 0.44, -0.42);
  P(B, dark, 0.54, 0.20, 0.03, 0, 0.14, -1.12, 0.22, 0, 0);
  P(B, black, 0.56, 0.30, 0.10, 0, 0.30, -1.00);          // 履带尾罩
  // 前双雪橇 + 减震支柱 + A 臂
  for (const sgn of [-1, 1]) {
    P(B, black, 0.13, 0.035, 0.86, sgn * 0.42, 0.045, 0.84);
    P(B, black, 0.13, 0.035, 0.26, sgn * 0.42, 0.105, 1.33, -0.55, 0, 0);
    P(C, metal, 0.035, 0.50, 0.035, sgn * 0.40, 0.30, 0.86, 0.12, 0, sgn * -0.10);
    P(B, dark, 0.06, 0.05, 0.50, sgn * 0.34, 0.40, 0.80, 0.10, 0, 0);
  }
  // 车把 / 立柱 / 挡风 / 握把
  P(C, dark, 0.035, 0.42, 0.035, 0, 1.00, 0.44, -0.32, 0, 0);
  P(C, metal, 0.024, 0.90, 0.024, 0, 1.19, 0.34, 0, 0, Math.PI / 2);
  P(C, black, 0.036, 0.16, 0.036, -0.45, 1.19, 0.34, 0, 0, Math.PI / 2);
  P(C, black, 0.036, 0.16, 0.036, 0.45, 1.19, 0.34, 0, 0, Math.PI / 2);
  g.add(mkPart(B, glass, 0.50, 0.36, 0.025, 0, 1.05, 0.52, -0.50, 0, 0));
  // 灯 / 排气
  g.add(mkPart(B, glowMat(0xfff0c2, 'moto-head'), 0.26, 0.12, 0.06, 0, 0.74, 1.16, 0.45, 0, 0));
  g.add(mkPart(B, glowMat(0xff3b30, 'moto-tail'), 0.30, 0.06, 0.05, 0, 0.86, -0.88));
  P(C, metal, 0.05, 0.55, 0.05, 0.33, 0.36, -0.52, Math.PI / 2 - 0.12, 0, 0);
  return g;
}
function buildSnowmobile(scene) {
  const g = buildSnowmobileModel(0xd8362a);
  const x = 62, z = 934, y = terrainH(x, z);
  g.position.set(x, y, z);
  g.rotation.y = 0.5;
  scene.add(g);
  W.snowmobile = { g, x, z, y, yaw: 0.5 };
}

/* ---------------- 世界光照 / 时段 ---------------- */
function refreshEnvMap() {
  if (!W.renderer || !THREE.PMREMGenerator || !W.sky) return;
  try {
    if (!W._envScene) {
      W._envScene = new THREE.Scene();
      const skyEnv = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), W.sky.material);
      W._envScene.add(skyEnv);
      const gnd = new THREE.Mesh(new THREE.SphereGeometry(46, 16, 8, 0, TAU, Math.PI * 0.5, Math.PI * 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }));
      W._envScene.add(gnd);
      W._envGndMat = gnd.material;
      W._pmrem = new THREE.PMREMGenerator(W.renderer);
    }
    const t = TOD[G.timeOfDay];
    W._envGndMat.color.setRGB(
      clamp(0.30 + t.sunCol[0] * 0.45 + t.hemiSky[0] * 0.18, 0, 1.0),
      clamp(0.30 + t.sunCol[1] * 0.45 + t.hemiSky[1] * 0.18, 0, 1.0),
      clamp(0.32 + t.sunCol[2] * 0.45 + t.hemiSky[2] * 0.18, 0, 1.0));
    const rt = W._pmrem.fromScene(W._envScene, 0.035, 0.5, 120);
    if (W._envRT) W._envRT.dispose();
    W._envRT = rt;
    W.scene.environment = rt.texture;
  } catch (e) { /* 环境反射失败不影响主流程 */ }
}

function applyTimeOfDay(i) {
  G.timeOfDay = ((i % TOD.length) + TOD.length) % TOD.length;
  const t = TOD[G.timeOfDay];
  const sd = new THREE.Vector3(t.sun[0], t.sun[1], t.sun[2]).normalize();
  W.sunDir = sd;
  W.sun.color.setRGB(t.sunCol[0], t.sunCol[1], t.sunCol[2]);
  W.sun.intensity = t.dirI;
  W.hemi.color.setRGB(t.hemiSky[0], t.hemiSky[1], t.hemiSky[2]);
  W.hemi.groundColor.setRGB(t.hemiGnd[0], t.hemiGnd[1], t.hemiGnd[2]);
  W.hemi.intensity = t.hemiI;
  W.scene.fog.color.setRGB(t.fog[0], t.fog[1], t.fog[2]);
  W.scene.fog.density = t.fogD;
  W.scene.background = new THREE.Color(t.fog[0], t.fog[1], t.fog[2]);
  const su = W.skyU;
  su.uTop.value.setRGB(t.top[0], t.top[1], t.top[2]);
  su.uBot.value.setRGB(t.bot[0], t.bot[1], t.bot[2]);
  su.uSunDir.value.copy(sd);
  su.uSunCol.value.setRGB(t.sunCol[0], t.sunCol[1], t.sunCol[2]);
  su.uStars.value = t.stars; su.uGlow.value = t.glow;
  const tu = W.terrainU;
  tu.uSunDir.value.copy(sd);
  tu.uSunCol.value.setRGB(t.sunCol[0], t.sunCol[1], t.sunCol[2]);
  tu.uNight.value = t.stars;
  const fu = W.farU;
  if (fu) {
    fu.uSunDir.value.copy(sd);
    fu.uSunCol.value.setRGB(t.sunCol[0], t.sunCol[1], t.sunCol[2]);
    fu.uSkyTop.value.setRGB(t.top[0], t.top[1], t.top[2]);
    fu.uSkyBot.value.setRGB(t.bot[0], t.bot[1], t.bot[2]);
    fu.uFogCol.value.setRGB(t.fog[0], t.fog[1], t.fog[2]);
    fu.uNight.value = t.stars;
  }
  // 窗户 / 串灯 / 灯柱亮度（emissive 材质：夜里会被泛光晕开）
  const eW = t.stars > 0.9 ? 3.0 : t.stars > 0.15 ? 1.9 : 0.35;
  if (W.windowMat) W.windowMat.emissiveIntensity = eW;
  if (W.fairyMat) W.fairyMat.emissiveIntensity = eW * 1.15;
  if (W.lampMat) W.lampMat.emissiveIntensity = eW * 1.3;
  if (W.fireLight) W.fireLight.intensity = G.timeOfDay === 3 ? 3.6 : G.timeOfDay === 2 ? 2.6 : 0.9;
  // 后期曝光与色调
  setPostExposure(t.expo || 1.0, t.bloom === undefined ? 0.3 : t.bloom);
  if (t.tint) { POST.grad.r = t.tint[0]; POST.grad.g = t.tint[1]; POST.grad.b = t.tint[2]; }
  refreshEnvMap();
}

/* ---------------- 世界更新 ---------------- */
function updateWorld(dt, camPos, time) {
  W.time = time;
  if (W.envU) W.envU.uTime.value = time;              // v3.3：水波 / 草丛风摆 / 云影共用动画时间
  if (window.updateBiomeGrassCarpet) window.updateBiomeGrassCarpet(camPos, time);
  // 太阳光跟随（让阴影方向一致，仅方向性）
  W.sky.position.copy(camPos);
  W.skyU.uTime.value = time;
  // 缆车吊椅
  for (const l of W.lifts) {
    for (const c of l.chairs) {
      let t = c.userData.t + dt * 0.016 * c.userData.dir;
      if (t > 1) { t = 1; c.userData.dir = -1; } else if (t < 0) { t = 0; c.userData.dir = 1; }
      c.userData.t = t;
      const p = cablePoint(l, t);
      c.position.set(p.x, p.y, p.z);
      c.rotation.y = Math.atan2(l.b3.x - l.a3.x, l.b3.z - l.a3.z);
    }
  }
  // 降雪粒子
  const S = W.snow;
  if (S) {
    const snowBiome = (typeof biomeOf !== 'function') || biomeOf(G.map) === 'snow';
    S.pts.visible = G.weather > 0 && !W.ink && snowBiome;
    if (G.weather > 0 && !W.ink && snowBiome) {
      const spd = G.weather === 2 ? 1.7 : 1.0;
      S.pts.material.size = G.weather === 2 ? 0.30 : 0.22;
      const cnt = S.count;
      const px = S.pos;
      for (let i = 0; i < cnt; i++) {
        let y = px[i * 3 + 1] - S.vel[i * 2 + 1] * spd * dt;
        let x = px[i * 3] - S.vel[i * 2] * spd * dt - 0.8 * dt;
        if (y < -27) { y += 55; x = px[i * 3] + (Math.random() - 0.5) * 4; }
        if (x < -45) x += 90;
        px[i * 3] = x; px[i * 3 + 1] = y;
      }
      S.pts.position.set(camPos.x, camPos.y + 8, camPos.z);
      S.pts.geometry.attributes.position.needsUpdate = true;
    }
  }
  // 雪雾
  const P = W.spray;
  if (P) {
    const pos = P.pos, vel = P.vel, life = P.life;
    let any = false;
    for (let i = 0; i < P.count; i++) {
      if (life[i] > 0) {
        life[i] -= dt;
        any = true;
        if (life[i] <= 0) { pos[i * 3 + 1] = -9999; continue; }
        vel[i * 3 + 1] -= 6.5 * dt;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
    }
    if (any || P._dirty) { P.pts.geometry.attributes.position.needsUpdate = true; P._dirty = any; }
  }
  // 雪晶旋转
  for (const c of W.crystals) {
    if (c.got) continue;
    c.g.rotation.y += dt * 1.6;
    c.g.position.y = c.y + Math.sin(time * 2.2 + c.x) * 0.45;
  }
  // 篝火摆动
  if (W.fire) {
    W.fire.scale.set(1 + Math.sin(time * 13) * 0.08, 1 + Math.sin(time * 11) * 0.16, 1 + Math.cos(time * 9) * 0.08);
    W.fire.material.color.setHSL(0.055 + Math.sin(time * 9) * 0.015, 1, 0.52);
  }
  if (W.fire2) { W.fire2.scale.set(1 + Math.sin(time * 17 + 1.3) * 0.10, 1 + Math.sin(time * 15 + 0.6) * 0.20, 1 + Math.cos(time * 12) * 0.10); }
  if (W.fireLight) W.fireLight.intensity = (G.timeOfDay === 3 ? 3.2 : G.timeOfDay === 2 ? 2.2 : 1.0) * (0.82 + 0.18 * Math.sin(time * 11) * Math.sin(time * 7.3));
  // 烟囱炊烟
  const SM = W.smoke;
  if (SM) {
    const pos = SM.pos, data = SM.data;
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      d.ph += dt * d.sp; if (d.ph > 1) d.ph -= 1;
      const t = d.ph;
      pos[i * 3] = d.x + Math.sin(t * 5.0 + d.seed) * (0.25 + t * 1.9) + t * 2.2;
      pos[i * 3 + 1] = d.y + t * 6.0;
      pos[i * 3 + 2] = d.z + Math.cos(t * 4.0 + d.seed) * (0.25 + t * 1.4);
    }
    SM.pts.geometry.attributes.position.needsUpdate = true;
  }
}

/* ---------------- 静态碰撞检测 ---------------- */
function collideStatic(x, z) {
  // 返回撞到的障碍物 [x,z,r] 或 null
  const cx = Math.floor(x / HASH_CELL) + 512, cz = Math.floor(z / HASH_CELL) + 512;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const key = (cx + dx) * 1024 + (cz + dz);
    const tr = W.treeHash.get(key);
    if (tr) for (const t of tr) { const d = Math.hypot(x - t[0], z - t[1]); if (d < t[2] + 0.55) return t; }
    const rk = W.rockHash.get(key);
    if (rk) for (const t of rk) { const d = Math.hypot(x - t[0], z - t[1]); if (d < t[2] + 0.6) return t; }
  }
  return null;
}

/* ---------------- 远山天际线 ---------------- */
function buildFarRange(scene) {
  // 环形程序化雪山：内缘紧贴主地形外沿(r=1150)，外缘 r=5200；顶点存反照率+岩面权重，实时光照+大气透视在片元里算
  // 细分大幅提高：低角向分辨率会把远山画成一排竖直白条（旧版就是这个毛病）
  const NA = (W.lite ? 384 : 640), NR = (W.lite ? 20 : 28);
  const R0 = 1150, R1 = 5600;
  const n2 = (x, z) => fbm(x, z, 5);
  function ridge(x, z) {
    const a = 1 - Math.abs(2 * n2(x * 0.0011 + 3.7, z * 0.0011 - 8.2) - 1);
    const b2 = 1 - Math.abs(2 * n2(x * 0.0034 - 11.4, z * 0.0034 + 4.9) - 1);
    const c2 = n2(x * 0.00052 + 31.0, z * 0.00052 + 17.0);
    const d2 = 1 - Math.abs(2 * n2(x * 0.0052 + 5.1, z * 0.0052 - 2.7) - 1);   // 中高频：山脊齿状细节（压低幅度，否则法线逐列跳变成竖条纹）
    return a * 0.58 + b2 * 0.18 * (0.4 + 0.6 * a) + c2 * 0.23 + d2 * 0.055 * a;
  }
  function farH(x, z, r) {
    const t = (r - R0) / (R1 - R0);
    // 更长的山麓过渡（0→0.32），避免远山在雪场边上突然立成一面墙
    const env = Math.pow(Math.sin(Math.PI * clamp(0.04 + t * 1.04, 0, 1)), 0.66);
    const foot = smoothstep(0.0, 0.34, t) * 130;
    return (foot + (150 + 1120 * ridge(x, z)) * env) - 30;
  }
  const vcount = (NA + 1) * (NR + 1);
  const pos = new Float32Array(vcount * 3), col = new Float32Array(vcount * 3), rockA = new Float32Array(vcount);
  const idx = new Uint32Array(NA * NR * 6);
  let p = 0;
  const H = new Float32Array(vcount);
  for (let ia = 0; ia <= NA; ia++) {
    const th = (ia / NA) * TAU;
    for (let ir = 0; ir <= NR; ir++) {
      const r = R0 + (ir / NR) * (R1 - R0);
      const x = Math.cos(th) * r, z = Math.sin(th) * r;
      const h = farH(x, z, r);
      H[p] = h;
      pos[p * 3] = x; pos[p * 3 + 1] = h; pos[p * 3 + 2] = z;
      p++;
    }
  }
  let k = 0;
  for (let ia = 0; ia < NA; ia++) {
    for (let ir = 0; ir < NR; ir++) {
      const A = ia * (NR + 1) + ir, B = A + 1, C = A + (NR + 1), D = C + 1;
      idx[k++] = A; idx[k++] = C; idx[k++] = B;
      idx[k++] = B; idx[k++] = C; idx[k++] = D;
    }
  }
  for (let ia = 0; ia <= NA; ia++) {
    for (let ir = 0; ir <= NR; ir++) {
      const i = ia * (NR + 1) + ir;
      const ia2 = Math.min(NA, ia + 1), ia0 = Math.max(0, ia - 1);
      const ir2 = Math.min(NR, ir + 1), ir0 = Math.max(0, ir - 1);
      const iA = ia2 * (NR + 1) + ir, iB = ia0 * (NR + 1) + ir;
      const iC = ia * (NR + 1) + ir2, iD = ia * (NR + 1) + ir0;
      const r = Math.hypot(pos[i * 3], pos[i * 3 + 2]) || 1;
      const tx = -Math.sin(ia / NA * TAU), tz = Math.cos(ia / NA * TAU);
      const rx = pos[i * 3] / r, rz = pos[i * 3 + 2] / r;
      const dth = (H[iA] - H[iB]) / (2 * (TAU * r / NA) || 1);
      const dr = (H[iC] - H[iD]) / (2 * ((R1 - R0) / NR));
      const gx = rx * -dr + tx * -dth, gz = rz * -dr + tz * -dth;
      const slope = Math.sqrt(gx * gx + gz * gz);
      const hh = H[i];
      // 岩带：陡坡 + 高海拔条带 + 噪声 → 雪与裸岩交错，形成写实雪峰纹理
      const rockF = smoothstep(0.52, 1.15, slope * (0.85 + 0.3 * fbm(pos[i * 3] * 0.004, pos[i * 3 + 2] * 0.004, 2)));
      const alpine = smoothstep(620, 1150, hh) * (0.45 + 0.55 * fbm(pos[i * 3] * 0.008 + 7, pos[i * 3 + 2] * 0.008, 3));
      const bands = Math.max(0, Math.sin(hh * 0.045 + fbm(pos[i * 3] * 0.01, pos[i * 3 + 2] * 0.01, 2) * 6.0) - 0.25) * 0.55;
      const rock = clamp(rockF + alpine * 0.55 + bands * 0.42 * smoothstep(160, 520, hh), 0, 0.94);
      const snow = [0.84, 0.89, 0.97], rk = [0.27, 0.30, 0.38];
      col[i * 3] = lerp(snow[0], rk[0], rock);
      col[i * 3 + 1] = lerp(snow[1], rk[1], rock);
      col[i * 3 + 2] = lerp(snow[2], rk[2], rock);
      rockA[i] = rock;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aRock', new THREE.BufferAttribute(rockA, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const u = {
    uSunDir: { value: new THREE.Vector3(0.35, 0.5, -0.42).normalize() },
    uSunCol: { value: new THREE.Color(1, 0.96, 0.9) },
    uSkyTop: { value: new THREE.Color(0.08, 0.3, 0.8) },
    uSkyBot: { value: new THREE.Color(0.62, 0.82, 1) },
    uFogCol: { value: new THREE.Color(0.74, 0.86, 1) },
    uNight: { value: 0 },
  };
  const farMat = new THREE.ShaderMaterial({
    uniforms: u, fog: false, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 color; attribute float aRock;
      varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vRock;
      void main(){
        vC = color; vRock = aRock;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyBot, uFogCol; uniform float uNight;
      varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vRock;
      void main(){
        vec3 N = normalize(vN);
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vW);
        float ndl = dot(N, L);
        // 岩雪权重：直接用顶点烘焙的岩量（坡度+海拔带+分形噪声），避免规则条纹
        float albRock = 1.0 - smoothstep(0.34, 0.52, vC.r);
        float rock = clamp(vRock * 0.62 + albRock * 0.50, 0.0, 1.0);
        // 低频率山体明暗起伏（雪沟/山脊受光差异），破掉大片平涂
        float n1 = sin(vW.x * 0.0085 + sin(vW.z * 0.0071) * 2.3) * sin(vW.z * 0.0093 - vW.x * 0.0045 + vW.y * 0.0065);
        float n2 = sin(vW.y * 0.021 + vW.x * 0.0115 - vW.z * 0.008) * 0.5 + 0.5;
        // 写实朗伯带柔和高光包裹：背光面保留冷调环境光
        float diff = clamp((ndl + 0.30) / 1.30, 0.0, 1.0);
        vec3 alb = mix(vec3(0.96, 0.975, 1.0), vec3(0.25, 0.27, 0.345), rock);
        alb *= 0.94 + 0.05 * n1 + 0.04 * (n2 - 0.5);
        // 中频细节法线扰动：破掉低网格带来的整列明暗条纹
        float dn = sin(vW.x * 0.021 + vW.z * 0.013) * 0.5 + sin(vW.z * 0.017 - vW.x * 0.009 + vW.y * 0.011) * 0.5;
        diff = clamp(diff + dn * 0.045 * (1.0 - 0.5 * rock), 0.0, 1.0);
        vec3 amb = mix(uFogCol * 0.55, uSkyTop * 0.50 + uSkyBot * 0.78, 0.5 + 0.5 * N.y);
        vec3 col = alb * (amb * 0.62 + uSunCol * diff * mix(1.0, 0.86, rock));
        // 背光雪面通透冷光
        col += vec3(0.09, 0.14, 0.26) * (1.0 - diff) * (1.0 - rock) * 0.40;
        // 大气透视：越远越融入地平线雾色
        float dist = length(cameraPosition - vW);
        float haze = 1.0 - exp(-dist * 0.00017);
        // 高度分层：山脚/谷地更浓（空气沉积），峰顶更透，形成上下渐变而不是一条白带
        float lowBand = 1.0 - smoothstep(-40.0, 520.0, vW.y);
        haze *= 0.30 + 0.36 * lowBand;   // v3.10：低海拔雾化减半——原来远山山脚整片融成一条浅蓝"墙"，现在能看到雪坡和岩带
        vec3 hz = mix(uFogCol, uSkyBot, 0.42) * vec3(0.96, 0.98, 1.0);
        col = mix(col, hz, clamp(haze * 0.50, 0.0, 0.62));
        // 朝阳方向散射亮边
        float sunSide = pow(max(dot(-V, L), 0.0), 4.0);
        col += uSunCol * sunSide * 0.14 * (1.0 - rock * 0.5);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, farMat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  W.farMesh = mesh;
  W.farMat = farMat;
  W.farU = u;
}

/* ---------------- 初始化整个世界 ---------------- */
function initWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false, depth: true });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.autoClear = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = true;
  renderer.outputEncoding = THREE.LinearEncoding;
  renderer.toneMapping = THREE.NoToneMapping;
  if (window.armTuneOnRenderer) armTuneOnRenderer(renderer);
  W.renderer = renderer;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xccd9ee, 0.00019);
  W.scene = scene;
  const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.22, 9000);
  camera.position.set(0, 700, 0);
  W.camera = camera;

  const hemi = new THREE.HemisphereLight(0xbfdcff, 0x8890a0, 0.9);
  scene.add(hemi); W.hemi = hemi;
  const sun = new THREE.DirectionalLight(0xfff4e0, 1.2);
  sun.position.set(300, 700, -400);
  sun.castShadow = true;
  const maxTex = renderer.capabilities.maxTextureSize || 2048;
  const sm = maxTex >= 4096 ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  sun.shadow.camera.left = -82; sun.shadow.camera.right = 82;
  sun.shadow.camera.top = 82; sun.shadow.camera.bottom = -82;
  sun.shadow.camera.near = 20; sun.shadow.camera.far = 640;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.085;
  sun.shadow.radius = 2.4;
  scene.add(sun); scene.add(sun.target);
  W.sun = sun;
  W.sunDir = new THREE.Vector3(0.4, 0.8, -0.4).normalize();

  buildSky(scene);
  buildTerrain(scene);
  buildFarRange(scene);
  // —— 雪地专属物件收集：切到草原 / 森林大地图时整组隐藏（W.snowObjs） ——
  const snowObjs = [];
  const _sceneAdd = scene.add.bind(scene);
  scene.add = (...objs) => { for (const o of objs) snowObjs.push(o); return _sceneAdd(...objs); };
  buildForest(scene);
  buildRocks(scene);
  buildVillage(scene);
  buildRamps(scene);
  buildLake(scene);
  if (typeof buildClimbZone === 'function') buildClimbZone(scene);
  if (typeof buildWingZone === 'function') buildWingZone(scene);
  if (typeof buildParaglideZone === 'function') buildParaglideZone(scene);
  buildLifts(scene);
  buildCrystals(scene);
  buildGates(scene);
  buildSnow(scene, camera);
  buildSpray(scene);
  buildSnowmobile(scene);
  scene.add = _sceneAdd;
  W.snowObjs = snowObjs.filter(o => o && !(W.snow && o === W.snow.pts) && !(W.spray && o === W.spray.pts));

  // 角色脚下贴片阴影（真实阴影开启后仅作极弱的接触暗部补充）
  const shGeo = new THREE.CircleGeometry(1, 18); shGeo.rotateX(-Math.PI / 2);
  const shMat = new THREE.MeshBasicMaterial({ color: 0x14284a, transparent: true, opacity: 0.10, depthWrite: false });
  const shadow = new THREE.Mesh(shGeo, shMat);
  shadow.position.set(0, -9999, 0);
  shadow.frustumCulled = false;
  shadow.visible = false;
  scene.add(shadow);
  W.shadow = shadow;

  applyTimeOfDay(G.timeOfDay);
}

/* ---------------- 太阳阴影相机跟随焦点 ---------------- */
function updateSunFollow(fx, fy, fz) {
  if (!W.sun) return;
  const sd = W.sunDir || new THREE.Vector3(0.4, 0.8, -0.4);
  const s = W.sun.shadow;
  const ext = (s && s.camera) ? s.camera.right : 82;
  const k = ext * 3.1;
  W.sun.target.position.set(fx, fy, fz);
  W.sun.position.set(fx + sd.x * k, fy + sd.y * k, fz + sd.z * k);
  W.sun.target.updateMatrixWorld();
}

/* ---------------- 小地图底图 ---------------- */
function buildMinimapBase(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const R = WORLD, sc = (WORLD * 2) / size;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = -R + px * sc, z = -R + py * sc;
      const h = terrainH(x, z);
      const gx = terrainH(x + 12, z) - h, gz = terrainH(x, z + 12) - h;
      const shade = clamp(0.5 + (-gx - gz) * 0.012, 0.15, 1);
      const t = clamp(h / 780, 0, 1);
      const r = lerp(40, 235, t) * shade + 30;
      const g = lerp(70, 242, t) * shade + 30;
      const b = lerp(110, 255, t) * shade + 32;
      const k = (py * size + px) * 4;
      img.data[k] = clamp(r, 0, 255); img.data[k + 1] = clamp(g, 0, 255); img.data[k + 2] = clamp(b, 0, 255); img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // 雪道
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const tr of TRAILS) {
    ctx.strokeStyle = tr.color; ctx.globalAlpha = 0.75; ctx.lineWidth = 3;
    ctx.beginPath();
    tr.pts.forEach((p, i) => { const px = (p[0] + R) / sc, py = (p[1] + R) / sc; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.stroke();
  }
  // 缆车
  ctx.globalAlpha = 0.85; ctx.strokeStyle = '#1f2630'; ctx.setLineDash([4, 4]); ctx.lineWidth = 2;
  for (const l of LIFT_DEFS) {
    ctx.beginPath();
    ctx.moveTo((l.a[0] + R) / sc, (l.a[1] + R) / sc); ctx.lineTo((l.b[0] + R) / sc, (l.b[1] + R) / sc); ctx.stroke();
  }
  ctx.setLineDash([]); ctx.globalAlpha = 1;
  // 镜冰湖
  ctx.fillStyle = '#8fd8f2'; ctx.strokeStyle = '#2b4a5e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc((LAKE.x + R) / sc, (LAKE.z + R) / sc, LAKE.r / sc, 0, TAU); ctx.fill(); ctx.stroke();
  // 小镇
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc((VILLAGE.x + R) / sc, (VILLAGE.z + R) / sc, 5, 0, TAU); ctx.fill();
  return c;
}