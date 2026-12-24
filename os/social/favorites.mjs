// 收藏：從各個聊天室剪下來的。每一張都是自己的一份，離開聊天室、清空記錄都還在；別人撤回了，那一張就只剩日期。
//   openFavorites(stage, { room })          不給 room 就是全部
// 排成兩欄（平板三欄）的剪報：字、照片、檔案、連結各有各的紙，一眼就知道是什麼。
import { h, icon, iconBtn, btn, chips, field, input, area, finder, pic, name, tone, empty, waiting, broken, copy, time } from './kit.mjs';
import { rpc, cache } from './net.mjs';
import { save } from './media.mjs';
import { CARDS, linkCard } from '../link/cards.mjs';
import { bundleCard } from './bundle.mjs';
import { style, SORTS, prose, sticker, bytes, ext, host, link, hold, glow, favPic, messagePic, forwardFav, toMessage } from './chatkit.mjs';

const wide = () => document.documentElement.classList.contains('wos-wide');
const ratio = (f) => Math.max(.72, Math.min(1.7, (f.meta?.w || 4) / (f.meta?.h || 3)));
const isPic = (f) => f.kind === 'image' || (f.kind === 'asset' && f.sort === 'image');
/** 有留副本就用自己的那一份；太大沒留的，訊息還在就看訊息 */
const picture = (f) => (f.has ? favPic(f.id) : messagePic({ id: f.mid, kind: f.kind }));
const said = (f) => time.date(f.said);
/** 這一張大概多高：只用來決定放哪一欄，不用很準 */
const tall = (f) => (f.wiped ? 84 : isPic(f) ? 156 / ratio(f) + 62 : f.sort === 'file' || f.sort === 'video' ? 150 : f.sort === 'card' ? 140 : f.sort === 'link' ? 128 : 72 + Math.min(9, Math.ceil([...(f.body || '')].length / 9)) * 26);

