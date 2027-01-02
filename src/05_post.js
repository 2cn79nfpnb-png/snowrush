/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 05 电影级后期管线
 *   场景 →(MSAA HDR-ish RT)→ 亮部提取 → 高斯泛光 → ACES 胶片调色 + 暗角 + 颗粒
 *   另外负责：每帧/每时段的曝光、电影对比度、轻微色偏
 * ===================================================================== */
const POST = {
  ok: false, w: 0, h: 0, bw: 0, bh: 0,
  sceneRT: null, sceneRT2: null, dualOn: false, depthOK: false,
  bloomA: null, bloomB: null,
  quadScene: null, quadCam: null, quad: null,
  mBright: null, mBlur: null, mComp: null,
  msaa: 0, useFxaa: true,   // v3.1：不再用 4× MSAA（手机 GPU 4× 带宽太贵）→ 普通 RT + FXAA；顺带拿到深度贴图给帧生成用
  exposure: 1.0, bloomStr: 0.30, vig: 0.42, grain: 0.028, sat: 1.06, contrast: 1.04,
  grad: { r: 1.0, g: 1.0, b: 1.0 },
  budget: 1, bloomIters: 2,
};

/* 场景 RT 工厂：WebGL2 下挂一张深度贴图（帧生成的深度重投影要用） */
function _mkSceneRT(w, h, withDepth) {
  const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false });
  rt.texture.generateMipmaps = false;
  if (withDepth && POST.depthOK) {
    try {
      const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      dt.minFilter = THREE.NearestFilter; dt.magFilter = THREE.NearestFilter;
      rt.depthTexture = dt;
    } catch (e) { rt.depthTexture = null; }
  }
  return rt;
}
function _sizeSceneRT(rt, w, h) {
  if (!rt) return;
  if (rt.depthTexture) { rt.depthTexture.image.width = w; rt.depthTexture.image.height = h; }
  rt.setSize(w, h);
}
/* 帧生成开启/关闭时调用：开 → 多分一块带深度的场景 RT 做 ping-pong；关 → 释放 */
function postSetDual(on) {
  if (!POST.ok) return;
  on = !!on && POST.depthOK;
  if (on && !POST.sceneRT2) POST.sceneRT2 = _mkSceneRT(Math.max(2, POST.w || 2), Math.max(2, POST.h || 2), true);
  if (!on && POST.sceneRT2) { if (POST.sceneRT2.depthTexture) POST.sceneRT2.depthTexture.dispose(); POST.sceneRT2.dispose(); POST.sceneRT2 = null; }
  POST.dualOn = on;
}

