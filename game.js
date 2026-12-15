import * as THREE from 'three';

const $ = id => document.getElementById(id);

const scene = new THREE.Scene();

scene.background = new THREE.Color(0xaabac5);
scene.fog = new THREE.Fog(0xc5d1d8, 35, 85);

const camera = new THREE.PerspectiveCamera(
    75,
    innerWidth / innerHeight,
    0.1,
    120
);

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

$('viewport').appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdceeff, 0x68717a, 2));

const sunlight = new THREE.DirectionalLight(0xfff4df, 2.7);

sunlight.position.set(-15, 25, 10);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);

sunlight.shadow.camera.left = -30;
sunlight.shadow.camera.right = 30;
sunlight.shadow.camera.top = 30;
sunlight.shadow.camera.bottom = -30;

scene.add(sunlight);

const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();

const colliders = [];
const bots = [];
const tracers = [];
const particles = [];

let active = false;
let hp = 100;
let armor = 100;
let ctScore = 0;
let tScore = 0;
let timeLeft = 180;

let weapon = 'M4';
let ammo = 30;
let reserve = 90;
let money = 2500;

let reloading = false;
let reloadEnd = 0;
let lastShot = 0;
let recoil = 0;
let walkTime = 0;
let isDead = false;
let spawnUntil = 0;
let jumpHeight = 0;
let jumpVelocity = 0;
let crouching = false;
let scoped = false;

const player = {
    position: new THREE.Vector3(0, 0, 18),
    radius: 0.38,
    height: 1.8,
    speed: 5,
    yaw: Math.PI,
    pitch: 0
};

const weapons = {
    Pistol: {
        damage: 30,
        head: 70,
        rate: 350,
        mag: 12,
        reserve: 48,
        price: 0
    },

    MP7: {
        damage: 22,
        head: 50,
        rate: 95,
        mag: 35,
        reserve: 105,
        price: 700
    },

    AKR: {
        damage: 35,
        head: 85,
        rate: 135,
        mag: 30,
        reserve: 90,
        price: 1800
    },

    M4: {
        damage: 30,
        head: 75,
        rate: 110,
        mag: 30,
        reserve: 90,
        price: 2000
    },

    AWM: {
        damage: 100,
        head: 150,
        rate: 1000,
        mag: 5,
        reserve: 20,
        price: 4000
    }
};

let audio = null;

function initAudio() {
    if (!audio) {
        audio = new AudioContext();
    }

    if (audio.state === 'suspended') {
        audio.resume();
    }
}

function soundShot() {
    if (!audio) return;

    const now = audio.currentTime;

    const oscillator = audio.createOscillator();
    const low = audio.createBiquadFilter();
    const gain = audio.createGain();

    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(100, now);
    oscillator.frequency.exponentialRampToValueAtTime(35, now + 0.13);

    low.type = 'lowpass';
    low.frequency.value = 450;

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    oscillator.connect(low);
    low.connect(gain);
    gain.connect(audio.destination);

    oscillator.start(now);
    oscillator.stop(now + 0.16);

    const noise = audio.createBufferSource();
    const buffer = audio.createBuffer(1, 4096, audio.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
    }

    noise.buffer = buffer;

    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 800;

    const envelope = audio.createGain();

    envelope.gain.setValueAtTime(0.12, now);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    noise.connect(filter);
    filter.connect(envelope);
    envelope.connect(audio.destination);

    noise.start();
    noise.stop(now + 0.09);
}

