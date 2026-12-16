// The UI on the four screens: canvas preview (in 3D) + the real interactive HTML when focused
import { FONT, MONO } from './util.js';
import { state, WEATHERS, RGB_MODES, fmtHour, setWeather, setHour, followClock, toggle, cycleRGB, onChange } from './state.js';
import { makeGame } from './game.js';

const S = window.SITE;
export const screens = {};      // id -> { mesh, w, h, app, redraw }
export const hooks = {};        // room.js fills these in: goHome etc.

function bar(g, W, title, light, top = 0) {
  g.fillStyle = light ? '#e9e2d6' : 'rgba(255,255,255,.06)';
  g.fillRect(0, top, W, 40);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(22 + i * 22, top + 20, 7, 0, 7); g.fill(); });
  g.fillStyle = light ? '#8a7d70' : 'rgba(255,255,255,.6)';
  g.font = FONT(18);
  g.fillText(title, 100, top + 26);
}
const barHTML = t => `<div class="bar"><i></i><i></i><i></i><span>${esc(t)}</span></div>`;
function wrapText(g, text, x, y, maxW, lh, max = 3) {
  const lines = [''];
  for (const ch of String(text)) {
    if (g.measureText(lines[lines.length - 1] + ch).width > maxW) lines.push(ch);
    else lines[lines.length - 1] += ch;
  }
  lines.slice(0, max).forEach((l, i) => g.fillText(l, x, y + i * lh));
}
function desktopBg(g, W, H, a, b) {
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, a); gr.addColorStop(1, b);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}

// ---------- Terminal ----------
export const term = { lines: ['Last login: 今天 on ttys000', '欢迎来我的房间。输入 help 看看能做什么。'], out: null };
export function say(...ls) {
  for (const l of ls) {
    term.lines.push(l);
    if (term.out) {
      const d = document.createElement('div');
      d.textContent = l;
      if (l.startsWith('$ ')) d.className = 'cmd';
      term.out.appendChild(d);
      term.out.scrollTop = 1e9;
    }
  }
  screens.mac?.redraw();
}
const CMDS = {
  help: () => say('可用命令：', '  about        关于我', '  works        作品列表', '  open <n>     看第 n 个作品',
    '  articles     我写的文章', '  contact      联系方式', '  weather <晴|多云|雨|雪|雾>', '  time <0-24>  调窗外的时间（now 回到现在）',
    '  lamp | light | rgb    台灯 / 主灯 / 主机灯效', '  close        合上 MacBook', '  date | clear'),
  about: () => say(`${S.name} — ${S.role}`, S.bio),
  whoami: () => say('guest'),
  works: () => say(...S.works.map((w, i) => `  ${i + 1}. ${w.title}  [${w.tag}]`)),
  ls: () => CMDS.works(),
  open: n => {
    const w = S.works[+n - 1];
    if (!w) return say('用法：open 1');
    say(`${w.title}：${w.desc}`);
    if (w.link) { say('在新标签页打开…'); window.open(w.link, '_blank', 'noopener'); }
  },
  articles: () => say(...(S.articles.length ? S.articles.map(a => `  · ${a.title}  ${a.date}`) : ['  还没写'])),
  contact: () => { const c = S.contact; say(c.email ? `  邮箱 ${c.email}` : '  （还没填邮箱）', ...(c.github ? [`  GitHub ${c.github}`] : []), ...(c.wechat ? [`  微信 ${c.wechat}`] : [])); },
  weather: k => {
    const key = Object.keys(WEATHERS).find(x => x === k || (k && WEATHERS[x].label.includes(k)));
    if (!key) return say('试试：weather 雨');
    setWeather(key);
    say(`窗外变成了「${WEATHERS[key].label}」`);
  },
  time: h => {
    if (h === 'now') { followClock(); return say('窗外回到现实时间'); }
    const v = parseFloat(h);
    if (!(v >= 0 && v <= 24)) return say('试试：time 20');
    setHour(v % 24);
    say(`窗外时间调到 ${fmtHour(v % 24)}`);
  },
  lamp: () => say(toggle('lamp') ? '台灯开了' : '台灯关了'),
  light: () => say(toggle('ceil') ? '主灯开了' : '主灯关了'),
  rgb: () => say(`主机灯效：${cycleRGB()}`),
  close: () => { say('合上了。'); setTimeout(() => { hooks.goHome?.(); setTimeout(() => toggle('macOpen'), 500); }, 400); },
  date: () => say(new Date().toLocaleString('zh-CN')),
  clear: () => { term.lines = []; if (term.out) term.out.innerHTML = ''; screens.mac.redraw(); },
  sudo: () => say('权限不够，但心意收到了。'),
};
function run(input) {
  const [c, ...a] = input.trim().split(/\s+/);
  if (!c) return;
  say(`$ ${input.trim()}`);
  (CMDS[c.toLowerCase()] || (() => say(`zsh: command not found: ${c}（输入 help）`)))(a.join(' '));
}

