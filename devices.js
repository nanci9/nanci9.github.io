// Real-world-sized devices (meters): monitor, keyboard, mouse, MacBook, iPad, white fish-tank PC case, office chair, mug
import { THREE, V3, FONT, B, RB, CY, add, group, std, phys, canvasTex, taperTop } from './util.js';
import { screens } from './apps.js';

export const MAT = {
  black: std(0x0f0f11, { roughness: 0.5 }),
  plastic: std(0x1a1b1e, { roughness: 0.5 }),
  satin: std(0x222327, { roughness: 0.35, metalness: 0.3 }),
  alu: std(0xd2d4d8, { metalness: 1, roughness: 0.3 }),
  darkAlu: std(0x3a3c41, { metalness: 1, roughness: 0.38 }),
  chrome: std(0xeeeeee, { metalness: 1, roughness: 0.1 }),
  rubber: std(0x0b0b0b, { roughness: 0.92 }),
  glass: phys(0xffffff, { transparent: true, opacity: 0.08, roughness: 0.02, metalness: 0, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
};

// A cylinder from point a to point b (arm, tube)
export function rod(a, b, r, mat, parent, seg = 16) {
  const d = new V3().subVectors(b, a), len = d.length();
  const m = add(CY(r, r, len, seg), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, parent);
  m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  return m;
}

// Screen surface: canvas as glowing content + glass gloss that reflects its surroundings
export function screenSurface(id, parent, w, h, pos, app) {
  const W = 1024, H = Math.round((1024 * h) / w);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ color: 0x030303, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9, roughness: 0.12, metalness: 0 });
  const mesh = add(new THREE.PlaneGeometry(w, h), mat, pos.x, pos.y, pos.z, parent, false);
  const s = { id, mesh, w, h, app, mat, redraw() { app.draw(c.getContext('2d'), W, H); tex.needsUpdate = true; } };
  screens[id] = s;
  return s;
}

// ---------------- 27" monitor (thin bezels, VESA back) ----------------
export function makeMonitor(id, app) {
  const g = new THREE.Group();
  const W = 0.614, H = 0.358;
  add(RB(W, H, 0.011, 0.003), MAT.plastic, 0, 0, -0.0055, g);
  add(RB(0.44, 0.27, 0.028, 0.014), MAT.plastic, 0, -0.012, -0.024, g);
  add(RB(0.12, 0.12, 0.012, 0.004), MAT.darkAlu, 0, -0.01, -0.043, g);
  add(new THREE.PlaneGeometry(W - 0.002, H - 0.002), std(0x060607, { roughness: 0.2 }), 0, 0, 0.0001, g, false);
  const s = screenSurface(id, g, 0.5967, 0.3356, new V3(0, 0.0045, 0.0003), app);
  add(B(0.004, 0.0012, 0.0008), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.29, -H / 2 + 0.004, 0.0004, g, false);
  return { g, s };
}

// Dual monitor arm: clamp + pole + two arms reaching each monitor's VESA plate
export function makeMonitorArm(parent, base, vesaPoints) {
  const top = base.clone().setY(base.y + 0.46);
  add(RB(0.07, 0.03, 0.09, 0.006), MAT.darkAlu, base.x, base.y + 0.015, base.z, parent);
  rod(base, top, 0.017, MAT.darkAlu, parent, 24);
  add(CY(0.02, 0.02, 0.012, 24), MAT.black, top.x, top.y, top.z, parent);
  for (const v of vesaPoints) {
    const h = new V3(base.x, v.y, base.z);
    const mid = h.clone().lerp(v, 0.5);
    const elbow = mid.addScaledVector(new V3(-mid.x, 0, -mid.z).normalize(), 0.06); // elbow bends back toward the wall corner
    rod(h, elbow, 0.014, MAT.darkAlu, parent);
    rod(elbow, v, 0.014, MAT.darkAlu, parent);
    add(new THREE.SphereGeometry(0.018, 16, 12), MAT.darkAlu, elbow.x, elbow.y, elbow.z, parent);
    add(CY(0.022, 0.022, 0.03, 20), MAT.black, h.x, h.y, h.z, parent);
  }
}

