// 範例：一段哼出來的旋律。用算的產生，不是真人的聲音。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { PEAKS, bars, wav } from '../media/engine/audio.mjs';

const RATE = 16000, TUNE = [[392, .5], [440, .5], [494, 1], [440, .5], [392, .5], [330, 1.4], [0, .9], [330, .5], [392, .5], [440, 1], [392, .5], [330, .5], [294, 1.6], [0, 1], [523, .6], [494, .6], [440, 1.1], [392, .5], [440, .5], [392, 2]];
function hum() { const n = Math.round(TUNE.reduce((s, x) => s + x[1], 0) * RATE), out = new Float32Array(n); let at = 0, ph = 0; for (const [f, sec] of TUNE) { const len = Math.round(sec * RATE); for (let i = 0; i < len && at + i < n; i++) { const t = i / RATE, env = f ? Math.min(1, t / 0.06) * Math.min(1, (sec - t) / 0.12) : 0; ph += (2 * Math.PI * f * (1 + 0.006 * Math.sin(2 * Math.PI * 5.2 * t))) / RATE; out[at + i] = env * 0.3 * (Math.sin(ph) + 0.35 * Math.sin(ph * 2) + 0.12 * Math.sin(ph * 3)) * (0.86 + 0.14 * Math.sin(2 * Math.PI * 2.1 * t)) + (Math.random() - 0.5) * 0.004; } at += len; } return out; }
export async function addSample() {
  const data = hum(), blob = wav([data], RATE), step = RATE / PEAKS, peaks = Uint8Array.from({ length: Math.ceil(data.length / step) }, (_, i) => { let m = 0; for (let k = Math.floor(i * step); k < Math.min(data.length, (i + 1) * step); k++) m = Math.max(m, Math.abs(data[k])); return Math.min(255, Math.round(Math.sqrt(m) * 255)); }), at = new Date(Date.now() - 20 * 3600e3);
  store.create('media', { title: '想到的旋律', mediaType: 'audio', from: 'recorder', recordedAt: at.toISOString(), others: false, blobId: await blobs.put(blob, { name: '想到的旋律.wav' }), duration: data.length / RATE, size: blob.size, mime: 'audio/wav', fileName: '想到的旋律.wav', peaks: await blobs.put(new Blob([peaks]), { name: '波形' }), wave: bars(peaks), marks: [{ id: 'sample1', t: 5.3, text: '這裡可以轉調' }, { id: 'sample2', t: 11.3, text: '副歌從這裡開始' }], tags: ['音樂'], sample: true });
}
