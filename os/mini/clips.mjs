// 共享收藏夾：一起剪的一份報。連結、句子、照片、文字、地點、食譜，看到了就剪下來，寫一句為什麼留著。
//   clips/read.mjs 認出貼上的是什麼、是不是剪過　clips/cards.mjs 每一種長什麼樣子、怎麼排版　clips/add.mjs 剪下來、修改
//   clips/one.mjs 一則　clips/find.mjs 搜尋、一疊一疊、找重複　clips/print.mjs 做成圖片　clips/chat.mjs 從聊天挑　clips/keep.mjs 給聊天和別的小程式用
//
// 給其他小程式讀（週報、投影片、拼貼）：
//   clip { title, body 內文／句子／地址／食譜（「材料」「做法」兩段）, data: { t: 'link|quote|photo|text|place|recipe', url, by 出處,
//          why 為什麼留著, tags: ['花蓮'], box 哪一疊的 id, blob, thumb, w, h, c, hash 照片（跟相冊的一樣）, msg 哪一則聊天 } }
//   標記 star＝我加的星號 · seen＝我看過了（剪的人不用標）
//   box  { title } 一疊
import { h, svg, icon, btn, iconBtn, css, paint, time } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { shotCss } from './album/shot.mjs';
import { kan, setType } from './wish/art.mjs';
import { KINDS, kindOf, tagsIn, sniff } from './clips/read.mjs';
import { card, entry, filler, front, lay, nameOf, soft, starred, unread, upright, who, widthOf } from './clips/cards.mjs';
import { addSheet, choosePhoto, forget, frozen, halves } from './clips/add.mjs';
import { openClip } from './clips/one.mjs';
import { boxes, openFind, openTwins } from './clips/find.mjs';
import { fromChat } from './clips/chat.mjs';

/** 紙面在各種寬度的邊界：外面留多少、裡面留多少、幾欄、頭版多高、報頭多寬、欄和欄之間、頭版的欄和欄之間 */
const sizes = (W) => (W >= 760 ? { out: 28, pad: 30, n: 3, top: 372, plate: 116, gap: 29, mid: 26 } : W >= 500 ? { out: 18, pad: 24, n: 3, top: 340, plate: 104, gap: 25, mid: 24 } : { out: 10, pad: 14, n: 2, top: 286, plate: 80, gap: 21, mid: 14 });

/** 藍鉛筆的草圖。線故意畫過頭一點、歪一點，角上才會交叉，像人畫的 */
const ROUGH = { photo: [100, 46, 'M-.6 1.6L100.8 1.1M99.2-.5L98.8 46.4M100.7 44.5L-.5 44.9M1 46.6L1.3-.6M1.4 1.5L98.9 44.7M98.7 1.4L1.5 44.9'], quote: [46, 36, 'M15 3.4L6 3L6.4 13M31 32L40 32.2L39.8 22M12 11.4q3-2.4 6 0t6 0 6 0M12 18q3-2.4 6 0t6 0 6 0 4 0M12 24.6q3-2.4 6 0t6 0'], place: [46, 36, 'M13 1.6L33.6 1.3L33.3 34.6L12.7 34.3L13.1 1M19.8 11.4L27 11.2L26.8 30.6L19.5 30.4L19.9 11M15.6 4L19.6 3.9L19.5 8.6L15.4 8.5L15.7 3.6'] };
const rough = (k) => svg('svg.rough', { viewBox: '0 0 ' + ROUGH[k][0] + ' ' + ROUGH[k][1], preserveAspectRatio: k === 'photo' ? 'none' : 'xMinYMid', class: k, 'aria-hidden': 'true' }, svg('path', { d: ROUGH[k][2] }));