export const game = makeGame();
export const tvVideo = { i: 0 };  // index of the video on the TV (room.js plays it on the screen)
const VIDS = S.videos || [];

// ---------- The apps ----------
export const apps = {
  works: {
    title: '左屏 · 作品集', cols: 60,
    draw(g, W, H) {
      desktopBg(g, W, H, '#1c2230', '#3a3350');
      bar(g, W, '作品集');
      const pad = 26, cw = (W - pad * 4) / 3, ch = 150;
      S.works.slice(0, 6).forEach((w, i) => {
        const x = pad + (i % 3) * (cw + pad), y = 66 + Math.floor(i / 3) * (ch + pad);
        g.fillStyle = w.color; g.beginPath(); g.roundRect(x, y, cw, ch, 12); g.fill();
        g.fillStyle = '#fff'; g.font = FONT(40, 'bold'); g.fillText(pad2(i), x + 18, y + 50);
        g.font = FONT(26, 'bold'); wrapText(g, w.title, x + 18, y + 92, cw - 36, 30, 1);
        g.globalAlpha = 0.8; g.font = FONT(18); g.fillText(w.tag, x + 18, y + ch - 16); g.globalAlpha = 1;
      });
    },
    mount(el) {
      el.innerHTML = `${barHTML('作品集')}<div class="body"><div class="grid">${S.works.map((w, i) =>
        `<button class="card" type="button" style="background:${esc(w.color)}" data-i="${i}"><b>${pad2(i)}</b><span class="t">${esc(w.title)}</span><small>${esc(w.tag)}</small></button>`).join('')}</div><div class="detail" hidden></div></div>`;
      const grid = el.querySelector('.grid'), det = el.querySelector('.detail');
      grid.onclick = e => {
        const b = e.target.closest('.card');
        if (!b) return;
        const i = +b.dataset.i, w = S.works[i];
        det.innerHTML = `<button class="back" type="button">← 全部作品</button><p style="opacity:.7">${pad2(i)} · ${esc(w.tag)}</p><h2>${esc(w.title)}</h2><p>${esc(w.desc)}</p>${w.link ? `<a class="btn" href="${esc(w.link)}" target="_blank" rel="noopener">打开作品 ↗</a>` : ''}`;
        grid.hidden = true; det.hidden = false;
        det.querySelector('.back').onclick = () => { det.hidden = true; grid.hidden = false; };
      };
    },
  },
  about: {
    title: '右屏 · 关于我', cols: 60,
    draw(g, W, H) {
      g.fillStyle = '#f4efe6'; g.fillRect(0, 0, W, H);
      bar(g, W, '关于我', true);
      g.fillStyle = '#2a2420'; g.font = FONT(56, 'bold'); g.fillText(S.name, 40, 125);
      g.fillStyle = '#8a7d70'; g.font = FONT(24); g.fillText(S.role, 40, 165);
      g.fillStyle = '#2a2420'; g.font = FONT(22); wrapText(g, S.bio, 40, 215, W - 80, 32, 3);
      S.timeline.slice(0, 4).forEach((t, i) => {
        const y = 350 + i * 46;
        g.fillStyle = '#c8532c'; g.font = FONT(22, 'bold'); g.fillText(t.year, 40, y);
        g.fillStyle = '#2a2420'; g.font = FONT(22); g.fillText(t.text, 140, y);
      });
    },
    mount(el) {
      el.innerHTML = `${barHTML('关于我')}<div class="body"><h1>${esc(S.name)}</h1><p class="muted">${esc(S.role)}</p><p>${esc(S.bio)}</p>
        <h3>经历</h3><ul class="tl">${S.timeline.map(t => `<li><b>${esc(t.year)}</b>${esc(t.text)}</li>`).join('')}</ul>
        <h3>技能</h3><p class="tags">${S.skills.map(s => `<span>${esc(s)}</span>`).join('')}</p><h3>联系</h3>${contactHTML()}</div>`;
    },
  },
  mac: {
    title: 'MacBook · 终端', cols: 48,
    draw(g, W, H) {
      desktopBg(g, W, H, '#2b3a55', '#6a4c6b');
      g.fillStyle = 'rgba(20,20,24,.55)'; g.fillRect(0, 0, W, 28);           // menu bar
      g.fillStyle = '#000'; g.beginPath(); g.roundRect(W / 2 - 95, -12, 190, 40, 12); g.fill(); // notch
      g.fillStyle = 'rgba(255,255,255,.85)'; g.font = FONT(15, '600'); g.fillText('终端   文件   编辑   显示', 48, 19);
      g.fillText(fmtHour(state.hour), W - 70, 19);
      const x = 70, y = 70, w = W - 140, h = H - 110;
      g.fillStyle = '#16181d'; g.beginPath(); g.roundRect(x, y, w, h, 12); g.fill();
      g.save(); g.translate(x, y);
      bar(g, w, 'guest — zsh — 80×24', false, 0);
      g.font = MONO(20);
      const lh = 27, n = Math.floor((h - 60) / lh);
      [...term.lines.slice(-(n - 1)), '$ _'].forEach((l, i) => {
        g.fillStyle = l.startsWith('$') ? '#7ee787' : '#d8dee9';
        g.fillText(l.slice(0, 70), 20, 70 + i * lh);
      });
      g.restore();
    },
    mount(el) {
      el.innerHTML = `${barHTML('guest — zsh')}<div class="out" role="log"></div><form class="prompt"><span>$</span><input aria-label="终端命令" autocomplete="off" spellcheck="false"></form>`;
      term.out = el.querySelector('.out');
      for (const l of term.lines) {
        const d = document.createElement('div');
        d.textContent = l;
        if (l.startsWith('$ ')) d.className = 'cmd';
        term.out.appendChild(d);
      }
      const inp = el.querySelector('input');
      el.querySelector('form').onsubmit = e => { e.preventDefault(); run(inp.value); inp.value = ''; };
      el.onclick = () => inp.focus();
    },
    onShow(el) { el.querySelector('input').focus(); },
  },
  ipad: {
    title: 'iPad · 天气和灯光', cols: 38,
    draw(g, W, H) {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#' + state.skyHex); gr.addColorStop(1, '#141b28');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.font = FONT(140, '200'); g.fillText(fmtHour(state.hour), 48, 180);
      g.font = FONT(40); g.fillText(`上海 · ${WEATHERS[state.weather].label}`, 54, 250);
      Object.entries(WEATHERS).forEach(([k, w], i) => {
        const x = 52 + i * 180, y = 320, on = k === state.weather;
        g.fillStyle = on ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.2)';
        g.beginPath(); g.roundRect(x, y, 160, 84, 18); g.fill();
        g.fillStyle = on ? '#1a2233' : '#fff'; g.font = FONT(34); g.fillText(w.label, x + 24, y + 55);
      });
      [['台灯', state.lamp], ['主灯', state.ceil], ['灯效', state.rgb !== 2]].forEach(([t, on], i) => {
        const x = 52 + i * 180, y = 450;
        g.fillStyle = on ? 'rgba(255,214,140,.9)' : 'rgba(255,255,255,.15)';
        g.beginPath(); g.roundRect(x, y, 160, 84, 18); g.fill();
        g.fillStyle = on ? '#3a2a10' : '#fff'; g.font = FONT(34); g.fillText(t, x + 24, y + 55);
      });
    },
    mount(el) {
      el.innerHTML = `<div class="body"><div class="big" data-time></div><p data-label></p>
        <h3>天气</h3><div class="row">${Object.entries(WEATHERS).map(([k, w]) => `<button class="chip" type="button" data-w="${k}">${w.label}</button>`).join('')}</div>
        <h3>时间</h3><input class="range" type="range" min="0" max="23.75" step="0.25" aria-label="窗外的时间">
        <div class="row"><button class="chip" type="button" data-now>回到现在</button></div>
        <h3>灯光</h3><div class="row"><button class="chip" type="button" data-lamp>台灯</button><button class="chip" type="button" data-ceil>主灯</button><button class="chip" type="button" data-rgb>主机灯效</button></div></div>`;
      el.onclick = e => {
        const d = e.target.closest('button')?.dataset;
        if (!d) return;
        if (d.w) setWeather(d.w);
        if ('now' in d) followClock();
        if ('lamp' in d) toggle('lamp');
        if ('ceil' in d) toggle('ceil');
        if ('rgb' in d) cycleRGB();
      };
      el.querySelector('input').oninput = e => setHour(+e.target.value);
    },
  },
  tv: {
    title: '电视 · AI 视频 / 小游戏', cols: 56,
    draw(g, W, H) {
      if (state.tvGame) return game.draw(g, W, H);
      // No video file yet: an animated title card for the current video
      const v = VIDS[tvVideo.i] || { title: '我的 AI 视频' }, t = performance.now() / 1000;
      const gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, `hsl(${(t * 12) % 360},45%,18%)`); gr.addColorStop(1, `hsl(${(t * 12 + 70) % 360},55%,32%)`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 18; i++) {
        g.fillStyle = `rgba(255,255,255,${0.04 + 0.03 * Math.sin(t + i)})`;
        g.beginPath(); g.arc(((i * 173 + t * 30) % (W + 200)) - 100, (i * 97) % H, 40 + (i % 5) * 30, 0, 7); g.fill();
      }
      g.fillStyle = '#fff'; g.font = FONT(26); g.globalAlpha = 0.7; g.fillText('AI VIDEO', 60, 90); g.globalAlpha = 1;
      g.font = FONT(64, 'bold'); wrapText(g, v.title, 60, 180, W - 120, 74, 2);
      g.font = FONT(26); g.globalAlpha = 0.75; g.fillText(v.src ? '' : '点电视观看 · 在 data.js 的 videos 里放上你的视频', 60, H - 60); g.globalAlpha = 1;
    },
    mount(el) {
      el.innerHTML = `${barHTML('电视')}<div class="tabs"><button type="button" data-tab="v">AI 视频</button><button type="button" data-tab="g">小游戏 · Bug Runner</button></div>
        <div class="body tv-v"><div class="player"></div><ol class="vlist">${VIDS.map((v, i) => `<li><button type="button" data-v="${i}"><b>${esc(v.title)}</b><small>${esc(v.desc)}</small></button></li>`).join('')}</ol></div>
        <div class="tv-g"><canvas width="1280" height="720" aria-label="小游戏：空格或点击跳跃"></canvas><p>空格 / 点击 跳过 bug，吃到 { } 加分</p></div>`;
      const cv = el.querySelector('canvas'), g2 = cv.getContext('2d');
      el.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) this.tab(el, b.dataset.tab); };
      el.querySelector('.vlist').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { tvVideo.i = +b.dataset.v; this.showVideo(el); } };
      cv.onpointerdown = () => game.jump();
      addEventListener('keydown', e => {
        if (el.classList.contains('on') && el.dataset.tab === 'g' && (e.code === 'Space' || e.code === 'ArrowUp')) { e.preventDefault(); game.jump(); }
      });
      let last = 0;
      const loop = t => {
        if (!el.classList.contains('on') || el.dataset.tab !== 'g') return (this.raf = 0);
        game.step(Math.min(0.05, (t - (last || t)) / 1000));
        last = t;
        game.draw(g2, cv.width, cv.height);
        this.raf = requestAnimationFrame(loop);
      };
      this.loop = () => { if (!this.raf) { last = 0; this.raf = requestAnimationFrame(loop); } };
    },
    tab(el, k) {
      el.dataset.tab = k;
      el.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === k));
      el.querySelector('.tv-v').hidden = k !== 'v';
      el.querySelector('.tv-g').hidden = k !== 'g';
      if (k === 'g') { game.auto = false; game.reset(); this.loop(); }
      else { game.auto = true; this.showVideo(el); }
    },
    showVideo(el) {
      const v = VIDS[tvVideo.i], box = el.querySelector('.player');
      el.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === tvVideo.i));
      box.innerHTML = v?.src ? `<video src="${esc(v.src)}" controls autoplay playsinline></video>`
        : `<div class="empty"><b>${esc(v?.title || '还没有视频')}</b><p>${esc(v?.desc || '')}</p><p class="muted">把 mp4 放进 assets/video/，在 data.js 的 videos 里填上 src，这里和房间里的电视就会播放它。</p></div>`;
    },
    onShow(el) { this.tab(el, state.tvGame ? 'g' : 'v'); },
    onHide(el) { el.querySelector('video')?.pause(); game.auto = true; },
  },
};

export function syncIpad() {
  const el = document.querySelector('#screen [data-id=ipad]');
  if (!el?.dataset.mounted) return;
  el.style.background = `linear-gradient(#${state.skyHex},#141b28)`;
  el.querySelector('[data-time]').textContent = fmtHour(state.hour);
  el.querySelector('[data-label]').textContent = `上海 · ${WEATHERS[state.weather].label} · ${state.follow ? '跟随现实时间' : '手动时间'}`;
  el.querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', b.dataset.w === state.weather));
  const r = el.querySelector('input');
  if (document.activeElement !== r) r.value = state.hour;
  el.querySelector('[data-lamp]').setAttribute('aria-pressed', state.lamp);
  el.querySelector('[data-ceil]').setAttribute('aria-pressed', state.ceil);
  el.querySelector('[data-rgb]').textContent = `主机灯效：${RGB_MODES[state.rgb]}`;
}
onChange(() => { screens.ipad?.redraw(); syncIpad(); });
