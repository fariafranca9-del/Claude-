import * as THREE from 'three';
import { createCity } from './city.js';
import { createVehicleSystem } from './vehicles.js';
import { createPeople } from './people.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import './styles.css';

const mount = document.querySelector('#game');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a5d9ef');
scene.fog = new THREE.FogExp2('#b7dbe8', 0.000055);

const camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.1, 15000);
camera.position.set(0, 8, 15);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
mount.append(renderer.domElement);

const hemi = new THREE.HemisphereLight('#d7efff', '#685e50', 2.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d3', 3.2);
sun.position.set(-180, 310, 120);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -180;
sun.shadow.camera.right = 180;
sun.shadow.camera.top = 180;
sun.shadow.camera.bottom = -180;
sun.shadow.bias = -0.00025;
scene.add(sun);
sun.target.position.set(0, 0, 0);
scene.add(sun.target);

const clock = new THREE.Clock();
const keys = new Set();
const player = {
  position: new THREE.Vector3(4, 0, 2),
  velocity: new THREE.Vector3(),
  heading: Math.PI,
  onGround: true,
  swimming: false,
};
const input = { forward: false, backward: false, left: false, right: false, handbrake: false };
let city;
let vehicles;
let people;
let audio;
let hud;
let active = false;
let inVehicle = false;
let inBoat = false;
let inStore = false;
let wanted = 0;
let policeHeat = 0;
let gameTime = 17.45;
let lastHudUpdate = 0;
let cameraYaw = Math.PI;
let cameraPitch = 0.18;
let pointerLocked = false;
let hitFlash = 0;
let message = 'Explore the coast. Make your own story.';
let hasStartedAudio = false;
let policeUnits = [];
let boat;
let store;
let storeExitPosition = new THREE.Vector3();
let boatHeading = 0;
let boatSpeed = 0;
let trafficCars = [];
let currentDistrict = 'DOWNTOWN MIAMI';

const avatar = createAvatar();
scene.add(avatar.root);

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(11000, 32, 18),
  new THREE.MeshBasicMaterial({ color: '#b8dff1', side: THREE.BackSide, fog: false }),
);
scene.add(skyDome);
const ocean = new THREE.Mesh(
  new THREE.PlaneGeometry(24000, 24000),
  new THREE.MeshStandardMaterial({
    color: '#176d91',
    roughness: 0.34,
    metalness: 0.12,
    transparent: true,
    opacity: 0.94,
  }),
);
ocean.rotation.x = -Math.PI / 2;
ocean.position.set(13500, -0.19, 800);
scene.add(ocean);
const terrain = new THREE.Mesh(
  new THREE.PlaneGeometry(16000, 16000),
  new THREE.MeshStandardMaterial({ color: '#777b6e', roughness: 1 }),
);
terrain.rotation.x = -Math.PI / 2;
terrain.position.y = -0.34;
terrain.receiveShadow = true;
scene.add(terrain);

const startLayer = document.createElement('section');
startLayer.className = 'start-layer';
startLayer.innerHTML = `
  <div class="start-grain"></div>
  <div class="start-content">
    <div class="eyebrow"><span class="live-dot"></span> A CITY THAT NEVER HOLDS STILL</div>
    <h1>MIAMI<br><em>AFTERGLOW</em></h1>
    <p class="start-copy">The last light hits the water. The whole city is yours.</p>
    <button class="start-button" type="button"><span>ENTER THE CITY</span><b>↗</b></button>
    <div class="start-meta"><span>OPEN WORLD / MIAMI, FLORIDA</span><span>REAL-WORLD SCALE</span></div>
    <div class="control-strip"><span>WASD <i>MOVE / DRIVE</i></span><span>E <i>ENTER / EXIT</i></span><span>SHIFT <i>SPRINT</i></span><span>F <i>SWIM</i></span><span>B <i>BOAT</i></span><span>I <i>STORE</i></span><span>H <i>CHASE</i></span></div>
  </div>
  <div class="start-art"><div class="sun-disc"></div><div class="start-art-caption">25° 45' 42" N<br>80° 11' 31" W</div></div>
  <div class="start-version">EARLY ACCESS BUILD&nbsp; 01</div>`;
mount.append(startLayer);
const startButton = startLayer.querySelector('.start-button');

