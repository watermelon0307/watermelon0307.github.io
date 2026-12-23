// 長文章編輯器：標題、內文（Markdown，工具列幫忙加符號）、封面、圖片，邊寫邊看。openWrite(stage, { text, edit, replace })
// 隨時存草稿（IndexedDB）。圖片先留在手機上，發布時才上傳；內文裡寫成 ![說明](media:編號)。
import { h, btn, iconBtn, icon, css } from '../social/kit.mjs';
import { uid, uuid } from '../social/net.mjs';
import { vault, mediaURL } from '../social/media.mjs';
import { mdReady } from '../social/markdown.mjs';
import * as D from './data.mjs';
import { photos, upload } from './media.mjs';
import { prose } from './post.mjs';
import { pickAim, askWaiting, pickAllowed, tell, lastAim, keepAim } from './see.mjs';
import { handToAI } from './ai.mjs';
css(import.meta.url, './compose.css');
// 編輯的時候圖片寫成 ![說明](圖1)，看得懂也好搬動；存到伺服器前才換成 media:編號
const REF = /!\[([^\]]*)\]\(圖(\d{1,3})\)/g, FAR = /!\[([^\]]*)\]\(media:([\w-]{36})\)/g, MAX = 60000;
const take = (text, pics) => { let n = 0; const seen = {}; return text.replace(FAR, (s, a, id) => { if (!seen[id]) { seen[id] = ++n; pics[n] = { id }; } return `![${a}](圖${seen[id]})`; }); };