function soundHit() {
    if (!audio) return;

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.value = 1050;

    gain.gain.setValueAtTime(0.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(
        0.001,
        audio.currentTime + 0.12
    );

    oscillator.connect(gain);
    gain.connect(audio.destination);

    oscillator.start();
    oscillator.stop(audio.currentTime + 0.13);
}

function soundReload() {
    if (!audio) return;

    [180, 280, 420].forEach((frequency, i) => {
        setTimeout(() => {
            const oscillator = audio.createOscillator();
            const gain = audio.createGain();

            oscillator.type = 'triangle';
            oscillator.frequency.value = frequency;

            gain.gain.setValueAtTime(0.035, audio.currentTime);
            gain.gain.exponentialRampToValueAtTime(
                0.001,
                audio.currentTime + 0.06
            );

            oscillator.connect(gain);
            gain.connect(audio.destination);

            oscillator.start();
            oscillator.stop(audio.currentTime + 0.07);
        }, i * 350);
    });
}

function makeTexture(type) {
    const canvas = document.createElement('canvas');

    canvas.width = 512;
    canvas.height = 512;

    const ctx = canvas.getContext('2d');

    if (type === 'snow') {
        ctx.fillStyle = '#e4edf2';
        ctx.fillRect(0, 0, 512, 512);

        for (let i = 0; i < 18000; i++) {
            const shade = Math.floor(Math.random() * 45);

            ctx.fillStyle =
                `rgba(${210 + shade},${220 + shade},${230 + shade},0.4)`;

            const size = Math.random() * 3;

            ctx.fillRect(
                Math.random() * 512,
                Math.random() * 512,
                size,
                size
            );
        }

        for (let i = 0; i < 180; i++) {
            ctx.fillStyle = '#ffffff';

            ctx.beginPath();

            ctx.arc(
                Math.random() * 512,
                Math.random() * 512,
                Math.random() * 5,
                0,
                Math.PI * 2
            );

            ctx.fill();
        }
    }

    if (type === 'sand') {
        ctx.fillStyle = '#b6a181';
        ctx.fillRect(0, 0, 512, 512);

        for (let i = 0; i < 9000; i++) {
            ctx.fillStyle = `rgba(70,55,40,${Math.random() * 0.15})`;

            ctx.fillRect(
                Math.random() * 512,
                Math.random() * 512,
                3,
                2
            );
        }

        for (let y = 0; y < 512; y += 85) {
            ctx.strokeStyle = '#806c53';
            ctx.lineWidth = 3;
            ctx.strokeRect(0, y, 512, 85);
        }
    }

    if (type === 'wood') {
        ctx.fillStyle = '#765336';
        ctx.fillRect(0, 0, 512, 512);

        for (let y = 0; y < 512; y += 85) {
            ctx.fillStyle = '#a47b50';
            ctx.fillRect(0, y, 512, 80);

            ctx.strokeStyle = '#503a29';
            ctx.lineWidth = 4;
            ctx.strokeRect(0, y, 512, 80);
        }
    }

    if (type === 'metal') {
        ctx.fillStyle = '#405363';
        ctx.fillRect(0, 0, 512, 512);

        for (let x = 0; x < 512; x += 42) {
            ctx.fillStyle = '#71899a';
            ctx.fillRect(x, 0, 5, 512);
        }
    }

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    return texture;
}

const mats = {
    snow: new THREE.MeshStandardMaterial({
        map: makeTexture('snow'),
        roughness: 1
    }),

    sand: new THREE.MeshStandardMaterial({
        map: makeTexture('sand'),
        roughness: 0.95
    }),

    wood: new THREE.MeshStandardMaterial({
        map: makeTexture('wood'),
        roughness: 0.9
    }),

    metal: new THREE.MeshStandardMaterial({
        map: makeTexture('metal'),
        metalness: 0.55,
        roughness: 0.6
    }),

    frost: new THREE.MeshStandardMaterial({
        color: 0xf2f8fc,
        roughness: 1
    })
};

function createBox(x, y, z, w, h, d, material, collision = true) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        material
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    scene.add(mesh);

    if (collision) {
        colliders.push({
            minX: x - w / 2,
            maxX: x + w / 2,
            minZ: z - d / 2,
            maxZ: z + d / 2,
            minY: y - h / 2,
            maxY: y + h / 2,
            mesh
        });
    }

    return mesh;
}

function buildMap() {
    createBox(0, -0.5, 0, 44, 1, 50, mats.snow, false);

    createBox(0, 3, -25, 44, 6, 1, mats.sand);
    createBox(0, 3, 25, 44, 6, 1, mats.sand);

    createBox(-22, 3, 0, 1, 6, 50, mats.sand);
    createBox(22, 3, 0, 1, 6, 50, mats.sand);

    const walls = [
        [-12, 2.5, -9, 1, 5, 12],
        [12, 2.5, 9, 1, 5, 12],
        [-8, 2.5, -14, 8, 5, 1],
        [8, 2.5, 14, 8, 5, 1],
        [-16, 2.5, 3, 1, 5, 9],
        [16, 2.5, -3, 1, 5, 9]
    ];

    walls.forEach(p => {
        createBox(...p, mats.sand);
    });

    const crates = [
        [-6, 0, -5],
        [6, 0, -5],
        [-6, 0, 5],
        [6, 0, 5],
        [-16, 0, -13],
        [16, 0, 13],
        [-2, 0, -17],
        [2, 0, 17]
    ];

    crates.forEach((p, i) => {
        const h = 2.2;

        createBox(
            p[0], h / 2, p[2],
            2.6, h, 2.6,
            i % 2 ? mats.wood : mats.metal
        );

        createBox(
            p[0], h + 0.09, p[2],
            2.8, 0.18, 2.8,
            mats.frost,
            false
        );
    });

    for (let i = -1; i <= 1; i++) {
        createBox(i * 8, 3.5, -21, 1.2, 7, 1.2, mats.sand);
        createBox(i * 8, 3.5, 21, 1.2, 7, 1.2, mats.sand);
    }

    for (let i = 0; i < 30; i++) {
        const mound = new THREE.Mesh(
            new THREE.SphereGeometry(
                0.3 + Math.random() * 0.6,
                10,
                8
            ),
            mats.snow
        );

        mound.scale.y = 0.3;
        mound.position.set(
            Math.random() * 38 - 19,
            0.05,
            Math.random() * 42 - 21
        );

        mound.receiveShadow = true;
        scene.add(mound);
    }
}

buildMap();

function buildSnow() {
    const count = 1600;

    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
        positions[i * 3] = Math.random() * 60 - 30;
        positions[i * 3 + 1] = Math.random() * 18;
        positions[i * 3 + 2] = Math.random() * 60 - 30;
    }

    const geometry = new THREE.BufferGeometry();

    geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(positions, 3)
    );

    const material = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.055,
        transparent: true,
        opacity: 0.8
    });

    const snow = new THREE.Points(geometry, material);

    scene.add(snow);

    particles.push(snow);
}

