import * as THREE from 'three';

const $ = id => document.getElementById(id);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ca9ae);
scene.fog = new THREE.Fog(0x9ca9ae, 35, 100);

const camera = new THREE.PerspectiveCamera(
    75,
    innerWidth / innerHeight,
    0.1,
    150
);

camera.position.set(0, 1.7, 8);

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
});

renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

$('viewport').appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdceaff, 0x79634c, 2));

const sunlight = new THREE.DirectionalLight(0xffe1b5, 3);

sunlight.position.set(-15, 25, 12);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(1024, 1024);
sunlight.shadow.camera.left = -35;
sunlight.shadow.camera.right = 35;
sunlight.shadow.camera.top = 35;
sunlight.shadow.camera.bottom = -35;

scene.add(sunlight);

const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();

const colliders = [];
const bots = [];
const tracers = [];

let active = false;
let health = 100;
let killsCT = 0;
let killsT = 0;
let seconds = 180;
let ammo = 30;
let reloading = false;
let lastShot = 0;
let lastBotShot = 0;
let recoil = 0;
let walkTime = 0;
let isDead = false;
let respawnAt = 0;
let weapon = 'M4';
let scoped = false;
let playerMoney = 2500;

const player = {
    team: 'CT',
    position: new THREE.Vector3(0, 0, 15),
    speed: 5,
    yaw: 0,
    pitch: 0,
    moving: false
};

const weapons = {
    Pistol: {
        damage: 30,
        head: 65,
        rate: 350,
        magazine: 12,
        reserve: 48,
        price: 0,
        name: 'PISTOL'
    },

    MP7: {
        damage: 22,
        head: 48,
        rate: 90,
        magazine: 35,
        reserve: 105,
        price: 700,
        name: 'MP7'
    },

    AKR: {
        damage: 35,
        head: 85,
        rate: 130,
        magazine: 30,
        reserve: 90,
        price: 1800,
        name: 'AKR'
    },

    M4: {
        damage: 30,
        head: 75,
        rate: 110,
        magazine: 30,
        reserve: 90,
        price: 2000,
        name: 'M4'
    },

    AWM: {
        damage: 100,
        head: 150,
        rate: 1000,
        magazine: 5,
        reserve: 20,
        price: 4000,
        name: 'AWM'
    }
};

let reserveAmmo = 90;

let audio;

function sound(frequency, duration, type = 'square', volume = 0.04) {
    try {
        if (!audio) audio = new AudioContext();

        if (audio.state === 'suspended') audio.resume();

        const oscillator = audio.createOscillator();
        const gain = audio.createGain();

        oscillator.type = type;
        oscillator.frequency.value = frequency;

        gain.gain.setValueAtTime(volume, audio.currentTime);
        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audio.currentTime + duration
        );

        oscillator.connect(gain);
        gain.connect(audio.destination);

        oscillator.start();
        oscillator.stop(audio.currentTime + duration);
    } catch (e) {}
}

