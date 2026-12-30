// 模型：有哪些連線、每種用途用哪一個、自己訂的規則。金鑰只進 Secret Manager，存好後只看得到結尾。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { secrets, secretsSig } from '../../core/secrets.mjs';
import { me, openWarmth } from '../../core/account.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO, fmtAgo } from '../../core/time.mjs';
import { PRESETS, providers, saveProvider, dropProvider, usable, isLocal, listModels, testProvider, localOnly } from '../../ai/providers.mjs';
import { speechProvider, speechURL, transcriber } from '../../ai/audio.mjs';
import { USES, WHENS, rules } from '../../ai/route.mjs';
import { Section, List, Row, Field, Input, Select, Toggle, Btn, IconBtn, Icon, Brand, Note, sheet, toast, confirm, useAsync, cx } from '../../core/ui.mjs';

const LOGO = { warmth: 'cat', openai: '', anthropic: 'anthropic', gemini: 'gemini', deepseek: 'deepseek', openrouter: 'openrouter', ollama: 'ollama', lmstudio: '' };
export const Logo = ({ p }) => html`<span class="ag-logo">${LOGO[p.preset] && p.preset !== 'warmth' ? html`<${Brand} id=${LOGO[p.preset]} name=${p.name} size=${22} />` : html`<${Icon} n=${p.type === 'warmth' ? 'cat' : isLocal(p) ? 'desktop-tower' : 'plugs-connected'} />`}</span>`;
const modelName = (p) => (p.type === 'warmth' ? PRESETS[0].models.find((m) => m.id === p.model)?.name : p.model) || '還沒選模型';
export function stateOf(p) {
  if (localOnly() && !isLocal(p)) return ['純本機模式，先停用', 'off'];
  if (p.type === 'warmth') return me.value.signedIn ? ['可以用', 'ok'] : ['登入餘溫帳號就能用', 'off'];
  if (!p.model) return [speechProvider(p)?'僅供錄音轉文字':'還沒選模型', 'off'];
  return p.tested ? (p.tested.ok ? [`${fmtAgo(p.tested.at)}試過，${(p.tested.ms / 1000).toFixed(1)} 秒`, 'ok'] : [p.tested.text || '上次沒有連上', 'bad']) : ['還沒試過', 'off'];
}

function SpeechRoute({ list, want, change }) {
  const connected=list.filter(speechProvider);
  if(!connected.length&&!want)return null;
  const chosen=connected.find(p=>p.id===want);
  const options=[{v:'',label:'自動選擇'},{v:'off',label:'停用'},
    ...connected.map(p=>({v:p.id,label:p.name,sub:p.audioModel}))];
  const available=transcriber();
  const hint=want==='off'?'已停用錄音轉文字。'
    :want&&!chosen?'原本的語音服務已移除，請重新選擇。'
    :!available?'純本機模式下只能使用本機語音服務。'
    :'錄音送出前會顯示服務與模型。';
  return html`<${Section} title="錄音轉文字"><${List}>
    <${Field} label="語音服務" hint=${hint}>
      <${Select} label="語音服務" value=${want||''} placeholder="請重新選擇" options=${options}
        onChange=${v=>change('audio',v)} />
      ${available&&html`<small class="ag-audio" translate="no">${want?speechURL(available)?.host:available.name} · ${available.audioModel}</small>`}
    </${Field}>
  </${List}></${Section}>`;
}