buildSnow();

function updateSnow(dt) {
    particles.forEach(snow => {
        const positions = snow.geometry.attributes.position.array;

        for (let i = 0; i < positions.length; i += 3) {
            positions[i + 1] -= dt * 2.5;
            positions[i] += Math.sin(positions[i + 2] + performance.now() * 0.001) * dt * 0.3;

            if (positions[i + 1] < 0) {
                positions[i + 1] = 16;
            }
        }

        snow.geometry.attributes.position.needsUpdate = true;
    });
}

function material(color, roughness = 0.8, metalness = 0) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness
    });
}

function makeCharacter(team) {
    const group = new THREE.Group();

    const blue = team === 'CT';

    const uniform = material(blue ? 0x263c52 : 0x806e50);
    const armorMat = material(blue ? 0x172d42 : 0x484536);
    const bootsMat = material(0x20252a);
    const skinMat = material(0x98765f);
    const helmetMat = material(blue ? 0x253b52 : 0x61553d);
    const glassMat = material(0x182d3b, 0.2, 0.65);

    function add(geometry, mat, x, y, z, parent = group) {
        const mesh = new THREE.Mesh(geometry, mat);

        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        parent.add(mesh);

        return mesh;
    }

    const torso = add(
        new THREE.SphereGeometry(0.4, 18, 16),
        uniform,
        0, 1.25, 0
    );

    torso.scale.set(0.95, 1.35, 0.62);

    const vest = add(
        new THREE.BoxGeometry(0.63, 0.67, 0.28),
        armorMat,
        0, 1.3, -0.03
    );

    vest.rotation.x = -0.06;

    for (let i = 0; i < 4; i++) {
        add(
            new THREE.BoxGeometry(0.1, 0.19, 0.12),
            material(0x343e47),
            -0.21 + i * 0.14,
            1.25,
            -0.21
        );
    }

    const head = add(
        new THREE.SphereGeometry(0.25, 20, 16),
        skinMat,
        0, 2.03, 0
    );

    head.scale.set(0.9, 1.1, 0.9);

    add(
        new THREE.SphereGeometry(0.27, 20, 16),
        helmetMat,
        0, 2.13, 0
    );

    add(
        new THREE.BoxGeometry(0.38, 0.12, 0.35),
        glassMat,
        0, 2.04, -0.16
    );

    add(
        new THREE.BoxGeometry(0.46, 0.1, 0.4),
        helmetMat,
        0, 2.24, 0
    );

    const limbs = [];

    for (const side of [-1, 1]) {
        const leg = new THREE.Group();

        leg.position.set(side * 0.18, 0.68, 0);

        group.add(leg);

        add(
            new THREE.CylinderGeometry(0.13, 0.16, 0.62, 12),
            uniform,
            0, -0.24, 0,
            leg
        );

        add(
            new THREE.SphereGeometry(0.16, 12, 10),
            armorMat,
            0, -0.15, -0.1,
            leg
        );

        add(
            new THREE.BoxGeometry(0.27, 0.2, 0.42),
            bootsMat,
            0, -0.57, -0.1,
            leg
        );

        limbs.push(leg);

        const arm = new THREE.Group();

        arm.position.set(side * 0.43, 1.52, 0);

        group.add(arm);

        add(
            new THREE.SphereGeometry(0.19, 14, 12),
            uniform,
            0, 0, 0,
            arm
        );

        add(
            new THREE.CylinderGeometry(0.105, 0.13, 0.48, 12),
            uniform,
            0, -0.29, -0.02,
            arm
        );

        add(
            new THREE.SphereGeometry(0.1, 12, 10),
            skinMat,
            0, -0.55, -0.05,
            arm
        );

        limbs.push(arm);
    }

    const gun = new THREE.Group();

    const gunMaterial = material(0x242a30, 0.3, 0.8);

    add(
        new THREE.BoxGeometry(0.16, 0.14, 0.7),
        gunMaterial,
        0, 0, 0,
        gun
    );

    add(
        new THREE.CylinderGeometry(0.035, 0.035, 0.55, 10),
        gunMaterial,
        0, 0, -0.55,
        gun
    ).rotation.x = Math.PI / 2;

    add(
        new THREE.BoxGeometry(0.12, 0.25, 0.13),
        gunMaterial,
        0, -0.17, 0.13,
        gun
    );

    add(
        new THREE.BoxGeometry(0.12, 0.07, 0.17),
        gunMaterial,
        0, 0.13, -0.04,
        gun
    );

    gun.position.set(0.23, 1.35, -0.35);

    group.add(gun);

    group.userData = {
        limbs,
        gun,
        head,
        dead: false
    };

    return group;
}