function texture(type) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;

    const ctx = canvas.getContext('2d');

    if (type === 'sand') {
        ctx.fillStyle = '#bba17d';
        ctx.fillRect(0, 0, 512, 512);

        for (let i = 0; i < 12000; i++) {
            const v = Math.random() * 45;

            ctx.fillStyle = `rgba(${v + 140},${v + 115},${v + 85},0.3)`;

            ctx.fillRect(
                Math.random() * 512,
                Math.random() * 512,
                2 + Math.random() * 5,
                2 + Math.random() * 5
            );
        }

        for (let y = 0; y < 512; y += 65) {
            ctx.strokeStyle = '#806b54';
            ctx.lineWidth = 3;
            ctx.strokeRect(0, y, 512, 65);
        }
    }

    if (type === 'floor') {
        ctx.fillStyle = '#85847b';
        ctx.fillRect(0, 0, 512, 512);

        for (let x = 0; x < 512; x += 128) {
            for (let y = 0; y < 512; y += 128) {
                ctx.strokeStyle = '#565951';
                ctx.lineWidth = 5;
                ctx.strokeRect(x, y, 128, 128);

                ctx.fillStyle = '#99968a';
                ctx.globalAlpha = 0.15;
                ctx.fillRect(x + 5, y + 5, 118, 118);
                ctx.globalAlpha = 1;
            }
        }
    }

    if (type === 'wood') {
        ctx.fillStyle = '#79512f';
        ctx.fillRect(0, 0, 512, 512);

        for (let y = 0; y < 512; y += 95) {
            ctx.fillStyle = '#9a7148';
            ctx.fillRect(0, y, 512, 86);

            ctx.strokeStyle = '#4e3623';
            ctx.lineWidth = 5;
            ctx.strokeRect(0, y, 512, 86);

            for (let i = 0; i < 15; i++) {
                ctx.strokeStyle = '#63432a';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(0, y + Math.random() * 80);
                ctx.lineTo(512, y + Math.random() * 80);
                ctx.stroke();
            }
        }
    }

    if (type === 'metal') {
        ctx.fillStyle = '#485968';
        ctx.fillRect(0, 0, 512, 512);

        for (let x = 0; x < 512; x += 45) {
            ctx.fillStyle = '#607486';
            ctx.fillRect(x, 0, 5, 512);
        }

        ctx.strokeStyle = '#253440';
        ctx.lineWidth = 7;
        ctx.strokeRect(0, 0, 512, 512);
    }

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;

    return map;
}

const materials = {
    sand: new THREE.MeshStandardMaterial({
        map: texture('sand'),
        roughness: 1
    }),

    floor: new THREE.MeshStandardMaterial({
        map: texture('floor'),
        roughness: 1
    }),

    wood: new THREE.MeshStandardMaterial({
        map: texture('wood'),
        roughness: 0.9
    }),

    metal: new THREE.MeshStandardMaterial({
        map: texture('metal'),
        metalness: 0.65,
        roughness: 0.55
    })
};

function box(x, y, z, sx, sy, sz, material, solid = true) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(sx, sy, sz),
        material
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    scene.add(mesh);

    if (solid) colliders.push(mesh);

    return mesh;
}

function buildMap() {
    box(0, -0.35, 0, 42, 0.7, 48, materials.floor, false);

    box(0, 3, -24, 42, 6, 1, materials.sand);
    box(0, 3, 24, 42, 6, 1, materials.sand);
    box(-21, 3, 0, 1, 6, 48, materials.sand);
    box(21, 3, 0, 1, 6, 48, materials.sand);

    box(-12, 2.5, -8, 5, 5, 1, materials.sand);
    box(12, 2.5, 8, 5, 5, 1, materials.sand);

    box(-12, 2.5, 8, 1, 5, 5, materials.sand);
    box(12, 2.5, -8, 1, 5, 5, materials.sand);

    for (let i = -1; i <= 1; i++) {
        box(i * 6, 2.5, -13, 1.2, 5, 1.2, materials.sand);
        box(i * 6, 2.5, 13, 1.2, 5, 1.2, materials.sand);
    }

    const positions = [
        [-6, 0, -5],
        [6, 0, -5],
        [-6, 0, 5],
        [6, 0, 5],
        [-14, 0, 0],
        [14, 0, 0],
        [0, 0, -18],
        [0, 0, 18]
    ];

    positions.forEach((p, i) => {
        const crate = box(
            p[0],
            1,
            p[2],
            2.5,
            2,
            2.5,
            i % 2 ? materials.wood : materials.metal
        );

        crate.userData.obstacle = true;
    });

    for (let i = -1; i <= 1; i++) {
        const arch = box(
            i * 12,
            3.8,
            0,
            3,
            7.6,
            0.8,
            materials.sand
        );

        arch.scale.y = 0.8;
    }

    for (let i = 0; i < 15; i++) {
        const x = Math.random() * 34 - 17;
        const z = Math.random() * 38 - 19;

        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.12, 6, 6),
            new THREE.MeshStandardMaterial({
                color: 0x746d60
            })
        );

        mesh.position.set(x, 0.1, z);
        scene.add(mesh);
    }
}