const bootStatus = document.createElement('div');
bootStatus.className = 'boot-status';
bootStatus.textContent = 'Preparing the city...';
mount.append(bootStatus);

const hudRoot = document.createElement('div');
hudRoot.className = 'hud-root';
mount.append(hudRoot);

const errorPanel = document.createElement('div');
errorPanel.className = 'error-panel';
mount.append(errorPanel);

async function initializeWorld() {
 try {
  bootStatus.classList.add('visible');
  city = await createCity(THREE, scene, {
    center: { lat: 25.7617, lon: -80.1918 },
    radiusMeters: 5000,
    onProgress: ({ phase, detail } = {}) => {
      bootStatus.textContent = `${String(phase || 'LOADING').toUpperCase()} · ${detail || ''}`;
    },
  });
  if (city.ready) await city.ready;
  vehicles = createVehicleSystem(THREE, scene);
  vehicles.position.set(4, 0, 2);
  vehicles.root.position.copy(vehicles.position);
  people = createPeople(THREE, scene, { count: 64, radius: 300, seed: 1986 });
  audio = createAudio();
  hud = createHud(hudRoot);
  boat = createBoat();
  store = createStore();
  addPoliceFleet();
  addTrafficFleet();
  bootStatus.classList.remove('visible');
  startLayer.classList.add('ready');
  hud.showMessage(
    city.offline
      ? 'OpenStreetMap is unreachable here. Playing the offline Miami layout.'
      : 'Welcome to Miami. The evening is yours.',
    city.offline ? 9000 : 6500,
  );
 } catch (error) {
  bootStatus.classList.remove('visible');
  errorPanel.innerHTML = `<strong>THE CITY DIDN'T LOAD</strong><span>${escapeHtml(error.message || 'An unexpected error occurred while loading the game world.')}</span><button type="button">RETRY</button>`;
  errorPanel.classList.add('visible');
  errorPanel.querySelector('button').addEventListener('click', () => location.reload());
 }
}
initializeWorld();

function createAvatar() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = new THREE.MeshStandardMaterial({ color: '#bb8465', roughness: 0.8 });
  const jacket = new THREE.MeshStandardMaterial({ color: '#e6ac50', roughness: 0.72 });
  const pants = new THREE.MeshStandardMaterial({ color: '#243c4e', roughness: 0.84 });
  const shoe = new THREE.MeshStandardMaterial({ color: '#182126', roughness: 0.78 });
  const shirt = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.47, 5, 9), jacket);
  shirt.position.y = 1.13;
  shirt.castShadow = true;
  body.add(shirt);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), skin);
  head.position.y = 1.64;
  head.castShadow = true;
  body.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.MeshStandardMaterial({ color: '#24201e', roughness: 0.92 }));
  hair.position.y = 1.69;
  body.add(hair);
  const limbs = [];
  for (const x of [-0.13, 0.13]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.79, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.43, 4, 7), pants);
    leg.position.y = -0.27;
    leg.castShadow = true;
    legPivot.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.29), shoe);
    foot.position.set(0, -0.52, -0.055);
    legPivot.add(foot);
    body.add(legPivot);
    limbs.push(legPivot);
    const armPivot = new THREE.Group();
    armPivot.position.set(x * 2.3, 1.34, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.083, 0.41, 4, 7), jacket);
    arm.position.y = -0.25;
    arm.castShadow = true;
    armPivot.add(arm);
    body.add(armPivot);
    limbs.push(armPivot);
  }
  root.visible = true;
  root.traverse((obj) => { if (obj.isMesh) obj.frustumCulled = true; });
  return { root, body, limbs };
}

function addPoliceFleet() {
  const colors = [0x234156, 0x303b48, 0x1a5062];
  for (let i = 0; i < 3; i += 1) {
    const group = new THREE.Group();
    const car = vehicles.root.clone(true);
    car.position.set(0, 0, 0);
    car.rotation.y = Math.PI;
    car.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      if (obj.material.color) {
        obj.material = obj.material.clone();
        if (obj.material.color.getHex() !== 0x111111 && obj.material.roughness > 0.2) obj.material.color.setHex(colors[i]);
      }
    });
    const lightbar = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.26), new THREE.MeshStandardMaterial({ color: '#161d24', metalness: 0.5, roughness: 0.35 }));
    base.position.set(0, 1.55, -0.05);
    lightbar.add(base);
    for (const [x, color] of [[-0.31, '#34c6ff'], [0.31, '#fa3c69']]) {
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.18, 12), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2, roughness: 0.25 }));
      beacon.position.set(x, 1.68, -0.05);
      lightbar.add(beacon);
    }
    car.add(lightbar);
    group.add(car);
    group.position.set((i - 1) * 7, 0, -24 - i * 6);
    scene.add(group);
    policeUnits.push({ root: group, lights: lightbar, speed: 0, phase: i * 1.7 });
  }
}