function createViewmodel() {
    const group = new THREE.Group();

    const black = material(0x242c33, 0.28, 0.8);
    const dark = material(0x151b20, 0.8);

    const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.19, 0.2, 0.72),
        black
    );

    group.add(body);

    const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.7, 12),
        black
    );

    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.63;

    group.add(barrel);

    const stock = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.15, 0.3),
        dark
    );

    stock.position.z = 0.48;

    group.add(stock);

    const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.27, 0.14),
        dark
    );

    grip.position.set(0, -0.2, 0.12);

    group.add(grip);

    const sight = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.09, 0.18),
        black
    );

    sight.position.y = 0.14;

    group.add(sight);

    const flashMaterial = new THREE.MeshBasicMaterial({
        color: 0xffc46b,
        transparent: true,
        opacity: 0.9
    });

    const flash = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 8),
        flashMaterial
    );

    flash.position.z = -0.99;
    flash.visible = false;

    group.add(flash);

    group.position.set(0.34, -0.3, -0.65);

    camera.add(group);

    return {
        group,
        flash
    };
}

camera.add(new THREE.Group());

const viewmodel = createViewmodel();

function setWeaponModel() {
    const scale = weapon === 'AWM' ? 1.3 :
        weapon === 'MP7' ? 0.75 :
        weapon === 'Pistol' ? 0.65 : 1;

    viewmodel.group.scale.setScalar(scale);
}

function collides(x, z, radius = player.radius) {
    const minX = -21;
    const maxX = 21;
    const minZ = -24;
    const maxZ = 24;

    if (
        x - radius < minX ||
        x + radius > maxX ||
        z - radius < minZ ||
        z + radius > maxZ
    ) {
        return true;
    }

    for (const c of colliders) {
        const closestX = THREE.MathUtils.clamp(
            x,
            c.minX,
            c.maxX
        );

        const closestZ = THREE.MathUtils.clamp(
            z,
            c.minZ,
            c.maxZ
        );

        const dx = x - closestX;
        const dz = z - closestZ;

        if (
            dx * dx + dz * dz < radius * radius &&
            c.maxY > 0.2
        ) {
            return true;
        }
    }

    return false;
}

function moveWithCollision(position, dx, dz, radius) {
    const nextX = position.x + dx;
    const nextZ = position.z + dz;

    if (!collides(nextX, nextZ, radius)) {
        position.x = nextX;
        position.z = nextZ;
        return;
    }

    if (!collides(nextX, position.z, radius)) {
        position.x = nextX;
    }

    if (!collides(position.x, nextZ, radius)) {
        position.z = nextZ;
    }
}

const waypointsCT = [
    new THREE.Vector3(-8, 0, 13),
    new THREE.Vector3(-14, 0, 5),
    new THREE.Vector3(-5, 0, 0),
    new THREE.Vector3(0, 0, -8),
    new THREE.Vector3(8, 0, 0),
    new THREE.Vector3(14, 0, 7)
];

const waypointsT = [
    new THREE.Vector3(8, 0, -13),
    new THREE.Vector3(14, 0, -5),
    new THREE.Vector3(5, 0, 0),
    new THREE.Vector3(0, 0, 8),
    new THREE.Vector3(-8, 0, 0),
    new THREE.Vector3(-14, 0, -7)
];

function createBot(team, index) {
    const mesh = makeCharacter(team);

    const spawn = team === 'CT'
        ? new THREE.Vector3(-4 + index * 2, 0, 17)
        : new THREE.Vector3(-4 + index * 2, 0, -17);

    mesh.position.copy(spawn);

    scene.add(mesh);

    const waypoints = team === 'CT'
        ? waypointsCT
        : waypointsT;

    bots.push({
        mesh,
        team,
        hp: 100,
        alive: true,
        position: mesh.position,
        radius: 0.38,
        speed: 2.4,
        waypoint: index % waypoints.length,
        waypoints,
        protection: performance.now() + 3000,
        reaction: 0,
        target: null,
        strafe: Math.random() > 0.5 ? 1 : -1,
        nextStrafe: 0,
        phase: Math.random() * 10,
        lastShot: 0,
        deathTime: 0
    });
}

function spawnBots() {
    bots.forEach(bot => scene.remove(bot.mesh));
    bots.length = 0;

    for (let i = 0; i < 4; i++) {
        createBot('CT', i);
    }

    for (let i = 0; i < 5; i++) {
        createBot('T', i);
    }
}

function spawnProtection() {
    spawnUntil = performance.now() + 3000;

    $('spawnProtection').classList.remove('hidden');
}

function updateProtection() {
    const remaining = Math.max(
        0,
        (spawnUntil - performance.now()) / 1000
    );

    if (remaining > 0) {
        $('protectionTime').textContent = Math.ceil(remaining);
        $('spawnProtection').classList.remove('hidden');
    } else {
        $('spawnProtection').classList.add('hidden');
    }
}

function updateHealth() {
    hp = THREE.MathUtils.clamp(hp, 0, 100);
    armor = THREE.MathUtils.clamp(armor, 0, 100);

    const displayedHP = Math.ceil(hp);
    const displayedArmor = Math.ceil(armor);

    $('hp').textContent = displayedHP;
    $('armor').textContent = displayedArmor;

    $('hpbar').style.width = displayedHP + '%';
    $('armorbar').style.width = displayedArmor + '%';
}

function updateAmmo() {
    $('ammo').textContent = `${ammo} / ${reserve}`;
    $('weaponName').textContent = weapon;
}