buildMap();

const lobbyGroup = new THREE.Group();
scene.add(lobbyGroup);

function createCharacter(team) {
    const group = new THREE.Group();

    const blue = team === 'CT';

    const uniform = new THREE.MeshStandardMaterial({
        color: blue ? 0x263c54 : 0x85704e,
        roughness: 0.85
    });

    const armor = new THREE.MeshStandardMaterial({
        color: blue ? 0x182c40 : 0x4a4435,
        roughness: 0.8
    });

    const skin = new THREE.MeshStandardMaterial({
        color: 0xb98d70
    });

    const helmet = new THREE.MeshStandardMaterial({
        color: blue ? 0x26394d : 0x554b39,
        roughness: 0.65
    });

    const visor = new THREE.MeshStandardMaterial({
        color: 0x152c42,
        metalness: 0.6,
        roughness: 0.2
    });

    function part(geometry, material, x, y, z) {
        const m = new THREE.Mesh(geometry, material);
        m.position.set(x, y, z);
        m.castShadow = true;
        group.add(m);
        return m;
    }

    part(
        new THREE.CapsuleGeometry(0.34, 0.65, 5, 10),
        uniform,
        0, 1.15, 0
    );

    part(
        new THREE.BoxGeometry(0.53, 0.55, 0.24),
        armor,
        0, 1.25, -0.05
    );

    part(
        new THREE.SphereGeometry(0.27, 16, 16),
        skin,
        0, 1.95, 0
    );

    part(
        new THREE.SphereGeometry(0.29, 16, 16),
        helmet,
        0, 2.08, 0
    );

    part(
        new THREE.BoxGeometry(0.43, 0.13, 0.42),
        visor,
        0, 1.98, -0.17
    );

    const leftArm = part(
        new THREE.CapsuleGeometry(0.12, 0.55, 4, 8),
        uniform,
        -0.46, 1.35, -0.1
    );

    const rightArm = part(
        new THREE.CapsuleGeometry(0.12, 0.55, 4, 8),
        uniform,
        0.46, 1.35, -0.1
    );

    const leftLeg = part(
        new THREE.CapsuleGeometry(0.15, 0.65, 4, 8),
        armor,
        -0.19, 0.45, 0
    );

    const rightLeg = part(
        new THREE.CapsuleGeometry(0.15, 0.65, 4, 8),
        armor,
        0.19, 0.45, 0
    );

    const weaponMesh = new THREE.Group();

    const gunMat = new THREE.MeshStandardMaterial({
        color: 0x242a30,
        metalness: 0.75,
        roughness: 0.35
    });

    const gunBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.15, 0.75),
        gunMat
    );

    weaponMesh.add(gunBody);

    const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.6, 10),
        gunMat
    );

    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.55;

    weaponMesh.add(barrel);

    weaponMesh.position.set(0.15, 1.38, -0.4);

    group.add(weaponMesh);

    group.userData = {
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        weaponMesh
    };

    return group;
}

function createWeapon() {
    const group = new THREE.Group();

    const metal = new THREE.MeshStandardMaterial({
        color: 0x242a30,
        metalness: 0.85,
        roughness: 0.25
    });

    const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.19, 0.65),
        metal
    );

    group.add(body);

    const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.55, 12),
        metal
    );

    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.53;

    group.add(barrel);

    const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.28, 0.14),
        metal
    );

    grip.position.set(0, -0.19, 0.12);
    grip.rotation.x = -0.2;

    group.add(grip);

    const sight = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.08, 0.17),
        metal
    );

    sight.position.y = 0.13;
    group.add(sight);

    group.position.set(0.32, -0.29, -0.65);

    camera.add(group);

    return group;
}

camera.add(lobbyGroup);

const playerWeapon = createWeapon();

