(() => {
'use strict';

// ============================================================
// ЗВУК (Web Audio API, без внешних файлов)
// ============================================================
const AC = window.AudioContext || window.webkitAudioContext;
let actx = null;
function ensureAudio() {
  if (!actx) actx = new AC();
  if (actx.state === 'suspended') actx.resume();
}
function noiseBuffer(dur) {
  const len = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
function playShot(type) {
  if (!actx) return;
  const t = actx.currentTime;
  const src = actx.createBufferSource();
  src.buffer = noiseBuffer(0.3);
  const filter = actx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = type === 'sniper' ? 900 : 2500;
  const gain = actx.createGain();
  gain.gain.setValueAtTime(type === 'sniper' ? 0.9 : 0.5, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + (type === 'sniper' ? 0.5 : 0.15));
  src.connect(filter); filter.connect(gain); gain.connect(actx.destination);
  src.start(t);
  const osc = actx.createOscillator();
  const og = actx.createGain();
  osc.frequency.setValueAtTime(120, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.12);
  og.gain.setValueAtTime(0.4, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  osc.connect(og); og.connect(actx.destination);
  osc.start(t); osc.stop(t + 0.16);
}
function playReload() {
  if (!actx) return;
  const t = actx.currentTime;
  [0, 0.35].forEach((dt, i) => {
    const osc = actx.createOscillator();
    const g = actx.createGain();
    osc.type = 'square';
    osc.frequency.value = i === 0 ? 800 : 1200;
    g.gain.setValueAtTime(0.08, t + dt);
    g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.08);
    osc.connect(g); g.connect(actx.destination);
    osc.start(t + dt); osc.stop(t + dt + 0.1);
  });
}
function playHit(hs) {
  if (!actx) return;
  const t = actx.currentTime;
  const osc = actx.createOscillator();
  const g = actx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(hs ? 1400 : 900, t);
  g.gain.setValueAtTime(0.25, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(g); g.connect(actx.destination);
  osc.start(t); osc.stop(t + 0.13);
}
function playDeath() {
  if (!actx) return;
  const t = actx.currentTime;
  const osc = actx.createOscillator();
  const g = actx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(300, t);
  osc.frequency.exponentialRampToValueAtTime(60, t + 0.4);
  g.gain.setValueAtTime(0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  osc.connect(g); g.connect(actx.destination);
  osc.start(t); osc.stop(t + 0.45);
}

// ============================================================
// ОРУЖИЕ
// ============================================================
const WEAPONS = {
  pistol: { name: 'Пистолет', price: 0,    dmg: 25, rate: 0.25, mag: 12, reserve: 36, auto: false, spread: 0.02, range: 60, reload: 1.6, scope: false, sound: 'pistol' },
  smg:    { name: 'MP7',      price: 1200, dmg: 20, rate: 0.08, mag: 30, reserve: 120,auto: true,  spread: 0.035,range: 50, reload: 2.0, scope: false, sound: 'smg' },
  rifle:  { name: 'AKR',      price: 2700, dmg: 30, rate: 0.10, mag: 30, reserve: 90, auto: true,  spread: 0.03, range: 80, reload: 2.2, scope: false, sound: 'rifle' },
  sniper: { name: 'AWM',      price: 4750, dmg: 100,rate: 1.4,  mag: 5,  reserve: 15, auto: false, spread: 0.002,range: 150,reload: 3.0, scope: true,  sound: 'sniper' },
};
const START_MONEY = 800;
const KILL_REWARD = 300;
const ROUND_TIME = 180;
const WIN_KILLS = 30;
const RESPAWN_TIME = 3;
const BUY_WINDOW = 10;

// ============================================================
// СОСТОЯНИЕ ИГРЫ
// ============================================================
const state = {
  screen: 'lobby',
  mode: null,
  scoreCT: 0,
  scoreT: 0,
  timeLeft: ROUND_TIME,
  matchOver: false,
  money: START_MONEY,
  buyTimer: 0,
  inBuyWindow: true,
  killFeedTimer: 0,
};

// ============================================================
// THREE.JS СЦЕНЫ
// ============================================================
let renderer, scene, camera;
let lobbyRenderer, lobbyScene, lobbyCamera, lobbyFighter;
let lobbyAnimId = null;
let gameAnimId = null;

// ============================================================
// СОЗДАНИЕ ПРОЦЕДУРНЫХ МОДЕЛЕЙ (примитивы)
// ============================================================
function makeBox(w, h, d, color, emissive) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color, emissive: emissive || 0x000000 })
  );
  return m;
}

function buildSoldier(team) {
  const g = new THREE.Group();
  const uniform = team === 'CT' ? 0x2c4a6e : 0x6b4a2a;
  const skin = 0xe0b08a;
  const dark = 0x1a1a1a;

  const torso = makeBox(0.6, 0.75, 0.35, uniform); torso.position.y = 1.2; g.add(torso);
  const head = makeBox(0.3, 0.3, 0.3, skin); head.position.y = 1.7; g.add(head);
  const helm = makeBox(0.34, 0.12, 0.34, dark); helm.position.y = 1.85; g.add(helm);
  const legL = makeBox(0.22, 0.7, 0.25, dark); legL.position.set(-0.15, 0.4, 0); g.add(legL);
  const legR = makeBox(0.22, 0.7, 0.25, dark); legR.position.set(0.15, 0.4, 0); g.add(legR);
  const armL = makeBox(0.18, 0.6, 0.2, uniform); armL.position.set(-0.42, 1.2, 0); g.add(armL);
  const armR = makeBox(0.18, 0.6, 0.2, uniform); armR.position.set(0.42, 1.25, 0.15); armR.rotation.x = -1.2; g.add(armR);
  const gun = makeBox(0.1, 0.12, 0.7, 0x222222); gun.position.set(0.3, 1.3, 0.45); g.add(gun);

  g.userData.parts = { torso, head, armL, armR, legL, legR, gun };
  return g;
}

function buildGun(type) {
  const g = new THREE.Group();
  const col = 0x2a2a2a;
  if (type === 'sniper') {
    g.add(makeBox(0.08, 0.12, 1.1, col));
    const scope = makeBox(0.06, 0.08, 0.3, 0x111111); scope.position.set(0, 0.11, 0.1); g.add(scope);
  } else if (type === 'rifle') {
    g.add(makeBox(0.08, 0.14, 0.9, col));
    const mag = makeBox(0.06, 0.2, 0.08, 0x444444); mag.position.set(0, -0.15, 0); g.add(mag);
  } else if (type === 'smg') {
    g.add(makeBox(0.08, 0.12, 0.6, 0x3a3a3a));
  } else {
    g.add(makeBox(0.07, 0.1, 0.3, col));
  }
  return g;
}

// ============================================================
// КАРТА (Sandstone-стиль)
// ============================================================
const colliders = [];
function addWall(x, z, w, d, h, color) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
  mesh.position.set(x, h / 2, z);
  scene.add(mesh);
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top: h, mesh });
  return mesh;
}

