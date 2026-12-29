// A relative practice aid. Compare envelopes and pitch movement, never identity.
async function features(source: string) {
  const ctx = new OfflineAudioContext(1, 1, 8000);
  const buffer = await ctx.decodeAudioData(
    await (await fetch(source)).arrayBuffer(),
  );
  const x = buffer.getChannelData(0),
    energy: number[] = [],
    pitch: number[] = [];
  for (let i = 0; i + 320 <= x.length; i += 160) {
    let e = 0;
    for (let k = 0; k < 320; k++) e += x[i + k] ** 2;
    energy.push(Math.sqrt(e / 320));
    let best = 0.45,
      lag = 0;
    if (e > 0.005)
      for (let j = 8; j <= 105; j++) {
        let xy = 0,
          xx = 0,
          yy = 0;
        for (let k = 0; k < 210; k += 2) {
          const a = x[i + k],
            b = x[i + k + j];
          xy += a * b;
          xx += a * a;
          yy += b * b;
        }
        const corr = xy / (Math.sqrt(xx * yy) + 1e-8);
        if (corr > best) {
          best = corr;
          lag = j;
        }
      }
    pitch.push(lag ? Math.log2(8000 / lag) : 0);
  }
  const peak = Math.max(...energy);
  if (!(peak > 0.002)) throw Error("聲音太小，請靠近麥克風再錄一次。");
  const start = energy.findIndex((v) => v > peak * 0.08),
    end =
      energy.length - [...energy].reverse().findIndex((v) => v > peak * 0.08);
  const env = energy.slice(start, end).map((v) => Math.sqrt(v / peak));
  if (env.length < 6) throw Error("請再多錄一點聲音。");
  const sample = (arr: number[]) =>
    Array.from({ length: 20 }, (_, i) => {
      const block = arr.slice(
        Math.floor((i * arr.length) / 20),
        Math.max(
          Math.floor((i * arr.length) / 20) + 1,
          Math.floor(((i + 1) * arr.length) / 20),
        ),
      );
      return block.reduce((a, b) => a + b, 0) / block.length;
    });
  const freq = pitch.slice(start, end).filter((v) => v);
  const contour =
    freq.length > 4
      ? sample(freq).map((v) => v - freq.reduce((a, b) => a + b) / freq.length)
      : null;
  return {
    length: env.length,
    envelope: sample(env),
    contour,
    pauses: sample(env.map((v) => +(v < 0.24))),
    attack: env.findIndex((v) => v > 0.7),
    accents: env.filter((v, i) => v > 0.6 && env[i - 1] <= 0.6).length,
  };
}
export async function similarity(a: string, b: string) {
  const [x, y] = await Promise.all([features(a), features(b)]);
  const compare = (u: number[], v: number[], weight = 1) =>
    Math.round(
      100 *
        Math.max(
          0,
          1 -
            (weight * u.reduce((s, n, i) => s + Math.abs(n - v[i]), 0)) /
              u.length,
        ),
    );
  const ratio = (a: number, b: number) =>
    Math.round((100 * (Math.min(a, b) + 1)) / (Math.max(a, b) + 1));
  const scores: Record<string, number> = {
    節奏: compare(x.envelope, y.envelope, 1.45),
    起音: ratio(x.attack, y.attack),
    停頓: compare(x.pauses, y.pauses),
    重音: ratio(x.accents, y.accents),
    長度: ratio(x.length, y.length),
  };
  if (x.contour && y.contour)
    scores["音高走向"] = compare(x.contour, y.contour, 0.6);
  return scores;
}
