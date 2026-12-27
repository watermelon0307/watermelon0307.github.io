import { html, useState, useEffect } from '../../core/lib.mjs';
import { Area, Btn, Field, Icon, Img, Input, Select, confirm, sheet, toast, pickFiles } from '../../core/ui.mjs';
import { shrink } from '../../core/image.mjs';
import { blobs } from '../../core/blobs.mjs';
import { media, states, typeOf } from './model.mjs';
import { removeWork, saveWork } from './data.mjs';

export function editWork(old, defaults = {}) {
  return sheet(({ close }) => html`<${Editor} old=${old} defaults=${defaults} close=${close} />`,
    { title: old ? '編輯作品' : '新增作品', icon: 'books', size: 'm' });
}

function Editor({ old, defaults, close }) {
  const [v, set] = useState(() => ({
    media: 'book', status: 'plan', ...defaults, ...old?.props, title: old?.title || '',
    cover: old?.cover, tags: old?.tags.join('、') || ''
  }));
  const [error, warn] = useState(''), [busy, wait] = useState(false);
  const [picture, setPicture] = useState(null);
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url); }, [picture]);
  const change = patch => { set(cur => ({ ...cur, ...patch })); warn(''); };
  const type = typeOf(v.media), game = v.media === 'game';
  const total = game ? 100 : Number(v.total || 0);
  const statusChange = status => change({ status, ...(status === 'plan' || (v.status === 'done' && status !== 'done' && total) ? { progress: 0 } :
    status === 'done' && total ? { progress: total } : {}) });
  function count(key, value) {
    const progress = +(key === 'progress' ? value : v.progress || 0), max = key === 'total' ? +value : total;
    let status = v.status;
    if (max && progress === max) status = 'done';
    else if (status === 'done' || (progress && status === 'plan')) status = 'active';
    change({ [key]: value, status });
  }
  async function choose() {
    const [file] = await pickFiles({ accept: 'image/*' });
    if (!file) return;
    wait(true);
    try {
      const { blob } = await shrink(file, 1000);
      setPicture({ blob, url: URL.createObjectURL(blob), name: file.name });
      warn('');
    }
    catch (e) { warn(e.message); }
    finally { wait(false); }
  }
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    try {
      // 取消表單時不留下未使用的封面。
      wait(true);
      const cover = picture ? await blobs.put(picture.blob, { name: picture.name }) : v.cover;
      const o = saveWork(old?.id, { ...v, cover, tags: v.tags.split(/[、,，]/) }, old?.version);
      close(o);
      toast(old ? '已更新作品' : '已加入收藏館', { undo: true });
    } catch (e) { warn(e.message); wait(false); }
  }
  async function drop() {
    if (await confirm({ title: '移除作品？', text: old.title, danger: true, ok: '移到垃圾桶' })) {
      try { removeWork(old.id, old.version); close(); toast('已移到垃圾桶', { undo: true }); }
      catch (e) { warn(e.message); }
    }
  }
  return html`<form class="cl-edit" onSubmit=${save}>
    <div class="cl-head">
      <button type="button" class=${'cl-cover t-' + type.tone} onClick=${choose} disabled=${busy} aria-label="選擇封面">
        ${(picture || v.cover) ? html`<${Img} id=${picture?.url || v.cover} />` : html`<${Icon} n="image" size=${22} /><small>加封面</small>`}
      </button>
      <div class="cl-col">
        <${Field} label="作品名稱"><${Input} auto required value=${v.title} onInput=${title => change({ title })} /></${Field}>
        <${Input} placeholder="創作者" aria-label="創作者" value=${v.creator} onInput=${creator => change({ creator })} />
      </div>
    </div>
    ${(picture || v.cover) && html`<${Btn} size="s" kind="plain" onClick=${() => { setPicture(null); change({ cover: null }); }}>移除封面</${Btn}>`}
    <div class="cl-pair">
      <${Field} label="作品類型"><${Select} label="作品類型" value=${v.media} options=${media}
        onChange=${media => { if (media !== v.media) change({ media, ...(typeOf(media).unit !== type.unit ? { total: '', progress: '' } : {}) }); }} /></${Field}>
      <${Field} label="狀態"><${Select} label="狀態" value=${v.status} options=${states} onChange=${statusChange} /></${Field}>
    </div>
    <div class="cl-pair">
      <${Field} label="目前進度"><${Input} type="number" inputMode="numeric" min="0" max=${total || 9999999}
        value=${v.progress ?? ''} placeholder="0" end=${html`<small>${type.unit}</small>`} onInput=${s => count('progress', s)} /></${Field}>
      <${Field} label="總數"><${Input} type="number" inputMode="numeric" min="0" max="9999999" disabled=${game}
        value=${total || ''} placeholder="可留空" end=${html`<small>${type.unit}</small>`} onInput=${s => count('total', s)} /></${Field}>
    </div>
    <div class="cl-stars" role="group" aria-label="評分">
      ${[1,2,3,4,5].map(n => html`<button type="button" key=${n} aria-label=${n + ' 星'} aria-pressed=${n === v.rating}
        onClick=${() => change({ rating: n === v.rating ? 0 : n })}><${Icon} n="star" size=${22} fill=${n <= v.rating} /></button>`)}
      <button type="button" aria-pressed=${!!v.favorite} aria-label="最愛" onClick=${() => change({ favorite: !v.favorite })}>
        <${Icon} n="heart" size=${22} fill=${v.favorite} /></button>
    </div>
    <${Field} label="標籤"><${Input} value=${v.tags} placeholder="用逗號分隔" onInput=${tags => change({ tags })} /></${Field}>
    <${Field} label="心得"><${Area} value=${v.review} rows=${3} onInput=${review => change({ review })} /></${Field}>
    ${error && html`<p role="alert">${error}</p>`}
    <footer>${old && html`<${Btn} icon="trash-2" kind="plain" onClick=${drop}>移除</${Btn}>`}
      <${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" type="submit" busy=${busy}>儲存</${Btn}></footer>
  </form>`;
}
