import assert from 'node:assert/strict';
import { lyrics, pitch, measure, guide, noteName } from '../../os/call-practice.mjs';

for (const hz of [16000, 24000, 44100, 48000, 96000]) {
  const size = Math.ceil(hz * 0.048);
  assert.equal(pitch(new Float32Array(size), hz), undefined);
  assert.equal(pitch(new Float32Array(size).fill(0.01), hz), undefined);
  for (const tone of [90, 110, 196, 220, 349.2, 440, 780]) {
    // Isolated test tones, not music.
    const phase = (k) => (2 * Math.PI * tone * k) / hz;
    const frame = Float32Array.from(
      { length: size },
      (_, k) => 0.1 * Math.sin(phase(k)) + 0.04 * Math.sin(2 * phase(k)),
    );
    const read = pitch(frame, hz);
    assert.ok(read && Math.abs(read.hz - tone) <= 3, tone + 'Hz @ ' + hz + ' saw ' + read?.hz);
    if (tone === 440) assert.equal(read.label, 'A4');
  }
}
assert.equal(noteName(60), 'C4');
const test = measure();
for (const cents of [1, 2, 3, 5, 60]) test.sample({ midi: 60 }, { midi: 72, cents });
assert.match(test.report(), /80%/);
assert.equal(test.sample({ midi: 60 }, { midi: 61, cents: -20 }), 80);
assert.equal(test.sample({ midi: 60 }, { midi: 58, cents: 40 }), -160);
for (const pct of [0, 1.1, 5]) {
  const mark = guide({ notes: [{ tick: 0, duration: 4, pitch: 60 }] }, 120, pct, 1);
  assert.equal(mark?.label, pct === 0 ? 'C♯4' : undefined);
}
assert.equal(guide({ notes: [{ tick: 0, duration: 3, pitch: 60, rest: true }] }, 120, 0.5), undefined);
const rows = lyrics('[ar:me]\n[00:12.08]TEST A\n[00:07.9][00:09.125]TEST B\n[00:80.1]no\n[99:90]no');
assert.deepEqual(rows, [
  { start: 7.9, text: 'TEST B' },
  { start: 9.125, text: 'TEST B' },
  { start: 12.08, text: 'TEST A' },
]);
assert.equal(lyrics('[00:01]test\n'.repeat(900)).length, 600);
assert.equal(lyrics('https://example.invalid/test').length, 0);
console.log(
  '✓ Pitch estimates on 35 single tones, octave tolerance, ambiguous input, guide clock and local LRC bounds.',
);