function paper(app, box0) {
  const s = app.store, key = 'draft:clips:' + app.room.id, f = { sec: '', box: box0, only: '', tag: '' }; let look = prefs.peek('mini.clips')?.look === 'list' ? 'list' : 'cut', more = 1;
  return app.page((v) => {
    v.title('共享收藏夾', { sub: app.room.title }); v.el.classList.add('clips-view');
    const width = widthOf(app, v), all = () => s.list('clip', { sort: (a, b) => b.made - a.made }), open = (x) => openClip(app, x.id, { pick: v.pick });
    const top = () => { more = 1; v.body.scrollTop = 0; v.redraw(); }, set = (patch) => { Object.assign(f, patch); top(); }; v.pick = (p) => set({ sec: '', only: '', box: '', tag: '', ...p });
    const allSeen = app.run(async () => { const l = all().filter((x) => unread(app, x)).slice(0, 200); for (const x of l) await s.mark(x.id, 'seen'); app.toast('都標成看過了'); });
    v.right(iconBtn('search', '搜尋', () => openFind(app, v.pick)), app.more(() => [{ icon: 'layers', label: '一疊一疊', run: pickBox }, { icon: 'copy', label: '找重複的', run: () => openTwins(app) }, !frozen(app) && all().some((x) => unread(app, x)) && { icon: 'eye', label: '都標成看過', run: allSeen }, '-']));
    const pickBox = () => boxes(app, f.box, (id) => set({ box: id, tag: '' }));

    // ---------- 底下那一格：貼上、寫、放照片 ----------
    const say = h('input', { value: prefs.peek(key) || '', placeholder: '貼上連結、句子、地址', 'aria-label': '貼上連結、句子、地址', maxlength: 2000, enterkeyhint: 'done', autocomplete: 'off', oninput: () => { sign(); prefs.set(key, say.value || null, 900); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } },
      onpaste: (e) => { const d = e.clipboardData, img = [...(d?.files || [])].find((x) => x.type.startsWith('image/')), t = d?.getData('text/plain') || ''; if (img) { e.preventDefault(); start({ t: 'photo' }, img); } else if (t.trim() && !say.value && (t.includes('\n') || /https?:\/\//.test(t) || t.length > 60)) { e.preventDefault(); start(sniff(t)); } } });
    const start = (seed, file) => addSheet(app, { seed, file, onDone: (id) => { say.value = ''; prefs.set(key, null, 50); sign(); set({ sec: '', only: '', tag: '', box: s.get(id)?.data.box === f.box ? f.box : '' }); } });
    const go = async () => {
      if (say.value.trim()) { start(sniff(say.value)); say.value = ''; prefs.set(key, null, 50); return void sign(); }   // 進了表裡，沒寫完就由表的草稿留著
      let t = ''; try { t = await navigator.clipboard.readText(); } catch { /* 不給讀，或這台裝置沒有 */ } if (!v.alive) return;
      if (t.trim()) start(sniff(t)); else { say.focus(); app.toast('長按輸入格，再點貼上'); }
    };
    const ways = iconBtn('plus', '別的加法', (e) => app.stage.menu(e.currentTarget, [{ icon: 'image', label: '照片或截圖', run: app.run(async () => { const file = await choosePhoto(); if (file) start({ t: 'photo' }, file); }) }, { icon: 'messages', label: '從聊天挑', run: () => fromChat(app, start) }, '-', { icon: 'quote', label: '寫一句話', run: () => start({ t: 'quote' }) }, { icon: 'map-pin', label: '記一個地方', run: () => start({ t: 'place' }) }, { icon: 'utensils', label: '抄一份食譜', run: () => start({ t: 'recipe' }) }]), { class: 'clips-ways' });
    const cut = iconBtn('clipboard', '貼上', go), quick = h('div.mi-quick.clips-quick', ways, say, cut), sign = () => { const on = !!say.value.trim(); cut.setAttribute('aria-label', on ? '剪下來' : '貼上'); paint(cut, icon(on ? 'scissors' : 'clipboard')); }; sign();

    // ---------- 報頭、版面 ----------
    const plate = (z, n, fresh) => { const b = s.get(f.box), name = f.tag ? '＃' + f.tag : b?.title || '剪報', d = new Date(s.now()), t = setType(name, z.plate > 90 ? [[56, 1, 3], [40, 1, 4], [30, 2, 6], [23, 2, 9]] : [[42, 1, 3], [30, 1, 4], [23, 2, 6], [18, 2, 9]]);
      return h('button.clips-plate', { key: 'plate', style: { width: z.plate + 'px', height: z.top + 'px' }, onclick: pickBox, 'aria-label': (b ? '現在看的是「' + b.title + '」這一疊' : f.tag ? '標籤是「' + f.tag + '」的' : '全部的剪報') + '，換一疊' }, upright(t.lines, t.size, 'nm'),
        h('span.dt', upright([kan(d.getMonth() + 1) + '月' + kan(d.getDate()) + '日', time.weekday(+d)], 11)), h('span.no', fresh ? h('b', kan(fresh) + '則沒看過') : h('span', s.list('clip').length ? '共' + kan(n) + '則' : '創刊號'))); };
    const secs = (list) => { const kinds = Object.keys(KINDS).filter((k) => list.some((x) => kindOf(x) === k)), fresh = list.filter((x) => unread(app, x)).length, stars = list.some(starred), opts = [['', '', '全部'], fresh && ['only', 'new', '沒看過'], stars && ['only', 'star', '有星號'], ...(kinds.length > 1 ? kinds.map((k) => ['sec', k, KINDS[k][0]]) : [])].filter(Boolean); if (opts.length < 2) return null;
      return h('div.clips-secs', { key: 'secs', role: 'group', 'aria-label': '看哪些' }, opts.map(([a, k, t]) => { const on = a ? f[a] === k : !f.sec && !f.only; return h('button', { key: a + k, 'aria-pressed': on, onclick: () => set({ sec: a === 'sec' && !on ? k : '', only: a === 'only' && !on ? k : '' }) }, h('span', t), k === 'new' ? h('i', String(fresh)) : null); })); };
    const folio = (n) => h('div.clips-folio', { key: 'folio' }, h('div.tabs', { role: 'tablist' }, [['cut', '剪報'], ['list', '目錄']].map(([k, t]) => h('button', { key: k, role: 'tab', 'aria-selected': look === k, onclick: () => { look = k; prefs.set('mini.clips', { look: k }, 400); top(); } }, h('span', t)))), f.box || f.tag ? h('button.back', { onclick: () => set({ box: '', tag: '' }) }, '看全部') : n ? h('span', n + ' 則') : null);
    // 剪到一半的那一條自己更新：寫字的時候不用整頁重畫
    const strip = h('div', { key: 'half', keep: true }), half = () => { const l = frozen(app) ? [] : halves(app), d = l[0]; paint(strip, d ? h('div.clips-half', h('span.so-clip', { 'data-no-hans': '' }, (l.length > 1 ? '有 ' + l.length + ' 則剪到一半：' : '剪到一半：') + (d.title || d.body || d.url || d.why || d.mats || d.steps || '')), h('button', { onclick: () => start(d) }, '接著剪'), h('button', { onclick: () => forget(app, d.id) }, '丟掉')) : null); }; v.on(prefs.on('draft:clips-form:', half));

    v.body.addEventListener('scroll', () => { const e = v.body; if (v.more && e.scrollTop + e.clientHeight > e.scrollHeight - 1400) { more++; v.redraw(); } }, { passive: true });
    v.draw(() => {
      const W = width(); half(); if (frozen(app)) v.foot(); else v.foot(quick); const every = all(), inBox = every.filter((x) => (!f.box || x.data.box === f.box) && (!f.tag || tagsIn(x).includes(f.tag))), z = sizes(W), inner = W - 2 * (z.out + z.pad); if (f.box && !s.get(f.box)) f.box = '';
      const list = inBox.filter((x) => (!f.sec || kindOf(x) === f.sec) && (!f.only || (f.only === 'new' ? unread(app, x) : starred(x)))), sheet = (...kids) => h('div.clips-sheet', { key: 'sheet', style: { margin: '0 ' + z.out + 'px', padding: '0 ' + z.pad + 'px 34px' } }, folio(inBox.length), kids); v.more = false;
      if (!every.length) return [strip, sheet(blank(z))];
      if (look === 'list') { const cap = more * 80, months = []; for (const x of list.slice(0, cap)) { const k = time.dayKey(x.made).slice(0, 7); if (months.at(-1)?.k !== k) months.push({ k, list: [] }); months.at(-1).list.push(x); } v.more = list.length > cap;
        return [strip, sheet(f.box || f.tag ? h('h2.clips-toc', { key: 'toc', 'data-no-hans': '' }, f.box ? s.get(f.box).title : '＃' + f.tag) : null, secs(inBox) || h('hr', { key: 'hr' }), months.map((g) => h('section.clips-month', { key: g.k }, h('header', h('b', String(+g.k.slice(5))), h('span', '月'), h('small', g.k.slice(0, 4))), h('div', g.list.map((x) => entry(app, x, () => open(x), { day: true }))))), !list.length ? none() : null)]; }
      // 頭版放還沒看過的；都看過了就放最新的
      const lead = list.find((x) => unread(app, x)) || list[0], rest = list.filter((x) => x !== lead), big = z.n > 2, F = lead && front(lead, rest, inner - z.plate - z.mid, z.top, z.mid, big), body = rest.filter((x) => !F.side.includes(x)), cap = more * 7, blocks = lay(body.slice(0, more * 60 + 60), inner, z.n, z.gap); v.more = blocks.length > cap;   // 只排看得到的那一段：前面的不會因為後面還有而改變
      return [strip, sheet(h('div.clips-front', { key: 'front', style: { '--mid': z.mid + 'px' } }, plate(z, inBox.length, inBox.filter((x) => unread(app, x)).length), lead ? h('div.ld', { key: 'ld', style: { width: F.w + 'px' } }, card(app, lead, { w: F.w, h: z.top, lead: true, big }, () => open(lead))) : none(), F?.side.length ? h('div.sd', { key: 'sd', style: { width: F.sw + 'px', minHeight: z.top + 'px' } }, F.side.map((x) => card(app, x, { w: F.sw }, () => open(x))), F.side.some(soft) ? null : filler()) : null), secs(inBox),
        blocks.slice(0, cap).map((b) => (b.one ? h('div.clips-span', { key: b.key }, card(app, b.one, { w: inner, span: true }, () => open(b.one))) : h('div.clips-cols', { key: b.key, style: { gridTemplateColumns: b.fr.map((x) => 'minmax(0,' + x + 'fr)').join(' '), '--gap': z.gap + 'px' } }, b.cols.map((c, i) => h('div.c', { key: i }, c.list.map((x) => card(app, x, { w: c.w, more: c.more[x.id] }, () => open(x))), c.list.some(soft) ? null : filler()))))))];
    });
    const none = () => h('div.clips-none', { key: 'none' }, h('p', f.only === 'new' ? '都看過了。' : f.only === 'star' ? '還沒有加星號的。' : f.box ? '這一疊還空著。剪下來的時候可以選放進哪一疊。' : '這裡還沒有。'));
    // 第一份報：還沒印的版樣，藍鉛筆先畫好哪裡放什麼，等人來剪
    const blank = (z) => h('div.clips-blank', { key: 'blank' }, h('div.clips-front', { style: { '--mid': z.mid + 'px' } }, plate(z, 0, 0), h('div.ld.hole', { style: { height: z.top + 'px' } }, rough('photo'), h('h2', '第一則還空著'), h('p', '看到想留給' + (app.room.direct ? '對方' : '大家') + '的，貼到下面，會自己認出是連結、句子還是地址。'), frozen(app) ? null : btn('從聊天挑一則', () => fromChat(app, start), { small: true }))), h('div.clips-cols', { style: { gridTemplateColumns: '1fr 1fr', '--gap': z.gap + 'px' } }, [['一句話', '記下是誰說的，可以做成圖片。', 'quote'], ['一個地方', '寫上地址，點了就開地圖。', 'place']].map(([t, d, k]) => h('div.c', { key: k }, h('button.hole', { onclick: () => start({ t: k }), disabled: frozen(app) }, rough(k), h('b', t), h('span', d))))));
  });
}

export default {
  async open(app, item) {
    await Promise.all([shotCss(), css(import.meta.url, './clips.css')]); const x = item ? app.store.get(item) : null; const home = paper(app, x?.kind === 'box' ? x.id : '');
    if (x?.kind === 'clip') openClip(app, x.id, { pick: home.pick }); else if (item && !x) app.toast('這一則已經不在了');
  },
  brief(app) {
    const l = app.store.list('clip', { sort: (a, b) => b.made - a.made }), n = l.filter((x) => unread(app, x)); if (!l.length) return '';
    return n.length ? n.length + ' 則還沒看，最新是「' + nameOf(n[0]) + '」' : who(app, l[0].author) + '剪了「' + nameOf(l[0]) + '」';
  }
};
