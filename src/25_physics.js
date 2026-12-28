/* =====================================================================
 * 25 物理与互动：可撞碎木箱、滚落雪球、冰岩、飞溅雪雾（刚性体 + 地形碰撞）
 *   - 重力 / 地形法线反弹 / 坡面滚落 / 玩家撞击冲量 / 碎裂碎片
 * ===================================================================== */
const PHYS = { bodies: [], shards: [], inited: false, rng: null, spray: null, sprayData: null };

function initPhysics(scene) {
  const rng = mulberry32(9917);
  PHYS.rng = rng;
  const woodMat = new THREE.MeshStandardMaterial({ map: ASSETS.wood, color: 0xd9c3a8, roughness: 0.82, metalness: 0.0, envMapIntensity: 0.4 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6fd, roughness: 0.55, metalness: 0.0, envMapIntensity: 0.5 });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0x9fd4ee, roughness: 0.16, metalness: 0.08, envMapIntensity: 1.1, transparent: true, opacity: 0.86 });
  PHYS.woodMat = woodMat; PHYS.snowMat = snowMat; PHYS.iceMat = iceMat;

  const addCrate = (x, z, size) => {
    const g = new THREE.BoxGeometry(size, size, size);
    const mesh = new THREE.Mesh(g, woodMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    const y = terrainH(x, z) + size * 0.5;
    mesh.position.set(x, y, z);
    mesh.rotation.y = rng() * TAU;
    scene.add(mesh);
    PHYS.bodies.push({ kind: 'crate', mesh, x, y, z, vx: 0, vy: 0, vz: 0, r: size * 0.62, size, mass: 8, rest: size, alive: true, respawnT: 0, home: [x, y, z], sleep: true, ax: 0, az: 0 });
  };
  const addBall = (x, z, r0, kind) => {
    const g = new THREE.IcosahedronGeometry(r0, 2);
    // 轻微不规则
    const pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const vx = pp.getX(i), vy = pp.getY(i), vz = pp.getZ(i);
      const k = 0.9 + 0.2 * fbm(vx * 1.6 + x * 0.01, vz * 1.6 + vy * 1.1, 2);
      pp.setXYZ(i, vx * k, vy * k, vz * k);
    }
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, kind === 'ice' ? iceMat : snowMat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    const y = terrainH(x, z) + r0;
    mesh.position.set(x, y, z);
    scene.add(mesh);
    PHYS.bodies.push({ kind: kind === 'ice' ? 'ice' : 'ball', mesh, x, y, z, vx: 0, vy: 0, vz: 0, r: r0, r0, mass: kind === 'ice' ? 30 : 12, alive: true, respawnT: 0, home: [x, y, z], sleep: true, rollX: 0, rollZ: 0 });
  };

  // 村落广场四周的木箱堆（能撞碎）
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.3, rad = 17 + (i % 3) * 3.4;
    const x = VILLAGE.x + Math.cos(a) * rad, z = VILLAGE.z + Math.sin(a) * rad;
    addCrate(x, z, 1.25 + (i % 2) * 0.3);
    if (i % 4 === 0) addCrate(x + 1.5, z + 0.6, 1.05);
  }
  // 山脚出生点附近一排木箱（开局就能撞）
  for (let i = 0; i < 4; i++) addCrate(120 + (i - 1.5) * 2.2, 880 + (i % 2) * 1.6, 1.2);
  // 小路上方坡面的雪球与冰岩：用雪板撞/贴上去就会顺坡滚落
  addBall(100, 760, 0.85, 'ball'); addBall(126, 735, 1.0, 'ball'); addBall(88, 690, 1.15, 'ball'); addBall(142, 700, 0.9, 'ball');
  addBall(110, 800, 0.7, 'ice'); addBall(132, 778, 0.8, 'ice');
  addBall(215, 150, 0.9, 'ball'); addBall(250, 120, 1.1, 'ball');

  // 雪雾粒子池
  const N = 220;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3 + 1] = -9999; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const tg = { value: 0 };
  const mat = new THREE.PointsMaterial({
    size: 0.34, map: softDotTexture(), transparent: true, depthWrite: false, opacity: 0.78, color: 0xffffff,
    sizeAttenuation: true, alphaTest: 0.02, fog: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  PHYS.spray = pts;
  PHYS.sprayData = { N, pos, vel: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N), head: 0 };
  PHYS.inited = true;
}

function _sprayEmit(x, y, z, vx, vy, vz, life, size) {
  const sd = PHYS.sprayData; if (!sd) return;
  if (W.ink) return;
  if (W.lite && (PHYS._sk = (PHYS._sk || 0) + 1) % 2) return;
  const i = sd.head; sd.head = (sd.head + 1) % sd.N;
  sd.pos[i * 3] = x; sd.pos[i * 3 + 1] = y; sd.pos[i * 3 + 2] = z;
  sd.vel[i * 3] = vx; sd.vel[i * 3 + 1] = vy; sd.vel[i * 3 + 2] = vz;
  sd.life[i] = life; sd.max[i] = life;
}

