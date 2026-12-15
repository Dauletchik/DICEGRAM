'use strict';
(() => {
if (window.__dd) return; window.__dd = 1;
const $ = i => document.getElementById(i), V3 = THREE.Vector3, rnd = Math.random;
if (typeof THREE === 'undefined') { document.body.textContent = 'Не удалось загрузить Three.js (нужен интернет для CDN).'; return; }

/* ---------- data ---------- */
const W = {
 usp:{n:'USP',p:0,d:25,r:.22,m:12,res:48,rl:1.4,rc:.03,sp:.012,au:0,z:0,c:0x8a8a8a,f:600,l:.3},
 mp7:{n:'MP7',p:1500,d:20,r:.07,m:30,res:120,rl:1.8,rc:.015,sp:.03,au:1,z:0,c:0x444444,f:900,l:.5},
 akr:{n:'AKR',p:2500,d:32,r:.1,m:30,res:90,rl:2.2,rc:.03,sp:.02,au:1,z:0,c:0x6b4a2a,f:300,l:.7},
 m4:{n:'M4',p:2500,d:28,r:.085,m:30,res:90,rl:2.1,rc:.022,sp:.017,au:1,z:0,c:0x333a40,f:500,l:.7},
 awm:{n:'AWM',p:4000,d:35,r:1.3,m:5,res:20,rl:3,rc:.08,sp:.002,au:0,z:4,c:0x2e4a2e,f:200,l:1}};
const WK = Object.keys(W);
const DIFF = [{view:30,react:.7,sp:.06,dm:.7,spd:3.4},{view:40,react:.4,sp:.035,dm:.85,spd:4.1},{view:55,react:.2,sp:.02,dm:1,spd:4.8}];
const DEF = {vol:.7,sens:1,size:1,op:.65,gfx:1,diff:1};
const sv = {money:1000,owned:['usp'],eq:'usp',cfg:{...DEF}};
try { const s = JSON.parse(localStorage.getItem('dd_save') || 'null'); if (s) { Object.assign(sv, s); sv.cfg = {...DEF, ...(s.cfg || {})}; } } catch (e) {}
const save = () => { try { localStorage.setItem('dd_save', JSON.stringify(sv)); } catch (e) {} };
const setT = (el, v) => { if (el && el._v !== v) { el._v = v; el.textContent = v; } };

/* ---------- AudioManager ---------- */
class AudioManager {
 constructor() { this.x = null; }
 init() {
  if (!this.x) try { const x = this.x = new (window.AudioContext || window.webkitAudioContext)(); const b = this.nb = x.createBuffer(1, x.sampleRate >> 1, x.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = rnd() * 2 - 1; } catch (e) { this.x = null; }
  if (this.x && this.x.state === 'suspended') this.x.resume();
 }
 tone(f, t, type, v, sl) {
  const x = this.x; if (!x || v <= 0) return; const o = x.createOscillator(), g = x.createGain(), n = x.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(30, f * (sl || .5)), n + t);
  g.gain.setValueAtTime(v * sv.cfg.vol, n); g.gain.exponentialRampToValueAtTime(.001, n + t);
  o.connect(g); g.connect(x.destination); o.start(); o.stop(n + t);
 }
 noise(t, v, fr) {
  const x = this.x; if (!x || v <= 0) return; const s = x.createBufferSource(), g = x.createGain(), f = x.createBiquadFilter(), n = x.currentTime;
  s.buffer = this.nb; f.type = 'bandpass'; f.frequency.value = fr; g.gain.setValueAtTime(v * sv.cfg.vol, n); g.gain.exponentialRampToValueAtTime(.001, n + t);
  s.connect(f); f.connect(g); g.connect(x.destination); s.start(); s.stop(n + t);
 }
 shot(w, v) { this.noise(.14, .6 * v, w.f * 2); this.tone(w.f / 3, .14, 'square', .35 * v, .3); }
 reload() { this.tone(1200, .05, 'square', .2); setTimeout(() => this.tone(800, .06, 'square', .2), 500); }
 hit() { this.tone(900, .06, 'triangle', .4, .6); }
 step() { this.noise(.05, .12, 300); }
 jump() { this.tone(300, .15, 'sine', .25, 1.8); }
 die() { this.tone(200, .5, 'sawtooth', .4, .2); }
 spawn() { this.tone(400, .3, 'sine', .3, 2.5); }
 ui() { this.tone(700, .05, 'triangle', .3, .8); }
}
const audio = new AudioManager();

/* ---------- renderer / scene ---------- */
const cv = $('c'); let R;
try { R = new THREE.WebGLRenderer({canvas:cv, antialias:false, powerPreference:'high-performance'}); } catch (e) { document.body.textContent = 'WebGL недоступен на этом устройстве.'; return; }
R.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe8cfa0); scene.fog = new THREE.Fog(0xe8cfa0, 25, 90);
const cam = new THREE.PerspectiveCamera(75, 1, .05, 120); scene.add(cam);
scene.add(new THREE.HemisphereLight(0xbcd4ff, 0xb89c70, .85));
const dl = new THREE.DirectionalLight(0xfff0d0, .9); dl.position.set(30, 50, 20); scene.add(dl);
dl.shadow.mapSize.set(1024, 1024); Object.assign(dl.shadow.camera, {left:-50, right:50, top:50, bottom:-50, near:1, far:120});
const lobbyLight = new THREE.PointLight(0xffc27a, 1.2, 30); lobbyLight.position.set(3, 4, 303); scene.add(lobbyLight);

function tex(a, b, n, rep) {
 const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, 128, 128);
 g.fillStyle = b; for (let i = 0; i < n; i++) { g.globalAlpha = .12 + rnd() * .15; g.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 14, 2 + rnd() * 10); }
 const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep); return t;
}
const MAT = {};
[['s','#d2b383','#8f7043'],['c','#9a9a94','#5f5f5a'],['w','#8a5a2b','#4c2f14'],['m','#3d5c4a','#1d2f24']].forEach(([k, a, b]) => MAT[k] = new THREE.MeshLambertMaterial({map:tex(a, b, 170)}));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({map:tex('#c9a874', '#9a7c4a', 200, 140)}));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