function addTrafficFleet() {
  const paintColors = [0xe8c58b, 0x426b78, 0x6a6279, 0xa84f42, 0xd8d7c8, 0x46715c, 0x8b664f, 0x454c53];
  const paths = (city?.mapRoads || []).map((road) => {
    const points = road.points;
    if (points.length < 2) return null;
    const cumulative = [0];
    let closest = Infinity;
    let spawnDistance = 0;
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      const projection = THREE.MathUtils.clamp(-(a.x * dx + a.z * dz) / Math.max(length * length, 0.001), 0, 1);
      const nearX = a.x + dx * projection;
      const nearZ = a.z + dz * projection;
      const distance = Math.hypot(nearX, nearZ);
      if (distance < closest) {
        closest = distance;
        spawnDistance = cumulative[i] + length * projection;
      }
      cumulative.push(cumulative[i] + length);
    }
    return { points, cumulative, totalLength: cumulative[cumulative.length - 1], closest, spawnDistance };
  }).filter((path) => path && path.totalLength > 70 && path.closest < 850)
    .sort((a, b) => a.closest - b.closest);
  const count = Math.min(9, paths.length);

  for (let i = 0; i < count; i += 1) {
    const path = paths[Math.floor((i + 0.5) * paths.length / count)];
    const model = vehicles.root.clone(true);
    model.position.set(0, 0.03, 0);
    const ownedMaterials = new Set();
    model.traverse((object) => {
      if (!object.isMesh || !object.material) return;
      object.material = object.material.clone();
      ownedMaterials.add(object.material);
      if (object.name === 'sculpted body shell') object.material.color.setHex(paintColors[i % paintColors.length]);
    });
    const direction = i % 2 === 0 ? 1 : -1;
    const distanceAlong = THREE.MathUtils.clamp(path.spawnDistance + direction * (8 + i * 1.7), 0, path.totalLength);
    const traffic = {
      model,
      materials: ownedMaterials,
      points: path.points,
      cumulative: path.cumulative,
      totalLength: path.totalLength,
      distanceAlong,
      direction,
      speed: 4.2 + (i % 4) * 1.05,
    };
    scene.add(model);
    trafficCars.push(traffic);
    updateTrafficCar(traffic);
  }
}

function updateTrafficCar(car, dt = 0) {
  car.distanceAlong += car.speed * dt * car.direction;
  if (car.distanceAlong > car.totalLength) {
    car.distanceAlong = car.totalLength - (car.distanceAlong - car.totalLength);
    car.direction = -1;
  } else if (car.distanceAlong < 0) {
    car.distanceAlong = -car.distanceAlong;
    car.direction = 1;
  }
  let low = 0;
  let high = car.cumulative.length - 2;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (car.cumulative[middle + 1] < car.distanceAlong) low = middle + 1;
    else high = middle;
  }
  const start = car.cumulative[low];
  const length = Math.max(0.001, car.cumulative[low + 1] - start);
  const ratio = THREE.MathUtils.clamp((car.distanceAlong - start) / length, 0, 1);
  const a = car.points[low];
  const b = car.points[low + 1];
  car.model.position.set(THREE.MathUtils.lerp(a.x, b.x, ratio), 0.03, THREE.MathUtils.lerp(a.z, b.z, ratio));
  car.model.rotation.y = Math.atan2((b.x - a.x) * car.direction, (b.z - a.z) * car.direction);
}

