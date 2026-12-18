// Main scene: a whole high-floor studio on the Bund — corner desk, living area (sofa / TV / glass case), record wall, fridge —
// real models + lighting + post-processing + interaction
import { THREE, V3, C, B, RB, CY, add, group, pickable, std, canvasTex, toast } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { state, WEATHERS, toggle, cycleRGB, setWeather, followClock, onChange, changed, nowHour } from './state.js';
import { apps, screens, hooks, syncIpad, game, tvVideo } from './apps.js';
import * as D from './devices.js';
import * as L from './living.js';
import * as music from './music.js';
import { createOutside } from './outside.js';

const $ = id => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ================= Renderer / post-processing =================
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio, 1.25);
renderer.setPixelRatio(pixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Shadows are ~60% of a frame and the room is mostly still: re-render them only when something that casts them moves (see shadowCheck)
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
const movers = [];
renderer.toneMapping = THREE.AgXToneMapping;
$('stage').appendChild(renderer.domElement);
RectAreaLightUniformsLib.init();

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

const camera = new THREE.PerspectiveCamera(48, 1, 0.02, 400);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, 1, 1);
gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.5, scale: 1.1, samples: 16 });
// Transparent glass got written into the AO depth as a solid wall, laying a grey veil over the view through it: keep it out of the AO pass
const aoHide = gtao.overrideVisibility.bind(gtao);
gtao.overrideVisibility = () => { aoHide(); scene.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.material.transparent) o.visible = false; }); };
composer.addPass(gtao);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.55, 0.92));
composer.addPass(new OutputPass());

// ================= Asset loading =================
const manager = new THREE.LoadingManager();
// Loading screen: a build log driven by the real downloads (one line per model / material / sky image), then the GPU warm-up
const NAMES = {
  wood_floor: '木地板', painted_plaster_wall: '墙面乳胶漆', white_oak_veneer: '橡木桌面', wool_boucle: '羊毛圈绒面料', rough_linen: '亚麻布料',
  desk_lamp_arm_01: '摇臂台灯', pachira_aquatica_01: '发财树', calathea_orbifolia_01: '桌面绿植', book_encyclopedia_set_01: '书架上的书',
  office_notepads: '便签本', rubber_duck_toy: '小黄鸭', gamepad: '游戏手柄', modern_wooden_cabinet: '唱片柜', coffee_table_round_01: '大理石茶几',
  potted_plant_02: '落地盆栽', night: '外滩夜景全景', night_hi: '陆家嘴高清夜景', day: '白天天际线', day_mask: '天空遮罩',
};
const VERB = { tex: '铺设材质', models: '组装', sky: '加载窗外' };
// The loading screen itself lives in loader.js (it starts before three.js arrives); here we feed it the real progress
const { log: logLine } = window.LOADER, setProgress = f => window.LOADER.progress(f), groups = new Map();
const groupOf = url => { const m = String(url).match(/assets\/(tex|models|sky)\/([^/.]+)/); return m && { key: m[2], text: `${VERB[m[1]]} · ${NAMES[m[2]] || m[2]}` }; };
const itemStart = manager.itemStart.bind(manager), itemEnd = manager.itemEnd.bind(manager), itemError = manager.itemError.bind(manager);
const onItem = (url, d, fail) => {
  const g = groupOf(url);
  if (!g) return;
  if (!groups.has(g.key)) groups.set(g.key, { n: 0, done: logLine(g.text) });
  const e = groups.get(g.key);
  e.n += d;
  if (fail) e.done('err');
  else if (e.n === 0) { e.done(); window.LOADER.part(g.key); }  // its outline draws itself on the blueprint
};
manager.itemStart = url => { onItem(url, 1); itemStart(url); };
manager.itemEnd = url => { onItem(url, -1); itemEnd(url); };
manager.itemError = url => { onItem(url, 0, true); itemError(url); };
manager.onProgress = (_, done, total) => setProgress((done / total) * 0.85);
manager.onLoad = () => warmUp().then(() => { logLine('房间就绪')(); window.LOADER.finish(); });
window.LOADER.engineReady();  // three.js loaded: this module is running
const texLoader = new THREE.TextureLoader(manager);
// Big images on GitHub Pages sometimes fail mid-download (the window then showed only the sky mask: a grey skyline).
// Retry up to twice, straight from the error callback so the manager never sees a moment with nothing pending.
const rawLoad = texLoader.load.bind(texLoader);
texLoader.load = (url, onLoad, onProgress, onError) => {
  const tex = new THREE.Texture();
  const attempt = n => rawLoad(n ? `${url}?retry=${n}` : url, t => { tex.image = t.image; tex.needsUpdate = true; onLoad?.(tex); }, onProgress,
    e => (n < 2 ? attempt(n + 1) : onError?.(e)));
  attempt(0);
  return tex;
};
const gltfLoader = new GLTFLoader(manager);
const maxAniso = renderer.capabilities.getMaxAnisotropy();
function pbr(name, repeat, extra = {}) {
  const t = (f, srgb) => {
    const x = texLoader.load(`assets/tex/${name}/${f}`);
    x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.repeat.set(repeat, repeat);
    x.anisotropy = maxAniso;
    if (srgb) x.colorSpace = THREE.SRGBColorSpace;
    return x;
  };
  const arm = t('arm.jpg');
  return new THREE.MeshStandardMaterial({ map: t('diff.jpg', true), normalMap: t('nor.jpg'), roughnessMap: arm, aoMap: arm, metalness: 0, ...extra });
}
// keep: Poly Haven models often pack several variants side by side; keep only the nodes whose names match it, moved back to the origin
function loadModel(name, place, keep) {
  gltfLoader.load(`assets/models/${name}/${name}.gltf`, r => {
    if (keep) for (const c of [...r.scene.children]) { if (keep.test(c.name)) c.position.set(0, c.position.y, 0); else r.scene.remove(c); }
    r.scene.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    place(r.scene);
    renderer.shadowMap.needsUpdate = true;
  });
}
// Rotate first, then put the bounding box's bottom center at (x, y, z); height rescales to that height
function placeAt(m, x, y, z, ry = 0, height) {
  m.rotation.y = ry;
  room.add(m);
  m.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(m);
  if (height) { m.scale.multiplyScalar(height / (box.max.y - box.min.y)); m.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(m); }
  m.position.x += x - (box.min.x + box.max.x) / 2;
  m.position.y += y - box.min.y;
  m.position.z += z - (box.min.z + box.max.z) / 2;
  m.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(m);
}
// The bbox center of a tree is wherever its leaves lean: put the bottom of the trunk (its lowest vertices) at (x, y, z) instead
function seatTrunk(m, x, y, z) {
  m.updateMatrixWorld(true);
  const v = new V3(), pts = [];
  let minY = Infinity;
  m.traverse(o => {
    if (!o.isMesh || !/bark/.test(o.material.name)) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push(v.clone()); minY = Math.min(minY, v.y); }
  });
  const base = pts.filter(p => p.y < minY + 0.04);
  if (!base.length) return;
  const c = base.reduce((a, p) => a.add(p), new V3()).divideScalar(base.length);
  m.position.add(new V3(x - c.x, y - minY, z - c.z));
  m.updateMatrixWorld(true);
}
// Compile every shader and upload every texture up front: otherwise the first time something new turns into view, the frame hitches
async function warmUp() {
  let done = logLine('编译着色器 · 材质与灯光');
  setProgress(0.88);
  try { await renderer.compileAsync(scene, camera); } catch { /* older drivers: shaders compile lazily instead */ }
  done();
  done = logLine('渲染阴影 · 台灯、窗光与吊灯');
  setProgress(0.94);
  // Tiny parts (key legends, screws, can tabs) don't need to cast shadows: fewer draws whenever shadows re-render
  const ws = new V3();
  scene.traverse(o => {
    if (!o.isMesh || !o.castShadow) return;
    o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere();
    if (o.geometry.boundingSphere.radius * o.getWorldScale(ws).x < 0.02) o.castShadow = false;
  });
  renderer.shadowMap.needsUpdate = true;
  done();
  done = logLine('上传贴图到显卡');
  setProgress(0.97);
  await new Promise(r => setTimeout(r, 30));  // let the log line paint before the (blocking) uploads
  scene.traverse(o => {
    for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'metalnessMap']) if (m[k]) renderer.initTexture(m[k]);
  });
  done();
}