function spawnBot(team, index) {
    const character = createCharacter(team);

    const x = team === 'CT'
        ? -5 + Math.random() * 10
        : -5 + Math.random() * 10;

    const z = team === 'CT'
        ? 12 + Math.random() * 5
        : -12 - Math.random() * 5;

    character.position.set(x, 0, z);

    scene.add(character);

    bots.push({
        mesh: character,
        team,
        hp: 100,
        alive: true,
        speed: 2.2 + Math.random() * 0.8,
        target: new THREE.Vector3(
            Math.random() * 24 - 12,
            0,
            Math.random() * 30 - 15
        ),
        cooldown: Math.random() * 1000,
        strafe: Math.random() > 0.5 ? 1 : -1,
        phase: Math.random() * 6,
        id: team + index
    });
}

function startMatch() {
    bots.forEach(b => scene.remove(b.mesh));
    bots.length = 0;

    for (let i = 0; i < 4; i++) {
        spawnBot('CT', i);
    }

    for (let i = 0; i < 5; i++) {
        spawnBot('T', i);
    }

    player.position.set(0, 0, 17);
    player.yaw = 0;
    player.pitch = 0;

    camera.position.set(0, 1.65, 17);
    camera.rotation.set(0, 0, 0);

    health = 100;
    ammo = weapons[weapon].magazine;
    reserveAmmo = weapons[weapon].reserve;

    killsCT = 0;
    killsT = 0;
    seconds = 180;
    isDead = false;

    $('ctScore').textContent = 0;
    $('tScore').textContent = 0;

    $('hp').textContent = 100;
    $('hpBar').style.width = '100%';

    updateAmmo();

    $('deathScreen').classList.add('hidden');
    $('shop').classList.add('hidden');

    $('modeMenu').classList.add('hidden');
    $('lobby').classList.add('hidden');
    $('gameScreen').classList.remove('hidden');

    active = true;

    $('shop').classList.remove('hidden');
}

function updateAmmo() {
    $('ammo').textContent = ammo;
    $('weaponName').textContent = weapons[weapon].name;
}

function updateHealth() {
    $('hp').textContent = Math.max(0, health);
    $('hpBar').style.width = Math.max(0, health) + '%';
}

function showKill(name, team) {
    const item = document.createElement('div');

    item.className = 'kill';
    item.textContent = '⚔ ' + name + '  →  ' + team;

    $('killFeed').prepend(item);

    setTimeout(() => item.remove(), 3500);
}

function createTracer(start, end, color = 0xffd27c) {
    const geometry = new THREE.BufferGeometry().setFromPoints([
        start.clone(),
        end.clone()
    ]);

    const material = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85
    });

    const line = new THREE.Line(geometry, material);

    scene.add(line);

    tracers.push({
        line,
        time: 0.07
    });
}

function hitEffect() {
    $('hitmarker').classList.add('show');

    setTimeout(() => {
        $('hitmarker').classList.remove('show');
    }, 130);
}

function obstaclesBetween(start, end, target) {
    const direction = end.clone().sub(start).normalize();
    const distance = start.distanceTo(end);

    raycaster.set(start, direction);
    raycaster.far = distance;

    const hits = raycaster.intersectObjects(colliders, false);

    return hits.length > 0 && hits[0].distance < distance - 0.5;
}

function getBotHit(start, end, target) {
    const direction = end.clone().sub(start).normalize();

    raycaster.set(start, direction);
    raycaster.far = start.distanceTo(end) + 1;

    const objects = bots
        .filter(b => b.alive && b !== target)
        .map(b => b.mesh);

    const hits = raycaster.intersectObjects(objects, true);

    if (hits.length) {
        let object = hits[0].object;

        while (object.parent && !object.userData.bot) {
            object = object.parent;

            if (object === scene) break;
        }
    }
}