const SAND = 0xd9b77a;
const SAND_DARK = 0xb08a4f;
const CRATE = 0x8a6a3a;

function buildMap() {
  // Пол
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.MeshLambertMaterial({ color: 0xe8c98e })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Внешние стены арены (x: -20..20, z: -25..25)
  addWall(0, -26, 42, 1, 4, SAND_DARK);
  addWall(0,  26, 42, 1, 4, SAND_DARK);
  addWall(-21, 0, 1, 52, 4, SAND_DARK);
  addWall(21, 0, 1, 52, 4, SAND_DARK);

  // Центральная перегородка с проходом
  addWall(-7, 0, 10, 1.5, 2.5, SAND);
  addWall( 7, 0, 10, 1.5, 2.5, SAND);
  addWall(0, -8, 1.5, 6, 2.5, SAND);
  addWall(0,  8, 1.5, 6, 2.5, SAND);

  // Фланговые стены
  addWall(-13, -12, 1.5, 14, 3, SAND);
  addWall( 13, -12, 1.5, 14, 3, SAND);
  addWall(-13,  12, 1.5, 14, 3, SAND);
  addWall( 13,  12, 1.5, 14, 3, SAND);

  // Укрытия и ящики
  const crates = [
    [-16,-4],[-16,4],[16,-4],[16,4],[-4,-18],[4,18],[-10,-20],[10,20],[-3,14],[3,-14]
  ];
  crates.forEach(([x,z]) => addWall(x, z, 2, 2, 1.6, CRATE));
  addWall(-18,0,2,2,1.2,CRATE);
  addWall(18,0,2,2,1.2,CRATE);
  addWall(0,-4,2,2,1.2,CRATE);
  addWall(0,4,2,2,1.2,CRATE);

  // Респауны: CT — юг (z=+22), T — север (z=-22)
  // Визуальные маркеры
  const ctMark = new THREE.Mesh(new THREE.CircleGeometry(2, 24), new THREE.MeshBasicMaterial({ color: 0x2f6fd6, transparent: true, opacity: 0.35 }));
  ctMark.rotation.x = -Math.PI / 2; ctMark.position.set(0, 0.02, 22); scene.add(ctMark);
  const tMark = new THREE.Mesh(new THREE.CircleGeometry(2, 24), new THREE.MeshBasicMaterial({ color: 0xd6862f, transparent: true, opacity: 0.35 }));
  tMark.rotation.x = -Math.PI / 2; tMark.position.set(0, 0.02, -22); scene.add(tMark);
}