// ---------------- 75% mechanical keyboard (legends via texture atlas) ----------------
const KB_ROWS = (() => {
  const a = (s, k = 'a') => s.split(' ').map(l => [l, 1, k]);
  return [
    [['Esc', 1, 'acc'], ...a('F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12', 'mod'), ['PrtSc', 1, 'mod'], ['Del', 1, 'mod'], ['Home', 1, 'mod']],
    [...a('` 1 2 3 4 5 6 7 8 9 0 - ='), ['Back', 2, 'mod'], ['PgUp', 1, 'mod']],
    [['Tab', 1.5, 'mod'], ...a('Q W E R T Y U I O P [ ]'), ['\\', 1.5, 'a'], ['PgDn', 1, 'mod']],
    [['Caps', 1.75, 'mod'], ...a("A S D F G H J K L ; '"), ['Enter', 2.25, 'acc'], ['End', 1, 'mod']],
    [['Shift', 2.25, 'mod'], ...a('Z X C V B N M , . /'), ['Shift', 1.75, 'mod'], ['↑', 1, 'mod'], ['Ins', 1, 'mod']],
    [['Ctrl', 1.25, 'mod'], ['Win', 1.25, 'mod'], ['Alt', 1.25, 'mod'], ['', 6.25, 'a'], ['Alt', 1, 'mod'], ['Fn', 1, 'mod'], ['Ctrl', 1, 'mod'], ['←', 1, 'mod'], ['↓', 1, 'mod'], ['→', 1, 'mod']],
  ];
})();
export function makeKeyboard() {
  const g = new THREE.Group();
  const U = 0.0191, CW = 16 * U + 0.024, CD = 6.25 * U + 0.024;
  add(RB(CW, 0.024, CD, 0.007), std(0xb7bac0, { metalness: 0.9, roughness: 0.36 }), 0, 0.012, 0, g);
  add(B(16 * U + 0.003, 0.002, 6.25 * U + 0.003), MAT.black, 0, 0.0245, 0, g, false);
  const caps = { a: std(0xebe8e1, { roughness: 0.62 }), mod: std(0x8c9197, { roughness: 0.6 }), acc: std(0xc9512e, { roughness: 0.6 }) };
  const ink = { a: '#3b3b3b', mod: '#f4f4f4', acc: '#ffffff' };
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = 2048; atlasCanvas.height = 1024;
  const ag = atlasCanvas.getContext('2d');
  const legendTex = new THREE.CanvasTexture(atlasCanvas);
  legendTex.colorSpace = THREE.SRGBColorSpace;
  legendTex.anisotropy = 8;
  const legendMat = new THREE.MeshStandardMaterial({ map: legendTex, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  const geoCache = {};
  const keys = [];
  KB_ROWS.forEach((row, r) => {
    let cum = 0;
    const z = -CD / 2 + 0.012 + (r + (r > 0 ? 0.25 : 0) + 0.5) * U;
    for (const [label, wu, kind] of row) {
      const w = wu * U - 0.0019, d = U - 0.0019;
      const geo = (geoCache[wu] ??= taperTop(RB(w, 0.0088, d, 0.0013, 2), 0.0014, 0.0016));
      const k = add(geo, caps[kind], -8 * U + (cum + wu / 2) * U, 0.0255 + 0.0044, z, g, false);
      k.castShadow = true;
      // Legend: cell r row, from cum*128 px
      const x0 = cum * 128, y0 = r * 128, cw = wu * 128;
      if (label) {
        ag.fillStyle = ink[kind];
        const short = [...label].length === 1;
        ag.font = FONT(short ? 46 : 28, '600');
        ag.textAlign = short ? 'left' : 'center';
        ag.fillText(label, short ? x0 + 30 : x0 + cw / 2, y0 + (short ? 66 : 76));
      }
      const pw = w - 0.0034, pd = d - 0.0036;
      const pg = new THREE.PlaneGeometry(pw, pd).rotateX(-Math.PI / 2);
      const uv = pg.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * cw) / 2048, 1 - (y0 + (1 - uv.getY(i)) * 128) / 1024);
      add(pg, legendMat, 0, 0.00441, 0, k, false);
      k.userData = { key: true, base: k.position.y, p: 0 };
      keys.push(k);
      cum += wu;
    }
  });
  legendTex.needsUpdate = true;
  g.rotation.x = 0.045;
  return { g, keys };
}

