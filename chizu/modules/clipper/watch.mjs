// 自動化的觸發器「網頁有變動」（web.changed）。隔一段時間抓一次，只比文章的部分，選單、廣告換了不算。
// 第一次只記下現在的樣子。沒有自己的轉接、網站又不讓別的網頁讀的時候，狀態會照實說看不到。
import { defineTrigger } from '../../flow/registry.mjs';
import { report } from '../../flow/nodes/triggers.mjs';
import { hostOf } from '../../flow/nodes/perms.mjs';
import { clampNum } from '../../flow/nodes/util.mjs';
import { compare } from './changes.mjs';
import { nowISO, timeOf } from '../../core/time.mjs';

const KEEP = 60000;
async function look(t, s) {
  const { fetchPage } = await import('./take.mjs'), { blocksToText } = await import('../../fmt/blocks.mjs'); let page; try { page = await fetchPage(t.url); } catch (e) { if (e.code === 'cors') e.message = '這個網站不讓網頁直接讀。設定自己的轉接，並放行這個網站，才看得到有沒有變動'; throw e; }
  const text = blocksToText(page.blocks).slice(0, KEEP), words = String(t.words || '').split(/[\s,，、]+/).filter(Boolean), diff = s.text ? await compare(s.text, text, { words, loose: t.numbers !== true }) : null, state = { text, title: page.title };
  return { state: diff || !s.text ? state : {}, items: diff ? [{ title: page.title, link: t.url, summary: diff.summary, added: diff.added.join('\n'), removed: diff.removed.join('\n'), at: nowISO() }] : [], note: s.text ? '' : `${timeOf(nowISO())} 記下現在的樣子，之後有變動才會執行` };
}
defineTrigger({
  type: 'web.changed', name: '網頁有變動', desc: '某一頁的內容改了的時候', icon: 'file-diff', keywords: '網站 更新 監看 變更 補貨 公告 web changed', perm: (t) => 'rss.read:' + hostOf(t.url),
  fields: [{ id: 'url', label: '網址', type: 'text', required: true, placeholder: 'https://example.com/news', hint: '大部分網站不讓網頁直接讀，要先在「應用連接」設定自己的轉接並放行這個網站。' }, { id: 'everyMinutes', label: '多久看一次', type: 'duration', default: 360, min: 30, hint: '最短 30 分鐘。芝芝開著的時候才會去看。' }, { id: 'words', label: '出現這些字才算', type: 'text', placeholder: '例如：有貨、開放報名', hint: '可以不填。用頓號隔開好幾個。' }, { id: 'numbers', label: '只有數字變了也算', type: 'toggle', default: false, advanced: true }],
  outputs: [{ id: 'title', name: '網頁標題', type: 'text', sample: '市立圖書館開放時間' }, { id: 'link', name: '網址', type: 'text', sample: 'https://example.com/news' }, { id: 'summary', name: '改了什麼', type: 'longtext', sample: '多了：週六延長到晚上九點' }, { id: 'added', name: '新增的內容', type: 'longtext', sample: '週六延長到晚上九點' }, { id: 'removed', name: '拿掉的內容', type: 'longtext', sample: '週六開放到下午五點' }, { id: 'at', name: '發現的時間', type: 'text', sample: '2026-12-24T09:00:00+08:00' }],
  sample: { title: '市立圖書館開放時間', link: 'https://example.com/news', summary: '多了：週六延長到晚上九點', added: '週六延長到晚上九點', removed: '週六開放到下午五點', at: '2026-12-24T09:00:00+08:00' },
  describe: (t) => (t.url ? `${hostOf(t.url)} 這一頁有變動時` : '還沒填網址'),
  watch(o) {
    let stop = null, dead = false; const tell = (p) => { if (!dead) report(o.flow.id, p); }, end = () => { if (dead) return; dead = true; stop?.(); report(o.flow.id, null); }; o.signal?.addEventListener('abort', end, { once: true });
    if (!String(o.trigger.url || '').trim()) { tell({ ok: false, text: '還沒填網址' }); return end; } const t = o.trigger;
    import('../../flow/nodes/watch.mjs').then(({ poll }) => { if (!dead) stop = poll({ ...o, report: tell }, { minutes: clampNum(t.everyMinutes, 360, 30, 10080), sig: [t.url, t.words || ''], look: (s) => look(t, s) }); }).catch((e) => { console.error(e); tell({ ok: false, text: '監看的程式沒有載入成功，重新整理再試一次。' }); });
    return end;
  }
});
