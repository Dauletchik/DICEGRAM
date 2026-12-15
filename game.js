(() => {
'use strict';

// ============================================================
// УТИЛИТЫ
// ============================================================
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = a => (Math.random() - 0.5) * a;

// ============================================================
// ЗВУК (Web Audio API, без внешних файлов)
// ============================================================
const AC = window.AudioContext || window.webkitAudioContext;
let actx = null;
let noiseBuf = null;

function ensureAudio() {
  if (!AC) return;
  if (!actx) actx = new AC();
  if (actx.state === 'suspended') actx.resume();
}

function getNoise() {
  if (!noiseBuf) {
    const len = Math.floor(actx.sampleRate * 0.5);
    noiseBuf = actx.createBuffer(1, len, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function tone(type, f0, f1, dur, vol, delay = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(actx.destination);
  o.start(t); o.stop(t + dur + 0.03);
}

function playShot(kind) {
  if (!actx) return;
  const t = actx.currentTime;
  const dur = kind === 'sniper' ? 0.6 : 0.18;
  const src = actx.createBufferSource();
  src.buffer = getNoise();
  const f = actx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = kind === 'sniper' ? 900 : kind === 'pistol' ? 2200 : 2800;
  const g = actx.createGain();
  g.gain.setValueAtTime(kind === 'sniper' ? 0.9 : 0.45, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(actx.destination);
  src.start(t, Math.random() * 0.3, dur);
  tone('sine', kind === 'sniper' ? 90 : 150, 40, dur * 0.6, 0.35);
}

function playReload() {
  tone('square', 800, 800, 0.08, 0.08);
  tone('square', 1200, 1200, 0.08, 0.08, 0.35);
}

function playHit(head) {
  const f = head ? 1400 : 900;
  tone('sine', f, f, 0.12, 0.25);
}

function playDeath() {
  tone('sawtooth', 300, 60, 0.4, 0.2);
}

// ============================================================
// ОРУЖИЕ
// ============================================================
const WEAPONS = {
  pistol: { name: 'Пистолет', price: 0,    dmg: 25,  rate: 0.25, mag: 12, reserve: 36,  auto: false, spread: 0.02,  range: 60,  reload: 1.6, scope: false, sound: 'pistol' },
  smg:    { name: 'MP7',      price: 1200, dmg: 20,  rate: 0.08, mag: 30, reserve: 120, auto: true,  spread: 0.035, range: 50,  reload: 2.0, scope: false, sound: 'smg' },
  rifle:  { name: 'AKR',      price: 2700, dmg: 30,  rate: 0.10, mag: 30, reserve: 90,  auto: true,  spread: 0.03,  range: 80,  reload: 2.2, scope: false, sound: 'rifle' },
  sniper: { name: 'AWM',      price: 4750, dmg: 100, rate: 1.2,  mag: 5,  reserve: 15,  auto: false, spread: 0.002, range: 150, reload: 3.0, scope: true,  sound: 'sniper' },
};
const ORDER = ['pistol', 'smg', 'rifle', 'sniper'];

const START_MONEY = 800;
const KILL_REWARD = 300;
const ROUND_TIME = 180;
const WIN_KILLS = 30;
const RESPAWN_TIME = 3;
const BUY_WINDOW = 10;
const BOT_SPEED = 3.2;
const EYE_H = 1.6;
const WORLD_X = 19.5;
const WORLD_Z = 24.5;
const SPAWN = { CT: { x: 0, z: 22 }, T: { x: 0, z: -22 } };
const JOY_R = 60;

// ============================================================
// СОСТОЯНИЕ
// ============================================================
const state = {
  screen: 'lobby',
  scoreCT: 0,
  scoreT: 0,
  timeLeft: ROUND_TIME,
  matchOver: false,
  money: START_MONEY,
};

function freshLoadout() {
  return {
    weapon: 'pistol',
    owned: { pistol: true },
    ammo: { pistol: 12, smg: 0, rifle: 0, sniper: 0 },
    reserve: { pistol: 36, smg: 0, rifle: 0, sniper: 0 },
  };
}

const player = {
  isPlayer: true,
  team: 'CT',
  x: 0, z: 0, y: EYE_H, vy: 0, onGround: true,
  yaw: 0, pitch: 0,
  hp: 100, alive: true, respawnT: 0,
  reloading: false, reloadT: 0,
  aiming: false, cooldown: 0, buyT: BUY_WINDOW,
  ...freshLoadout(),
};

const input = { moveX: 0, moveZ: 0, fire: false, firePrev: false, jumpReq: false };
const keys = {};

// ============================================================
// THREE.JS
// ============================================================
let lobbyRenderer, lobbyScene, lobbyCamera, lobbyFighter;
let gameRenderer, scene, camera, mapGroup, viewmodel;
let gameRunning = false;
let gameFrameId = 0;
let lastTime = 0;

const colliders = [];
const bots = [];
const tracers = [];

function makeBox(w, h, d, color) {
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
}

function buildSoldier(team) {
  const g = new THREE.Group();
  const uni = team === 'CT' ? 0x2c4a6e : 0x6b4a2a;
  const skin = 0xe0b08a;
  const dark = 0x1a1a1a;

  const torso = makeBox(0.6, 0.75, 0.35, uni); torso.position.y = 1.2; g.add(torso);
  const pelvis = makeBox(0.6, 0.2, 0.35, dark); pelvis.position.y = 0.85; g.add(pelvis);
  const head = makeBox(0.3, 0.3, 0.3, skin); head.position.y = 1.7; g.add(head);
  const helm = makeBox(0.34, 0.12, 0.34, dark); helm.position.y = 1.86; g.add(helm);
  const legL = makeBox(0.22, 0.7, 0.25, dark); legL.position.set(-0.15, 0.35, 0); g.add(legL);
  const legR = makeBox(0.22, 0.7, 0.25, dark); legR.position.set(0.15, 0.35, 0); g.add(legR);
  const armL = makeBox(0.18, 0.6, 0.2, uni); armL.position.set(-0.42, 1.2, 0); g.add(armL);
  const armR = makeBox(0.18, 0.6, 0.2, uni); armR.position.set(0.36, 1.22, 0.25);
  armR.rotation.x = -1.3; g.add(armR);

  const gunSlot = new THREE.Group();
  gunSlot.position.set(0.3, 1.25, 0.5);
  g.add(gunSlot);

  g.userData = { legL, legR, gunSlot };
  return g;
}

function buildGun(type) {
  const g = new THREE.Group();
  const metal = 0x2a2a2a;
  if (type === 'sniper') {
    g.add(makeBox(0.07, 0.11, 1.2, metal));
    const scope = makeBox(0.06, 0.08, 0.3, 0x111111); scope.position.set(0, 0.11, 0.1); g.add(scope);
    const stock = makeBox(0.08, 0.14, 0.3, 0x3a2a1a); stock.position.set(0, -0.02, -0.75); g.add(stock);
  } else if (type === 'rifle') {
    g.add(makeBox(0.08, 0.13, 0.95, metal));
    const mag = makeBox(0.06, 0.2, 0.08, 0x444444); mag.position.set(0, -0.16, 0.05); g.add(mag);
    const stock = makeBox(0.08, 0.14, 0.3, 0x3a2a1a); stock.position.set(0, -0.02, -0.6); g.add(stock);
  } else if (type === 'smg') {
    g.add(makeBox(0.08, 0.12, 0.6, 0x3a3a3a));
    const mag = makeBox(0.05, 0.18, 0.06, 0x444444); mag.position.set(0, -0.15, 0.05); g.add(mag);
  } else {
    g.add(makeBox(0.07, 0.1, 0.3, metal));
    const grip = makeBox(0.05, 0.14, 0.07, 0x333333); grip.position.set(0, -0.12, -0.08); g.add(grip);
  }
  return g;
}

function setSoldierWeapon(soldier, type) {
  const slot = soldier.userData.gunSlot;
  while (slot.children.length) slot.remove(slot.children[0]);
  slot.add(buildGun(type));
}

// ============================================================
// КАРТА (Sandstone-стиль)
// ============================================================
function addWall(x, z, w, d, h, color) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
  mesh.position.set(x, h / 2, z);
  mapGroup.add(mesh);
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top: h });
}

function buildMap() {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 62),
    new THREE.MeshLambertMaterial({ color: 0xe8c98e })
  );
  ground.rotation.x = -Math.PI / 2;
  mapGroup.add(ground);

  const SAND = 0xd9b77a, SAND_DARK = 0xb08a4f, CRATE = 0x8a6a3a;

  // Внешние стены
  addWall(0, -25.5, 42, 1, 4, SAND_DARK);
  addWall(0,  25.5, 42, 1, 4, SAND_DARK);
  addWall(-21, 0, 1, 52, 4, SAND_DARK);
  addWall( 21, 0, 1, 52, 4, SAND_DARK);

  // Центральные перегородки с проходом
  addWall(-7, 0, 10, 1.5, 2.5, SAND);
  addWall( 7, 0, 10, 1.5, 2.5, SAND);
  addWall(0, -8, 1.5, 6, 2.5, SAND);
  addWall(0,  8, 1.5, 6, 2.5, SAND);

  // Фланговые стены
  addWall(-13, -12, 1.5, 14, 3, SAND);
  addWall( 13, -12, 1.5, 14, 3, SAND);
  addWall(-13,  12, 1.5, 14, 3, SAND);
  addWall( 13,  12, 1.5, 14, 3, SAND);

  // Ящики и укрытия
  const crates = [
    [-16, -4], [-16, 4], [16, -4], [16, 4],
    [-4, -18], [4, 18], [-10, -20], [10, 20],
    [-3, 14], [3, -14], [-18, 0], [18, 0], [0, -4], [0, 4],
  ];
  for (const [x, z] of crates) addWall(x, z, 2, 2, 1.6, CRATE);

  // Маркеры респауна
  const ctMark = new THREE.Mesh(
    new THREE.CircleGeometry(2, 24),
    new THREE.MeshBasicMaterial({ color: 0x2f6fd6, transparent: true, opacity: 0.35 })
  );
  ctMark.rotation.x = -Math.PI / 2; ctMark.position.set(0, 0.02, 22); mapGroup.add(ctMark);

  const tMark = new THREE.Mesh(
    new THREE.CircleGeometry(2, 24),
    new THREE.MeshBasicMaterial({ color: 0xd6862f, transparent: true, opacity: 0.35 })
  );
  tMark.rotation.x = -Math.PI / 2; tMark.position.set(0, 0.02, -22); mapGroup.add(tMark);
}

// Коллизия круга радиуса r с препятствиями
function collides(x, z, r) {
  for (const c of colliders) {
    const cx = clamp(x, c.minX, c.maxX);
    const cz = clamp(z, c.minZ, c.maxZ);
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

function moveEntity(e, dx, dz, r) {
  const nx = e.x + dx, nz = e.z + dz;
  if (!collides(nx, e.z, r)) e.x = nx;
  if (!collides(e.x, nz, r)) e.z = nz;
  e.x = clamp(e.x, -WORLD_X, WORLD_X);
  e.z = clamp(e.z, -WORLD_Z, WORLD_Z);
}

// Пересечение луча с AABB (высота от 0 до top)
function rayBox(ox, oy, oz, dx, dy, dz, c) {
  let tmin = -Infinity, tmax = Infinity;
  const axes = [
    [ox, dx, c.minX, c.maxX],
    [oy, dy, 0, c.top],
    [oz, dz, c.minZ, c.maxZ],
  ];
  for (const [o, d, mn, mx] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < mn || o > mx) return null;
      continue;
    }
    let t1 = (mn - o) / d, t2 = (mx - o) / d;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return tmin > 0 ? tmin : null;
}

function rayWallDist(ox, oy, oz, dx, dy, dz, maxD) {
  let best = maxD;
  for (const c of colliders) {
    const t = rayBox(ox, oy, oz, dx, dy, dz, c);
    if (t !== null && t < best) best = t;
  }
  return best;
}

function hasLOS(x1, y1, z1, x2, y2, z2) {
  const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.01) return true;
  return rayWallDist(x1, y1, z1, dx / dist, dy / dist, dz / dist, dist) >= dist - 0.01;
}

// Пересечение луча со сферой (направление нормализовано)
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const ocx = ox - cx, ocy = oy - cy, ocz = oz - cz;
  const b = ocx * dx + ocy * dy + ocz * dz;
  const c = ocx * ocx + ocy * ocy + ocz * ocz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : null;
}