function createBoat() {
  const root = new THREE.Group();
  root.name = 'coastal speedboat';
  const hullMaterial = new THREE.MeshStandardMaterial({ color: '#f0eee3', roughness: 0.34, metalness: 0.14 });
  const accentMaterial = new THREE.MeshStandardMaterial({ color: '#ed8d65', roughness: 0.36, metalness: 0.16 });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: '#183543', roughness: 0.28, metalness: 0.12 });
  const glassMaterial = new THREE.MeshPhysicalMaterial({ color: '#80bdc7', roughness: 0.18, metalness: 0.08, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const hull = new THREE.Mesh(new THREE.ConeGeometry(1.05, 4.7, 10, 1), hullMaterial);
  hull.rotation.x = Math.PI / 2;
  hull.position.y = 0.18;
  hull.castShadow = true;
  root.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.19, 2.45), accentMaterial);
  deck.position.set(0, 0.52, -0.18);
  deck.castShadow = true;
  root.add(deck);
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.48, 0.65), darkMaterial);
  cockpit.position.set(0, 0.79, 0.18);
  root.add(cockpit);
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.55), glassMaterial);
  windshield.position.set(0, 1.08, 0.52);
  windshield.rotation.x = -0.32;
  root.add(windshield);
  const seatMaterial = new THREE.MeshStandardMaterial({ color: '#dbb994', roughness: 0.83 });
  for (const z of [-0.62, 0.08]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.13, 0.38), seatMaterial);
    seat.position.set(0, 0.83, z);
    root.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.43, 0.12), seatMaterial);
    back.position.set(0, 1.08, z - 0.14);
    root.add(back);
  }
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.68, 0.73, -1.5),
          new THREE.Vector3(side * 0.77, 0.83, -0.7),
          new THREE.Vector3(side * 0.67, 0.78, 0.7),
          new THREE.Vector3(side * 0.3, 0.66, 1.8),
        ]),
        24,
        0.025,
        6,
        false,
      ),
      hullMaterial,
    );
    root.add(rail);
  }
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.45, 0.46), darkMaterial);
  motor.position.set(0, 0.42, -2.05);
  root.add(motor);
  root.position.set(2700, -0.03, -24);
  scene.add(root);
  return { root, position: root.position, dispose() {
    root.traverse((object) => {
      object.geometry?.dispose();
      if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
      else object.material?.dispose();
    });
    root.removeFromParent();
  } };
}

function createStore() {
  const exterior = new THREE.Group();
  exterior.position.set(25, 0, 9);
  const facade = new THREE.Mesh(new THREE.BoxGeometry(11, 5.6, 8), new THREE.MeshStandardMaterial({ color: '#d8c6a9', roughness: 0.86 }));
  facade.position.y = 2.8;
  facade.castShadow = true;
  facade.receiveShadow = true;
  exterior.add(facade);
  const windowMaterial = new THREE.MeshPhysicalMaterial({ color: '#6aa3a3', roughness: 0.14, metalness: 0.12, transparent: true, opacity: 0.76 });
  for (const x of [-3.35, 3.35]) {
    const window = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.25, 0.12), windowMaterial);
    window.position.set(x, 2.45, 4.03);
    exterior.add(window);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.7, 0.18), new THREE.MeshStandardMaterial({ color: '#24464b', roughness: 0.36 }));
  door.position.set(0, 1.45, 4.07);
  exterior.add(door);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.78, 0.22), new THREE.MeshStandardMaterial({ color: '#f29b70', emissive: '#b84532', emissiveIntensity: 0.9, roughness: 0.4 }));
  sign.position.set(0, 4.18, 4.13);
  exterior.add(sign);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 96;
  const context = signCanvas.getContext('2d');
  context.fillStyle = '#172d38';
  context.fillRect(0, 0, signCanvas.width, signCanvas.height);
  context.fillStyle = '#ffbd91';
  context.font = '700 52px sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('SUNSET MARKET', 256, 50);
  const signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(6.7, 0.62), new THREE.MeshBasicMaterial({ map: signTexture, transparent: true }));
  label.position.set(0, 4.18, 4.27);
  exterior.add(label);
  scene.add(exterior);

  const interior = new THREE.Group();
  const roomX = -9200;
  interior.position.set(roomX, 0, 0);
  const roomMat = new THREE.MeshStandardMaterial({ color: '#d5c6ab', roughness: 0.94, side: THREE.DoubleSide });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 20), new THREE.MeshStandardMaterial({ color: '#6e6555', roughness: 0.92 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.03;
  interior.add(floor);
  for (const [x, y, z, width, height, depth] of [
    [0, 2.6, -10, 24, 5.2, 0.3],
    [-12, 2.6, 0, 0.3, 5.2, 20],
    [12, 2.6, 0, 0.3, 5.2, 20],
    [0, 2.6, 10, 24, 5.2, 0.3],
    [0, 5.2, 0, 24, 0.25, 20],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), roomMat);
    wall.position.set(x, y, z);
    interior.add(wall);
  }
  const shelfMat = new THREE.MeshStandardMaterial({ color: '#4e3f35', roughness: 0.82 });
  const productMats = ['#d8664f', '#e3b951', '#73a69a', '#b37e9e'].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.44 }));
  for (const x of [-7, -2.5, 2.5, 7]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.2, 4.5), shelfMat);
    shelf.position.set(x, 1.15, -1.9);
    interior.add(shelf);
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < 3; column += 1) {
        const product = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.35 + (column % 2) * 0.12, 0.38), productMats[(row + column) % productMats.length]);
        product.position.set(x - 0.42 + column * 0.42, 0.48 + row * 0.56, -4 + column * 0.06);
        interior.add(product);
      }
    }
  }
  const counter = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.05, 1.25), new THREE.MeshStandardMaterial({ color: '#b47c55', roughness: 0.72 }));
  counter.position.set(0, 0.62, 6);
  interior.add(counter);
  const interiorLight = new THREE.PointLight('#ffd29e', 42, 32, 2);
  interiorLight.position.set(0, 4.3, 1);
  interior.add(interiorLight);
  const ceilingLight = new THREE.Mesh(new THREE.BoxGeometry(8, 0.12, 0.22), new THREE.MeshStandardMaterial({ color: '#ffe9be', emissive: '#ffd49b', emissiveIntensity: 1.3 }));
  ceilingLight.position.set(0, 4.85, 0);
  interior.add(ceilingLight);
  scene.add(interior);
  interior.visible = false;
  return { exterior, interior, roomX };
}