// ---------------- Ergonomic mouse (deformed ellipsoid) ----------------
export function makeMouse() {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 72, 48);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const hump = 1 - 0.32 * (z - 0.25) ** 2;                 // highest slightly toward the back
    const yy = y > 0 ? y * 0.02 * hump : Math.max(y, -0.33) * 0.02;
    const xx = x * 0.032 * (1 + 0.07 * z) * (x < 0 ? 1.07 : 1);  // left side is a thumb rest, a bit fuller
    p.setXYZ(i, xx, yy + 0.0066, z * 0.061);
  }
  geo.computeVertexNormals();
  const body = add(geo, std(0x1d1e21, { roughness: 0.42 }), 0, 0, 0, g);
  add(CY(0.0085, 0.0085, 0.0068, 28).rotateZ(Math.PI / 2), MAT.rubber, 0, 0.0212, -0.026, g);
  add(B(0.0006, 0.0016, 0.026), MAT.black, 0, 0.0232, -0.044, g, false).rotation.x = -0.18;
  return { g, body };
}

// ---------------- MacBook Pro 14" (silver, lid opens and closes, logo) ----------------
const APPLE = 'M78.6 63.6c-.1-12.3 10-18.2 10.5-18.5-5.7-8.4-14.6-9.5-17.8-9.6-7.6-.8-14.8 4.5-18.6 4.5-3.9 0-9.8-4.4-16.1-4.3-8.3.1-15.9 4.8-20.2 12.2-8.6 14.9-2.2 37 6.2 49.1 4.1 5.9 9 12.6 15.4 12.3 6.2-.2 8.5-4 16-4s9.6 4 16.1 3.9c6.6-.1 10.9-6 15-12 4.7-6.9 6.6-13.5 6.7-13.9-.1-.1-12.9-5-13.2-19.7zM66.4 27.4c3.4-4.1 5.7-9.8 5.1-15.5-4.9.2-10.9 3.3-14.4 7.4-3.2 3.7-5.9 9.5-5.2 15.1 5.5.4 11.1-2.8 14.5-7z';
function drawMacDeck(g, W, H) {
  g.fillStyle = '#c8cbcf'; g.fillRect(0, 0, W, H);
  // Keyboard well
  const kx = W * 0.075, kw = W * 0.85, ky = H * 0.055, kh = H * 0.445;
  g.fillStyle = '#0d0d0e'; g.beginPath(); g.roundRect(kx, ky, kw, kh, 18); g.fill();
  const unit = kw / 15.1, gap = unit * 0.1;
  const rows = [
    { h: 0.55, keys: [['esc', 1.5], ...'F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12'.split(' ').map(k => [k, 1]), ['', 1.6, 'touch']] },
    { h: 1, keys: [...'` 1 2 3 4 5 6 7 8 9 0 - ='.split(' ').map(k => [k, 1]), ['delete', 2.1]] },
    { h: 1, keys: [['tab', 1.6], ...'Q W E R T Y U I O P [ ] \\'.split(' ').map(k => [k, 1]), ['', 0.5]] },
    { h: 1, keys: [['caps lock', 1.85], ...'A S D F G H J K L ; \''.split(' ').map(k => [k, 1]), ['return', 2.25]] },
    { h: 1, keys: [['shift', 2.4], ...'Z X C V B N M , . /'.split(' ').map(k => [k, 1]), ['shift', 2.7]] },
    { h: 1, keys: [['fn', 1], ['control', 1], ['option', 1], ['command', 1.3], ['', 5.15], ['command', 1.3], ['option', 1], ['◀', 1], ['▲▼', 1], ['▶', 1]] },
  ];
  let y = ky + gap * 1.5;
  for (const row of rows) {
    let x = kx + gap * 1.5;
    const rh = unit * row.h - gap;
    for (const [label, wu, kind] of row.keys) {
      const w = unit * wu - gap;
      g.fillStyle = kind === 'touch' ? '#1a1a1c' : '#1e1e20';
      g.beginPath(); g.roundRect(x, y, w, rh, 8); g.fill();
      if (kind === 'touch') { g.strokeStyle = '#555'; g.lineWidth = 3; g.beginPath(); g.roundRect(x + 4, y + 4, w - 8, rh - 8, 8); g.stroke(); }
      if (label) {
        g.fillStyle = '#d9d9d9';
        const big = label.length === 1;
        g.font = FONT(big ? 34 : 20);
        g.textAlign = big ? 'center' : 'left';
        g.fillText(label, big ? x + w / 2 : x + 10, big ? y + rh * 0.62 : y + rh - 12);
      }
      x += unit * wu;
    }
    y += unit * row.h;
  }
  g.textAlign = 'left';
  // Speaker grilles
  g.fillStyle = '#5a5c60';
  for (const sx of [W * 0.012, W * 0.937]) for (let yy = ky; yy < ky + kh; yy += 13) for (let xx = sx; xx < sx + W * 0.05; xx += 13) { g.beginPath(); g.arc(xx + 6, yy + 6, 3.2, 0, 7); g.fill(); }
  // Trackpad
  const tw = W * 0.49, th = H * 0.385;
  g.fillStyle = '#c2c5c9'; g.strokeStyle = '#a9acb1'; g.lineWidth = 4;
  g.beginPath(); g.roundRect((W - tw) / 2, H * 0.555, tw, th, 24); g.fill(); g.stroke();
  // Front lip finger scoop
  g.fillStyle = '#9fa2a7'; g.beginPath(); g.ellipse(W / 2, H, W * 0.08, 14, 0, Math.PI, 0); g.fill();
}
export function makeMacBook(app) {
  const g = new THREE.Group();
  const W = 0.3126, D = 0.2212, BT = 0.0102, LT = 0.0053;
  const alu = std(0xd0d3d7, { metalness: 1, roughness: 0.28 });
  add(RB(W, BT, D, 0.0045), alu, 0, BT / 2, 0, g);
  const deck = canvasTex(2048, Math.round((2048 * D) / W), drawMacDeck);
  add(new THREE.PlaneGeometry(W - 0.004, D - 0.004).rotateX(-Math.PI / 2), std(0xffffff, { map: deck, metalness: 0.55, roughness: 0.36 }), 0, BT + 0.0002, 0, g, false);
  add(CY(0.0042, 0.0042, W - 0.05, 20).rotateZ(Math.PI / 2), std(0x2b2c2f, { metalness: 0.7, roughness: 0.4 }), 0, BT - 0.0008, -D / 2 + 0.005, g);
  const LH = D - 0.004;
  const lid = group(0, BT, -D / 2 + 0.0035, g);
  add(RB(W, LH, LT, 0.0045), alu, 0, LH / 2, -LT / 2, lid);
  add(new THREE.PlaneGeometry(W - 0.0035, LH - 0.0035), std(0x050506, { roughness: 0.1 }), 0, LH / 2, 0.0002, lid, false);
  const s = screenSurface('mac', lid, 0.3002, 0.1952, new V3(0, LH / 2 + 0.0055, 0.0004), app);
  const logoTex = canvasTex(256, 256, gg => {
    gg.fillStyle = '#000'; gg.fillRect(0, 0, 256, 256);
    gg.translate(28, 14); gg.scale(2.0, 2.0); gg.fillStyle = '#fff'; gg.fill(new Path2D(APPLE));
  }, { srgb: false });
  const logo = add(new THREE.PlaneGeometry(0.06, 0.06), std(0xf4f4f4, { metalness: 1, roughness: 0.05, alphaMap: logoTex, transparent: true }), 0, LH / 2 + 0.006, -LT - 0.0003, lid, false);
  logo.rotation.y = Math.PI;
  return { g, lid, s };
}

