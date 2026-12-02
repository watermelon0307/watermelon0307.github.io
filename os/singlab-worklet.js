/* 試唱實驗的錄音處理器（AudioWorklet）：每 128 格的麥克風聲音原樣傳回主執行緒（第一聲道、Float32），
   連同這一塊是從第幾格開始的（currentFrame），主執行緒自己接成一段、算音量。不在這裡編碼，越簡單越不容易在 iPhone 上出事。 */
class SingLabRec extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = true;
    this.port.onmessage = (e) => { if (e.data === 'stop') this.on = false; };
  }
  process(inputs) {
    if (!this.on) return false;
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) {
      const copy = new Float32Array(ch);
      this.port.postMessage({ at: currentFrame, pcm: copy }, [copy.buffer]);
    }
    return true;
  }
}
registerProcessor('singlab-rec', SingLabRec);
