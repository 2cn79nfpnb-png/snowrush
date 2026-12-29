/* =====================================================================
 * 雪境狂飙 SNOWRUSH — 05f 帧生成（Frame Generation / 帧插值）
 *   真实帧渲染到离屏 RT（fgRT A/B 双缓冲）；在两个真实帧之间的显示节拍上，
 *   用「相机旋转重投影 + 双向混合」合成中间帧：
 *     · 中间相机朝向 = slerp(qA, qB, p)，把 A/B 两帧按各自相机重投影到同一视角再按 p 混合
 *     · 自适应抗重影：对齐后差异大的像素（遮挡 / 强视差 / 近景快物）偏向更近的真实帧
 *     · 不依赖深度纹理 / 运动向量，任何 GPU 都能跑；POST 关掉的低配/墨水屏档同样可用
 *   与 POST 的关系：开后期时后期合成结果写进 fgRT；关后期时场景直接渲染进 fgRT，再由本模块呈屏
 * ===================================================================== */
const FG = {
  ok: false, w: 0, h: 0, bw: 2, bh: 2, aspect: 1.78,
  rt: [null, null], swap: 0,
  quadScene: null, quadCam: null, quad: null, mat: null,
  qA: null, qB: null, qm: null, qt: null,
  RA: new THREE.Matrix3(), RB: new THREE.Matrix3(), Rm: new THREE.Matrix3(), RT: new THREE.Matrix3(),
  fovA: 50, fovB: 50, lastPos: new THREE.Vector3(), lastFov: 0,
  tReal: 0, hasPrev: false,
  real: 0, gen: 0,
};

const _FG_FS = `
precision highp float;
uniform sampler2D tA, tB;
uniform mat3 uRm, uIA, uIB;
uniform vec2 uKA, uKB, uKM;
uniform float uP, uMode;
varying vec2 vUv;
vec2 reproj(vec2 uv, mat3 invR, vec2 K) {
  vec2 n = uv * 2.0 - 1.0;
  vec3 d = uRm * vec3(n.x * uKM.x, n.y * uKM.y, -1.0);
  d = invR * d;
  float iz = 1.0 / max(1e-4, -d.z);
  return vec2(d.x * iz / K.x, d.y * iz / K.y) * 0.5 + 0.5;
}
float inb(vec2 uv) {
  vec2 s = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  return s.x * s.y;
}
void main() {
  if (uMode < 0.5) { gl_FragColor = vec4(texture2D(tB, vUv).rgb, 1.0); return; }
  vec2 uA = reproj(vUv, uIA, uKA);
  vec2 uB = reproj(vUv, uIB, uKB);
  vec2 sA = mix(vUv, uA, inb(uA));      // 重投影出界（画面边缘/大角度）→ 就近取样
  vec2 sB = mix(vUv, uB, inb(uB));
  vec3 ca = texture2D(tA, sA).rgb;
  vec3 cb = texture2D(tB, sB).rgb;
  // 对齐后差异越大越不可靠（遮挡/强视差）→ 权重偏向更近的真实帧，压掉双影
  float df = dot(abs(ca - cb), vec3(0.3333));
  float ghost = smoothstep(0.05, 0.30, df);
  float w = mix(uP, step(0.5, uP), ghost);
  gl_FragColor = vec4(mix(ca, cb, w), 1.0);
}`;

function initFG() {
  FG.qA = new THREE.Quaternion(); FG.qB = new THREE.Quaternion(); FG.qm = new THREE.Quaternion(); FG.qt = new THREE.Quaternion();
  FG.quadScene = new THREE.Scene();
  FG.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  FG.mat = new THREE.ShaderMaterial({
    uniforms: {
      tA: { value: null }, tB: { value: null },
      uRm: { value: new THREE.Matrix3() }, uIA: { value: new THREE.Matrix3() }, uIB: { value: new THREE.Matrix3() },
      uKA: { value: new THREE.Vector2(1, 1) }, uKB: { value: new THREE.Vector2(1, 1) }, uKM: { value: new THREE.Vector2(1, 1) },
      uP: { value: 0.5 }, uMode: { value: 0 },
    },
    vertexShader: _POST_VS,
    fragmentShader: _FG_FS,
    depthTest: false, depthWrite: false,
  });
  FG.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), FG.mat);
  FG.quad.frustumCulled = false;
  FG.quadScene.add(FG.quad);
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
  for (let i = 0; i < 2; i++) { if (FG.rt[i]) { FG.rt[i].dispose(); FG.rt[i] = null; } }
  FG.w = 0; FG.h = 0; FG.hasPrev = false;
};

