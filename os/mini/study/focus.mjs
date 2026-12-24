// 專注畫面：整個螢幕就是書的一頁。大字是還剩幾分鐘，旁邊像註解的小字是秒；別人在讀什麼寫在頁尾的註腳。
// 碰一下才出現按鈕，幾秒沒動就收起來；開著的時候螢幕不會自己暗掉。
import { h, icon, btn, iconBtn, row, list, range } from '../../social/kit.mjs';
import * as time from '../../social/time.mjs';
import { SOUNDS } from './beat.mjs';
import { still } from './book.mjs';

const two = (n) => String(n).padStart(2, '0'), RAISED = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
export function focus(app, d, beat) {
  app.page((v) => {
    let calm = 0, lock = null; v.el.classList.add('study-focus', 'show'); v.title('');
    const show = () => { v.el.classList.add('show'); clearTimeout(calm); calm = setTimeout(() => { if (d.read() && !d.d.p && !app.stage.layers.length) v.el.classList.remove('show'); }, 4000); };
    const stay = async () => { try { if (!document.hidden && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); if (!v.alive) lock?.release(); } } catch { /* 省電模式不給：畫面照樣能看 */ } };
    document.addEventListener('visibilitychange', stay); v.on(() => { document.removeEventListener('visibilitychange', stay); clearTimeout(calm); lock?.release().catch(() => {}); });
    v.el.addEventListener('pointerdown', show); v.el.addEventListener('keydown', show); stay(); show();
    v.on(beat.on((r) => {
      const key = r ? d.d.s + r.k + r.paused : ''; if (key !== v.phase) { v.redraw(); return; }
      if (!r || r.paused) return; const s = Math.ceil(r.left / 1000), a = v.el.querySelector('.big'), b = v.el.querySelector('.sec'); if (!a) return;
      const m = String(Math.floor(s / 60)), put = (el, t) => { if (el.firstChild.nodeValue !== t) { el.firstChild.nodeValue = el.firstChild.__t = t; return true; } return false; };
      if (put(a, m) && !still()) { a.classList.remove('new'); void a.offsetWidth; a.classList.add('new'); } put(b, two(s % 60));
    }));
    const voice = () => {
      const l = app.stage.sheet({ title: '背景的聲音', body: () => [
        list([[null, '安靜'], ...SOUNDS].map(([id, label]) => row({ key: label, title: label, chevron: false, onclick: async () => { if (!await beat.ambient(id)) app.toast('這個瀏覽器不讓網頁出聲'); l.redraw(); v.redraw(); }, end: beat.play === id && icon('check', 'mark') }))),
        beat.play && h('div.study-vol', icon('volume', 18), range(beat.level, (n) => beat.volume(n), { min: 5, max: 100, label: '音量' }))
      ] });
    };
    v.draw(() => {
      const r = d.read(), me = d.mine(); v.phase = r ? d.d.s + r.k + r.paused : ''; v.el.classList.toggle('rest', r?.kind === 'rest');
      if (!r) { v.foot(btn('回到書桌', () => v.close(), { kind: 'main' })); return h('div.study-leaf.end', { key: 'end' }, h('div.t', h('small', '今天就到這裡'), h('h2', d.d.e ? '收工了' : '全部讀完了')), h('p.tail', '讀了多久都記好了。')); }
      const s = Math.ceil(r.left / 1000), rest = r.kind === 'rest', others = d.seats().filter((m) => m.p !== app.me), all = d.seats().length;
      v.foot(r.paused ? btn('繼續', app.run(() => d.resume()), { kind: 'main', icon: 'play', key: 'go' }) : rest ? btn('下一輪', app.run(() => d.skip()), { icon: 'skip-forward', key: 'skip' }) : btn('暫停', app.run(() => d.pause()), { icon: 'pause', key: 'stop' }),
        rest && !r.paused && iconBtn('pause', '暫停', app.run(() => d.pause()), { key: 'stop' }), iconBtn(beat.play ? 'volume' : 'volume-off', beat.play ? '背景的聲音，正在播放' : '背景的聲音', voice, { on: !!beat.play, key: 'voice' }),
        me && iconBtn(me.q ? 'bell-off' : 'bell', me.q ? '換段的時候不提醒，按一下打開' : '換段的時候會提醒，按一下關掉', app.run(() => d.bell(!!me.q)), { key: 'bell' }));
      return h('div.study-leaf', { key: 'leaf' },
        h('div.t', { key: 't' }, h('small', r.paused ? '停在這裡' : '第 ' + r.round + ' 輪，共 ' + r.n + ' 輪'), h('h2', { 'data-no-hans': '', class: me?.ok && 'ok' }, rest ? '休息一下' : me?.g || '專心讀書')),
        h('div.clock', { key: 'c', role: 'timer', 'aria-label': '剩 ' + time.span(r.left) }, h('span.big', String(Math.floor(s / 60))), h('span.sec', two(s % 60))),
        h('div.notes', { key: 'n' }, h('p.until', (rest ? '下一輪 ' : '讀到 ') + time.clock(d.now() + r.left)),
          others.slice(0, 6).map((m, i) => h('p', { key: m.p, class: m.ok && 'ok' }, h('sup', RAISED[i + 1]), h('b', { 'data-no-hans': '' }, app.room.nameOf(m.p)), h('span', { 'data-no-hans': '' }, m.g || (rest ? '也在休息' : '在讀書')))), others.length > 6 && h('p', { key: 'more' }, '還有 ' + (others.length - 6) + ' 個人'), !others.length && all > 0 && h('p', { key: 'solo' }, '現在只有你在讀')));
    });
  });
}