function showKill(text) {
    const el = document.createElement('div');

    el.className = 'kill';
    el.textContent = text;

    $('killfeed').prepend(el);

    setTimeout(() => el.remove(), 3500);
}

function visible(from, to) {
    const direction = to.clone().sub(from);
    const distance = direction.length();

    direction.normalize();

    raycaster.set(from, direction);
    raycaster.far = distance;

    const intersections = raycaster.intersectObjects(
        colliders.map(c => c.mesh),
        false
    );

    return intersections.length === 0 ||
        intersections[0].distance >= distance - 0.4;
}

function damagePlayer(amount) {
    if (isDead || performance.now() < spawnUntil) return;

    const blocked = Math.min(armor, amount * 0.55);

    armor -= blocked;
    hp -= amount - blocked;

    updateHealth();

    if (hp <= 0) {
        killPlayer();
    }
}

function killPlayer() {
    if (isDead) return;

    isDead = true;

    $('death').classList.remove('hidden');

    let remaining = 3;

    $('respawn').textContent = remaining;

    const interval = setInterval(() => {
        if (!active) {
            clearInterval(interval);
            return;
        }

        remaining--;

        $('respawn').textContent = remaining;

        if (remaining <= 0) {
            clearInterval(interval);
            respawnPlayer();
        }
    }, 1000);
}

function respawnPlayer() {
    hp = 100;
    armor = 100;

    isDead = false;

    player.position.set(
        Math.random() * 4 - 2,
        0,
        18
    );

    camera.position.set(
        player.position.x,
        1.7,
        player.position.z
    );

    ammo = weapons[weapon].mag;
    reserve = weapons[weapon].reserve;

    updateHealth();
    updateAmmo();

    spawnProtection();

    $('death').classList.add('hidden');
}

function respawnBot(bot) {
    bot.hp = 100;
    bot.alive = true;

    const z = bot.team === 'CT' ? 17 : -17;

    bot.mesh.position.set(
        Math.random() * 8 - 4,
        0,
        z
    );

    bot.mesh.rotation.set(0, 0, 0);
    bot.mesh.visible = true;

    bot.position = bot.mesh.position;
    bot.protection = performance.now() + 3000;
    bot.reaction = 0;
}

function killBot(bot, killerTeam) {
    if (!bot.alive) return;

    bot.alive = false;
    bot.deathTime = performance.now();

    bot.mesh.userData.dead = true;

    if (killerTeam === 'CT') {
        ctScore++;
    } else {
        tScore++;
    }

    $('ct').textContent = ctScore;
    $('terror').textContent = tScore;

    showKill(killerTeam + ' eliminated ' + bot.team);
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
        life: 0.09
    });
}

function hitmarker() {
    $('hitmarker').classList.add('show');

    setTimeout(() => {
        $('hitmarker').classList.remove('show');
    }, 130);
}

function shoot() {
    if (
        !active ||
        isDead ||
        reloading ||
        ammo <= 0
    ) return;

    const data = weapons[weapon];
    const now = performance.now();

    if (now - lastShot < data.rate) return;

    lastShot = now;
    ammo--;

    updateAmmo();

    soundShot();

    recoil = Math.min(recoil + 0.045, 0.2);

    const origin = camera.position.clone();

    const direction = new THREE.Vector3();

    camera.getWorldDirection(direction);

    const spread = player.moving ? 0.012 : 0.003;

    direction.x += (Math.random() - 0.5) * spread;
    direction.y += (Math.random() - 0.5) * spread;
    direction.z += (Math.random() - 0.5) * spread;

    direction.normalize();

    raycaster.set(origin, direction);
    raycaster.far = 100;

    const targetMeshes = [];

    bots.forEach(bot => {
        if (!bot.alive || bot.team === 'CT') return;

        bot.mesh.traverse(obj => {
            if (obj.isMesh) {
                targetMeshes.push({
                    mesh: obj,
                    bot
                });
            }
        });
    });

    const wallHits = raycaster.intersectObjects(
        colliders.map(c => c.mesh),
        false
    );

    const botHits = raycaster.intersectObjects(
        targetMeshes.map(t => t.mesh),
        false
    );

    const firstWall = wallHits[0];
    const firstBot = botHits[0];

    let endpoint = origin.clone().addScaledVector(direction, 60);

    if (firstWall) {
        endpoint.copy(firstWall.point);
    }

    if (firstBot && (!firstWall ||
        firstBot.distance < firstWall.distance)) {

        endpoint.copy(firstBot.point);

        const target = targetMeshes.find(
            t => t.mesh === firstBot.object
        );

        if (target && performance.now() >= target.bot.protection) {
            const isHead =
                firstBot.point.y >
                target.bot.mesh.position.y + 1.8;

            target.bot.hp -= isHead
                ? data.head
                : data.damage;

            hitmarker();
            soundHit();

            if (target.bot.hp <= 0) {
                killBot(target.bot, 'CT');
                money += 150;
            }
        }
    }

    createTracer(origin, endpoint);

    viewmodel.flash.visible = true;

    setTimeout(() => {
        viewmodel.flash.visible = false;
    }, 45);

    if (ammo <= 0) reload();
}