/* ---------- MapManager + CollisionManager ---------- */
const walls = [], B = [];
function box(x, z, w, h, d, m, y0 = 0) {
 const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MAT[m]); me.position.set(x, y0 + h / 2, z);
 me.castShadow = me.receiveShadow = true; scene.add(me); me.updateMatrixWorld(); walls.push(me);
 B.push({x0:x - w / 2, x1:x + w / 2, z0:z - d / 2, z1:z + d / 2, y0});
}
function col(x, z) {
 const me = new THREE.Mesh(new THREE.CylinderGeometry(.55, .65, 5, 10), MAT.c); me.position.set(x, 2.5, z); me.castShadow = true; scene.add(me); me.updateMatrixWorld(); walls.push(me);
 B.push({x0:x - .55, x1:x + .55, z0:z - .55, z1:z + .55, y0:0});
}
(function buildMap() {
 box(0, -40.5, 82, 6, 1, 's'); box(0, 40.5, 82, 6, 1, 's'); box(-40.5, 0, 1, 6, 82, 's'); box(40.5, 0, 1, 6, 82, 's');
 box(-15, 0, 18, 5, 2, 's'); box(15, 0, 18, 5, 2, 's'); box(0, 0, 12, 1.4, 2.4, 'c', 3.6); // арка-перемычка
 box(0, -15, 2, 4, 12, 'c'); box(0, 15, 2, 4, 12, 'c');
 box(-27, -14, 10, 3, 3, 'm'); box(27, 14, 10, 3, 3, 'm'); box(-28, 16, 3, 3, 10, 'm'); box(28, -16, 3, 3, 10, 'm');
 [[-8,-8],[8,8],[8,-8],[-8,8],[-21,0],[21,0],[-22,24],[22,-24],[-12,-26],[12,26]].forEach(p => box(p[0], p[1], 2, 2, 2, 'w'));
 box(0, 6, 3, 1.5, 3, 'w'); box(0, -6, 3, 1.5, 3, 'w'); box(-32, 0, 3, 2, 6, 'w'); box(32, 0, 3, 2, 6, 'w');
 [[-12,24],[12,24],[-12,-24],[12,-24],[-24,8],[24,-8]].forEach(p => col(p[0], p[1]));
})();
const WP = []; for (let x = -36; x <= 36; x += 6) for (let z = -36; z <= 36; z += 6) if (!B.some(b => b.y0 < 2 && x > b.x0 - 1.2 && x < b.x1 + 1.2 && z > b.z0 - 1.2 && z < b.z1 + 1.2)) WP.push(new V3(x, 0, z));
function push(p, r) {
 for (let i = 0; i < B.length; i++) { const b = B[i]; if (b.y0 > 1.8) continue;
  const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1)); let dx = p.x - cx, dz = p.z - cz, d = dx * dx + dz * dz;
  if (d < r * r) { if (d > 1e-6) { d = Math.sqrt(d); p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else p.x = b.x0 - r; } }
 p.x = Math.max(-39.4, Math.min(39.4, p.x)); p.z = Math.max(-39.4, Math.min(39.4, p.z));
}