// ============================================================
// БОТЫ
// ============================================================
function makeBot(team, idx) {
  const mesh = buildSoldier(team);
  mapGroup.add(mesh);
  const bot = {
    team, idx, mesh,
    x: 0, z: 0, yaw: team === 'CT' ? 0 : Math.PI, phase: 0,
    hp: 100, alive: true, respawnT: 0,
    weapon: 'pistol', ammo: 12, reserve: 36, reloadT: 0,
    fireCD: 0, seenT: 0,
    wander: null, wanderT: 0, lastSeen: 0, cover: null,
  };
  bots.push(bot);
  pickBotWeapon(bot);
  placeBot(bot);
  return bot;
}

function setBotWeapon(b, k) {
  b.weapon = k;
  b.ammo = WEAPONS[k].mag;
  b.reserve = WEAPONS[k].reserve;
  b.reloadT = 0;
  setSoldierWeapon(b.mesh, k);
}

function pickBotWeapon(b) {
  const r = Math.random();
  setBotWeapon(b, r < 0.45 ? 'pistol' : r < 0.8 ? 'smg' : r < 0.97 ? 'rifle' : 'sniper');
}

function placeBot(b) {
  const s = SPAWN[b.team];
  let x = s.x, z = s.z;
  for (let i = 0; i < 20; i++) {
    const tx = s.x + rnd(10), tz = s.z + rnd(3);
    if (!collides(tx, tz, 0.5)) { x = tx; z = tz; break; }
  }
  b.x = clamp(x, -WORLD_X, WORLD_X);
  b.z = clamp(z, -WORLD_Z, WORLD_Z);
}

