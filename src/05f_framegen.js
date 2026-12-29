/* =====================================================================
 * 极限运动模拟器 XTREME — 05f 帧生成 v2（深度感知重投影 + 抗重影）
 *   真实帧渲染到离屏 RT（fgRT A/B 双缓冲，Post 开时场景也 ping-pong 两块带深度的 RT）；
 *   在两个真实帧之间的显示节拍上，用「相机 + 深度重投影」合成中间帧：
 *     · 中间相机 = slerp(qA,qB,p)、位置 = lerp(PA,PB,p)、fov = lerp
 *     · 对每个像素：先把视线方向投到 A 的画面取深度 → 还原世界坐标 → 反投到中间相机，
 *       于是连镜头平移（跑步 / 滑雪 / 开车）带来的视差也一起对齐（v3.0 只对旋转，平移时双影）
 *     · 天空 / 无限远（depth=1）只按旋转对齐
 *     · 动态物体（玩家、粒子、联机人偶）深度对齐后仍对不上 → 差异大门限 → 贴最近的真实帧，避免双影
 *     · 非 WebGL2 / 没拿到深度贴图时退回 v1 的纯旋转重投影兜底
 * ===================================================================== */
const FG = {
  ok: false, depthOK: false, w: 0, h: 0, bw: 2, bh: 2, aspect: 1.78,
  rt: [null, null], swap: 0,
  quadScene: null, quadCam: null, quad: null, mat: null,
  qA: null, qB: null, qm: null, qt: null,
  RA: new THREE.Matrix3(), RB: new THREE.Matrix3(), Rm: new THREE.Matrix3(),
  RAt: new THREE.Matrix3(), RBt: new THREE.Matrix3(), Rmt: new THREE.Matrix3(),
  pA: new THREE.Vector3(), pB: new THREE.Vector3(), pM: new THREE.Vector3(),
  iPA: new THREE.Matrix4(), iPB: new THREE.Matrix4(),
  fovA: 50, fovB: 50, aspectA: 1.78, aspectB: 1.78, aspectM: 1.78,
  lastPos: new THREE.Vector3(),
  tReal: 0, hasPrev: false,
  real: 0, gen: 0,
};