export async function openWrite(stage, o = {}) {
  await mdReady.catch(() => {}); const slot = 'moments:draft:' + uid() + ':article';
  let d = { title: '', text: o.text || '', cover: null, pics: {} }, src = null, look = false, busy = 0, touched = !!o.text, resumed = false, aim = { ...lastAim(false) }, circle = null, key = uuid(), at = 0;
  if (o.edit) { try { src = await D.one(o.edit); } catch (e) { stage.fail(e); return null; } const c = src.media.find((f) => f.id === src.data.cover); d = { title: src.data.title, text: '', cover: c || null, pics: {} }; d.text = take(src.text, d.pics); }
  else if (!o.text) { const old = await vault.get('kv', slot); if (old && (old.title || old.text)) { d = { ...d, ...old }; resumed = touched = true; } }
  return stage.push((v) => {
    const edit = !!src; let st = 0, T = null; v.el.classList.add('mc', 'mc-w'); v.title(edit ? '編輯文章' : '長文章');
    const save = () => { if (edit) return; clearTimeout(st); st = setTimeout(() => vault.set('kv', slot, { title: d.title, text: d.text, cover: d.cover, pics: d.pics }), 600); };
    const ch = () => { touched = true; save(); foot(); if (wide()) show(); };
    const wide = () => document.documentElement.classList.contains('wos-wide') && v.el.offsetWidth > 900;
    v.guard(async () => { if (busy) { stage.toast('正在發布'); return false; } if (!touched || (!d.title.trim() && !d.text.trim())) { if (!edit && touched) vault.del('kv', slot); return true; } if (!edit) { clearTimeout(st); await vault.set('kv', slot, { title: d.title, text: d.text, cover: d.cover, pics: d.pics }); stage.toast('草稿已儲存'); return true; } return stage.confirm({ title: '放棄修改？', text: '這次的修改不會儲存。', ok: '放棄修改', cancel: '繼續編輯', danger: true }); });
    // ---------- 工具列：在游標的地方加上 Markdown 符號 ----------
    const set = (a, b, t, s0, s1) => { T.setRangeText(t, a, b, 'end'); T.setSelectionRange(s0, s1); d.text = T.value; fit(T); T.focus({ preventScroll: true }); ch(); };
    const wrap = (m, ph) => { const a = T.selectionStart, b = T.selectionEnd, s = T.value.slice(a, b), n = m.length; if (s && T.value.slice(a - n, a) === m && T.value.slice(b, b + n) === m) { set(a - n, b + n, s, a - n, b - n); return; } const t = s || ph; set(a, b, m + t + m, a + n, a + n + t.length); };
    const lines = (mk, re) => { const V = T.value, a = V.lastIndexOf('\n', T.selectionStart - 1) + 1; let b = V.indexOf('\n', T.selectionEnd); if (b < 0) b = V.length; const L = V.slice(a, b).split('\n'), on = L.every((x) => re.test(x)), t = L.map((x, i) => (on ? x.replace(re, '') : (typeof mk === 'function' ? mk(i) : mk) + x.replace(/^(#{1,6} |> |- |\d+\. )/, ''))).join('\n'); set(a, b, t, a + t.length, a + t.length); };
    const block = (t, sel) => { const V = T.value, p = T.selectionEnd, pre = p && !V.slice(0, p).endsWith('\n\n') ? (V[p - 1] === '\n' ? '\n' : '\n\n') : '', q = p + pre.length; set(p, p, pre + t + '\n\n', q + (sel ? sel[0] : t.length + 2), q + (sel ? sel[1] : t.length + 2)); };
    const head = () => { const V = T.value, a = V.lastIndexOf('\n', T.selectionStart - 1) + 1; let b = V.indexOf('\n', a); if (b < 0) b = V.length; const x = V.slice(a, b), n = /^(#{1,6}) /.exec(x)?.[1].length || 0, t = (n === 0 ? '## ' : n === 2 ? '### ' : '') + x.replace(/^#{1,6} /, ''); set(a, b, t, a + t.length, a + t.length); };
    const link = async () => { const a = T.selectionStart, b = T.selectionEnd, s = T.value.slice(a, b), u = await stage.ask({ title: '加入連結', placeholder: 'https://', type: 'url', mode: 'url', raw: true, max: 400, allowEmpty: false, ok: '加入', check: (x) => (/^https:\/\/[^\s()]+\.[^\s()]+$/.test(x) ? '' : '請貼上 https 開頭的連結') }); if (u) { const t = s || '連結文字'; set(a, b, `[${t}](${u})`, a + 1, a + 1 + t.length); } };
    const count = () => [...d.text.matchAll(REF)].length;
    const shot = stage.run(async () => { const n = 40 - count(); if (n < 1) { stage.toast('一篇最多 40 張圖'); return; } const p = T.selectionEnd, got = await photos(Math.min(9, n)); if (!got.length) return; T.setSelectionRange(p, p); block(got.map((x) => { const n = Math.max(0, ...Object.keys(d.pics).map(Number)) + 1; d.pics[n] = x; return `![](圖${n})`; }).join('\n\n')); });
    const cover = stage.run(async () => { if (d.cover) { const k = await stage.choose({ title: '封面', items: [{ id: 'new', icon: 'image', title: '更換' }, { id: 'cut', icon: 'trash', title: '移除', bad: true }] }); if (k === 'cut') { d.cover = null; v.redraw(); ch(); } if (k !== 'new') return; } const [p] = await photos(1); if (p) { d.cover = p; v.redraw(); ch(); } });
    const TOOLS = [['heading', '標題', head], ['bold', '粗體', () => wrap('**', '粗體')], ['italic', '斜體', () => wrap('*', '斜體')], ['list', '清單', () => lines('- ', /^- /)], ['list-ordered', '編號', () => lines((i) => i + 1 + '. ', /^\d+\. /)], ['quote', '引用', () => lines('> ', /^> /)], ['image', '圖片', shot], ['link', '連結', link], ['minus', '分隔線', () => block('---')], ['table', '表格', () => block('| 欄位 | 內容 |\n| --- | --- |\n|  |  |', [2, 4])]];
    // ---------- 頁面 ----------
    const fit = (el) => { if (!el.isConnected) return; const y = v.body.scrollTop; el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; v.body.scrollTop = y; };
    const ZERO = '00000000-0000-4000-8000-', show1 = (t) => t.replace(REF, (s, a, n) => (d.pics[n] ? `![${a}](media:${ZERO}${n.padStart(12, '0')})` : ''));   // 預覽用的假編號
    const local = (s) => { const n = s.startsWith('media:' + ZERO) ? Number(s.slice(-12)) : 0, p = d.pics[n]; return p ? () => p.src || mediaURL(p.id) : null; };
    const hero = (cls) => (el) => { if (el.__of === d.cover) return; el.__of = d.cover; Promise.resolve(d.cover.src || mediaURL(d.cover.id)).then((u) => { el.src = u; if (cls) el.classList.add(cls); }, () => {}); };
    const paper = () => h('article.mvx-read', { key: 'paper' }, d.cover && h('div.mvx-hero', h('img', { alt: '', ref: hero('ok') })), h('h1', d.title || '未命名'), h('div', { style: { height: '20px' } }), d.text.trim() ? prose(show1(d.text), local) : h('p.so-note', '還沒有內文'));
    let sh = 0; const show = () => { clearTimeout(sh); sh = setTimeout(() => v.alive && v.redraw(), 260); };
    const form = () => [h('button.mc-one.mc-cover', { key: 'cover', class: d.cover && 'has', onclick: cover, 'aria-label': d.cover ? '更換封面' : '加入封面' }, d.cover ? h('img', { alt: '', ref: hero() }) : [icon('image-plus'), h('span', '封面')]),
      h('textarea.mc-text.mc-h1', { key: 'title', rows: 1, maxlength: 60, value: d.title, placeholder: '標題', 'aria-label': '標題', ref: (el) => requestAnimationFrame(() => fit(el)), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); T?.focus(); } }, oninput: (e) => { d.title = e.currentTarget.value.replace(/\n/g, ' '); fit(e.currentTarget); ch(); } }),
      h('textarea.mc-text.mc-body', { key: 'body', maxlength: MAX, value: d.text, placeholder: '開始寫', 'aria-label': '內文', ref: (el) => { T = el; requestAnimationFrame(() => fit(el)); }, oninput: (e) => { d.text = e.currentTarget.value; fit(e.currentTarget); ch(); } })];
    v.draw(() => (wide() ? h('div.mc-split', h('div', form()), h('div', paper())) : look ? paper() : form()));
    const flip = () => { if (!look) at = T?.selectionStart || 0; const k = v.body.scrollTop / Math.max(1, v.body.scrollHeight - v.body.clientHeight); look = !look; if (look) document.activeElement?.blur?.(); v.redraw.now(); head2(); foot(); requestAnimationFrame(() => { v.body.scrollTop = k * (v.body.scrollHeight - v.body.clientHeight); if (!look && T) T.setSelectionRange(at, at); }); };
    const head2 = () => v.right(wide() ? null : h('button.so-tb', { key: 'look', onclick: flip }, look ? '編寫' : '預覽'));
    const lack = () => !d.title.trim() || !d.text.trim();
    const send = async () => {
      if (busy || lack()) return; if (!edit && !(await askWaiting(stage, aim, circle))) return; busy = .02; foot();
      try {
        const used = [...new Set([...d.text.matchAll(REF)].map((x) => x[2]))], pics = used.map((id) => d.pics[id]).filter(Boolean), all = d.cover ? [d.cover, ...pics] : pics;
        await upload(all, (p) => { busy = Math.max(.02, p); foot(); });
        const text = d.text.replace(REF, (s, a, n) => (d.pics[n]?.id ? `![${a}](media:${d.pics[n].id})` : '')), media = [...new Set([d.cover?.id, ...[...text.matchAll(FAR)].map((x) => x[2])].filter(Boolean))], p = { text, data: { title: d.title.trim(), cover: d.cover?.id || null }, media };
        let m; if (edit) m = await D.edit(src.id, p); else { m = await D.post({ ...p, type: 'article', see: aim.see, see_ids: aim.see_ids, men: [], key }); if (aim.ai) await handToAI({ fid: m.id, text: '〔長文章〕' + m.data.title + '\n' + (m.data.lead || ''), imgs: [] }).catch(() => {}); keepAim(aim); clearTimeout(st); vault.del('kv', slot); }
        busy = 0; v.ask = null; stage.toast(m.held ? '審核後顯示' : edit ? '已儲存' : '已發布'); v.close(m);
      } catch (e) { busy = 0; foot(); stage.fail(e); }
    };
    const who = async () => { const t = tell(aim, circle); if (t.none && aim.see === 'friends' && circle?.friends.length) { const c = await pickAllowed(stage, circle).catch((e) => stage.fail(e)); if (c) circle = c; } else { const a = await pickAim(stage, aim); if (a) aim = a; } foot(); D.circle((c) => { circle = c; }).then((c) => { circle = c; if (v.alive) foot(); }, () => {}); };
    function foot() {
      const t = tell(aim, circle);
      v.foot(h('div.mc-foot2', !look && h('div.mc-bar', { role: 'toolbar', 'aria-label': '格式', onpointerdown: (e) => { if (e.pointerType === 'mouse') e.preventDefault(); }, onmousedown: (e) => e.preventDefault() }, TOOLS.map(([ic, label, fn]) => h('button', { key: ic, 'aria-label': label, title: label, onclick: () => (T ? fn() : null) }, ic === 'bold' ? h('b', { style: { font: '700 19px/1 var(--latin)' } }, 'B') : ic === 'list-ordered' ? h('b', { style: { font: '600 17px/1 var(--sans)' } }, '1.') : icon(ic)))),
        h('div', edit ? h('span', { style: { flex: 1 } }) : h('button.mc-aim', { class: t.none && !aim.ai && 'none', 'aria-label': '誰可以看：' + t.text, onclick: who }, icon(aim.see === 'private' ? 'lock' : aim.see === 'public' ? 'globe' : 'eye'), h('span', h('b', t.none && aim.see === 'friends' && circle?.friends.length ? '選擇好友' : aim.see === 'private' && aim.ai ? '僅 AI 角色' : t.text), (t.none || aim.ai && aim.see !== 'private') && h('small', t.none ? '還沒有人看得到' : '與 AI 角色')), icon('chevron-right', 16)),
          btn(busy ? Math.round(busy * 100) + '%' : edit ? '儲存' : '發布', send, { kind: 'main', class: 'mc-go', disabled: !!busy || lack() }))));
    }
    head2(); setTimeout(foot); D.circle((c) => { circle = c; if (v.alive) foot(); }).then((c) => { circle = c; if (v.alive) foot(); }, () => {});
    if (resumed) setTimeout(() => v.alive && stage.toast('已接續草稿', { action: { label: '清除', run: () => { vault.del('kv', slot); d = { title: '', text: '', cover: null, pics: {} }; v.redraw(); foot(); } } }), 400);
    v.on(() => { clearTimeout(st); clearTimeout(sh); });
  }, null, { replace: !!o.replace });
}
