// 出發前要弄好的事：出國的多幾樣。勾過的存在那一本裡（ready），看得出來的（票、行李）自己算。
import { abroad, isoOf } from './data.mjs';
import { packedOf, passportText } from './facts.mjs';
import { settings } from '../../core/settings.mjs';

export const VISA = [{ v: '', label: '還沒查' }, { v: 'free', label: '不用簽證' }, { v: 'need', label: '要辦' }, { v: 'done', label: '辦好了' }];
export function todo(t) {
  const out = [], ok = t.ready || {}, put = (id, title, more) => out.push({ id, title, ok: !!ok[id], ...more });
  if (abroad(t)) {
    const pass = passportText(settings.get('travel.passport', null), t.end || t.start || ''), v = VISA.find((x) => x.v === (t.visa || '')) || VISA[0];
    put('passport', '護照', { kind: 'passport', ok: !!pass && !pass.bad, note: pass ? pass.text : '填上到期日，幫你看夠不夠用', bad: pass?.bad }); put('visa', '簽證', { kind: 'visa', ok: ['free', 'done'].includes(v.v), note: t.visaNote || v.label });
    put('money', `換${isoOf(t) ? '當地的錢' : '外幣'}`); put('net', '網卡或漫遊'); put('insure', '旅平險');
  }
  put('home', '家裡交代好', { note: '關瓦斯、澆花、寵物、垃圾' }); const p = packedOf(t.pack); if (p.all) put('pack', '行李', { kind: 'pack', ok: p.done === p.all, note: `${p.done}／${p.all}` }); return out;
}
