// The view out the window: the Bund toward Lujiazui. Night = the Poly Haven shanghai_bund panorama (CC0); day = a real panorama shot from
// the Bund ("Panorama of Lujiazui Area and the Bund", Soramimi, Wikimedia Commons, CC BY-SA 4.0), cropped to the Pudong bank.
// The sky is repainted via a mask (sunny / sunset / overcast); the river below the horizon is computed live.
import { THREE, V3, C, rnd } from './util.js';
import { state, WEATHERS } from './state.js';

const smooth = THREE.MathUtils.smoothstep;

// Calibration: night panorama — Oriental Pearl at u=0.5875, Shanghai Tower at u=0.6615. Day crop (x 0.09-0.71, y 0-0.56 of the source):
// Oriental Pearl x=0.3612, Shanghai Tower x=0.4524, waterline y=0.5218 (source coords), Shanghai Tower roof y=0.123.
// SKYLINE_AZ is the world azimuth (atan2(z,x)) where the skyline center lands — the window is on the -x wall, so it points out through it.
const SKYLINE_AZ = -2.93;
const PANO_CENTER = (0.6245 - 0.5) * Math.PI * 2;          // panorama-space azimuth of the skyline center
const CX = u => (u - 0.09) / 0.62, CY = v => v / 0.56;        // source -> crop coordinates
const DAY_HFOV = ((0.6615 - 0.5875) * Math.PI * 2) / (CX(0.4524) - CX(0.3612));  // angle the crop spans (from the angle between the two towers)
const DAY_C = CX((0.3612 + 0.4524) / 2), DAY_W = CY(0.5218);  // crop x of the skyline center, crop y of the waterline
const DAY_X = [CX(0.105), CX(0.69)];                           // past these the photo shows the near promenade, not the far bank
const EL_H = 0.0157;                                        // horizon elevation in the panorama
const HT = 85;                                              // eye height above the river (m): a high floor on the Bund; the far bank is ~480 m away
const DAY_VK = (0.373 - EL_H) / (CY(0.5218) - CY(0.123));   // radians per unit of crop height (Shanghai Tower roof sits at el 0.373 in the night panorama)

