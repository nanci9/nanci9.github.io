// The rest of the room (meters, origin at the bottom center, front facing +z): sofa, retro fridge, TV + media console + game console,
// glass display case with the Douyin plaque, turntable, speakers, vinyl/CD sleeves, neon sign
import { THREE, V3, FONT, MONO, B, RB, CY, add, group, std, phys, canvasTex } from './util.js';
import { MAT, screenSurface, rod } from './devices.js';

const S = window.SITE;

// ---------------- Sofa (3-seater, boucle) ----------------
// Upholstery block: a dense grid (most rows packed into the rounded edge band) rounded like a rounded box,
// then the top/bottom pushed out in the middle — a filled cushion instead of a plastic brick. Split face normals read as seams.
const clampN = (v, a) => Math.max(-a, Math.min(a, v));
function softBox(w, h, d, r, crown = 0, seg = 18) {
  const sy = Math.max(6, Math.round((seg * h) / Math.max(w, d)) & ~1);
  const geo = new THREE.BoxGeometry(w, h, d, seg, sy, seg);
  const p = geo.attributes.position, v = new V3(), c = new V3();
  const band = (x, half) => { const t = Math.abs(x) / half, q = (half - r) / half; return Math.sign(x) * half * (t < 0.7 ? (t / 0.7) * q : q + ((t - 0.7) / 0.3) * (1 - q)); };
  for (let i = 0; i < p.count; i++) {
    v.set(band(p.getX(i), w / 2), band(p.getY(i), h / 2), band(p.getZ(i), d / 2));
    c.set(clampN(v.x, w / 2 - r), clampN(v.y, h / 2 - r), clampN(v.z, d / 2 - r));
    v.sub(c);
    if (v.lengthSq() > 1e-12) v.setLength(r);
    v.add(c);
    const nx = v.x / (w / 2), nz = v.z / (d / 2);
    v.y += Math.sign(v.y) * crown * h * Math.max(0, 1 - nx * nx) * Math.max(0, 1 - nz * nz);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
// Throw pillow: thick in the middle, thin pinched corners, slightly concave sides
function pillowGeo(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d, 20, 20, 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const nx = p.getX(i) / (w / 2), ny = p.getY(i) / (h / 2), f = Math.sqrt(Math.max(0, (1 - nx * nx) * (1 - ny * ny)));
    p.setXYZ(i, p.getX(i) * (1 - 0.06 * (1 - ny * ny)), p.getY(i) * (1 - 0.06 * (1 - nx * nx)), Math.sign(p.getZ(i)) * (d / 2) * (0.1 + 0.9 * f));
  }
  geo.computeVertexNormals();
  return geo;
}
// Knitted throw draped over the right arm: a cloth strip following the arm's profile, with soft folds
function throwGeo(L) {
  const path = new THREE.CatmullRomCurve3([[L / 2 - 0.36, 0.44], [L / 2 - 0.24, 0.6], [L / 2 - 0.1, 0.655], [L / 2 + 0.02, 0.6], [L / 2 + 0.035, 0.38], [L / 2 + 0.03, 0.16]].map(([x, y]) => new V3(x, y, 0)));
  const geo = new THREE.PlaneGeometry(1, 1, 60, 30), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), t = uv.getY(i), pt = path.getPoint(u), hang = u > 0.62 ? (u - 0.62) / 0.38 : u < 0.2 ? (0.2 - u) / 0.2 : 0;
    const fold = Math.sin(t * 22 + u * 4) * 0.012 * (0.3 + hang) + Math.sin(t * 9) * 0.008;
    p.setXYZ(i, pt.x + fold * (u > 0.5 ? 1 : -0.6), pt.y - hang * 0.05 * Math.sin(t * Math.PI), -0.26 + t * 0.6 + Math.sin(u * 7) * 0.01);
  }
  geo.computeVertexNormals();
  return geo;
}
const knit = canvasTex(256, 256, (c, w, h) => {
  c.fillStyle = '#b98a3e'; c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {   // rows of V stitches
    c.fillStyle = 'rgba(255,230,170,.35)'; c.beginPath(); c.ellipse(x + 5, y + 8, 3.5, 7, 0.45, 0, 7); c.fill();
    c.fillStyle = 'rgba(70,40,10,.35)'; c.beginPath(); c.ellipse(x + 11, y + 8, 3.5, 7, -0.45, 0, 7); c.fill();
  }
}, { repeat: [6, 4] });
export function makeSofa(fab, accent, accent2) {
  const g = new THREE.Group(), L = 2.2, Dp = 0.95, leg = std(0x3b2a1c, { roughness: 0.45 });
  const up = (geo, x, y, z, m = fab) => add(geo, m, x, y, z, g);
  for (const x of [-L / 2 + 0.09, L / 2 - 0.09]) for (const z of [-Dp / 2 + 0.09, Dp / 2 - 0.09]) {
    add(CY(0.02, 0.013, 0.075, 16), leg, x, 0.0375, z, g);
    add(CY(0.0135, 0.0135, 0.004, 16), MAT.darkAlu, x, 0.002, z, g, false);  // brass-ish glide
  }
  up(softBox(L, 0.2, Dp, 0.035, 0.02), 0, 0.17, 0);
  for (const s of [-1, 1]) up(softBox(0.2, 0.56, Dp, 0.07, 0.04), s * (L / 2 - 0.1), 0.35, 0);
  up(softBox(L - 0.38, 0.52, 0.2, 0.06, 0.03), 0, 0.53, -Dp / 2 + 0.1);
  const cw = (L - 0.4) / 3;
  for (let i = 0; i < 3; i++) {
    const x = -L / 2 + 0.2 + cw * (i + 0.5);
    const seat = up(softBox(cw - 0.008, 0.15, 0.66, 0.05, 0.12), x, 0.345, 0.13);
    seat.rotation.z = (i - 1) * 0.006;  // cushions never sit perfectly square
    const back = up(softBox(cw - 0.014, 0.44, 0.2, 0.075, 0.08), x, 0.645, -Dp / 2 + 0.28);
    back.rotation.set(-0.13, (i - 1) * 0.02, 0);
  }
  for (const [x, rz, ry, m] of [[-L / 2 + 0.42, 0.18, 0.25, accent], [L / 2 - 0.45, -0.14, -0.3, accent2]]) {
    const p = add(pillowGeo(0.44, 0.44, 0.16), m, x, 0.64, -Dp / 2 + 0.46, g);
    p.rotation.set(-0.28, ry, rz);
  }
  add(throwGeo(L), std(0xffffff, { map: knit, roughness: 0.95, side: THREE.DoubleSide }), 0, 0, 0.0, g);
  return g;
}

