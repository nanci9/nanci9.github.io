// Music for the records/CDs. A track with src plays that audio file; otherwise a small built-in synth makes original music live
// (lofi / chip / synthwave), seeded by the track number so each record always sounds the same.
export const tracks = window.SITE.music || [];
export const player = { index: -1, playing: false, level: 0, onchange: null };

let ctx, out, analyser, noise, crackle, job = null;
const wave = new Uint8Array(512);
const hz = m => 440 * 2 ** ((m - 69) / 12);

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.7;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    out.connect(analyser);
    analyser.connect(ctx.destination);
    const buf = (fill) => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = fill(); return b; };
    noise = buf(() => Math.random() * 2 - 1);
    crackle = buf(() => (Math.random() < 0.0006 ? Math.random() * 2 - 1 : (Math.random() - 0.5) * 0.02));
  }
  ctx.resume();
}

function tone(dst, t, f, dur, type, vol, attack = 0.006, detune = 0) {
  const o = ctx.createOscillator(), e = ctx.createGain();
  o.type = type;
  o.frequency.value = f;
  o.detune.value = detune;
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(vol, t + attack);
  e.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(e).connect(dst);
  o.start(t);
  o.stop(t + dur + 0.05);
}
function hit(dst, t, dur, vol, type, freq) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = ctx.createGain();
  s.buffer = noise;
  f.type = type;
  f.frequency.value = freq;
  e.gain.setValueAtTime(vol, t);
  e.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  s.connect(f).connect(e).connect(dst);
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + 0.02);
}
function kick(dst, t, vol) {
  const o = ctx.createOscillator(), e = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
  e.gain.setValueAtTime(vol, t);
  e.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  o.connect(e).connect(dst);
  o.start(t);
  o.stop(t + 0.45);
}

// Chords are semitones from the root, one per bar
const STYLES = {
  lofi: { bpm: 76, root: 57, swing: 0.16, lp: 2600, prog: [[0, 3, 7, 10, 14], [5, 8, 12, 15], [-2, 2, 5, 9], [-4, 0, 3, 7, 10]], kick: [0, 7, 10], density: 0.28 },
  synthwave: { bpm: 100, root: 52, swing: 0, lp: 5200, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], kick: [0, 4, 8, 12], density: 0.32 },
  chip: { bpm: 138, root: 60, swing: 0, lp: 9000, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], kick: [0, 6, 8, 11], density: 0.55 },
};
const PENTA = [0, 3, 5, 7, 10, 12, 15];

function synth(tr, i, dst) {
  const st = STYLES[tr.style] || STYLES.lofi;
  const bpm = st.bpm + ((i * 7) % 9) - 4, root = st.root + ((i * 5) % 7) - 3, sp = 60 / bpm / 4;
  let seed = i * 9973 + 17;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mel = Array.from({ length: 64 }, (_, k) => (k % 2 === 0 && rand() < st.density ? PENTA[(rand() * PENTA.length) | 0] : null));
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = st.lp;
  lp.connect(dst);
  if (tr.style !== 'chip') { // vinyl crackle
    const c = ctx.createBufferSource(), cg = ctx.createGain();
    c.buffer = crackle; c.loop = true; cg.gain.value = 0.25;
    c.connect(cg).connect(dst);
    c.start();
    lp.crackle = c;
  }
  let step = 0, next = ctx.currentTime + 0.08;
  const tick = () => {
    while (next < ctx.currentTime + 0.15) {
      const s = step % 16, bar = (step >> 4) % 4, ch = st.prog[bar], t = next + (step % 2 ? st.swing * sp : 0);
      if (st.kick.includes(s)) kick(lp, t, tr.style === 'chip' ? 0.5 : 0.85);
      if (s === 4 || s === 12) { hit(lp, t, 0.18, 0.35, 'bandpass', 1900); tone(lp, t, 190, 0.08, 'triangle', 0.2); }
      if (s % 2 === 0) hit(lp, t, 0.04, s % 4 === 2 ? 0.16 : 0.08, 'highpass', 7500);
      if (tr.style === 'lofi') {
        if (s === 0) for (const n of ch) { tone(lp, t, hz(root + n), sp * 15, 'sine', 0.07, 0.02); tone(lp, t + 0.012, hz(root + n + 12), sp * 6, 'triangle', 0.02, 0.01); }
        if (s === 0 || s === 10) tone(lp, t, hz(root + ch[0] - 24), sp * 6, 'sine', 0.32, 0.01);
      } else if (tr.style === 'synthwave') {
        if (s === 0) for (const n of ch) for (const dt of [-9, 9]) tone(lp, t, hz(root + n), sp * 16, 'sawtooth', 0.025, 0.25, dt);
        if (s % 2 === 0) tone(lp, t, hz(root + ch[0] - 12 + (s % 4 === 2 ? 12 : 0)), sp * 1.6, 'sawtooth', 0.07);
      } else {
        tone(lp, t, hz(root + ch[s % ch.length] + 12), sp * 0.9, 'square', 0.035, 0.002);
        if (s % 4 === 0) tone(lp, t, hz(root + ch[0] - 12), sp * 3, 'triangle', 0.25, 0.002);
      }
      const m = mel[step % 64];
      if (m !== null) tone(lp, t, hz(root + 12 + m + (bar === 3 ? -2 : 0)), sp * (tr.style === 'lofi' ? 3 : 1.8), tr.style === 'chip' ? 'square' : 'triangle', tr.style === 'chip' ? 0.04 : 0.09);
      next += sp;
      step++;
    }
  };
  const timer = setInterval(tick, 25);
  tick();
  return () => { clearInterval(timer); lp.crackle?.stop(); };
}

export function play(i) {
  audio();
  stop(false);
  const tr = tracks[i];
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, ctx.currentTime);
  g.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.6);
  g.connect(out);
  let end;
  if (tr.src) {
    const a = new Audio(tr.src);
    a.loop = true;
    ctx.createMediaElementSource(a).connect(g);
    a.play().catch(() => {});
    end = () => a.pause();
    job = { g, end, el: a };
  } else job = { g, end: synth(tr, i, g) };
  Object.assign(player, { index: i, playing: true });
  player.onchange?.();
}
export function stop(notify = true) {
  if (job) {
    const { g, end } = job;
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    setTimeout(() => { end(); g.disconnect(); }, 700);
    job = null;
  }
  if (notify) { Object.assign(player, { index: -1, playing: false }); player.onchange?.(); }
}
export function pause() {
  if (!job) return;
  player.playing = !player.playing;
  if (player.playing) { ctx.resume(); job.el?.play(); } else { ctx.suspend(); job.el?.pause(); }
  player.onchange?.();
}
// Loudness 0..1, for the speakers' cones and the now-playing bar
export function level() {
  if (!job || !player.playing) return (player.level *= 0.9);
  analyser.getByteTimeDomainData(wave);
  let s = 0;
  for (const v of wave) s += ((v - 128) / 128) ** 2;
  return (player.level = Math.min(1, Math.sqrt(s / wave.length) * 3.5));
}
// Short squeak for the rubber duck
export function squeak() {
  audio();
  const t = ctx.currentTime, o = ctx.createOscillator(), e = ctx.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(900, t);
  o.frequency.exponentialRampToValueAtTime(1700, t + 0.08);
  o.frequency.exponentialRampToValueAtTime(700, t + 0.22);
  e.gain.setValueAtTime(0.0001, t);
  e.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
  e.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
  o.connect(e).connect(out);
  o.start(t);
  o.stop(t + 0.3);
}
