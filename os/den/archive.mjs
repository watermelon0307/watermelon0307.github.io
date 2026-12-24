// 個人興趣檔案：把坑單排成一份印得出來的文件。封面、一年一年看了幾部、哪一種坑、給了幾顆星、停在半路的。
// 開頭那句可以自己寫，每一節可以收起來，紙可以換；可以給朋友看，也可以存成圖片。
import { h, icon, btn, row, switchRow, empty, waiting, broken, css, name, nameOf, time } from '../social/kit.mjs';
import { rpc, me, watch } from '../social/net.mjs';
import { save } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { pickAudience, audienceText, audienceIcon } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import { today } from './lib/base.mjs';
import { cover } from './lib/cover.mjs';
import { openForm } from './lib/form.mjs';
import { whose } from './lib/bits.mjs';
import { PAPERS, PARTS, DRAW, inks, opening, faces, tall } from './lib/pages.mjs';

const FEW = 3;   // 三部以上才排得成一份
/** 一節一節畫成畫布，再接起來：一張長圖，或幾張一樣大的（放不下就換下一張，底下寫頁碼） */
async function pictures(root, how, [, paper], name0) {
  const box = root.getBoundingClientRect(), W = root.offsetWidth, z = box.width / W || 1, long = how === 'long', soft = getComputedStyle(root).getPropertyValue('--i2').trim();
  const parts = [...root.children].filter((el) => el.offsetHeight && (long || !el.classList.contains('dl-ar-z'))).map((el) => { const r = el.getBoundingClientRect(); return { el, x: (r.left - box.left) / z, w: r.width / z, h: r.height / z }; }), tall = parts.reduce((n, p) => n + p.h, 0), FOOT = long ? 0 : 58;
  const H = long ? tall : Math.max(W * 1.9, Math.max(...parts.map((p) => p.h)) + FOOT), k = Math.min(3, Math.max(1.5, 1170 / W), long ? Math.sqrt(15.5e6 / (W * tall)) : 9), pages = []; let page = null;
  for (const p of parts) { if (!page || (!long && page.h + p.h > H - FOOT)) pages.push(page = { h: 0, list: [] }); page.h += p.h; page.list.push(p); }
  const out = []; for (const [i, pg] of pages.entries()) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(W * k); c.height = Math.round(H * k); g.fillStyle = paper; g.fillRect(0, 0, c.width, c.height); let y = (H - FOOT - pg.h) / 2;
    for (const p of pg.list) { const pic = await snap(p.el, { scale: k, bg: paper, canvas: true }); g.drawImage(pic, Math.round(p.x * k), Math.round(y * k), Math.round(p.w * k), Math.round(p.h * k)); y += p.h; }
    if (!long) { const m = parts[1]?.x || 26, at = (H - 26) * k; g.fillStyle = soft; g.font = `500 ${12.5 * k}px ${getComputedStyle(root).getPropertyValue('--serif') || 'serif'}`; g.textBaseline = 'alphabetic'; g.fillText(name0, m * k, at); g.textAlign = 'right'; g.fillText(i + 1 + '／' + pages.length, (W - m) * k, at); }
    out.push(await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('這張圖太大了，做不出來'))), 'image/png')));
  } return out;
}