function shoot() {
    if (!active || isDead || reloading || ammo <= 0) return;

    const now = performance.now();

    const data = weapons[weapon];

    if (now - lastShot < data.rate) return;

    lastShot = now;
    ammo--;

    updateAmmo();

    sound(105, 0.08, 'sawtooth', 0.035);
    recoil = Math.min(recoil + 0.035, 0.18);

    const origin = camera.position.clone();
    const direction = new THREE.Vector3();

    camera.getWorldDirection(direction);

    raycaster.set(origin, direction);
    raycaster.far = 100;

    const targets = [];

    bots.forEach(bot => {
        if (!bot.alive || bot.team === 'CT') return;

        bot.mesh.traverse(obj => {
            if (obj.isMesh) targets.push({
                mesh: obj,
                bot
            });
        });
    });

    const hit = raycaster.intersectObjects(
        colliders.concat(targets.map(t => t.mesh)),
        false
    );

    if (hit.length) {
        const result = hit[0];

        const target = targets.find(t => t.mesh === result.object);

        createTracer(
            origin,
            result.point,
            0xffd27c
        );

        if (target) {
            const isHead = result.point.y > target.bot.mesh.position.y + 1.75;

            target.bot.hp -= isHead ? data.head : data.damage;

            hitEffect();

            sound(700, 0.05, 'sine', 0.025);

            if (target.bot.hp <= 0) {
                target.bot.alive = false;

                scene.remove(target.bot.mesh);

                killsCT++;
                playerMoney += 150;

                $('ctScore').textContent = killsCT;

                showKill('YOU', 'ENEMY');
                sound(250, 0.12, 'triangle');
            }
        }
    }

    if (ammo <= 0) reload();
}

function reload() {
    if (reloading || ammo === weapons[weapon].magazine || reserveAmmo <= 0) return;

    reloading = true;

    sound(220, 0.15, 'triangle', 0.04);

    setTimeout(() => {
        if (!active || isDead) {
            reloading = false;
            return;
        }

        const needed = weapons[weapon].magazine - ammo;
        const amount = Math.min(needed, reserveAmmo);

        ammo += amount;
        reserveAmmo -= amount;

        reloading = false;

        updateAmmo();

        sound(330, 0.08, 'triangle');
    }, 1500);
}

function damagePlayer(amount) {
    if (isDead) return;

    health -= amount;

    updateHealth();

    if (health <= 0) {
        die();
    }
}

function die() {
    isDead = true;

    respawnAt = performance.now() + 3000;

    $('deathScreen').classList.remove('hidden');

    let remaining = 3;

    $('respawnTimer').textContent = remaining;

    const interval = setInterval(() => {
        remaining--;

        $('respawnTimer').textContent = Math.max(0, remaining);

        if (remaining <= 0 || !active) {
            clearInterval(interval);

            if (!active) return;

            respawn();
        }
    }, 1000);
}

function respawn() {
    health = 100;

    player.position.set(
        Math.random() * 5 - 2.5,
        0,
        17
    );

    camera.position.set(
        player.position.x,
        1.65,
        player.position.z
    );

    isDead = false;

    ammo = weapons[weapon].magazine;

    updateAmmo();
    updateHealth();

    $('deathScreen').classList.add('hidden');
}