function _shatterCrate(b, ix, iz) {
  const rng = PHYS.rng;
  const s = b.size * 0.36;
  for (let i = 0; i < 7; i++) {
    const g = new THREE.BoxGeometry(s * (0.6 + rng() * 0.7), s * (0.3 + rng() * 0.4), s * (0.6 + rng() * 0.6));
    const m = new THREE.Mesh(g, PHYS.woodMat);
    m.castShadow = true;
    m.position.set(b.x + (rng() - 0.5) * 0.6, b.y + (rng() - 0.5) * 0.6, b.z + (rng() - 0.5) * 0.6);
    m.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    W.scene.add(m);
    PHYS.shards.push({
      mesh: m, x: m.position.x, y: m.position.y, z: m.position.z,
      vx: ix * 0.55 + (rng() - 0.5) * 5, vy: 2.2 + rng() * 4.2, vz: iz * 0.55 + (rng() - 0.5) * 5,
      rx: (rng() - 0.5) * 9, rz: (rng() - 0.5) * 9, life: 2.6 + rng() * 1.2, age: 0,
    });
  }
  for (let i = 0; i < 14; i++) _sprayEmit(b.x, b.y + 0.3, b.z, (rng() - 0.5) * 6, 1.5 + rng() * 3.5, (rng() - 0.5) * 6, 0.6 + rng() * 0.5);
  // 碎片音效：复用已有碰撞声（若存在）
  try { if (typeof sfxCrash === 'function') sfxCrash(); else if (window.AUD && AUD.thud) { } } catch (e) { }
  G.score += 150;
  if (window.HUD && HUD.toast) HUD.toast('💥 撞碎木箱 +150', '#ffd23f');
  if (window.HUD && HUD.bigPop) { try { HUD.bigPop('SMASH!', '#ffd23f'); } catch (e) { } }
}

