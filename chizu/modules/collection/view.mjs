import { html, rawHtml, useState, useEffect } from '../../core/lib.mjs';
import { keep, unit } from '../../core/lang.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Chip, Empty, Icon, IconBtn, Img, Progress, Search, Select, toast, useMore } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { typeOf, media, states, stateOf, selectWorks } from './model.mjs';
import { saveWork, works } from './data.mjs';
import { editWork } from './form.mjs';

function Work({ o }) {
  const p = o.props, type = typeOf(p.media), done = p.status === 'done';
  function update(patch) {
    try {
      const saved = saveWork(o.id, patch, o.version);
      toast(saved.props.status === 'done' && !done ? '已完成作品' : '已更新作品', { undo: true });
    } catch (e) { toast(e.message, { tone: 'bad' }); }
  }
  const step = p.status === 'paused' ? '繼續' : p.status === 'plan' ? '開始' : null;
  return html`<article class=${'cl-work t-' + type.tone} aria-label=${keep(o.title)}>
    <button type="button" class="cl-open" onClick=${() => editWork(o)}>
      <span class="cl-cover">${o.cover ? html`<${Img} id=${o.cover} />` : html`<${Icon} n=${type.icon} size=${28} />`}</span>
      <span class="cl-info">
        <small><span>${type.label}</span> · <span>${stateOf(p.status).label}</span>
          ${p.rating > 0 && html`<span class="cl-rating"><${Icon} n="star" fill size=${14} />${p.rating}</span>`}</small>
        ${rawHtml`<strong>${o.title}</strong>`}
        ${p.creator && rawHtml`<span>${p.creator}</span>`}
        ${o.tags.length > 0 && rawHtml`<span>${o.tags.map(t => '#' + t).join(' ')}</span>`}
      </span>
    </button>
    <${IconBtn} class="cl-fav" n="heart" label="最愛" on=${!!p.favorite} onClick=${() => update({ favorite: !p.favorite })} />
    ${p.review && rawHtml`<p>${p.review}</p>`}
    <footer>
      <div class="cl-meter">
        ${done && p.finished ? html`<span><${Icon} n="circle-check" size=${16} />${p.finished}</span>` :
          html`<span>${p.progress || 0}${p.total ? ' / ' + p.total : ''} <span>${unit(p.total || p.progress || 0, type.unit)}</span></span>`}
        ${!!p.total && html`<${Progress} tone=${type.tone} value=${p.progress} max=${p.total} label="目前進度" />`}
      </div>
      ${done ? html`<${Btn} size="s" icon="pencil" onClick=${() => editWork(o)}>${p.review ? '編輯' : '寫心得'}</${Btn}>` :
        html`${step ? html`<${Btn} size="s" icon="circle-play" onClick=${() => update({ status: 'active' })}>${step}</${Btn}>` :
          html`<${Btn} size="s" onClick=${() => update({ progress: (p.progress || 0) + 1 })}>+1 <span>${unit(1, type.unit)}</span></${Btn}>`}
          <${IconBtn} n="circle-check" label="標為完成" onClick=${() => update({ status: 'done' })} />`}
    </footer>
  </article>`;
}

const sorts = [{ v: 'recent', label: '最近修改' }, { v: 'rating', label: '評分最高' }, { v: 'title', label: '作品名稱' }];
const allMedia = [{ v: '', label: '全部類型' }, ...media];
const initial = { query: '', status: '', media: '', favorite: false };

export default function Collection({ path, query }) {
  const pane = usePane(), all = works(), [f, set] = useState(initial);
  const sort = settings.get('collection.sort', 'recent'), list = settings.get('collection.list', false);
  const filtered = selectWorks(all, { query: f.query, media: f.media, favorite: f.favorite || undefined, sort });
  const results = f.status ? filtered.filter(o => o.props.status === f.status) : filtered;
  const [limit, mark] = useMore(results.length, 36);
  const filter = patch => set(prev => ({ ...prev, ...patch }));
  usePlace({ title: '收藏館', ids: results.slice(0, 8).map(o => o.id) });
  useEffect(() => {
    if (!path[0] && query.new == null) return;
    const old = all.find(o => o.id === path[0]);
    pane.go('#/collection', { replace: true });
    if (path[0] && !old) toast('找不到這部作品，請回收藏館確認', { tone: 'bad' });
    else editWork(old);
  }, [path[0], query.new]);
  const add = async () => {
    const saved = await editWork(null, { media: f.media || 'book', status: f.status || 'plan', favorite: f.favorite }).done;
    if (saved?.id && !selectWorks([saved], { ...f, favorite: f.favorite || undefined }).length) set(initial);
  };
  const action = html`<${Btn} kind="primary" icon="plus" onClick=${add}>新增作品</${Btn}>`;
  return html`<${Page} title="收藏館" class="cl-page" actions=${all.length ? html`<${Btn} kind="primary" icon="plus" aria-label="新增作品" onClick=${add}>新增</${Btn}>` : null}>
    ${!all.length ? html`<${Empty} icon="books" title="收藏第一部作品" text="從想讀的書、正在追的影集，或剛看完的電影開始。" action=${action} />` :
    html`<div class="cl-bar">
      <${Search} placeholder="搜尋作品、創作者、標籤或心得" value=${f.query} onInput=${query => filter({ query })} />
      <${Select} label="作品類型" value=${f.media} options=${allMedia} onChange=${media => filter({ media })} />
      <${Select} label="排序" value=${sort} options=${sorts} onChange=${s => settings.set('collection.sort', s)} />
      <${IconBtn} n=${list ? 'layout-grid' : 'layout-list'} label=${list ? '卡片檢視' : '清單檢視'} onClick=${() => settings.set('collection.list', !list)} />
    </div>
    <div class="cl-filters">
      ${[{ v: '', label: '全部' }, ...states].map(s => html`<${Chip} key=${s.v} on=${s.v === f.status} onClick=${() => filter({ status: s.v })}>
        <span>${s.label}</span> <b>${s.v ? filtered.filter(o => o.props.status === s.v).length : filtered.length}</b></${Chip}>`)}
      <${Chip} icon="heart" on=${f.favorite} onClick=${() => filter({ favorite: !f.favorite })}>最愛</${Chip}>
    </div>
    ${results.length ? html`<div class=${'cl-grid' + (list ? ' is-list' : '')}>${results.slice(0, limit).map(o => html`<${Work} key=${o.id} o=${o} />`)}</div>` :
      html`<${Empty} icon="magnifying-glass" title="沒有符合的作品" action=${html`<${Btn} onClick=${() => set(initial)}>清除篩選</${Btn}>`} />`}
    ${mark}`}
  </${Page}>`;
}