function moveBots(dt) {
    bots.forEach(bot => {
        if (!bot.alive) return;

        const enemies = bots.filter(b =>
            b.alive && b.team !== bot.team
        );

        const playerIsEnemy = bot.team === 'T';

        let targetPosition = null;

        let closest = Infinity;

        enemies.forEach(enemy => {
            const d = bot.mesh.position.distanceTo(enemy.mesh.position);

            if (d < closest) {
                closest = d;
                targetPosition = enemy.mesh.position;
            }
        });

        if (playerIsEnemy && !isDead) {
            const d = bot.mesh.position.distanceTo(player.position);

            if (d < closest) {
                closest = d;
                targetPosition = player.position;
            }
        }

        if (targetPosition && closest < 22) {
            const start = bot.mesh.position.clone();
            start.y += 1.65;

            const end = targetPosition.clone();
            end.y += 1.65;

            const blocked = obstaclesBetween(start, end);

            const direction = targetPosition.clone()
                .sub(bot.mesh.position);

            direction.y = 0;

            if (direction.length() > 0) {
                bot.mesh.rotation.y = Math.atan2(
                    direction.x,
                    direction.z
                );
            }

            if (!blocked && closest < 17) {
                const now = performance.now();

                if (now - bot.cooldown > 650 + Math.random() * 400) {
                    bot.cooldown = now;

                    const spread = new THREE.Vector3(
                        (Math.random() - 0.5) * 0.7,
                        (Math.random() - 0.5) * 0.4,
                        (Math.random() - 0.5) * 0.7
                    );

                    const target = targetPosition.clone().add(spread);

                    createTracer(start, target, 0xff8068);

                    sound(85, 0.04, 'square', 0.008);

                    if (playerIsEnemy && !isDead && closest < 15) {
                        damagePlayer(Math.random() * 5 + 3);
                    }

                    const ally = enemies.find(e =>
                        e.team === 'CT' &&
                        e.alive &&
                        e.mesh.position.distanceTo(targetPosition) < 1
                    );

                    if (ally) {
                        ally.hp -= 0;
                    }
                }
            }

            const move = direction.normalize();

            if (closest > 8) {
                bot.mesh.position.addScaledVector(
                    move,
                    bot.speed * dt
                );
            } else {
                const side = new THREE.Vector3(
                    move.z,
                    0,
                    -move.x
                );

                bot.mesh.position.addScaledVector(
                    side,
                    bot.strafe * bot.speed * 0.7 * dt
                );

                if (Math.random() < 0.01) {
                    bot.strafe *= -1;
                }
            }

        } else {
            const distance = bot.mesh.position.distanceTo(bot.target);

            if (distance < 2) {
                bot.target.set(
                    Math.random() * 28 - 14,
                    0,
                    Math.random() * 34 - 17
                );
            }

            const direction = bot.target.clone()
                .sub(bot.mesh.position)
                .normalize();

            bot.mesh.position.addScaledVector(
                direction,
                bot.speed * dt
            );

            bot.mesh.rotation.y = Math.atan2(
                direction.x,
                direction.z
            );
        }

        const animation = bot.mesh.userData;

        bot.phase += dt * 7;

        const swing = Math.sin(bot.phase) * 0.4;

        animation.leftLeg.rotation.x = swing;
        animation.rightLeg.rotation.x = -swing;

        animation.leftArm.rotation.x = -swing * 0.5;
        animation.rightArm.rotation.x = swing * 0.5;
    });
}

const keys = {};

addEventListener('keydown', e => {
    keys[e.code] = true;

    if (e.code === 'Space') {
        jump();
    }

    if (e.code === 'KeyR') reload();

    if (e.code === 'KeyB') openShop();

    if (e.code === 'KeyF') scoped = !scoped;
});

addEventListener('keyup', e => {
    keys[e.code] = false;
});

let joystick = {
    x: 0,
    y: 0,
    active: false,
    id: null
};

const joy = $('joystick');
const stick = $('stick');

joy.addEventListener('pointerdown', e => {
    joystick.active = true;
    joystick.id = e.pointerId;
    joy.setPointerCapture(e.pointerId);
    updateJoystick(e);
});

joy.addEventListener('pointermove', e => {
    if (!joystick.active || e.pointerId !== joystick.id) return;
    updateJoystick(e);
});

function updateJoystick(e) {
    const rect = joy.getBoundingClientRect();

    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;

    const length = Math.sqrt(x * x + y * y);
    const max = 38;

    const scale = length > max ? max / length : 1;

    joystick.x = x * scale / max;
    joystick.y = y * scale / max;

    stick.style.left = 32 + x * scale + 'px';
    stick.style.top = 32 + y * scale + 'px';
}

function stopJoystick(e) {
    if (e.pointerId !== joystick.id) return;

    joystick.active = false;
    joystick.id = null;

    joystick.x = 0;
    joystick.y = 0;

    stick.style.left = '32px';
    stick.style.top = '32px';
}

joy.addEventListener('pointerup', stopJoystick);
joy.addEventListener('pointercancel', stopJoystick);

let lookPointer = null;
let lastLookX = 0;
let lastLookY = 0;

renderer.domElement.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') {
        lookPointer = e.pointerId;
        lastLookX = e.clientX;
        lastLookY = e.clientY;
    } else {
        lookPointer = e.pointerId;
        lastLookX = e.clientX;
        lastLookY = e.clientY;
    }
});