function handleKey(event, down) {
  const key = event.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
  if (down) keys.add(key); else keys.delete(key);
  if (!down || event.repeat || !active) return;
  if (key === 'e') toggleVehicle();
  if (key === 'f') toggleSwim();
  if (key === 'b') toggleBoat();
  if (key === 'i') toggleStore();
  if (key === 'h') triggerHeat();
  if (key === 'escape' && pointerLocked) document.exitPointerLock();
}
window.addEventListener('keydown', (event) => handleKey(event, true));
window.addEventListener('keyup', (event) => handleKey(event, false));
document.addEventListener('pointerlockchange', () => { pointerLocked = document.pointerLockElement === renderer.domElement; });
renderer.domElement.addEventListener('click', () => {
  if (active && !pointerLocked) renderer.domElement.requestPointerLock?.();
});
window.addEventListener('mousemove', (event) => {
  if (!active || !pointerLocked || startLayer.classList.contains('visible')) return;
  cameraYaw -= event.movementX * 0.0025;
  cameraPitch = THREE.MathUtils.clamp(cameraPitch - event.movementY * 0.0017, -0.18, 0.72);
});
startButton.addEventListener('click', async () => {
  active = true;
  startLayer.classList.add('hidden');
  renderer.domElement.focus();
  try {
    await audio.start();
    hasStartedAudio = true;
  } catch (error) {
    hud.showMessage(`Audio unavailable: ${error.message}`, 6500);
  }
  renderer.domElement.requestPointerLock?.();
});

function toggleVehicle() {
  if (!vehicles) return;
  if (inBoat || inStore) {
    hud.showMessage('Exit your current activity first.');
    return;
  }
  if (!inVehicle) {
    if (player.position.distanceTo(vehicles.position) > 16) {
      vehicles.position.copy(player.position).add(new THREE.Vector3(1.4, 0, 0.8));
      vehicles.root.position.copy(vehicles.position);
    }
    inVehicle = true;
    avatar.root.visible = false;
    message = 'Vehicle acquired — the city is waiting.';
    hud.showMessage(message);
    return;
  }
  inVehicle = false;
  const side = new THREE.Vector3(1.8, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), vehicles.heading);
  player.position.copy(vehicles.position).add(side);
  player.position.y = 0;
  player.heading = vehicles.heading;
  avatar.root.visible = true;
  player.velocity.set(0, 0, 0);
  hud.showMessage('Back on foot. Keep moving.');
}