/* ---------- characters ---------- */
const MC = {}, mat = c => MC[c] || (MC[c] = new THREE.MeshLambertMaterial({color:c}));
function mkChar(team) {
 const ct = team === 'CT', cu = mat(ct ? 0x24407a : 0xb89c6c), cd = mat(ct ? 0x141d33 : 0x2b2724), sk = mat(0xc79a78), g = new THREE.Group();
 const add = (geo, m, x, y, z, p) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); (p || g).add(o); return o; };
 add(new THREE.BoxGeometry(.46, .58, .26), cu, 0, 1.15, 0); add(new THREE.BoxGeometry(.5, .4, .32), cd, 0, 1.2, 0); add(new THREE.BoxGeometry(.5, .12, .3), cd, 0, .82, 0);
 add(new THREE.SphereGeometry(.13, 12, 10), ct ? sk : cd, 0, 1.62, 0); add(new THREE.CylinderGeometry(.05, .06, .1, 8), sk, 0, 1.46, 0);
 if (ct) { add(new THREE.SphereGeometry(.15, 12, 8, 0, 6.28, 0, 1.7), cd, 0, 1.64, 0); add(new THREE.BoxGeometry(.22, .07, .05), mat(0x66ccff), 0, 1.62, -.12); }
 else add(new THREE.BoxGeometry(.2, .04, .04), sk, 0, 1.63, -.12);
 const limb = (x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); return p; };
 const lL = limb(-.12, .82), lR = limb(.12, .82), aL = limb(-.31, 1.4), aR = limb(.31, 1.4);
 [lL, lR].forEach(p => { add(new THREE.CylinderGeometry(.09, .07, .8, 8), cu, 0, -.4, 0, p); add(new THREE.BoxGeometry(.14, .1, .26), cd, 0, -.78, -.05, p); });
 [aL, aR].forEach(p => { add(new THREE.CylinderGeometry(.06, .05, .6, 8), cu, 0, -.28, 0, p); add(new THREE.SphereGeometry(.06, 8, 6), cd, 0, -.6, 0, p); });
 add(new THREE.BoxGeometry(.07, .6, .1), cd, 0, -.62, 0, aR); aL.rotation.x = 1.1; aR.rotation.x = 1.2;
 return {g, lL, lR, aL, aR};
}
function gunMesh(k) {
 const w = W[k], g = new THREE.Group(), m = mat(w.c), dk = mat(0x15181a);
 const a = new THREE.Mesh(new THREE.BoxGeometry(.06, .09, w.l), m); a.position.z = -w.l / 2; g.add(a);
 const b = new THREE.Mesh(new THREE.BoxGeometry(.03, .03, w.l * .5), dk); b.position.z = -w.l - w.l * .2; g.add(b);
 const h = new THREE.Mesh(new THREE.BoxGeometry(.05, .12, .06), dk); h.position.set(0, -.09, -.08); g.add(h);
 return g;
}

/* ---------- effects pools ---------- */
const tracers = [], sparks = [];
const trMat = new THREE.LineBasicMaterial({color:0xffe9a0}), spMat = new THREE.MeshBasicMaterial({color:0xffd27a}), spGeo = new THREE.BoxGeometry(.1, .1, .1);
for (let i = 0; i < 12; i++) { const g = new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), l = new THREE.Line(g, trMat); l.visible = false; l.frustumCulled = false; l.ttl = 0; scene.add(l); tracers.push(l); }
for (let i = 0; i < 10; i++) { const s = new THREE.Mesh(spGeo, spMat); s.visible = false; s.ttl = 0; scene.add(s); sparks.push(s); }
let ti = 0, si = 0;
function tracer(a, b) { const l = tracers[ti++ % 12], p = l.geometry.attributes.position; p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true; l.visible = true; l.ttl = .06; }
function spark(p) { const s = sparks[si++ % 10]; s.position.copy(p); s.visible = true; s.ttl = .2; }
// viewmodel
const vm = new THREE.Group(); cam.add(vm); vm.position.set(.2, -.2, -.35);
const flash = new THREE.Mesh(new THREE.PlaneGeometry(.18, .18), new THREE.MeshBasicMaterial({color:0xffcc66, transparent:true, opacity:.9, depthWrite:false})); flash.visible = false; vm.add(flash);
let vmGun = null, kick = 0, flashT = 0;
function setVM(k) { if (vmGun) vm.remove(vmGun); vmGun = gunMesh(k); vm.add(vmGun); flash.position.set(0, 0, -W[k].l - .35); }