const _FG_FS = `
precision highp float;
uniform sampler2D tA, tB, tDA, tDB;
uniform mat3 uRmA, uRAt, uRB, uRBt, uRm, uRmt;   // world<-cam / cam<-world
uniform vec3 uPA, uPB, uPM;
uniform vec2 uKA, uKB, uKM;
uniform mat4 uIPA, uIPB;
uniform float uP, uMode, uUseDepth;
varying vec2 vUv;

float inb(vec2 uv) { vec2 s = step(vec2(0.0), uv) * step(uv, vec2(1.0)); return s.x * s.y; }
vec2 dirUv(vec3 D, mat3 Rt, vec2 K) { vec3 l = Rt * D; float z = max(1e-4, -l.z); return vec2(l.x / z / K.x, l.y / z / K.y) * 0.5 + 0.5; }
vec3 worldPt(vec2 uv, float d, vec3 P, mat3 R, mat4 invP) {
  vec2 n = uv * 2.0 - 1.0;
  vec4 vp = invP * vec4(n, 2.0 * d - 1.0, 1.0);
  return P + R * (vp.xyz / vp.w);
}
vec3 projPt(vec3 X, vec3 P, mat3 Rt, vec2 K) {
  vec3 l = Rt * (X - P);
  float z = -l.z;
  float iz = 1.0 / max(1e-4, z);
  return vec3(vec2(l.x * iz / K.x, l.y * iz / K.y) * 0.5 + 0.5, z);
}

void main() {
  if (uMode < 0.5) { gl_FragColor = vec4(texture2D(tB, vUv).rgb, 1.0); return; }
  vec2 n = vUv * 2.0 - 1.0;
  vec3 DM = uRm * vec3(n.x * uKM.x, n.y * uKM.y, -1.0);

  if (uUseDepth < 0.5) {
    // 兜底：纯旋转重投影（只对旋转，平移有视差）
    vec2 a0 = dirUv(DM, uRAt, uKA);
    vec2 b0 = dirUv(DM, uRBt, uKB);
    vec2 sA = mix(vUv, a0, inb(a0)); vec2 sB = mix(vUv, b0, inb(b0));
    vec3 ca = texture2D(tA, sA).rgb, cb = texture2D(tB, sB).rgb;
    float df = dot(abs(ca - cb), vec3(0.3333));
    float w = mix(uP, step(0.5, uP), smoothstep(0.04, 0.22, df));
    gl_FragColor = vec4(mix(ca, cb, w), 1.0);
    return;
  }

  // ---- 帧 A：视线方向 → A 画面取深度 → 世界坐标 → 反投到中间相机 ----
  vec2 a0 = dirUv(DM, uRAt, uKA);
  float okA = inb(a0);
  vec2 uvA = a0;
  float dA = texture2D(tDA, clamp(a0, 0.0, 1.0)).x;
  if (dA < 0.9999) {
    vec3 X = worldPt(a0, dA, uPA, uRmA, uIPA);
    vec3 pr = projPt(X, uPM, uRmt, uKM);
    uvA = pr.xy;
    okA *= step(0.08, pr.z) * inb(uvA);
  }
  // ---- 帧 B ----
  vec2 b0 = dirUv(DM, uRBt, uKB);
  float okB = inb(b0);
  vec2 uvB = b0;
  float dB = texture2D(tDB, clamp(b0, 0.0, 1.0)).x;
  if (dB < 0.9999) {
    vec3 X = worldPt(b0, dB, uPB, uRB, uIPB);
    vec3 pr = projPt(X, uPM, uRmt, uKM);
    uvB = pr.xy;
    okB *= step(0.08, pr.z) * inb(uvB);
  }
  vec3 cA = texture2D(tA, clamp(uvA, 0.0, 1.0)).rgb;
  vec3 cB = texture2D(tB, clamp(uvB, 0.0, 1.0)).rgb;
  vec3 c;
  if (okA > 0.5 && okB > 0.5) {
    // 深度对齐后还差很多 = 动的东西（玩家模型 / 粒子 / 别人）→ 不发生混合，直接贴最近的真实帧
    float df = dot(abs(cA - cB), vec3(0.3333));
    float w = mix(uP, step(0.5, uP), smoothstep(0.03, 0.16, df));
    c = mix(cA, cB, w);
  } else if (okA > 0.5) c = cA;
  else if (okB > 0.5) c = cB;
  else c = texture2D(tB, vUv).rgb;
  gl_FragColor = vec4(c, 1.0);
}`;

function initFG() {
  FG.qA = new THREE.Quaternion(); FG.qB = new THREE.Quaternion(); FG.qm = new THREE.Quaternion(); FG.qt = new THREE.Quaternion();
  FG.quadScene = new THREE.Scene();
  FG.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  FG.mat = new THREE.ShaderMaterial({
    uniforms: {
      tA: { value: null }, tB: { value: null }, tDA: { value: null }, tDB: { value: null },
      uRmA: { value: new THREE.Matrix3() }, uRAt: { value: new THREE.Matrix3() },
      uRB: { value: new THREE.Matrix3() }, uRBt: { value: new THREE.Matrix3() },
      uRm: { value: new THREE.Matrix3() }, uRmt: { value: new THREE.Matrix3() },
      uPA: { value: new THREE.Vector3() }, uPB: { value: new THREE.Vector3() }, uPM: { value: new THREE.Vector3() },
      uKA: { value: new THREE.Vector2(1, 1) }, uKB: { value: new THREE.Vector2(1, 1) }, uKM: { value: new THREE.Vector2(1, 1) },
      uIPA: { value: new THREE.Matrix4() }, uIPB: { value: new THREE.Matrix4() },
      uP: { value: 0.5 }, uMode: { value: 0 }, uUseDepth: { value: 0 },
    },
    vertexShader: _POST_VS,
    fragmentShader: _FG_FS,
    depthTest: false, depthWrite: false,
  });
  FG.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), FG.mat);
  FG.quad.frustumCulled = false;
  FG.quadScene.add(FG.quad);
  FG.depthOK = !!(W.renderer && W.renderer.capabilities.isWebGL2);
  FG.ok = true;
}