function toggleSwim() {
  if (inVehicle || inBoat || inStore) {
    hud.showMessage('Leave the vehicle before entering the water.');
    return;
  }
  if (!player.swimming && player.position.x < 2600) {
    hud.showMessage('Head east to reach the waterline.');
    return;
  }
  player.swimming = !player.swimming;
  player.position.y = player.swimming ? -0.32 : 0;
  if (!player.swimming) player.position.x = Math.min(player.position.x, 2550);
  hud.showMessage(player.swimming ? 'Swimming. Press F again to return to shore.' : 'Back on dry ground.');
}

function toggleBoat() {
  if (!boat || inVehicle || inStore) {
    hud.showMessage('Head to the waterfront before launching a boat.');
    return;
  }
  if (!inBoat && player.position.x < 2400) {
    hud.showMessage('The marina is east of downtown. Reach the waterline to launch.');
    return;
  }
  inBoat = !inBoat;
  if (inBoat) {
    boat.position.set(Math.max(player.position.x, 2550), -0.03, player.position.z);
    boatHeading = player.heading;
    boatSpeed = 0;
    boat.root.rotation.y = boatHeading;
    player.position.copy(boat.position);
    avatar.root.visible = false;
    hud.showMessage('Coastal speedboat ready. Find open water.');
  } else {
    player.position.set(boat.position.x - 2, 0, boat.position.z);
    player.heading = boatHeading;
    avatar.root.visible = true;
    hud.showMessage('Back on shore.');
  }
}

function toggleStore() {
  if (!store || inVehicle || inBoat) {
    hud.showMessage('Leave the vehicle before entering a store.');
    return;
  }
  if (!inStore && player.position.distanceTo(store.exterior.position) > 24) {
    hud.showMessage('Find the Sunset Market storefront to go inside.');
    return;
  }
  inStore = !inStore;
  if (inStore) {
    storeExitPosition.copy(player.position);
    store.interior.visible = true;
    player.position.set(store.roomX, 0, 5);
    player.velocity.set(0, 0, 0);
    avatar.root.visible = true;
    wanted = 0;
    policeHeat = 0;
    if (audio && hasStartedAudio) audio.setSiren(false);
    hud.showMessage('Sunset Market — press I to return to the street.');
  } else {
    store.interior.visible = false;
    player.position.copy(storeExitPosition);
    hud.showMessage('Back on the street.');
  }
}

function triggerHeat() {
  wanted = Math.min(5, wanted + 1);
  policeHeat = Math.max(policeHeat, 35);
  hud.showMessage('Dispatch is watching. Lose the tail.');
  if (audio && hasStartedAudio) audio.setSiren(true);
}

