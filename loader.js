// Loading screen (classic script, runs before three.js arrives): an isometric blueprint of the room that draws itself
// part by part as the real assets land, plus a build log, download stats and rotating tips. room.js drives it via window.LOADER.
(() => {
  const $ = id => document.getElementById(id);
  const svg = $('ld-plan'), NS = 'http://www.w3.org/2000/svg', S = 30;
  // Isometric projection of room coordinates (meters): x along the back wall, z along the window wall, y up
  const P = (x, z, y = 0) => `${((x - z) * 0.866 * S).toFixed(1)},${((x + z) * 0.5 * S - y * S).toFixed(1)}`;
  const line = pts => 'M' + pts.map(p => P(...p)).join('L');
  const loop = pts => line(pts) + 'Z';
  const box = (x0, x1, z0, z1, y0, y1) => {
    const c = (x, z, y) => [x, z, y];
    const b = [c(x0, z0, y0), c(x1, z0, y0), c(x1, z1, y0), c(x0, z1, y0)], t = b.map(([x, z]) => c(x, z, y1));
    return loop(b) + loop(t) + b.map((p, i) => line([p, t[i]])).join('');
  };
  const ring = (cx, cz, r, y, n = 20) => loop(Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 6.283), cz + r * Math.sin((i / n) * 6.283), y]));
  const onWall = (z, y, r, n = 14) => loop(Array.from({ length: n }, (_, i) => [-0.02, z + r * Math.cos((i / n) * 6.283), y + r * Math.sin((i / n) * 6.283)]));
  // The Lujiazui skyline traced on the window: blocks, the Oriental Pearl (spire + two pearls) and Shanghai Tower
  const sky = [[1.05, 0.5], [1.3, 0.78], [1.55, 0.62], [1.8, 0.95], [2.05, 0.7], [2.3, 0.88], [2.6, 0.72], [2.95, 0.98], [3.2, 0.8], [3.55, 1.12], [3.8, 1.02], [3.95, 1.7], [4.15, 1.25], [4.4, 1.4], [4.65, 0.9], [4.95, 0.74], [5.25, 0.62], [5.55, 0.52]];
  const skyPath = line([[-0.02, 1.0, 0.45], ...sky.flatMap(([z, h], i) => { const z1 = sky[i + 1]?.[0] ?? 5.6; return [[-0.02, z, h], [-0.02, z1, h]]; }), [-0.02, 5.6, 0.45]])
    + line([[-0.02, 3.38, 0.98], [-0.02, 3.38, 2.35]]) + onWall(3.38, 1.15, 0.13) + onWall(3.38, 1.72, 0.09) + line([[-0.02, 1.0, 0.45], [-0.02, 5.6, 0.45]]);

  // [id, progress at which it draws anyway, asset key that draws it as soon as that asset is in, path]
  const PARTS = [
    ['floor', 0.01, 'wood_floor', loop([[0, 0, 0], [6.4, 0, 0], [6.4, 6, 0], [0, 6, 0]]) + Array.from({ length: 7 }, (_, i) => line([[i * 0.9 + 0.5, 0, 0], [i * 0.9 + 0.5, 6, 0]])).join('')],
    ['walls', 0.03, 'painted_plaster_wall', loop([[0, 0, 0], [0, 0, 2.8], [0, 6, 2.8], [0, 6, 0]]) + loop([[0, 0, 0], [0, 0, 2.8], [6.4, 0, 2.8], [6.4, 0, 0]])],
    ['window', 0.06, null, loop([[0, 1, 0.08], [0, 1, 2.66], [0, 5.6, 2.66], [0, 5.6, 0.08]]) + [2.15, 3.3, 4.45].map(z => line([[0, z, 0.08], [0, z, 2.66]])).join('') + line([[0, 1, 0.42], [0, 5.6, 0.42]])],
    ['desk', 0.12, 'white_oak_veneer', loop([[0, 0, 0.75], [2.1, 0, 0.75], [2.1, 0.7, 0.75], [1.25, 0.7, 0.75], [0.95, 0.78, 0.75], [0.78, 0.95, 0.75], [0.7, 1.25, 0.75], [0.7, 1.95, 0.75], [0, 1.95, 0.75]]) + [[2.05, 0.06], [2.05, 0.64], [0.06, 1.9], [0.64, 1.9], [0.06, 0.06]].map(([x, z]) => line([[x, z, 0], [x, z, 0.75]])).join('')],
    ['monitors', 0.88, null, [[0.748, 0.298], [0.298, 0.748]].map(([x, z]) => loop([[x - 0.212, z + 0.212, 0.96], [x + 0.212, z - 0.212, 0.96], [x + 0.212, z - 0.212, 1.32], [x - 0.212, z + 0.212, 1.32]])).join('') + line([[0.11, 0.11, 0.75], [0.11, 0.11, 1.1]])],
    ['pc', 0.88, null, box(1.63, 1.93, 0.07, 0.53, 0.75, 1.22)],
    ['lamp', 0.3, 'desk_lamp_arm_01', line([[0.2, 1.05, 0.75], [0.2, 1.05, 1.2], [0.33, 0.92, 1.53], [0.42, 1.0, 1.45]])],
    ['shelf', 0.3, 'book_encyclopedia_set_01', box(1.2, 2.15, 0, 0.22, 1.6, 1.63) + Array.from({ length: 8 }, (_, i) => line([[1.45 + i * 0.05, 0.05, 1.63], [1.45 + i * 0.05, 0.05, 1.89]])).join('')],
    ['sofa', 0.35, 'wool_boucle', box(2.58, 3.52, 1.6, 3.8, 0.07, 0.45) + box(2.58, 2.8, 1.6, 3.8, 0.45, 0.85) + box(2.58, 3.52, 1.6, 1.8, 0.45, 0.62) + box(2.58, 3.52, 3.6, 3.8, 0.45, 0.62)],
    ['coffee', 0.45, 'coffee_table_round_01', ring(4.45, 2.7, 0.48, 0.36) + ring(4.45, 2.7, 0.3, 0, 12) + line([[4.45, 2.7, 0], [4.45, 2.7, 0.36]])],
    ['records', 0.5, 'modern_wooden_cabinet', box(1.48, 3.92, 5.48, 6, 0, 0.68) + box(2.43, 2.88, 5.55, 5.9, 0.68, 0.78) + ring(2.6, 5.72, 0.15, 0.79, 14)],
    ['plant', 0.45, 'pachira_aquatica_01', ring(0.55, 5.45, 0.17, 0.3) + ring(0.55, 5.45, 0.13, 0, 14) + line([[0.55, 5.45, 0.3], [0.5, 5.4, 1.0], [0.6, 5.5, 1.5]]) + ring(0.55, 5.45, 0.45, 1.45, 16)],
    ['plant2', 0.45, 'potted_plant_02', ring(6.0, 4.0, 0.22, 0.33) + ring(6.0, 4.0, 0.35, 0.75, 14)],
    ['media', 0.9, null, box(5.98, 6.4, 1.8, 3.6, 0.1, 0.46) + loop([[6.36, 2.22, 1.0], [6.36, 3.18, 1.0], [6.36, 3.18, 1.56], [6.36, 2.22, 1.56]])],
    ['fridge', 0.94, null, box(5.05, 5.65, 5.36, 6, 0, 1.52) + line([[5.05, 5.36, 1.06], [5.65, 5.36, 1.06]])],
    ['case', 0.94, null, box(5.97, 6.4, 0.39, 1.21, 0, 1.85) + [0.55, 0.98, 1.4].map(y => loop([[5.97, 0.39, y], [6.4, 0.39, y], [6.4, 1.21, y], [5.97, 1.21, y]])).join('')],
    ['skyline', 0.7, 'night', skyPath],
  ];
  const paths = {}, byKey = {};
  for (const [id, , key, d] of PARTS) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('pathLength', '1');
    p.setAttribute('class', `pt ${['floor', 'walls', 'window'].includes(id) ? 'base' : ''} ${id === 'skyline' ? 'sky' : ''}`);
    svg.appendChild(p);
    paths[id] = p;
    if (key) byKey[key] = id;
  }
  // Fit the viewBox to the drawing
  const bb = svg.getBBox();
  svg.setAttribute('viewBox', `${bb.x - 8} ${bb.y - 8} ${bb.width + 16} ${bb.height + 16}`);
  const draw = id => paths[id] && !paths[id].classList.contains('on') && paths[id].classList.add('on');

  // Build log
  const log = $('ld-log');
  function logLine(text) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><b class="wait"><i></i><i></i><i></i></b>';
    li.firstChild.textContent = text;
    log.appendChild(li);
    while (log.children.length > 9) log.firstChild.remove();
    return (st = 'ok') => { const b = li.lastChild; b.className = st; b.textContent = st === 'ok' ? '完毕' : '失败'; };
  }
  const engine = logLine('载入 3D 引擎 three.js');

  // Progress: the number counts up smoothly toward the real value
  let target = 0, shown = 0, ease = 0.12;
  const pctEl = $('ld-pct'), fill = $('ld-fill'), bar = fill.parentElement;
  (function tick() {
    shown += (target - shown) * ease;
    if (target - shown < 0.002) shown = target;
    const pct = Math.floor(shown * 100);
    pctEl.textContent = String(pct).padStart(2, '0');
    fill.style.transform = `scaleX(${shown})`;
    bar.setAttribute('aria-valuenow', pct);
    if (shown < 1 || !$('loading').classList.contains('done')) requestAnimationFrame(tick);
  })();

  // Real bytes downloaded (resource timing), speed and elapsed time
  const t0 = performance.now(), stat = $('ld-stat');
  let bytes = 0;
  try {
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (/\/assets\/|three/.test(e.name)) bytes += e.encodedBodySize || e.transferSize || 0; })
      .observe({ type: 'resource', buffered: true });
  } catch { /* old browsers: no stats */ }
  const statTimer = setInterval(() => {
    const s = (performance.now() - t0) / 1000, mb = bytes / 1048576;
    stat.textContent = `已下载 ${mb.toFixed(1)} MB · ${s > 1 ? (mb / s).toFixed(1) : '–'} MB/s · 用时 ${Math.floor(s)}s`;
    if (s > 12) $('ld-slow').hidden = false;  // still going after 12 s: reassure
  }, 250);

  // Rotating tips
  const TIPS = ['拖动鼠标环顾四周，WASD 或方向键走动', '点墙上的黑胶唱片，它会飞到唱机上播放', '走到落地窗前继续滚动滚轮，可以拉近看陆家嘴',
    '拿起茶几上的手柄，电视会切到小游戏', '点窗户换天气，iPad 上能调时间和灯光', '打开 MacBook 的终端，输入 help 试试'];
  let tipI = Math.floor(Math.random() * TIPS.length);
  const tipEl = $('ld-tip');
  tipEl.textContent = TIPS[tipI];
  const tipTimer = setInterval(() => {
    tipEl.classList.add('out');
    setTimeout(() => { tipI = (tipI + 1) % TIPS.length; tipEl.textContent = TIPS[tipI]; tipEl.classList.remove('out'); }, 350);
  }, 3800);

  window.LOADER = {
    log: logLine,
    engineReady: () => engine(),
    progress(f) {
      target = Math.max(target, Math.min(1, f));
      for (const [id, at] of PARTS) if (target >= at) draw(id);
    },
    part: key => draw(byKey[key]),
    finish() {
      this.progress(1);
      ease = 0.3;  // a fast (cached) load must still visibly reach 100 before the fade
      $('ld-title').textContent = '布置完成';
      $('loading').classList.add('ready');
      clearInterval(tipTimer);
      clearInterval(statTimer);
      setTimeout(() => { $('loading').classList.add('done'); $('loading').removeAttribute('aria-busy'); }, 900);
    },
  };
})();
