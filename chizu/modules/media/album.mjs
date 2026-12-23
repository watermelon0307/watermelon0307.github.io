// 一張專輯、一個節目：按了就播，一首接一首。
import { html } from '../../core/lib.mjs';
import { Btn, Empty, Icon, IconBtn, Page, cx, menu, objectMenu, usePress } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { aboutGroup, groupOf, playIt } from './albums.mjs';
import { seen } from './data.mjs';
import { nowId, voice } from './deck.mjs';
import { clock, spanText } from './logic.mjs';
import { linkSheet } from './add.mjs';
import { Cover } from './player.mjs';

export default function Album({ query }) {
  const pane = usePane(),
    list = groupOf(query.k);
  if (!list.length)
    return html`<${Page} title="影音" back><${Empty} icon="library" title="這裡沒有東西了" text="裡面的聲音可能都刪掉了。" action=${html`<${Btn} onClick=${() => pane.go('#/media')}>回影音庫</${Btn}>`} /></${Page}>`;
  const g = aboutGroup(query.k, list),
    rows = g.show ? [...list].reverse() : list,
    first = start(g, rows),
    long = list.reduce((n, o) => n + (o.duration || 0), 0),
    mine = rows.some((o) => o.id === nowId.value) && voice().playing.value;
  return html`<${Page} title=${g.title} back class="mda-album"><div class="mda-album-top"><${Cover} o=${g.face} ratio=${1} /><div><p>${[g.by, `${list.length} ${g.unit}`, long && spanText(long)].filter(Boolean).join('・')}</p><div class="mda-album-act"><${Btn} kind="primary" icon=${mine ? 'pause' : 'play'} onClick=${() => (mine ? voice().pause() : playIt(first.o, { fresh: first.fresh }))}>${mine ? '暫停' : first.label}</${Btn}>${g.show && html`<${Btn} icon="refresh-cw" onClick=${() => linkSheet(g.feed)}>找新的一集</${Btn}>`}</div></div></div>
    <ol>${rows.map((o, i) => html`<${Song} key=${o.id} o=${o} n=${g.show ? 0 : o.track || i + 1} by=${!g.show && o.author !== g.by ? o.author : ''} show=${g.show} />`)}</ol></${Page}>`;
}
/** 主要按鈕要播哪一個：正停在一半的 → 還沒聽的最新一集 → 第一首 */
function start(g, rows) {
  const now = rows.find((o) => o.id === nowId.value);
  if (now) return { o: now, label: '接著播' };
  if (!g.show) return { o: rows[0], label: '從頭播', fresh: true };
  const half = rows.filter((o) => o.position > 4 && seen(o) < 1).sort((a, b) => (b.watchedAt || '').localeCompare(a.watchedAt || ''))[0];
  return half ? { o: half, label: '接著聽' } : { o: rows.find((o) => seen(o) < 1) || rows[0], label: '播最新一集' };
}
function Song({ o, n, by, show }) {
  const pane = usePane(),
    deck = voice(),
    here = nowId.value === o.id,
    on = here && deck.playing.value,
    options = () => [{ label: '逐字稿、筆記、重點', icon: 'captions', run: () => pane.go('#/media/' + o.id) }, '-', ...objectMenu(o)],
    press = usePress((e) => menu(e, options())),
    k = seen(o),
    sub = show
      ? [o.publishedAt && fmtRelDay(o.publishedAt.slice(0, 10)), k >= 1 ? '聽完了' : k > 0.01 && `還有 ${clock(o.duration - o.position)}`]
          .filter(Boolean)
          .join('・')
      : by;
  return html`<li class=${cx(here && 'is-on', show && k >= 1 && 'is-done')} ...${press}><button type="button" onClick=${() => (here ? deck.toggle() : playIt(o, { fresh: !show }))}><i>${here ? html`<${Icon} n=${on ? 'pause' : 'play'} fill />` : n || html`<${Icon} n="play" />`}</i><span><b>${o.title}</b>${sub && html`<small>${sub}</small>`}</span><time>${o.duration ? clock(o.duration) : ''}</time></button><${IconBtn} n="ellipsis" label=${`「${o.title}」的更多功能`} onClick=${(e) => menu(e.currentTarget, options())} /></li>`;
}