// Plain white emulsion: no plaster stains, just a faint surface texture so it doesn't look like plastic
const paint = color => pbr('painted_plaster_wall', 0.45, { color, map: null, aoMap: null, roughnessMap: null, roughness: 0.92, normalScale: new THREE.Vector2(0.1, 0.1) });
const M = {
  floor: pbr('wood_floor', 0.55),
  wall: paint(0xf4f3f0),
  ceil: paint(0xffffff),
  oak: pbr('white_oak_veneer', 0.8),
  rug: pbr('wool_boucle', 1.4, { color: 0xc9c0b2, map: null }),
  rug2: pbr('wool_boucle', 2.2, { color: 0x8c8478, map: null }),
  boucle: pbr('wool_boucle', 3.0, { color: 0xe3ddd2, map: null }),
  pillow: pbr('rough_linen', 2.0, { color: 0xb8643c }),
  linen: pbr('rough_linen', 2.0, { color: 0xf1ece3, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
  fabric: pbr('rough_linen', 3.0, { color: 0x3a3b40 }),
  white: std(0xf5f4f1, { roughness: 0.45 }),
  steel: std(0x1c1c1e, { roughness: 0.4, metalness: 0.75 }),
  frame: std(0x26272a, { roughness: 0.4, metalness: 0.6 }),
  stone: std(0xe9e6e0, { roughness: 0.3 }),
};

// ================= Room (closed; desk corner = back wall z=0 + window wall x=0) =================
const room = new THREE.Group();
scene.add(room);
const RX = 6.4, RZ = 6.0, H = 2.8, DY = 0.75;
// Floor-to-ceiling glass along the left wall: you're high up, looking down on the Huangpu
const WZ0 = 1.0, WZ1 = 5.6, WY0 = 0.08, WY1 = 2.66, WZM = (WZ0 + WZ1) / 2, WYM = (WY0 + WY1) / 2;

// Walls use ShapeGeometry so UVs are in meters and texture density matches everywhere
function rectShape(u0, v0, u1, v1, holes = []) {
  const s = new THREE.Shape();
  s.moveTo(u0, v0); s.lineTo(u1, v0); s.lineTo(u1, v1); s.lineTo(u0, v1); s.closePath();
  for (const [a, b, c, d] of holes) { const h = new THREE.Path(); h.moveTo(a, b); h.lineTo(a, d); h.lineTo(c, d); h.lineTo(c, b); h.closePath(); s.holes.push(h); }
  const g = new THREE.ShapeGeometry(s);
  g.setAttribute('uv1', g.attributes.uv);
  return g;
}
const plane = (geo, mat) => add(geo, mat, 0, 0, 0, room);
plane(rectShape(0, -RZ, RX, 0).rotateX(-Math.PI / 2), M.floor);
plane(rectShape(0, 0, RX, RZ).rotateX(Math.PI / 2).translate(0, H, 0), M.ceil);
plane(rectShape(0, 0, RX, H), M.wall);
plane(rectShape(-RZ, 0, 0, H, [[-WZ1, WY0, -WZ0, WY1]]).rotateY(Math.PI / 2), M.wall);
plane(rectShape(0, 0, RZ, H).rotateY(-Math.PI / 2).translate(RX, 0, 0), M.wall);
plane(rectShape(-RX, 0, 0, H).rotateY(Math.PI).translate(0, 0, RZ), M.wall);
for (const [w, x, z, ry] of [[RX, RX / 2, 0.006, 0], [WZ0, 0.006, WZ0 / 2, Math.PI / 2], [RZ - WZ1, 0.006, (RZ + WZ1) / 2, Math.PI / 2], [RZ, RX - 0.006, RZ / 2, Math.PI / 2], [RX, RX / 2, RZ - 0.006, 0]]) {
  add(B(w, 0.08, 0.012), M.white, x, 0.04, z, room).rotation.y = ry;
}
for (const [w, x, z, ry] of [[RX, RX / 2, 0.006, 0], [RZ, 0.006, RZ / 2, Math.PI / 2], [RZ, RX - 0.006, RZ / 2, Math.PI / 2], [RX, RX / 2, RZ - 0.006, 0]]) {
  add(B(w, 0.03, 0.012), M.white, x, H - 0.015, z, room).rotation.y = ry;
}

// Window: wall-thickness reveal, black aluminum mullions, a low stone sill, a sheer curtain at the far end
const T = 0.22;
add(B(T, 0.02, WZ1 - WZ0), M.stone, -T / 2 + 0.03, WY0 - 0.01, WZM, room);
add(B(T, 0.02, WZ1 - WZ0), M.white, -T / 2, WY1 + 0.01, WZM, room);
add(B(T, WY1 - WY0, 0.02), M.white, -T / 2, WYM, WZ0 - 0.01, room);
add(B(T, WY1 - WY0, 0.02), M.white, -T / 2, WYM, WZ1 + 0.01, room);
const FX = -0.12;
for (const [h, w, y] of [[0.06, WZ1 - WZ0, WY0 + 0.03], [0.05, WZ1 - WZ0, WY1 - 0.025]]) add(B(0.07, h, w), M.frame, FX, y, WZM, room);
for (let i = 0; i <= 4; i++) add(B(0.07, WY1 - WY0, i % 4 ? 0.05 : 0.06), M.frame, FX, WYM, WZ0 + ((WZ1 - WZ0) * i) / 4 + (i === 0 ? 0.03 : i === 4 ? -0.03 : 0), room);
add(B(0.07, 0.04, WZ1 - WZ0), M.frame, FX, 0.42, WZM, room);  // low transom: a safety rail you'd find on a high floor
const glassGeo = new THREE.PlaneGeometry(WZ1 - WZ0, WY1 - WY0).rotateY(Math.PI / 2);
const glassHit = add(glassGeo, new THREE.MeshBasicMaterial({ visible: false }), FX, WYM, WZM, room, false);
add(B(0.03, 0.03, RZ - 0.3), M.frame, 0.12, H - 0.05, RZ / 2, room, false);
{
  const geo = new THREE.PlaneGeometry(0.36, H - 0.12, 40, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 38) * 0.03 + Math.sin(p.getX(i) * 11) * 0.015);
  geo.computeVertexNormals();
  geo.setAttribute('uv1', geo.attributes.uv);
  add(geo, M.linen, 0.13, (H - 0.12) / 2 + 0.02, WZ1 + 0.2, room).rotation.y = Math.PI / 2;
}

// Door + light switch (right wall, near the front corner)
const DZ = 4.5;
add(B(0.05, 2.1, 0.06), M.white, RX - 0.025, 1.05, DZ - 0.03, room);
add(B(0.05, 2.1, 0.06), M.white, RX - 0.025, 1.05, DZ + 0.91, room);
add(B(0.05, 0.06, 1.0), M.white, RX - 0.025, 2.13, DZ + 0.44, room);
const door = group(RX - 0.02, 0, DZ, room);
add(RB(0.04, 2.06, 0.88, 0.004), std(0xece9e3, { roughness: 0.5 }), 0, 1.03, 0.44, door);
for (const s of [-1, 1]) {  // lever handle on a round rose, both faces
  add(CY(0.026, 0.026, 0.008, 32).rotateZ(Math.PI / 2), D.MAT.darkAlu, s * 0.024, 1.0, 0.8, door);
  add(CY(0.008, 0.008, 0.05, 16).rotateZ(Math.PI / 2), D.MAT.darkAlu, s * 0.05, 1.0, 0.8, door);
  add(RB(0.016, 0.016, 0.13, 0.006), D.MAT.darkAlu, s * 0.072, 1.0, 0.75, door);
  add(CY(0.012, 0.012, 0.006, 24).rotateZ(Math.PI / 2), D.MAT.darkAlu, s * 0.023, 0.92, 0.8, door);  // key escutcheon
}
for (const y of [0.25, 1.05, 1.85]) add(CY(0.007, 0.007, 0.1, 12), D.MAT.darkAlu, -0.022, y, 0.004, door);  // hinges
for (const [y, h] of [[0.5, 0.72], [1.45, 0.92]]) add(RB(0.004, h, 0.66, 0.002), std(0xcfcac1, { roughness: 0.6 }), -0.022, y, 0.44, door, false);  // shaker panels
add(B(0.6, 2.2, 1.2), std(0x1a1816, { roughness: 1 }), RX + 0.4, 1.1, DZ + 0.44, room, false);
const sw = add(RB(0.012, 0.086, 0.086, 0.004), M.white, RX - 0.006, 1.25, DZ - 0.25, room);
pickable(sw, '电灯开关 · 主灯', () => toast(toggle('ceil') ? '主灯 开' : '主灯 关'));
pickable(door, '门', () => { door.userData.open ^= 1; });

// ================= Corner desk: back wing + left wing, curved inner corner =================
const DD = 0.7, BL = 2.1, LL = 1.95, R = 0.55, TOP = 0.028;
const deskShape = new THREE.Shape();
deskShape.moveTo(0, 0); deskShape.lineTo(BL, 0); deskShape.lineTo(BL, DD); deskShape.lineTo(DD + R, DD);
deskShape.absarc(DD + R, DD + R, R, -Math.PI / 2, -Math.PI, true);
deskShape.lineTo(DD, LL); deskShape.lineTo(0, LL); deskShape.closePath();
const deskGeo = new THREE.ExtrudeGeometry(deskShape, { depth: TOP - 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 3, curveSegments: 48 });
deskGeo.rotateX(Math.PI / 2);
deskGeo.setAttribute('uv1', deskGeo.attributes.uv);
add(deskGeo, M.oak, 0, DY - 0.002, 0, room);
function legFrame(a, b) {
  const len = a.distanceTo(b), mid = a.clone().lerp(b, 0.5);
  const f = group(mid.x, 0, mid.z, room);
  f.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
  for (const s of [-1, 1]) add(RB(0.05, DY - TOP, 0.05, 0.004), M.steel, (s * (len - 0.06)) / 2, (DY - TOP) / 2, 0, f);
  add(RB(len, 0.04, 0.05, 0.004), M.steel, 0, DY - TOP - 0.02, 0, f);
  add(RB(len + 0.04, 0.02, 0.06, 0.004), M.steel, 0, 0.01, 0, f);
}
legFrame(new V3(BL - 0.05, 0, 0.06), new V3(BL - 0.05, 0, DD - 0.06));
legFrame(new V3(0.06, 0, LL - 0.05), new V3(DD - 0.06, 0, LL - 0.05));
add(RB(0.05, DY - TOP, 0.05, 0.004), M.steel, 0.06, (DY - TOP) / 2, 0.06, room);

// ================= Desk devices (facing the corner: N = corner diagonal pointing toward the room, Tg = to the user's right) =================
const N = new V3(Math.SQRT1_2, 0, Math.SQRT1_2), Tg = new V3(Math.SQRT1_2, 0, -Math.SQRT1_2);
const at = (d, s, y = DY) => N.clone().multiplyScalar(d).addScaledVector(Tg, s).setY(y);
const FACE = Math.PI / 4;

const vesa = [];
for (const [id, s, toe] of [['works', -0.318, 0.17], ['about', 0.318, -0.17]]) {
  const { g, s: scr } = D.makeMonitor(id, apps[id]);
  g.position.copy(at(0.74, s, DY + 0.43));
  g.rotation.y = FACE + toe;
  room.add(g);
  pickable(g, apps[id].title, () => focusScreen(scr));
  vesa.push(g.position.clone().add(new V3(Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y)).multiplyScalar(-0.05)));
}
D.makeMonitorArm(room, at(0.16, 0), vesa);