function spawnBotsInitial() {
  for (let i = 0; i < 4; i++) makeBot('CT', i);
  for (let i = 0; i < 5; i++) makeBot('T', i);
}

function randomFreePoint() {
  for (let i = 0; i < 30; i++) {
    const x = (Math.random() - 0.5) * 36;
    const z = (Math.random() - 0.5) * 46;
    if (!collides(x, z, 0.8)) return { x, z };
  }
  return { x: 0, z: 0 };
}

// Укрытие: точка за препятствием, если смотреть от врага
function findCover(b, foe) {
  let best = null, bd = Infinity;
  for (const c of colliders) {
    if (c.top < 1) continue;
    const cx = (c.minX + c.maxX) / 2;
    const cz = (c.minZ + c.maxZ) / 2;
    let vx = cx - foe.x, vz = cz - foe.z;
    const l = Math.hypot(vx, vz) || 1;
    vx /= l; vz /= l;
    const off = Math.max(c.maxX - c.minX, c.maxZ - c.minZ) / 2 + 0.7;
    const px = cx + vx * off, pz = cz + vz * off;
    if (Math.abs(px) > WORLD_X || Math.abs(pz) > WORLD_Z) continue;
    if (collides(px, pz, 0.45)) continue;
    const d = Math.hypot(px - b.x, pz - b.z);
    if (d < bd && d < 16) { bd = d; best = { x: px, z: pz }; }
  }
  return best;
}

function findTarget(b) {
  const cands = [];
  if (player.alive && player.team !== b.team) {
    cands.push({ x: player.x, y: player.y - 0.5, z: player.z, isPlayer: true, ref: player });
  }
  for (const o of bots) {
    if (o.alive && o.team !== b.team) {
      cands.push({ x: o.x, y: 1.2, z: o.z, isPlayer: false, ref: o });
    }
  }
  let best = null, bd = Infinity;
  for (const c of cands) {
    const d = Math.hypot(c.x - b.x, c.z - b.z);
    if (d < bd && d < 45 && hasLOS(b.x, 1.4, b.z, c.x, c.y, c.z)) {
      bd = d; best = c;
    }
  }
  return best;
}