renderer.domElement.addEventListener('pointermove', e => {
    if (lookPointer !== e.pointerId || !active || isDead) return;

    const dx = e.clientX - lastLookX;
    const dy = e.clientY - lastLookY;

    lastLookX = e.clientX;
    lastLookY = e.clientY;

    player.yaw -= dx * 0.005;
    player.pitch -= dy * 0.004;

    player.pitch = THREE.MathUtils.clamp(
        player.pitch,
        -1.3,
        1.3
    );
});

function stopLook(e) {
    if (lookPointer === e.pointerId) lookPointer = null;
}

renderer.domElement.addEventListener('pointerup', stopLook);
renderer.domElement.addEventListener('pointercancel', stopLook);

$('fire').addEventListener('pointerdown', e => {
    e.preventDefault();
    shoot();
});

$('fire').addEventListener('pointermove', () => {});

$('reload').addEventListener('pointerdown', reload);

$('scope').addEventListener('pointerdown', () => {
    scoped = !scoped;
});

$('jump').addEventListener('pointerdown', jump);

let jumpHeight = 0;
let verticalVelocity = 0;

function jump() {
    if (!active || isDead || jumpHeight > 0) return;

    verticalVelocity = 5;
    sound(180, 0.1, 'sine');
}

function openShop() {
    if (!active || isDead) return;

    $('shop').classList.remove('hidden');
}

$('shopButton').addEventListener('pointerdown', openShop);

$('closeShop').addEventListener('click', () => {
    $('shop').classList.add('hidden');
});

function buildShop() {
    const list = $('weaponList');

    list.innerHTML = '';

    Object.entries(weapons).forEach(([id, data]) => {
        const card = document.createElement('div');

        card.className = 'weapon-card';

        card.innerHTML = `
            <div>
                <b>${data.name}</b>
                <small>Урон: ${data.damage} · Магазин: ${data.magazine}</small>
                <small>Цена: ${data.price} 🪙</small>
            </div>
            <button>ВЫБРАТЬ</button>
        `;

        card.querySelector('button').addEventListener('click', () => {
            if (playerMoney < data.price) {
                card.querySelector('button').textContent = 'НЕТ СРЕДСТВ';
                return;
            }

            playerMoney -= data.price;

            weapon = id;
            ammo = data.magazine;
            reserveAmmo = data.reserve;

            updateAmmo();

            $('shop').classList.add('hidden');
        });

        list.appendChild(card);
    });
}

buildShop();

$('playButton').addEventListener('click', () => {
    $('lobby').classList.add('hidden');
    $('modeMenu').classList.remove('hidden');
});

$('backButton').addEventListener('click', () => {
    $('modeMenu').classList.add('hidden');
    $('lobby').classList.remove('hidden');
});

$('teamMode').addEventListener('click', startMatch);

$('exitGame').addEventListener('click', () => {
    active = false;

    $('gameScreen').classList.add('hidden');
    $('modeMenu').classList.remove('hidden');

    bots.forEach(bot => scene.remove(bot.mesh));
    bots.length = 0;
});