const ipad = D.makeIpad(apps.ipad);
ipad.g.position.copy(at(0.92, 0));
ipad.g.rotation.y = FACE;
room.add(ipad.g);
pickable(ipad.g, apps.ipad.title, () => focusScreen(ipad.s));

const deskMat = add(RB(0.9, 0.003, 0.36, 0.0015), std(0x2b2d31, { roughness: 0.95 }), 0, 0, 0, room);
deskMat.position.copy(at(1.04, 0.07, DY + 0.0015));
deskMat.rotation.y = FACE;
const kb = D.makeKeyboard();
kb.g.position.copy(at(1.07, -0.04, DY + 0.003));
kb.g.rotation.y = FACE;
room.add(kb.g);
const pressKey = k => { k.userData.p = 1; };
const keyOf = o => (o.userData.key ? o : o.parent?.userData.key ? o.parent : kb.keys[(Math.random() * kb.keys.length) | 0]);
pickable(kb.g, '键盘 · 敲一下（打字也会动）', o => pressKey(keyOf(o)));
const mouse = D.makeMouse();
mouse.g.position.copy(at(1.05, 0.29, DY + 0.003));
mouse.g.rotation.y = FACE - 0.12;
room.add(mouse.g);
pickable(mouse.g, '鼠标', () => { mouse.g.userData.c = 1; });

const mac = D.makeMacBook(apps.mac);
mac.g.position.set(0.37, DY, 1.55);
mac.g.rotation.y = Math.PI / 2 - 0.35;
room.add(mac.g);
pickable(mac.g, () => (state.macOpen ? 'MacBook · 点屏幕进终端，点机身合上' : 'MacBook · 点一下打开'), o => {
  let onLid = false;
  for (let p = o; p; p = p.parent) if (p === mac.lid) onLid = true;
  if (state.macOpen && onLid) focusScreen(mac.s);
  else toast(toggle('macOpen') ? '打开 MacBook' : '合上 MacBook');
});

const pc = D.makePC();
pc.g.position.set(1.78, DY, 0.3);
room.add(pc.g);
pickable(pc.g, '主机 · 切换灯效', () => toast(`灯效：${cycleRGB()}`));

const chair = D.makeChair(M.fabric);
chair.position.copy(at(1.72, 0.04, 0));
chair.rotation.y = FACE + 0.12;
room.add(chair);
pickable(chair, '椅子 · 转一圈', () => { chair.userData.spin = Math.PI * 2; });

const mug = D.makeMug();
mug.position.set(1.42, DY + 0.006, 0.56);
room.add(mug);
pickable(mug, '咖啡 · 还热着', () => toast('喝一口，继续干活'));

const rug = add(RB(2.2, 0.012, 1.6, 0.005), M.rug, 0, 0, 0, room);
rug.position.copy(at(1.85, 0, 0.006));
rug.rotation.y = FACE;

add(RB(0.95, 0.03, 0.22, 0.004), M.oak, 1.68, 1.62, 0.11, room);  // Floating shelf above the PC

// Wall clock (back wall, right of the neon sign)
const clockTex = canvasTex(512, 512, g => {
  g.fillStyle = '#fbfaf8'; g.fillRect(0, 0, 512, 512);
  g.translate(256, 256); g.fillStyle = '#222';
  for (let i = 0; i < 60; i++) { const big = i % 5 === 0; g.save(); g.rotate((i / 60) * Math.PI * 2); g.fillRect(big ? -4 : -1.5, -236, big ? 8 : 3, big ? 34 : 14); g.restore(); }
  g.font = '500 46px "Helvetica Neue",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillText(i, Math.sin(a) * 168, -Math.cos(a) * 168); }
  g.font = '18px Arial'; g.fillStyle = '#888'; g.fillText('QUARTZ', 0, 80);
});
const clk = group(4.85, 1.95, 0.02, room);
add(new THREE.TorusGeometry(0.16, 0.012, 16, 64), D.MAT.darkAlu, 0, 0, 0, clk);
add(new THREE.CircleGeometry(0.155, 64), std(0xffffff, { map: clockTex, roughness: 0.5 }), 0, 0, -0.005, clk, false);
const hand = (len, wid, mat, z) => { const p = group(0, 0, z, clk); add(B(wid, len, 0.002), mat, 0, len / 2 - 0.02, 0, p, false); return p; };
add(new THREE.SphereGeometry(0.4, 48, 12, 0, Math.PI * 2, 0, 0.4).rotateX(Math.PI / 2).translate(0, 0, -0.37), D.MAT.glass, 0, 0, 0, clk, false);  // domed glass
add(CY(0.006, 0.006, 0.006, 16).rotateX(Math.PI / 2), D.MAT.black, 0, 0, 0.008, clk, false);
const hHand = hand(0.09, 0.008, D.MAT.black, 0.0), mHand = hand(0.135, 0.005, D.MAT.black, 0.002), sHand = hand(0.14, 0.0018, std(0xc8402a), 0.004);
pickable(clk, '时钟 · 让窗外回到现实时间', () => { followClock(); toast('窗外回到现实时间'); });

// Wall sockets (double, with switch), a ceiling smoke detector: the small things real rooms have
const socketTex = canvasTex(256, 128, (c, w, h) => {
  c.fillStyle = '#f7f6f3'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#2a2a2a';
  for (const x of [72, 184]) { c.fillRect(x - 22, 36, 6, 22); c.fillRect(x + 16, 36, 6, 22); c.save(); c.translate(x - 8, 82); c.rotate(0.5); c.fillRect(-3, -10, 6, 20); c.restore(); c.save(); c.translate(x + 8, 82); c.rotate(-0.5); c.fillRect(-3, -10, 6, 20); c.restore(); }
});
function socket(x, y, z, ry) {
  const s = group(x, y, z, room);
  s.rotation.y = ry;
  add(RB(0.172, 0.086, 0.01, 0.004), M.white, 0, 0, 0.005, s, false);
  add(new THREE.PlaneGeometry(0.16, 0.078), std(0xffffff, { map: socketTex, roughness: 0.45 }), 0, 0, 0.0102, s, false);
}
socket(1.0, 0.3, 0, 0); socket(3.25, 0.3, 0, 0); socket(RX, 0.3, 3.75, -Math.PI / 2); socket(4.75, 0.3, RZ, Math.PI); socket(1.2, 0.3, RZ, Math.PI);
const smoke = group(3.2, H, 3.0, room);
add(CY(0.055, 0.06, 0.035, 40), M.white, 0, -0.0175, 0, smoke);
add(CY(0.003, 0.003, 0.002, 12), std(0x111111, { emissive: 0xff2020, emissiveIntensity: 1.5 }), 0.03, -0.036, 0, smoke, false);
const mugCoaster = L.makeCoaster();
mugCoaster.position.set(1.42, DY, 0.56);
room.add(mugCoaster);

