// 測試用的假觸控筆：在頁面裡送出帶筆壓的指標事件。座標是紙的單位（紙寬 1000）
export const penScript = () => {
  window.penOn = async (pts, { type = 'pen', force = 0.32, step = 6, hold = 0, page = 0, sel = '.ik-host', button = 0 } = {}) => {
    const host = document.querySelector(sel), paper = host.querySelectorAll('.ik-paper')[page], k = paper.offsetWidth / 1000, r = host.getBoundingClientRect(), id = type === 'pen' ? 77 : type === 'mouse' ? 1 : 9; let time = performance.now();
    const at = ([x, y]) => [r.left + paper.offsetLeft + x * k, r.top + paper.offsetTop + y * k], line = []; pts.forEach((p, i) => { if (!i) return line.push(at(p)); const a = at(pts[i - 1]), b = at(p), n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = 1; j <= n; j++) line.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); });
    const send = (t, [x, y], pressure) => { const e = new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: type, isPrimary: true, clientX: x, clientY: y, pressure, button: t === 'pointermove' ? -1 : button, buttons: t === 'pointerup' ? 0 : button === 5 ? 32 : 1 }); Object.defineProperty(e, 'timeStamp', { value: time }); (document.elementFromPoint(x, y)?.closest('.ik-sel, .ik-ruler, .ik-host') || host).dispatchEvent(e); time += 6; };
    line.forEach((p, i) => send(i ? 'pointermove' : 'pointerdown', p, i ? force : 0.05)); if (hold) await new Promise((ok) => setTimeout(ok, hold)); send('pointerup', line.at(-1), 0); await new Promise((ok) => setTimeout(ok, 30));
  };
};