/* 四元数 → 3x3 旋转矩阵（相机本地 → 世界） */
function _fgMat3FromQuat(q, out) {
  const x = q.x, y = q.y, z = q.z, w = q.w;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  out.set(
    1 - (yy + zz), xy - wz, xz + wy,
    xy + wz, 1 - (xx + zz), yz - wx,
    xz - wy, yz + wx, 1 - (xx + yy));
  return out;
}

FG.release = function () {
  for (let i = 0; i < 2; i++) {
    const rt = FG.rt[i];
    if (rt) { if (rt.depthTexture) rt.depthTexture.dispose(); rt.dispose(); FG.rt[i] = null; }
  }
  FG.w = 0; FG.h = 0; FG.hasPrev = false;
};

/* 分辨率变化 / 开关帧生成时调用：开 → 建两块带深度贴图的 RT（+ POST 的双场景 RT）；关 → 释放显存 */
function resizeFG(bw, bh) {
  FG.bw = Math.max(2, bw | 0); FG.bh = Math.max(2, bh | 0); FG.aspect = FG.bw / FG.bh;
  if (!FG.ok) return;
  if (!G.fg.on) { FG.release(); if (window.postSetDual) postSetDual(false); return; }
  if (FG.rt[0] && FG.w === FG.bw && FG.h === FG.bh) return;
  FG.release();
  FG.w = FG.bw; FG.h = FG.bh;
  for (let i = 0; i < 2; i++) {
    const rt = new THREE.WebGLRenderTarget(FG.w, FG.h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false });
    rt.texture.generateMipmaps = false;
    if (FG.depthOK) {
      try {
        const dt = new THREE.DepthTexture(FG.w, FG.h, THREE.UnsignedIntType);
        dt.minFilter = THREE.NearestFilter; dt.magFilter = THREE.NearestFilter;
        rt.depthTexture = dt;
      } catch (e) { rt.depthTexture = null; }
    }
    FG.rt[i] = rt;
  }
  if (window.postSetDual) postSetDual(true);
  FG.swap = 0; FG.hasPrev = false;
}

FG.target = function () { return FG.rt[FG.swap]; };

/* 把 rt[swap] 或两帧插值结果画到屏幕。interp=false → 纯拷贝当前真帧 */
FG.present = function (p, interp) {
  const r = W.renderer, u = FG.mat.uniforms;
  // 换页之后：rt[swap] 是上一张真帧（A，旧），rt[1-swap] 是最新真帧（B，新）
  const rtA = FG.rt[FG.swap], rtB = FG.rt[1 - FG.swap];
  u.tA.value = rtA.texture;
  u.tB.value = rtB.texture;
  u.uMode.value = interp ? 1 : 0;
  u.uP.value = p;
  if (interp) {
    FG.qm.copy(FG.qA).slerp(FG.qB, p);
    _fgMat3FromQuat(FG.qm, FG.Rm); FG.Rmt.copy(FG.Rm).transpose();
    u.uRmA.value.copy(FG.RA); u.uRAt.value.copy(FG.RAt);
    u.uRB.value.copy(FG.RB); u.uRBt.value.copy(FG.RBt);
    u.uRm.value.copy(FG.Rm); u.uRmt.value.copy(FG.Rmt);
    FG.pM.copy(FG.pA).lerp(FG.pB, p);
    u.uPA.value.copy(FG.pA); u.uPB.value.copy(FG.pB); u.uPM.value.copy(FG.pM);
    u.uIPA.value.copy(FG.iPA); u.uIPB.value.copy(FG.iPB);
    const a = FG.aspect;
    const tA = Math.tan(FG.fovA * Math.PI / 360), tB = Math.tan(FG.fovB * Math.PI / 360);
    const fovM = FG.fovA + (FG.fovB - FG.fovA) * p, tM = Math.tan(fovM * Math.PI / 360);
    FG.aspectM = FG.aspectA + (FG.aspectB - FG.aspectA) * p;
    u.uKA.value.set(tA * FG.aspectA, tA); u.uKB.value.set(tB * FG.aspectB, tB); u.uKM.value.set(tM * FG.aspectM, tM);
    // 深度贴图：Post 开 → 用 POST 的双场景 RT（与 FG.rt 同下标）；Post 关 → 场景直接渲染进 FG.rt，自带深度
    let dA = null, dB = null;
    if (POST.enabled && POST.dualOn && POST.sceneRT2) {
      dA = FG.swap ? POST.sceneRT2.depthTexture : POST.sceneRT.depthTexture;
      dB = FG.swap ? POST.sceneRT.depthTexture : POST.sceneRT2.depthTexture;
    } else if (!POST.enabled) {
      dA = rtA.depthTexture; dB = rtB.depthTexture;
    }
    u.uUseDepth.value = (FG.depthOK && dA && dB) ? 1 : 0;
    if (dA && dB) { u.tDA.value = dA; u.tDB.value = dB; }
  }
  r.setRenderTarget(null);
  r.render(FG.quadScene, FG.quadCam);
};