function botShoot(b, foe) {
  const w = WEAPONS[b.weapon];
  const ox = b.x, oy = 1.4, oz = b.z;
  const dx0 = foe.x - ox, dy0 = foe.y - oy, dz0 = foe.z - oz;
  const dist = Math.hypot(dx0, dy0, dz0);
  if (dist > w.range) return;

  const sp = w.spread * 0.6 + dist * 0.0015;
  let dx = dx0 / dist + rnd(sp);
  let dy = dy0 / dist + rnd(sp);
  let dz = dz0 / dist + rnd(sp);
  const L = Math.hypot(dx, dy, dz);
  dx /= L; dy /= L; dz /= L;

  const wallT = rayWallDist(ox, oy, oz, dx, dy, dz, dist);
  if (wallT < dist - 0.05) {
    spawnTracer(ox, oy, oz, ox + dx * wallT, oy + dy * wallT, oz + dz * wallT);
    return;
  }

  const hitT = raySphere(ox, oy, oz, dx, dy, dz, foe.x, foe.y, foe.z, 0.45);
  const endT = hitT !== null ? hitT : dist;
  spawnTracer(ox, oy, oz, ox + dx * endT, oy + dy * endT, oz + dz * endT);

  if (hitT !== null) {
    const dmg = w.dmg * (0.9 + Math.random() * 0.2);
    if (foe.isPlayer) damagePlayer(dmg, b);
    else damageBot(foe.ref, dmg, b, false);
  }
}

function startBotReload(b) {
  b.reloadT = WEAPONS[b.weapon].reload;
}

function finishBotReload(b) {
  const need = WEAPONS[b.weapon].mag - b.ammo;
  const take = Math.min(need, b.reserve);
  b.ammo += take;
  b.reserve -= take;
}

function botUpdate(b, dt) {
  if (!b.alive) {
    b.respawnT -= dt;
    if (b.respawnT <= 0) respawnBot(b);
    return;
  }

  b.fireCD = Math.max(0, b.fireCD - dt);
  if (b.reloadT > 0) {
    b.reloadT -= dt;
    if (b.reloadT <= 0) finishBotReload(b);
  }

  const foe = findTarget(b);
  let mx = 0, mz = 0, speed = BOT_SPEED;

  if (foe) {
    b.lastSeen = 0;
    b.seenT += dt;
    const dx = foe.x - b.x, dz = foe.z - b.z;
    const dist = Math.hypot(dx, dz) || 1;
    b.yaw = Math.atan2(dx, dz);

    if (b.hp < 40 && !b.cover) b.cover = findCover(b, foe);

    if (b.cover) {
      const cx = b.cover.x - b.x, cz = b.cover.z - b.z;
      const cd = Math.hypot(cx, cz);
      if (cd > 0.4) { mx = cx / cd; mz = cz / cd; }
    } else if (dist > 14) {
      mx = dx / dist; mz = dz / dist;
    } else if (dist < 6) {
      mx = -dx / dist * 0.6; mz = -dz / dist * 0.6;
    } else {
      mx = -dz / dist * 0.5; mz = dx / dist * 0.5;
    }

    // Реакция: стреляет не сразу после обнаружения
    if (b.seenT > 0.45 && b.fireCD <= 0 && b.reloadT <= 0) {
      if (b.ammo <= 0) {
        if (b.reserve > 0) startBotReload(b);
        else setBotWeapon(b, 'pistol');
      } else {
        botShoot(b, foe);
        b.ammo--;
        b.fireCD = WEAPONS[b.weapon].rate * (0.8 + Math.random() * 0.4);
        if (b.ammo <= 0 && b.reserve > 0) startBotReload(b);
      }
    }
  } else {
    b.seenT = 0;
    b.lastSeen += dt;
    if (b.lastSeen > 4) b.cover = null;
    if (!b.wander || b.wanderT <= 0 ||
        Math.hypot(b.wander.x - b.x, b.wander.z - b.z) < 1) {
      b.wander = randomFreePoint();
      b.wanderT = 8;
    }
    b.wanderT -= dt;
    const dx = b.wander.x - b.x, dz = b.wander.z - b.z;
    const d = Math.hypot(dx, dz) || 1;
    mx = dx / d; mz = dz / d;
    speed = BOT_SPEED * 0.6;
    b.yaw = Math.atan2(mx, mz);
  }

  if (b.hp >= 60) b.cover = null;

  const moving = Math.hypot(mx, mz) > 0.01;
  moveEntity(b, mx * speed * dt, mz * speed * dt, 0.4);

  b.mesh.position.set(b.x, 0, b.z);
  b.mesh.rotation.y = b.yaw;
  if (moving) b.phase += dt * 8;
  b.mesh.userData.legL.rotation.x = moving ? Math.sin(b.phase) * 0.5 : 0;
  b.mesh.userData.legR.rotation.x = moving ? -Math.sin(b.phase) * 0.5 : 0;
}

function damageBot(b, dmg, attacker, head) {
  if (!b.alive) return;
  b.hp -= dmg;
  playHit(head);
  if (b.hp <= 0) killBot(b, attacker);
}

function killBot(b, killer) {
  b.alive = false;
  b.hp = 0;
  b.respawnT = RESPAWN_TIME;
  b.mesh.rotation.x = -Math.PI / 2;
  b.mesh.position.y = 0.25;
  if (killer.isPlayer) state.money += KILL_REWARD;
  addKillFeed(killer, b);
  addScore(killer.team);
  updateScore();
  checkWin();
  updateMoney();
}

function respawnBot(b) {
  b.alive = true;
  b.hp = 100;
  b.mesh.rotation.x = 0;
  b.mesh.position.y = 0;
  b.cover = null;
  b.wander = null;
  b.seenT = 0;
  placeBot(b);
  pickBotWeapon(b);
}

// ============================================================
// ИГРОК: урон, смерть, возрождение
// ============================================================
function damagePlayer(dmg, attacker) {
  if (!player.alive || state.matchOver) return;
  player.hp -= dmg;
  flashDamage();
  playHit(false);
  if (player.hp <= 0) {
    player.hp = 0;
    killPlayer(attacker);
  }
  updateHP();
}