export async function openFavorites(stage, { room } = {}) {
  await style(); const text = await prose(), store = cache('favs');
  return stage.push((v) => {
    let d = null, error = null, type = 'all', tagged = null, query = '', finding = false, turn = 0, timer = 0, busy = false, cols = 0;
    const opts = () => ({ type, query, ...(tagged && { tag: tagged }), ...(room && { room }) }), plain = () => type === 'all' && !query && !tagged && !room;
    const load = async (soft) => {
      const mine = ++turn; error = null; if (!soft && plain() && !d) { d = store.get(); if (d) v.redraw(); }
      try { const r = await rpc('favs', { p_opts: opts() }); if (mine !== turn || !v.alive) return; d = { ...r, total: r.n }; if (plain()) store.set({ ...r, total: r.n }); } catch (e) { if (mine !== turn || !v.alive) return; error = d ? null : e; if (d) stage.fail(e); }
      busy = false; v.redraw();
    };
    const next = async () => { if (busy || !d?.more) return; busy = true; const mine = turn; try { const r = await rpc('favs', { p_opts: opts(), p_before: d.favs.at(-1).at }); if (mine !== turn || !v.alive) return; d.favs = [...d.favs, ...r.favs]; d.more = r.more; v.redraw(); } catch (e) { stage.fail(e); } finally { if (mine === turn) busy = false; } };
    const pickType = (x) => { type = x; d = d && { ...d, favs: [], more: false, wait: true }; v.redraw.now(); load(); };
    const seek = (x) => { query = x.trim(); clearTimeout(timer); timer = setTimeout(() => load(), 260); v.redraw(); };

    // ---------- 一張剪報 ----------
    const drop = async (f) => {
      const i = d.favs.indexOf(f); if (i < 0) return; d.favs.splice(i, 1); d.total--; v.redraw();
      const back = () => { d.favs.splice(Math.min(i, d.favs.length), 0, f); d.total++; v.redraw(); };
      try { await rpc('fav_drop', { p_ids: [f.id] }); } catch (e) { back(); stage.fail(e); return; }
      stage.toast('刪掉了', { action: { label: '復原', run: async () => { try { await rpc('fav_drop', { p_ids: [f.id], p_back: true }); back(); } catch (e) { stage.fail(e); } } } });
    };
    const open = (f) => openClip(stage, f, { text, tags: d.tags || [], drop, changed: () => { for (const t of f.tags) if (!(d.tags ||= []).includes(t)) d.tags.push(t); v.redraw(); } });
    const inside = (f) => {
      const say = (t) => (query ? glow(t, query) : t);
      if (f.wiped) return h('p.none', '對方撤回了');
      if (isPic(f)) return pic(() => picture(f), { key: 'p', class: 'im', ratio: ratio(f) });
      if (f.kind === 'sticker') { const e = sticker(f.meta?.id); return e ? h('p.emo', e) : pic(() => picture(f), { key: 'p', class: 'im st', ratio: 1 }); }
      if (f.kind === 'asset') return [h('b.ex', ext(f.meta?.name)), h('span.nm.so-clip2', say(f.meta?.name || f.body)), h('small', bytes(f.meta?.size || f.size))];
      if (f.sort === 'link') return [h('b.ho.so-clip', host(f.body)), h('span.tx', say(text.plain(f.body.replace(link(f.body), '').trim() || link(f.body).replace(/^https?:\/\/(www\.)?/, ''), 90)))];
      if (f.kind === 'card') { const c = f.meta?.card || {}; return c.t === 'bundle' ? bundleCard(c) : [h('small.ty', CARDS[c.t]?.[0] || '卡片'), h('b.t', say((c.title || f.body).replace(/^\[[^\]]{1,8}\]\s*/, ''))), c.sub && h('small', c.sub)]; }
      return [f.kind === 'voice' && icon('mic', 16), h('p.tx', say(text.plain(f.body, 260)))];
    };
    /** 字的紙：一句話是便利貼（顏色跟著說的人），長的抄在橫線信紙上，中間的是裁下來的一條 */
    const paper = (f) => { const n = [...text.plain(f.body, 60)].length; return 'slip' + (n < 13 ? ' note ' + tone(f.by) : n < 40 ? '' : ' ruled'); };
    const kind = (f) => (f.wiped ? 'gone' : isPic(f) ? 'photo' : f.kind === 'sticker' ? 'stick' : f.kind === 'asset' ? 'file' : f.sort === 'link' ? 'web' : f.kind === 'card' ? (f.meta?.card?.t === 'bundle' ? 'card many' : 'card') : paper(f));
    const piece = (f) => h('div.pc', { key: f.id, class: kind(f), role: 'listitem', ...hold((el) => stage.menu(el, [!f.wiped && { icon: 'send', label: '傳給別人', run: () => forwardFav(stage, f.id).catch((e) => stage.fail(e)) }, f.live && { icon: 'arrow-up-right', label: '在聊天裡看', run: () => toMessage(f.room, f.mid) }, { icon: 'trash', label: '刪除', bad: true, run: () => drop(f) }])) },
      h('button.in', { 'aria-label': (f.by || '') + '：' + (f.wiped ? '已撤回' : isPic(f) ? '圖片' : f.body).slice(0, 60), onclick: () => (f.wiped ? stage.menu(v.el.querySelector('[data-fav="' + f.id + '"]'), [{ icon: 'trash', label: '刪除', bad: true, run: () => drop(f) }]) : open(f)) }, h('span.bd', { 'data-no-hans': '' }, inside(f)), h('small.by', { data: { fav: f.id } }, name(f.by, { class: 'so-clip' }), h('time', said(f)))));

    const board = () => {
      const n = wide() ? 3 : 2; if (n !== cols) { cols = n; for (const f of d.favs) f.c = null; }
      const box = Array.from({ length: n }, () => []), h_ = Array(n).fill(0);
      for (const f of d.favs) { if (f.c == null) f.c = h_.indexOf(Math.min(...h_)); box[f.c].push(piece(f)); h_[f.c] += tall(f) + 12; }
      return h('div.ch-clips', { key: 'clips', role: 'list', style: { '--n': n } }, box.map((x, i) => h('div', { key: i, role: 'presentation' }, x)));
    };
    const types = () => h('div.ch-types', { key: 'types', role: 'tablist', 'aria-label': '種類' }, [['all', '全部'], ...Object.entries(SORTS).map(([k, x]) => [k, x[0]])].map(([k, label]) => h('button', { key: k, role: 'tab', 'aria-selected': k === type, onclick: (e) => { if (k === type) return; e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); pickType(k); } }, label)));

    v.title('收藏');
    const tools = () => v.right(d && (d.total > 0 || !plain()) && iconBtn(finding ? 'x' : 'search', finding ? '收起搜尋' : '搜尋收藏', () => { finding = !finding; if (!finding && query) seek(''); v.redraw.now(); if (finding) v.inner.querySelector('.so-find input')?.focus(); }));
    v.draw(() => {
      tools();
      if (error) return broken(error, load); if (!d) return waiting();
      const none = !d.total && plain();
      if (none) return empty({ icon: 'star', title: '還沒有收藏', text: '長按訊息選「收藏」，離開聊天室也還在。' });
      return [finding && finder({ value: query, placeholder: '找收藏裡的字', oninput: seek }), types(),
        d.tags?.length > 0 && h('div.ch-tags', { key: 'tags' }, d.tags.slice(0, 20).map((t) => h('button', { key: t, 'aria-pressed': t === tagged, onclick: () => { tagged = tagged === t ? null : t; v.redraw.now(); load(); } }, '#', name(t)))),
        d.favs.length ? board() : d.wait ? null : empty({ small: true, title: query ? '沒有找到「' + query + '」' : '這裡還是空的', text: query ? '換個說法，或少打幾個字。' : '' }),
        d.size > 38e6 && h('p.so-note', { key: 'size' }, '用了 ' + bytes(d.size) + '，上限 50 MB')];
    });
    const near = () => { if (d?.more && v.body.scrollHeight - v.body.scrollTop - v.body.clientHeight < 900) next(); }, turnCols = () => { if (d && (wide() ? 3 : 2) !== cols) v.redraw(); };
    v.body.addEventListener('scroll', near, { passive: true }); addEventListener('resize', turnCols); v.on(() => { removeEventListener('resize', turnCols); clearTimeout(timer); });
    v.onShow(() => load(true)); load();
  });
}