function updatePlayer(dt, elapsed) {
  input.forward = keys.has('w') || keys.has('arrowup');
  input.backward = keys.has('s') || keys.has('arrowdown');
  input.left = keys.has('a') || keys.has('arrowleft');
  input.right = keys.has('d') || keys.has('arrowright');
  input.handbrake = keys.has(' ');

  if (inBoat && boat) {
    const throttle = Number(input.forward) - Number(input.backward);
    boatSpeed = THREE.MathUtils.damp(boatSpeed, throttle * 17, throttle ? 2.2 : 1.2, dt);
    const steer = Number(input.right) - Number(input.left);
    boatHeading += steer * Math.min(Math.abs(boatSpeed) / 8, 1) * dt * 0.92 * Math.sign(boatSpeed || 1);
    boat.position.x += Math.sin(boatHeading) * boatSpeed * dt;
    boat.position.z += Math.cos(boatHeading) * boatSpeed * dt;
    boat.root.rotation.y = boatHeading;
    boat.root.position.y = -0.03 + Math.sin(elapsed * 2.2) * 0.025;
    player.position.copy(boat.position);
    player.heading = boatHeading;
    if (audio && hasStartedAudio) audio.setEngine(boatSpeed);
  } else if (inVehicle && vehicles) {
    vehicles.update(dt, input);
    player.position.copy(vehicles.position);
    player.heading = vehicles.heading;
    if (audio && hasStartedAudio) audio.setEngine(vehicles.speed);
    if (Math.abs(vehicles.speed) > 24) policeHeat = Math.min(55, policeHeat + dt * 0.09);
  } else {
    const move = new THREE.Vector3(
      Number(input.right) - Number(input.left),
      0,
      Number(input.backward) - Number(input.forward),
    );
    if (move.lengthSq()) {
      move.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraYaw);
      const speed = player.swimming ? 2.7 : (keys.has('shift') ? 7.8 : 4.65);
      player.velocity.x = THREE.MathUtils.damp(player.velocity.x, move.x * speed, 8, dt);
      player.velocity.z = THREE.MathUtils.damp(player.velocity.z, move.z * speed, 8, dt);
      player.heading = Math.atan2(-move.x, -move.z);
    } else {
      player.velocity.x = THREE.MathUtils.damp(player.velocity.x, 0, 9, dt);
      player.velocity.z = THREE.MathUtils.damp(player.velocity.z, 0, 9, dt);
    }
    if (keys.has(' ') && player.onGround && !player.swimming) {
      player.velocity.y = 6.1;
      player.onGround = false;
    }
    if (!player.onGround && !player.swimming) {
      player.velocity.y -= 15 * dt;
      player.position.y += player.velocity.y * dt;
      if (player.position.y <= 0) {
        player.position.y = 0;
        player.velocity.y = 0;
        player.onGround = true;
      }
    }
    player.position.x += player.velocity.x * dt;
    player.position.z += player.velocity.z * dt;
    avatar.root.position.copy(player.position);
    avatar.root.rotation.y = player.heading;
    const stride = Math.sin(elapsed * (keys.has('shift') ? 13 : 9)) * Math.min(0.48, Math.hypot(player.velocity.x, player.velocity.z) * 0.08);
    avatar.limbs[0].rotation.x = stride;
    avatar.limbs[2].rotation.x = -stride;
    avatar.limbs[1].rotation.x = -stride * 0.68;
    avatar.limbs[3].rotation.x = stride * 0.68;
    avatar.root.position.y += Math.abs(stride) * 0.12;
    if (player.swimming) player.position.y = -0.32 + Math.sin(elapsed * 2.7) * 0.08;
  }
}

function updatePolice(dt, elapsed) {
  if (wanted > 0) {
    policeHeat = Math.max(0, policeHeat - dt);
    const target = inVehicle ? vehicles.position : player.position;
    for (const [i, unit] of policeUnits.entries()) {
      const desired = new THREE.Vector3(target.x + Math.sin(elapsed * 0.3 + i * 2) * (8 + i * 3), 0, target.z + Math.cos(elapsed * 0.27 + i * 2) * (10 + i * 3));
      const delta = desired.sub(unit.root.position);
      const distance = delta.length();
      if (distance > 0.01) {
        const heading = Math.atan2(-delta.x, -delta.z);
        unit.root.rotation.y = THREE.MathUtils.damp(unit.root.rotation.y, heading, 2.7, dt);
        unit.speed = THREE.MathUtils.damp(unit.speed, distance > 12 ? 18 + wanted * 4 : 7, 1.4, dt);
        unit.root.position.addScaledVector(delta.normalize(), Math.min(distance, unit.speed * dt));
      }
      unit.lights.visible = Math.sin(elapsed * 11 + unit.phase) > 0;
    }
  } else {
    policeUnits.forEach((unit) => { unit.lights.visible = false; });
  }
  if (policeHeat <= 0 && wanted > 0) {
    wanted = Math.max(0, wanted - dt * 0.025);
    if (wanted === 0 && audio && hasStartedAudio) audio.setSiren(false);
  }
}

function updateCamera(dt) {
  const target = inBoat ? boat.position.clone() : inVehicle ? vehicles.position.clone() : player.position.clone();
  target.y += inBoat ? 1.8 : inVehicle ? 1.3 : (player.swimming ? 0.6 : 1.35);
  const distance = inBoat ? 13 : inVehicle ? 11.5 : 7.8;
  const horizontal = Math.cos(cameraPitch) * distance;
  const desired = new THREE.Vector3(
    target.x + Math.sin(cameraYaw) * horizontal,
    target.y + Math.sin(cameraPitch) * distance + 1.6,
    target.z + Math.cos(cameraYaw) * horizontal,
  );
  camera.position.lerp(desired, 1 - Math.exp(-5.3 * dt));
  camera.lookAt(target);
}

