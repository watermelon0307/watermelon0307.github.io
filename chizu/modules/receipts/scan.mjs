// 掃電子發票：對著兩個 QR，左邊有總額、右邊有其餘品項。相機畫面只在這裡用，不存。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { sheet } from '../../core/ui.mjs';
import { isLeft, isRight, readInvoice } from './einvoice.mjs';
import { codesIn } from './read.mjs';

function Camera({ close }) {
  const v = useRef(),
    [bad, setBad] = useState(''),
    [half, setHalf] = useState(false);
  useEffect(() => {
    let on = true,
      stream,
      timer,
      since = 0;
    const got = new Set();
    const look = async () => {
      if (!on) return;
      if (v.current?.readyState >= 2) for (const t of await codesIn(v.current)) got.add(t.trim());
      if (!on) return;
      const l = [...got],
        left = l.some(isLeft),
        right = l.some(isRight);
      if (left && !since) {
        since = Date.now();
        setHalf(true);
      }
      if (left && (right || Date.now() - since > 2500)) return close(readInvoice(l));
      timer = setTimeout(look, 160);
    }; // 右邊那個掃不到也不卡住：等兩秒半就用左邊的
    if (!navigator.mediaDevices) {
      setBad('這個瀏覽器不能用相機，改選一張照片。');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })
      .then((s) => {
        stream = s;
        if (!on) return s.getTracks().forEach((x) => x.stop());
        v.current.srcObject = s;
        v.current.play();
        look();
      })
      .catch(() => setBad('相機打不開。到瀏覽器的設定允許使用相機，或改選一張照片。'));
    return () => {
      on = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((x) => x.stop());
    };
  }, []);
  return bad ? html`<p class="rc-hint">${bad}</p>` : html`<div class="rc-cam"><video ref=${v} playsinline muted /></div><p class="rc-hint">${half ? '讀到金額了，再停一下讀品項' : '把發票下面兩個 QR 都放進畫面'}</p>`;
}
/** → 發票內容；取消是 undefined */
export const scanInvoice = () => sheet(({ close }) => html`<${Camera} close=${close} />`, { title: '掃發票 QR', size: 's' }).done;