// ---------- 打開一張 ----------
function openClip(stage, f, { text, tags, drop, changed }) {
  return stage.push((v) => {
    let note = f.note || '', timer = 0;
    const set = async (o) => { Object.assign(f, await rpc('fav_set', { p_id: f.id, p_tags: o.tags ?? null, p_note: o.note ?? null })); changed(); if (v.alive) v.redraw(); };
    const keep = () => { clearTimeout(timer); timer = 0; if (note !== (f.note || '')) set({ note }).catch((e) => stage.fail(e)); };
    const retag = async () => {
      let mine = [...f.tags], word = ''; const all = [...new Set([...tags, ...f.tags])];
      const add = () => { const t = word.replace(/\s+/g, ' ').trim().slice(0, 12); if (!t) return; if (!all.includes(t)) all.push(t); if (!mine.includes(t) && mine.length < 8) mine.push(t); word = ''; const el = s.body.querySelector('input'); el.value = ''; s.redraw(); };
      const s = stage.sheet({ title: '標籤', body: () => [all.length > 0 && chips(all.map((t) => [t, name(t)]), mine, (x) => { mine = x; s.redraw(); }, { multi: true, max: 8, key: 'all', label: '標籤' }), h('div.ch-newtag', { key: 'new' }, input({ value: word, max: 12, placeholder: '新的標籤', label: '新的標籤', oninput: (x) => { word = x; }, onenter: add }), btn('加上', add, { kind: 'soft' }))],
        foot: [btn('好了', stage.run(async () => { add(); await set({ tags: mine }); s.close(); }), { kind: 'main' })] });
    };
    const file = async () => { const r = await rpc('fav_file', { p_id: f.id }); await save(r.data, r.name || f.meta?.name || '收藏'); };
    const body = () => {
      if (isPic(f)) return pic(() => picture(f), { key: 'p', class: 'ph', ratio: (f.meta?.w || 4) / (f.meta?.h || 3), onclick: () => stage.viewer([{ src: () => picture(f) }]), alt: '看圖片' });
      if (f.kind === 'sticker') { const e = sticker(f.meta?.id); return e ? h('p.emo', e) : pic(() => picture(f), { key: 'p', class: 'st', ratio: 1 }); }
      if (f.kind === 'asset') return h('div.fi', h('b.ex', ext(f.meta?.name)), h('span', { 'data-no-hans': '' }, f.meta?.name || f.body), h('small', bytes(f.meta?.size || f.size)));
      if (f.kind === 'card') { const c = f.meta?.card || {}; return c.t === 'bundle' ? h('button.ch-inset', { onclick: () => import('./go.mjs').then((m) => m.go(stage, 'bundle', { id: c.id })) }, bundleCard(c)) : CARDS[c.t] ? linkCard(c, stage) : h('p.ch-p', f.body); }
      return h('div.say', { 'data-no-hans': '', class: [...f.body].length < 40 && 'lg' }, text.say(f.body, { act: f.kind === 'bot' }));
    };
    v.title('收藏');
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [
      f.live && { icon: 'arrow-up-right', label: '在聊天裡看', run: () => toMessage(f.room, f.mid) },
      ['text', 'bot', 'voice'].includes(f.kind) && { icon: 'copy', label: '複製', run: async () => stage.toast((await copy(f.body)) ? '複製好了' : '這個瀏覽器不讓複製') },
      f.has && f.kind !== 'sticker' && { icon: 'download', label: '存到這台裝置', run: () => file().catch((x) => stage.fail(x)) },
      { icon: 'trash', label: '刪除', bad: true, run: () => { v.close(); drop(f); } }])));
    v.draw(() => h('article.ch-clip', { key: 'c' }, body(),
      h('p.by', name(f.by), h('time', time.date(f.said) + ' ' + time.clock(f.said)), h('span', '在「', name(f.place), '」')),
      h('div.tg', { key: 'tg' }, f.tags.map((t) => h('span', { key: t }, '#', name(t))), h('button', { key: '+', onclick: retag }, icon(f.tags.length ? 'edit' : 'tag', 15), f.tags.length ? '改標籤' : '加標籤')),
      field('備註', area({ value: note, max: 200, rows: 1, tall: 200, placeholder: '為什麼留下它', label: '備註', oninput: (x) => { note = x; clearTimeout(timer); timer = setTimeout(keep, 900); }, onblur: keep }), { key: 'note' })));
    v.foot(btn('傳給別人', stage.run(() => forwardFav(stage, f.id)), { kind: 'main', icon: 'send' }));
    v.on(() => keep());
  });
}
