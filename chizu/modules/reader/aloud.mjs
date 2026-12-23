// 朗讀：一句一句念，念到哪裡亮到哪裡，念完一章接下一章。
import { html, signal, useState, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { speak, stopSpeak, canSpeak } from '../../core/speech.mjs';
import { IconBtn, menu, toast, loadCSS } from '../../core/ui.mjs';
import { sentencesIn, textAt } from './logic.mjs';

loadCSS(new URL('./marks.css', import.meta.url).href);
export function createAloud({ pack, lang, show, clear }) {
  const state = signal({ on: false, playing: false, text: '' }); let c = 0, i = 0, turn = 0, until = 0, quick = 0;
  const list = () => sentencesIn(textAt(pack, c)), put = (p) => { state.value = { ...state.peek(), ...p }; };
  async function run() {
    const mine = ++turn; put({ on: true, playing: true });
    while (mine === turn) {
      const all = list(); if (i >= all.length) { if (c >= pack.chapters.length - 1) { stop(); toast('念完了', { icon: 'check' }); return; } c++; i = 0; continue; }
      if (until && Date.now() > until) { until = 0; pause(); toast('時間到，先停在這裡'); return; }
      const s = all[i]; show(c, s.from, s.to); put({ text: s.text }); const t = Date.now();
      try { await speak(s.text.replace(/[「」『』《》“”]/g, ' '), { id: 'reader:' + mine, lang, rate: settings.peek('reader.rate', 1) }); } catch (e) { if (mine === turn) { stop(); toast(e.message, { tone: 'bad' }); } return; }
      if (mine !== turn) return; quick = s.text.length > 4 && Date.now() - t < 60 ? quick + 1 : 0; if (quick > 2) { stop(); toast('這台裝置沒有能用的朗讀聲音。', { tone: 'bad' }); return; }
      i++;
    }
  }
  function pause() { turn++; stopSpeak(); put({ playing: false }); }
  function stop() { turn++; stopSpeak(); clear(); quick = 0; state.value = { on: false, playing: false, text: '' }; }
  return {
    state, pause, stop, run,
    start(at, o) { if (!canSpeak()) return toast('這個瀏覽器沒有朗讀功能。', { tone: 'bad' }); c = at; const all = list(), k = all.findIndex((s) => s.to > o); i = k < 0 ? all.length : k; run(); },
    hop(d) { turn++; stopSpeak(); i += d; if (i < 0) { if (c > 0) { c--; i = Math.max(0, list().length - 1); } else i = 0; } run(); },
    again() { if (state.peek().playing) { turn++; stopSpeak(); run(); } }, sleep(min) { until = min ? Date.now() + min * 60000 : 0; }
  };
}
export function AloudBar({ aloud }) {
  const s = aloud.state.value, rate = settings.get('reader.rate', 1), [nap, setNap] = useState(0), pick = (e) => menu(e, [.7, .85, 1, 1.15, 1.3, 1.5, 1.8].map((r) => ({ label: r + ' 倍', checked: r === rate, run: () => { settings.set('reader.rate', r); aloud.again(); } }))), sleep = (e) => menu(e, [[0, '不用'], [15, '15 分鐘後'], [30, '30 分鐘後'], [60, '1 小時後']].map(([m, label]) => ({ label, checked: nap === m, run: () => { setNap(m); aloud.sleep(m); } })), { title: '自動停止' });
  useEffect(() => () => aloud.stop(), []);
  return html`<div class="rd-mini" role="group" aria-label="朗讀"><button type="button" class="rd-mini-t" onClick=${pick} aria-label="速度">${rate}×</button><${IconBtn} n="skip-back" label="上一句" onClick=${() => aloud.hop(-1)} /><${IconBtn} n=${s.playing ? 'pause' : 'play'} class="is-main" label=${s.playing ? '暫停' : '繼續'} onClick=${() => (s.playing ? aloud.pause() : aloud.run())} /><${IconBtn} n="skip-forward" label="下一句" onClick=${() => aloud.hop(1)} /><${IconBtn} n="timer" label="自動停止" on=${nap > 0} onClick=${sleep} /><${IconBtn} n="x" label="停止朗讀" onClick=${() => aloud.stop()} /></div>`;
}
