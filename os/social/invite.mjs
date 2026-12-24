// 邀請連結：每條連結是一張票，打掉的洞是用過的次數，撕票口上是期限。
//   開好之後印成一張明信片、名帖或入場券，存成圖片或直接分享；別人掃了、點了，就看到我的名片。
import { h, svg, btn, iconBtn, row, list, section, chips, switchRow, name, nameOf, face, tone, okImg, qr, copy, time, waiting, broken, css } from './kit.mjs';
import { rpc, me, minor, watch, cache, prefs } from './net.mjs';
import { save } from './media.mjs';
import { snap } from './snap.mjs';

/** 點了會打開 WARMTH 並看到我的名片；邀請碼（10 碼）和好友碼（8 碼）都可以 */
export const inviteLink = (code) => { const T = window.top, own = T.Capacitor?.isNativePlatform?.() && T.YOWEN_AUTH_CONFIG?.siteUrl; return new URL('?yw_open=/link/social/add=' + code, own ? new URL(own) : new URL('../../', import.meta.url)).href; };
let lib = null;
const qrLib = () => (window.qrcode ? Promise.resolve() : lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/qrcode-generator/qrcode.js', import.meta.url).href; s.onload = () => ok(); s.onerror = () => { lib = null; no(new Error('二維碼沒有載入，檢查網路後再試一次。')); }; document.head.append(s); }));

const titleOf = (i) => (i.title ? name(i.title) : time.date(i.at) + '開的邀請'), pair = (c) => c.slice(0, 5) + ' ' + c.slice(5);
const usage = (i) => (i.used ? `用了 ${i.used} 次，共 ${i.uses} 次` : `可以用 ${i.uses} 次`);
const LINE = '掃一下，加我好友', MAXLINE = 30;
/** 還有多久：[數字, 單位] */
const rest = (t) => { const ms = Math.max(0, new Date(t) - Date.now()); return ms < 36e5 ? [Math.max(1, Math.ceil(ms / 6e4)), '分鐘'] : ms <= 48 * 36e5 ? [Math.ceil(ms / 36e5), '小時'] : [Math.ceil(ms / 864e5), '天']; };

/* ---------- 一張票 ---------- */
function ticket(i, o = {}) {
  const [n, unit] = o.rest || rest(i.expires), few = i.uses <= 10;
  return h(o.onclick ? 'button.re-stub' : 'div.re-stub', { key: i.code, class: [tone(i.code), o.fresh && 'fresh'], onclick: o.onclick, 'aria-label': o.onclick ? `${i.title || '邀請'}，用了 ${i.used} 次，共 ${i.uses} 次，還有 ${n} ${unit}` : undefined }, h('span.pp',
    h('span.a', o.edit || h('b', titleOf(i)),
      h('span.u', few ? h('span.holes', { 'aria-hidden': 'true' }, Array.from({ length: i.uses }, (_, k) => h('i', { key: k, class: k < i.used && 'out' }))) : h('span', usage(i)), i.auto && h('em', '免審核'))),
    h('span.z', h('b', n), h('small', unit + '內有效'), i.code !== 'new' && h('i', { 'aria-hidden': 'true' }, i.code))));
}

/* ---------- 三種印刷品 ---------- */
const fit = (text, steps) => { const w = [...text].reduce((s, c) => s + (/[\u2e80-\uffff]/.test(c) ? 1 : .56), 0); return (steps.find(([m]) => w <= m) || steps.at(-1))[1]; };
const portrait = (p) => (okImg(p.avatar) ? h('img', { src: p.avatar, alt: '' }) : h('b', face(nameOf(p))));
/** 直排：一個字一格，標點換成下一行。不用 writing-mode，有些字型沒有直排的間距，字會疊在一起 */
const upright = (t) => /^[\u2e80-\u9fff\uac00-\ud7af，。、！？：；「」\s]+$/.test(t);
const stack = (t) => h('span.re-v', t.split(/[\s，。、！？：；「」]+/).filter(Boolean).map((x, i) => h('span', { key: i }, [...x].map((c, k) => h('i', { key: k }, c)))));
const WAVES = [0, 9, 18, 27].map((y) => `M76 ${26 + y}q9-7 18 0t18 0 18 0 18 0`).join('');
const PRINTS = {
  air: ['明信片', (i, p, line) => [h('div.in',
    h('div.stamp', h('span', portrait(p)), h('small', '餘溫', h('i', '37°'))),
    svg('svg.mark', { viewBox: '0 0 152 76', 'data-so': '' }, svg('path', { d: 'M38 2a36 36 0 1 0 .01 0ZM38 7.5a30.500 30.500 0 1 0 .01 0ZM8.500 29.500h59M8.500 46.500h59' + WAVES }), svg('text', { x: 38, y: 23.5, class: 's' }, '餘溫'), svg('text', { x: 38, y: 42.6 }, time.dayKey().slice(5).replace('-', '.')), svg('text', { x: 38, y: 58, class: 's' }, String(new Date().getFullYear()))),
    h('p.line', { style: { fontSize: fit(line, [[9, 25], [16, 21], [99, 17]]) + 'px' } }, line),
    h('div.to', h('p', h('small', '收件人'), h('b', '你')), h('p', h('small', '寄件人'), h('b', name(nameOf(p))))),
    h('div.code', qr(inviteLink(i.code), { label: '邀請的二維碼' }), h('p', h('b', pair(i.code)), h('span', time.date(i.expires) + '前有效'), h('strong', 'WARMTH')))) ]],
  meishi: ['名帖', (i, p, line) => { const n = nameOf(p), len = [...n].length, v = upright(n) && len <= 9, z = v ? fit(n, [[2, 74], [3, 64], [4, 54], [6, 40], [9, 27]]) : fit(n, [[4, 62], [7, 44], [11, 32], [99, 24]]); return [
    h('div.who', { class: v ? 'v' : 'hz', style: { fontSize: z + 'px', '--s': Math.min(46, z * 1.2) + 'px' } }, v ? stack(n) : h('p', name(n)), h('i.seal', face(n))),
    h('p.line', { class: upright(line) ? 'v' : 'hz' }, upright(line) ? stack(line) : line), h('div.code', qr(inviteLink(i.code), { label: '邀請的二維碼' })), h('p.by', h('b', pair(i.code)), h('span', time.date(i.expires) + '前有效'), h('strong', 'WARMTH'))]; }],
  pass: ['入場券', (i, p, line) => { const n = nameOf(p), d = new Date(i.expires); return h('div.tk',
    h('div.up', h('span.ph', portrait(p)), h('p.nm', { style: { fontSize: fit(n, [[4, 40], [6, 32], [10, 24], [99, 19]]) + 'px' } }, name(n)), h('p.line', line), h('p.day', h('b', (d.getMonth() + 1) + '.' + d.getDate()), h('span', '前有效', i.uses > 1 && h('i', '限 ' + i.uses + ' 人')))),
    h('div.dn', qr(inviteLink(i.code), { label: '邀請的二維碼' }), h('p', h('b', pair(i.code)), h('strong', 'WARMTH')))); }]
};
const print = (kind, i, p, line) => h('div.re-paper', { key: kind, class: [kind, tone(i.code)], 'data-no-hans': '' }, PRINTS[kind][1](i, p, line));

/** 印好的邀請：挑樣式、分享、存圖、複製連結 */
export async function openPoster(stage, inv, o = {}) {
  await css(import.meta.url, './reach.css'); try { await qrLib(); } catch (e) { stage.fail(e); return null; }
  const p = me(), kept = prefs.peek('invite') || {}, link = inviteLink(inv.code); let kind = PRINTS[kept.kind] ? kept.kind : 'air', line = kept.line || LINE, k = 1, shot = null, t = 0;
  const keep = (x) => { prefs.set('invite', { ...(prefs.peek('invite') || {}), ...x }, 800); };
  return stage.push((v) => {
    const words = p.nickname + ' 邀請你在 WARMTH 加好友', node = () => v.inner.querySelector('.re-easel .re-paper');
    const ready = (ms = 700) => { shot = null; clearTimeout(t); t = setTimeout(() => { if (v.alive) png().catch(() => { shot = null; }); }, ms); };
    const png = () => (shot ||= snap(node(), { scale: 3 }));   // 先畫好放著：系統分享面板要在點下去的當下打開，等畫圖會太久
    const share = stage.run(async () => {
      let file = null; try { file = new File([await png()], '邀請.png', { type: 'image/png' }); } catch { shot = null; }
      for (const d of [file && navigator.canShare?.({ files: [file] }) && { files: [file], title: 'WARMTH', text: words + '\n' + link }, { title: 'WARMTH', text: words, url: link }]) { if (!d || !navigator.share) continue; try { await navigator.share(d); return; } catch (e) { if (e.name === 'AbortError') return; } }
      stage.toast(await copy(words + '\n' + link) ? '邀請的話和連結已複製' : '複製不了，請改用存圖');
    });
    const more = (e) => stage.menu(e.currentTarget, [
      { icon: 'pencil', label: '改上面的話', run: stage.run(async () => { const x = await stage.ask({ title: '上面的話', value: line, max: MAXLINE, placeholder: LINE, raw: true }); if (x == null || !v.alive) return; line = x || LINE; keep({ line: x }); v.redraw(); ready(); }) },
      '-', { icon: 'ban', label: '停用連結', bad: true, run: stage.run(async () => { await rpc('invite_drop', { p_code: inv.code }); o.changed?.(); v.close(); stage.toast('連結停用了', { action: { label: '復原', run: async () => { await rpc('invite_drop', { p_code: inv.code, p_back: true }); o.changed?.(); } } }); }) }]);
    const size = () => { const W = v.body.clientWidth - 40, H = v.body.clientHeight - 126, x = Math.max(.5, Math.min(1.5, W / 330, H / 440)); if (Math.abs(x - k) > .004) { k = x; v.redraw(); } };
    v.title(inv.title ? name(inv.title) : '邀請'); v.right(iconBtn('more', '更多', more));
    v.foot(h('div.fit', { style: { display: 'flex', gap: '4px' } }, iconBtn('download', '存成圖片', stage.run(async () => { try { await save(await png(), '邀請.png', 'image/png'); } catch (e) { shot = null; throw e; } })), iconBtn('link', '複製連結', stage.run(async () => stage.toast(await copy(link) ? '連結已複製' : '複製不了，請改用存圖')))), btn('分享', share, { kind: 'main', icon: 'share' }));
    v.draw(() => h('div.re-show', h('div.re-easel', { style: { width: 330 * k + 'px', height: 440 * k + 'px' } }, h('div.hold', { key: kind + line, style: { transform: `scale(${k.toFixed(4)})` } }, print(kind, inv, p, line))),
      h('div.re-prints', { role: 'radiogroup', 'aria-label': '樣式' }, Object.entries(PRINTS).map(([id, [label]]) => h('button', { key: id, role: 'radio', 'aria-checked': kind === id, 'aria-label': label, onclick: () => { if (kind === id) return; kind = id; keep({ kind }); v.redraw(); ready(); } }, h('span', { inert: true, 'aria-hidden': 'true', 'data-audit': 'off' }, print(id, inv, p, line)))))));
    const ro = new ResizeObserver(size); ro.observe(v.body); v.on(() => { ro.disconnect(); clearTimeout(t); }); requestAnimationFrame(() => { size(); ready(); });
  });
}

/* ---------- 開一張 ---------- */
const USES = [1, 5, 10, 50, 200], HOURS = [[24, '1 天'], [72, '3 天'], [168, '7 天'], [720, '30 天']];
/** 直接在票上寫；給得出 like 就照那一張的設定。回傳開好的那一張，取消是 null */
async function openNew(stage, like) {
  const kept = prefs.peek('invite') || {}, draft = prefs.peek('draft:invite') || {}, f = { title: like?.title ?? draft.title ?? '', uses: like?.uses ?? kept.uses ?? 5, hours: kept.hours ?? 168, auto: false };
  const note = () => prefs.set('draft:invite', { title: f.title }, 600), day = () => (f.auto ? Math.min(f.hours, 48) : f.hours);
  const box = h('input', { type: 'text', value: f.title, maxlength: 24, placeholder: '寫個名字', 'aria-label': '邀請的名稱', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', 'data-no-hans': '', oninput: (e) => { f.title = e.currentTarget.value; note(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) e.currentTarget.blur(); } });
  const s = stage.sheet({ title: '新的邀請', body: () => [
    ticket({ code: 'new', uses: f.auto ? 1 : f.uses, used: 0, auto: f.auto }, { edit: box, rest: [day() / 24, '天'] }),
    h('p.re-hint', '對方也看得到這個名稱'),
    !f.auto && h('div.re-pick', { key: 'uses' }, h('span', '幾個人用'), chips(USES.map((n) => [n, String(n)]), f.uses, (x) => { f.uses = x; s.redraw(); }, { label: '可以給幾個人用', line: true })),
    h('div.re-pick', { key: 'hours' }, h('span', '多久失效'), chips(f.auto ? [[24, '1 天'], [48, '2 天']] : HOURS, day(), (x) => { f.hours = x; s.redraw(); }, { label: '多久之後失效', line: true })),
    !minor() && list(switchRow({ key: 'auto', title: '免審核', sub: '拿到連結的人直接成為好友，只能用一次', on: f.auto, onchange: (x) => { f.auto = x; s.redraw(); } }))
  ], foot: btn('建立邀請', stage.run(async () => {
    const r = await rpc('invite_new', { p_opts: { title: f.title.trim(), uses: f.auto ? 1 : f.uses, hours: day(), auto: f.auto } });
    prefs.set('draft:invite', null); if (!f.auto) prefs.set('invite', { ...(prefs.peek('invite') || {}), uses: f.uses, hours: f.hours }, 800); s.close(r);
  }), { kind: 'main', block: true }) });
  return (await s.done) || null;
}

/* ---------- 清單 ---------- */
export async function openInvites(stage) {
  await css(import.meta.url, './reach.css'); const box = cache('invites');
  return stage.push((v) => {
    let all = box.get(), error = null, fresh = '';
    const set = (r) => { all = box.set(r.invites); error = null; if (v.alive) v.redraw(); };
    const load = async () => { try { set(await rpc('invites')); } catch (e) { if (!all) { error = e; v.redraw(); } throw e; } };
    const show = (i) => openPoster(stage, i, { changed: () => load().catch(() => {}) });
    const make = stage.run(async (like) => { const r = await openNew(stage, like?.code ? like : null); if (!r || !v.alive) return; fresh = r.code; set(r); await show(r.invites.find((x) => x.code === r.code)); });
    const old = (i) => (e) => stage.menu(e.currentTarget, [i.back && { icon: 'redo', label: '重新啟用', run: stage.run(async () => set(await rpc('invite_drop', { p_code: i.code, p_back: true }))) }, { icon: 'copy', label: '照樣再開一張', run: () => make(i) }, '-', { icon: 'trash', label: '刪除紀錄', bad: true, run: stage.run(async () => set(await rpc('invite_drop', { p_code: i.code }))) }]);
    v.title('邀請連結');
    v.draw(() => {
      if (!all) { v.foot(null); return error ? broken(error, () => load().catch(() => {})) : waiting(); }
      const live = all.filter((i) => i.live && new Date(i.expires) > Date.now()), gone = all.filter((i) => !live.includes(i)); v.foot(btn('開一張新的', () => make(), { kind: 'main', block: true }));
      return [
        live.length ? h('div.re-tix', { key: 'live' }, live.map((i) => ticket(i, { fresh: i.code === fresh, onclick: () => show(i) }))) : h('div.re-tix.none', { key: 'none' }, h('div.re-stub.blank', h('span.pp', h('span.a', h('b', '還沒有開著的邀請'), h('span.u', '開一張，給還不是好友的人')), h('span.z')))),
        gone.length > 0 && section('已經失效', { key: 'gone' }, list(gone.map((i) => row({ key: i.code, title: titleOf(i), sub: i.used ? usage(i) : '沒有人用過', value: i.stopped ? '已停用' : i.used >= i.uses ? '用完了' : '過期了', chevron: false, onclick: old(i) }))))
      ];
    });
    let tick = 0; const beat = () => { clearTimeout(tick); tick = setTimeout(() => { if (!v.alive) return; v.redraw(); beat(); }, 60000); }; beat();   // 票上的時間一分鐘走一次
    v.on(watch(['list'], load, { first: true, poll: 30000 }).stop).on(() => clearTimeout(tick)).onShow(() => { fresh = ''; });
  });
}