function updatePlayer(dt) {
    if (!active || isDead) return;

    const forward = new THREE.Vector3(
        -Math.sin(player.yaw),
        0,
        -Math.cos(player.yaw)
    );

    const right = new THREE.Vector3(
        Math.cos(player.yaw),
        0,
        -Math.sin(player.yaw)
    );

    const movement = new THREE.Vector3();

    if (keys.KeyW) movement.add(forward);
    if (keys.KeyS) movement.sub(forward);
    if (keys.KeyD) movement.add(right);
    if (keys.KeyA) movement.sub(right);

    movement.addScaledVector(forward, -joystick.y);
    movement.addScaledVector(right, joystick.x);

    player.moving = movement.length() > 0.1;

    if (player.moving) {
        movement.normalize();

        const next = player.position.clone().addScaledVector(
            movement,
            player.speed * dt
        );

        const blocked = colliders.some(c => {
            const dx = Math.max(
                0,
                Math.abs(next.x - c.position.x) - c.geometry.parameters.width / 2
            );

            return dx < 0.65 &&
                Math.abs(next.z - c.position.z) < 1;
        });

        if (!blocked) {
            player.position.copy(next);
        }

        walkTime += dt * 9;

        sound(65, 0.025, 'sine', 0.001);
    }

    if (keys.ArrowLeft) player.yaw += dt * 2;
    if (keys.ArrowRight) player.yaw -= dt * 2;

    if (keys.ArrowUp) player.pitch += dt;
    if (keys.ArrowDown) player.pitch -= dt;

    player.pitch = THREE.MathUtils.clamp(
        player.pitch,
        -1.3,
        1.3
    );

    if (verticalVelocity !== 0 || jumpHeight > 0) {
        jumpHeight += verticalVelocity * dt;

        verticalVelocity -= 12 * dt;

        if (jumpHeight <= 0) {
            jumpHeight = 0;
            verticalVelocity = 0;
        }
    }

    const bob = player.moving
        ? Math.sin(walkTime) * 0.035
        : 0;

    camera.position.set(
        player.position.x,
        1.65 + jumpHeight + bob,
        player.position.z
    );

    camera.rotation.order = 'YXZ';

    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch + recoil;

    recoil = THREE.MathUtils.lerp(recoil, 0, dt * 7);

    const targetFov = scoped ? 28 : 75;

    camera.fov = THREE.MathUtils.lerp(
        camera.fov,
        targetFov,
        dt * 8
    );

    camera.updateProjectionMatrix();

    playerWeapon.position.y = -0.29 + bob * 2;
}

function updateTimer(dt) {
    if (!active || isDead) return;

    seconds -= dt;

    if (seconds < 0) seconds = 0;

    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);

    $('timer').textContent =
        String(minutes).padStart(2, '0') +
        ':' +
        String(remaining).padStart(2, '0');

    if (seconds <= 0 || killsCT >= 50 || killsT >= 50) {
        active = false;

        setTimeout(() => {
            alert(
                'МАТЧ ЗАВЕРШЕН\nCT: ' +
                killsCT +
                '\nT: ' +
                killsT
            );

            $('gameScreen').classList.add('hidden');
            $('modeMenu').classList.remove('hidden');
        }, 100);
    }
}

function updateTracers(dt) {
    for (let i = tracers.length - 1; i >= 0; i--) {
        const tracer = tracers[i];

        tracer.time -= dt;

        if (tracer.time <= 0) {
            scene.remove(tracer.line);
            tracer.line.geometry.dispose();
            tracer.line.material.dispose();

            tracers.splice(i, 1);
        }
    }
}

function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.04);

    if (!active) {
        lobbyGroup.rotation.y += dt * 0.15;
    }

    updatePlayer(dt);
    moveBots(dt);
    updateTimer(dt);
    updateTracers(dt);

    renderer.render(scene, camera);
}

function createLobbyBackground() {
    const soldier = createCharacter('CT');

    soldier.scale.setScalar(1.65);
    soldier.position.set(0, -1.5, -3);
    soldier.rotation.y = Math.PI;

    lobbyGroup.add(soldier);

    const platform = new THREE.Mesh(
        new THREE.CylinderGeometry(3, 3.3, 0.3, 48),
        new THREE.MeshStandardMaterial({
            color: 0x303a43,
            metalness: 0.5,
            roughness: 0.6
        })
    );

    platform.position.set(0, -1.7, -3);
    lobbyGroup.add(platform);

    const light = new THREE.PointLight(0xd39b51, 30, 15);
    light.position.set(0, 4, -3);

    lobbyGroup.add(light);
}

createLobbyBackground();

function resize() {
    const width = innerWidth;
    const height = innerHeight;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
}

addEventListener('resize', resize);

document.addEventListener('visibilitychange', () => {
    if (document.hidden && audio && audio.state === 'running') {
        audio.suspend();
    }
});

animate();