// ---------------- Retro fridge (two doors, opens) ----------------
const magnet = (text, bg, fg) => canvasTex(256, 96, (g, w, h) => {
  g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, 18); g.fill();
  g.fillStyle = fg; g.font = MONO(40); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
});
// Drinks: aluminium can (necked top, rolled base, ring pull), PET bottle, gable-top carton — generic labels, no real brands
const CANS = [['COLA', '#c8102e', '#fff'], ['SODA', '#1d5fa8', '#fff'], ['LEMON', '#f5c400', '#2b2b2b'], ['GREEN TEA', '#2f8f4e', '#fff'],
  ['COLA', '#c8102e', '#fff'], ['ZERO', '#1b1b1b', '#e8e8e8'], ['PEACH', '#f29c74', '#fff'], ['SODA', '#1d5fa8', '#fff']];
const lathe = (pts, mat, seg = 28) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat);
let canAlu;
export function makeCan(text, bg, fg) {
  canAlu ??= std(0xd9dbde, { metalness: 1, roughness: 0.25 });
  const g = new THREE.Group();
  const label = canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = fg; c.globalAlpha = 0.35; c.lineWidth = 6;
    c.beginPath(); for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.72 + Math.sin(x / 20) * 8); c.stroke(); c.globalAlpha = 1;
    c.fillStyle = fg; c.font = `bold ${text.length > 6 ? 26 : 38}px Arial,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w * 0.3, h * 0.42); c.fillText(text, w * 0.8, h * 0.42);
  });
  const body = new THREE.Mesh(CY(0.033, 0.033, 0.088, 28, 1, true), std(0xffffff, { map: label, metalness: 0.45, roughness: 0.3 }));
  body.position.y = 0.059;
  g.add(body);
  g.add(lathe([[0, 0.003], [0.024, 0.0], [0.03, 0.006], [0.033, 0.015]], canAlu));
  const top = lathe([[0.033, 0.103], [0.03, 0.112], [0.0265, 0.118], [0.0275, 0.1205], [0.024, 0.119], [0, 0.118]], canAlu);
  g.add(top);
  add(RB(0.012, 0.0012, 0.02, 0.0006), canAlu, 0, 0.1195, 0.006, g, false);
  g.traverse(o => { o.castShadow = o.receiveShadow = true; });
  return g;
}
function makeBottle(color, fill) {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.03, 0], [0.032, 0.006], [0.032, 0.15], [0.028, 0.175], [0.016, 0.2], [0.013, 0.215], [0.013, 0.225]];
  g.add(lathe(prof, phys(0xeef4f6, { transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide })));
  const liquid = lathe(prof.filter(([, y]) => y <= 0.2 * fill).map(([x, y]) => [x * 0.93, y]).concat([[0, 0.2 * fill]]), std(color, { roughness: 0.15, transparent: true, opacity: 0.85 }));
  g.add(liquid);
  add(CY(0.0145, 0.0145, 0.018, 20), std(0x2a6fd6, { roughness: 0.4 }), 0, 0.232, 0, g);
  add(CY(0.0325, 0.0325, 0.06, 28, 1, true), std(0xffffff, { roughness: 0.5, side: THREE.DoubleSide, map: canvasTex(256, 64, (c, w, h) => { c.fillStyle = color === '#cfe6ee' ? '#1f6fb2' : '#ffffff'; c.fillRect(0, 0, w, h); c.fillStyle = color === '#cfe6ee' ? '#fff' : '#333'; c.font = 'bold 30px Arial'; c.fillText(color === '#cfe6ee' ? 'WATER' : 'JUICE', 20, 44); }) }), 0, 0.09, 0, g, false);
  return g;
}
function makeCarton() {
  const s = new THREE.Shape();
  s.moveTo(-0.035, 0); s.lineTo(0.035, 0); s.lineTo(0.035, 0.17); s.lineTo(0, 0.2); s.lineTo(-0.035, 0.17); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035);
  const tex = canvasTex(128, 256, (c, w, h) => { c.fillStyle = '#f7f7f2'; c.fillRect(0, 0, w, h); c.fillStyle = '#2d6fb7'; c.fillRect(0, h * 0.55, w, h * 0.3); c.fillStyle = '#fff'; c.font = 'bold 30px Arial'; c.fillText('MILK', 22, h * 0.73); });
  const m = new THREE.Mesh(geo, std(0xffffff, { roughness: 0.6, map: tex }));
  geo.computeBoundingBox();
  const uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.07 + 0.5, p.getY(i) / 0.2);  // simple planar mapping for the label
  m.castShadow = m.receiveShadow = true;
  const g = new THREE.Group();
  g.add(m);
  add(B(0.072, 0.012, 0.004), std(0xf7f7f2), 0, 0.205, 0, g);
  return g;
}

export function makeFridge() {
  const g = new THREE.Group(), W = 0.6, D = 0.64, H = 1.52, T = 0.03, BD = D - 0.07, zc = -D / 2 + BD / 2, zf = -D / 2 + BD;
  const paint = phys(0xe9e0cb, { roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 });
  const liner = std(0xf3f5f6, { roughness: 0.4, emissive: 0xfff4e2, emissiveIntensity: 0 });
  const h = H - 0.08;
  for (const s of [-1, 1]) add(B(T, h, BD), paint, s * (W / 2 - T / 2), 0.08 + h / 2, zc, g);
  add(B(W, h, T), paint, 0, 0.08 + h / 2, -D / 2 + T / 2, g);
  add(RB(W, 0.05, BD, 0.02), paint, 0, H - 0.025, zc, g);
  add(B(W, 0.06, BD), paint, 0, 0.11, zc, g);
  const inner = liner.clone();
  inner.side = THREE.BackSide;
  // Liner kept 2 mm off every panel: coplanar faces were z-fighting (the flicker inside)
  add(new THREE.BoxGeometry(W - 2 * T - 0.004, 1.326, BD - T - 0.004), inner, 0, 0.805, zc + T / 2, g, false);
  const split = 1.06;
  add(B(W - 2 * T, 0.04, BD - T), liner, 0, split, zc + T / 2, g);
  const glassShelf = phys(0xdfeff0, { transparent: true, opacity: 0.35, roughness: 0.05 });
  for (const y of [0.45, 0.76]) add(B(W - 2 * T - 0.01, 0.008, BD - 0.06), glassShelf, 0, y, zc, g, false);
  // Top shelf: two rows of cans; middle: bottles; bottom: milk carton + water
  CANS.forEach((c, i) => { const m = makeCan(...c); m.position.set(-0.19 + (i % 4) * 0.075, 0.764, zc + 0.08 - Math.floor(i / 4) * 0.1); m.rotation.y = i * 1.3; g.add(m); });
  [['#f4a024', 0.9], ['#cfe6ee', 0.55], ['#7a1f2b', 0.92]].forEach(([c, fill], i) => { const b = makeBottle(c, fill); b.position.set(-0.17 + i * 0.12, 0.454, zc - 0.02 + (i % 2) * 0.05); g.add(b); });
  const milk = makeCarton(); milk.position.set(0.15, 0.142, zc + 0.02); milk.rotation.y = -0.3; g.add(milk);
  for (let i = 0; i < 2; i++) { const b = makeBottle('#cfe6ee', 0.8); b.position.set(-0.17 + i * 0.09, 0.142, zc + 0.03); g.add(b); }
  for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) for (const z of [-D / 2 + 0.06, zf - 0.04]) add(CY(0.02, 0.016, 0.08, 12), MAT.chrome, x, 0.04, z, g);
  // Doors hinge on the right edge and swing out
  const door = (y0, y1) => {
    const hg = group(W / 2, 0, zf, g), dh = y1 - y0;
    add(RB(W, dh - 0.006, 0.065, 0.03, 5), paint, -W / 2, y0 + dh / 2, 0.0325, hg);
    add(B(W - 0.07, dh - 0.08, 0.01), liner, -W / 2, y0 + dh / 2, -0.004, hg, false);
    rod(new V3(-W + 0.05, y0 + (dh > 0.6 ? dh - 0.42 : 0.08), 0.1), new V3(-W + 0.05, y0 + (dh > 0.6 ? dh - 0.08 : dh - 0.1), 0.1), 0.011, MAT.chrome, hg);
    for (const yy of [y0 + (dh > 0.6 ? dh - 0.42 : 0.08), y0 + (dh > 0.6 ? dh - 0.08 : dh - 0.1)]) add(B(0.014, 0.014, 0.04), MAT.chrome, -W + 0.05, yy, 0.08, hg);
    // magnetic gasket around the door's inner face (seen when it's open)
    const gk = std(0xb8bcbf, { roughness: 0.7 });
    for (const [w, hh, x, y] of [[W - 0.03, 0.014, -W / 2, y0 + 0.012], [W - 0.03, 0.014, -W / 2, y1 - 0.018], [0.014, dh - 0.04, -W + 0.022, y0 + dh / 2], [0.014, dh - 0.04, -0.022, y0 + dh / 2]])
      add(RB(w, hh, 0.012, 0.005), gk, x, y, -0.006, hg, false);
    add(CY(0.012, 0.012, 0.02, 16), MAT.chrome, -0.012, y1 + 0.006, 0.04, hg);   // hinge cap
    return hg;
  };
  const main = door(0.1, split), freezer = door(split + 0.005, H);
  [['git push', '#1f2328', '#7ee787', -0.16, 0.85, 0.12], ['200 OK', '#f2b705', '#222', -0.05, 0.62, -0.1], ['// TODO', '#d1495b', '#fff', -0.24, 0.45, 0.06], ['{ }', '#2b59c3', '#fff', -0.38, 0.72, -0.05]]
    .forEach(([t, bg, fg, x, y, r]) => { const m = add(new THREE.PlaneGeometry(0.11, 0.041), std(0xffffff, { map: magnet(t, bg, fg), roughness: 0.4 }), x, y, 0.0662, main, false); m.rotation.z = r; });
  const badge = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#d8d8d8'; c.fillRect(0, 0, w, h); c.fillStyle = '#7a1c1c'; c.font = 'italic bold 40px Georgia,serif'; c.textAlign = 'center'; c.fillText('Frescura', w / 2, 46); });
  add(RB(0.17, 0.034, 0.006, 0.003), std(0xffffff, { map: badge, metalness: 0.8, roughness: 0.25 }), -W / 2, split + 0.36, 0.068, freezer, false);
  const grill = canvasTex(128, 32, (c, w, h) => { c.fillStyle = '#d9d0bd'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a3630'; for (let x = 8; x < w - 8; x += 8) c.fillRect(x, 8, 4, 16); });
  add(new THREE.PlaneGeometry(W - 0.06, 0.05), std(0xffffff, { map: grill, roughness: 0.5 }), 0, 0.05, zf + 0.0005, g, false);  // kick-plate vent
  return { g, main, freezer, glow: [liner, inner] };
}

// ---------------- TV (43", wall-mounted) + media console + game console ----------------
export function makeTV(app) {
  const g = new THREE.Group();
  add(RB(0.975, 0.57, 0.024, 0.004), MAT.satin, 0, 0, 0, g);
  add(RB(0.7, 0.4, 0.04, 0.02), MAT.plastic, 0, -0.02, -0.025, g);
  const glow = canvasTex(256, 256, (c, w, h) => {
    const r = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = r; c.fillRect(0, 0, w, h);
  });
  const bias = new THREE.MeshBasicMaterial({ map: glow, color: 0x6a5cff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  add(new THREE.PlaneGeometry(1.7, 1.15), bias, 0, 0, -0.04, g, false);  // LED bias light on the wall behind the TV
  const s = screenSurface('tv', g, 0.955, 0.537, new V3(0, 0.004, 0.0122), app);
  s.mat.emissiveIntensity = 1.0;
  const tex = s.mat.emissiveMap;  // redrawn 15-30 times a second: skip mipmap generation on every upload
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return { g, s, bias };
}
export function makeMediaConsole(oak) {
  const g = new THREE.Group(), L = 1.8, D = 0.42, H = 0.46, lac = std(0xf1efea, { roughness: 0.55 }), leg = std(0x1c1c1e, { roughness: 0.4, metalness: 0.7 });
  for (const x of [-L / 2 + 0.1, L / 2 - 0.1]) for (const z of [-D / 2 + 0.08, D / 2 - 0.08]) add(CY(0.014, 0.01, 0.12, 12), leg, x, 0.06, z, g);
  add(RB(L, 0.03, D, 0.006), oak, 0, H - 0.015, 0, g);
  add(B(L - 0.02, 0.02, D - 0.02), lac, 0, 0.13, 0, g);
  add(B(L - 0.02, H - 0.16, 0.02), lac, 0, 0.14 + (H - 0.16) / 2, -D / 2 + 0.02, g);
  for (const x of [-L / 2 + 0.01, -0.3, 0.3, L / 2 - 0.01]) add(B(0.02, H - 0.17, D - 0.02), lac, x, 0.14 + (H - 0.17) / 2, 0, g);
  const fluted = lac.clone();
  fluted.normalMap = canvasTex(256, 16, (c, w) => {  // 16 vertical flutes per door: tangent-space normal tilts across each one
    for (let x = 0; x < w; x++) { const t = ((x % 16) / 16) * 2 - 1; c.fillStyle = `rgb(${Math.round(((t * 0.85 + 1) / 2) * 255)},128,${Math.round(Math.sqrt(1 - t * t * 0.72) * 127 + 128)})`; c.fillRect(x, 0, 1, 16); }
  }, { srgb: false });
  fluted.normalScale = new THREE.Vector2(1, 1);
  add(CY(0.025, 0.025, 0.021, 24).rotateX(Math.PI / 2), MAT.black, 0.45, H - 0.1, -D / 2 + 0.02, g, false);  // cable grommet
  for (const x of [-0.6, 0.6]) {
    add(RB(0.58, H - 0.18, 0.018, 0.003), fluted, x, 0.145 + (H - 0.18) / 2, D / 2 - 0.01, g);
    add(B(0.12, 0.012, 0.014), leg, x + (x < 0 ? 0.22 : -0.22), H - 0.07, D / 2 + 0.006, g);
  }
  return { g, top: H, niche: new V3(0, 0.14, 0) };
}
export function makeConsole() {
  const g = new THREE.Group(), white = std(0xf6f6f4, { roughness: 0.35 });
  add(RB(0.36, 0.028, 0.26, 0.012), white, 0, 0.014, 0, g);
  add(RB(0.34, 0.04, 0.25, 0.008), MAT.black, 0, 0.048, 0, g);
  add(RB(0.36, 0.028, 0.26, 0.012), white, 0, 0.082, 0, g);
  const led = std(0x111111, { emissive: 0x3d8bff, emissiveIntensity: 0 });
  add(B(0.12, 0.003, 0.004), led, 0.08, 0.048, 0.126, g, false);
  const vents = canvasTex(256, 192, (c, w, h) => { c.fillStyle = '#f6f6f4'; c.fillRect(0, 0, w, h); c.fillStyle = '#9a9a98'; for (let y = 18; y < h - 18; y += 10) c.fillRect(150, y, 90, 4); });
  add(new THREE.PlaneGeometry(0.355, 0.255).rotateX(-Math.PI / 2), std(0xffffff, { map: vents, roughness: 0.4 }), 0, 0.0965, 0, g, false);
  for (const x of [-0.13, -0.11]) add(B(0.012, 0.005, 0.002), MAT.black, x, 0.03, 0.131, g, false);   // USB ports
  add(B(0.09, 0.004, 0.002), MAT.black, -0.02, 0.066, 0.131, g, false);                                 // disc slot
  add(CY(0.005, 0.005, 0.003, 16).rotateX(Math.PI / 2), MAT.alu, 0.155, 0.048, 0.127, g, false);       // power button
  return { g, led };
}

export function makeSoundbar() {
  const g = new THREE.Group();
  add(RB(0.82, 0.062, 0.09, 0.02), std(0x222225, { roughness: 0.6 }), 0, 0, 0, g);
  const grille = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#2b2b2f'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1a1c'; for (let y = 0; y < h; y += 4) for (let x = (y / 4) % 2 * 2; x < w; x += 4) c.fillRect(x, y, 2, 2); }, { repeat: [24, 2] });
  add(new THREE.PlaneGeometry(0.79, 0.05), std(0xffffff, { map: grille, roughness: 0.9 }), 0, 0, 0.0452, g, false);
  add(CY(0.0025, 0.0025, 0.002, 12).rotateX(Math.PI / 2), std(0x111111, { emissive: 0xffffff, emissiveIntensity: 0.8 }), 0.36, -0.022, 0.046, g, false);
  return g;
}
export function makeRemote() {
  const g = new THREE.Group();
  add(RB(0.046, 0.013, 0.17, 0.006), std(0x1b1b1d, { roughness: 0.45 }), 0, 0.0065, 0, g);
  const keys = canvasTex(64, 256, (c, w, h) => {
    c.fillStyle = '#1b1b1d'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#e04040'; c.beginPath(); c.arc(w / 2, 18, 7, 0, 7); c.fill();
    c.strokeStyle = '#555'; c.lineWidth = 3; c.beginPath(); c.arc(w / 2, 80, 20, 0, 7); c.stroke();
    c.fillStyle = '#555'; c.beginPath(); c.arc(w / 2, 80, 9, 0, 7); c.fill();
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(14 + (i % 3) * 18, 130 + Math.floor(i / 3) * 22, 6, 0, 7); c.fill(); }
  });
  add(new THREE.PlaneGeometry(0.04, 0.16).rotateX(-Math.PI / 2), std(0xffffff, { map: keys, roughness: 0.5 }), 0, 0.0131, 0, g, false);
  return g;
}
export function makeBooks(list) {
  const g = new THREE.Group();
  let y = 0;
  for (const [w, d, h, col, ry] of list) {
    const b = new THREE.Group();
    add(RB(w, h, d, 0.003), std(col, { roughness: 0.75 }), 0, h / 2, 0, b);
    add(B(w - 0.006, h - 0.004, d - 0.008), std(0xf3eee2, { roughness: 0.95 }), 0.004, h / 2, 0, b, false);  // page block
    b.position.y = y;
    b.rotation.y = ry;
    g.add(b);
    y += h;
  }
  return g;
}
export function makeCoaster() {
  const m = new THREE.Mesh(CY(0.048, 0.048, 0.006, 40), std(0x8a6a4a, { roughness: 0.9 }));
  m.position.y = 0.003;
  m.receiveShadow = true;
  return m;
}

// ---------------- Glass display case (with a door) ----------------
export function makeDisplayCase() {
  const g = new THREE.Group(), W = 0.82, D = 0.42, H = 1.85, metal = std(0x18181a, { roughness: 0.35, metalness: 0.7 });
  const glass = phys(0xffffff, { transparent: true, opacity: 0.035, roughness: 0, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.5 });
  add(RB(W, 0.14, D, 0.006), metal, 0, 0.07, 0, g);
  add(RB(W, 0.05, D, 0.006), metal, 0, H - 0.025, 0, g);
  for (const x of [-W / 2 + 0.0125, W / 2 - 0.0125]) for (const z of [-D / 2 + 0.0125, D / 2 - 0.0125]) add(B(0.025, H - 0.19, 0.025), metal, x, 0.14 + (H - 0.19) / 2, z, g);
  const ih = H - 0.19, iy = 0.14 + ih / 2;
  for (const s of [-1, 1]) add(B(0.006, ih, D - 0.03), glass, s * (W / 2 - 0.012), iy, 0, g, false);
  add(B(W - 0.03, ih, 0.006), std(0x4a3222, { roughness: 0.55 }), 0, iy, -D / 2 + 0.01, g);  // walnut back panel
  const led = std(0x111111, { emissive: 0xfff3e0, emissiveIntensity: 1.6 });
  const shelves = [0.55, 0.98, 1.4];
  for (const y of shelves) {
    add(B(W - 0.05, 0.008, D - 0.05), phys(0xd8eeea, { transparent: true, opacity: 0.12, roughness: 0.02, depthWrite: false, envMapIntensity: 0.5 }), 0, y, 0, g, false);
    add(B(W - 0.08, 0.004, 0.012), led, 0, y + 0.40, D / 2 - 0.04, g, false);
  }
  add(B(W - 0.08, 0.004, 0.012), led, 0, 0.555 - 0.006, D / 2 - 0.04, g, false);
  const light = new THREE.PointLight(0xfff1dc, 0.5, 1.8, 2);
  light.position.set(0, H - 0.2, 0.05);
  g.add(light);
  // Front door: glass in a thin frame, hinged on the left
  const door = group(-W / 2 + 0.012, 0, D / 2 - 0.006, g);
  add(B(W - 0.03, ih, 0.006), glass, (W - 0.03) / 2, iy, 0, door, false);
  for (const x of [0.004, W - 0.03]) add(B(0.012, ih, 0.012), metal, x, iy, 0, door);
  add(CY(0.006, 0.006, 0.18, 12), MAT.chrome, W - 0.06, 1.0, 0.016, door);
  return { g, door, shelves, light, led };
}

// Douyin follower plaque (original artwork: a note glyph with the chromatic offset look)
export function makePlaque() {
  const d = S.douyin || {}, g = new THREE.Group();
  const tex = canvasTex(640, 800, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#0b0b0f'); gr.addColorStop(1, '#22222b');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#c9a75a'; c.lineWidth = 6; c.strokeRect(26, 26, w - 52, h - 52);
    c.lineWidth = 1.5; c.strokeRect(40, 40, w - 80, h - 80);
    c.font = 'bold 190px "Segoe UI Symbol","Apple Symbols",serif'; c.textAlign = 'center';
    [['#25f4ee', -9, -6], ['#fe2c55', 9, 6], ['#ffffff', 0, 0]].forEach(([col, dx, dy]) => { c.fillStyle = col; c.fillText('♪', w / 2 + dx, 260 + dy); });
    c.fillStyle = '#fff'; c.font = FONT(64, 'bold'); c.fillText('抖音', w / 2, 360);
    c.fillStyle = '#bdb7a8'; c.font = FONT(30); c.fillText('粉丝突破', w / 2, 450);
    c.fillStyle = '#e8c779'; c.font = FONT(92, 'bold'); c.fillText(d.followers || '10,000+', w / 2, 555);
    c.fillStyle = '#e9e6df'; c.font = FONT(32); c.fillText(d.handle || '', w / 2, 640);
    c.fillStyle = '#8b8578'; c.font = FONT(22); c.fillText('CREATOR AWARD · 感谢每一位关注', w / 2, 715);
  });
  const gold = std(0xc9a75a, { metalness: 1, roughness: 0.25 });
  add(RB(0.232, 0.29, 0.014, 0.004), gold, 0, 0.145, 0, g);
  add(new THREE.PlaneGeometry(0.218, 0.2725), std(0xffffff, { map: tex, roughness: 0.18, metalness: 0.15 }), 0, 0.145, 0.0072, g, false);
  add(B(0.12, 0.012, 0.09), MAT.black, 0, 0.006, -0.02, g);
  g.rotation.x = -0.1;
  return g;
}
export function makeTrophy() {
  const g = new THREE.Group(), gold = std(0xd8b04c, { metalness: 1, roughness: 0.18 });
  add(RB(0.09, 0.05, 0.09, 0.004), MAT.black, 0, 0.025, 0, g);
  const pts = [[0, 0], [0.025, 0], [0.025, 0.006], [0.008, 0.012], [0.007, 0.06], [0.012, 0.07], [0.045, 0.1], [0.05, 0.16], [0.047, 0.165]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(pts, 40), gold, 0, 0.05, 0, g);
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.022, 0.004, 8, 24, Math.PI), gold, s * 0.048, 0.18, 0, g).rotation.z = s * -Math.PI / 2;
  const plate = canvasTex(256, 96, (c, w, h) => { c.fillStyle = '#c9a75a'; c.fillRect(0, 0, w, h); c.fillStyle = '#3a2a10'; c.textAlign = 'center'; c.font = 'bold 26px Georgia,serif'; c.fillText('TOP CREATOR', w / 2, 40); c.font = '22px Georgia,serif'; c.fillText('2026', w / 2, 74); });
  add(new THREE.PlaneGeometry(0.06, 0.022), std(0xffffff, { map: plate, metalness: 0.9, roughness: 0.3 }), 0, 0.025, 0.0452, g, false);
  return g;
}
// Artisan keycaps on a little walnut tray
export function makeKeycaps() {
  const g = new THREE.Group();
  add(RB(0.2, 0.012, 0.06, 0.004), std(0x5a3b26, { roughness: 0.5 }), 0, 0.006, 0, g);
  ['#e94f64', '#f2b705', '#3fe0ff', '#7ee787', '#ffffff'].forEach((c, i) => {
    const k = add(RB(0.018, 0.012, 0.018, 0.003), std(c, { roughness: 0.3 }), -0.072 + i * 0.036, 0.018, 0, g);
    k.scale.set(1, 1, 1);
    add(RB(0.013, 0.004, 0.013, 0.002), std(c, { roughness: 0.2 }), -0.072 + i * 0.036, 0.026, 0, g, false);
  });
  return g;
}
// Standing photo frame (a snapshot of the Bund at night, drawn)
export function makePhotoFrame() {
  const g = new THREE.Group();
  const photo = canvasTex(256, 320, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1b1f3a'); gr.addColorStop(0.6, '#5a3a6a'); gr.addColorStop(1, '#0d0f1a');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = '#0c0d16'; for (let i = 0; i < 12; i++) c.fillRect(i * 22, 190 - ((i * 37) % 70), 18, 140);
    c.fillStyle = '#e94fd0'; c.fillRect(96, 70, 6, 120); c.beginPath(); c.arc(99, 150, 12, 0, 7); c.fill(); c.beginPath(); c.arc(99, 100, 7, 0, 7); c.fill();
    c.fillStyle = '#ffd36e'; for (let i = 0; i < 60; i++) c.fillRect((i * 53) % w, 150 + ((i * 29) % 60), 2, 3);
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(0, 230, w, 90);
  });
  add(RB(0.11, 0.14, 0.012, 0.003), std(0x1c1c1e, { roughness: 0.4 }), 0, 0.07, 0, g);
  add(new THREE.PlaneGeometry(0.09, 0.12), std(0xffffff, { map: photo, roughness: 0.3 }), 0, 0.07, 0.0062, g, false);
  add(B(0.01, 0.1, 0.004), std(0x1c1c1e), 0, 0.05, -0.03, g).rotation.x = 0.35;
  g.rotation.x = -0.12;
  return g;
}
// Scale model of the Oriental Pearl Tower: three legs, two pearls, stacked small spheres, spire
export function makeTowerModel() {
  const g = new THREE.Group(), silver = std(0xd8dadd, { metalness: 0.8, roughness: 0.3 }), pink = std(0xd04a8c, { metalness: 0.5, roughness: 0.25 });
  add(CY(0.07, 0.075, 0.012, 40), std(0x1c1c1e, { roughness: 0.4 }), 0, 0.006, 0, g);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; rod(new V3(Math.cos(a) * 0.05, 0.012, Math.sin(a) * 0.05), new V3(Math.cos(a) * 0.012, 0.11, Math.sin(a) * 0.012), 0.004, silver, g); }
  for (let i = 0; i < 3; i++) add(CY(0.006, 0.006, 0.24, 12), silver, Math.cos(i * 2.09) * 0.009, 0.13, Math.sin(i * 2.09) * 0.009, g);
  add(new THREE.SphereGeometry(0.03, 32, 20), pink, 0, 0.09, 0, g);
  add(new THREE.SphereGeometry(0.022, 32, 20), pink, 0, 0.2, 0, g);
  for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(0.007, 16, 10), pink, 0, 0.13 + i * 0.016, 0, g);
  add(new THREE.SphereGeometry(0.01, 20, 12), pink, 0, 0.25, 0, g);
  add(CY(0.002, 0.004, 0.07, 10), silver, 0, 0.29, 0, g);
  return g;
}
export function makeCube() {
  const cols = ['#ffffff', '#ffd500', '#c41e3a', '#ff5800', '#0051ba', '#009e60'];
  const face = () => canvasTex(128, 128, c => {
    c.fillStyle = '#111'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 9; i++) { c.fillStyle = cols[(Math.random() * 6) | 0]; c.beginPath(); c.roundRect(4 + (i % 3) * 41.3, 4 + ((i / 3) | 0) * 41.3, 37, 37, 5); c.fill(); }
  });
  const m = new THREE.Mesh(RB(0.057, 0.057, 0.057, 0.004), Array.from({ length: 6 }, () => std(0xffffff, { map: face(), roughness: 0.3 })));
  m.position.y = 0.0285;
  m.rotation.y = 0.5;
  m.castShadow = true;
  return m;
}
export function makeGameCases() {
  const g = new THREE.Group();
  [['BUG RUNNER', '#2b2d42', '#ef233c'], ['NEON DRIFT', '#3a0ca3', '#4cc9f0'], ['PIXEL QUEST', '#386641', '#f2e8cf'], ['SPACE CAT', '#14213d', '#fca311']].forEach(([t, a, b], i) => {
    const tex = canvasTex(270, 340, (c, w, h) => {
      c.fillStyle = a; c.fillRect(0, 0, w, h);
      c.fillStyle = '#e60012'; c.fillRect(0, 0, w, 26);
      c.fillStyle = b;
      for (let k = 0; k < 30; k++) c.fillRect(((k * 53) % w), 60 + ((k * 97) % 180), 14, 14);
      c.fillStyle = '#fff'; c.font = 'bold 30px monospace'; c.textAlign = 'center'; c.fillText(t, w / 2, h - 40);
    });
    const m = new THREE.Mesh(B(0.135, 0.17, 0.012), [MAT.plastic, MAT.plastic, MAT.plastic, MAT.plastic, std(0xffffff, { map: tex, roughness: 0.35 }), MAT.plastic]);
    m.position.set(-0.17 + i * 0.115, 0.085, -0.03 * (i % 2));
    m.rotation.y = 0.12 - i * 0.08;
    m.castShadow = true;
    g.add(m);
  });
  return g;
}

// ---------------- Turntable + speakers ----------------
export function makeTurntable() {
  const g = new THREE.Group(), walnut = std(0x5a3b26, { roughness: 0.45 });
  add(RB(0.45, 0.09, 0.35, 0.008), walnut, 0, 0.045, 0, g);
  add(B(0.44, 0.002, 0.34), MAT.black, 0, 0.091, 0, g, false);
  for (const x of [-0.19, 0.19]) for (const z of [-0.15, 0.15]) add(CY(0.018, 0.02, 0.015, 16), MAT.rubber, x, -0.006, z, g);
  const platter = group(-0.05, 0.092, 0, g);
  add(CY(0.15, 0.15, 0.022, 64), MAT.alu, 0, 0.011, 0, platter);
  add(CY(0.148, 0.148, 0.003, 64), std(0x161616, { roughness: 0.95 }), 0, 0.0235, 0, platter);
  add(CY(0.0035, 0.0035, 0.02, 12), MAT.chrome, 0, 0.03, 0, platter);
  for (let i = 0; i < 12; i++) add(B(0.004, 0.002, 0.012), MAT.darkAlu, Math.cos((i / 12) * Math.PI * 2) * 0.149, 0.016, Math.sin((i / 12) * Math.PI * 2) * 0.149, platter, false);
  const pivot = group(0.16, 0.092, -0.11, g);
  add(CY(0.026, 0.03, 0.03, 24), MAT.alu, 0, 0.015, 0, pivot);
  const arm = group(0, 0.042, 0, pivot);
  rod(new V3(0, 0, -0.05), new V3(0, 0, 0.215), 0.0045, MAT.alu, arm);
  add(CY(0.016, 0.016, 0.03, 20).rotateX(Math.PI / 2), MAT.darkAlu, 0, 0, -0.06, arm);
  const head = add(B(0.018, 0.006, 0.035), MAT.black, -0.008, -0.006, 0.23, arm);
  head.rotation.y = 0.35;
  add(CY(0.008, 0.008, 0.06, 12), MAT.alu, 0.012, 0.03, 0.15, pivot);  // arm rest
  const led = std(0x111111, { emissive: 0xff3b30, emissiveIntensity: 0 });
  add(CY(0.006, 0.006, 0.004, 12).rotateX(Math.PI / 2), led, -0.19, 0.03, 0.176, g, false);
  add(CY(0.012, 0.012, 0.006, 16), MAT.alu, -0.19, 0.095, 0.13, g);
  const dust = group(0, 0.095, -0.17, g);  // hinged acrylic dust cover, propped open
  add(RB(0.448, 0.09, 0.348, 0.006), phys(0xd8e0e4, { transparent: true, opacity: 0.22, roughness: 0.02, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2 }), 0, 0.045, 0.174, dust, false);
  dust.rotation.x = -1.25;
  for (const x of [-0.16, 0.16]) add(B(0.03, 0.012, 0.01), MAT.darkAlu, x, 0.098, -0.17, g);
  const speeds = canvasTex(128, 32, (c, w, h) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, h); c.fillStyle = '#ddd'; c.font = 'bold 18px Arial'; c.fillText('33', 18, 23); c.fillText('45', 78, 23); });
  add(new THREE.PlaneGeometry(0.05, 0.0125).rotateX(-Math.PI / 2), std(0xffffff, { map: speeds, roughness: 0.4 }), -0.16, 0.0925, 0.15, g, false);
  for (const x of [-0.175, -0.145]) add(CY(0.006, 0.006, 0.004, 16), MAT.alu, x, 0.094, 0.137, g);
  add(B(0.008, 0.002, 0.07), MAT.black, 0.19, 0.0925, 0.07, g, false);   // pitch fader slot
  add(B(0.016, 0.008, 0.01), MAT.alu, 0.19, 0.096, 0.07, g);
  add(B(0.012, 0.012, 0.016), std(0xc8202a, { roughness: 0.4 }), -0.012, -0.014, 0.236, arm);  // cartridge
  rod(new V3(0.004, -0.006, 0.25), new V3(0.016, 0.004, 0.262), 0.0012, MAT.alu, arm);           // finger lift
  return { g, platter, arm, led, discY: 0.092 + 0.025 };
}
export function makeSpeaker() {
  const g = new THREE.Group(), walnut = std(0x5a3b26, { roughness: 0.45 });
  add(RB(0.19, 0.31, 0.24, 0.008), walnut, 0, 0.155, 0, g);
  add(RB(0.18, 0.3, 0.01, 0.004), std(0x151515, { roughness: 0.8 }), 0, 0.155, 0.12, g);
  const cone = group(0, 0.11, 0.124, g);
  const pts = [[0.012, -0.012], [0.055, 0.0], [0.062, 0.004]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(pts, 40).rotateX(Math.PI / 2), std(0x2a2a2a, { roughness: 0.8, side: THREE.DoubleSide }), 0, 0, 0, cone, false);
  add(new THREE.SphereGeometry(0.018, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), std(0x1a1a1a, { roughness: 0.6 }), 0, 0, -0.01, cone, false);
  add(new THREE.TorusGeometry(0.062, 0.006, 8, 40), MAT.rubber, 0, 0.11, 0.124, g, false);
  add(new THREE.SphereGeometry(0.014, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), MAT.alu, 0, 0.235, 0.124, g, false);
  add(new THREE.TorusGeometry(0.024, 0.006, 10, 36), MAT.satin, 0, 0.235, 0.123, g, false);              // tweeter waveguide
  add(new THREE.TorusGeometry(0.017, 0.004, 10, 32), MAT.satin, 0, 0.035, 0.124, g, false);              // bass reflex port
  add(CY(0.016, 0.016, 0.004, 24).rotateX(Math.PI / 2), MAT.black, 0, 0.035, 0.122, g, false);
  for (const x of [-0.07, 0.07]) for (const z of [-0.09, 0.09]) add(CY(0.012, 0.012, 0.006, 16), MAT.rubber, x, -0.003, z, g);
  return { g, cone };
}

// ---------------- Records / CDs (original cover art per style) ----------------
function cover(c, w, h, tr, i) {
  const st = tr.style || 'lofi';
  c.fillStyle = tr.color || '#333'; c.fillRect(0, 0, w, h);
  if (st === 'synthwave') {
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#120c2c'); gr.addColorStop(0.55, tr.color); gr.addColorStop(1, '#120c2c');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffcf5c'; c.beginPath(); c.arc(w / 2, h * 0.55, w * 0.22, Math.PI, 0); c.fill();
    c.fillStyle = tr.color; for (let k = 0; k < 5; k++) c.fillRect(0, h * 0.42 + k * 12, w, 3 + k);
    c.strokeStyle = '#ff4fd8'; c.lineWidth = 2;
    for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(w / 2, h * 0.55); c.lineTo(-w + (k * w * 3) / 8, h); c.stroke(); }
    for (let k = 1; k < 6; k++) { const y = h * 0.55 + (k * k * h * 0.45) / 25; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  } else if (st === 'chip') {
    const px = w / 16;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const v = Math.sin(x * 0.9 + i) * Math.cos(y * 0.7 + i * 2) + Math.sin((x + y) * 0.5);
      c.fillStyle = v > 0.8 ? '#fff' : v > 0.1 ? 'rgba(0,0,0,.25)' : v > -0.6 ? tr.color : '#111';
      c.fillRect(x * px, y * px, px - 1, px - 1);
    }
  } else {
    const gr = c.createRadialGradient(w * 0.62, h * 0.38, 10, w * 0.5, h * 0.5, w * 0.8);
    gr.addColorStop(0, '#f3d9b1'); gr.addColorStop(0.35, tr.color); gr.addColorStop(1, '#0f0f12');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 2500; k++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; c.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, h * 0.72, w, h * 0.28);
  }
  c.fillStyle = '#fff'; c.font = FONT(w * 0.075, 'bold'); c.fillText(tr.title, w * 0.07, h * 0.86);
  c.globalAlpha = 0.75; c.font = FONT(w * 0.045); c.fillText(tr.artist || '', w * 0.07, h * 0.93); c.globalAlpha = 1;
}
const card = std(0xe8e2d6, { roughness: 0.8 });
export function makeSleeve(tr, i) {
  const tex = canvasTex(512, 512, (c, w, h) => cover(c, w, h, tr, i));
  const sleeve = new THREE.Mesh(B(0.315, 0.315, 0.004), [card, card, card, card, std(0xffffff, { map: tex, roughness: 0.55 }), card]);
  sleeve.castShadow = sleeve.receiveShadow = true;
  const label = canvasTex(512, 512, (c, w) => {
    c.fillStyle = '#0c0c0c'; c.fillRect(0, 0, w, w);
    for (let r = 250; r > 70; r -= 2.2) { c.strokeStyle = `rgba(255,255,255,${0.025 + 0.02 * Math.sin(r * 0.7)})`; c.beginPath(); c.arc(w / 2, w / 2, r, 0, 7); c.stroke(); }
    c.fillStyle = tr.color; c.beginPath(); c.arc(w / 2, w / 2, 66, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.font = FONT(15, 'bold'); c.textAlign = 'center'; c.fillText(tr.title, w / 2, w / 2 - 24);
    c.fillStyle = '#000'; c.beginPath(); c.arc(w / 2, w / 2, 5, 0, 7); c.fill();
  });
  const top = std(0xffffff, { map: label, roughness: 0.5, envMapIntensity: 0.4 });
  const disc = new THREE.Mesh(CY(0.15, 0.15, 0.002, 64), [std(0x0c0c0c, { roughness: 0.4 }), top, top]);
  disc.castShadow = true;
  return { sleeve, disc };
}
export function makeCD(tr, i) {
  const g = new THREE.Group();
  const tex = canvasTex(256, 256, (c, w, h) => cover(c, w, h, tr, i));
  add(B(0.142, 0.124, 0.002), std(0xffffff, { map: tex, roughness: 0.5 }), 0, 0, 0.002, g);
  add(RB(0.142, 0.124, 0.01, 0.0015), phys(0xffffff, { transparent: true, opacity: 0.18, roughness: 0.03, depthWrite: false }), 0, 0, 0, g, false);
  add(B(0.008, 0.124, 0.0102), MAT.black, -0.067, 0, 0, g, false);
  const disc = new THREE.Mesh(CY(0.06, 0.06, 0.0012, 64), phys(0xdfe3e8, { metalness: 1, roughness: 0.12, iridescence: 1, iridescenceIOR: 1.6 }));
  disc.rotation.x = Math.PI / 2;
  disc.visible = false;
  g.add(disc);
  return { g, disc };
}

// ---------------- Neon sign ----------------
export function makeNeon() {
  const g = new THREE.Group();
  const tex = canvasTex(1024, 320, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.lineJoin = c.lineCap = 'round';
    c.font = 'bold 150px Consolas,"Cascadia Mono",monospace'; c.textBaseline = 'middle';
    const draw = (t, x, col) => {
      for (const [blur, lw, a] of [[40, 18, 0.5], [18, 10, 0.8], [0, 4, 1]]) {
        c.shadowColor = col; c.shadowBlur = blur; c.lineWidth = lw; c.strokeStyle = a < 1 ? col : '#fff'; c.globalAlpha = a; c.strokeText(t, x, h / 2);
      }
      c.globalAlpha = 1; c.shadowBlur = 0;
    };
    draw('</>', 40, '#ff3fa4');
    c.font = 'bold 96px Consolas,"Cascadia Mono",monospace';
    draw('hello, world', 380, '#3fe0ff');
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: new THREE.Color(2.2, 2.2, 2.2) });
  add(new THREE.PlaneGeometry(1.3, 0.406), mat, 0, 0, 0.012, g, false);
  add(RB(1.36, 0.44, 0.01, 0.004), phys(0xffffff, { transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false }), 0, 0, 0.005, g, false);
  for (const x of [-0.62, 0.62]) for (const y of [-0.18, 0.18]) add(CY(0.008, 0.008, 0.02, 12).rotateX(Math.PI / 2), MAT.chrome, x, y, 0.005, g, false);
  return { g, mat };
}