function reload() {
    if (
        !active ||
        isDead ||
        reloading ||
        ammo === weapons[weapon].mag ||
        reserve <= 0
    ) return;

    reloading = true;

    reloadEnd = performance.now() + 1600;

    soundReload();

    setTimeout(() => {
        if (!active) {
            reloading = false;
            return;
        }

        const needed = weapons[weapon].mag - ammo;
        const amount = Math.min(needed, reserve);

        ammo += amount;
        reserve -= amount;

        reloading = false;

        updateAmmo();
    }, 1600);
}

function updateBots(dt) {
    const now = performance.now();

    bots.forEach(bot => {
        if (!bot.alive) {
            const fallen = Math.min(
                1,
                (now - bot.deathTime) / 500
            );

            bot.mesh.rotation.z = fallen * Math.PI / 2;

            if (now - bot.deathTime > 2500) {
                respawnBot(bot);
            }

            return;
        }

        const enemies = bots.filter(other =>
            other.alive && other.team !== bot.team
        );

        let target = null;
        let closest = 100;

        enemies.forEach(enemy => {
            const distance = bot.position.distanceTo(enemy.position);

            if (distance < closest) {
                const start = bot.position.clone();
                start.y += 1.65;

                const end = enemy.position.clone();
                end.y += 1.65;

                if (visible(start, end)) {
                    closest = distance;
                    target = enemy;
                }
            }
        });

        if (bot.team === 'T' && !isDead) {
            const distance = bot.position.distanceTo(player.position);

            if (distance < closest) {
                const start = bot.position.clone();
                start.y += 1.65;

                const end = player.position.clone();
                end.y += 1.5;

                if (visible(start, end)) {
                    closest = distance;
                    target = 'PLAYER';
                }
            }
        }

        if (target && closest < 24) {
            const targetPosition = target === 'PLAYER'
                ? player.position
                : target.position;

            bot.reaction += dt;

            const direction = targetPosition.clone()
                .sub(bot.position);

            direction.y = 0;

            bot.mesh.rotation.y = Math.atan2(
                direction.x,
                direction.z
            );

            if (closest > 7) {
                direction.normalize();

                moveWithCollision(
                    bot.position,
                    direction.x * bot.speed * dt,
                    direction.z * bot.speed * dt,
                    bot.radius
                );
            } else {
                const side = new THREE.Vector3(
                    direction.z,
                    0,
                    -direction.x
                ).normalize();

                const nowTime = performance.now();

                if (nowTime > bot.nextStrafe) {
                    bot.strafe *= -1;
                    bot.nextStrafe = nowTime + 800 + Math.random() * 800;
                }

                moveWithCollision(
                    bot.position,
                    side.x * bot.speed * bot.strafe * dt,
                    side.z * bot.speed * bot.strafe * dt,
                    bot.radius
                );
            }

            if (
                bot.reaction > 0.3 + Math.random() * 0.2 &&
                now > bot.lastShot + 850 &&
                now > bot.protection
            ) {
                bot.lastShot = now;

                const start = bot.position.clone();
                start.y += 1.65;

                const end = targetPosition.clone();
                end.y += 1.5;

                end.x += (Math.random() - 0.5) * 1.4;
                end.y += (Math.random() - 0.5) * 0.9;
                end.z += (Math.random() - 0.5) * 1.4;

                if (visible(start, targetPosition.clone().add(
                    new THREE.Vector3(0, 1.5, 0)
                ))) {
                    createTracer(start, end, 0xff7777);

                    if (
                        target === 'PLAYER' &&
                        !isDead &&
                        now > spawnUntil &&
                        closest < 19
                    ) {
                        damagePlayer(3 + Math.random() * 5);
                    }

                    if (target !== 'PLAYER' && target.hp > 0) {
                        if (Math.random() > 0.5) {
                            target.hp -= 5;

                            if (target.hp <= 0) {
                                killBot(target, bot.team);
                            }
                        }
                    }
                }
            }

        } else {
            bot.reaction = 0;

            const waypoint = bot.waypoints[bot.waypoint];

            const direction = waypoint.clone()
                .sub(bot.position);

            direction.y = 0;

            if (direction.length() < 1.5) {
                bot.waypoint =
                    (bot.waypoint + 1) % bot.waypoints.length;
            } else {
                direction.normalize();

                moveWithCollision(
                    bot.position,
                    direction.x * bot.speed * dt,
                    direction.z * bot.speed * dt,
                    bot.radius
                );

                bot.mesh.rotation.y = Math.atan2(
                    direction.x,
                    direction.z
                );
            }
        }

        const moving = target || bot.position.distanceTo(
            bot.waypoints[bot.waypoint]
        ) > 1.5;

        bot.phase += dt * (moving ? 8 : 2);

        const swing = Math.sin(bot.phase) * 0.35;

        bot.mesh.userData.limbs[0].rotation.x = swing;
        bot.mesh.userData.limbs[1].rotation.x = -swing;

        bot.mesh.userData.limbs[2].rotation.x = -swing * 0.5;
        bot.mesh.userData.limbs[3].rotation.x = swing * 0.5;
    });
}

const keys = {};