// ================= Coding corner: neon sign, rubber duck =================
const neon = L.makeNeon();
neon.g.position.set(3.25, 1.85, 0);
room.add(neon.g);
// Its power cord drops straight down to the socket below, with a small inline transformer
D.rod(new V3(3.3, 1.64, 0.012), new V3(3.3, 0.6, 0.012), 0.0025, M.white, room);
D.rod(new V3(3.3, 0.6, 0.012), new V3(3.27, 0.34, 0.014), 0.0025, M.white, room);
add(RB(0.04, 0.07, 0.025, 0.006), M.white, 3.3, 0.66, 0.015, room);
pickable(neon.g, '霓虹灯 · 开关', () => toast(toggle('neon') ? '霓虹灯 开' : '霓虹灯 关'));
const neonLight = new THREE.PointLight(0xc070ff, 0.6, 3.2, 2);
neonLight.position.set(3.25, 1.85, 0.35);
scene.add(neonLight);
let duck = null;
loadModel('rubber_duck_toy', m => {
  placeAt(m, ...at(0.86, -0.5).toArray(), FACE + 0.6, 0.085);
  duck = m;
  movers.push(m);
  pickable(m, '小黄鸭 · 调试专用', () => { m.userData.q = 1; music.squeak(); toast('小黄鸭调试法：把 bug 讲给它听'); });
});

// ================= Living area: sofa → TV wall (right wall) =================
// Upholstery needs sheen (the soft rim light real fabric has) — a plain standard material reads as plastic
const cloth = (base, color, sheenColor, normal = 0.9) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.92, normalMap: base.normalMap, normalScale: new THREE.Vector2(normal, normal), sheen: 1, sheenRoughness: 0.55, sheenColor });
const sofa = L.makeSofa(cloth(M.boucle, 0xe6e0d4, 0xffffff), cloth(M.pillow, 0xb4603a, 0xffc9a8, 0.6), cloth(M.boucle, 0x7d8b6a, 0xdfe8cf));
sofa.position.set(3.05, 0, 2.7);
sofa.rotation.y = Math.PI / 2;
room.add(sofa);
pickable(sofa, '沙发 · 坐下看电视', () => goZone('tv'));
add(RB(3.0, 0.012, 2.3, 0.005), M.rug2, 4.35, 0.006, 2.7, room);

const media = L.makeMediaConsole(M.oak);
media.g.position.set(RX - 0.22, 0, 2.7);
media.g.rotation.y = -Math.PI / 2;
room.add(media.g);
const tv = L.makeTV(apps.tv);
tv.g.position.set(RX - 0.045, 1.28, 2.7);
tv.g.rotation.y = -Math.PI / 2;
room.add(tv.g);
pickable(tv.g, () => (state.tvGame ? '电视 · 点开玩 Bug Runner' : '电视 · 看我的 AI 视频'), () => focusScreen(tv.s));
const soundbar = L.makeSoundbar();
soundbar.position.set(RX - 0.05, 0.93, 2.7);
soundbar.rotation.y = -Math.PI / 2;
room.add(soundbar);
const consoleBox = L.makeConsole();
consoleBox.g.position.set(RX - 0.24, media.top, 3.25);
consoleBox.g.rotation.y = -Math.PI / 2;
room.add(consoleBox.g);
const toggleGame = () => { toast(toggle('tvGame') ? '游戏模式 · 点电视就能玩' : '电视切回 AI 视频'); if (pad) pad.userData.lift = 1; };
pickable(consoleBox.g, '游戏机 · 切到游戏', toggleGame);
// A real video on the TV when data.js has one: muted in the room, with sound in the overlay
const vids = window.SITE.videos || [];
let vidEl = null, vidTex = null;
function loadTvVideo() {
  const v = vids[tvVideo.i];
  if (!v?.src) { vidEl?.pause(); vidEl = null; return; }
  vidEl ??= Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, crossOrigin: 'anonymous' });
  vidEl.src = v.src;
  vidEl.play().catch(() => {});
  vidTex ??= new THREE.VideoTexture(vidEl);
  vidTex.colorSpace = THREE.SRGBColorSpace;
}
loadTvVideo();
const tvCanvasTex = tv.s.mat.emissiveMap;

let pad = null;
loadModel('coffee_table_round_01', m => {
  const b = placeAt(m, 4.45, 0, 2.7, 0, 0.36);
  const top = b.max.y;
  const remote = L.makeRemote(); remote.position.set(4.68, top, 2.45); remote.rotation.y = 0.5;
  const coaster = L.makeCoaster(); coaster.position.set(4.25, top, 2.98);
  const can = L.makeCan('COLA', '#c8102e', '#fff'); can.position.set(4.25, top + 0.006, 2.98); can.rotation.y = 2;
  const books = L.makeBooks([[0.24, 0.17, 0.022, 0x2f4858, 0.1], [0.21, 0.15, 0.018, 0xc8532c, -0.08], [0.19, 0.14, 0.03, 0xe8e1d3, 0.15]]); books.position.set(4.65, top, 2.95);
  room.add(remote, coaster, can, books);
  renderer.shadowMap.needsUpdate = true;
  loadModel('gamepad', p => {
    placeAt(p, 4.4, b.max.y, 2.62, 2.2);
    pad = p;
    movers.push(p);
    p.userData.y0 = p.position.y;
    pickable(p, () => (state.tvGame ? '手柄 · 放下，电视切回视频' : '手柄 · 拿起来打游戏'), toggleGame);
  });
});

// ================= Glass display case (Douyin plaque, trophy, games) =================
const cabinet = L.makeDisplayCase();
cabinet.g.position.set(RX - 0.23, 0, 0.8);
cabinet.g.rotation.y = -Math.PI / 2;
room.add(cabinet.g);
const plaque = L.makePlaque();
plaque.position.set(0, cabinet.shelves[2] + 0.004, 0.0);
cabinet.g.add(plaque);
const dy = window.SITE.douyin || {};
pickable(plaque, `抖音 · 粉丝 ${dy.followers || '10,000+'}`, () => { if (dy.link) window.open(dy.link, '_blank', 'noopener'); else toast(`抖音粉丝 ${dy.followers || '10,000+'} · 谢谢每一位关注`); });
const trophy = L.makeTrophy();
trophy.position.set(-0.2, cabinet.shelves[1] + 0.004, 0);
const cube = L.makeCube();
cube.position.set(0.18, cabinet.shelves[1] + 0.004, 0.03);
const cases = L.makeGameCases();
cases.position.set(0, cabinet.shelves[0] + 0.004, 0);
const keycaps = L.makeKeycaps();
keycaps.position.set(0.02, cabinet.shelves[1] + 0.004, 0.08);
const frame = L.makePhotoFrame();
frame.position.set(-0.24, cabinet.shelves[2] + 0.004, 0.02);
frame.rotation.y = 0.35;
const tower = L.makeTowerModel();
tower.position.set(0.18, 0.14, 0);
cabinet.g.add(trophy, cube, cases, keycaps, frame, tower);
pickable(cabinet.g, '收藏柜 · 打开看看', () => { cabinet.door.userData.open ^= 1; if (zone !== 'collect') goZone('collect'); });