// ---------------- iPad Pro on an aluminum stand ----------------
export function makeIpad(app) {
  const g = new THREE.Group();
  add(RB(0.13, 0.008, 0.11, 0.004), MAT.alu, 0, 0.004, 0, g);
  add(B(0.07, 0.15, 0.006), MAT.alu, 0, 0.078, -0.036, g).rotation.x = -0.32;
  add(B(0.15, 0.014, 0.012), MAT.alu, 0, 0.022, 0.026, g);
  const tab = group(0, 0.112, 0.008, g);
  tab.rotation.x = -0.3;
  add(RB(0.2812, 0.2149, 0.0064, 0.012), std(0x4a4c51, { metalness: 1, roughness: 0.32 }), 0, 0, -0.0032, tab);
  add(new THREE.PlaneGeometry(0.278, 0.211), std(0x050506, { roughness: 0.1 }), 0, 0, 0.0002, tab, false);
  const s = screenSurface('ipad', tab, 0.2649, 0.1985, new V3(0, 0, 0.0004), app);
  return { g, s };
}

// ---------------- 120mm ARGB fan ----------------
function makeFan(frameMat, ringMat, bladeMat) {
  const f = new THREE.Group();
  const s = 0.06, r = 0.0565, depth = 0.025;
  const shape = new THREE.Shape();
  shape.moveTo(-s + 0.008, -s); shape.lineTo(s - 0.008, -s); shape.quadraticCurveTo(s, -s, s, -s + 0.008);
  shape.lineTo(s, s - 0.008); shape.quadraticCurveTo(s, s, s - 0.008, s); shape.lineTo(-s + 0.008, s);
  shape.quadraticCurveTo(-s, s, -s, s - 0.008); shape.lineTo(-s, -s + 0.008); shape.quadraticCurveTo(-s, -s, -s + 0.008, -s);
  shape.holes.push(new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2, true));
  add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -depth / 2), frameMat, 0, 0, 0, f);
  for (const z of [depth / 2 + 0.0004, -depth / 2 - 0.0004]) add(new THREE.TorusGeometry(r - 0.0015, 0.0022, 8, 72), ringMat, 0, 0, z, f, false);
  const blades = group(0, 0, 0, f);
  const bg = new THREE.BoxGeometry(r * 0.66, 0.026, 0.0012).rotateX(0.55).translate(r * 0.33 + (r * 0.66) / 2, 0, 0);
  for (let i = 0; i < 9; i++) add(bg, bladeMat, 0, 0, 0, blades, false).rotation.z = (i / 9) * Math.PI * 2;
  add(CY(0.019, 0.019, depth * 0.75, 32).rotateX(Math.PI / 2), frameMat, 0, 0, 0, blades, false);
  return { f, blades };
}

