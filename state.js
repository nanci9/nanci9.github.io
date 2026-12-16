// Room state: weather, time, lights, MacBook lid. Changing it notifies every listener (iPad, terminal...)
export const WEATHERS = {
  sunny: { label: '晴', cloud: 0, fog: 0.04 },
  cloudy: { label: '多云', cloud: 1, fog: 0.1 },
  rain: { label: '下雨', cloud: 1, fog: 0.35, rain: 1 },
  snow: { label: '下雪', cloud: 1, fog: 0.4, snow: 1 },
  fog: { label: '起雾', cloud: 1, fog: 0.82 },
};
export const RGB_MODES = ['彩虹', '纯白', '关闭'];
export const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
export const fmtHour = h => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

const h0 = nowHour();
export const state = { weather: 'sunny', hour: h0, follow: true, lamp: true, ceil: h0 < 7 || h0 > 18, rgb: 0, macOpen: true, neon: true, tvGame: false, skyHex: '8ec5ee' };

const listeners = [];
export const onChange = f => listeners.push(f);
export const changed = () => listeners.forEach(f => f());
export const setWeather = k => { state.weather = k; changed(); };
export const setHour = h => { state.hour = h; state.follow = false; changed(); };
export const followClock = () => { state.follow = true; state.hour = nowHour(); changed(); };
export const toggle = key => { state[key] = !state[key]; changed(); return state[key]; };
export const cycleRGB = () => { state.rgb = (state.rgb + 1) % RGB_MODES.length; changed(); return RGB_MODES[state.rgb]; };