/* 真帧渲染结束后调用：记录相机姿态 / 位置 / 逆投影、呈现真帧、双缓冲换页。镜头瞬移（切图/重生）时本区间不插值 */
FG.commit = function (camera, now) {
  camera.updateMatrixWorld();
  camera.getWorldQuaternion(FG.qt);
  const jump = FG.hasPrev && (FG.lastPos.distanceToSquared(camera.position) > 14 * 14 || Math.abs(FG.fovB - camera.fov) > 5);
  if (FG.hasPrev && !jump) {
    FG.qA.copy(FG.qB); FG.fovA = FG.fovB; FG.RA.copy(FG.RB); FG.RAt.copy(FG.RBt);
    FG.pA.copy(FG.pB); FG.iPA.copy(FG.iPB); FG.aspectA = FG.aspectB;
  } else {
    FG.qA.copy(FG.qt); FG.fovA = camera.fov; _fgMat3FromQuat(FG.qA, FG.RA); FG.RAt.copy(FG.RA).transpose();
    FG.pA.copy(camera.position); FG.iPA.copy(camera.projectionMatrixInverse); FG.aspectA = camera.aspect;
  }
  FG.qB.copy(FG.qt); FG.fovB = camera.fov; _fgMat3FromQuat(FG.qB, FG.RB); FG.RBt.copy(FG.RB).transpose();
  FG.pB.copy(camera.position); FG.iPB.copy(camera.projectionMatrixInverse); FG.aspectB = camera.aspect;
  FG.lastPos.copy(camera.position);
  FG.swap = 1 - FG.swap;          // 先换页：换页后「最新真帧」= rt[1-swap]，再呈屏拷贝它
  FG.present(0, false);
  FG.tReal = now;
  FG.hasPrev = !jump;
};

/* 合成中间帧（只跑一个全屏 pass，不跑物理 / 不渲染场景） */
FG.generate = function (p) {
  FG.present(p, true);
  FG.gen++;
};
/* 菜单入口：0=关，2=2×，3=3×（写 localStorage，下次启动沿用） */
window.setFrameGen = function (v) {
  v = +v || 0;
  G.fg.on = v > 0; if (v > 0) G.fg.mul = v;
  try { localStorage.setItem('snowrush_fg_v1', v > 0 ? String(v) : '0'); } catch (e) { }
  if (window.resizeFG && FG.ok) resizeFG(gFPS.bufW, gFPS.bufH);
  FG.hasPrev = false;
  gFPS.realWin = 0; gFPS.genWin = 0; gFPS.realFps = 0; gFPS.genFps = 0; gFPS.frames = 0; gFPS.t0 = 0;
  if (window.HUD && HUD.toast) {
    if (v > 0) HUD.toast(`🎞 帧生成 ${v}× 已开启：真帧按 1/${v} 渲染，中间帧由「深度重投影」合成（帧率面板看 实+成 计数）`, '#9be6ff');
    else HUD.toast('🎞 帧生成已关闭', '#9be6ff');
  }
};
