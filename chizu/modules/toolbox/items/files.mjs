// 批次改名、找重複檔案。瀏覽器不能直接動電腦裡的檔案，所以改名是打包一份新的給你。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Input, Seg, Select, Stepper, Check, Field, Progress, download, toast, cx } from '../../../core/ui.mjs';
import { zip } from '../../../fmt/zip.mjs';
import { DropZone, Bad, useKept, sizeText, copy } from '../parts.mjs';
import { renameAll } from '../logic/small.mjs';
import { hashOf } from '../logic/hash.mjs';

const order = new Intl.Collator('zh-Hant-TW', { numeric: true });
export function Rename() {
  const [files, setFiles] = useState([]), [r, setR] = useKept('rename.rules', { find: '', to: '', before: '', after: '', base: '', number: '', start: 1, case: '', ext: '', regex: false }), [busy, setBusy] = useState(false), put = (p) => setR({ ...r, ...p });
  const made = useMemo(() => { try { return { list: renameAll(files.map((f) => f.name), r) }; } catch { return { list: [], error: '「找」的正規表示式寫錯了。' }; } }, [files, r]), clash = made.list.filter((x) => x.clash).length, same = made.list.every((x) => x.from === x.to);
  const add = (list) => setFiles([...files, ...list].sort((a, b) => order.compare(a.name, b.name)));
  const save = async () => { setBusy(true); try { if (files.length === 1) download(files[0], made.list[0].to, files[0].type); else { const entries = {}; for (const [i, f] of files.entries()) entries[made.list[i].to] = new Uint8Array(await f.arrayBuffer()); download(await zip(entries), '改好名字.zip', 'application/zip'); } toast('存好了'); } catch (e) { toast(e.message || '檔案太大，打包不起來，分幾次試試', { tone: 'bad' }); } setBusy(false); };
  if (!files.length) return html`<${DropZone} multiple icon="text-cursor-input" title="選要改名的檔案" sub="可以一次選很多個" onFiles=${add} />`;
  return html`<div class="tb-cron"><div class="tb-form"><div class="cz-form-2"><${Field} label="找"><${Input} value=${r.find} onInput=${(find) => put({ find })} placeholder="IMG_" /></${Field}><${Field} label="換成"><${Input} value=${r.to} onInput=${(to) => put({ to })} placeholder="東京" /></${Field}><${Field} label="前面加"><${Input} value=${r.before} onInput=${(before) => put({ before })} /></${Field}><${Field} label="後面加"><${Input} value=${r.after} onInput=${(after) => put({ after })} /></${Field}></div>
      <${Field} label="全部改叫"><${Input} value=${r.base} onInput=${(base) => put({ base, ...(base && !r.number ? { number: 'end' } : {}) })} placeholder="例如：畢業旅行" /></${Field}><${Field} label="編號"><div class="tb-line is-wrap"><${Seg} label="編號放哪" value=${r.number} onChange=${(number) => put({ number })} options=${[{ v: '', label: '不要' }, { v: 'start', label: '放前面' }, { v: 'end', label: '放後面' }]} />${r.number && html`<${Stepper} label="從幾號開始" value=${r.start} min=${0} max=${9999} onChange=${(start) => put({ start })} />`}</div></${Field}>
      <${Field} label="英文大小寫"><${Seg} label="大小寫" value=${r.case} onChange=${(c) => put({ case: c })} options=${[{ v: '', label: '不變' }, { v: 'lower', label: '小寫' }, { v: 'upper', label: '大寫' }]} /></${Field}><${Check} on=${r.ext === 'lower'} onChange=${(on) => put({ ext: on ? 'lower' : '' })} label="副檔名改小寫（.JPG → .jpg）" /><${Check} on=${r.regex} onChange=${(regex) => put({ regex })} label="用正規表示式找" /></div>
    <section class="tb-cron-o">${made.error ? html`<${Bad}>${made.error}</${Bad}>` : clash > 0 && html`<${Bad}>有 ${clash} 個名字撞在一起，加上編號就不會重複。</${Bad}>`}<ul class="tb-names">${made.list.map((x, i) => html`<li key=${i} class=${cx(x.clash && 'is-bad')}><small>${x.from}</small><b>${x.to}</b><${IconBtn} n="x" size="s" label="不要這個" onClick=${() => setFiles(files.filter((_, k) => k !== i))} /></li>`)}</ul><footer class="tb-foot"><${DropMore} add=${add} /><${Btn} kind="primary" icon="download" busy=${busy} disabled=${same || clash > 0 || !!made.error || made.list.some((x) => x.bad)} onClick=${save}>${files.length > 1 ? '打包下載' : '下載'}</${Btn}></footer></section></div>`;
}
const DropMore = ({ add }) => html`<${Btn} icon="plus" onClick=${async () => { const { pickFiles } = await import('../../../core/ui.mjs'); const l = await pickFiles({ multiple: true }); if (l?.length) add(l); }}>再加檔案</${Btn}>`;

export function Dupes() {
  const [files, setFiles] = useState([]), [groups, setGroups] = useState(null), [done, setDone] = useState(0), [busy, setBusy] = useState(false);
  // 先比大小，大小一樣的才算雜湊，幾千張照片也不用全部讀過
  const scan = async (list) => {
    setFiles(list); setBusy(true); setGroups(null); setDone(0); const bySize = new Map(); for (const f of list) if (f.size) bySize.set(f.size, [...(bySize.get(f.size) || []), f]);
    const maybe = [...bySize.values()].filter((g) => g.length > 1).flat(), byHash = new Map(); let n = 0;
    for (const f of maybe) { try { const h = f.size + ':' + await hashOf('SHA-256', new Uint8Array(await f.arrayBuffer())); byHash.set(h, [...(byHash.get(h) || []), f]); } catch { /* 讀不了的檔案跳過 */ } setDone(++n / maybe.length); }
    setGroups([...byHash.values()].filter((g) => g.length > 1).sort((a, b) => b[0].size * (b.length - 1) - a[0].size * (a.length - 1))); setBusy(false);
  };
  const where = (f) => f.webkitRelativePath || f.name, extra = (groups || []).reduce((n, g) => n + g[0].size * (g.length - 1), 0);
  if (!files.length) return html`<${DropZone} multiple folder icon="files" title="選檔案來比對" sub="內容一模一樣才算，名字不同也找得到" onFiles=${scan} />`;
  return html`<div class="tb-one">${busy ? html`<p class="tb-hint">比對 ${files.length} 個檔案…</p><${Progress} value=${done} />` : groups?.length ? html`<header class="tb-dup-h"><div><b>${groups.reduce((n, g) => n + g.length - 1, 0)} 個重複的檔案</b><small>刪掉可以省 ${sizeText(extra)}</small></div><${Btn} icon="copy" onClick=${() => copy(groups.map((g) => g.map(where).join('\n')).join('\n\n'), '清單複製好了')}>複製清單</${Btn}></header>${groups.map((g, i) => html`<section class="tb-dup" key=${i}><small>${sizeText(g[0].size)}・${g.length} 份</small><ul>${g.map((f, k) => html`<li key=${k}><${Icon} n=${k ? 'copy' : 'file'} /><span>${where(f)}</span></li>`)}</ul></section>`)}<p class="tb-hint">網頁不能幫你刪電腦裡的檔案，照清單自己刪就好。</p>` : html`<p class="tb-ok"><${Icon} n="check" />${files.length} 個檔案裡沒有重複的。</p>`}
    ${!busy && html`<${Btn} kind="plain" icon="rotate-cw" onClick=${() => { setFiles([]); setGroups(null); }}>換一批</${Btn}>`}</div>`;
}
