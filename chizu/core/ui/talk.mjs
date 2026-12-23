// 輸入框的「用說的」。大家都要處理的事放在這裡：接在原本的字後面、邊聽邊自己改也不會被蓋掉、
// 送出前等最後一句聽完、送出後晚到的字不會又跑回輸入框、離開畫面就關掉麥克風。
import { useState, useEffect, useRef } from '../lib.mjs';
import { listen, canListen } from '../speech.mjs';
import { toast } from './overlay.mjs';

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
/**
 * const talk = useTalk({ value, set, who: 'inbox' });
 * talk.can：這個瀏覽器能不能聽；talk.on：正在聽；talk.toggle()：給按鈕用，再按一次就是說完了。
 * 送出前：const text = await talk.done() → 正在聽就等最後一句（最多 1.2 秒）再關掉麥克風，回傳輸入框現在的字。
 * sep：接在原本的字後面時中間放什麼。continuous：停頓也不結束，直到再按一次。
 */
export function useTalk({ value = '', set, who = 'voice', sep = '\n', continuous = false, lang }) {
  const [on, setOn] = useState(false), s = useRef({}).current; s.value = value; s.set = set; if (s.last !== undefined && value === s.last) s.mine = new Set([value]);
  useEffect(() => () => { s.gone = true; s.drop?.(); }, []);
  const toggle = async () => {
    if (s.mic) return void s.mic.stop(); if (s.starting) return; s.starting = true;
    const join = (t) => (t.trim() ? t.replace(/\s*$/, sep) : ''); let base = join(s.value), skip = 0, heard = '', off = false, m = null; s.mine = new Set([s.value]); s.last = undefined;
    const put = (t) => {
      if (off) return; if (!s.mine.has(s.value)) { base = join(s.value); skip = heard.length; s.mine = new Set(); }        // 邊聽邊自己改過：從改過的地方接下去
      heard = t; s.last = base + t.slice(skip).replace(/^\s+/, ''); s.mine.add(s.last); s.set(s.last);
    };
    s.drop = () => { off = true; m?.stop(); if (s.mic === m) s.mic = null; if (!s.gone) setOn(false); };
    try { m = await listen({ who, lang, continuous, onText: put }); s.starting = false; if (off) return void m.stop(); s.mic = m; setOn(true); await m.done; } catch (e) { if (!off) toast(e.message, { tone: 'bad' }); }
    s.starting = false; if (s.mic === m) s.mic = null; if (!off && !s.gone) setOn(false);
  };
  const done = async () => { const m = s.mic; if (m || s.starting) { m?.stop(); await Promise.race([m?.done.catch(() => {}), wait(1200)]); await wait(0); s.drop?.(); } return s.value; };
  return { can: canListen(), on, toggle, done };
}