function updateHud(now, dt) {
  if (!hud || now - lastHudUpdate < 90) return;
  lastHudUpdate = now;
  const pos = inVehicle ? vehicles.position : player.position;
  const geo = city?.worldToGeo ? city.worldToGeo(pos.x, pos.z) : null;
  const clockString = `${String(Math.floor(gameTime) % 24).padStart(2, '0')}:${String(Math.floor((gameTime % 1) * 60)).padStart(2, '0')}`;
  if (Math.abs(pos.x) > 2700) currentDistrict = 'BISCAYNE BAY';
  else if (pos.z < -900) currentDistrict = 'WYNWOOD / DESIGN DISTRICT';
  else if (pos.x < -1200) currentDistrict = 'LITTLE HAVANA';
  else currentDistrict = 'DOWNTOWN MIAMI';
  hud.update({
    speed: inVehicle ? Math.abs(vehicles.speed) * 2.23694 : inBoat ? Math.abs(boatSpeed) * 2.23694 : Math.hypot(player.velocity.x, player.velocity.z) * 2.23694,
    wanted: Math.ceil(wanted),
    district: currentDistrict,
    clock: clockString,
    weather: player.swimming ? 'COASTAL' : 'CLEAR',
    mapSource: city?.offline ? 'offline' : 'openstreetmap',
    inVehicle: inVehicle || inBoat,
    vehicleLabel: inBoat ? 'BOAT' : inVehicle ? 'DRIVING' : player.swimming ? 'SWIMMING' : 'ON FOOT',
    swimming: player.swimming,
    objective: wanted > 0 ? 'BREAK LINE OF SIGHT' : 'FREE ROAM · FIND YOUR OWN WAY',
    coordinates: geo ? `${geo.lat.toFixed(4)}° N  ${Math.abs(geo.lon).toFixed(4)}° W` : '',
    heading: ((Math.PI - (inVehicle ? vehicles.heading : player.heading)) * 180 / Math.PI + 360) % 360,
    map: {
      player: { x: pos.x, z: pos.z },
      roads: city?.mapRoads || [],
      bounds: city?.bounds ? {
        minX: city.bounds.minX,
        maxX: city.bounds.maxX,
        minY: city.bounds.minZ,
        maxY: city.bounds.maxZ,
      } : undefined,
      police: policeUnits.map((unit) => ({ x: unit.root.position.x, z: unit.root.position.z })),
      heading: ((Math.PI - (inVehicle ? vehicles.heading : player.heading)) * 180 / Math.PI + 360) % 360,
    },
  });
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.045);
  const elapsed = clock.elapsedTime;
  if (active) {
    gameTime = (gameTime + dt * 0.028) % 24;
    updatePlayer(dt, elapsed);
    updatePolice(dt, elapsed);
    trafficCars.forEach((car) => updateTrafficCar(car, dt));
    updateCamera(dt);
    people?.update(dt, inVehicle ? vehicles.position : player.position);
    updateHud(performance.now(), dt);
    sun.position.x = Math.cos((gameTime / 24) * Math.PI * 2) * 350;
    sun.position.z = Math.sin((gameTime / 24) * Math.PI * 2) * 210;
    sun.intensity = THREE.MathUtils.lerp(0.28, 3.2, THREE.MathUtils.smoothstep(Math.sin((gameTime - 6) / 12 * Math.PI), -0.2, 0.8));
    scene.fog.color.set(gameTime < 6 || gameTime > 19 ? '#34485f' : '#b7dbe8');
    renderer.toneMappingExposure = gameTime < 6 || gameTime > 19 ? 0.82 : 1.08;
  } else {
    camera.position.x = Math.sin(elapsed * 0.055) * 5;
    camera.position.z = 16 + Math.cos(elapsed * 0.055) * 4;
    camera.position.y = 8.5 + Math.sin(elapsed * 0.08) * 0.5;
    camera.lookAt(0, 1.2, 0);
  }
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.setSize(innerWidth, innerHeight);
});

window.addEventListener('beforeunload', () => {
  city?.dispose?.();
  people?.dispose?.();
  vehicles?.dispose?.();
  audio?.dispose?.();
  hud?.dispose?.();
  boat?.dispose?.();
  trafficCars.forEach((car) => {
    scene.remove(car.model);
    car.materials.forEach((material) => material.dispose());
  });
  renderer.dispose();
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