export async function openArchive(stage, params = {}) {
  await css(import.meta.url, './library.css'); const user = params?.user && params.user !== me()?.id ? params.user : null;
  return stage.push((v) => {
    let d = null, error = null, set = {}, timer = 0, paper = null; v.el.classList.add('dl-ar-v'); v.on(() => { if (timer) { clearTimeout(timer); push(); } }); const atTop = () => v.el.classList.toggle('front', v.body.scrollTop < 300); v.body.addEventListener('scroll', atTop, { passive: true }); atTop();   // 封面上已經有很大的書名，頂列的先不寫
    const load = async () => { try { const r = await rpc('archive', { p_user: user }); if (!v.alive) return; error = null; d = r; if (!timer) set = r.set || {}; } catch (e) { error = e; } if (v.alive) { bar(); foot(); v.redraw(); } };
    const push = () => { timer = 0; return rpc('library_set', { p_set: { archive: { title: set.title || '', line: set.line || '', paper: set.paper || 0, off: set.off || [] } } }).catch((e) => { if (v.alive) stage.fail(e); }); }, change = (x) => { set = { ...set, ...x }; clearTimeout(timer); timer = setTimeout(push, 700); v.redraw(); };
    const off = (k) => (set.off || []).includes(k), who = () => name(nameOf(d.person));

    const line = stage.run(async () => { const t = await stage.ask({ title: '開頭的話', multi: true, max: 200, value: set.line || '', placeholder: opening(d.stats), hint: '不寫的話，會用坑單的紀錄講一句' }); if (t != null) change({ line: t }); });
    const adjust = () => {
      const have = PARTS.filter(([k]) => DRAW[k](d.stats)), s = stage.sheet({ title: '調整', full: true, body: () => [
        h('div.dl-pp', { key: 'pp', role: 'radiogroup', 'aria-label': '紙' }, PAPERS.map(([t], i) => h('button', { key: i, role: 'radio', 'aria-checked': (set.paper || 0) % PAPERS.length === i, onclick: () => { change({ paper: i }); s.redraw(); } }, h('i', { style: inks(i) }, h('u'), h('u'), h('u')), h('span', t)))),
        h('div.so-list', { key: 'w' }, row({ icon: 'pencil', tone: 't1', title: '書名', value: set.title || '興趣檔案', onclick: stage.run(async () => { const t = await stage.ask({ title: '書名', max: 30, value: set.title || '', placeholder: '興趣檔案' }); if (t != null) { change({ title: t }); s.redraw(); } }) }), row({ icon: 'quote', tone: 't4', title: '開頭的話', sub: set.line || '照坑單的紀錄寫一句', onclick: async () => { await line(); s.redraw(); } }), row({ icon: audienceIcon(set.who ? set : { who: 'me' }), tone: 't0', title: '誰看得到', value: audienceText(set.who ? set : { who: 'me' }), onclick: stage.run(async () => { const r = await pickAudience(stage, { title: '誰看得到興趣檔案', value: set.who ? set : { who: 'me' } }); if (r) { const x = await rpc('library_set', { p_set: { archive: r } }); set = { ...set, who: x.archive.who, tags: x.archive.tags, people: x.archive.people }; s.redraw(); } }) })),
        h('p.dl-lab', { key: 'l' }, '要放哪些'), h('div.so-list', { key: 'p' }, have.map(([k, t]) => switchRow({ key: k, title: t, on: !off(k), onchange: (on) => { change({ off: on ? (set.off || []).filter((x) => x !== k) : [...(set.off || []), k] }); s.redraw(); } })))] });
    };
    const picture = () => {
      let how = 'long', made = null, bad = '', turn = 0; const urls = []; const make = async () => { const t = ++turn; made = null; bad = ''; s.redraw(); foot2(); try { const list = await pictures(paper, how, PAPERS[(set.paper || 0) % PAPERS.length], nameOf(d.person) + '　' + (set.title || '興趣檔案')); if (t !== turn || !s.open) return; made = list.map((b) => { const u = URL.createObjectURL(b); urls.push(u); return { b, u }; }); } catch (e) { if (t !== turn) return; bad = e.message || '這張圖做不出來'; } s.redraw(); foot2(); };
      const file = (i) => '興趣檔案 ' + today() + (made.length > 1 ? ' ' + (i + 1) : '') + '.png', all = stage.run(async () => { const files = made.map((x, i) => new File([x.b], file(i), { type: 'image/png' })); if (files.length > 1 && matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files })) { try { await navigator.share({ files }); } catch (e) { if (e?.name !== 'AbortError') throw e; } return; } for (const [i, x] of made.entries()) await save(x.b, file(i), 'image/png'); });
      const s = stage.sheet({ title: '存成圖片', full: true, onClose: () => { turn++; setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 60000); }, body: () => [h('div.dl-seg', { key: 'how' }, h('div.so-seg', { role: 'tablist', 'aria-label': '怎麼分' }, [['long', '一張長圖'], ['pages', '分成幾張']].map(([k, t]) => h('button', { key: k, role: 'tab', 'aria-selected': how === k, onclick: () => { if (how !== k) { how = k; make(); } } }, t)))), bad ? h('p.so-note', { key: 'bad', role: 'alert' }, bad) : made ? h('div.dl-made', { key: how, class: made.length > 1 && 'many' }, made.map((x, i) => h('img', { key: x.u, src: x.u, alt: '第 ' + (i + 1) + ' 張，長按也可以存' }))) : h('p.so-wait', { key: 'wait', role: 'status' }, '排版中…')] });
      const foot2 = () => s.foot(btn(made?.length > 1 ? '存這 ' + made.length + ' 張' : '存圖片', all, { kind: 'main', icon: 'download', disabled: !made })); foot2(); make();
    };

    const bar = () => { v.title(d && user ? whose(d.person, '的興趣檔案') : '興趣檔案'); v.right(d?.mine && d.stats.n >= FEW && h('button.so-tb', { onclick: adjust }, '調整')); };
    const foot = () => { if (d?.stats.n >= FEW) v.foot(d.mine ? btn('存成圖片', picture, { kind: 'main', icon: 'image' }) : btn('看他的坑單', () => go(stage, 'library', { user, person: d.person }), { kind: d.open ? 'main' : 'ghost', disabled: !d.open })); else v.foot(); };
    const front = (s) => { const title = set.title || '興趣檔案', t = tall(title, [...title].length > 8 ? 10 : 8), says = set.line || opening(s); return h('section.dl-ar-0', { key: 'front', class: t.cols > 2 && 'long' }, h('h1', { 'data-no-hans': set.title ? '' : null, 'aria-label': title, style: { '--n': t.cells } }, t.node), h('p.w', who()), h('div.f', { 'aria-hidden': 'true' }, faces(s).reverse().map((w, i, a) => h('span', { key: w.id, style: { '--k': a.length - 1 - i } }, cover(w)))), d.mine ? h('button.s', { onclick: line, 'aria-label': '開頭的話：' + says }, says, h('i', { 'data-snap': 'off' }, icon('pencil', 15))) : h('p.s', says)); };
    /** 整個畫面換成那張紙：頂列、按鈕也用同一套墨色 */
    const dye = (on) => { v.el.classList.toggle('on', on); if (on) for (const [k, x] of Object.entries(inks(set.paper || 0))) v.el.style.setProperty(k, x); };
    v.draw(() => {
      dye(!!d && d.stats.n >= FEW); if (!d) return !error ? waiting() : /NOT_FOUND/.test(error.code || '') ? empty({ icon: 'scroll', title: '現在看不到', text: '對方還沒有公開興趣檔案，或只給一部分的朋友看。' }) : broken(error, load);
      const s = d.stats; if (s.n < FEW) return d.mine ? empty({ icon: 'scroll', title: '還差 ' + (FEW - s.n) + ' 部', text: '記下三部作品，就能排出第一份檔案。', action: { label: '記一部', onclick: () => openForm(stage) } }) : empty({ icon: 'scroll', title: '還沒有東西' });
      return [h('article.dl-ar', { key: 'ar', ref: (el) => { paper = el; } }, front(s), PARTS.map(([k]) => (off(k) ? null : DRAW[k](s))), h('footer.dl-ar-z', { key: 'z' }, h('p', who(), ' 整理於 ' + time.fullDate(Date.now())))), d.mine && d.hidden ? h('p.so-note.dl-ar-n', { key: 'n' }, '只有自己看得到的 ' + d.hidden + ' 部不會算進來。') : null];
    });
    bar(); foot(); load(); v.on(watch(['home'], () => (d ? load() : null), { poll: 120000 }).stop); v.onShow(load);
  });
}