// ---------------- White fish-tank case (pillarless front + side glass) ----------------
export function makePC() {
  const g = new THREE.Group();
  const W = 0.3, D = 0.46, H = 0.47;
  const white = std(0xf2f2f0, { roughness: 0.4 });
  const whiteAlu = std(0xededeb, { roughness: 0.28, metalness: 0.3 });
  add(RB(W, 0.028, D, 0.008), whiteAlu, 0, H - 0.014, 0, g);
  add(RB(W, 0.042, D, 0.008), whiteAlu, 0, 0.033, 0, g);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(CY(0.015, 0.015, 0.012, 16), MAT.rubber, x * (W / 2 - 0.03), 0.006, z * (D / 2 - 0.04), g);
  const gh = H - 0.07, gy = 0.042 + gh / 2 + 0.006;
  add(B(W - 0.004, gh, 0.008), white, 0, gy, -D / 2 + 0.004, g);
  add(B(0.008, gh, D - 0.004), white, -W / 2 + 0.004, gy, 0, g);
  add(B(0.016, gh, 0.016), whiteAlu, W / 2 - 0.008, gy, -D / 2 + 0.008, g);
  add(new THREE.PlaneGeometry(W - 0.004, gh), MAT.glass, 0, gy, D / 2 - 0.002, g, false);
  add(new THREE.PlaneGeometry(D - 0.02, gh).rotateY(Math.PI / 2), MAT.glass, W / 2 - 0.002, gy, 0.008, g, false);

  // Motherboard + heatsinks
  const mx = -W / 2 + 0.01;
  add(B(0.004, 0.305, 0.244), std(0xe6e6e3, { roughness: 0.55 }), mx, 0.265, -0.088, g);
  add(RB(0.026, 0.05, 0.08, 0.004), std(0xd9dadc, { metalness: 0.6, roughness: 0.3 }), mx + 0.014, 0.39, -0.16, g);
  add(RB(0.026, 0.13, 0.03, 0.004), std(0xd9dadc, { metalness: 0.6, roughness: 0.3 }), mx + 0.014, 0.33, -0.195, g);
  add(RB(0.008, 0.1, 0.17, 0.003), std(0xf5f5f5, { roughness: 0.2 }), mx + 0.006, 0.15, -0.07, g);
  // CPU water block + round LCD
  const lcdTex = canvasTex(256, 256, gg => {
    gg.fillStyle = '#05070c'; gg.fillRect(0, 0, 256, 256);
    gg.strokeStyle = '#1e2a3a'; gg.lineWidth = 16; gg.beginPath(); gg.arc(128, 128, 100, 0.75 * Math.PI, 2.25 * Math.PI); gg.stroke();
    gg.strokeStyle = '#4fc3ff'; gg.beginPath(); gg.arc(128, 128, 100, 0.75 * Math.PI, 1.55 * Math.PI); gg.stroke();
    gg.fillStyle = '#fff'; gg.font = FONT(64, '300'); gg.textAlign = 'center'; gg.fillText('42°', 128, 146);
    gg.font = FONT(22); gg.fillStyle = '#8aa'; gg.fillText('CPU', 128, 186);
  });
  add(CY(0.037, 0.037, 0.03, 48).rotateZ(Math.PI / 2), std(0xf0f0f0, { roughness: 0.3, metalness: 0.2 }), mx + 0.017, 0.33, -0.1, g);
  add(new THREE.CircleGeometry(0.031, 48).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: lcdTex, roughness: 0.1 }), mx + 0.0325, 0.33, -0.1, g, false);
  const rgbMats = [], bladeMats = [];
  const newRgb = () => { const m = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffffff, emissiveIntensity: 2.2 }); rgbMats.push(m); return m; };
  // Memory sticks
  for (const z of [-0.042, -0.03]) {
    add(B(0.04, 0.133, 0.0075), std(0xf2f2f2, { roughness: 0.3, metalness: 0.4 }), mx + 0.022, 0.33, z, g);
    add(B(0.008, 0.13, 0.0078), newRgb(), mx + 0.046, 0.33, z, g, false);
  }
  // Top 360 radiator + 3 fans
  add(B(0.12, 0.027, 0.397), std(0xf0f0f0, { roughness: 0.5 }), 0.005, 0.425, -0.01, g);
  const fans = [];
  const fan = (x, y, z, rot) => {
    const bm = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.4 });
    bladeMats.push(bm);
    const { f, blades } = makeFan(white, newRgb(), bm);
    f.position.set(x, y, z);
    f.rotation.set(...rot);
    g.add(f);
    fans.push(blades);
  };
  for (const z of [-0.14, -0.01, 0.12]) fan(0.005, 0.399, z, [Math.PI / 2, 0, 0]);
  for (const z of [-0.14, -0.01, 0.12]) fan(0.02, 0.066, z, [-Math.PI / 2, 0, 0]);
  // Water-cooling tubes
  const tube = pts => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), 40, 0.0055, 12), std(0xf4f4f4, { roughness: 0.75 }), 0, 0, 0, g);
  tube([[mx + 0.02, 0.355, -0.085], [mx + 0.05, 0.38, -0.08], [-0.04, 0.405, -0.17], [-0.02, 0.418, -0.2]]);
  tube([[mx + 0.02, 0.355, -0.115], [mx + 0.045, 0.375, -0.14], [-0.05, 0.4, -0.19], [0.02, 0.418, -0.205]]);
  // Vertical GPU: white shroud, three fans facing the side glass, RGB strip
  const gpu = group(0.045, 0.178, -0.005, g);
  add(RB(0.062, 0.14, 0.33, 0.008), white, 0, 0, 0, gpu);
  add(B(0.003, 0.138, 0.328), std(0xcfd1d4, { metalness: 0.8, roughness: 0.3 }), -0.033, 0, 0, gpu);
  add(B(0.004, 0.006, 0.3), newRgb(), 0.0315, 0.063, 0, gpu, false);
  for (const z of [-0.105, 0, 0.105]) {
    const bm = new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.15 });
    bladeMats.push(bm);
    const { f, blades } = makeFan(white, newRgb(), bm);
    f.scale.setScalar(0.82);
    f.position.set(0.034, -0.005, z);
    f.rotation.y = Math.PI / 2;
    gpu.add(f);
    fans.push(blades);
  }
  add(B(0.06, 0.16, 0.012), white, 0.045, 0.18, -0.2, g);
  // Cables
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(mx + 0.004, 0.32, 0.036), new V3(mx + 0.03, 0.3, 0.06), new V3(mx + 0.006, 0.255, 0.085)]), 24, 0.011, 12), std(0xf4f4f4, { roughness: 0.8 }), 0, 0, 0, g);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0.045, 0.25, 0.1), new V3(0.02, 0.29, 0.12), new V3(mx + 0.006, 0.28, 0.12)]), 24, 0.006, 10), std(0xf4f4f4, { roughness: 0.8 }), 0, 0, 0, g);
  const light = new THREE.PointLight(0xffffff, 0.15, 1.2, 2);
  light.position.set(0.02, 0.24, 0.02);
  g.add(light);
  return { g, rgbMats, bladeMats, fans, light };
}