const SPAWN_CT = { x: 0, z: 22 };
const SPAWN_T = { x: 0, z: -22 };

// Проверка столкновений со стенами (круг игрока радиусом r)
function collides(x, z, r = 0.4) {
  for (const c of colliders) {
    const cx = Math.max(c.minX, Math.min(x, c.maxX));
    const cz = Math.max(c.minZ, Math.min(z, c.maxZ));
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

// Луч для стрельбы: возвращает ближайшее попадание по колайдерам
function rayWallDist(ox, oy, oz, dx, dy, dz, maxD) {
  let best = maxD;
  for (const c of colliders) {
    const t = rayBox(ox, oy, oz, dx, dy, dz, c);
    if (t !== null && t < best) best = t;
  }
  return best;
}
function rayBox(ox, oy, oz, dx, dy, dz, c) {
  let tmin = -Infinity, tmax = Infinity;
  const bounds = [
    [ox, dx, c.minX, c.maxX],
    [oy, dy, 0, c.top],
    [oz, dz, c.minZ, c.maxZ],
  ];
  for (const [o, d, mn, mx] of bounds) {
    if (Math.abs(d) < 1e-9) {
      if (o < mn || o > mx) return null;
    } else {
      let t1 = (mn - o) / d, t2 = (mx - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  if (tmax < 0) return null;
  return tmin > 0 ? tmin : null;
}

// ============================================================
// ИГРОК
// ============================================================
const player = {
  x: SPAWN_CT.x, z: SPAWN_CT.z, y: 1.6,
  vy: 0, onGround: true,
  yaw: Math.PI, pitch: 0,
  hp: 100, alive: true,
  team: 'CT',
  weapon: 'pistol',
  ammo: { pistol: 12, smg: 30, rifle: 30, sniper: 5 },
  reserve: { pistol: 36, smg: 120, rifle: 90, sniper: 15 },
  owned: { pistol: true },
  reloading: false, reloadT: 0,
  lastShot: 0,
  aiming: false,
  respawnT: 0,
  spawnedAt: 0,
};

// ============================================================
// БОТЫ
// ============================================================
const bots = [];
const BOT_SPEED = 3.2;

function makeBot(team, idx) {
  const spawn = team === 'CT' ? SPAWN_CT : SPAWN_T;
  const mesh = buildSoldier(team);
  scene.add(mesh);
  const gun = buildGun('pistol');
  mesh.add(gun);
  gun.position.set(0.3, 1.3, 0.5);
  const bot = {
    team, idx, mesh, gun,
    x: spawn.x + (idx - 2) * 2, z: spawn.z,
    yaw: team === 'CT' ? Math.PI : 0,
    hp: 100, alive: true, respawnT: 0,
    weapon: 'pistol',
    ammo: 12, reserve: 36,
    fireCD: 0, reloadT: 0,
    target: null,
    wanderTarget: null,
    wanderT: 0,
    lastSeenT: 0,
    coverPos: null,
    state: 'patrol',
    stateT: 0,
  };
  bots.push(bot);
  return bot;
}

function spawnBotsInitial() {
  for (let i = 0; i < 4; i++) makeBot('CT', i);
  for (let i = 0; i < 5; i++) makeBot('T', i);
}

function botRandomWander(bot) {
  // Случайная точка на стороне команды (или везде для патруля)
  for (let i = 0; i < 20; i++) {
    const x = (Math.random() - 0.5) * 36;
    const z = (Math.random() - 0.5) * 46;
    if (!collides(x, z, 0.8)) return { x, z };
  }
  return { x: 0, z: 0 };
}

// Поиск укрытия: точка с препятствием между ботом и врагом
function findCover(bot, enemyX, enemyZ) {
  let best = null, bestD = Infinity;
  for (const c of colliders) {
    const cx = (c.minX + c.maxX) / 2;
    const cz = (c.minZ + c.maxZ) / 2;
    if (c.top < 1.0) continue;
    // точка позади укрытия относительно врага
    const dirX = cx - enemyX, dirZ = cz - enemyZ;
    const len = Math.hypot(dirX, dirZ) || 1;
    const px = cx + (dirX / len) * 1.2;
    const pz = cz + (dirZ / len) * 1.2;
    if (collides(px, pz, 0.5)) continue;
    const d = Math.hypot(px - bot.x, pz - bot.z);
    if (d < bestD && d < 14) { bestD = d; best = { x: px, z: pz }; }
  }
  return best;
}

function hasLOS(x1, y1, z1, x2, y2, z2) {
  const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
  const dist = Math.hypot(dx, dy, dz);
  const nx = dx / dist, ny = dy / dist, nz = dz / dist;
  return rayWallDist(x1, y1, z1, nx, ny, nz, dist) >= dist - 0.01;
}

function getEnemies(bot) {
  const list = [];
  if (bot.team !== player.team && player.alive) {
    list.push({ x: player.x, z: player.z, y: player.y, hp: player.hp, isPlayer: true, ref: player });
  }
  for (const b of bots) {
    if (b.alive && b.team !== bot.team) {
      list.push({ x: b.x, z: b.z, y: 1.2, hp: b.hp, isPlayer: false, ref: b });
    }
  }
  return list;
}

function botShoot(bot, target) {
  const w = WEAPONS[bot.weapon];
  const ox = bot.x, oy = 1.4, oz = bot.z;
  const tx = target.x, ty = target.y, tz = target.z;
  const dist = Math.hypot(tx - ox, tz - oz);
  if (dist > w.range) return;
  const acc = w.spread + dist * 0.01;
  let dx = tx - ox, dy = ty - oy, dz = tz - oz;
  const L = Math.hypot(dx, dy, dz);
  dx /= L; dy /= L; dz /= L;
  dx += (Math.random() - 0.5) * acc;
  dy += (Math.random() - 0.5) * acc;
  dz += (Math.random() - 0.5) * acc;
  const nl = Math.hypot(dx, dy, dz);
  dx /= nl; dy /= nl; dz /= nl;

  const wallD = rayWallDist(ox, oy, oz, dx, dy, dz, L);
  if (wallD < L - 0.05) {
    spawnTracer(ox, oy, oz, ox + dx * wallD, oy + dy * wallD, oz + dz * wallD);
    return;
  }
  // попадание
  const hit = Math.random() < 0.6 + (w.dmg > 50 ? 0.3 : 0);
  if (hit) {
    const dmg = w.dmg * (0.8 + Math.random() * 0.4);
    const sx = ox + dx * L, sz = oz + dz * L;
    spawnTracer(ox, oy, oz, sx, oy + dy * L, sz);
    if (target.isPlayer) {
      damagePlayer(dmg, bot);
    } else {
      damageBot(target.ref, dmg, bot);
    }
  } else {
    spawnTracer(ox, oy, oz, ox + dx * L, oy + dy * L, oz + dz * L);
  }
}

function botUpdate(bot, dt) {
  if (!bot.alive) {
    bot.respawnT -= dt;
    if (bot.respawnT <= 0) respawnBot(bot);
    return;
  }

  bot.fireCD = Math.max(0, bot.fireCD - dt);
  if (bot.reloadT > 0) {
    bot.reloadT -= dt;
    if (bot.reloadT <= 0) {
      const w = WEAPONS[bot.weapon];
      const need = w.mag - bot.ammo;
      const take = Math.min(need, bot.reserve);
      bot.ammo += take; bot.reserve -= take;
    }
  }

  const enemies = getEnemies(bot);
  let closest = null, cd = Infinity;
  for (const e of enemies) {
    if (hasLOS(bot.x, 1.4, bot.z, e.x, e.y, e.z)) {
      const d = Math.hypot(e.x - bot.x, e.z - bot.z);
      if (d < cd) { cd = d; closest = e; }
    }
  }

  let moveX = 0, moveZ = 0, speed = BOT_SPEED;

  if (closest && cd < 45) {
    bot.target = closest;
    bot.lastSeenT = 0;
    const ang = Math.atan2(closest.x - bot.x, closest.z - bot.z);
    bot.yaw = ang;
    // Укрытие при низком HP, иначе держим дистанцию и стреляем
    if (bot.hp < 40 && !bot.coverPos) {
      bot.coverPos = findCover(bot, closest.x, closest.z);
    }
    if (bot.coverPos) {
      const dx = bot.coverPos.x - bot.x, dz = bot.coverPos.z - bot.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.5) { moveX = dx / d; moveZ = dz / d; }
    } else if (cd > 12) {
      moveX = (closest.x - bot.x) / cd; moveZ = (closest.z - bot.z) / cd;
    } else {
      // держим позицию, стрейф
      moveX = Math.cos(ang + Math.PI / 2) * 0.5;
      moveZ = Math.sin(ang + Math.PI / 2) * 0.5;
    }
    if (bot.fireCD <= 0 && bot.reloadT <= 0) {
      if (bot.ammo <= 0) {
        if (bot.reserve > 0) bot.reloadT = WEAPONS[bot.weapon].reload;
      } else {
        botShoot(bot, closest);
        bot.ammo--;
        bot.fireCD = WEAPONS[bot.weapon].rate * (0.8 + Math.random() * 0.4);
        if (bot.ammo <= 0 && bot.reserve > 0) bot.reloadT = WEAPONS[bot.weapon].reload;
      }
    }
  } else {
    bot.lastSeenT += dt;
    if (bot.lastSeenT > 4) { bot.coverPos = null; }
    bot.target = null;
    // патрулирование
    if (!bot.wanderTarget || bot.wanderT <= 0 ||
        Math.hypot(bot.wanderTarget.x - bot.x, bot.wanderTarget.z - bot.z) < 1) {
      bot.wanderTarget = botRandomWander(bot);
      bot.wanderT = 6 + Math.random() * 4;
    }
    bot.wanderT -= dt;
    const dx = bot.wanderTarget.x - bot.x, dz = bot.wanderTarget.z - bot.z;
    const d = Math.hypot(dx, dz) || 1;
    moveX = dx / d; moveZ = dz / d;
    speed = BOT_SPEED * 0.7;
    bot.yaw = Math.atan2(moveX, moveZ);
  }

  // Движение с коллизиями
  const step = speed * dt;
  const nx = bot.x + moveX * step;
  const nz = bot.z + moveZ * step;
  if (!collides(nx, bot.z, 0.4)) bot.x = nx;
  if (!collides(bot.x, nz, 0.4)) bot.z = nz;
  bot.x = Math.max(-19.5, Math.min(19.5, bot.x));
  bot.z = Math.max(-24.5, Math.min(24.5, bot.z));

  // Сбросить укрытие, если здоров
  if (bot.hp >= 60) bot.coverPos = null;

  // Визуал
  bot.mesh.position.set(bot.x, 0, bot.z);
  bot.mesh.rotation.y = bot.yaw;
  const walkPhase = performance.now() * 0.01;
  if (moveX || moveZ) {
    bot.mesh.userData.parts.legL.rotation.x = Math.sin(walkPhase) * 0.5;
    bot.mesh.userData.parts.legR.rotation.x = -Math.sin(walkPhase) * 0.5;
  }
}

function damageBot(bot, dmg, attacker) {
  if (!bot.alive) return;
  bot.hp -= dmg;
  playHit(false);
  if (bot.hp <= 0) killBot(bot, attacker);
}

function killBot(bot, killer) {
  bot.alive = false;
  bot.hp = 0;
  bot.respawnT = RESPAWN_TIME;
  bot.mesh.rotation.x = -Math.PI / 2;
  bot.mesh.position.y = 0.2;
  if (killer === player) { state.money += KILL_REWARD; }
  addKillFeed(killer, bot);
  if (killer === player || killer.team !== bot.team) {
    if (killer.team === 'CT' || killer === player) state.scoreCT++;
    else state.scoreT++;
  }
  updateScore();
  checkWin();
}

function respawnBot(bot) {
  bot.alive = true;
  bot.hp = 100;
  bot.mesh.rotation.x = 0;
  const spawn = bot.team === 'CT' ? SPAWN_CT : SPAWN_T;
  bot.x = spawn.x + (Math.random() - 0.5) * 6;
  bot.z = spawn.z + (Math.random() - 0.5) * 2;
  bot.coverPos = null;
  bot.ammo = WEAPONS[bot.weapon].mag;
  bot.reserve = WEAPONS[bot.weapon].reserve;
  bot.wanderTarget = null;
}

// ============================================================
// УРОН ИГРОКУ
// ============================================================
function damagePlayer(dmg, attacker) {
  if (!player.alive) return;
  player.hp -= dmg;
  flashDamage();
  playHit(false);
  updateHP();
  if (player.hp <= 0) {
    player.hp = 0;
    killPlayer(attacker);
  }
}

function killPlayer(killer) {
  player.alive = false;
  player.respawnT = RESPAWN_TIME;
  playDeath();
  addKillFeed(killer, { team: player.team, isPlayer: true });
  if (killer.team === 'CT') state.scoreCT++; else state.scoreT++;
  updateScore();
  checkWin();
  showMsg('Вы погибли');
  setTimeout(() => { if (player.alive === false && !state.matchOver) respawnPlayer(); }, RESPAWN_TIME * 1000);
}

function respawnPlayer() {
  const spawn = player.team === 'CT' ? SPAWN_CT : SPAWN_T;
  player.x = spawn.x; player.z = spawn.z; player.y = 1.6;
  player.hp = 100; player.alive = true;
  player.ammo = { pistol: 12, smg: 30, rifle: 30, sniper: 5 };
  player.reserve = { pistol: 36, smg: 120, rifle: 90, sniper: 15 };
  player.owned = { pistol: true };
  player.weapon = 'pistol';
  state.money = Math.max(state.money, START_MONEY);
  state.inBuyWindow = true;
  state.buyTimer = BUY_WINDOW;
  updateHP(); updateAmmo();
  openBuyMenu();
}

// ============================================================
// СЧЁТ / ПОБЕДА
// ============================================================
function updateScore() {
  document.getElementById('score-ct').textContent = state.scoreCT;
  document.getElementById('score-t').textContent = state.scoreT;
}

function checkWin() {
  if (state.matchOver) return;
