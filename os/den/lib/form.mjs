// 記一部新的、改一部的資料，和挑封面。新的先問三件事（名字、分類、看到哪），其他收在「多寫一點」裡。
import { h, btn, field, input, chips, select, switchRow, list } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { pick, putMedia } from '../../social/media.mjs';
import { crop } from '../../social/crop.mjs';
import { go } from '../../social/go.mjs';
import { get, add, change, find, all } from './store.mjs';
import { tagCounts } from './query.mjs';
import { KINDS, UNITS, unitOf, unitName, countable, num, statusText, today, verb } from './base.mjs';
import { cover, look, ratio, artOf, STYLES, TONES, pens } from './cover.mjs';
import { stateBar } from './bits.mjs';

/* ---------- 封面：照片，或換一種排法、換一個顏色 ---------- */
/** 回傳 { cover, art }，取消是 null */
export async function pickCover(stage, w) {
  let { style, tone } = look(w), auto = !w.art, photo = w.cover || null, busy = false; const plain = { ...w, cover: null };
  const dot = (i) => h('button', { key: i, role: 'radio', 'aria-checked': !photo && tone === i, 'aria-label': '第 ' + (i + 1) + ' 種顏色', style: { '--a': pens.INKS[i][0], '--b': pens.INKS[i][1], '--c': pens.INKS[i][2] }, onclick: () => { tone = i; auto = false; photo = null; s.redraw(); } }, h('i'));
  const s = stage.sheet({ title: '封面', full: true, body: () => [
    h('div.dl-cvnow', { key: 'now', class: busy && 'busy' }, cover({ ...plain, cover: photo, art: auto ? 0 : artOf(style, tone) }, { size: 132 }), photo ? btn('不用照片', () => { photo = null; s.redraw(); }, { small: true }) : !auto ? btn('回到原本的', () => { auto = true; ({ style, tone } = look({ ...plain, art: 0 })); s.redraw(); }, { small: true }) : null),
    h('div.dl-inks', { key: 'inks', role: 'radiogroup', 'aria-label': '顏色' }, Array.from({ length: TONES }, (_, i) => dot(i))),
    h('div.dl-styles', { key: 'styles', role: 'radiogroup', 'aria-label': '排法' }, STYLES.map((_, i) => h('button', { key: i, role: 'radio', 'aria-checked': !photo && style === i, 'aria-label': '第 ' + (i + 1) + ' 種排法', onclick: () => { style = i; auto = false; photo = null; s.redraw(); } }, cover({ ...plain, art: artOf(i, tone) }))))
  ], foot: () => [btn('用照片', stage.run(async () => { const [f] = await pick(); if (!f) return; const data = await crop(stage, f, { title: '封面', ratio: ratio(w.kind), round: false, side: 900 }); if (!data) return; busy = true; s.redraw(); try { photo = await putMedia(data, { name: 'cover.jpg' }); } finally { busy = false; s.redraw(); } }), { icon: 'image' }), btn('使用', () => s.close({ cover: photo, art: auto ? 0 : artOf(style, tone) }), { kind: 'main' })] });
  const r = await s.done; return r && typeof r === 'object' ? r : null;
}
/** 打標籤：打完按換行就多一個，也可以點以前用過的 */
export function tagBox(value, onchange, { label = '標籤', max = 12, known = [] } = {}) {
  const put = (t) => { const x = t.replace(/^[#＃\s]+/, '').trim().slice(0, 16); if (x && !value.includes(x) && value.length < max) onchange([...value, x]); }, rest = known.filter((t) => !value.includes(t)).slice(0, 10);
  return h('div.dl-tags', { key: 'tags' }, h('div.dl-tags-in', value.map((t) => h('button.so-tag', { key: t, 'aria-label': '拿掉 ' + t, onclick: () => onchange(value.filter((x) => x !== t)) }, t, h('i', '×'))),
    h('input', { key: 'in', placeholder: value.length ? '' : '例如 治癒、群像', maxlength: 16, 'aria-label': label, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.isComposing) return; if (e.key === 'Enter' || e.key === ',' || e.key === '、' || (e.key === ' ' && e.currentTarget.value.trim())) { e.preventDefault(); put(e.currentTarget.value); e.currentTarget.value = ''; } else if (e.key === 'Backspace' && !e.currentTarget.value && value.length) onchange(value.slice(0, -1)); }, onblur: (e) => { if (e.currentTarget.value.trim()) { put(e.currentTarget.value); e.currentTarget.value = ''; } } })),
  rest.length ? h('div.so-chips.line', { key: 'known' }, rest.map((t) => h('button.so-chip', { key: t, onclick: () => put(t) }, t))) : null);
}

/* ---------- 表單 ---------- */
const DRAFT = 'draft:work', num1 = (v) => Math.max(0, Math.min(99999, Math.round((parseFloat(v) || 0) * 10) / 10)), nil = (x) => (!x || (Array.isArray(x) && !x.length) ? null : x);
/** { id } 改一部；不給就是新的，可以先帶 title、kind、state…。關掉時 v.done 給作品編號 */
export function openForm(stage, { id, seed } = {}) {
  const old = id ? get(id) : null; if (id && !old) { stage.toast('找不到這部作品'); return null; }
  return stage.push((v) => {
    const kept = old ? null : prefs.peek(DRAFT), last = prefs.peek('library.kind', 'anime'), start = old ? { ...old } : { title: '', kind: last, state: 'doing', ...(seed || kept || {}) };
    const w = { alt: '', creator: '', year: '', tags: [], link: '', say: '', private: false, progress: 0, total: '', unit: unitOf(start.kind), unit_name: '', art: 0, cover: null, ...start }; let more = !!old, dirty = !!seed && !old, err = '', saved = false; w.progress = num(w.progress); w.total = w.total ? num(w.total) : '';
    const touch = (k, x) => { w[k] = x; dirty = true; if (k === 'title') err = ''; if (!old) prefs.set(DRAFT, w.title ? { title: w.title, kind: w.kind, state: w.state, progress: num1(w.progress), total: num1(w.total) || '', unit: w.unit, unit_name: w.unit_name, alt: w.alt, creator: w.creator, year: w.year, tags: w.tags, link: w.link, private: w.private, cover: w.cover, art: w.art } : null, 900); };
    const draw = () => v.redraw(), known = tagCounts(all()).map(([t]) => t).slice(0, 40);
    const twin = () => (w.title.trim() && !old ? find({ title: w.title, alt: w.alt })[0] : null);
    const save = () => {
      const title = w.title.replace(/\s+/g, ' ').trim(); if (!title) { err = '先寫作品的名字'; v.redraw.now(); v.inner.querySelector('.dl-name')?.focus(); return; }
      const total = num1(w.total), progress = total ? Math.min(total, num1(w.progress)) : num1(w.progress), y = parseInt(w.year, 10), can = countable({ ...w, progress, total });
      const next = { title, alt: w.alt.trim() || null, kind: w.kind, year: y >= 1800 && y <= 2200 ? y : null, creator: w.creator.trim() || null, state: w.state, progress: can ? progress : 0, total: can && total ? total : null, unit: w.unit, unit_name: w.unit === 'custom' ? w.unit_name.trim() || null : null, tags: w.tags.length ? w.tags : null, link: w.link.trim() || null, cover: w.cover || null, art: w.art || null, private: !!w.private };
      if (next.link && !/^https?:\/\/\S{4,}$/i.test(next.link)) { next.link = /^[\w-]+(\.[\w-]+)+\S*$/.test(next.link) ? 'https://' + next.link : null; }
      saved = true; prefs.set('library.kind', w.kind);
      if (old) { const diff = {}; for (const k in next) if (JSON.stringify(nil(next[k])) !== JSON.stringify(nil(old[k]))) diff[k] = next[k]; if (Object.keys(diff).length) change(old.id, diff, 0); v.close(old.id); return; }
      if (next.state === 'done' && next.total && !next.progress) next.progress = next.total; if (next.state === 'doing') next.started = today(); for (const k in next) if (next[k] == null || next[k] === false) delete next[k];
      const got = add(next); prefs.set(DRAFT, null); v.close(got.id);
    };
    v.title(old ? '改資料' : '記一部'); v.guard(async () => saved || !dirty || !old || stage.confirm({ title: '不存就離開？', text: '剛剛改的不會留下。', ok: '離開', danger: true }));
    v.draw(() => { const same = twin(), can = countable({ ...w, progress: num1(w.progress), total: num1(w.total) });
      return h('div.dl-form', { key: 'form' },
        h('button.dl-form-cv', { key: 'cv', 'aria-label': '換封面', onclick: stage.run(async () => { const r = await pickCover(stage, { ...w, title: w.title || '未命名' }); if (r) { w.cover = r.cover; touch('art', r.art); draw(); } }) }, cover({ ...w, title: w.title || '未命名' }), h('span', '換封面')),
        h('div.dl-form-x', { key: 'x' },
          h('div.dl-name-w', { key: 'name' }, h('textarea.dl-name', { value: w.title, rows: 1, maxlength: 120, placeholder: '作品的名字', 'aria-label': '作品的名字', 'aria-invalid': !!err, enterkeyhint: 'done', ref: (el) => requestAnimationFrame(() => { if (el.isConnected) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }, oninput: (e) => { const t = e.currentTarget; touch('title', t.value.replace(/\n/g, ' ')); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; draw(); } }), err && h('p.err', { role: 'alert' }, err)),
          same && h('button.dl-twin', { key: 'twin', onclick: () => { saved = true; v.close(null); go(stage, 'work', { id: same.id }); } }, cover(same, { size: 30 }), h('span', '坑單裡有《' + same.title + '》了', h('small', statusText(same))))),
        h('div.dl-form-m', { key: 'm' },
          chips(KINDS, w.kind, (k) => { const was = unitOf(w.kind); touch('kind', k); if (w.unit === was && !num1(w.progress)) w.unit = unitOf(k); draw(); }, { label: '分類', key: 'kind' }),
          !old && h('div', { key: 'state' }, stateBar(w.state, w.kind, (s) => { touch('state', s); draw(); })),
          can && (w.state !== 'want' || num1(w.total) || old) ? h('div.dl-say', { key: 'p' }, h('label', h('span', ['hour', 'custom'].includes(w.unit) ? '已經' : { 看: '看到第', 玩: '玩到第', 聽: '聽到第' }[verb(w.kind)]), input({ type: 'text', mode: 'decimal', max: 7, value: w.progress === '0' ? '' : w.progress, placeholder: '0', label: '進度', oninput: (t) => touch('progress', t) }), h('span', unitName(w))), h('label', h('span', '總共'), input({ type: 'text', mode: 'decimal', max: 7, value: w.total, placeholder: '不知道', label: '總數', oninput: (t) => touch('total', t) }), select(UNITS, w.unit, (u) => { touch('unit', u); draw(); }, { label: '單位' })), w.unit === 'custom' && h('label', { key: 'un' }, h('span', '單位叫'), input({ value: w.unit_name, max: 6, placeholder: '關', label: '自訂單位', oninput: (t) => touch('unit_name', t), onchange: draw }))) : null,
          !more ? h('div', { key: 'more', style: { textAlign: 'center' } }, btn('多寫一點', () => { more = true; draw(); }, { kind: 'text', icon: 'chevron-down' })) : h('div', { key: 'all' },
            field('別的名字', input({ value: w.alt, max: 240, placeholder: '原文、英文、簡稱', oninput: (t) => touch('alt', t) }), { key: 'alt' }),
            h('div.dl-two', { key: 'two' }, field('作者或製作', input({ value: w.creator, max: 80, oninput: (t) => touch('creator', t) })), field('年份', input({ type: 'text', mode: 'numeric', value: w.year || '', max: 4, placeholder: '2024', oninput: (t) => touch('year', t.replace(/\D/g, '')) }))),
            h('div.so-fld', { key: 'tags' }, h('p.lb', '標籤'), tagBox(w.tags, (t) => { touch('tags', t); draw(); }, { known })),
            field('連結', input({ type: 'url', mode: 'url', value: w.link, max: 300, placeholder: '介紹頁、在哪裡看', raw: true, oninput: (t) => touch('link', t) }), { key: 'link' }),
            h('div', { key: 'priv', style: { marginTop: '22px' } }, list(switchRow({ icon: 'lock', tone: 't7', title: '只有自己看得到', sub: '不出現在主頁、清單和共同的坑', on: !!w.private, onchange: (x) => touch('private', x) }))))));
    });
    v.foot(btn(old ? '儲存' : '放進坑單', save, { kind: 'main' })); if (!old && !w.title) setTimeout(() => v.alive && v.inner.querySelector('.dl-name')?.focus(), 340);
  });
}