const vert = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const frag = /* glsl */`
uniform sampler2D tNight, tNightHi, tDay, tMask;
uniform vec4 uHiRect;
uniform vec2 uDayX;
uniform float uDayC, uDayW;    // where the 16K skyline crop sits in the panorama: u0, u1, v0, v1
uniform float uDrop, uHt, uZoom, uCenter, uOff, uPanoC, uHFov, uVK, uElH, uNight, uCloud, uRain, uFog, uFlash, uTime, uExposure, uNightExp;
uniform vec3 uSkyTop, uSkyHor, uTint, uFogCol, uPlane;
uniform vec4 uBoat[3];   // lat, g (m), velocity (m/s, sign = direction), kind (0 tour boat, 1 barge, 2 speedboat, -1 none)
varying vec3 vDir;
#define PI 3.14159265
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= .5; } return s; }

vec3 view(float az, float el) {
  float paz = az + uOff;                                   // panorama-space azimuth
  vec2 nuv = vec2(fract(paz / (2. * PI) + .5), el / PI + .5);
  vec2 huv = (nuv - uHiRect.xz) / (uHiRect.yw - uHiRect.xz);
  // Sampled unconditionally (mipmapping needs it), blended in over a soft border
  float hw = clamp(min(min(huv.x, 1. - huv.x) * 30., min(huv.y, 1. - huv.y) * 12.), 0., 1.);
  vec3 night = mix(texture2D(tNight, nuv).rgb, texture2D(tNightHi, clamp(huv, 0., 1.)).rgb, hw) * uNightExp;
  night *= mix(1., .65, smoothstep(.1, .55, el));          // darker sky overhead, less purple haze
  float rel = mod(paz - uPanoC + PI, 2. * PI) - PI;
  float x = uDayC + rel / uHFov;
  float yImg = uDayW - (el - uElH) / uVK;
  vec2 duv = vec2(clamp(x, .001, .999), 1. - clamp(yImg, .001, .999));
  vec3 photo = texture2D(tDay, duv).rgb;
  float mask = yImg < 0. ? 1. : smoothstep(.12, .5, texture2D(tMask, duv).r);  // pushed toward sky: the photo's white sky was leaking round the building edges as a halo
  photo = mix(pow(photo, vec3(1.25)) * 1.12, photo, mask);  // shot on a hazy day: give the buildings back some contrast
  // Far up- and down-river, past what the photo covers: a low, hazy distant city (never a copy of the real skyline)
  float inPhoto = smoothstep(uDayX.x, uDayX.x + .015, x) * (1. - smoothstep(uDayX.y - .015, uDayX.y, x));
  float hFar = uElH + .003 + .016 * fbm(vec2(az * 22., 3.)) * fbm(vec2(az * 5., 7.));
  photo = mix(mix(vec3(.46, .48, .5), vec3(.62, .66, .7), smoothstep(uElH, hFar, el) * .5), photo, inPhoto);
  mask = mix(step(hFar, el), mask, inPhoto);
  float h = clamp(el / .55, 0., 1.);
  vec3 grad = mix(uSkyHor, uSkyTop, pow(h, .55));
  float cl = smoothstep(.5, .9, fbm(vec2(az * 2.5, el * 9.) + uTime * .004));
  grad = mix(grad, mix(uSkyHor, vec3(1.), .5), cl * .3 * (1. - h * .5));
  vec3 sky = mix(grad, photo * uTint * mix(1., .6, uRain), uCloud);
  vec3 day = mix(photo * uTint, sky, mask);
  return mix(day, night, uNight);
}

// The near bank right below the building (g = ground distance, lat = sideways, in meters): Zhongshan Road traffic + the Bund promenade
vec3 bank(float g, float lat) {
  float n = uNight;
  vec3 col;
  if (g > 45.) {                                            // promenade: stone paving, railing at the river edge
    col = mix(vec3(.55, .53, .5), vec3(.05, .05, .06), n) * (.9 + .1 * noise(vec2(lat, g) * .7));
    if (g > 68.6) col = vec3(.08);
  } else if (g > 40.) col = mix(vec3(.18, .26, .15), vec3(.015, .025, .015), n) * (.6 + .6 * noise(vec2(lat, g) * .4));  // tree strip
  else if (g > 15.) {                                       // road: lane markings + moving cars (headlights / taillights at night)
    col = mix(vec3(.2, .2, .21), vec3(.03, .03, .035), n);
    float dash = step(.5, fract(lat / 6.));
    if (abs(g - 27.5) < .12) col = mix(col, vec3(.8, .65, .2), .8);
    else if ((abs(g - 33.5) < .08 || abs(g - 21.5) < .08) && dash > 0.) col = mix(col, vec3(.85), .7 - .4 * n);
    for (int k = 0; k < 4; k++) {
      float lane = 36.5 - float(k) * 6., dir = k < 2 ? 1. : -1.;
      if (abs(g - lane) < 1.) {
        float p = lat - dir * (11. + float(k) * 1.7) * uTime, cell = floor(p / 15.), f = fract(p / 15.) * 15.;
        float h = hash(vec2(cell, float(k)));
        if (h > .35 && f > 5. && f < 9.6) {
          vec3 body = h > .8 ? vec3(.9) : h > .6 ? vec3(.08) : h > .5 ? vec3(.55, .08, .06) : vec3(.6, .62, .65);
          col = mix(body, vec3(.02), n * .85);
          float front = dir > 0. ? 9.6 - f : f - 5.;
          col += n * (front < .5 ? vec3(2.5, 2.3, 2.) : 4.6 - front > 4.1 ? vec3(1.6, .1, .08) : vec3(0.));
        }
      }
    }
  } else col = mix(vec3(.45, .44, .42), vec3(.04), n);     // sidewalk at the foot of the building
  // Street lamps along the promenade: light pools at night
  float lk = floor(lat / 18. + .5) * 18.;
  col += n * vec3(1., .75, .45) * (exp(-((lat - lk) * (lat - lk) + (g - 62.) * (g - 62.)) * .02) * .9 + exp(-((lat - lk) * (lat - lk) + (g - 62.) * (g - 62.)) * 3.) * 4.);
  return col;
}

void main() {
  vec3 d = normalize(vDir);
  float az = atan(d.z, d.x), elw = asin(clamp(d.y, -1., 1.));
  float rel = mod(az - uCenter + PI, 2. * PI) - PI;
  // Telephoto compression: as if you were farther from the skyline, so the whole skyline fits in the window
  float azc = uCenter + rel * uZoom;
  vec3 col;
  float near = 0.;
  // High floor: the far bank sits uDrop below eye level; below that you look down onto the river and the near bank
  if (elw > -uDrop) {
    col = view(azc, uElH + (elw + uDrop) * uZoom);
    // A plane crossing the night sky: red beacon + white strobe
    if (uPlane.z > 0.) {
      float da = (mod(az - uPlane.x + PI, 2. * PI) - PI) * cos(elw), de = elw - uPlane.y, r2 = da * da + de * de;
      col += uNight * (vec3(1., .15, .1) * step(.5, fract(uTime * .7)) * exp(-r2 / 2e-6) * 3. + vec3(1.) * step(.9, fract(uTime * 1.1)) * exp(-r2 / 1.2e-6) * 6.);
    }
  } else {
    float g = uHt / tan(-elw), lat = g * tan(clamp(rel, -1.4, 1.4));
    near = 1. - clamp(g / 500., 0., 1.);
    if (g > 70.) {
      float depth = -uDrop - elw;
      // Boats: hull, a Kelvin wake (two arms at ~19.5° + a turbulent trail) that also breaks up the reflections, light streaks at night
      float wake = 0.;
      vec3 glow = vec3(0.), hullCol = vec3(0.);
      float hullA = 0.;
      for (int k = 0; k < 3; k++) {
        vec4 b = uBoat[k];
        if (b.w < 0.) continue;
        float len = b.w < .5 ? 26. : b.w < 1.5 ? 40. : 7., wid = b.w < .5 ? 6. : b.w < 1.5 ? 8. : 2.4;
        float spd = abs(b.z);
        vec2 q = vec2((lat - b.x) * sign(b.z), g - b.y);   // q.x points to the bow
        float s = -q.x - len * .5;
        if (s > -len && s < 500.) {
          float sp = max(s, 0.), spread = wid * .5 + sp * .354;
          float arms = exp(-pow((abs(q.y) - spread) / (1. + sp * .04), 2.)) * (.55 + .45 * sin(sp * .8 - uTime * 3.));
          float trail = exp(-q.y * q.y / (wid * wid * .3 + sp * .5)) * step(0., s);
          wake += (arms * .7 + trail) * exp(-sp / (25. + spd * 8.)) * clamp(spd / 6., .3, 1.);
        }
        float taper = q.x > len * .2 ? 1. - (q.x - len * .2) / (len * .3) : 1.;
        if (abs(q.x) < len * .5 && abs(q.y) < wid * .5 * taper) {
          float rim = step(wid * .36 * taper, abs(q.y));
          vec3 dc, nc;
          if (b.w < .5) {        // tour boat: white with a long window band; at night strings of colour LEDs + warm windows
            dc = mix(vec3(.82, .84, .86), vec3(.25, .33, .42), (1. - rim) * step(.5, fract(q.x * .35)));
            nc = mix(vec3(.9, .6, .3) * step(.45, fract(q.x * .5)) * 1.4, .5 + .5 * cos(6.28 * (q.x * .03 + uTime * .15 + vec3(0., .33, .67))), rim) * 2.2;
          } else if (b.w < 1.5) { // barge: dark hull, open hold, white wheelhouse at the stern
            dc = q.x < -len * .32 ? vec3(.85) : mix(vec3(.38, .3, .22), vec3(.12, .1, .1), rim);
            nc = q.x < -len * .32 ? vec3(1., .9, .7) * step(.5, fract(q.y * .6)) * 1.5 : vec3(.02);
          } else {                // speedboat
            dc = q.x > 0. && abs(q.y) < wid * .25 ? vec3(.1, .12, .15) : vec3(.92);
            nc = vec3(.03) + vec3(1.) * step(len * .3, q.x) * 2.;
          }
          hullCol = mix(dc * uTint, nc, uNight);
          hullA = 1.;
        }
        // Night: the lights' reflection stretches toward you across the water
        if (b.w < .5 && q.y < -wid * .5 && abs(q.x) < len * .45)
          glow += uNight * vec3(1., .7, .5) * exp((q.y + wid * .5) / 10.) * .4 * (.5 + noise(vec2(q.x * .6, q.y * .7 + uTime * 2.)));
      }
      float w = noise(vec2(lat * .09, g * .3 + uTime * .7)) * 2. - 1.;
      float w2 = noise(vec2(lat * .025 - uTime * .15, g * .06 - uTime * .25)) * 2. - 1.;
      w += min(wake, 1.5) * (noise(vec2(lat * .5, g * 1.2 + uTime * 3.)) * 2. - 1.) * 2.5;
      vec3 refl = view(azc + (w + w2) * mix(.006, .0025, uNight), uElH + depth * uZoom * .9 + abs(w) * depth * mix(.6, .2, uNight));
      refl *= mix(1., smoothstep(.1, .5, dot(refl, vec3(.3, .5, .2))) * 1.3, uNight);  // at night the water mirrors the lights, not the hazy sky
      // By day the Huangpu is silty brown-grey and only half mirrors the bank; at night the dark water carries the lights
      float fres = mix(.12, .85, exp(-depth * 5.)) * mix(.42, 1., uNight);
      vec3 water = mix(vec3(.025, .04, .05), vec3(.27, .25, .2) * uTint, 1. - uNight) * (1. - .3 * uRain);
      col = mix(water, refl, fres);
      col += min(wake, 1.2) * mix(vec3(.3, .32, .33) * uTint, vec3(.035, .04, .05), uNight);  // churned, foamy water
      col += glow;
      col = mix(col, hullCol, hullA);
    } else col = bank(g, lat);
  }
  // AgX in the final pass flattens photos: give back some saturation and contrast (more at night, where the source is hazy)
  float lum = dot(col, vec3(.2126, .7152, .0722));
  col = max(mix(vec3(lum), col, 1.2 + .15 * uNight), 0.);
  col = pow(col, vec3(1. + .25 * uNight)) * (1. + .15 * uNight);
  col = mix(col, uFogCol, uFog * mix(1., .3, near));
  col += uFlash;
  gl_FragColor = vec4(col * uExposure, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const glassFrag = /* glsl */`