function killPlayer(killer) {
  player.alive = false;
  player.respawnT = RESPAWN_TIME;
  player.reloading = false;
  player.aiming = false;
  playDeath();
  addKillFeed(killer, player);
  addScore(killer.team);
  updateScore();
  showMsg('Вы погибли', 2000);
  checkWin();
}

function respawnPlayer() {
  const s = SPAWN[player.team];
  Object.assign(player, {
    x: s.x + rnd(4), z: s.z, y: EYE_H, vy: 0, onGround: true,
    yaw: player.team === 'CT' ? 0 : Math.PI, pitch: 0,
    hp: 100, alive: true, aiming: false, reloading: false, reloadT: 0,
    buyT: BUY_WINDOW, cooldown: 0,
  }, freshLoadout());
  buildViewmodel();
  updateHP();
  updateAmmo();
  openBuyMenu();
  showMsg('Закупитесь!', 1500);
}

function setPlayerWeapon(k) {
  player.weapon = k;
  player.reloading = false;
  buildViewmodel();
  updateAmmo();
}

// ============================================================
// СТРЕЛЬБА ИГРОКА
// ============================================================
function playerShoot() {
  const w = WEAPONS[player.weapon];
  player.cooldown = w.rate;
  player.ammo[player.weapon]--;
  playShot(w.sound);

  const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
  const dirX = -Math.sin(player.yaw) * cp;
  const dirY = sp;
  const dirZ = -Math.cos(player.yaw) * cp;

  const spread = w.spread * (player.aiming ? 0.35 : 1) * (player.onGround ? 1 : 2.2);
  let dx = dirX + rnd(spread), dy = dirY + rnd(spread), dz = dirZ + rnd(spread);
  const L = Math.hypot(dx, dy, dz);
  dx /= L; dy /= L; dz /= L;

  const ox = player.x, oy = player.y - 0.15, oz = player.z;
  let bestT = rayWallDist(ox, oy, oz, dx, dy, dz, w.range);
  let hit = null;

  for (const b of bots) {
    if (!b.alive || b.team === player.team) continue;
    const t = raySphere(ox, oy, oz, dx, dy, dz, b.x, 1.2, b.z, 0.45);
    if (t !== null && t < bestT) { bestT = t; hit = b; }
  }

  if (hit) {
    const hitY = oy + dy * bestT;
    const isHead = hitY > 1.45;
    const dmg = w.dmg * (isHead ? 2 : 1);
    flashHitMarker();
    damageBot(hit, dmg, player, isHead);
  }

  spawnTracer(ox, oy, oz, ox + dx * bestT, oy + dy * bestT, oz + dz * bestT);

  // Отдача
  const kick = (w.dmg > 50 ? 0.04 : 0.012) * (player.aiming ? 0.4 : 1);
  player.pitch = clamp(player.pitch + kick, -1.2, 1.2);

  updateAmmo();
  if (player.ammo[player.weapon] <= 0) startPlayerReload();
}

function updatePlayerFire(dt) {
  const w = WEAPONS[player.weapon];
  player.cooldown = Math.max(0, player.cooldown - dt);
  const trigger = input.fire && (w.auto || !input.firePrev);
  input.firePrev = input.fire;
  if (!player.alive || player.reloading) return;
  if (trigger && player.cooldown <= 0) {
    if (player.ammo[player.weapon] <= 0) startPlayerReload();
    else playerShoot();
  }
}

function startPlayerReload() {
  const w = player.weapon;
  if (player.reloading || player.ammo[w] >= WEAPONS[w].mag || player.reserve[w] <= 0) return;
  player.reloading = true;
  player.reloadT = WEAPONS[w].reload;
  playReload();
  updateAmmo();
}

function finishPlayerReload() {
  const w = player.weapon;
  const need = WEAPONS[w].mag - player.ammo[w];
  const take = Math.min(need, player.reserve[w]);
  player.ammo[w] += take;
  player.reserve[w] -= take;
  player.reloading = false;
  updateAmmo();
}

// ============================================================
// ДВИЖЕНИЕ ИГРОКА
// ============================================================
function playerMove(dt) {
  let mx = input.moveX, mz = input.moveZ;
  if (keys.KeyW) mz -= 1;
  if (keys.KeyS) mz += 1;
  if (keys.KeyA) mx -= 1;
  if (keys.KeyD) mx += 1;
  const m = Math.hypot(mx, mz);
  if (m > 1) { mx /= m; mz /= m; }

  const sp = (player.aiming ? 2.2 : 4.2) * dt;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  // mz < 0 — вперёд (джойстик вверх)
  moveEntity(player, (rx * mx - fx * mz) * sp, (rz * mx - fz * mz) * sp, 0.4);

  // Прыжок и гравитация
  player.vy -= 18 * dt;
  player.y += player.vy * dt;
  if (player.y <= EYE_H) {
    player.y = EYE_H;
    player.vy = 0;
    player.onGround = true;
  }
  if (input.jumpReq && player.onGround) {
    player.vy = 6.5;
    player.onGround = false;
  }
  input.jumpReq = false;
}

// ============================================================
// СЧЁТ / ПОБЕДА
// ============================================================
function addScore(team) {
  if (team === 'CT') state.scoreCT++;
  else state.scoreT++;
}

function checkWin() {
  if (state.matchOver) return;
  if (state.scoreCT >= WIN_KILLS || state.scoreT >= WIN_KILLS) endMatch();
}