addEventListener('keydown', e => {
    keys[e.code] = true;

    if (e.code === 'KeyR') reload();
    if (e.code === 'Space') jump();
    if (e.code === 'KeyB') openShop();
});

addEventListener('keyup', e => {
    keys[e.code] = false;
});

let joystick = {
    x: 0,
    y: 0,
    pointer: null
};

const joy = $('joystick');
const stick = $('stick');

joy.addEventListener('pointerdown', e => {
    e.preventDefault();

    joystick.pointer = e.pointerId;

    joy.setPointerCapture(e.pointerId);

    updateJoystick(e);
});

joy.addEventListener('pointermove', e => {
    if (e.pointerId !== joystick.pointer) return;

    updateJoystick(e);
});

function updateJoystick(e) {
    const rect = joy.getBoundingClientRect();

    const dx = e.clientX - rect.left - rect.width / 2;
    const dy = e.clientY - rect.top - rect.height / 2;

    const length = Math.sqrt(dx * dx + dy * dy);

    const scale = Math.min(1, 40 / Math.max(length, 0.001));

    joystick.x = dx * scale / 40;
    joystick.y = dy * scale / 40;

    stick.style.left = 34 + dx * scale + 'px';
    stick.style.top = 34 + dy * scale + 'px';
}

function stopJoystick(e) {
    if (e.pointerId !== joystick.pointer) return;

    joystick.pointer = null;

    joystick.x = 0;
    joystick.y = 0;

    stick.style.left = '34px';
    stick.style.top = '34px';
}

joy.addEventListener('pointerup', stopJoystick);
joy.addEventListener('pointercancel', stopJoystick);

let lookPointer = null;
let lastX = 0;
let lastY = 0;

renderer.domElement.addEventListener('pointerdown', e => {
    if (!active || isDead) return;

    lookPointer = e.pointerId;

    lastX = e.clientX;
    lastY = e.clientY;
});

renderer.domElement.addEventListener('pointermove', e => {
    if (e.pointerId !== lookPointer) return;

    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;

    lastX = e.clientX;
    lastY = e.clientY;

    player.yaw -= dx * 0.0045;
    player.pitch -= dy * 0.004;

    player.pitch = THREE.MathUtils.clamp(
        player.pitch,
        -1.3,
        1.3
    );
});

function stopLook(e) {
    if (e.pointerId === lookPointer) {
        lookPointer = null;
    }
}

renderer.domElement.addEventListener('pointerup', stopLook);
renderer.domElement.addEventListener('pointercancel', stopLook);

$('fire').addEventListener('pointerdown', e => {
    e.preventDefault();
    shoot();
});

$('fire').addEventListener('pointermove', () => {
    if (active && $('fire').matches(':active')) {
        shoot();
    }
});

$('reload').addEventListener('pointerdown', reload);

$('scope').addEventListener('pointerdown', () => {
    scoped = !scoped;
});

$('jump').addEventListener('pointerdown', jump);

$('crouch').addEventListener('pointerdown', () => {
    crouching = !crouching;
});

$('shopButton').addEventListener('pointerdown', openShop);

function jump() {
    if (!active || isDead || jumpHeight > 0) return;

    jumpVelocity = 5;
}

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

    const moving = movement.length() > 0.1;

    if (moving) {
        movement.normalize();

        const speed = crouching ? 2.1 : player.speed;

        moveWithCollision(
            player.position,
            movement.x * speed * dt,
            movement.z * speed * dt,
            player.radius
        );

        walkTime += dt * 9;
    }

    if (keys.ArrowLeft) player.yaw += dt * 2;
    if (keys.ArrowRight) player.yaw -= dt * 2;

    if (jumpHeight > 0 || jumpVelocity > 0) {
        jumpHeight += jumpVelocity * dt;
        jumpVelocity -= 12 * dt;

        if (jumpHeight <= 0) {
            jumpHeight = 0;
            jumpVelocity = 0;
        }
    }

    const bob = moving
        ? Math.sin(walkTime) * 0.035
        : 0;

    const cameraHeight = crouching ? 1.05 : 1.7;

    camera.position.set(
        player.position.x,
        cameraHeight + jumpHeight + bob,
        player.position.z
    );

    camera.rotation.order = 'YXZ';

    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch + recoil;

    const targetFov = scoped ? 35 : 75;

    camera.fov = THREE.MathUtils.lerp(
        camera.fov,
        targetFov,
        dt * 8
    );

    camera.updateProjectionMatrix();

    recoil = THREE.MathUtils.lerp(recoil, 0, dt * 7);

    viewmodel.group.position.y =
        -0.3 + bob * 2;

    viewmodel.group.position.x =
        0.34 + Math.sin(walkTime * 0.5) * (moving ? 0.025 : 0);
}