/* 分辨率变化 / 开关帧生成时调用：开 → 按渲染分辨率建两块带深度的 RT；关 → 释放显存 */
function resizeFG(bw, bh) {
  FG.bw = Math.max(2, bw | 0); FG.bh = Math.max(2, bh | 0); FG.aspect = FG.bw / FG.bh;
  if (!FG.ok) return;
  if (!G.fg.on) { FG.release(); return; }
  if (FG.rt[0] && FG.w === FG.bw && FG.h === FG.bh) return;
  FG.release();
  FG.w = FG.bw; FG.h = FG.bh;
  for (let i = 0; i < 2; i++) {
    const rt = new THREE.WebGLRenderTarget(FG.w, FG.h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false });
    rt.texture.generateMipmaps = false;
    FG.rt[i] = rt;
  }
  FG.swap = 0; FG.hasPrev = false;
}

FG.target = function () { return FG.rt[FG.swap]; };

/* 把 rt[swap] 或两帧插值结果画到屏幕。interp=false → 纯拷贝当前真帧 */
FG.present = function (p, interp) {
  const r = W.renderer, u = FG.mat.uniforms;
  // 换页之后：rt[swap] 是上一张真帧（A，旧），rt[1-swap] 是最新真帧（B，新）
  u.tA.value = FG.rt[FG.swap].texture;
  u.tB.value = FG.rt[1 - FG.swap].texture;
  u.uMode.value = interp ? 1 : 0;
  u.uP.value = p;
  if (interp) {
    FG.qm.copy(FG.qA).slerp(FG.qB, p);
    _fgMat3FromQuat(FG.qm, FG.Rm);
    FG.RT.copy(FG.RA).transpose(); u.uIA.value.copy(FG.RT);
    FG.RT.copy(FG.RB).transpose(); u.uIB.value.copy(FG.RT);
    u.uRm.value.copy(FG.Rm);
    const a = FG.aspect;
    const tA = Math.tan(FG.fovA * Math.PI / 360), tB = Math.tan(FG.fovB * Math.PI / 360);
    const fovM = FG.fovA + (FG.fovB - FG.fovA) * p, tM = Math.tan(fovM * Math.PI / 360);
    u.uKA.value.set(tA * a, tA); u.uKB.value.set(tB * a, tB); u.uKM.value.set(tM * a, tM);
  }
  r.setRenderTarget(null);
  r.render(FG.quadScene, FG.quadCam);
};

/* 真帧渲染结束后调用：记录相机姿态、呈现真帧、双缓冲换页。镜头瞬移（切图/重生）时本区间不插值 */
FG.commit = function (camera, now) {
  camera.updateMatrixWorld();
  camera.getWorldQuaternion(FG.qt);
  const jump = FG.hasPrev && (FG.lastPos.distanceToSquared(camera.position) > 14 * 14 || Math.abs(FG.fovB - camera.fov) > 5);
  if (FG.hasPrev && !jump) {
    FG.qA.copy(FG.qB); FG.fovA = FG.fovB; FG.RA.copy(FG.RB);
  } else {
    FG.qA.copy(FG.qt); FG.fovA = camera.fov; _fgMat3FromQuat(FG.qA, FG.RA);
  }
  FG.qB.copy(FG.qt); FG.fovB = camera.fov; _fgMat3FromQuat(FG.qB, FG.RB);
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
    if (v > 0) HUD.toast(`🎞 帧生成 ${v}× 已开启：真帧按 1/${v} 渲染，中间帧由相机重投影合成（帧率面板看 实+成 计数）`, '#9be6ff');
    else HUD.toast('🎞 帧生成已关闭', '#9be6ff');
  }
};