/* ---------- entities ---------- */
const ents = []; let P = null;
const G = {st:'menu', paused:false, t:180, sc:{CT:0, T:0}, run:false};
const _a = new V3(), _b = new V3(), _d = new V3(), _o = new V3(), rc = new THREE.Raycaster();
class Ent {
 constructor(team, isP, name) {
  this.team = team; this.isP = isP; this.name = name; this.m = mkChar(team); scene.add(this.m.g); this.m.g.visible = !isP;
  this.pos = new V3(); this.vy = 0; this.yaw = 0; this.pitch = 0; this.hp = 100; this.alive = true; this.rt = 0; this.k = 0; this.d = 0;
  this.ph = 0; this.sp = 0; this.fl = 0; this.hurt = 0; this.dtm = 0; this.sc = 1; this.cd = 0; this.wk = 'usp';
  this.th = rnd(); this.tg = null; this.wp = null; this.stuck = 0; this.sd = 1; this.sdt = 1; this.react = 0; this.am = {}; this.rl = 0;
 }
}
function respawn(e) {
 const ct = e.team === 'CT'; e.pos.set((rnd() - .5) * 16, 0, ct ? 34 : -34); e.yaw = ct ? 0 : Math.PI; e.pitch = 0; e.hp = 100; e.alive = true; e.sc = .01; e.vy = 0; e.tg = null; e.wp = null;
 e.m.g.rotation.x = 0; e.hurt = 0;
 if (e.isP) { WK.forEach(k => { if (sv.owned.includes(k)) e.am[k] = {m:W[k].m, r:W[k].res}; }); e.rl = 0; $('rsp').classList.add('hide'); }
 audio.spawn();
}
function pickWp(e, far) {
 let best = null;
 if (far && e.tg) { let bd = -1; for (let i = 0; i < 5; i++) { const w = WP[(rnd() * WP.length) | 0], d = w.distanceTo(e.tg.pos); if (d > bd) { bd = d; best = w; } } }
 else if (rnd() < .5) { const z = e.team === 'CT' ? -26 : 26; let bd = 1e9; for (let i = 0; i < 6; i++) { const w = WP[(rnd() * WP.length) | 0], d = Math.abs(w.z - z); if (d < bd) { bd = d; best = w; } } }
 else best = WP[(rnd() * WP.length) | 0];
 e.wp = best;
}
function los(a, b) {
 _a.set(a.pos.x, a.pos.y + 1.5, a.pos.z); _b.set(b.pos.x - a.pos.x, b.pos.y + 1.2 - a.pos.y - 1.5, b.pos.z - a.pos.z);
 const l = _b.length(); _b.divideScalar(l); rc.set(_a, _b); rc.far = l; return rc.intersectObjects(walls, false).length === 0;
}
function rs(o, d, cx, cy, cz, r) { const ox = cx - o.x, oy = cy - o.y, oz = cz - o.z, t = ox * d.x + oy * d.y + oz * d.z; if (t < 0) return -1; const q = ox * ox + oy * oy + oz * oz - t * t; return q > r * r ? -1 : t - Math.sqrt(r * r - q); }
const PARTS = [[1.62, .2, 3.5, 1], [1.15, .38, 1, 0], [.55, .3, .6, 0]];
function shoot(e, o, dir, w, sp, dm, from) {
 _d.set(dir.x + (rnd() - .5) * sp * 2, dir.y + (rnd() - .5) * sp * 2, dir.z + (rnd() - .5) * sp * 2).normalize();
 rc.set(o, _d); rc.far = 100; const h = rc.intersectObjects(walls, false); let hd = h.length ? h[0].distance : 100, hit = null, mul = 1, head = 0;
 for (let i = 0; i < ents.length; i++) { const t = ents[i]; if (t === e || !t.alive || t.team === e.team) continue;
  for (let j = 0; j < 3; j++) { const p = PARTS[j], d = rs(o, _d, t.pos.x, t.pos.y + p[0], t.pos.z, p[1]); if (d >= 0 && d < hd) { hd = d; hit = t; mul = p[2]; head = p[3]; } } }
 _b.copy(_o.copy(o).addScaledVector(_d, hd)); tracer(from, _b);
 if (hit) { if (e.isP) { hm(head); audio.hit(); } damage(hit, e, w.d * mul * dm, head); } else if (hd < 99) spark(_b);
}
function damage(t, by, amt, head) {
 if (!t.alive) return; t.hp -= amt; t.hurt = .3;
 if (t.isP) { $('dmg').classList.add('on'); setTimeout(() => $('dmg').classList.remove('on'), 60); }
 if (t.hp <= 0) die(t, by, head);
}
function die(e, by, head) {
 e.hp = 0; e.alive = false; e.rt = 3; e.dtm = 0; e.d++; by.k++; if (by.team !== e.team) G.sc[by.team]++;
 const f = $('kf'), r = document.createElement('div'); if (head) r.className = 'hs';
 r.innerHTML = `<b style="color:${by.team === 'CT' ? '#4a86ff' : '#e8a33c'}">${by.name}</b><svg><use href="#i-fire"/></svg><b style="color:${e.team === 'CT' ? '#4a86ff' : '#e8a33c'}">${e.name}</b>`;
 f.appendChild(r); if (f.children.length > 5) f.removeChild(f.firstChild); setTimeout(() => r.remove(), 4500);
 if (e.isP) $('rsp').classList.remove('hide'); audio.die();
}
let hmT = 0; function hm(head) { const h = $('hm'); h.className = 'on' + (head ? ' hs' : ''); clearTimeout(hmT); hmT = setTimeout(() => h.className = '', 120); }