function updateRadar() {
    const canvas = $('radarCanvas');
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 180, 180);

    ctx.fillStyle = '#172633';
    ctx.fillRect(0, 0, 180, 180);

    ctx.strokeStyle = '#ffffff25';

    for (let i = 0; i <= 180; i += 45) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 180);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(180, i);
        ctx.stroke();
    }

    function point(x, z, color, size) {
        const px = 90 + x * 3.4;
        const py = 90 + z * 3.4;

        ctx.fillStyle = color;

        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
    }

    point(
        player.position.x,
        player.position.z,
        '#ffffff',
        5
    );

    bots.forEach(bot => {
        if (!bot.alive) return;

        const enemy = bot.team === 'T';

        if (!enemy) {
            point(
                bot.position.x,
                bot.position.z,
                '#55aaff',
                4
            );

            return;
        }

        const start = bot.position.clone();
        start.y += 1.5;

        const end = player.position.clone();
        end.y += 1.5;

        if (player.position.distanceTo(bot.position) < 22 &&
            visible(start, end)) {
            point(
                bot.position.x,
                bot.position.z,
                '#ff5555',
                5
            );
        }
    });
}

function updateTracers(dt) {
    for (let i = tracers.length - 1; i >= 0; i--) {
        const tracer = tracers[i];

        tracer.life -= dt;

        if (tracer.life <= 0) {
            scene.remove(tracer.line);

            tracer.line.geometry.dispose();
            tracer.line.material.dispose();

            tracers.splice(i, 1);
        }
    }
}

function updateTimer(dt) {
    if (!active) return;

    timeLeft -= dt;

    timeLeft = Math.max(0, timeLeft);

    const minutes = Math.floor(timeLeft / 60);
    const seconds = Math.floor(timeLeft % 60);

    $('timer').textContent =
        String(minutes).padStart(2, '0') +
        ':' +
        String(seconds).padStart(2, '0');

    if (timeLeft <= 0 || ctScore >= 50 || tScore >= 50) {
        finishMatch();
    }
}

function finishMatch() {
    if (!active) return;

    active = false;

    $('end').classList.remove('hidden');

    $('result').textContent =
        ctScore > tScore
            ? 'ПОБЕДА CT'
            : ctScore < tScore
                ? 'ПОБЕДА T'
                : 'НИЧЬЯ';
}

function buildShop() {
    const list = $('weaponList');

    list.innerHTML = '';

    Object.entries(weapons).forEach(([id, data]) => {
        const card = document.createElement('div');

        card.className = 'weapon-card';

        const info = document.createElement('div');

        const title = document.createElement('b');
        title.textContent = id;

        const stats = document.createElement('small');
        stats.textContent =
            `Урон: ${data.damage} | Магазин: ${data.mag}`;

        const price = document.createElement('small');
        price.textContent = `Цена: ${data.price} 🪙`;

        info.append(title, stats, price);

        const button = document.createElement('button');
        button.textContent = 'ВЫБРАТЬ';

        button.addEventListener('click', () => {
            if (money < data.price) {
                button.textContent = 'НЕДОСТАТОЧНО';
                return;
            }

            money -= data.price;

            weapon = id;
            ammo = data.mag;
            reserve = data.reserve;

            setWeaponModel();
            updateAmmo();

            $('shop').classList.add('hidden');
        });

        card.append(info, button);

        list.appendChild(card);
    });
}

function openShop() {
    if (!active || isDead || performance.now() < spawnUntil) return;

    $('shop').classList.remove('hidden');
}

$('closeShop').addEventListener('click', () => {
    $('shop').classList.add('hidden');
});

$('play').addEventListener('click', () => {
    $('lobby').classList.add('hidden');
    $('modes').classList.remove('hidden');
});

$('back').addEventListener('click', () => {
    $('modes').classList.add('hidden');
    $('lobby').classList.remove('hidden');
});

$('teamMode').addEventListener('click', () => {
    initAudio();

    startGame();
});

function startGame() {
    spawnBots();

    hp = 100;
    armor = 100;

    ctScore = 0;
    tScore = 0;

    timeLeft = 180;

    isDead = false;

    player.position.set(0, 0, 18);
    player.yaw = Math.PI;
    player.pitch = 0;

    camera.position.set(0, 1.7, 18);
    camera.rotation.set(0, Math.PI, 0);

    weapon = 'M4';

    ammo = weapons.M4.mag;
    reserve = weapons.M4.reserve;

    setWeaponModel();
    updateAmmo();
    updateHealth();

    $('ct').textContent = '0';
    $('terror').textContent = '0';

    $('modes').classList.add('hidden');
    $('game').classList.remove('hidden');

    $('death').classList.add('hidden');
    $('end').classList.add('hidden');
    $('shop').classList.add('hidden');

    active = true;

    spawnProtection();

    $('shop').classList.remove('hidden');
}

$('exit').addEventListener('click', () => {
    active = false;

    $('game').classList.add('hidden');
    $('modes').classList.remove('hidden');
});

$('return').addEventListener('click', () => {
    $('end').classList.add('hidden');
    $('game').classList.add('hidden');
    $('modes').classList.remove('hidden');
});

function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
}

addEventListener('resize', resize);

function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.04);

    updateSnow(dt);

    if (active) {
        updatePlayer(dt);
        updateBots(dt);
        updateTimer(dt);
        updateProtection();
        updateRadar();
        updateTracers(dt);

        const spread = 1 + (player.moving ? 5 : 0) +
            (recoil * 45);

        $('crosshair').style.transform =
            `translate(-50%,-50%) scale(${spread / 4})`;
    }

    renderer.render(scene, camera);
}

buildShop();
animate();