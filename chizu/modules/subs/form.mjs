// 新增與修改訂閱。常見的服務點一下就帶出名字、圖示與取消的地方。
import { html, useState } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { store } from '../../core/store.mjs';
import { Area, Btn, DateField, Field, Input, Seg, Select, Toggle, sheet, toast } from '../../core/ui.mjs';
import { accountChoices, base, ensureAccount } from '../ledger/data.mjs';
import { CODES, nameOf, work } from '../ledger/money.mjs';
import { NAMES, quitHelp, serviceOf } from './services.mjs';
import { CYCLES, saveSub } from './data.mjs';

function Form({ s, close }) {
  const [x, setX] = useState(
      s
        ? { ...s, amount: s.amount == null ? '' : String(s.amount), trialOn: s.state === 'trial', account: s.account || '' }
        : {
            title: '',
            amount: '',
            currency: base(),
            cycle: 'month',
            next: today(),
            trialOn: false,
            trial: null,
            account: '',
            remind: 3,
            category: '',
            url: '',
            steps: '',
            note: ''
          }
    ),
    [bad, setBad] = useState(''),
    [more, setMore] = useState(false),
    put = (p) => {
      setBad('');
      setX((o) => ({ ...o, ...p }));
    };
  const save = () => {
    try {
      const amount = String(x.amount).trim() ? work(String(x.amount)) : null;
      if (String(x.amount).trim() && amount === null) throw new Error('金額要是數字，免費就填 0');
      const help = serviceOf(x.title),
        on = x.trialOn && x.trial;
      const o = store.tx(s ? `改「${x.title}」` : `記下訂閱「${x.title}」`, () =>
        saveSub(
          {
            title: x.title,
            amount,
            currency: x.currency,
            cycle: x.cycle,
            next: on && x.next < x.trial ? x.trial : x.next,
            trial: on ? x.trial : null,
            state: s?.state === 'off' ? 'off' : on ? 'trial' : 'on',
            account: x.account ? ensureAccount(x.account) : null,
            remind: x.remind,
            category: x.category || help?.category || '訂閱',
            url: x.url || '',
            steps: x.steps || '',
            note: x.note || ''
          },
          s?.id
        )
      );
      toast(s ? '改好了' : '記下了，扣款前會提醒你', { undo: true, icon: 'check' });
      close(o.id);
    } catch (e) {
      setBad(e.message);
    }
  };
  return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <${Field} label="名稱" error=${bad}><${Input} value=${x.title} auto=${!s} placeholder="Netflix、健身房、雲端空間" onInput=${(title) => put({ title })} />${!s && !x.title && html`<div class="sb-chips">${NAMES.slice(0, 6).map((n) => html`<${Btn} key=${n} size="s" onClick=${() => put({ title: n })}>${n}</${Btn}>`)}</div>`}</${Field}>
    <div class="sb-pair"><${Field} label="一次扣多少"><${Input} inputmode="decimal" value=${x.amount} placeholder="0" onInput=${(amount) => put({ amount })} /></${Field}><${Field} label="幣別"><${Select} label="幣別" value=${x.currency} options=${CODES.map((c) => ({ v: c, label: nameOf(c) }))} onChange=${(currency) => put({ currency })} /></${Field}></div>
    <${Field} label="多久扣一次"><${Seg} block label="多久扣一次" value=${x.cycle} options=${CYCLES.map((c) => ({ v: c.v, label: c.label }))} onChange=${(cycle) => put({ cycle })} /></${Field}>
    <${Field} row label="現在是試用"><${Toggle} on=${x.trialOn} label="現在是試用" onChange=${(trialOn) => put({ trialOn, ...(trialOn && !x.trial && { trial: x.next > today() ? x.next : null }) })} /></${Field}>
    <div class="sb-pair">${x.trialOn ? html`<${Field} label="試用到哪天"><${DateField} value=${x.trial} clear=${false} onChange=${(trial) => put({ trial, next: trial })} /></${Field}>` : html`<${Field} label="下次扣款"><${DateField} value=${x.next} clear=${false} onChange=${(next) => put({ next })} /></${Field}>`}<${Field} label="提醒"><${Select} label="提醒" value=${x.remind} options=${[{ v: 0, label: '當天' }, { v: 1, label: '前一天' }, { v: 3, label: '三天前' }, { v: 7, label: '一週前' }]} onChange=${(remind) => put({ remind })} /></${Field}></div>
    <${Field} label="用什麼付"><${Select} label="用什麼付" value=${x.account} options=${[{ v: '', label: '沒有指定' }, ...accountChoices().map((a) => ({ v: a.id, label: a.title }))]} onChange=${(account) => put({ account })} /></${Field}>
    ${more ? html`<${Field} label="取消的網址"><${Input} type="url" inputmode="url" value=${x.url} placeholder=${quitHelp(x.title).url || 'https://'} onInput=${(url) => put({ url })} /></${Field}><${Field} label="取消的步驟"><${Area} value=${x.steps} rows=${2} placeholder="不填就用常見的步驟" onInput=${(steps) => put({ steps })} /></${Field}><${Field} label="備註"><${Area} value=${x.note} rows=${2} placeholder="和誰一起分、登入的信箱" onInput=${(note) => put({ note })} /></${Field}>` : html`<${Btn} kind="plain" icon="caret-down" onClick=${() => setMore(true)}>取消方式與備註</${Btn}>`}
    <${Btn} type="submit" kind="primary" size="l" block>${s ? '存好' : '新增'}</${Btn}></form>`;
}
export const openSub = (s) => sheet(({ close }) => html`<${Form} s=${s} close=${close} />`, { title: s ? '改訂閱' : '新增訂閱', size: 's' }).done;