// ================= Record wall (front wall) + turntable on the cabinet =================
const tracks = music.tracks;
const recWall = group(2.7, 0, RZ, room);
recWall.rotation.y = Math.PI;  // local +z points into the room
const CAB_H = 0.68;
loadModel('modern_wooden_cabinet', m => { placeAt(m, 2.7, 0, RZ - 0.27, Math.PI); pickable(m, '唱片柜 · 去看看唱片', () => goZone('records')); });
const tt = L.makeTurntable();
tt.g.position.set(0.05, CAB_H, 0.27);
recWall.add(tt.g);
pickable(tt.g, () => (music.player.index < 0 ? '唱片机 · 点墙上的唱片来放' : music.player.playing ? '唱片机 · 暂停' : '唱片机 · 继续'), () => { if (music.player.index >= 0) music.pause(); else toast('点墙上的一张唱片'); });
const speakers = [-0.85, 0.85].map(x => { const s = L.makeSpeaker(); s.g.position.set(x, CAB_H, 0.27); s.g.rotation.y = -x * 0.15; recWall.add(s.g); return s; });
for (const y of [1.3, 1.76]) {
  add(RB(1.2, 0.02, 0.09, 0.004), M.oak, 0, y, 0.045, recWall);
  add(RB(1.2, 0.035, 0.012, 0.003), M.oak, 0, y + 0.017, 0.086, recWall);
}
add(RB(0.56, 0.02, 0.07, 0.004), M.oak, -1.62, 1.12, 0.035, recWall);
add(RB(0.56, 0.03, 0.01, 0.003), M.oak, -1.62, 1.135, 0.066, recWall);
const records = tracks.map((tr, i) => {
  if (i < 6) {
    const { sleeve, disc } = L.makeSleeve(tr, i);
    const home = new V3(-0.38 + (i % 3) * 0.38, (i < 3 ? 1.76 : 1.3) + 0.01 + 0.157, 0.05);
    sleeve.position.copy(home);
    sleeve.rotation.x = -0.1;
    recWall.add(sleeve);
    disc.visible = false;
    room.add(disc);
    pickable(sleeve, () => `黑胶 · ${tr.title} — ${tr.artist}${music.player.index === i ? '（再点停止）' : ''}`, () => playTrack(i));
    return { kind: 'vinyl', tr, obj: sleeve, disc, home };
  }
  const { g, disc } = L.makeCD(tr, i);
  const k = i - 6, home = new V3(-1.8 + k * 0.17, 1.13 + 0.062, 0.03);
  g.position.copy(home);
  g.rotation.x = -0.12;
  recWall.add(g);
  pickable(g, () => `CD · ${tr.title} — ${tr.artist}${music.player.index === i ? '（再点停止）' : ''}`, () => playTrack(i));
  return { kind: 'cd', tr, obj: g, disc, home };
});

// Small tween helper: every record/CD animation is a chain of these
const tweens = [];
const tween = (dur, fn) => new Promise(done => tweens.push({ t: 0, dur: reduce ? 0.01 : dur, fn, done }));
const bez = (a, b, c, d, t) => { const u = 1 - t; return a.clone().multiplyScalar(u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t); };
let busy = false, armTarget = 0, spin = 0, playT = 0;

// The disc's pose inside its sleeve (standing up, facing the room) and on the platter (lying flat)
function sleevePose(r) {
  r.obj.updateWorldMatrix(true, false);
  const q = r.obj.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));
  return { p: r.obj.getWorldPosition(new V3()), q };
}
function platterPose() {
  tt.platter.updateWorldMatrix(true, false);
  return { p: tt.platter.localToWorld(new V3(0, tt.discY - 0.092 + 0.001, 0)), q: tt.platter.getWorldQuaternion(new THREE.Quaternion()) };
}
async function flyDisc(r, from, to, lift) {
  const up = new V3(0, lift, 0);
  await tween(1.5, e => {
    r.disc.position.copy(bez(from.p, from.p.clone().add(up), to.p.clone().add(new V3(0, 0.3, 0)), to.p, e));
    r.disc.quaternion.slerpQuaternions(from.q, to.q, THREE.MathUtils.smoothstep(e, 0.15, 0.85));
  });
}
async function startTrack(i) {
  const r = records[i];
  if (r.kind === 'vinyl') {
    await tween(0.3, e => { r.obj.position.z = r.home.z + 0.07 * e; r.obj.rotation.x = -0.1 + 0.25 * e; });
    const from = sleevePose(r);
    r.disc.position.copy(from.p);
    r.disc.quaternion.copy(from.q);
    r.disc.visible = true;
    const fly = flyDisc(r, from, platterPose(), 0.42);
    tween(0.5, e => { r.obj.position.z = r.home.z + 0.07 * (1 - e); r.obj.rotation.x = 0.15 - 0.25 * e; });
    await fly;
    tt.platter.attach(r.disc);
    armTarget = -0.48;
    playT = 0;
    await tween(0.6, () => {});
  } else {
    r.disc.visible = true;
    await tween(0.6, e => {
      r.obj.position.set(r.home.x, r.home.y + 0.07 * e, r.home.z + 0.12 * e);
      r.obj.rotation.x = -0.12 + 0.12 * e;
      r.disc.position.set(0.085 * e, 0, 0.012);
    });
  }
  music.play(i);
}
async function endTrack() {
  const i = music.player.index;
  if (i < 0) return;
  music.stop();
  const r = records[i];
  if (r.kind === 'vinyl') {
    armTarget = 0;
    await tween(0.5, () => {});
    room.attach(r.disc);
    const to = sleevePose(r);
    await flyDisc(r, { p: r.disc.position.clone(), q: r.disc.quaternion.clone() }, to, 0.3);
    r.disc.visible = false;
  } else {
    await tween(0.45, e => {
      r.obj.position.set(r.home.x, r.home.y + 0.07 * (1 - e), r.home.z + 0.12 * (1 - e));
      r.obj.rotation.x = -0.12 * e;
      r.disc.position.set(0.085 * (1 - e), 0, 0.012);
    });
    r.disc.visible = false;
  }
}
async function playTrack(i) {
  if (busy) return;
  busy = true;
  const same = music.player.index === i;
  await endTrack();
  if (!same) await startTrack(i);
  busy = false;
}

// Now-playing bar
const np = $('np');
music.player.onchange = () => {
  const p = music.player, tr = tracks[p.index];
  np.hidden = p.index < 0;
  if (!tr) return;
  np.querySelector('b').textContent = tr.title;
  np.querySelector('small').textContent = `${tr.artist} · ${records[p.index].kind === 'vinyl' ? '黑胶' : 'CD'}${p.playing ? '' : ' · 已暂停'}`;
  np.querySelector('[data-np=pause]').textContent = p.playing ? '暂停' : '继续';
};
np.onclick = e => {
  const k = e.target.closest('button')?.dataset.np;
  if (k === 'pause') music.pause();
  if (k === 'next') playTrack((music.player.index + 1) % tracks.length);
  if (k === 'stop' && !busy) { busy = true; endTrack().then(() => { busy = false; }); }
};

// ================= Retro fridge (front wall, near the door) =================
const fridge = L.makeFridge();
fridge.g.position.set(5.35, 0, RZ - 0.33);
fridge.g.rotation.y = Math.PI;
room.add(fridge.g);
pickable(fridge.g, () => (fridge.g.userData.open ? '冰箱 · 关上' : '冰箱 · 来罐可乐？'), () => { if ((fridge.g.userData.open ^= 1)) toast('冰的，拿一罐'); });

// ================= Real models (Poly Haven CC0) =================
let lampModel = null;
const plants = [];
loadModel('desk_lamp_arm_01', m => { placeAt(m, 0.2, DY, 1.05, -Math.PI * 0.25); lampModel = m; pickable(m, '台灯 · 开关', () => toast(toggle('lamp') ? '台灯 开' : '台灯 关')); placeLampLight(); });
const pot = D.makePot();
pot.position.set(0.55, 0, RZ - 0.55);  // front-left corner: out of the way of the window view
room.add(pot);
loadModel('pachira_aquatica_01', m => { placeAt(m, 0.55, 0.3, RZ - 0.55, 0, 1.35); seatTrunk(m, 0.55, 0.27, RZ - 0.55); plants.push(m); movers.push(m); pickable(m, '发财树 · 摸一下', () => { m.userData.w = 1; }); }, /_b$/);
loadModel('calathea_orbifolia_01', m => { placeAt(m, 1.3, DY, 0.17, 0.4, 0.36); plants.push(m); movers.push(m); pickable(m, '绿植 · 摸一下', () => { m.userData.w = 1; }); }, /_b$/);
loadModel('potted_plant_02', m => { placeAt(m, RX - 0.42, 0, 4.0, 0.6, 0.95); plants.push(m); movers.push(m); pickable(m, '绿植 · 摸一下', () => { m.userData.w = 1; }); });
loadModel('book_encyclopedia_set_01', m => { placeAt(m, 1.62, 1.635, 0.11, 0, 0.26); pickable(m, '书架 · 我写的文章', () => openShelf()); });
loadModel('office_notepads', m => placeAt(m, 0.48, DY, 1.1, 0.5), /yellow_pad/);

movers.push(door, fridge.main, fridge.freezer, cabinet.door, chair, mac.lid, ...records.flatMap(r => (r.kind === 'vinyl' ? [r.obj, r.disc] : [r.obj])));  // not spinning CDs / the slowly moving tonearm: they'd force a shadow update every frame