function endMatch() {
  if (state.matchOver) return;
  state.matchOver = true;
  closeBuyMenu();
  let text;
  if (state.scoreCT === state.scoreT) text = 'Ничья';
  else if ((state.scoreCT > state.scoreT ? 'CT' : 'T') === player.team) text = 'Победа!';
  else text = 'Поражение';
  document.getElementById('end-title').textContent = text;
  document.getElementById('end-score').textContent = `CT ${state.scoreCT} : ${state.scoreT} T`;
  document.getElementById('end-screen').classList.remove('hidden');
}

// ============================================================
// МАГАЗИН
// ============================================================
function openBuyMenu() {
  if (player.buyT <= 0 || !player.alive) return;
  document.getElementById('buy-menu').classList.remove('hidden');
  updateMoney();
  document.querySelectorAll('.buy-item').forEach(btn => {
    const k = btn.dataset.weapon;
    const w = WEAPONS[k];
    const owned = player.owned[k];
    btn.classList.toggle('selected', player.weapon === k);
    btn.disabled = !owned && state.money < w.price;
    btn.querySelector('.bi-price').textContent =
      owned ? 'Куплено' : (w.price === 0 ? 'Бесплатно' : '$' + w.price);
  });
}

function closeBuyMenu() {
  document.getElementById('buy-menu').classList.add('hidden');
}

function buyWeapon(k) {
  if (!player.alive || player.buyT <= 0) return;
  const w = WEAPONS[k];
  if (!player.owned[k]) {
    if (state.money < w.price) { showMsg('Недостаточно денег'); return; }
    state.money -= w.price;
    player.owned[k] = true;
    player.ammo[k] = w.mag;
    player.reserve[k] = w.reserve;
  }
  setPlayerWeapon(k);
  closeBuyMenu();
}

function cycleWeapon() {
  const owned = ORDER.filter(k => player.owned[k]);
  const idx = owned.indexOf(player.weapon);
  setPlayerWeapon(owned[(idx + 1) % owned.length]);
}

// ============================================================
// HUD
// ============================================================
function updateHP() {
  document.getElementById('hp-fill').style.width = clamp(player.hp, 0, 100) + '%';
  document.getElementById('hp-val').textContent = Math.ceil(clamp(player.hp, 0, 100));
}

function updateAmmo() {
  const w = player.weapon;
  document.getElementById('weapon-name').textContent = WEAPONS[w].name;
  document.getElementById('ammo-cur').textContent = player.reloading ? '…' : player.ammo[w];
  document.getElementById('ammo-res').textContent = player.reserve[w];
}

function updateScore() {
  document.getElementById('score-ct').textContent = state.scoreCT;
  document.getElementById('score-t').textContent = state.scoreT;
}

function updateMoney() {
  document.getElementById('buy-money').textContent = state.money;
}

function updateTimer() {
  const m = Math.floor(state.timeLeft / 60);
  const s = Math.floor(state.timeLeft % 60);
  document.getElementById('timer').textContent =
    String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

let msgTimer = 0;
function showMsg(text, ms = 1500) {
  const el = document.getElementById('hud-msg');
  el.textContent = text;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { el.textContent = ''; }, ms);
}

let dmgTimer = 0;
function flashDamage() {
  const el = document.getElementById('damage-flash');
  el.style.opacity = 1;
  clearTimeout(dmgTimer);
  dmgTimer = setTimeout(() => { el.style.opacity = 0; }, 150);
}

let hitTimer = 0;
function flashHitMarker() {
  const hm = document.getElementById('hit-marker');
  hm.classList.add('show');
  clearTimeout(hitTimer);
  hitTimer = setTimeout(() => hm.classList.remove('show'), 150);
}

function addKillFeed(killer, victim) {
  const feed = document.getElementById('kill-feed');
  const div = document.createElement('div');
  div.className = 'kf-item';
  const kName = killer.isPlayer ? 'Вы' : (killer.team === 'CT' ? 'CT-бот' : 'T-бот');
  const vName = victim.isPlayer ? 'Вы' : (victim.team === 'CT' ? 'CT-бот' : 'T-бот');
  div.textContent = `${kName} ➜ ${vName}`;
  feed.appendChild(div);
  setTimeout(() => div.remove(), 4000);
}

// ============================================================
// ТРАССЕРЫ
// ============================================================
function spawnTracer(x1, y1, z1, x2, y2, z2) {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(x1, y1, z1),
    new THREE.Vector3(x2, y2, z2),
  ]);
  const mat = new THREE.LineBasicMaterial({ color: 0xffe89a, transparent: true, opacity: 0.8 });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  tracers.push({ line, life: 0.08 });
}

function updateTracers(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) {
      scene.remove(tracers[i].line);
      tracers[i].line.geometry.dispose();
      tracers[i].line.material.dispose();
      tracers.splice(i, 1);
    }
  }
}

// ============================================================
// ВИДИМАЯ МОДЕЛЬ ОРУЖИЯ И КАМЕРА
// ============================================================
function buildViewmodel() {
  if (viewmodel) camera.remove(viewmodel);
  viewmodel = buildGun(player.weapon);
  viewmodel.position.set(0.22, -0.22, -0.45);
  camera.add(viewmodel);
}