const _POST_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function initPost() {
  const r = W.renderer;
  POST.depthOK = !!r.capabilities.isWebGL2;
  POST.msaa = 0; POST.useFxaa = true;
  POST.sceneRT = _mkSceneRT(4, 4, true);
  const bopt = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false };
  POST.bloomA = new THREE.WebGLRenderTarget(2, 2, bopt);
  POST.bloomB = new THREE.WebGLRenderTarget(2, 2, bopt);
  POST.bloomA.texture.generateMipmaps = false; POST.bloomB.texture.generateMipmaps = false;

  POST.quadScene = new THREE.Scene();
  POST.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  POST.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  POST.quad.frustumCulled = false;
  POST.quadScene.add(POST.quad);

  POST.mBright = new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.78 }, uKnee: { value: 0.30 } },
    vertexShader: _POST_VS,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold, uKnee;
      varying vec2 vUv;
      void main(){
        vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
        c += texture2D(tSrc, vUv + uTexel * vec2( 0.5, -0.5)).rgb;
        c += texture2D(tSrc, vUv + uTexel * vec2(-0.5,  0.5)).rgb;
        c += texture2D(tSrc, vUv + uTexel * vec2( 0.5,  0.5)).rgb;
        c *= 0.25;
        float l = max(c.r, max(c.g, c.b));
        float br = smoothstep(uThreshold, uThreshold + uKnee, l);
        // 只保留亮部超出阈值的能量，避免整屏发灰
        vec3 o = c * br * br;
        gl_FragColor = vec4(o, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  POST.mBlur = new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } },
    vertexShader: _POST_VS,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tSrc; uniform vec2 uDir;
      varying vec2 vUv;
      void main(){
        vec3 c = texture2D(tSrc, vUv).rgb * 0.227027;
        c += (texture2D(tSrc, vUv + uDir * 1.3846).rgb + texture2D(tSrc, vUv - uDir * 1.3846).rgb) * 0.3162162;
        c += (texture2D(tSrc, vUv + uDir * 3.2307).rgb + texture2D(tSrc, vUv - uDir * 3.2307).rgb) * 0.0702703;
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  POST.mComp = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null }, tBloom: { value: null }, uTexel: { value: new THREE.Vector2() },
      uExposure: { value: 1.0 }, uBloomStr: { value: 0.3 }, uSat: { value: 1.06 }, uContrast: { value: 1.04 },
      uVig: { value: 0.42 }, uGrain: { value: 0.028 }, uTime: { value: 0 }, uFxaa: { value: 0 },
      uTint: { value: new THREE.Vector3(1, 1, 1) },
      uAnime: { value: 0 }, uNear: { value: 0.22 }, uFar: { value: 9000 }, uRes: { value: new THREE.Vector2(1, 1) }, tDepth: { value: null },
    },
    vertexShader: _POST_VS,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tScene, tBloom, tDepth; uniform vec2 uTexel;
      uniform float uExposure, uBloomStr, uSat, uContrast, uVig, uGrain, uTime, uFxaa;
      uniform float uAnime, uNear, uFar; uniform vec2 uRes;
      uniform vec3 uTint;
      varying vec2 vUv;
      float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
      /* v3.9 动漫渲染：把深度缓冲还原成线性视距，用来找物体轮廓 */
      float linZ(vec2 uv){ float z = texture2D(tDepth, uv).x; float ndc = z * 2.0 - 1.0; return (2.0 * uNear * uFar) / max(uFar + uNear - ndc * (uFar - uNear), 0.0001); }
      vec3 fetchFxaa(vec2 uv){
        vec3 cM = texture2D(tScene, uv).rgb;
        if (uFxaa < 0.5) return cM;
        vec3 cNW = texture2D(tScene, uv + vec2(-1.0, -1.0) * uTexel).rgb;
        vec3 cNE = texture2D(tScene, uv + vec2( 1.0, -1.0) * uTexel).rgb;
        vec3 cSW = texture2D(tScene, uv + vec2(-1.0,  1.0) * uTexel).rgb;
        vec3 cSE = texture2D(tScene, uv + vec2( 1.0,  1.0) * uTexel).rgb;
        float lM = luma(cM), lNW = luma(cNW), lNE = luma(cNE), lSW = luma(cSW), lSE = luma(cSE);
        float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
        float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        if (lMax - lMin < max(0.05, lMax * 0.12)) return cM;
        vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
        float dl = max(luma(cNW + cNE + cSW + cSE) * 0.25, 0.0001);
        dir = clamp(dir / (min(dl, 0.25) * 8.0), vec2(-1.0), vec2(1.0)) * uTexel;
        vec3 a = 0.5 * (texture2D(tScene, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tScene, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
        vec3 b = a * 0.5 + 0.25 * (texture2D(tScene, uv + dir * -0.5).rgb + texture2D(tScene, uv + dir * 0.5).rgb);
        float lB = luma(b);
        return (lB < lMin || lB > lMax) ? a : b;
      }
      vec3 aces(vec3 x){
        // Narkowicz ACES 拟合
        const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }
      void main(){
        vec3 srgb = fetchFxaa(vUv);
        // v3.10：轻度锐化补偿 FXAA 的柔化（只开 FXAA 时生效），边缘 / 雪面颗粒更清晰不发糊
        if (uFxaa > 0.5) {
          vec3 nb = texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb
                  + texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb;
          vec3 here = texture2D(tScene, vUv).rgb;
          srgb = clamp(srgb + (here - nb * 0.25) * 0.36, 0.0, 4.0);
        }
        vec3 bl = texture2D(tBloom, vUv).rgb;
        // 转到近似线性空间做曝光/泛光/胶片曲线
        vec3 lin = pow(max(srgb, 0.0), vec3(2.2));
        vec3 blin = pow(max(bl, 0.0), vec3(2.2));
        lin = lin * uExposure + blin * uBloomStr * uExposure;
        lin *= uTint;
        vec3 c = aces(lin);
        c = pow(c, vec3(1.0 / 2.2));
        // 显示空间：饱和度 / 对比度 / 暗角 / 胶片颗粒
        float l = luma(c);
        c = mix(vec3(l), c, uSat);
        c = (c - 0.5) * uContrast + 0.5;
        /* ================= v3.9 动漫渲染：暖亮冷暗调色 + 赛璐璐色阶 + 深度描边 ================= */
        if (uAnime > 0.5) {
          float lm = clamp(luma(c), 0.0, 1.0);
          // 亮部暖（阳光金）、暗部冷紫（动画里阴影从不是纯黑）
          vec3 warm = c * vec3(1.08, 1.01, 0.92) + vec3(0.012, 0.008, 0.0);
          vec3 cool = c * vec3(0.88, 0.94, 1.13) + vec3(0.020, 0.013, 0.046);
          c = mix(cool, warm, smoothstep(0.16, 0.72, lm));
          // 赛璐璐色阶：明度软量化成 6 阶（0.42 强度，不把渐变打碎）
          float l2 = clamp(luma(c), 0.0, 1.0);
          float lq = (floor(l2 * 6.0 + 0.5) + 0.5) / 6.0;
          c *= mix(1.0, (lq + 0.035) / (l2 + 0.035), 0.42);
          // 深度描边：1.25 px 邻域内视距突变处画墨线，只描 190 m 内
          vec2 px = 1.0 / max(uRes, vec2(1.0));
          float d0 = linZ(vUv);
          float d1 = linZ(vUv + vec2(px.x * 1.25, 0.0));
          float d2 = linZ(vUv - vec2(px.x * 1.25, 0.0));
          float d3 = linZ(vUv + vec2(0.0, px.y * 1.25));
          float d4 = linZ(vUv - vec2(0.0, px.y * 1.25));
          // 中心差分：细草叶这种“左右两边都是远处”的孤立像素不算边，只描真正的物体轮廓
          float gx = abs(d1 - d2), gy = abs(d3 - d4);
          float rel = max(gx, gy) / max(d0, 0.35);
          float nearFade = smoothstep(2.0, 4.0, d0);                 // 贴脸 2 m 内不描，免得糊一脸墨
          float farFade = 1.0 - smoothstep(30.0, 80.0, d0);           // 远处交给主角壳描边，后处理不描（草叶不脏）
          float edge = smoothstep(0.12, 0.28, rel) * nearFade * farFade;   // 阈值抬高：只描建筑/载具这种大块轮廓
          c = mix(c, vec3(0.050, 0.040, 0.080), clamp(edge, 0.0, 1.0) * 0.75);
        }
        vec2 q = vUv - 0.5;
        float vd = length(q * vec2(1.0, 0.82)) * 1.42;
        float vig = smoothstep(1.0, 0.36, vd);
        c *= mix(1.0, vig, uVig);
        float gr = fract(sin(dot(vUv * vec2(953.7, 701.3) + uTime * 0.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        c += gr * uGrain * (1.0 - l * 0.5);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  /* v3.2.2 墨水屏专用合成：灰度软肩 tonemap（压高光提暗部，不糊成黑白块）+ 轻锐化 + 有序抖动分色阶 */
  POST.mInk = new THREE.ShaderMaterial({
    uniforms: { tScene: { value: null }, uTexel: { value: new THREE.Vector2() } },
    vertexShader: _POST_VS,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tScene; uniform vec2 uTexel;
      varying vec2 vUv;
      float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
      float b2(vec2 p){
        float x = mod(p.x, 2.0), y = mod(p.y, 2.0);
        return x < 0.5 ? (y < 0.5 ? 0.0 : 3.0) : (y < 0.5 ? 2.0 : 1.0);
      }
      float b4(vec2 p){ return 4.0 * b2(floor(p * 0.5)) + b2(p); }
      void main(){
        vec3 c = texture2D(tScene, vUv).rgb;
        // 轻锐化：内部渲染分辨率偏低时把边缘提清楚
        vec3 n = texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb
               + texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb;
        c = clamp(c + (c - n * 0.25) * 0.55, 0.0, 1.0);
        float l = clamp(luma(c), 0.0, 1.0);
        // 轻 S 曲线拉开层次（比原来 CSS contrast(1.9) 温和得多，不把山/水压成黑块白块）
        float sc = l * l * (3.0 - 2.0 * l);
        l = mix(l, sc, 0.46);
        // 高光软肩：雪地/水面不爆白，保留纹理
        if (l > 0.80) l = 0.80 + (l - 0.80) * 0.42;
        // 暗部微抬：背光岩石/树林不至于糊成纯黑
        l = 0.022 + l * 0.955;
        l = clamp(l, 0.0, 1.0);
        // 12 级灰度 + 4x4 Bayer 有序抖动（电纸书网点感，渐变平滑又有层次）
        float th = (b4(floor(gl_FragCoord.xy)) + 0.5) / 16.0;
        float q = 11.0;
        l = floor(l * q + th) / q;
        gl_FragColor = vec4(vec3(clamp(l, 0.0, 1.0)), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  POST.ok = true;
  if (window.armTunePostParams) armTunePostParams();
}

function resizePost(sw, sh) {
  if (!POST.ok) return;
  sw = Math.max(2, Math.round(sw)); sh = Math.max(2, Math.round(sh));
  if (POST.w === sw && POST.h === sh) return;
  POST.w = sw; POST.h = sh;
  _sizeSceneRT(POST.sceneRT, sw, sh);
  _sizeSceneRT(POST.sceneRT2, sw, sh);
  const bw = Math.max(2, Math.round(sw / 4)), bh = Math.max(2, Math.round(sh / 4));
  POST.bw = bw; POST.bh = bh;
  POST.bloomA.setSize(bw, bh); POST.bloomB.setSize(bw, bh);
}

function setPostExposure(e, bloom) {
  POST.exposure = e;
  if (bloom !== undefined) POST.bloomStr = bloom;
}

/* target：null/缺省 = 直接画到屏幕；传 RT = 把最终画面写进该 RT（帧生成时由 FG 再呈屏） */
function renderPost(scene, camera, time, dt, target) {
  if (window.armShadowTick) armShadowTick();
  const r = W.renderer;
  const outT = target || null;
  // v3.2.2 墨水屏：走专用黑白合成（不走泛光/暗角/颗粒），软肩曲线 + 抖动分阶，画面看得清
  if (POST.ok && POST.mInk && typeof G !== 'undefined' && G.quality === 'ink') {
    const srt = POST.sceneRT;
    r.setRenderTarget(srt); r.clear(); r.render(scene, camera);
    POST.quad.material = POST.mInk;
    POST.mInk.uniforms.tScene.value = srt.texture;
    POST.mInk.uniforms.uTexel.value.set(1 / POST.w, 1 / POST.h);
    r.setRenderTarget(outT);
    r.render(POST.quadScene, POST.quadCam);
    return;
  }
  if (!POST.ok || !POST.enabled) { r.setRenderTarget(outT); r.clear(); r.render(scene, camera); return; }
  // 1) 场景 → RT（帧生成开启时与 FG.rt 同下标 ping-pong，保证 A/B 两帧各自带一份深度贴图）
  const srt = (target && POST.dualOn && POST.sceneRT2) ? (FG.swap ? POST.sceneRT2 : POST.sceneRT) : POST.sceneRT;
  r.setRenderTarget(srt);
  r.clear();
  r.render(scene, camera);
  // 2) 亮部提取（1/4 分辨率）
  POST.quad.material = POST.mBright;
  POST.mBright.uniforms.tSrc.value = srt.texture;
  POST.mBright.uniforms.uTexel.value.set(1 / POST.w, 1 / POST.h);
  r.setRenderTarget(POST.bloomA);
  r.render(POST.quadScene, POST.quadCam);
  // 3) 高斯模糊（手机省/中档只跑 1 轮）
  POST.quad.material = POST.mBlur;
  const dir = POST.mBlur.uniforms.uDir.value;
  const iters = (POST.bloomIters | 0) > 0 ? (POST.bloomIters | 0) : 2;
  for (let i = 0; i < iters; i++) {
    const k = 1 + i * 0.9;
    POST.mBlur.uniforms.tSrc.value = POST.bloomA.texture;
    dir.set(k / POST.bw, 0);
    r.setRenderTarget(POST.bloomB);
    r.render(POST.quadScene, POST.quadCam);
    POST.mBlur.uniforms.tSrc.value = POST.bloomB.texture;
    dir.set(0, k / POST.bh);
    r.setRenderTarget(POST.bloomA);
    r.render(POST.quadScene, POST.quadCam);
  }
  // 4) 合成到屏幕
  POST.quad.material = POST.mComp;
  const u = POST.mComp.uniforms;
  u.tScene.value = srt.texture;
  u.tBloom.value = POST.bloomA.texture;
  u.uTexel.value.set(1 / POST.w, 1 / POST.h);
  u.uExposure.value = POST.exposure;
  u.uBloomStr.value = POST.bloomStr;
  u.uSat.value = POST.sat; u.uContrast.value = POST.contrast;
  u.uVig.value = POST.vig; u.uGrain.value = POST.grain;
  u.uTime.value = (time || 0) % 100;
  u.uFxaa.value = POST.useFxaa ? 1 : 0;
  u.uTint.value.set(POST.grad.r, POST.grad.g, POST.grad.b);
  u.tDepth.value = srt.depthTexture || null;
  u.uAnime.value = ((typeof G === 'undefined' || G.anime !== false) && POST.depthOK && srt.depthTexture) ? 1 : 0;
  if (camera) { u.uNear.value = camera.near; u.uFar.value = camera.far; }
  u.uRes.value.set(POST.w, POST.h);
  r.setRenderTarget(outT);
  r.render(POST.quadScene, POST.quadCam);
}