// ================= Lights =================
const hemi = new THREE.HemisphereLight(0xdfe8f5, 0x6b5a48, 0.15);
const sun = new THREE.DirectionalLight(0xfff1dc, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.02;
sun.target.position.set(2.8, 0.6, 3.0);
const winLight = new THREE.RectAreaLight(0xffffff, 4, WZ1 - WZ0, WY1 - WY0);
winLight.position.set(0.02, WYM, WZM);
winLight.lookAt(3, WYM, WZM);
scene.add(hemi, sun, sun.target, winLight);

// Recessed ceiling downlights: one casts shadows, the others are fill
const downMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2df, emissiveIntensity: 0 });
const downs = [[1.2, 1.2], [3.4, 2.7], [1.3, 4.4], [5.3, 1.3], [4.6, 4.7]].map(([x, z], i) => {
  add(new THREE.TorusGeometry(0.055, 0.008, 8, 32).rotateX(Math.PI / 2), M.white, x, H - 0.004, z, room, false);
  add(new THREE.CircleGeometry(0.05, 32).rotateX(Math.PI / 2), downMat, x, H - 0.006, z, room, false);
  const s = new THREE.SpotLight(0xfff0dc, 0, 0, 0.95, 0.85, 2);
  s.position.set(x, H - 0.02, z);
  s.target.position.set(x, 0, z);
  if (i === 0) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0005; }
  scene.add(s, s.target);
  return s;
});

const lampLight = new THREE.SpotLight(0xffb05a, 0, 0, 0.8, 0.65, 2);  // warm 2700K-ish
const lampGlow = new THREE.PointLight(0xffa64d, 0, 1.6, 2);
scene.add(lampGlow);
let bulbMat = null;
lampLight.castShadow = true;
lampLight.shadow.mapSize.set(1024, 1024);
lampLight.shadow.bias = -0.001;
lampLight.shadow.camera.near = 0.12;  // the light sits inside the lamp's own shade: skip it, or the shade shadows its own beam
scene.add(lampLight, lampLight.target);
function placeLampLight() {
  // The lamp head is near the highest point, out at the end of the arm: put the light just below the top of the bounding box
  const b = new THREE.Box3().setFromObject(lampModel);
  lampLight.position.set(b.max.x - 0.06, b.max.y - 0.06, (b.min.z + b.max.z) / 2 + 0.05);
  // The model has its own bulb material: make it glow and put the lights right at the bulb
  lampModel.traverse(o => {
    if (o.isMesh && /_light$/.test(o.material.name)) {
      bulbMat = o.material = o.material.clone();
      bulbMat.emissive = new C(0xffb866);
      o.castShadow = false;
      lampLight.position.copy(new THREE.Box3().setFromObject(o).getCenter(new V3()));
    }
  });
  lampGlow.position.copy(lampLight.position);
  lampLight.target.position.set(lampLight.position.x + 0.12, DY, lampLight.position.z + 0.18);
}

// Screens light the desk too (RectAreaLight shines along its -z, so flip it to face the user)
room.updateMatrixWorld(true);
const screenLights = ['works', 'about'].map(id => {
  const l = new THREE.RectAreaLight(0xcfdcff, 1.2, 0.58, 0.32);
  const s = screens[id].mesh;
  l.position.copy(s.getWorldPosition(new V3()));
  l.quaternion.copy(s.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI));
  scene.add(l);
  return l;
});

// ================= Outside the window =================
const outside = createOutside(scene, renderer, glassGeo, new V3(FX - 0.01, WYM, WZM), texLoader);
pickable(glassHit, '窗外是外滩 · 点一下换天气', () => {
  const ks = Object.keys(WEATHERS);
  setWeather(ks[(ks.indexOf(state.weather) + 1) % ks.length]);
  toast(`窗外：${WEATHERS[state.weather].label}`);
});

// ================= Camera: look around in place (drag) + walk (WASD / arrows / wheel / click the floor) =================
// Zones: [camera position, look-at target]
const ZONES = {
  home: [new V3(5.55, 1.65, 4.85), new V3(2.0, 0.9, 1.9)],
  desk: [new V3(2.3, 1.5, 2.35), new V3(0.72, 1.0, 0.86)],
  tv: [new V3(2.9, 1.35, 2.7), new V3(6.3, 0.72, 2.7)],
  records: [new V3(2.75, 1.55, 3.75), new V3(2.7, 1.38, 5.95)],
  collect: [new V3(4.45, 1.45, 1.7), new V3(6.2, 1.1, 0.8)],
};
let zone = 'home';
// t* = where the view is heading; the camera eases toward it every frame, so every move glides
const view = { baseFov: 48, tfov: 48, yaw: 0, pitch: 0, tyaw: 0, tpitch: 0, pos: new V3(), tpos: new V3() };
const look = new V3();
const fwd = yaw => new V3(Math.sin(yaw), 0, Math.cos(yaw));
const keepInside = p => p.set(THREE.MathUtils.clamp(p.x, 0.3, RX - 0.3), THREE.MathUtils.clamp(p.y, 0.6, H - 0.25), THREE.MathUtils.clamp(p.z, 0.3, RZ - 0.3));
function setView(pos, target) {
  const d = target.clone().sub(pos);
  view.pos.copy(pos); view.tpos.copy(pos);
  view.yaw = view.tyaw = Math.atan2(d.x, d.z);
  view.pitch = view.tpitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
}
function stepView(dt) {
  const k = 1 - Math.exp(-dt * 9);
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (f || r) {
    view.tfov = view.baseFov;
    const fw = fwd(view.tyaw);
    view.tpos.addScaledVector(fw, f * dt * 1.8).addScaledVector(new V3(-fw.z, 0, fw.x), r * dt * 1.8);
  }
  keepInside(view.tpos);
  view.pos.lerp(view.tpos, k);
  view.yaw += (view.tyaw - view.yaw) * k;
  view.pitch += (view.tpitch - view.pitch) * k;
  if (Math.abs(camera.fov - view.tfov) > 0.01) { camera.fov += (view.tfov - camera.fov) * k; camera.updateProjectionMatrix(); }
  camera.position.copy(view.pos);
  look.copy(view.pos).add(fwd(view.yaw).multiplyScalar(Math.cos(view.pitch)).setY(Math.sin(view.pitch)));
  camera.lookAt(look);
}
const keys = {};
setView(...ZONES.home);
camera.position.copy(view.pos);

// ================= Focus / screen overlay =================
const screenEl = $('screen');
for (const id of Object.keys(apps)) {
  const d = document.createElement('div');
  d.className = `app app-${id}`;
  d.dataset.id = id;
  screenEl.appendChild(d);
}
let mode = 'room', anim = null, active = null, prev = null;
function flyTo(pos, target, done) {
  if (camera.fov !== view.baseFov) { camera.fov = view.tfov = view.baseFov; camera.updateProjectionMatrix(); }
  const dur = THREE.MathUtils.clamp(0.7 + camera.position.distanceTo(pos) * 0.12, 0.8, 1.5);
  anim = { p0: camera.position.clone(), t0: look.clone(), p1: pos, t1: target, t: 0, dur, done };
}
function hideOverlays() {
  if (active) active.app.onHide?.(screenEl.querySelector(`[data-id=${active.id}]`));
  screenEl.classList.remove('on');
  $('shelf').hidden = true;
  active = null;
}
function enterFocus() {
  if (mode === 'room') prev = { pos: camera.position.clone(), target: look.clone() };
  mode = 'focus';
  hideOverlays();
  $('tip').hidden = true;
  document.body.classList.add('focus');
  $('back').hidden = false;
}
function focusScreen(s) {
  if (s.id === 'mac' && !state.macOpen) toggle('macOpen');
  enterFocus();
  // The MacBook lid may still be opening: compute the camera pose from the fully open lid
  if (s.id === 'mac') { mac.lid.rotation.x = -0.3; }
  s.mesh.updateWorldMatrix(true, false);
  const c = s.mesh.getWorldPosition(new V3());
  const n = new V3(0, 0, 1).applyQuaternion(s.mesh.getWorldQuaternion(new THREE.Quaternion()));
  const f = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const d = Math.max(s.h / (2 * f), s.w / (2 * f * camera.aspect)) / 0.86;
  flyTo(c.clone().addScaledVector(n, d), c, () => showScreen(s));
}
function showScreen(s) {
  active = s;
  screenEl.classList.add('on');
  for (const c of screenEl.children) c.classList.toggle('on', c.dataset.id === s.id);
  const el = screenEl.querySelector(`[data-id=${s.id}]`);
  if (!el.dataset.mounted) { s.app.mount(el); el.dataset.mounted = 1; }
  if (s.id === 'ipad') syncIpad();
  placeOverlay();
  s.app.onShow?.(el);
}
function placeOverlay() {
  const s = active, xs = [], ys = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const p = s.mesh.localToWorld(new V3((a * s.w) / 2, (b * s.h) / 2, 0)).project(camera);
    xs.push(((p.x + 1) / 2) * innerWidth);
    ys.push(((1 - p.y) / 2) * innerHeight);
  }
  const l = Math.min(...xs), t = Math.min(...ys), w = Math.max(...xs) - l, h = Math.max(...ys) - t;
  Object.assign(screenEl.style, { left: `${l}px`, top: `${t}px`, width: `${w}px`, height: `${h}px`, fontSize: `${w / s.app.cols}px` });
}
function openShelf() {
  enterFocus();
  flyTo(new V3(2.1, 1.75, 1.6), new V3(1.6, 1.7, 0.1), () => { $('shelf').hidden = false; });
}
function leaveFocus() {
  hideOverlays();
  document.activeElement?.blur();
  document.body.classList.remove('focus');
  $('back').hidden = true;
  mode = 'returning';
}
function goHome() {
  if (mode !== 'focus') return;
  leaveFocus();
  flyTo(prev.pos, prev.target, () => { setView(prev.pos, prev.target); mode = 'room'; });
}
function goZone(k) {
  if (anim) return;
  if (mode === 'focus') leaveFocus();
  zone = k;
  mode = 'returning';
  flyTo(ZONES[k][0], ZONES[k][1], () => { setView(...ZONES[k]); mode = 'room'; });
}
hooks.goHome = goHome;
$('back').onclick = goHome;
document.querySelectorAll('[data-go]').forEach(b => {
  b.onclick = () => {
    const k = b.dataset.go;
    if (ZONES[k]) goZone(k);
    else if (k === 'shelf') openShelf();
    else focusScreen(screens[k]);
  };
});