/* ---------- Bot AI ---------- */
function botAI(b, dt) {
 const df = DIFF[sv.cfg.diff];
 b.th -= dt;
 if (b.th <= 0) {
  b.th = .2 + rnd() * .15; let best = null, bd = 1e9;
  for (const e of ents) { if (e.team === b.team || !e.alive) continue; const d = e.pos.distanceTo(b.pos); if (d < bd && d < df.view && los(b, e)) { best = e; bd = d; } }
  if (best !== b.tg) { b.tg = best; b.react = df.react; }
  if (b.tg && b.hp < 35) { pickWp(b, true); b.cover = true; } else if (!b.tg && (!b.wp || b.pos.distanceTo(b.wp) < 2.5 || b.stuck > 1)) { pickWp(b); b.stuck = 0; b.cover = false; }
 }
 let vx = 0, vz = 0; const sp = df.spd, tg = b.tg && b.tg.alive ? b.tg : null;
 if (tg) {
  const dx = tg.pos.x - b.pos.x, dz = tg.pos.z - b.pos.z, dist = Math.hypot(dx, dz), want = Math.atan2(-dx, -dz);
  let df2 = want - b.yaw; df2 = Math.atan2(Math.sin(df2), Math.cos(df2)); b.yaw += df2 * Math.min(1, dt * 9);
  b.sdt -= dt; if (b.sdt <= 0) { b.sd = -b.sd; b.sdt = .6 + rnd() * 1.1; }
  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw); let adv = dist > 18 ? .7 : dist < 8 ? -.6 : 0;
  if (b.cover && b.wp) { const wx = b.wp.x - b.pos.x, wz = b.wp.z - b.pos.z, l = Math.hypot(wx, wz) || 1; vx = wx / l * sp; vz = wz / l * sp; }
  else { vx = (rx * b.sd * .6 + fx * adv) * sp; vz = (rz * b.sd * .6 + fz * adv) * sp; }
  b.react -= dt; b.cd -= dt; const w = W[b.wk];
  if (b.react <= 0 && b.cd <= 0 && Math.abs(df2) < .2 && los(b, tg)) {
   b.cd = w.r * (w.au ? 1.6 : 1.5) + rnd() * .15; b.fl = .08; _o.set(b.pos.x, b.pos.y + 1.5, b.pos.z); _d.set(tg.pos.x - b.pos.x, tg.pos.y + 1.2 - b.pos.y - 1.5, tg.pos.z - b.pos.z).normalize();
   _a.set(b.pos.x + fx * .6, b.pos.y + 1.25, b.pos.z + fz * .6); const o = _o.clone(), dir = _d.clone();
   shoot(b, o, dir, w, w.sp + df.sp * (1 + dist / 40), df.dm, _a);
   const v = Math.max(0, 1 - P.pos.distanceTo(b.pos) / 45) * .7; audio.shot(w, v);
  }
 } else if (b.wp) {
  const wx = b.wp.x - b.pos.x, wz = b.wp.z - b.pos.z, l = Math.hypot(wx, wz) || 1; vx = wx / l * sp * .85; vz = wz / l * sp * .85;
  let df2 = Math.atan2(-wx, -wz) - b.yaw; df2 = Math.atan2(Math.sin(df2), Math.cos(df2)); b.yaw += df2 * Math.min(1, dt * 7);
 }
 const ox = b.pos.x, oz = b.pos.z; b.pos.x += vx * dt; b.pos.z += vz * dt; push(b.pos, .4);
 b.sp = Math.hypot(b.pos.x - ox, b.pos.z - oz) / dt; if ((vx || vz) && b.sp < sp * .25) b.stuck += dt; else b.stuck = Math.max(0, b.stuck - dt);
 if (b.stuck > .6 && tg) { b.sd = -b.sd; b.stuck = 0; }
}

/* ---------- Input / MobileControls ---------- */
const IN = {mx:0, mz:0, fire:false, fnew:false, aim:false, jump:false, dx:0, dy:0, rel:false, swap:false}, KEY = {};
function bindControls() {
 const joy = $('joy'), knob = $('knob'); let jid = null, jx = 0, jy = 0;
 const jm = e => { const r = joy.clientWidth / 2; let dx = e.clientX - jx, dy = e.clientY - jy; const l = Math.hypot(dx, dy); if (l > r) { dx *= r / l; dy *= r / l; } IN.mx = dx / r; IN.mz = dy / r; knob.style.transform = `translate(${dx}px,${dy}px)`; };
 joy.addEventListener('pointerdown', e => { if (jid !== null) return; jid = e.pointerId; try { joy.setPointerCapture(jid); } catch (x) {} const b = joy.getBoundingClientRect(); jx = b.left + b.width / 2; jy = b.top + b.height / 2; jm(e); e.preventDefault(); });
 joy.addEventListener('pointermove', e => { if (e.pointerId === jid) jm(e); });
 const je = e => { if (e.pointerId === jid) { jid = null; IN.mx = IN.mz = 0; knob.style.transform = ''; } };
 joy.addEventListener('pointerup', je); joy.addEventListener('pointercancel', je);
 const look = $('look'); let lid = null, lx = 0, ly = 0;
 look.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') { if (document.pointerLockElement !== look && look.requestPointerLock) look.requestPointerLock(); else { IN.fire = true; IN.fnew = true; } return; }
  if (lid !== null) return; lid = e.pointerId; try { look.setPointerCapture(lid); } catch (x) {} lx = e.clientX; ly = e.clientY; e.preventDefault();
 });
 look.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { if (document.pointerLockElement === look) { IN.dx += e.movementX; IN.dy += e.movementY; } } else if (e.pointerId === lid) { IN.dx += e.clientX - lx; IN.dy += e.clientY - ly; lx = e.clientX; ly = e.clientY; } });
 const le = e => { if (e.pointerType === 'mouse') IN.fire = false; else if (e.pointerId === lid) lid = null; };
 look.addEventListener('pointerup', le); look.addEventListener('pointercancel', le);
 const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { try { b.setPointerCapture(e.pointerId); } catch (x) {} b.classList.add('on'); on(); e.preventDefault(); }); const u = () => { b.classList.remove('on'); if (off) off(); }; b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); };
 hold('bFire', () => { IN.fire = true; IN.fnew = true; }, () => IN.fire = false);
 hold('bAim', () => IN.aim = !IN.aim); hold('bJump', () => IN.jump = true); hold('bRel', () => IN.rel = true); hold('bSwap', () => IN.swap = true);
 addEventListener('keydown', e => { const k = e.key.toLowerCase(); KEY[k] = 1; if (k === ' ') IN.jump = true; if (k === 'r') IN.rel = true; if (k === 'q') IN.swap = true; });
 addEventListener('keyup', e => KEY[e.key.toLowerCase()] = 0);
 addEventListener('contextmenu', e => { e.preventDefault(); IN.aim = !IN.aim; });
}