uniform float uRain, uTime, uAsp;
uniform vec3 uTint;
varying vec2 vUv;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float drops(vec2 uv, float scale, float t) {
  uv *= scale;
  vec2 id = floor(uv), f = fract(uv) - .5;
  float n = h21(id);
  if (fract(n * 3.3) < .4) return 0.;
  vec2 p = vec2(n - .5, fract(n * 13.7) - .5) * .6;
  float slide = step(.82, fract(n * 7.1));
  p.y += slide * (.45 - fract(t * .12 + n) * .9);
  float r = mix(.05, .14, fract(n * 91.3));
  float d = length((f - p) * vec2(1., 1.25));
  float drop = smoothstep(r, r * .5, d);
  float trail = slide * smoothstep(.03, .0, abs(f.x - p.x)) * smoothstep(p.y, p.y + .5, f.y) * .35;
  return max(drop, trail);
}
void main() {
  vec2 uv = vUv * vec2(uAsp, 1.) * 1.6;
  float a = drops(uv, 22., uTime) + drops(uv + .37, 38., uTime * 1.3) * .8 + drops(uv + .71, 60., uTime) * .6;
  a = clamp(a, 0., 1.) * uRain;
  gl_FragColor = vec4(uTint, .035 + a * .5);
  #include <colorspace_fragment>
}`;

export function createOutside(scene, renderer, glassGeo, glassPos, loader) {
  const tex = (url, srgb = true) => {
    const t = loader.load(url);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    t.generateMipmaps = true;
    return t;
  };
  const night = tex('assets/sky/night.jpg');
  night.wrapS = THREE.RepeatWrapping;
  const uniforms = {
    tNight: { value: night }, tNightHi: { value: tex('assets/sky/night_hi.jpg') }, uHiRect: { value: new THREE.Vector4(0.5, 0.760009765625, 0.48095703125, 0.6591796875) }, tDay: { value: tex('assets/sky/day.jpg') }, tMask: { value: tex('assets/sky/day_mask.png', false) },
    uDayC: { value: DAY_C }, uDayW: { value: DAY_W }, uDayX: { value: new THREE.Vector2(...DAY_X) },
    uDrop: { value: Math.atan(HT / 480) }, uHt: { value: HT }, uZoom: { value: 1.4 }, uCenter: { value: SKYLINE_AZ }, uOff: { value: PANO_CENTER - SKYLINE_AZ }, uPanoC: { value: PANO_CENTER }, uHFov: { value: DAY_HFOV }, uVK: { value: DAY_VK }, uElH: { value: EL_H },
    uNight: { value: 0 }, uCloud: { value: 0 }, uRain: { value: 0 }, uFog: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 },
    uExposure: { value: 1.6 }, uNightExp: { value: 1.25 },
    uBoat: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, -1)) }, uPlane: { value: new V3() },
    uSkyTop: { value: new C() }, uSkyHor: { value: new C() }, uTint: { value: new C(1, 1, 1) }, uFogCol: { value: new C() },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 64, 32), new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false }));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  // Raindrops on the window glass
  glassGeo.computeBoundingBox();
  const gs = glassGeo.boundingBox.getSize(new V3());
  const glassU = { uAsp: { value: Math.max(gs.x, gs.z) / gs.y }, uRain: { value: 0 }, uTime: { value: 0 }, uTint: { value: new C(0.85, 0.9, 0.95) } };
  const glass = new THREE.Mesh(glassGeo, new THREE.ShaderMaterial({
    uniforms: glassU, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: glassFrag,
  }));
  glass.position.copy(glassPos);
  scene.add(glass);

  // Rain streaks + snow outside the window
  const BOX = { x0: -9, x1: -0.35, y0: -3, y1: 6, z0: -1.5, z1: 7.5 };
  const RAIN = 2200, rainArr = new Float32Array(RAIN * 6);
  for (let i = 0; i < RAIN; i++) {
    const x = rnd(BOX.x0, BOX.x1), y = rnd(BOX.y0, BOX.y1), z = rnd(BOX.z0, BOX.z1);
    rainArr.set([x, y, z, x + 0.02, y - 0.28, z + 0.01], i * 6);
  }
  const rainGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(rainArr, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xc8d4e0, transparent: true, opacity: 0.35 }));
  rain.frustumCulled = false;
  scene.add(rain);
  const SNOW = 1600, snowArr = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) snowArr.set([rnd(BOX.x0, BOX.x1), rnd(BOX.y0, BOX.y1), rnd(BOX.z0, BOX.z1)], i * 3);
  const snowGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(snowArr, 3));
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const dg = dot.getContext('2d'), rg = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = rg; dg.fillRect(0, 0, 32, 32);
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.035, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false }));
  snow.frustumCulled = false;
  scene.add(snow);

  const env = { cloud: 0, fog: 0.04, rain: 0, snow: 0 };
  const COL = {
    topDay: new C(0.16, 0.36, 0.78), horDay: new C(0.62, 0.76, 0.92),
    topDusk: new C(0.2, 0.24, 0.5), horDusk: new C(1.0, 0.58, 0.34),
    tintSun: new C(1.12, 1.08, 1.0), tintDusk: new C(1.05, 0.7, 0.5), fogDay: new C(0.72, 0.75, 0.78), fogNight: new C(0.1, 0.09, 0.14),
  };
  let flash = 0;
  // Random events: boats go up and down the Huangpu, planes cross the night sky
  const boats = [0, 1, 2].map(() => ({ on: false }));
  const SPEED = [[6, 9], [4, 6], [14, 20]];
  function spawnBoat(b, inView) {
    const kind = Math.random() < 0.45 ? 0 : Math.random() < 0.6 ? 1 : 2;
    const v = rnd(...SPEED[kind]) * (Math.random() < 0.5 ? -1 : 1);
    let g = 0;
    for (let i = 0; i < 8 && (!g || boats.some(o => o !== b && o.on && Math.abs(o.g - g) < 45)); i++) g = rnd(110, 420);
    Object.assign(b, { on: true, kind, v, g, lat: inView ? rnd(-0.3, 0.3) * g : -Math.sign(v) * (g * 1.6 + 60) });
  }
  spawnBoat(boats[0], true);
  const plane = { on: false, az: 0, el: 0, w: 0 };
  const out = { day: 1, dusk: 0, night: 0, sunDir: new V3(), skyCol: new C(), env };

  out.update = (dt, t, camera) => {
    sky.position.copy(camera.position);
    const P = WEATHERS[state.weather], k = 1 - Math.exp(-dt * 1.2);
    env.cloud += (P.cloud - env.cloud) * k;
    env.fog += (P.fog - env.fog) * k;
    env.rain += ((P.rain || 0) - env.rain) * k;
    env.snow += ((P.snow || 0) - env.snow) * k;

    const a = ((state.hour - 6) / 12) * Math.PI, alt = Math.sin(a);
    out.day = smooth(alt, -0.05, 0.3);
    out.night = 1 - smooth(alt, -0.14, 0.06);
    out.dusk = (1 - smooth(Math.abs(alt), 0.0, 0.42)) * (1 - out.night * 0.7);
    out.sunDir.set(-0.8, Math.max(alt, -0.2) * 0.9 + 0.08, -Math.cos(a) * 0.6).normalize();

    const u = uniforms;
    u.uTime.value = t;
    u.uNight.value = out.night;
    u.uExposure.value = 1.5 - 0.75 * out.night;
    u.uCloud.value = env.cloud;
    u.uRain.value = env.rain;
    u.uSkyTop.value.copy(COL.topDay).lerp(COL.topDusk, out.dusk);
    u.uSkyHor.value.copy(COL.horDay).lerp(COL.horDusk, out.dusk);
    const bright = 0.35 + 0.65 * out.day;
    u.uTint.value.setScalar(1).lerp(COL.tintSun, 1 - env.cloud).lerp(COL.tintDusk, out.dusk).multiplyScalar(bright * (1 - 0.3 * env.rain));
    u.uSkyTop.value.multiplyScalar(bright);
    u.uSkyHor.value.multiplyScalar(0.5 + 0.5 * bright);
    u.uFogCol.value.copy(COL.fogDay).multiplyScalar(0.3 + 0.7 * out.day).lerp(COL.fogNight, out.night);
    if (env.snow > 0.1) u.uFogCol.value.lerp(new C(0.85, 0.87, 0.9).multiplyScalar(0.25 + 0.75 * out.day), env.snow * 0.5);
    u.uFog.value = env.fog;
    if (flash > 0) flash = Math.max(0, flash - dt * 5);
    else if (env.rain > 0.6 && Math.random() < dt * 0.05) flash = 1;
    u.uFlash.value = flash * flash * 0.6;
    boats.forEach((b, i) => {
      if (b.on) { b.lat += b.v * dt; if (Math.abs(b.lat) > b.g * 1.6 + 140) b.on = false; }
      else if (Math.random() < dt / 14) spawnBoat(b, false);
      u.uBoat.value[i].set(b.lat, b.g, b.v, b.on ? b.kind : -1);
    });
    if (plane.on) { plane.az += plane.w * dt; if (Math.abs(plane.az - SKYLINE_AZ) > 1.3) plane.on = false; }
    else if (out.night > 0.5 && Math.random() < dt / 35) {
      const w = rnd(0.012, 0.02) * (Math.random() < 0.5 ? -1 : 1);
      Object.assign(plane, { on: true, w, el: rnd(0.08, 0.3), az: SKYLINE_AZ - Math.sign(w) * 1.25 });
    }
    u.uPlane.value.set(plane.az, plane.el, plane.on ? 1 : 0);
    out.flash = flash;

    out.skyCol.copy(u.uSkyHor.value).lerp(u.uFogCol.value, Math.max(env.cloud * 0.6, env.fog));
    state.skyHex = out.skyCol.clone().multiplyScalar(0.85).getHexString();

    glassU.uRain.value = env.rain;
    glassU.uTime.value = t;
    const nr = Math.floor(RAIN * env.rain);
    rainGeo.setDrawRange(0, nr * 2);
    if (nr) {
      const fall = 11 * dt, span = BOX.y1 - BOX.y0;
      for (let i = 0; i < nr; i++) {
        const o = i * 6;
        rainArr[o + 1] -= fall; rainArr[o + 4] -= fall;
        if (rainArr[o + 4] < BOX.y0) { rainArr[o + 1] += span; rainArr[o + 4] += span; }
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    const ns = Math.floor(SNOW * env.snow);
    snowGeo.setDrawRange(0, ns);
    if (ns) {
      for (let i = 0; i < ns; i++) {
        const o = i * 3;
        snowArr[o + 1] -= 0.7 * dt;
        snowArr[o + 2] += Math.sin(t * 0.8 + i) * 0.003;
        if (snowArr[o + 1] < BOX.y0) snowArr[o + 1] = BOX.y1;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
  };
  return out;
}