function updateCamera() {
  camera.position.set(player.x, player.y, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  if (viewmodel) viewmodel.visible = player.alive;

  const w = WEAPONS[player.weapon];
  const target = player.aiming ? (w.scope ? 20 : 55) : 75;
  if (Math.abs(camera.fov - target) > 0.1) {
    camera.fov += (target - camera.fov) * 0.2;
    camera.updateProjectionMatrix();
  }
}

// ============================================================
// ЛОББИ
// ============================================================
function initLobby() {
  const holder = document.getElementById('lobby-scene');
  lobbyRenderer = new THREE.WebGLRenderer({ antialias: true });
  lobbyRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  lobbyRenderer.setSize(window.innerWidth, window.innerHeight);
  holder.appendChild(lobbyRenderer.domElement);

  lobbyScene = new THREE.Scene();
  lobbyScene.background = new THREE.Color(0x1a2332);
  lobbyCamera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
  lobbyCamera.position.set(0, 1.4, 4.5);
  lobbyCamera.lookAt(0, 1.0, 0);

  lobbyScene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const dl = new THREE.DirectionalLight(0xffffff, 0.9);
  dl.position.set(3, 5, 4);
  lobbyScene.add(dl);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(3, 40),
    new THREE.MeshLambertMaterial({ color: 0x2b3a4e })
  );
  floor.rotation.x = -Math.PI / 2;
  lobbyScene.add(floor);

  lobbyFighter = buildSoldier('CT');
  setSoldierWeapon(lobbyFighter, 'rifle');
  lobbyScene.add(lobbyFighter);

  requestAnimationFrame(lobbyLoop);
}

function lobbyLoop(t) {
  requestAnimationFrame(lobbyLoop);
  if (state.screen !== 'lobby' && state.screen !== 'mode-select') return;
  lobbyFighter.rotation.y += 0.006;
  lobbyFighter.position.y = Math.sin(t * 0.002) * 0.02;
  lobbyRenderer.render(lobbyScene, lobbyCamera);
}

// ============================================================
// ИГРОВАЯ СЦЕНА
// ============================================================
function initGame() {
  gameRenderer = new THREE.WebGLRenderer({
    canvas: document.getElementById('gl'),
    antialias: false,
  });
  gameRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9d4f0);
  scene.fog = new THREE.Fog(0xe0c48a, 35, 90);
  scene.add(new THREE.HemisphereLight(0xfff2d6, 0x8a6a3a, 0.9));
  const sun = new THREE.DirectionalLight(0xfff0d0, 0.7);
  sun.position.set(10, 20, 5);
  scene.add(sun);

  mapGroup = new THREE.Group();
  scene.add(mapGroup);

  camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 200);
  scene.add(camera);
}

function resetWorld() {
  while (mapGroup.children.length) mapGroup.remove(mapGroup.children[0]);
  colliders.length = 0;
  bots.length = 0;
  for (const t of tracers) {
    scene.remove(t.line);
    t.line.geometry.dispose();
    t.line.material.dispose();
  }
  tracers.length = 0;

  buildMap();
  spawnBotsInitial();
  buildViewmodel();
}

function startMatch() {
  if (!gameRenderer) initGame();
  gameRenderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  state.scoreCT = 0;
  state.scoreT = 0;
  state.timeLeft = ROUND_TIME;
  state.matchOver = false;
  state.money = START_MONEY;

  Object.assign(player, {
    isPlayer: true, team: 'CT',
    x: SPAWN.CT.x, z: SPAWN.CT.z, y: EYE_H, vy: 0, onGround: true,
    yaw: 0, pitch: 0, hp: 100, alive: true, respawnT: 0,
    reloading: false, reloadT: 0, aiming: false, cooldown: 0,
    buyT: BUY_WINDOW,
  }, freshLoadout());

  input.fire = false;
  input.firePrev = false;
  input.jumpReq = false;
  input.moveX = 0;
  input.moveZ = 0;

  document.getElementById('end-screen').classList.add('hidden');
  document.getElementById('kill-feed').innerHTML = '';
  resetWorld();
  updateScore();
  updateHP();
  updateAmmo();
  updateMoney();
  updateTimer();
  openBuyMenu();
  showMsg('Закупитесь!', 2000);
  startLoop();
}

function startLoop() {
  cancelAnimationFrame(gameFrameId);
  gameRunning = true;
  lastTime = performance.now();
  gameFrameId = requestAnimationFrame(gameLoop);
}

function stopLoop() {
  gameRunning = false;
  cancelAnimationFrame(gameFrameId);
}

function gameLoop(now) {
  if (!gameRunning) return;
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (!state.matchOver) update(dt);
  updateCamera();
  gameRenderer.render(scene, camera);
  gameFrameId = requestAnimationFrame(gameLoop);
}

function update(dt) {
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    updateTimer();
    endMatch();
    return;
  }
  updateTimer();

  if (player.buyT > 0) {
    player.buyT -= dt;
    document.getElementById('buy-timer').textContent = Math.ceil(Math.max(0, player.buyT));
    if (player.buyT <= 0) closeBuyMenu();
  }

  if (player.alive) {
    if (player.reloading) {
      player.reloadT -= dt;
      if (player.reloadT <= 0) finishPlayerReload();
    }
    playerMove(dt);
    updatePlayerFire(dt);
  } else {
    player.respawnT -= dt;
    if (player.respawnT <= 0) respawnPlayer();
  }

  for (const b of bots) botUpdate(b, dt);
  updateTracers(dt);
}

// ============================================================
// ВВОД: КЛАВИАТУРА / МЫШЬ (для проверки на ПК)
// ============================================================
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyR' && gameRunning) startPlayerReload();
  if (e.code === 'Space' && gameRunning) { input.jumpReq = true; e.preventDefault(); }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('mousedown', e => { if (gameRunning && e.button === 0) input.fire = true; });
window.addEventListener('mouseup', e => { if (e.button === 0) input.fire = false; });