// ---------------- Mesh-back ergonomic office chair ----------------
export function makeChair(fabric) {
  const g = new THREE.Group();
  const alu = std(0xd8d8d8, { metalness: 1, roughness: 0.22 });
  const blackP = std(0x151515, { roughness: 0.55 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const sp = add(RB(0.32, 0.028, 0.048, 0.012), alu, Math.cos(a) * 0.16, 0.085, Math.sin(a) * 0.16, g);
    sp.rotation.set(0, -a, -0.1, 'YXZ');
    const cx = Math.cos(a) * 0.31, cz = Math.sin(a) * 0.31;
    add(RB(0.03, 0.03, 0.04, 0.008), blackP, cx, 0.06, cz, g);
    for (const s of [-1, 1]) {
      const w = add(CY(0.025, 0.025, 0.011, 24).rotateZ(Math.PI / 2), MAT.rubber, cx + Math.cos(a + Math.PI / 2) * s * 0.009, 0.025, cz + Math.sin(a + Math.PI / 2) * s * 0.009, g);
      w.rotation.y = -a + Math.PI / 2;
    }
  }
  add(CY(0.045, 0.055, 0.06, 32), alu, 0, 0.1, 0, g);
  add(CY(0.032, 0.035, 0.13, 32), blackP, 0, 0.19, 0, g);
  add(CY(0.025, 0.025, 0.12, 32), MAT.chrome, 0, 0.3, 0, g);
  add(RB(0.22, 0.05, 0.24, 0.01), blackP, 0, 0.37, 0, g);
  add(RB(0.5, 0.03, 0.48, 0.012), blackP, 0, 0.405, 0, g);
  add(RB(0.49, 0.065, 0.47, 0.03, 5), fabric, 0, 0.45, 0, g);
  // Curved mesh back: a slice of a cylinder, center of curvature on the seat side
  const meshTex = canvasTex(256, 256, gg => {
    gg.clearRect(0, 0, 256, 256);
    gg.strokeStyle = 'rgba(20,20,22,1)'; gg.lineWidth = 7;
    for (let i = 0; i <= 256; i += 32) { gg.beginPath(); gg.moveTo(i, 0); gg.lineTo(i, 256); gg.stroke(); gg.beginPath(); gg.moveTo(0, i); gg.lineTo(256, i); gg.stroke(); }
  }, { repeat: [22, 18] });
  const back = group(0, 0, 0, g);
  back.rotation.x = 0.1;
  const R = 0.62, th = 0.38, bh = 0.6, yc = 0.84;
  add(new THREE.CylinderGeometry(R, R, bh, 48, 1, true, -th, th * 2), new THREE.MeshStandardMaterial({ color: 0x1a1a1c, map: meshTex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.7 }), 0, yc, 0.27 - R, back);
  const border = [];
  for (let i = 0; i <= 16; i++) border.push([-th + (2 * th * i) / 16, bh / 2]);
  for (let i = 0; i <= 8; i++) border.push([th, bh / 2 - (bh * i) / 8]);
  for (let i = 0; i <= 16; i++) border.push([th - (2 * th * i) / 16, -bh / 2]);
  for (let i = 0; i <= 8; i++) border.push([-th, -bh / 2 + (bh * i) / 8]);
  const pts = border.map(([phi, y]) => new V3(R * Math.sin(phi), yc + y, 0.27 - R + R * Math.cos(phi)));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.013, 10, true), blackP, 0, 0, 0, back);
  add(RB(0.34, 0.06, 0.03, 0.012), blackP, 0, 0.66, 0.262, back);
  add(RB(0.06, 0.32, 0.04, 0.015), blackP, 0, 0.5, 0.26, back).rotation.x = -0.3;
  for (const s of [-1, 1]) {
    add(RB(0.035, 0.22, 0.05, 0.012), blackP, s * 0.27, 0.53, 0.04, g);
    add(RB(0.08, 0.028, 0.26, 0.013), std(0x222224, { roughness: 0.8 }), s * 0.27, 0.65, 0.0, g);
  }
  return g;
}