// ================= Pointer / keyboard =================
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function hitAt(e) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const h of ray.intersectObject(room, true)) {
    if (!h.object.visible || h.object.material?.visible === false && !h.object.userData.pick) continue;
    for (let o = h.object; o; o = o.parent) if (o.userData.pick) return { pick: o.userData.pick, obj: h.object };
    return h.point.y < 0.03 ? { floor: h.point } : null;
  }
  return null;
}
const tip = $('tip'), cv = renderer.domElement, ptrs = new Map();
let downAt = null, dragged = false, pinch = 0, hoverT = 0;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  downAt = [e.clientX, e.clientY];
  dragged = false;
  pinch = 0;
});
cv.addEventListener('pointermove', e => {
  const last = ptrs.get(e.pointerId);
  if (last && mode === 'room' && !anim) {
    const dx = e.clientX - last[0], dy = e.clientY - last[1];
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) dragged = true;
    if (ptrs.size === 1 && dragged) {
      // Drag the world: drag right turns you left, drag down tilts the view up
      const z = camera.fov / view.baseFov;  // slower look while zoomed in
      view.tyaw += dx * 0.0042 * z;
      view.tpitch = THREE.MathUtils.clamp(view.tpitch + dy * 0.0036 * z, -1.1, 0.9);
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) view.tpos.addScaledVector(fwd(view.tyaw), (d - pinch) * 0.006);
      pinch = d;
    }
    tip.hidden = true;
    return;
  }
  if (mode !== 'room' || anim || e.pointerType === 'touch' || performance.now() - hoverT < 60) return;
  hoverT = performance.now();
  const h = hitAt(e);
  tip.hidden = !h?.pick;
  cv.style.cursor = h?.pick ? 'pointer' : h?.floor ? 'crosshair' : '';
  if (h?.pick) {
    const l = h.pick.label;
    tip.textContent = typeof l === 'function' ? l() : l;
    tip.style.left = `${e.clientX + 14}px`;
    tip.style.top = `${e.clientY + 14}px`;
  }
});
const endPtr = e => { ptrs.delete(e.pointerId); if (!ptrs.size) pinch = 0; };
cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('pointerup', e => {
  const wasDrag = dragged || ptrs.size > 1;
  endPtr(e);
  if (!downAt || wasDrag || anim) return;
  if (mode === 'focus') return goHome();
  const h = hitAt(e);
  if (h?.pick) { tip.hidden = true; h.pick.act(h.obj); }
  else if (h?.floor && mode === 'room') view.tpos.set(h.floor.x, view.tpos.y, h.floor.z).addScaledVector(fwd(view.tyaw), -0.5);  // walk there, stopping just short
});
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (mode !== 'room' || anim) return;
  const step = THREE.MathUtils.clamp(-e.deltaY * 0.0025, -0.6, 0.6);
  if (step < 0 && view.tfov < view.baseFov) { view.tfov = Math.min(view.baseFov, view.tfov * (1 - step)); return; }  // zoom back out before walking back
  const before = view.tpos.clone();
  keepInside(view.tpos.addScaledVector(fwd(view.tyaw), step));
  // Up against the window (or any wall) you can't walk further: zoom in instead, like putting your face to the glass with a telephoto
  if (step > 0 && before.distanceTo(view.tpos) < step * 0.5) view.tfov = Math.max(14, view.tfov * (1 - step * 0.8));
}, { passive: false });
const typing = e => e.target.closest?.('input, textarea, [contenteditable]');
addEventListener('keydown', e => {
  if (document.body.classList.contains('text') || typing(e)) return;
  pressKey(kb.keys[(Math.random() * kb.keys.length) | 0]);
  if (e.key === 'Escape') goHome();
  if (mode === 'room' && /^(Key[WASD]|Arrow)/.test(e.code)) { keys[e.code] = true; e.preventDefault(); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pixelRatio);
  composer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
if (camera.aspect < 1) { camera.fov = 62; camera.updateProjectionMatrix(); }
view.baseFov = view.tfov = camera.fov;

onChange(() => screens.mac.redraw());

// Time of day bar (top right): live / day / dusk / night, gliding there instead of jumping
const timeBtns = [...document.querySelectorAll('#timebar [data-t]')];
let timeTween = null;
function markTime() {
  const cur = timeTween ? timeTween.key : state.follow ? 'live' : (timeBtns.find(b => b.dataset.t !== 'live' && Math.abs(+b.dataset.t - state.hour) < 0.3)?.dataset.t ?? '');
  for (const b of timeBtns) b.setAttribute('aria-pressed', b.dataset.t === cur);
}
function goTime(key) {
  const to = key === 'live' ? nowHour() : +key;
  timeTween = { key, from: state.hour, to, t: 0 };
  state.follow = false;
  state.ceil = to < 7 || to > 17.5;  // lights on for dusk and night
  markTime();
  changed();
}
timeBtns.forEach(b => { b.onclick = () => goTime(b.dataset.t); });
onChange(markTime);
markTime();

// ================= Per frame =================
const clock = new THREE.Clock();
const WHITE = new C(1, 1, 1);
const lerpTo = (cur, target, k) => cur + (target - cur) * k;
let uiTimer = 0, tvTimer = 0, first = true;

function update(dt, t) {
  outside.update(dt, t, camera);
  const k = 1 - Math.exp(-dt * 6);
  const { day, dusk, night, env, sunDir, skyCol } = outside;

  // Daylight: window area light + sun (sunny only) + environment
  winLight.color.copy(skyCol).lerp(WHITE, 0.3 * day);
  // RectAreaLight intensity is per unit area: the floor-to-ceiling glass is ~3x the old window, so it needs ~1/3 the intensity
  winLight.intensity = 0.45 + 3.2 * day * (1 - 0.45 * env.cloud) * (1 - 0.5 * env.fog) + (outside.flash || 0) * 9;
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 12);
  sun.intensity = 4.5 * day * (1 - env.cloud) * (1 - env.fog);
  sun.color.setRGB(1, 0.93 - 0.25 * dusk, 0.85 - 0.45 * dusk);
  scene.environmentIntensity = 0.08 + 0.35 * day * (1 - 0.3 * env.cloud);
  hemi.intensity = 0.05 + 0.25 * day;
  renderer.toneMappingExposure = 1.0 + 0.15 * night;

  // Interior lights
  for (const s of downs) s.intensity = lerpTo(s.intensity, state.ceil ? 9 : 0, k);
  downMat.emissiveIntensity = downs[0].intensity / 2.5;
  const lampOn = state.lamp && lampModel ? 1 : 0;
  lampLight.intensity = lerpTo(lampLight.intensity, 10 * lampOn, k);
  lampGlow.intensity = lerpTo(lampGlow.intensity, 0.9 * lampOn, k);
  if (bulbMat) bulbMat.emissiveIntensity = lampLight.intensity * 0.6;
  mac.lid.rotation.x = lerpTo(mac.lid.rotation.x, state.macOpen ? -0.3 : Math.PI / 2 - 0.003, 1 - Math.exp(-dt * 4));
  mac.s.mat.emissiveIntensity = lerpTo(mac.s.mat.emissiveIntensity, state.macOpen ? 0.9 : 0, k);
  const nOn = state.neon ? 1 : 0;
  neon.mat.color.setScalar(lerpTo(neon.mat.color.r, 0.12 + 2.1 * nOn, k));
  neonLight.intensity = lerpTo(neonLight.intensity, 0.6 * nOn, k);

  // RGB
  pc.rgbMats.forEach((m, i) => {
    if (state.rgb === 0) m.emissive.setHSL((t * 0.08 + i * 0.07) % 1, 0.85, 0.55);
    else if (state.rgb === 1) m.emissive.setRGB(1, 1, 1);
    else m.emissive.setRGB(0, 0, 0);
  });
  pc.bladeMats.forEach((m, i) => m.emissive.copy(pc.rgbMats[Math.min(i + 3, pc.rgbMats.length - 1)].emissive));
  pc.light.color.copy(pc.rgbMats[4].emissive);
  pc.light.intensity = state.rgb === 2 ? 0 : 0.25;
  if (state.rgb !== 2 && !reduce) for (const f of pc.fans) f.rotation.z += dt * 14;

  // TV: game (attract mode) / video file / animated title card
  const overlayGame = active?.id === 'tv' && !game.auto;
  if (state.tvGame && !overlayGame) game.step(dt);
  tvTimer -= dt;
  const useVideo = !state.tvGame && vidEl && vidEl.readyState >= 2;
  tv.s.mat.emissiveMap = useVideo ? vidTex : tvCanvasTex;
  if (!useVideo && tvTimer < 0) { tvTimer = state.tvGame ? 1 / 30 : 1 / 15; tv.s.redraw(); }
  if (state.rgb === 2) tv.bias.color.setRGB(0, 0, 0); else tv.bias.color.copy(pc.rgbMats[2].emissive).multiplyScalar(0.55);
  consoleBox.led.emissiveIntensity = lerpTo(consoleBox.led.emissiveIntensity, state.tvGame ? 3 : 0, k);

  // Music: platter spin, tonearm, speaker cones
  const lv = music.level(), playing = music.player.playing && music.player.index >= 0;
  spin = lerpTo(spin, playing && records[music.player.index]?.kind === 'vinyl' ? 3.49 : 0, 1 - Math.exp(-dt * 1.5));
  tt.platter.rotation.y -= spin * dt;
  if (playing && armTarget < 0) { playT += dt; armTarget = -0.48 - Math.min(1, playT / 240) * 0.37; }
  tt.arm.parent.rotation.y = lerpTo(tt.arm.parent.rotation.y, playing || armTarget === 0 ? armTarget : armTarget * 0.9, 1 - Math.exp(-dt * 3));
  tt.arm.rotation.x = lerpTo(tt.arm.rotation.x, playing && armTarget < 0 ? 0 : -0.06, k);
  tt.led.emissiveIntensity = playing ? 2 : 0;
  for (const s of speakers) s.cone.position.z = 0.124 + lv * 0.006 * Math.sin(t * 60);
  for (const r of records) if (r.kind === 'cd' && r.disc.visible && playing && music.player.index === records.indexOf(r)) r.disc.rotation.y += dt * 8;

  // Doors: fridge, glass case
  const fo = fridge.g.userData.open ? 1 : 0;
  fridge.main.rotation.y = lerpTo(fridge.main.rotation.y, 1.75 * fo, 1 - Math.exp(-dt * 4));
  for (const m of fridge.glow) m.emissiveIntensity = lerpTo(m.emissiveIntensity, 0.55 * fo, k);
  cabinet.door.rotation.y = lerpTo(cabinet.door.rotation.y, cabinet.door.userData.open ? -1.6 : 0, 1 - Math.exp(-dt * 4));

  // Small animations
  for (const key of kb.keys) {
    const u = key.userData;
    if (u.p > 0) { u.p = Math.max(0, u.p - dt * 7); key.position.y = u.base - 0.0032 * Math.sin(u.p * Math.PI); }
  }
  if (mouse.g.userData.c > 0) { mouse.g.userData.c = Math.max(0, mouse.g.userData.c - dt * 6); mouse.body.scale.y = 1 - 0.06 * mouse.g.userData.c; }
  if (chair.userData.spin > 0) { const d = Math.min(chair.userData.spin, dt * 5); chair.rotation.y += d; chair.userData.spin -= d; }
  for (const p of plants) if (p.userData.w > 0) { p.userData.w = Math.max(0, p.userData.w - dt * 0.7); p.rotation.z = Math.sin(t * 12) * 0.04 * p.userData.w; }
  if (duck?.userData.q > 0) { const q = (duck.userData.q = Math.max(0, duck.userData.q - dt * 3)); duck.scale.setScalar(duck.userData.s0 ??= duck.scale.x); duck.scale.y *= 1 - 0.3 * Math.sin(q * Math.PI); }
  if (pad) {
    const u = pad.userData;
    if (u.lift > 0) u.lift = Math.max(0, u.lift - dt * 1.2);
    const up = Math.sin((u.lift || 0) * Math.PI);  // lift is unset until the first click: NaN would hide the pad
    pad.position.y = u.y0 + up * 0.12;
    pad.rotation.z = up * 0.25 * Math.sin(t * 9);
  }
  door.rotation.y = lerpTo(door.rotation.y, door.userData.open ? -0.5 : 0, k);
  const n = new Date(), sec = n.getSeconds() + n.getMilliseconds() / 1000;
  sHand.rotation.z = -(sec / 60) * Math.PI * 2;
  mHand.rotation.z = -((n.getMinutes() + sec / 60) / 60) * Math.PI * 2;
  hHand.rotation.z = -(((n.getHours() % 12) + n.getMinutes() / 60) / 12) * Math.PI * 2;

  if (timeTween) {
    const tw = timeTween;
    tw.t = Math.min(1, tw.t + dt / (reduce ? 0.01 : 2.4));
    state.hour = tw.from + (tw.to - tw.from) * ease(tw.t);  // the sky and lights read state.hour every frame
    if (tw.t === 1) { timeTween = null; if (tw.key === 'live') followClock(); else changed(); }
  }
  uiTimer -= dt;
  if (uiTimer < 0) {
    uiTimer = 0.5;
    // "Follow real time" used to freeze at the time the page loaded: keep it moving
    if (state.follow && Math.abs(nowHour() - state.hour) > 0.005) { state.hour = nowHour(); changed(); }
  }
  for (const tw of [...tweens]) {
    tw.t = Math.min(1, tw.t + dt / tw.dur);
    tw.fn(ease(tw.t));
    if (tw.t === 1) { tweens.splice(tweens.indexOf(tw), 1); tw.done(); }
  }
}

// Adaptive quality: if frames stay slow for a few seconds, drop the pixel ratio, then ambient occlusion
let slowT = 0, frames = 0, quality = 2;
function adapt(raw) {
  if (document.hidden || raw > 0.25) return;  // a background tab / throttled frames say nothing about the GPU
  slowT += raw;
  frames++;
  if (slowT < 2) return;
  if (slowT / frames > 1 / 45 && quality > 0) {
    quality--;
    if (quality === 1 && pixelRatio > 1) { pixelRatio = 1; resize(); }
    else { gtao.enabled = false; quality = 0; }
  }
  slowT = frames = 0;
}

// Signature of everything that moves and casts a shadow: when it changes, re-render the shadow maps once
let shadowSig = 0;
function shadowCheck() {
  let sg = sun.position.x * 1.1 + sun.position.y * 1.7 + sun.position.z * 2.3;
  for (const o of movers) sg += o.position.x * 3.1 + o.position.y * 5.3 + o.position.z * 7.7 + o.rotation.x * 11.3 + o.rotation.y * 13.1 + o.rotation.z * 17.9 + o.scale.y * 19.7 + (o.visible ? 23 : 0);
  if (Math.abs(sg - shadowSig) > 1e-5) { shadowSig = sg; renderer.shadowMap.needsUpdate = true; }
}

renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05), t = clock.elapsedTime;
  adapt(raw);
  if (anim) {
    anim.t = Math.min(1, anim.t + dt / (reduce ? 0.01 : anim.dur));
    const e = ease(anim.t);
    camera.position.lerpVectors(anim.p0, anim.p1, e);
    look.lerpVectors(anim.t0, anim.t1, e);
    camera.lookAt(look);
    if (anim.t === 1) { const done = anim.done; anim = null; done?.(); }
  } else if (mode === 'room') stepView(dt);
  if (active && screenEl.classList.contains('on')) placeOverlay();
  update(dt, t);
  shadowCheck();
  composer.render();
  if (first) { first = false; window.__3d = true; }
});

Object.values(screens).forEach(s => s.redraw());
window.__room = { camera, view, scene, state, outside, goZone, playTrack, music, focusScreen, screens, renderer, composer, gtao };  // for debugging