export function Models() {
  const list = providers(), main = settings.get('ai.default', 'warmth'), route = settings.get('ai.route', {}), rs = rules(), pick = list.filter(p=>p.model||p.type==='warmth').map((p) => ({ v: p.id, label: p.name, sub: modelName(p) }));
  const setRoute = (use, v) => settings.set('ai.route', (prev={})=>({ ...prev, [use]: v || undefined })), setRules = (l) => settings.set('ai.rules', l.length ? l : undefined);
  return html`<${Section} title="連線" action=${html`<${Btn} size="s" icon="plus" onClick=${addOne}>新增</${Btn}>`}><${List}>${list.map((p) => { const [say, tone] = stateOf(p); return html`<${Row} key=${p.id} lead=${html`<${Logo} p=${p} />`} title=${p.name} sub=${html`${p.model ? modelName(p) + '・' : ''}<i class=${'ag-s is-' + tone}>${say}</i>`} onClick=${() => edit(p)} end=${p.id === main && (p.model||p.type==='warmth') ? html`<span class="ag-main">預設</span>` : usable(p) ? html`<${Btn} size="s" kind="plain" onClick=${() => settings.set('ai.default', p.id)}>設為預設</${Btn}>` : null} />`; })}</${List}></${Section}>
  <${SpeechRoute} list=${list} want=${route.audio} change=${setRoute} />
  ${pick.length > 1 && html`<${Section} title="用途"><${List}>${USES.map((u) => html`<${Field} key=${u.id} row label=${u.name} hint=${u.sub}><${Select} size="s" label=${u.name} value=${pick.some((p) => p.v === route[u.id]) ? route[u.id] : ''} options=${[{ v: '', label: '用預設的' }, ...pick]} onChange=${(v) => setRoute(u.id, v)} /></${Field}>`)}</${List}></${Section}>
  <${Section} title="規則" note=${rs.length ? '由上往下，先符合的先用' : ''} action=${html`<${Btn} size="s" icon="plus" onClick=${() => setRules([...rs, { id: shortId(), on: true, when: 'image', value: '', to: list.find((p) => p.model&&p.vision)?.id || main }])}>新增</${Btn}>`}>${rs.length ? html`<${List}>${rs.map((r) => html`<${Rule} key=${r.id} r=${r} pick=${pick} save=${(n) => setRules(rs.map((x) => (x.id === r.id ? n : x)))} drop=${() => setRules(rs.filter((x) => x.id !== r.id))} />`)}</${List}>` : html`<p class="cz-dim">例如有圖片時，改用看得懂圖的模型。</p>`}</${Section}>`}
  <${Section} title="備援與隱私"><${List}><${Field} row label="自動備援" hint="選的連不上時，換另一個"><${Toggle} on=${settings.get('ai.fallback', true)} label="自動備援" onChange=${(v) => settings.set('ai.fallback', v ? undefined : false)} /></${Field}><${Field} row label="純本機模式" hint="內容不離開這台裝置"><${Toggle} on=${localOnly()} label="純本機模式" onChange=${(v) => settings.set('ai.localOnly', v || undefined)} /></${Field}></${List}></${Section}>`;
}
function Rule({ r, pick, save, drop }) {
  const w = WHENS.find((x) => x.v === r.when) || WHENS[0];
  return html`<div class=${cx('ag-rule', r.on === false && 'is-off')}><${Select} size="s" label="什麼時候" value=${r.when} options=${WHENS.map((x) => ({ v: x.v, label: x.label }))} onChange=${(when) => save({ ...r, when, value: WHENS.find((x) => x.v === when).value ?? '' })} />
    ${w.value !== undefined && html`<${Input} aria-label="條件內容" type=${w.unit ? 'number' : 'text'} value=${String(r.value ?? '')} placeholder=${w.placeholder} end=${w.unit} onInput=${(v) => save({ ...r, value: w.unit ? Math.max(1, +v || 1) : v })} />`}
    <span>用</span><${Select} size="s" label="用哪個連線" value=${r.to} options=${pick} onChange=${(to) => save({ ...r, to })} /><${Toggle} on=${r.on !== false} label="打開這條規則" onChange=${(on) => save({ ...r, on })} /><${IconBtn} n="trash" size="s" label="刪掉這條規則" onClick=${drop} /></div>`;
}

const addOne = () => sheet(({ close }) => html`<div class="ag-pick">${PRESETS.slice(1).map((s) => html`<button type="button" key=${s.id} onClick=${() => { close(); edit({ id: 'p' + shortId(), preset: s.id, type: s.type, name: s.name, base: s.base, model: '', vision: true, tools: true }, true); }}><${Logo} p=${{ ...s, preset: s.id }} /><span><b>${s.name}</b><small>${s.note}</small></span></button>`)}</div>`, { title: '連接模型', size: 'm' });
const edit = (p, fresh) => sheet(({ close }) => html`<${Form} p0=${p} fresh=${fresh} close=${close} />`, { title: fresh ? `連接 ${p.name}` : p.name, size: 'm' });
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };

