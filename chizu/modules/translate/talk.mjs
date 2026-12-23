// 對話：手機放在兩個人中間，一人一半。按自己那邊的麥克風說話，對面就看得到、聽得到。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { canListen, listen, speak, stopSpeak, canSpeak } from '../../core/speech.mjs';
import { IconBtn, Icon, Input, copyText, toast, cx } from '../../core/ui.mjs';
import { langOf, nameOfLang } from './langs.mjs';
import { translate } from './engine.mjs';
import { Shell, LangPick, Closed } from './parts.mjs';

// 兩邊各自的提示用那個語言寫，對面的人才看得懂
const SAY = { 'zh-Hant': ['按一下說話', '正在聽…', '打字也可以'], 'zh-Hans': ['点一下说话', '正在听…', '打字也可以'], en: ['Tap to speak', 'Listening…', 'Or type here'], ja: ['タップして話す', '聞いています…', '入力もできます'], ko: ['눌러서 말하기', '듣는 중…', '직접 입력'], fr: ['Appuyez pour parler', 'J’écoute…', 'Ou écrivez ici'], de: ['Tippen und sprechen', 'Ich höre zu…', 'Oder hier tippen'], es: ['Toca para hablar', 'Escuchando…', 'O escribe aquí'], it: ['Tocca per parlare', 'Ti ascolto…', 'O scrivi qui'], pt: ['Toque para falar', 'Ouvindo…', 'Ou digite aqui'], vi: ['Chạm để nói', 'Đang nghe…', 'Hoặc nhập ở đây'], th: ['แตะเพื่อพูด', 'กำลังฟัง…', 'หรือพิมพ์ที่นี่'], id: ['Ketuk untuk bicara', 'Mendengarkan…', 'Atau ketik di sini'] };
function Side({ lang, setLang, turned, turns, me, live, busy, onMic, onType }) {
  const say = SAY[lang] || SAY.en, [text, setText] = useState(''), last = turns.at(-1), show = last ? (last.who === me ? last.said : last.heard) : '', send = () => { if (text.trim()) { onType(text.trim()); setText(''); } }, mic = canListen();
  return html`<section class=${cx('tr-side', turned && 'is-turned', live && 'is-hearing')} lang=${lang}><header><${LangPick} label=${me ? '對面說的語言' : '我說的語言'} value=${lang} onChange=${setLang} /></header><p class=${cx('tr-now', !show && !live && 'is-empty', show.length > 80 && 'is-mid')} dir="auto">${live ? live.text || say[1] : busy && last?.who !== me ? '…' : show || say[0]}</p>
    <footer>${mic && html`<button type="button" class=${cx('tr-mic', live && 'is-on')} aria-label=${live ? '說完了' : say[0]} aria-pressed=${!!live} onClick=${onMic}><${Icon} n=${live ? 'square' : 'mic'} /></button>`}<${Input} value=${text} onInput=${setText} onEnter=${send} placeholder=${mic ? say[2] : say[2]} aria-label=${say[2]} end=${text && html`<${IconBtn} n="arrow-up" size="s" label="送出" onClick=${send} />`} /></footer></section>`;
}
export default function Talk() {
  const pane = usePane(), [langs, setLangs] = settings.use('translate.talk', null), pair = langs || [settings.get('translate.to', 'zh-Hant'), settings.get('translate.second', 'en') === settings.get('translate.to', 'zh-Hant') ? 'ja' : settings.get('translate.second', 'en')], [turns, setTurns] = useState([]), [live, setLive] = useState(null), [busy, setBusy] = useState(false), [none, setNone] = useState(false), [loud, setLoud] = settings.use('translate.talk.loud', true), [turned, setTurned] = settings.use('translate.talk.turned', true), ear = useRef(null), flat = pane.size !== 'narrow';
  useEffect(() => () => { ear.current?.stop(); stopSpeak(); }, []);
  const said = async (who, text) => {
    const from = pair[who], to = pair[1 - who], turn = { id: Date.now(), who, said: text, heard: '' }; setTurns((l) => [...l, turn]); setBusy(true); setNone(false);
    try { const r = await translate({ text, from, to, tone: 'casual' }); setTurns((l) => l.map((t) => (t.id === turn.id ? { ...t, heard: r.text } : t))); if (loud && canSpeak()) speak(r.text, { id: 'talk', lang: langOf(to)?.speech }).catch(() => {}); } catch (e) { setTurns((l) => l.filter((t) => t.id !== turn.id)); if (e.code === 'none') setNone([from, to]); else toast(e.message, { tone: 'bad' }); } setBusy(false);
  };
  const mic = async (who) => {
    if (live) { ear.current?.stop(); return; } stopSpeak(); setLive({ who, text: '' }); let text = '';
    try { ear.current = await listen({ lang: langOf(pair[who])?.speech, who: 'talk', onText: (t) => setLive({ who, text: t }) }); text = await ear.current.done; } catch (e) { toast(e.message, { tone: 'warn' }); } ear.current = null; setLive(null); if (text?.trim()) said(who, text.trim());
  };
  const side = (who, flip) => html`<${Side} key=${who} me=${who} lang=${pair[who]} setLang=${(id) => setLangs(pair.map((l, i) => (i === who ? id : l === id ? pair[who] : l)))} turned=${flip} turns=${turns} live=${live?.who === who && live} busy=${busy} onMic=${() => mic(who)} onType=${(t) => said(who, t)} />`;
  return html`<${Shell} tab="talk" more=${[{ label: '翻好念出來', checked: loud, run: () => setLoud(!loud) }, ...(flat ? [] : [{ label: '對面那半倒過來', checked: turned, run: () => setTurned(!turned) }]), { label: '複製整段對話', icon: 'copy', disabled: !turns.length, run: async () => { if (await copyText(turns.map((t) => `${nameOfLang(pair[t.who])}：${t.said}\n${nameOfLang(pair[1 - t.who])}：${t.heard}`).join('\n\n'))) toast('複製好了'); } }, { label: '清掉重來', icon: 'rotate-ccw', disabled: !turns.length, run: () => setTurns([]) }]}><div class=${cx('tr-talk', flat && 'is-flat')}>${flat ? html`${side(0)}${side(1)}` : html`${side(1, turned)}${side(0)}`}</div>
    ${none && html`<${Closed} from=${none[0]} to=${none[1]} />`}${flat && turns.length > 0 && html`<ol class="tr-turns">${turns.map((t) => html`<li key=${t.id} class=${t.who ? 'is-you' : ''}><b dir="auto">${t.said}</b><span dir="auto">${t.heard || '…'}</span></li>`)}</ol>`}</${Shell}>`;
}