// ---------------- Ceramic mug (lathe) ----------------
export function makeMug() {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.036, 0], [0.039, 0.004], [0.041, 0.09], [0.0395, 0.092], [0.036, 0.088], [0.034, 0.008], [0, 0.008]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(prof, 48), std(0xf1eee8, { roughness: 0.22 }), 0, 0, 0, g);
  add(CY(0.035, 0.035, 0.001, 32), std(0x2a160b, { roughness: 0.15 }), 0, 0.078, 0, g, false);
  add(new THREE.TorusGeometry(0.024, 0.006, 12, 24, Math.PI * 1.1), std(0xf1eee8, { roughness: 0.22 }), 0.044, 0.048, 0, g).rotation.z = -Math.PI * 0.55;
  return g;
}

// ---------------- Floor planter (lathe-turned, matte ceramic) ----------------
export function makePot() {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.13, 0], [0.16, 0.03], [0.17, 0.28], [0.165, 0.3], [0.15, 0.3], [0.15, 0.27], [0, 0.27]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(prof, 64), std(0xd9d4cc, { roughness: 0.85 }), 0, 0, 0, g);
  add(CY(0.15, 0.15, 0.005, 48), std(0x3a2a1e, { roughness: 1 }), 0, 0.27, 0, g, false);
  return g;
}
