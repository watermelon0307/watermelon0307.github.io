// 影音測試共用：在瀏覽器裡用畫布和錄製器做幾秒的小影片、做一段 WAV，不用準備檔案。
// 各檔最外層的時限要放寬：等瀏覽器空位（全機最多 5 個）也算在裡面。真的卡住時，每一步自己的 15 秒上限會先失敗。
import { withBrowser } from './browser.mjs';
const setup = async () => {
  await (await import('/chizu/core/store.mjs')).ready; const load = (p) => import('/chizu/modules/' + p), D = await load('media/data.mjs'), { store } = await import('/chizu/core/store.mjs');
  /** 畫面每一秒換一個顏色、有聲音的 WebM。seconds 秒 */
  const film = async (seconds = 4, name = '測試影片.webm') => { const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }), g = c.getContext('2d'), ac = new AudioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.frequency.value = 330; o.connect(d); o.start(); const s = c.captureStream(20); s.addTrack(d.stream.getAudioTracks()[0]); const r = new MediaRecorder(s, { mimeType: 'video/webm;codecs=vp8,opus' }), parts = []; r.ondataavailable = (e) => parts.push(e.data); const t0 = performance.now(), draw = () => { const t = (performance.now() - t0) / 1000; g.fillStyle = ['#c33', '#3a3', '#33c', '#cc3', '#3cc'][Math.floor(t) % 5]; g.fillRect(0, 0, 320, 180); g.fillStyle = '#fff'; g.font = '60px sans-serif'; g.fillText(String(Math.floor(t)), 140, 110); }; draw(); const h = setInterval(draw, 40); r.start(); await new Promise((ok) => setTimeout(ok, seconds * 1000)); await new Promise((ok) => { r.onstop = ok; r.stop(); }); clearInterval(h); ac.close(); return new File(parts, name, { type: 'video/webm' }); };
  /** 有一段一段聲音的 WAV：loud 是 [[開始, 結束], …] */
  const sound = async (seconds = 6, loud = [[1, 3]], name = '測試錄音.wav') => { const { wav } = await load('media/engine/audio.mjs'), R = 16000, x = new Float32Array(seconds * R); for (const [a, b] of loud) for (let i = a * R; i < b * R; i++) x[i] = Math.sin((i / R) * 2 * Math.PI * 300) * 0.5; return new File([wav([x], R)], name, { type: 'audio/wav' }); };
  const lines = [[0, 1, '大家好，今天要講光合作用'], [1, 2, '葉綠體會吸收紅光和藍光'], [2, 3, '光反應會放出氧氣'], [3, 4, '下週三前要交實驗報告']].map(([t, end, text]) => ({ t, end, text })), wait = async (fn, ms = 15000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('等太久：' + fn); await new Promise((ok) => setTimeout(ok, 60)); } };
  window.M = { D, store, load, film, sound, lines, wait, go: (h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), plain: (v) => JSON.parse(JSON.stringify(v ?? null)) };
};
const ARGS = ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
export const withMedia = (fn, options = {}) => withBrowser(async ({ open }) => { const page = await open({ size: 'desktop', path: '/chizu/#/media', ...options }); await page.evaluate(setup); await fn(page, open); }, { args: ARGS });
