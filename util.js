// Shared helpers: geometry, materials, textures, toast
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export { THREE };
export const V3 = THREE.Vector3, C = THREE.Color;
export const rnd = (a, b) => a + Math.random() * (b - a);
export const FONT = (px, w = '') => `${w} ${px}px system-ui,"PingFang SC","Microsoft YaHei",sans-serif`;
export const MONO = px => `${px}px ui-monospace,Consolas,"Cascadia Mono",monospace`;

export const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const RB = (w, h, d, r = 0.01, seg = 4) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.98);
export const CY = (rt, rb, h, s = 32) => new THREE.CylinderGeometry(rt, rb, h, s);

export function add(geo, mat, x, y, z, parent, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = shadow;
  parent.add(m);
  return m;
}
export function group(x, y, z, parent) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
// label can be a function (a label that changes with state)
export const pickable = (obj, label, act) => { obj.userData.pick = { label, act }; };

export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
export const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, ...o });

export function canvasTex(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// Shrink the top face of a box/rounded box inward (keycap / tapered look)
export function taperTop(geo, dx, dz) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox, p = geo.attributes.position;
  const hx = (bb.max.x - bb.min.x) / 2, hz = (bb.max.z - bb.min.z) / 2, top = bb.max.y, bot = bb.min.y;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) - bot) / (top - bot);
    p.setX(i, p.getX(i) * (1 - (dx / hx) * t));
    p.setZ(i, p.getZ(i) * (1 - (dz / hz) * t));
  }
  geo.computeVertexNormals();
  return geo;
}

let toastTimer;
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1800);
}
