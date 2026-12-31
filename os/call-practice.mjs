// Short, caller-owned samples only. No speech, identity or emotion inference.
// Downsample to roughly 12 kHz and use the first local minimum of the
// cumulative mean normalized difference function (YIN).
const noteNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (midi) => noteNames[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
export function pitch(frame, hz) {
  if (!Number.isFinite(hz) || hz < 8000 || hz > 192000 || !frame?.length) return;
  const step = Math.max(1, Math.round(hz / 12000)),
    rate = hz / step;
  const size = Math.min(Math.floor(frame.length / step), 1200),
    end = Math.min(Math.floor(rate / 70), Math.floor(size / 2));
  const start = Math.floor(rate / 1100);
  if (end <= start + 1) return;
  let power = 0;
  const samples = new Float32Array(size);
  for (let j = 0; j < size; j++) {
    let value = 0;
    for (let i = 0; i < step; i++) value += frame[j * step + i];
    samples[j] = value / step;
    power += samples[j] * samples[j];
  }
  if (!(power > size * 0.00015)) return;
  let sum = 0,
    last = 1,
    left = 1;
  for (let period = 1; period <= end; period++) {
    let diff = 0;
    for (let i = 0; i < size - end; i++) {
      const delta = samples[i] - samples[i + period];
      diff += delta * delta;
    }
    sum += diff;
    const score = sum > 0 ? (period * diff) / sum : 1;
    if (period > start && last < 0.15 && score > last && last <= left) {
      const t = period - 1 + (0.5 * (left - score)) / (left + score - 2 * last);
      const freq = rate / t;
      if (freq < 72 || freq > 1080) return;
      const value = 69 + 12 * Math.log2(freq / 440),
        midi = Math.round(value);
      return { label: noteName(midi), midi, hz: Math.round(freq), cents: Math.round((value - midi) * 100) };
    }
    left = last;
    last = score;
  }
}

// Parse a user-supplied LRC file locally. No embedded metadata, URLs or
// markup are interpreted. All lyric lines must be rendered as plain text.
export function lyrics(input) {
  const rows = [];
  for (const line of String(input).slice(0, 60000).split(/\r?\n/u)) {
    const text = line
      .replace(/^(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]\s*)+/u, '')
      .trim()
      .slice(0, 140);
    if (!text || line.length > 750 || line[0] !== '[') continue;
    for (const stamp of line.matchAll(/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/gu)) {
      if (rows.length === 600) break;
      const start = +stamp[1] * 60 + Number(stamp[2]) + Number('0.' + (stamp[3] || 0));
      rows.push({ text, start });
    }
    if (rows.length === 600) break;
  }
  return rows.sort((a, b) => a.start - b.start);
}

export function guide(score, bpm, seconds, shift = 0) {
  const tick = (seconds * bpm) / 30;
  const index = score?.notes?.findIndex((n) => n.tick <= tick && tick < n.tick + n.duration);
  if (index == null || index < 0) return;
  const item = score.notes[index];
  if (item.rest || item.rests & 1 || item.strength === 0) return;
  const midi = item.pitch + shift;
  return {
    midi,
    label: noteName(midi),
    index,
    bar: Math.floor(item.tick / 8) + 1,
    beat: (Math.floor(tick / 2) % 4) + 1,
  };
}

export function measure() {
  let clear = 0,
    close = 0,
    total = 0;
  return {
    sample(expected, heard) {
      if (!heard || !expected) return;
      // Practice by pitch class so a different comfortable octave works too.
      const delta = 100 * (heard.midi - expected.midi) + heard.cents;
      const cents = (((delta % 1200) + 1800) % 1200) - 600;
      clear++;
      if (Math.abs(cents) <= 50) close++;
      total += Math.abs(cents);
      return cents;
    },
    report() {
      if (clear < 5) return '';
      return (
        '接近導唱音高 ' +
        Math.round((100 * close) / clear) +
        '% · 平均偏差 ' +
        Math.round(total / clear) +
        ' 音分'
      );
    },
  };
}