/* ---------- player update ---------- */
function startReload(p) { const a = p.am[p.wk]; if (p.rl > 0 || a.m >= W[p.wk].m || a.r <= 0) return; p.rl = W[p.wk].rl; audio.reload(); }
function swapW(p) { const o = sv.owned.filter(k => p.am[k]); if (o.length < 2) return; p.wk = o[(o.indexOf(p.wk) + 1) % o.length]; p.rl = 0; p.cd = .3; IN.aim = false; setVM(p.wk); }
let stepT = 0;
function updP(p, dt) {
 if (p.alive) {
  const w = W[p.wk], a = p.am[p.wk];
  let mx = IN.mx + (KEY.d ? 1 : 0) - (KEY.a ? 1 : 0), mz = IN.mz + (KEY.s ? 1 : 0) - (KEY.w ? 1 : 0); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  const sp = (IN.aim ? 2.4 : l > .85 ? 6 : 4) * Math.min(1, l), s = Math.sin(p.yaw), c = Math.cos(p.yaw), vx = (c * mx + s * mz) * sp, vz = (-s * mx + c * mz) * sp;
  const ox = p.pos.x, oz = p.pos.z; p.pos.x += vx * dt; p.pos.z += vz * dt; push(p.pos, .4); p.sp = Math.hypot(p.pos.x - ox, p.pos.z - oz) / dt;
  if (IN.jump && p.pos.y === 0) { p.vy = 6; audio.jump(); } IN.jump = false;
  p.vy -= 18 * dt; p.pos.y += p.vy * dt; if (p.pos.y <= 0) { p.pos.y = 0; p.vy = 0; }
  stepT -= dt; if (p.sp > 1 && p.pos.y === 0 && stepT <= 0) { stepT = l > .85 ? .3 : .42; audio.step(); }
  const zs = IN.aim ? (w.z ? .25 : .7) : 1; p.yaw -= IN.dx * .0045 * sv.cfg.sens * zs; p.pitch = Math.max(-1.4, Math.min(1.4, p.pitch - IN.dy * .0045 * sv.cfg.sens * zs)); IN.dx = IN.dy = 0;
  if (IN.swap) swapW(p); IN.swap = false; if (IN.rel) startReload(p); IN.rel = false;
  p.cd -= dt;
  if (p.rl > 0) { p.rl -= dt; if (p.rl <= 0) { const n = Math.min(w.m - a.m, a.r); a.m += n; a.r -= n; } }
  cam.rotation.set(p.pitch, p.yaw, 0, 'YXZ'); cam.position.set(p.pos.x, p.pos.y + 1.6, p.pos.z); cam.updateMatrixWorld(true);
  if (IN.fire && p.cd <= 0 && p.rl <= 0 && (w.au || IN.fnew)) {
   if (a.m > 0) {
    a.m--; p.cd = w.r; cam.getWorldDirection(_d); _o.copy(cam.position); const sp2 = w.sp * (w.z && !IN.aim ? 25 : 1) + (p.sp > 1 ? .01 : 0);
    _a.set(0, 0, -W[p.wk].l - .4); vm.localToWorld(_a); shoot(p, _o.clone(), _d.clone(), w, sp2, 1, _a.clone());
    p.pitch += w.rc; p.yaw += (rnd() - .5) * w.rc * .6; kick = .06 + w.rc; flashT = .05; flash.visible = true; audio.shot(w, 1); if (w.z && IN.aim) IN.aim = false;
   } else startReload(p);
  }
  IN.fnew = false;
  const zoom = IN.aim ? (w.z ? w.z : 1.4) : 1, tf = 75 / zoom; if (Math.abs(cam.fov - tf) > .1) { cam.fov += (tf - cam.fov) * Math.min(1, dt * 14); cam.updateProjectionMatrix(); }
  $('scope').classList.toggle('on', !!(w.z && IN.aim)); vm.visible = !(w.z && IN.aim);
  kick = Math.max(0, kick - dt * .6); vm.position.set(IN.aim ? 0 : .2, IN.aim ? -.14 : -.2, -.35 + kick);
  if (flashT > 0) { flashT -= dt; if (flashT <= 0) flash.visible = false; }
 } else { p.dtm += dt; cam.position.set(p.pos.x, Math.max(.3, 1.6 - p.dtm * 2), p.pos.z); cam.rotation.set(p.pitch, p.yaw, Math.min(.8, p.dtm), 'YXZ'); vm.visible = false; $('scope').classList.remove('on'); $('rsp').textContent = 'Возрождение через ' + Math.ceil(p.rt); }
}
function animEnt(e, dt) {
 const m = e.m, g = m.g;
 if (e.alive) {
  e.sc = Math.min(1, e.sc + dt * 2.5); g.scale.setScalar(e.sc); const k = Math.min(1, e.sp / 4); e.ph += dt * (4 + e.sp * 1.4); const s = Math.sin(e.ph) * .9 * k;
  m.lL.rotation.x = s; m.lR.rotation.x = -s; e.fl -= dt; m.aR.rotation.x = 1.2 + (e.fl > 0 ? .25 : 0); e.hurt = Math.max(0, e.hurt - dt);
  g.position.set(e.pos.x, e.pos.y + Math.abs(Math.sin(e.ph)) * .05 * k, e.pos.z); g.rotation.set(e.hurt > 0 ? -.2 : 0, e.yaw, 0);
 } else { e.dtm += dt; g.rotation.set(Math.min(1.5, e.dtm * 4), e.yaw, 0); g.position.set(e.pos.x, .15, e.pos.z); }
}