function Form({ p0, fresh, close }) {
  const [p, set] = useState(p0), [key, setKey] = useState(''), [models, setModels] = useState(null), [busy, setBusy] = useState(''), [say, setSay] = useState(null), [kept] = useAsync(async () => (p0.secret ? (await secrets.list()).find((s) => s.name === p0.secret) : null), [secretsSig.value]);
  const up = (x) => { set((o) => ({ ...o, ...x })); setSay(null); }, preset = PRESETS.find((x) => x.id === p.preset), warm = p.type === 'warmth', host = hostOf(p.base || ''), needKey = !warm && !preset?.keyless && !isLocal(p), hasKey = !!key.trim() || !!p.secret, moved = !!p.secret && !!kept?.hosts?.length && !key.trim() && host && !kept.hosts.includes(host);
  // 金鑰先存好才連線；只允許送到這個網址的主機
  const sealed = async () => { if (!key.trim()) return p; const name = p.secret || `ai.${p.id}`; await secrets.set(name, key.trim(), { hosts: [host], note: p.name }); const n = { ...p, secret: name }; set(n); setKey(''); if (!fresh) saveProvider({ id: p.id, secret: name }); return n; };
  const work = async (id, fn) => { setBusy(id); setSay(null); try { await fn(); } catch (e) { setSay({ bad: true, text: e.message }); } setBusy(''); };
  const load = () => work('models', async () => { const n = await sealed(), l = await listModels(n); setModels(l); if (!l.length) setSay({ bad: true, text: '這個服務沒有列出模型，直接輸入名稱就好' }); else if (!n.model) choose(l[0], n); });
  const choose = (m, from = p) => set({ ...from, model: m.id, ...(m.vision !== undefined && { vision: m.vision }), ...(m.tools !== undefined && { tools: m.tools }) });
  const test = () => work('test', async () => { const n = await sealed(); try { const r = await testProvider(n), tested = { ok: true, ms: r.ms, at: nowISO() }; set({ ...n, tested }); setSay({ text: `連上了，${(r.ms / 1000).toFixed(1)} 秒` }); if (!fresh) saveProvider({ id: n.id, tested }); } catch (e) { const tested = { ok: false, text: e.message.slice(0, 80), at: nowISO() }; set({ ...n, tested }); if (!fresh) saveProvider({ id: n.id, tested }); throw e; } });
  const save = () => work('save', async () => { const sealedProvider=await sealed();
    const n={...sealedProvider,base:sealedProvider.base.trim(),model:sealedProvider.model?.trim()||'',audioModel:sealedProvider.audioModel?.trim()||undefined,
      audioFormat:speechProvider(sealedProvider)?sealedProvider.audioFormat:undefined};
    saveProvider(n); if (fresh && usable(n) && !usable(providers().find((x) => x.id === settings.peek('ai.default', 'warmth')))) settings.set('ai.default', n.id); toast('存好了', { tone: 'ok' }); close(); });
  const drop = async () => { if (!(await confirm({ title: `移除「${p.name}」？`, text: '金鑰會一起從這台裝置刪除。', ok: '移除', danger: true }))) return; if (p.secret) await secrets.remove(p.secret); dropProvider(p.id); if (settings.peek('ai.default', 'warmth') === p.id) settings.set('ai.default', undefined); close(); };
  if (warm) return html`<div class="cz-form"><p class="cz-dim">${preset.note}</p>${!me.value.signedIn && html`<${Note} action=${html`<${Btn} size="s" onClick=${() => { close(); openWarmth('Settings.dc.html'); }}>去登入</${Btn}>`}>登入餘溫帳號就能用。</${Note}>`}<${Field} label="模型"><${Select} label="模型" value=${p.model} options=${preset.models.map((m) => ({ v: m.id, label: m.name }))} onChange=${(model) => { up({ model }); saveProvider({ id: p.id, model }); }} /></${Field}>${say && html`<${Note} tone=${say.bad ? 'bad' : 'ok'}>${say.text}</${Note}>`}<footer class="cz-out-f"><span class="sp" /><${Btn} busy=${busy === 'test'} disabled=${!usable(p)} onClick=${test}>測試</${Btn}><${Btn} kind="primary" onClick=${() => close()}>完成</${Btn}></footer></div>`;
  const badAudioURL=speechProvider(p)&&!speechURL(p);
  const ready = (p.model?.trim()||speechProvider(p)) && !badAudioURL && host && (!needKey || hasKey) && !moved;
  return html`<div class="cz-form ag-form"><${Field} label="名稱"><${Input} value=${p.name} aria-label="名稱" onInput=${(name) => up({ name })} /></${Field}><${Field} label="服務網址" error=${p.base && !host ? '網址不完整' : moved ? '換了網址，金鑰要重新輸入' : ''}><${Input} type="url" value=${p.base} aria-label="服務網址" placeholder="https://" onInput=${(base) => { up({ base }); setModels(null); }} /></${Field}>
    ${!preset?.keyless && html`<${Field} label="金鑰" hint=${kept ? `已存${kept.tail ? `，結尾 ${kept.tail}` : ''}；要換才填` : '加密存在這台裝置，不會同步'}><${Input} type="password" autocomplete="off" value=${key} aria-label="金鑰" onInput=${(v) => { setKey(v); setSay(null); }} /></${Field}>`}
    <${Field} label="模型" end=${html`<${Btn} size="s" kind="plain" busy=${busy === 'models'} disabled=${!host || (needKey && !hasKey) || moved} onClick=${load}>讀取清單</${Btn}>`}>${models?.length ? html`<${Select} label="模型" value=${p.model} options=${models.slice(0, 400).map((m) => ({ v: m.id, label: m.name, sub: m.context ? `${Math.round(m.context / 1000)}K` : undefined }))} onChange=${(id) => choose(models.find((m) => m.id === id))} />` : html`<${Input} value=${p.model} aria-label="模型" placeholder="模型名稱" onInput=${(model) => up({ model })} />`}</${Field}>
    ${p.type==='openai'&&html`<${Field} label="語音模型"
      hint="選填。只用錄音轉文字時，上方的模型可留空。請確認服務支援 /audio/transcriptions。"
      error=${badAudioURL?'請用 HTTPS 或本機網址，不含帳密、查詢參數或片段。':''}>
      <${Input} aria-label="語音模型" value=${p.audioModel||''} maxlength="160" spellcheck="false"
        placeholder="例如 whisper-1" onInput=${(audioModel)=>up({audioModel})} />
    </${Field}>`}
    <details class="ag-more"><summary>進階</summary><${List}>
      ${speechProvider(p)&&html`<${Field} label="轉文字格式" hint="依語音服務支援的格式選擇。無時間資訊時可另匯入字幕。">
        <${Select} label="轉文字格式" value=${p.audioFormat||'verbose_json'} options=${[
          {v:'verbose_json',label:'逐句時間 · verbose_json'},
          {v:'json',label:'文字 · JSON'},
          {v:'text',label:'純文字 · TXT'}
        ]} onChange=${v=>up({audioFormat:v==='verbose_json'?undefined:v})} />
      </${Field}>`}
      <${Field} row label="看得懂圖片"><${Toggle} on=${p.vision !== false} label="看得懂圖片" onChange=${(vision) => up({ vision })} /></${Field}><${Field} row label="會用工具" hint="關掉就只聊天，不動內容"><${Toggle} on=${p.tools !== false} label="會用工具" onChange=${(tools) => up({ tools })} /></${Field}><${Field} row label="回覆上限" hint="Token，空白就用服務的預設"><${Input} type="number" min="1" value=${p.maxOut ? String(p.maxOut) : ''} aria-label="回覆上限" onInput=${(v) => up({ maxOut: +v || undefined })} /></${Field}></${List}></details>
    ${say && html`<${Note} tone=${say.bad ? 'bad' : 'ok'}>${say.text}</${Note}>`}
    <footer class="cz-out-f">${!fresh && html`<${IconBtn} n="trash" label="移除這個連線" onClick=${drop} />`}<span class="sp" /><${Btn} busy=${busy === 'test'} disabled=${!ready||!p.model?.trim()} onClick=${test}>測試</${Btn}><${Btn} kind="primary" busy=${busy === 'save'} disabled=${!ready} onClick=${save}>儲存</${Btn}></footer></div>`;
}
