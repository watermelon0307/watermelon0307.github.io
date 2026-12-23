// 專屬鈴聲：訊息與來電分開選，點一列就換上並試聽；也可以放自己的聲音（最長 15 秒，太長會留前面 15 秒）。
//   openRings(stage, { id })       這位好友的；不給 id＝全部好友的預設
// 存在 prefs 'ring:<好友編號>'／'ring:default' → { msg, call }，換裝置也在；上傳的清單在 prefs 'rings'。真正出聲在 rings.mjs。
import { h, icon, btn, iconBtn, row, segmented, section, name, nameOf } from './kit.mjs';
import { css } from './dom.mjs';
import { rpc, cache, prefs } from './net.mjs';
import { pick, putMedia, dropMedia } from './media.mjs';
import { TONES, ringOf, mineRings, toneName, peaks, play } from './rings.mjs';
await css(import.meta.url, './friend.css');

const MOST = 12, LONG = 15, RATE = 32000;
/** 任何瀏覽器讀得懂的聲音 → 15 秒內的單聲道 WAV。統一轉檔：各家手機錄的格式不一樣，別台裝置不一定放得出來 */
async function toWav(file) {
  const C = new (window.AudioContext || window.webkitAudioContext)(); let src;
  try { src = await C.decodeAudioData(await file.arrayBuffer()); } catch { throw Object.assign(new Error('這個檔案讀不出聲音，換一個試試'), { code: 'LINK_BAD' }); } finally { C.close(); }
  const cut = src.duration > LONG + .05, secs = Math.min(LONG, src.duration); if (secs < .1) throw Object.assign(new Error('這段聲音太短'), { code: 'LINK_BAD' });
  const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, Math.ceil(secs * RATE), RATE), s = off.createBufferSource(), g = off.createGain();
  s.buffer = src; s.connect(g).connect(off.destination); if (cut) { g.gain.setValueAtTime(1, secs - .4); g.gain.linearRampToValueAtTime(0, secs); } s.start();
  const d = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + d.length * 2)), text = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  return { blob: new Blob([v], { type: 'audio/wav' }), secs, cut };
}

