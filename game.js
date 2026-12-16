// "Bug Runner": a tiny original runner on the TV. A coder in headphones jumps over bugs and grabs { } brackets.
// auto = attract mode (plays itself on the TV in the room); otherwise space / click / tap jumps.
export function makeGame() {
  const G = { y: 0, vy: 0, t: 0, speed: 260, obs: [], next: 1, score: 0, best: 0, over: false, auto: true };
  G.reset = () => Object.assign(G, { y: 0, vy: 0, t: 0, speed: 260, obs: [], next: 1, score: 0, over: false });
  G.jump = () => {
    if (G.over) return G.reset();
    if (G.y === 0) G.vy = 620;
  };
  G.step = dt => {
    if (G.over) return;
    G.t += dt;
    G.speed = 260 + G.t * 6;
    G.vy -= 1700 * dt;
    G.y = Math.max(0, G.y + G.vy * dt);
    if (G.y === 0) G.vy = Math.max(0, G.vy);
    if ((G.next -= dt) < 0) {
      const coin = Math.random() < 0.35;
      G.obs.push({ x: 1, coin, h: coin ? 90 + Math.random() * 60 : 0 });
      G.next = 0.7 + Math.random() * 0.9;
    }
    for (const o of G.obs) o.x -= (G.speed * dt) / 640;
    G.obs = G.obs.filter(o => o.x > -0.1 && !o.got);
    for (const o of G.obs) {
      const dx = Math.abs(o.x * 640 - 110);
      if (G.auto && !o.coin && o.x * 640 - 110 < 70 + G.speed * 0.05 && o.x * 640 > 110) G.jump();
      if (dx < 26) {
        if (o.coin && Math.abs(G.y + 30 - o.h) < 40) { o.got = true; G.score += 10; }
        else if (!o.coin && G.y < 26) { G.over = true; G.best = Math.max(G.best, G.score); if (G.auto) setTimeout(G.reset, 900); }
      }
    }
    G.score += dt * 5;
  };
  // Draws into a 640x360 logical frame, scaled to (W, H)
  G.draw = (g, W, H) => {
    g.save();
    g.scale(W / 640, H / 360);
    const sky = g.createLinearGradient(0, 0, 0, 360);
    sky.addColorStop(0, '#1d1b3a'); sky.addColorStop(1, '#4a2f5e');
    g.fillStyle = sky; g.fillRect(0, 0, 640, 360);
    // City skyline in the back, scrolling slowly
    g.fillStyle = '#2b2550';
    for (let i = 0; i < 14; i++) {
      const x = ((i * 61 - G.t * 20) % 860 + 860) % 860 - 110, h = 60 + ((i * 37) % 90);
      g.fillRect(x, 280 - h, 46, h);
    }
    g.fillStyle = '#ffd36e';
    for (let i = 0; i < 40; i++) g.fillRect(((i * 97 - G.t * 20) % 860 + 860) % 860 - 100, 200 + ((i * 53) % 70), 3, 4);
    g.fillStyle = '#1a1530'; g.fillRect(0, 280, 640, 80);
    g.fillStyle = '#3b3266';
    for (let x = -((G.t * G.speed) % 40); x < 640; x += 40) g.fillRect(x, 282, 20, 4);
    // Player: a coder with headphones and a laptop
    const py = 280 - G.y;
    g.fillStyle = '#f2c9a0'; g.fillRect(96, py - 56, 26, 22);
    g.fillStyle = '#222'; g.fillRect(94, py - 60, 30, 8);
    g.fillStyle = '#e94f64'; g.fillRect(91, py - 50, 6, 12); g.fillRect(121, py - 50, 6, 12);
    g.fillStyle = '#3d7ea6'; g.fillRect(98, py - 34, 22, 22);
    g.fillStyle = '#ddd'; g.fillRect(116, py - 28, 18, 12);
    g.fillStyle = '#333';
    const leg = G.y > 0 ? 0 : Math.sin(G.t * 22) * 5;
    g.fillRect(100 + leg, py - 12, 6, 12); g.fillRect(112 - leg, py - 12, 6, 12);
    for (const o of G.obs) {
      const x = o.x * 640;
      if (o.coin) { g.fillStyle = '#7ee787'; g.font = 'bold 26px monospace'; g.fillText('{ }', x - 20, 280 - o.h + 8); }
      else {
        g.fillStyle = '#d64545'; g.beginPath(); g.ellipse(x, 268, 18, 13, 0, 0, 7); g.fill();
        g.fillStyle = '#111'; g.fillRect(x - 1, 256, 2, 24);
        g.strokeStyle = '#111'; g.lineWidth = 2;
        for (const s of [-1, 1]) for (const k of [-6, 0, 6]) { g.beginPath(); g.moveTo(x + k, 268); g.lineTo(x + k + s * 4, 268 + s * 16); g.stroke(); }
        g.beginPath(); g.moveTo(x - 16, 262); g.lineTo(x - 26, 252); g.stroke();
      }
    }
    g.fillStyle = '#fff'; g.font = 'bold 20px monospace';
    g.fillText(`BUG RUNNER   SCORE ${Math.floor(G.score)}   BEST ${Math.floor(G.best)}`, 20, 34);
    if (G.over) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 140, 640, 70); g.fillStyle = '#fff'; g.font = 'bold 30px monospace'; g.fillText('BUG HIT!  空格 / 点击 重来', 120, 185); }
    else if (G.auto) { g.globalAlpha = 0.5 + 0.5 * Math.sin(G.t * 4); g.font = 'bold 18px monospace'; g.fillText('点电视开玩 · DEMO', 236, 330); g.globalAlpha = 1; }
    g.restore();
  };
  return G;
}
