// 匯出資料：把帳號裡的個人資料整理成一個檔案。整理在這台裝置上做（takeout.mjs），隨時能停，停了不留半個檔案。
//   openExport(stage)
import { h, svg, btn, row, list, section, switchRow, progress, name } from './kit.mjs';
import { css } from './dom.mjs';
import { save } from './media.mjs';
import { collect } from './takeout.mjs';
import { iris } from './safety.mjs';
await css(import.meta.url, './safety.css');

const mb = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
const box = (at, on) => svg('svg', { class: 'sf-box' + (on ? ' on' : ''), viewBox: '0 0 320 128', 'data-so': '', 'aria-hidden': 'true' }, iris(), svg('path', { class: 'ln', 'stroke-dasharray': '1 5', d: 'M34 104C92 122 236 122 290 98' }),
  svg('path', { class: 'sh', d: 'M128 66 124 20l58-6 6 50' }), svg('path', { class: 'ln', d: 'M136 32l34-3.6M137.500 42l22-2.400' }), svg('path', { class: 'sh', d: 'M152 66 158 30l46 8-4 30' }), svg('path', { class: 'ln', d: 'M168 44l24 4M166.500 53l16 2.800' }),
  svg('path', { class: 'gl', d: 'M104 58h112v42a10 10 0 0 1-10 10h-92a10 10 0 0 1-10-10z' }), svg('path', { class: 'up', style: { transform: 'scaleY(' + at + ')' }, d: 'M105 59h110v41a9 9 0 0 1-9 9h-92a9 9 0 0 1-9-9z' }), svg('path', { class: 'ln', d: 'M104 58l44 28q12 7 24 0l44-28' }),
  svg('path', { class: 'ln', d: 'M246 40l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM76 74l1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500 4-1.500z' }));

export function openExport(stage) {
  const o = { talk: true, pics: true }; let run = null, got = null;
  return stage.push((v) => {
    v.title('匯出資料');
    const stop = () => { if (run) run.off = true; run = null; v.guard(null); draw(); };
    const start = async () => {
      const my = run = { text: '準備中', at: 0 }; v.guard(async () => { if (!(await stage.confirm({ title: '停止匯出？', text: '還沒整理完，離開就不會有檔案。', ok: '停止', danger: true }))) return false; if (run === my) stop(); return true; }); draw();
      try { const r = await collect(o, (text, at) => { my.text = text; my.at = Math.max(my.at, at); if (run === my) v.redraw(); }, () => my.off || !v.alive); if (run === my) got = r; }
      catch (e) { if (!e.stopped && run === my) stage.fail(e); } finally { if (run === my) { run = null; v.guard(null); if (v.alive) draw(); } }
    };
    const draw = () => { v.redraw(); v.foot(...(run ? [btn('停止', stop, { block: true })] : got ? [btn('重新匯出', () => { got = null; draw(); }), btn('儲存', stage.run(() => save(got.blob, got.file, 'application/zip')), { kind: 'main', icon: 'download' })] : [btn('開始匯出', start, { kind: 'main' })])); };
    const local = () => { let L = null; try { L = window.top.__yuwenLocal; } catch { /* 略過 */ } if (!L?.backup) return stage.toast('請從餘溫主畫面打開'); return L.backup(); };
    v.draw(() => {
      const pic = h('div.sf-head', { key: 'h' }, box(run ? run.at : got ? 1 : 0, run || got), !run && h('h2', got ? '整理好了' : '帶走你的資料'), !run && h('p', got ? [got.talk && got.talk + ' 則訊息', got.pics && got.pics + ' 個檔案', mb(got.size)].filter(Boolean).join('・') : '整理成一個檔案，可用瀏覽器打開。'));
      if (run) return [pic, h('div.sf-go', { key: 'g' }, h('b', String(Math.floor(run.at * 100))), h('small', '%')), progress(run.at, 1, { label: '匯出進度' }), h('p.sf-step', { key: 's', role: 'status' }, name(run.text))];
      if (got) return [pic, h('div', { key: 'n' }, got.miss > 0 && h('p.sf-note.bad', got.miss + ' 個檔案沒有放進來，已刪除或超過 200 MB。'), h('p.sf-note', '檔案沒有加密，請妥善保管。')), h('div.sf-gap', { key: 'g' }), list(got.list.map(([t, n]) => row({ key: t, title: name(t), value: n }))), h('div.sf-gap', { key: 'gap' })];
      return [pic, section('內容', { key: 'c', note: '一定包含個人資料、好友、動態、名片、訂單與紀錄。聊天含對方的訊息，請妥善保管；撤回與已清空的不會出現。' }, list(
        switchRow({ key: 't', title: '聊天記錄', on: o.talk, onchange: (x) => { o.talk = x; v.redraw(); } }), switchRow({ key: 'p', title: '圖片與檔案', on: o.pics, onchange: (x) => { o.pics = x; v.redraw(); } }))),
      section('本機資料', { key: 'l' }, list(row({ key: 'b', icon: 'archive', title: '備份角色與聊天', sub: '僅存在這台裝置', onclick: stage.run(local) }))), h('div.sf-gap', { key: 'gap' })];
    }); draw();
  });
}