export function openRings(stage, { id } = {}) {
  const key = 'ring:' + (id || 'default'), who = id && cache('contacts', 2500000).get()?.friends.find((x) => x.id === id), shapes = new Map(); let kind = 'msg', now = null, on = '';
  return stage.push((v) => {
    v.title(id ? '專屬鈴聲' : '預設鈴聲', { sub: who ? name(nameOf(who)) : '' }).right(iconBtn('upload', '上傳聲音', stage.run(upload)));
    const own = () => (prefs.peek(key) || {})[kind] || '';
    const stop = () => { now?.stop(); now = null; on = ''; };
    const hear = async (tone) => {
      stop(); if (tone === 'none') { v.redraw(); return; } on = tone; v.redraw();
      const s = await play(tone, kind).catch(() => null); if (!s) { if (on === tone) on = ''; v.redraw(); if (tone.startsWith('m:')) stage.toast('聲音讀取失敗'); return; }
      if (on !== tone || !v.alive) { s.stop(); return; }
      now = s; s.ended.then(() => { if (now === s) { now = null; on = ''; if (v.alive) v.redraw(); } });
    };
    const use = (tone) => { const x = { ...(prefs.peek(key) || {}) }; if (tone) x[kind] = tone; else delete x[kind]; prefs.set(key, Object.keys(x).length ? x : null); hear(tone || ringOf(id || '', kind)); };
    /** 波形：先畫平的，聲音算好了再長出來 */
    const wave = (tone, n) => {
      const k = tone + kind + n; let a = shapes.get(k);
      if (a === undefined) { shapes.set(k, null); if (tone !== 'none') peaks(tone, kind, n).then((x) => { shapes.set(k, x); if (v.alive) v.redraw(); }, () => {}); }
      a ||= Array(n).fill(0); return h('span.fg-wave', { 'aria-hidden': 'true', class: on === tone && 'go' }, a.map((x, i) => h('i', { key: i, style: { height: Math.max(8, Math.round(x * 100)) + '%', '--n': i } })));
    };
    async function upload() {
      if (mineRings().length >= MOST) { stage.toast('最多 ' + MOST + ' 段，先刪除一段'); return; }
      const [file] = await pick({ accept: 'audio/*' }); if (!file) return;
      const { blob, secs, cut } = await toWav(file), m = await putMedia(blob, { name: file.name, secs }), label = file.name.replace(/\.[^.]+$/, '').slice(0, 20) || '自訂', all = [...mineRings(), { id: m, name: label, secs: Math.round(secs * 10) / 10 }];
      await rpc('ring_files', { p_ids: all.map((x) => x.id) }); prefs.set('rings', all); if (cut) stage.toast('已保留前 15 秒'); if (v.alive) use('m:' + m);
    }
    const more = (e, x) => { e.stopPropagation(); stage.menu(e.currentTarget, [
      { icon: 'pencil', label: '重新命名', run: async () => { const t = await stage.ask({ title: '重新命名', value: x.name, max: 20, allowEmpty: false, raw: true }); if (t) { prefs.set('rings', mineRings().map((y) => (y.id === x.id ? { ...y, name: t } : y))); v.redraw(); } } },
      { icon: 'trash', label: '刪除', bad: true, run: async () => {
        if (!(await stage.confirm({ title: '刪除這段聲音？', text: '使用它的好友會改回預設鈴聲。', ok: '刪除', danger: true }))) return;
        try {
          const rest = mineRings().filter((y) => y.id !== x.id); await rpc('ring_files', { p_ids: rest.map((y) => y.id) }); prefs.set('rings', rest);
          for (const [k, val] of Object.entries(prefs.list('ring:'))) { const y = { ...val }; let hit = false; for (const z of ['msg', 'call']) if (y[z] === 'm:' + x.id) { delete y[z]; hit = true; } if (hit) prefs.set(k, Object.keys(y).length ? y : null); }
          stop(); dropMedia([x.id]).catch(() => {}); v.redraw();
        } catch (err) { stage.fail(err); }
      } }]); };
    v.draw(() => {
      const cur = own(), real = cur || ringOf(id || '', kind);
      const line = (tone, label, o = {}) => h('div.fg-row', { key: tone || 'default', class: on && on === (tone || real) && 'go' }, h('button', { role: 'radio', 'aria-checked': (id ? cur : real) === tone, onclick: () => use(tone) }, wave(tone || real, 12), h('b', label, o.sub && h('small', o.sub)), (id ? cur : real) === tone && icon('check')), o.end);
      return [
        h('button.fg-hero', { key: 'hero', 'aria-label': on ? '停止' : '試聽', onclick: () => (on ? (stop(), v.redraw()) : hear(real)) }, wave(real, 41), h('b', name(toneName(real))), h('small', icon(on ? 'pause' : real === 'none' ? 'volume-off' : 'play'), real === 'none' ? '不會響' : on ? '播放中' : '試聽')),
        h('div', { key: 'kind', style: { padding: '0 20px' } }, segmented([['msg', '訊息'], ['call', '來電']], kind, (x) => { stop(); kind = x; v.redraw(); }, { label: '種類' })),
        section('內建', { key: 'in' }, h('div.so-list', { role: 'radiogroup', 'aria-label': '鈴聲' }, id && line('', '預設', { sub: toneName(ringOf('', kind)) }), TONES.map(([k, t]) => line(k, t)), line('none', '靜音'))),
        mineRings().length > 0 && section('我的聲音', { key: 'mine' }, h('div.so-list', { role: 'radiogroup', 'aria-label': '我的聲音' }, mineRings().map((x) => line('m:' + x.id, name(x.name), { sub: x.secs + ' 秒', end: iconBtn('more', '更多', (e) => more(e, x)) })))),
        id && section(null, { key: 'all' }, h('div.so-list', row({ title: '全部好友的預設鈴聲', onclick: () => openRings(stage) })))
      ];
    });
    v.on(stop).on(prefs.on('ring', () => v.redraw())).onHide(() => { stop(); });
    prefs.get(key).then(() => v.alive && v.redraw());
  });
}