function updatePhysics(dt, active) {
  if (!PHYS.inited) return;
  const bodies = PHYS.bodies;
  let px = 0, pz = 0, py = 0, pspeed = 0, pvx = 0, pvz = 0;
  if (active) { px = P.x; py = P.y; pz = P.z; pspeed = P.speed || 0; pvx = P.vx || 0; pvz = P.vz || 0; }
  for (let bi = 0; bi < bodies.length; bi++) {
    const b = bodies[bi];
    if (!b.alive) {
      b.respawnT -= dt;
      if (b.respawnT <= 0) {
        b.alive = true; b.x = b.home[0]; b.y = b.home[1]; b.z = b.home[2];
        b.vx = b.vy = b.vz = 0; b.mesh.visible = true; b.mesh.position.set(b.x, b.y, b.z); b.mesh.scale.set(1, 1, 1);
      }
      continue;
    }
    // 玩家碰撞：水平距离内给冲量
    if (active) {
      const dx = b.x - px, dz = b.z - pz, dy = b.y - (py + 0.8);
      const rr = b.r + 0.72;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && Math.abs(dy) < 1.8) {
        const d = Math.sqrt(d2) || 0.001;
        const nx = dx / d, nz = dz / d;
        const rel = (pvx * nx + pvz * nz);
        if (rel > -0.5 || pspeed > 5) {
          const power = Math.max(2.5, pspeed * 0.72 + 1.5);
          b.vx = b.vx * 0.6 + nx * power + pvx * 0.18;
          b.vz = b.vz * 0.6 + nz * power + pvz * 0.18;
          b.vy = Math.max(b.vy, 1.2 + pspeed * 0.09);
          b.sleep = false;
          if (b.kind === 'crate') {
            if (pspeed > 7.5 || Math.abs(rel) > 7.0) { _shatterCrate(b, nx * power, nz * power); b.alive = false; b.mesh.visible = false; b.respawnT = 14; continue; }
          } else {
            // 雪球/冰岩被撞飞并开始滚动
            if (Math.abs(rel) > 4) { CAM.shake = Math.min(1, (CAM.shake || 0) + Math.min(0.32, pspeed * 0.012)); }
            for (let k = 0; k < 5; k++) _sprayEmit(b.x, b.y, b.z, (PHYS.rng() - 0.5) * 4, 1 + PHYS.rng() * 2, (PHYS.rng() - 0.5) * 4, 0.45);
          }
        }
      }
    }
    if (b.sleep) continue;
    // 重力 + 坡面
    const gx = terrainH(b.x + 0.4, b.z) - terrainH(b.x - 0.4, b.z);
    const gz = terrainH(b.x, b.z + 0.4) - terrainH(b.x, b.z - 0.4);
    const gy = terrainH(b.x, b.z);
    const ground = gy + (b.kind === 'crate' ? b.size * 0.5 : b.r);
    b.vy -= 20 * dt;
    if (b.kind !== 'crate') {
      // 球体：沿坡面滚落的驱动力 + 低滚阻
      b.vx += -gx / 0.8 * 12.5 * dt;
      b.vz += -gz / 0.8 * 12.5 * dt;
      const sp = Math.hypot(b.vx, b.vz);
      const maxSp = 34;
      if (sp > maxSp) { b.vx *= maxSp / sp; b.vz *= maxSp / sp; }
      const fr = Math.exp(-0.45 * dt);
      b.vx *= fr; b.vz *= fr;
    } else {
      const fr = Math.exp(-1.8 * dt);
      b.vx *= fr; b.vz *= fr;
    }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    // 地面碰撞
    const gnow = terrainH(b.x, b.z) + (b.kind === 'crate' ? b.size * 0.5 : b.r);
    if (b.y < gnow) {
      b.y = gnow;
      if (b.vy < 0) {
        if (b.vy < -3.5 && b.kind !== 'crate') {
          for (let k = 0; k < 4; k++) _sprayEmit(b.x, b.y - b.r * 0.5, b.z, (PHYS.rng() - 0.5) * 3, 1 + PHYS.rng() * 2, (PHYS.rng() - 0.5) * 3, 0.4);
        }
        b.vy = -b.vy * (b.kind === 'crate' ? 0.18 : 0.22);
        if (b.vy < 0.6) b.vy = 0;
      }
      // 摩擦
      b.vx *= Math.exp(-2.6 * dt); b.vz *= Math.exp(-2.6 * dt);
    }
    // 滚动姿态（球体）
    const mesh = b.mesh;
    mesh.position.set(b.x, b.y, b.z);
    if (b.kind === 'crate') {
      mesh.rotation.x += b.vz * dt / (b.size * 0.6);
      mesh.rotation.z -= b.vx * dt / (b.size * 0.6);
    } else {
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 0.05) {
        // 绕垂直于速度的水平轴旋转
        const ax = b.vz / sp, az = -b.vx / sp;
        mesh.rotateOnWorldAxis(new THREE.Vector3(ax, 0, az), (sp / b.r) * dt);
      }
      // 越滚越大一点点（雪球粘雪）
      if (b.kind === 'ball' && sp > 2 && b.r < b.r0 * 1.5) b.r += dt * 0.05;
    }
    // 静止休眠 & 越界重生
    if (b.kind === 'crate' && Math.hypot(b.vx, b.vz) < 0.15 && Math.abs(b.vy) < 0.2 && Math.abs(b.y - gnow) < 0.02) b.sleep = true;
    if (b.y < -80 || Math.abs(b.x) > 1700 || Math.abs(b.z) > 1700) {
      b.alive = false; b.mesh.visible = false; b.respawnT = 6;
      b.x = b.home[0]; b.y = b.home[1]; b.z = b.home[2]; b.vx = b.vy = b.vz = 0;
    }
  }
  // 碎片
  for (let i = PHYS.shards.length - 1; i >= 0; i--) {
    const s = PHYS.shards[i];
    s.age += dt;
    s.vy -= 22 * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    const gy = terrainH(s.x, s.z) + 0.08;
    if (s.y < gy) { s.y = gy; s.vy = -s.vy * 0.32; s.vx *= 0.72; s.vz *= 0.72; }
    s.mesh.position.set(s.x, s.y, s.z);
    s.mesh.rotation.x += s.rx * dt; s.mesh.rotation.z += s.rz * dt;
    const k = 1 - s.age / s.life;
    if (k <= 0) { W.scene.remove(s.mesh); s.mesh.geometry.dispose(); PHYS.shards.splice(i, 1); }
    else if (k < 0.3) s.mesh.scale.setScalar(Math.max(0.01, k / 0.3));
  }
  // 雪雾粒子
  if (PHYS.sprayData) {
    const sd = PHYS.sprayData;
    // 玩家滑行时持续喷雪
    if (active && P.grounded && pspeed > 5.5) {
      const emit = Math.min(4, Math.floor(pspeed / 12) + 1);
      const back = RIDES[G.ride] ? RIDES[G.ride].radius : 0.9;
      for (let k = 0; k < emit; k++) {
        const rx = (PHYS.rng() - 0.5) * 0.7, rz = (PHYS.rng() - 0.5) * 0.7;
        _sprayEmit(px - Math.sin(P.yaw) * back * 0.4 + rx, py + 0.08, pz - Math.cos(P.yaw) * back * 0.4 + rz,
          -Math.sin(P.yaw) * pspeed * 0.22 + (PHYS.rng() - 0.5) * 1.6, 0.8 + PHYS.rng() * 1.6, -Math.cos(P.yaw) * pspeed * 0.22 + (PHYS.rng() - 0.5) * 1.6, 0.35 + PHYS.rng() * 0.35);
      }
    }
    const pos = sd.pos, vel = sd.vel, life = sd.life, max = sd.max;
    for (let i = 0; i < sd.N; i++) {
      if (life[i] > 0) {
        life[i] -= dt;
        vel[i * 3 + 1] -= 6.5 * dt;
        vel[i * 3] *= Math.exp(-1.2 * dt); vel[i * 3 + 2] *= Math.exp(-1.2 * dt);
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (life[i] <= 0) pos[i * 3 + 1] = -9999;
      }
    }
    PHYS.spray.geometry.attributes.position.needsUpdate = true;
  }
}