// ============================================================
// ВВОД: СЕНСОРНОЕ УПРАВЛЕНИЕ (мультитач)
// ============================================================
const joyZone = document.getElementById('joystick-zone');
const joyBase = document.getElementById('joystick-base');
const joyKnob = document.getElementById('joystick-knob');
let joyId = null;
let joyOrigin = { x: 0, y: 0 };

function setKnob(dx, dy) {
  joyKnob.style.left = (35 + dx) + 'px';
  joyKnob.style.top = (35 + dy) + 'px';
}

joyZone.addEventListener('touchstart', e => {
  e.preventDefault();
  if (joyId !== null) return;
  const t = e.changedTouches[0];
  joyId = t.identifier;
  joyOrigin = { x: t.clientX, y: t.clientY };
  joyBase.style.display = 'block';
  joyBase.style.left = (t.clientX - JOY_R) + 'px';
  joyBase.style.top = (t.clientY - JOY_R) + 'px';
  setKnob(0, 0);
}, { passive: false });

joyZone.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier !== joyId) continue;
    let dx = t.clientX - joyOrigin.x;
    let dy = t.clientY - joyOrigin.y;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
    setKnob(dx, dy);
    input.moveX = dx / JOY_R;
    input.moveZ = dy / JOY_R;
  }
}, { passive: false });

function joyEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier !== joyId) continue;
    joyId = null;
    input.moveX = 0;
    input.moveZ = 0;
    joyBase.style.display = 'none';
  }
}
joyZone.addEventListener('touchend', joyEnd);
joyZone.addEventListener('touchcancel', joyEnd);

const lookZone = document.getElementById('look-zone');
let lookId = null;
let lookLast = { x: 0, y: 0 };

lookZone.addEventListener('touchstart', e => {
  e.preventDefault();
  if (lookId !== null) return;
  const t = e.changedTouches[0];
  lookId = t.identifier;
  lookLast = { x: t.clientX, y: t.clientY };
}, { passive: false });

lookZone.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier !== lookId) continue;
    const dx = t.clientX - lookLast.x;
    const dy = t.clientY - lookLast.y;
    lookLast = { x: t.clientX, y: t.clientY };
    player.yaw -= dx * 0.005;
    player.pitch = clamp(player.pitch - dy * 0.005, -1.2, 1.2);
  }
}, { passive: false });

function lookEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === lookId) lookId = null;
  }
}
lookZone.addEventListener('touchend', lookEnd);
lookZone.addEventListener('touchcancel', lookEnd);

// Удерживаемые кнопки (огонь, прицел) — каждая кнопка независима
function bindHold(id, onDown, onUp) {
  const el = document.getElementById(id);
  const down = e => { e.preventDefault(); onDown(); el.classList.add('pressed'); };
  const up = e => { e.preventDefault(); onUp(); el.classList.remove('pressed'); };
  el.addEventListener('touchstart', down, { passive: false });
  el.addEventListener('touchend', up, { passive: false });
  el.addEventListener('touchcancel', up, { passive: false });
  el.addEventListener('mousedown', down);
  el.addEventListener('mouseup', up);
}

// Разовые нажатия
function bindTap(id, fn) {
  const el = document.getElementById(id);
  el.addEventListener('touchstart', e => { e.preventDefault(); fn(); }, { passive: false });
  el.addEventListener('click', fn);
}

bindHold('btn-fire', () => { input.fire = true; }, () => { input.fire = false; });
bindHold('btn-aim', () => { player.aiming = true; }, () => { player.aiming = false; });
bindTap('btn-jump', () => { input.jumpReq = true; });
bindTap('btn-reload', () => startPlayerReload());
bindTap('btn-weapon', () => { if (player.alive) cycleWeapon(); });
bindTap('btn-buy', () => {
  if (player.alive && player.buyT > 0) openBuyMenu();
  else showMsg('Магазин доступен только в начале раунда');
});

// ============================================================
// ЭКРАНЫ И КНОПКИ МЕНЮ
// ============================================================
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  state.screen = id;
}

function lockLandscape() {
  try {
    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } catch (e) { /* не поддерживается */ }
}

function bindMenu() {
  document.getElementById('btn-play').addEventListener('click', () => {
    ensureAudio();
    showScreen('mode-select');
  });
  document.getElementById('btn-mode-back').addEventListener('click', () => showScreen('lobby'));
  document.getElementById('mode-team').addEventListener('click', () => {
    ensureAudio();
    lockLandscape();
    showScreen('game');
    startMatch();
  });
  document.getElementById('btn-again').addEventListener('click', () => {
    ensureAudio();
    startMatch();
  });
  document.getElementById('btn-exit').addEventListener('click', () => {
    stopLoop();
    closeBuyMenu();
    document.getElementById('end-screen').classList.add('hidden');
    showScreen('lobby');
  });

  document.querySelectorAll('.buy-item').forEach(btn => {
    btn.addEventListener('click', () => buyWeapon(btn.dataset.weapon));
  });
  document.getElementById('buy-close').addEventListener('click', closeBuyMenu);
}

function onResize() {
  if (lobbyRenderer) {
    lobbyRenderer.setSize(window.innerWidth, window.innerHeight);
    lobbyCamera.aspect = window.innerWidth / window.innerHeight;
    lobbyCamera.updateProjectionMatrix();
  }
  if (gameRenderer) {
    gameRenderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
}

// ============================================================
// СТАРТ
// ============================================================
function bootstrap() {
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());

  const names = ['Player', 'Tactic_Pro', 'Ghost', 'Striker'];
  document.getElementById('nickname').textContent = names[Math.floor(Math.random() * names.length)];

  window.addEventListener('resize', onResize);
  bindMenu();
  initLobby();
}

bootstrap();

})();