/* ---------- MatchManager ---------- */
const hud = {sCT:$('sCT'), sT:$('sT'), tm:$('tm'), hp:$('hpv'), wn:$('wn'), am:$('am'), rs:$('rs')};
function startMatch() {
 ents.forEach(e => scene.remove(e.m.g)); ents.length = 0; G.sc.CT = G.sc.T = 0; G.t = 180; G.run = true; G.paused = false; IN.aim = false;
 P = new Ent('CT', true, 'Игрок'); P.wk = sv.eq; ents.push(P);
 const pool = ['mp7', 'akr', 'm4', 'usp', 'akr', 'm4'];
 for (let i = 0; i < 4; i++) { const b = new Ent('CT', false, 'CT-' + (i + 1)); b.wk = pool[(rnd() * pool.length) | 0]; ents.push(b); }
 for (let i = 0; i < 5; i++) { const b = new Ent('T', false, 'T-' + (i + 1)); b.wk = pool[(rnd() * pool.length) | 0]; ents.push(b); }
 ents.forEach(respawn); setVM(P.wk); lobbyVis(false);
 ['menu', 'end'].forEach(i => $(i).classList.add('hide')); $('hud').classList.remove('hide'); G.st = 'play'; scene.fog.far = 90;
}
function endMatch() {
 G.run = false; G.st = 'end'; const w = G.sc.CT > G.sc.T, dr = G.sc.CT === G.sc.T, rew = (w ? 800 : 300) + P.k * 50; sv.money += rew; save();
 const e = $('end'); e.className = 'scr ' + (w ? 'win' : dr ? '' : 'lose'); $('et').textContent = w ? 'ПОБЕДА' : dr ? 'НИЧЬЯ' : 'ПОРАЖЕНИЕ';
 $('es').textContent = `CT ${G.sc.CT} : ${G.sc.T} T · Убийств ${P.k} · Смертей ${P.d} · Награда ${rew}`; $('hud').classList.add('hide'); document.exitPointerLock && document.exitPointerLock(); vm.visible = false;
}
function toMenu() { G.run = false; G.st = 'menu'; G.paused = false; ents.forEach(e => scene.remove(e.m.g)); ents.length = 0; ['hud', 'end', 'set', 'modes', 'shop'].forEach(i => $(i).classList.add('hide')); $('menu').classList.remove('hide'); vm.visible = false; lobbyVis(true); cam.fov = 75; cam.updateProjectionMatrix(); refreshBal(); }

/* ---------- lobby ---------- */
const lobby = new THREE.Group(); lobby.position.set(0, 0, 300); scene.add(lobby);
const plat = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4, .3, 32), mat(0x2a3438)); plat.position.y = -.1; lobby.add(plat);
const sol = mkChar('CT'); lobby.add(sol.g); sol.g.rotation.y = .5; { const gm = gunMesh('m4'); gm.rotation.x = 0; gm.position.set(.31, .8, -.15); sol.g.add(gm); }
const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({color:0xfff0c8, size:.05, transparent:true, opacity:.7}));
{ const a = new Float32Array(90); for (let i = 0; i < 90; i += 3) { a[i] = (rnd() - .5) * 12; a[i + 1] = rnd() * 5; a[i + 2] = (rnd() - .5) * 12; } dust.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); dust.position.set(0, 0, 300); scene.add(dust); }
function lobbyVis(v) { lobby.visible = dust.visible = lobbyLight.visible = v; }

