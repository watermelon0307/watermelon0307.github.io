// 收一件：打名字、掃條碼，或讓它幫你查。封面會跟著你打的字先排好，有圖再換上去。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Icon, Input, Spinner, confirm, menu, pickFiles, toast, useFileDrop } from '../../core/ui.mjs';
import { openForm } from '../home/life/form.mjs';
import { savePhoto } from '../home/life/photo.mjs';
import { Cover } from './cover.mjs';
import { add, findSame, itemsOf, shelfOf, shelves } from './data.mjs';
import { PLATFORMS, STATES } from './kinds.mjs';
import { allow, allowed, askModel, canAsk, canLook, lookup, takeCover, whoGets } from './lookup.mjs';
import { ScoreInput, styleOf } from './score.mjs';

const isCode = (t) => /^97[89]\d{10}$|^\d{9}[\dXx]$/.test(String(t || '').replace(/[-\s]/g, ''));
/** 第一次上網查要先說清楚會送什麼出去 */
export async function askAllow(part) {
  if (allowed()) return true; const ok = await confirm({ title: '上網查作品資料？', text: `會把你打的名稱（或 ISBN）送到 ${whoGets(part).join('、')}，其他東西不會送。查到的封面會存在你的裝置裡。之後可以在「更多」關掉。`, ok: '好，幫我查', cancel: '不用，自己填', icon: 'globe' }); if (ok) allow(true); return ok;
}
export function coverMenu(anchor, x, onPhoto) {
  const put = async (files) => { if (!files?.length) return; try { onPhoto([await savePhoto(files[0], { max: 1200 })]); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const paste = async () => { try { for (const it of await navigator.clipboard.read()) { const t = it.types.find((k) => k.startsWith('image/')); if (t) return put([new File([await it.getType(t)], '封面', { type: t })]); } toast('剪貼簿裡沒有圖片'); } catch { toast('這個瀏覽器不能直接讀剪貼簿，用選圖片的方式放。'); } };
  menu(anchor, [{ label: '拍封面', icon: 'camera', run: async () => put(await pickFiles({ accept: 'image/*', capture: 'environment' })) }, { label: '選圖片', icon: 'image', run: async () => put(await pickFiles({ accept: 'image/*' })) }, ...(navigator.clipboard?.read ? [{ label: '貼上圖片', icon: 'clipboard-paste', run: paste }] : []), ...(x.photo?.length ? [{ label: '用排字的封面', icon: 'type', run: () => onPhoto([]) }] : [])]);
}
function Head({ d, set }) {
  const s = shelfOf(d.part), box = useRef(), [got, setGot] = useState(null), [busy, setBusy] = useState(''), stop = useRef(null), last = useRef(''), same = d.title.trim().length > 1 ? findSame(d.title, d.part) : null;
  const drop = async (files) => { const f = [...(files || [])].find((x) => x.type.startsWith('image/')); if (f) try { set({ photo: [await savePhoto(f, { max: 1200 })] }); } catch (e) { toast(e.message, { tone: 'bad' }); } }; useFileDrop(box, (x) => drop(x.files));
  useEffect(() => { const h = (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.some((x) => x.type.startsWith('image/'))) { e.preventDefault(); drop(f); } }; document.addEventListener('paste', h); return () => { document.removeEventListener('paste', h); stop.current?.abort(); }; }, []);
  const look = async (q, ask) => { if (!q.trim() || (ask && !(await askAllow(d.part)))) return; stop.current?.abort(); const c = stop.current = new AbortController(); last.current = q; setBusy('look'); try { const r = await lookup(d.part, q.trim(), c.signal); if (!c.signal.aborted) setGot(r); return r; } catch (e) { if (!c.signal.aborted) setGot({ list: [], tried: [e.message] }); } finally { if (stop.current === c) setBusy(''); } };
  // 同意過之後，停下來就自己查；換種類或改字都重來
  useEffect(() => { setGot(null); if (!allowed() || !canLook(d.part) || d.title.trim().length < 2 || d.title === last.current || d.from) return; const t = setTimeout(() => look(d.title), 700); return () => clearTimeout(t); }, [d.title, d.part]);
  const use = async (r) => { const { cover, also, ...more } = r; last.current = r.title; set({ ...more, from: got?.from || '' }); setGot(null); if (!cover) return; setBusy('cover'); try { const photo = await takeCover(cover); set({ photo }); } catch { toast('封面抓不到，可以自己拍或貼一張。'); } finally { setBusy(''); } };
  const scan = async () => { const { scanCode } = await import('../home/life/scan.mjs'), code = (await scanCode({ title: '掃書背的條碼', kind: 'item', manual: '輸入 ISBN' }))?.replace(/[-\s]/g, ''); if (!code) return; const own = itemsOf('book').find((b) => b.isbn === code); if (own) { toast(`已經收過「${own.title}」`, { action: { label: '打開', run: () => go(`#/collection/book/${own.id}`) } }); return; } if (!isCode(code)) { toast('這不是書的條碼'); return; } set({ part: 'book', isbn: code }); if (!canLook('book') || !(await askAllow('book'))) return; setBusy('look'); try { const r = await lookup('book', code); if (r.list[0]) { const { cover, also, ...m } = r.list[0]; last.current = m.title; set({ ...m, isbn: code, part: 'book', from: r.from }); if (cover) takeCover(cover).then((photo) => set({ photo }), () => {}); } else toast(`${r.tried[0] || '查不到這個條碼'}，先自己打名稱。`, { ms: 6000 }); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(''); } };
  const model = async () => { setBusy('ai'); try { const r = await askModel(s, d.title.trim()); if (r) { set(r); setGot(null); toast('補好了，看一下對不對'); } else toast('模型也不知道這一件'); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(''); } };
  return html`<div class="cl-new" ref=${box}><button type="button" class="cl-new-c" aria-label="換封面" onClick=${(e) => coverMenu(e.currentTarget, d, (photo) => set({ photo }))}><${Cover} x=${{ ...d, title: d.title || '名稱' }} shelf=${s} />${busy === 'cover' ? html`<i><${Spinner} /></i>` : html`<i><${Icon} n="camera" /></i>`}</button>
    <div><label class="cl-lb" for="cl-title">名稱</label><${Input} id="cl-title" auto value=${d.title} placeholder=${{ book: '書名，或直接打 ISBN', music: '專輯或歌名', playlist: '讀書用、下雨天、週末打掃', web: '標題', trpg: '模組或團名' }[d.part] || '片名、作品名'} onInput=${(title) => { set({ title, from: '' }); }} />
    <div class="cl-new-b">${d.part === 'book' && html`<${Btn} size="s" icon="scan-barcode" onClick=${scan}>掃條碼</${Btn}>`}${canLook(d.part) && html`<${Btn} size="s" icon="search" busy=${busy === 'look'} disabled=${!d.title.trim()} onClick=${() => look(d.title, true)}>幫我查</${Btn}>`}${got && !got.list.length && canAsk() && html`<${Btn} size="s" icon="sparkles" busy=${busy === 'ai'} onClick=${model}>問模型</${Btn}>`}</div>
    ${same && html`<p class="cl-same">已經收過了，現在是「${s.words[same.state]}」。<a href=${`#/collection/${same.part}/${same.id}`}>打開</a></p>`}</div>
    ${got && (got.list.length ? html`<div class="cl-got" role="list" aria-label=${`${got.from}找到的`}>${got.list.slice(0, 6).map((r, i) => html`<button type="button" key=${i} role="listitem" onClick=${() => use(r)}>${r.cover ? html`<img src=${r.cover} alt="" loading="lazy" referrerpolicy="no-referrer" onError=${(e) => { e.currentTarget.style.visibility = 'hidden'; }} />` : html`<span />`}<div><b>${r.title}</b><small>${[r.creator, r.year, r.also].filter(Boolean).join('・')}</small></div></button>`)}<p>資料來自 ${got.from}</p></div>` : html`<p class="cl-none">${got.tried[0] || '沒有找到'}，直接自己填就好。</p>`)}</div>`;
}
const wide = (d) => shelfOf(d.part);
/** 打開收藏的表單；回傳收好的那一件 */
export async function addSheet({ part, title = '', state = 'want', ...more } = {}) {
  const list = shelves(), first = part || settings.peek('collection.last', 'book'), start = list.some((s) => s.id === first) ? first : list[0]?.id || 'book', only = (...ids) => (d) => ids.includes(d.part), units = (d) => wide(d)?.unit;
  const x = await openForm({
    title: '收一件', icon: 'library-big', ok: '收進來', value: { part: start, title, state, tags: [], ...more }, fields: [
      { id: 'part', label: '種類', type: 'opts', cols: 4, options: list.map((s) => ({ v: s.id, label: s.name, icon: s.icon })) }, { id: 'title', label: '', type: 'node', render: (p) => html`<${Head} ...${p} />` },
      { id: 'state', label: '現在', type: 'opts', cols: 3, when: (d) => !wide(d).flat, options: (d) => STATES.slice(0, 3).map((v) => ({ v, label: wide(d).words[v] })) }, { id: 'songs', label: '歌（一行一首，也可以之後再加）', type: 'area', rows: 5, when: only('playlist'), placeholder: '晴天 - 周杰倫\n稻香' }, { id: 'url', label: '網址', type: 'text', when: only('web'), inputmode: 'url', placeholder: 'https://' },
      { id: 'at', label: '到哪了', type: 'number', half: true, when: (d) => units(d) && d.state === 'doing', unit: '' }, { id: 'total', label: '總共', type: 'number', half: true, when: (d) => units(d) && units(d) !== '小時' && d.state === 'doing', hint: (d) => units(d) }, { id: 'doneAt', label: '哪天', type: 'date', when: (d) => d.state === 'done', placeholder: '今天' },
      { id: 'score', label: '評分', type: 'node', when: (d) => d.state === 'done' && styleOf(wide(d)) !== 'none', render: ({ d, set }) => html`<${ScoreInput} value=${d.score} style=${styleOf(wide(d))} onChange=${(score) => set({ score })} />` },
      { id: 'platform', label: '平台', type: 'text', when: only('game'), list: PLATFORMS.map((p) => p[0]), placeholder: 'Switch、Steam', half: true }, { id: 'firstAir', label: '首播日', type: 'date', when: only('anime'), half: true, quick: false }, { id: 'airTime', label: '幾點更新', type: 'text', when: only('anime'), half: true, placeholder: '23:30、25:00' },
      ...list.filter((s) => !s.flat).map((s) => ({ id: 'creator', label: s.by, type: 'text', half: true, more: true, when: only(s.id) })), { id: 'year', label: '年份', type: 'number', half: true, more: true, when: (d) => !wide(d).flat }, { id: 'total', label: '總共', type: 'number', half: true, more: true, when: (d) => units(d) && units(d) !== '小時' && d.state !== 'doing', hint: (d) => units(d) }, { id: 'place', label: '放在哪裡', type: 'text', half: true, more: true, when: (d) => !wide(d).flat, placeholder: '書架、床頭' }, { id: 'review', label: '心得', type: 'area', more: true, when: (d) => !wide(d).flat }, { id: 'tags', label: '標籤', type: 'tags', more: true }
    ],
    save: async ({ part: p, from, title: t, songs, ...d }) => { const name = (t || '').trim(); if (!name) throw Object.assign(new Error('先寫名稱'), { field: 'title' }); settings.set('collection.last', p); if (d.url && !/^https?:\/\//i.test(d.url)) d.url = 'https://' + d.url; if (p === 'playlist') { const { makePlaylist, readSongs } = await import('./playlist.mjs'); return makePlaylist(name, readSongs(songs), { tags: d.tags, photo: d.photo }); } return add(p, { ...d, title: name, ...(d.state === 'done' && !d.doneAt && { doneAt: today() }) }); }
  });
  if (x?.id) toast(`「${x.title}」收好了`, { undo: true, action: { label: '打開', run: () => go(`#/collection/${x.part}/${x.id}`) } }); return x;
}
/** 修改一件的全部欄位 */
export function editSheet(x, save, remove) {
  const s = shelfOf(x.part); return openForm({ title: '修改', icon: s.icon, value: { ...x, tags: [...(x.tags || [])] }, remove, fields: [{ id: 'title', label: '名稱', type: 'text', required: '先寫名稱' }, { id: 'creator', label: s.by, type: 'text', half: true }, { id: 'year', label: '年份', type: 'number', half: true }, ...(s.unit && s.unit !== '小時' ? [{ id: 'total', label: `總共幾${s.unit}`, type: 'number', half: true }] : []), ...(s.id === 'game' ? [{ id: 'platform', label: '平台', type: 'text', half: true, list: PLATFORMS.map((p) => p[0]) }] : []), ...(s.id === 'book' ? [{ id: 'isbn', label: 'ISBN', type: 'text', half: true, inputmode: 'numeric' }] : []),
    ...(s.id === 'anime' ? [{ id: 'firstAir', label: '首播日', type: 'date', half: true, quick: false }, { id: 'airTime', label: '幾點更新', type: 'text', half: true, placeholder: '23:30、25:00' }, { id: 'airGap', label: '停播過幾週', type: 'number', half: true }] : []), { id: 'startedAt', label: '開始', type: 'date', half: true }, { id: 'doneAt', label: s.words.done, type: 'date', half: true }, { id: 'place', label: '放在哪裡', type: 'text', half: true, placeholder: '書架、床頭' }, { id: 'lentTo', label: '借給誰', type: 'text', half: true, change: (v, d) => ({ lentAt: v ? d.lentAt || today() : null }) }, { id: 'url', label: '網址', type: 'text', inputmode: 'url' }, { id: 'tags', label: '標籤', type: 'tags' }], save: ({ raw, id, links, order, createdAt, updatedAt, archived, icon, color, part, ...d }) => save(Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== x[k])))
  });
}