/* ---------- menus / settings / shop ---------- */
let toastT = 0; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.remove('hide'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.add('hide'), 1600); }
function refreshBal() { $('bal').textContent = sv.money + ' кр'; $('bal2').textContent = 'Баланс: ' + sv.money + ' кр'; }
function buildShop() {
 const l = $('shl'); l.innerHTML = '';
 WK.forEach(k => {
  const w = W[k], own = sv.owned.includes(k), d = document.createElement('div'); d.className = 'it';
  d.innerHTML = `<h4>${w.n}</h4><p>Урон ${w.d} · ${Math.round(60 / w.r)} выстр/мин · Магазин ${w.m}</p><button class="btn sm">${own ? (sv.eq === k ? 'Выбрано' : 'Выбрать') : (w.p ? w.p + ' кр' : 'Бесплатно')}</button>`;
  d.querySelector('button').onclick = () => { audio.ui();
   if (!own) { if (sv.money < w.p) return toast('Недостаточно средств'); sv.money -= w.p; sv.owned.push(k); }
   sv.eq = k; save(); refreshBal(); buildShop(); };
  l.appendChild(d);
 });
}
function syncSet() { const c = sv.cfg; $('sVol').value = c.vol; $('sSens').value = c.sens; $('sSize').value = c.size; $('sOp').value = c.op; $('sGfx').value = c.gfx; $('sDiff').value = c.diff; }
function applyCfg() {
 const c = sv.cfg, s = document.documentElement.style; s.setProperty('--bs', c.size); s.setProperty('--bo', c.op);
 R.setPixelRatio(Math.min(devicePixelRatio || 1, [1, 1.25, 1.75][c.gfx])); R.shadowMap.enabled = c.gfx > 0; dl.castShadow = c.gfx > 0; Object.values(MAT).forEach(m => m.needsUpdate = true); resize();
}
function resize() { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
function bindUI() {
 const on = (id, f) => { const e = $(id); if (e) e.addEventListener('click', () => { audio.init(); audio.ui(); f(); }); };
 const hideP = () => ['modes', 'shop'].forEach(i => $(i).classList.add('hide'));
 on('bPlay', () => { hideP(); $('modes').classList.remove('hide'); }); on('bShop', () => { hideP(); buildShop(); refreshBal(); $('shop').classList.remove('hide'); });
 on('bSet', () => { hideP(); syncSet(); $('set').classList.remove('hide'); $('sExit').style.display = 'none'; });
 document.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => { audio.ui(); hideP(); }));
 on('mTdm', () => { hideP(); startMatch(); });
 on('pz', () => { G.paused = true; syncSet(); $('set').classList.remove('hide'); $('sExit').style.display = ''; });
 on('sBack', () => { $('set').classList.add('hide'); G.paused = false; }); on('sExit', toMenu);
 on('sReset', () => { sv.cfg = {...DEF}; save(); syncSet(); applyCfg(); }); on('eBtn', toMenu);
 [['sVol', 'vol'], ['sSens', 'sens'], ['sSize', 'size'], ['sOp', 'op'], ['sGfx', 'gfx'], ['sDiff', 'diff']].forEach(([id, k]) => $(id).addEventListener('input', e => { sv.cfg[k] = parseFloat(e.target.value); save(); applyCfg(); }));
 addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));
 document.addEventListener('visibilitychange', () => { last = performance.now(); });
}

/* ---------- main loop ---------- */
const portrait = matchMedia('(orientation:portrait) and (max-width:900px)'); let last = performance.now(), lt = 0, hudT = 0;
function loop(ts) {
 requestAnimationFrame(loop);
 const minDt = 1000 / (sv.cfg.gfx === 0 ? 30 : 60) - 2; if (ts - last < minDt) return;
 let dt = Math.min(.05, (ts - last) / 1000); last = ts;
 if (document.hidden || portrait.matches) { R.render(scene, cam); return; }
 try {
  if (G.st === 'menu') {
   lt += dt; cam.position.set(Math.sin(lt * .2) * 3.2 + 1, 1.7 + Math.sin(lt * .3) * .2, 300 + Math.cos(lt * .2) * 3.2 + 3); cam.lookAt(0, 1.2, 300); sol.g.position.y = Math.sin(lt * 1.5) * .01; sol.aR.rotation.x = 1.2 + Math.sin(lt * 1.5) * .02;
   const a = dust.geometry.attributes.position; for (let i = 1; i < a.array.length; i += 3) { a.array[i] += dt * .15; if (a.array[i] > 5) a.array[i] = 0; } a.needsUpdate = true;
  } else if (G.st === 'play' && !G.paused) {
   G.t -= dt; if (G.t <= 0) { G.t = 0; endMatch(); }
   for (const e of ents) { if (!e.alive) { e.rt -= dt; if (e.rt <= 0) respawn(e); } else if (!e.isP) botAI(e, dt); }
   updP(P, dt); for (const e of ents) animEnt(e, dt);
   hudT -= dt; if (hudT <= 0) { hudT = .1; const t = Math.ceil(G.t); setT(hud.tm, ((t / 60) | 0) + ':' + String(t % 60).padStart(2, '0')); setT(hud.sCT, G.sc.CT); setT(hud.sT, G.sc.T); setT(hud.hp, Math.max(0, Math.ceil(P.hp))); const a = P.am[P.wk]; if (a) { setT(hud.wn, W[P.wk].n); setT(hud.am, P.rl > 0 ? '...' : a.m); setT(hud.rs, '/' + a.r); } }
  }
  for (const l of tracers) if (l.ttl > 0 && (l.ttl -= dt) <= 0) l.visible = false;
  for (const s of sparks) if (s.ttl > 0 && (s.ttl -= dt) <= 0) s.visible = false;
 } catch (err) { console.error(err); }
 R.render(scene, cam);
}

/* ---------- init ---------- */
try { bindControls(); bindUI(); applyCfg(); refreshBal(); lobbyVis(true); ['pointerdown', 'touchstart'].forEach(ev => addEventListener(ev, () => audio.init(), {once:true, passive:true})); requestAnimationFrame(loop); }
catch (err) { console.error(err); document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;top:8px;left:8px;color:#f66">Ошибка запуска: ' + err.message + '</p>'); }
})();
