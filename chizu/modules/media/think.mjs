// 逐字稿變成有用的東西：摘要、章節、待辦日程、問答、翻譯、知識卡片。
// 有模型用模型，沒有就用離線規則；回傳都帶 by:'ai'|'rules'，畫面照實寫。
import { store } from '../../core/store.mjs';
import { nowISO } from '../../core/time.mjs';
import { oops } from './engine/bytes.mjs';
import { answerFrom, autoChapters, autoDigest, findPlans, flow, forModel, lineAt, snapTime, clock } from './logic.mjs';

const agent = () => import('../../ai/agent.mjs'),
  ctx = () => import('../../ai/context.mjs');
/** 可以拿來整理的文字：逐字稿優先，沒有就用字幕，再沒有用自己記的筆記 */
export function linesOf(o) {
  if (o?.transcript?.length) return o.transcript;
  const s = o?.subtitles?.[0]?.items;
  if (s?.length) return s.filter((x) => x.text);
  return [];
}
const need = (o) => {
  const l = linesOf(o);
  if (!l.length) throw oops('還沒有逐字稿。先把聲音變成文字，才能整理。', 'nolines');
  return l;
};
const RULE =
  '資料是一份影音的逐字稿，每行開頭 [分:秒] 是時間。只根據逐字稿裡有的內容，不要補充外部知識，不要編造；聽錯的字照上下文理解。用繁體中文、台灣用語，句子短而具體。時間一律照抄逐字稿裡出現過的時間。';

async function viaModel(o, lines, { ask, shape, use = 'extract', signal, onProgress, max }) {
  const [{ complete }, { wrapData }] = await Promise.all([agent(), ctx()]),
    parts = forModel(lines, max),
    out = [];
  for (const [i, p] of parts.entries()) {
    signal?.throwIfAborted?.();
    out.push(
      await complete({
        use,
        system: RULE,
        json: !!shape,
        signal,
        prompt: `${ask}${parts.length > 1 ? `\n（這是第 ${i + 1} 份，共 ${parts.length} 份）` : ''}${shape ? `\n輸出的樣子：${shape}` : ''}\n\n${wrapData('逐字稿：' + o.title, p.text)}`
      })
    );
    onProgress?.((i + 1) / parts.length);
  }
  return out;
}
const offline = (e) => ['none', 'offline', 'unreachable'].includes(e.code);
/** 先試模型；沒有模型或連不到才改用離線規則，其他錯誤照實丟出去 */
async function both(ai, rules) {
  const { aiReady } = await agent();
  if (aiReady('extract')) {
    try {
      return { ...(await ai()), by: 'ai' };
    } catch (e) {
      if (!offline(e)) throw e;
    }
  }
  return { ...(await rules()), by: 'rules' };
}

export async function digest(o, { signal, onProgress } = {}) {
  const lines = need(o);
  return both(
    async () => {
      const got = await viaModel(o, lines, {
          signal,
          onProgress: (x) => onProgress?.(x * 0.9),
          ask: '找出這段內容的重點。summary 用兩到四句話說這段在講什麼、結論是什麼；points 列 3 到 8 個最值得記住的重點，每個一句話、附它開始的時間。',
          shape: '{"summary":"…","points":[{"t":"12:30","text":"…"}]}'
        }),
        points = got
          .flatMap((g) => g.points || [])
          .map((p) => ({ t: snapTime(lines, p.t), text: String(p.text || '').trim() }))
          .filter((p) => p.text && p.t !== null);
      let summary = got
        .map((g) => g.summary)
        .filter(Boolean)
        .join('\n');
      if (got.length > 1) {
        const { complete } = await agent();
        summary = await complete({ use: 'write', system: RULE, signal, prompt: `把下面幾段摘要合成一份，三到五句話，不要分段標題：\n\n${summary}` });
      }
      if (!summary && !points.length) throw oops('模型沒有整理出內容，再試一次。', 'empty');
      return { summary: String(summary).trim(), points: points.sort((a, b) => a.t - b.t).slice(0, 24) };
    },
    () => autoDigest(lines)
  );
}
export async function chapters(o, { signal, onProgress } = {}) {
  const lines = need(o),
    all = o.duration || lines.at(-1).end;
  return both(
    async () => {
      const got = await viaModel(o, lines, {
          signal,
          onProgress,
          ask: `把內容照話題分成章節。${all < 600 ? '3 到 6' : '5 到 12'} 章左右，標題 4 到 14 個字，說這一章在講什麼。`,
          shape: '[{"t":"0:00","title":"…"}]'
        }),
        list = got
          .flatMap((g) => (Array.isArray(g) ? g : g.chapters || []))
          .map((c) => ({ t: snapTime(lines, c.t), title: String(c.title || '').trim() }))
          .filter((c) => c.title && c.t !== null)
          .sort((a, b) => a.t - b.t)
          .filter((c, i, l) => !i || c.t - l[i - 1].t > 5);
      if (list.length < 2) throw oops('模型沒有分出章節，再試一次。', 'empty');
      list[0].t = 0;
      return { chapters: list };
    },
    () => {
      const list = autoChapters(lines, all);
      if (list.length < 2) throw oops('內容太短，不用分章。', 'short');
      return { chapters: list };
    }
  );
}
/** 待辦與日程一律先用離線規則讀日期（算得準），模型只補規則沒抓到的 */
export async function plans(o, { signal } = {}) {
  const lines = need(o),
    { nlContext } = await import('../../ai/rules.mjs'),
    c = nlContext(),
    base = await findPlans(lines, c);
  return both(
    async () => {
      const got = await viaModel(o, lines, {
          signal,
          ask: '找出講的人交代要做的事、約好的時間。沒有就給空的陣列。text 用一句話寫，日期時間照原話留在句子裡（例：下週三前交實驗報告）。',
          shape: '{"tasks":[{"t":"12:30","text":"…"}],"events":[{"t":"3:10","text":"…"}]}'
        }),
        { parseSchedule } = await import('../../nl/index.mjs'),
        tasks = [...base.tasks],
        events = [...base.events],
        near = (l, t) => t !== null && l.some((x) => Math.abs(x.t - t) < 12);
      for (const g of got) {
        for (const x of g.tasks || []) {
          const t = snapTime(lines, x.t);
          if (!x.text || near(tasks, t)) continue;
          const d = parseSchedule(String(x.text), c);
          tasks.push({ title: d.title || String(x.text), due: d.date || d.due || undefined, t: t ?? 0 });
        }
        for (const x of g.events || []) {
          const t = snapTime(lines, x.t);
          if (!x.text || near(events, t)) continue;
          const d = parseSchedule(String(x.text), c);
          if (d.date) events.push({ ...d, kind: 'event', t: t ?? 0 });
        }
      }
      return { tasks: tasks.sort((a, b) => a.t - b.t), events: events.sort((a, b) => a.t - b.t) };
    },
    () => base
  );
}
/** 問這段影音 → { text, refs:[{ t, text }], by } */
export async function ask(o, q, { signal, onText } = {}) {
  const lines = need(o),
    found = answerFrom(lines, q, 4);
  return both(
    async () => {
      const [{ complete }, { wrapData }] = await Promise.all([agent(), ctx()]),
        parts = forModel(lines, 26000);
      let data = parts[0].text;
      if (parts.length > 1)
        data =
          found
            .map((f) => {
              const i = lineAt(lines, f.t);
              return forModel(lines.slice(Math.max(0, i - 6), i + 14))[0].text;
            })
            .join('…\n') || parts[0].text; // 太長就只給找到的前後文
      const text = await complete({
        use: 'write',
        system: RULE + '回答使用者的問題，先講答案。每個說法後面用 [分:秒] 標出處，時間照抄。逐字稿裡沒有的就說「影片裡沒有提到」。',
        signal,
        onText,
        prompt: `${wrapData('逐字稿：' + o.title, data)}\n\n問題：${q}`
      });
      return { text, refs: [...text.matchAll(/\[(\d+(?::\d+){1,2})\]/g)].map((m) => ({ t: snapTime(lines, m[1]) })).filter((x) => x.t !== null) };
    },
    () => (found.length ? { text: '', refs: found } : { text: '逐字稿裡沒有找到相關的段落。換幾個影片裡會說的字再問問看。', refs: [] })
  );
}
/** 翻譯逐字稿或字幕：時間不動，每一句各自對到譯文。onPart(Map<第幾句, 譯文>) 一批一批回來 */
export async function translateLines(lines, { to, from, signal, onPart, title } = {}) {
  const { translateMany, detectLang } = await import('../translate/engine.mjs'),
    src =
      from ||
      (await detectLang(
        lines
          .slice(0, 30)
          .map((x) => x.text)
          .join('\n')
      )) ||
      'en';
  if (src === to) throw oops('原文就是這個語言，不用翻譯。', 'same');
  let by = null;
  try {
    const left = await translateMany(
      lines.map((x, i) => ({ i, text: x.text })).filter((x) => x.text?.trim()),
      {
        from: src,
        to,
        signal,
        title,
        onPart: (m, b) => {
          by = b;
          onPart(m);
        }
      }
    );
    return { from: src, by, left };
  } catch (e) {
    if (e.code === 'none') throw oops('還沒有可以翻譯的方式。到 AI 中心接一個模型，或在翻譯裡下載這台裝置的語言包。', 'none');
    throw e;
  }
}

// ---------- 存進別的地方 ----------
const link = (o, t) => `#/media/${o.id}?t=${Math.floor(t)}`;
/** 做成一篇筆記：影片本身、摘要、重點、章節、自己記的筆記，時間都點得回來 */
export async function toNote(o, { parts = ['digest', 'chapters', 'marks'] } = {}) {
  const [{ createNote }, { newBlock }, { mdToBlocks }] = await Promise.all([
      import('../notes/data.mjs'),
      import('../../fmt/blocks.mjs'),
      import('../../fmt/md.mjs')
    ]),
    at = (t) => `[${clock(t)}](${link(o, t)})`,
    md = [],
    blocks = [];
  if (o.mediaType === 'audio') blocks.push(newBlock('audio', { ...(o.blobId ? { blobId: o.blobId } : { url: o.url }), title: o.title }));
  else blocks.push(newBlock('video', { ...(o.blobId ? { blobId: o.blobId } : { url: o.url }), title: o.title }));
  if (parts.includes('digest') && o.digest) {
    if (o.digest.summary) md.push(o.digest.summary);
    if (o.digest.points?.length) md.push('## 重點', o.digest.points.map((p) => `- ${at(p.t)} ${p.text}`).join('\n'));
  }
  if (parts.includes('chapters') && o.chapters?.length) md.push('## 章節', o.chapters.map((c) => `- ${at(c.t)} ${c.title}`).join('\n'));
  if (parts.includes('transcript') && o.transcript?.length) {
    const { paragraphs } = await import('./logic.mjs');
    md.push(
      '## 逐字稿',
      paragraphs(o.transcript)
        .map((p) => `${at(p.t)} ${p.who ? `**${p.who}** ` : ''}${p.items.map((x) => x.text).join('')}`)
        .join('\n\n')
    );
  }
  if (md.length) blocks.push(...mdToBlocks(md.join('\n\n')).blocks);
  if (parts.includes('marks') && o.marks?.length) {
    if (md.length) blocks.push(...mdToBlocks('## 我的筆記').blocks);
    for (const m of o.marks) {
      blocks.push(...mdToBlocks(`${at(m.t)} ${m.text || ''}`).blocks);
      if (m.image) blocks.push(newBlock('image', { blobId: m.image, caption: clock(m.t) }));
    }
  }
  const note = await createNote({ title: o.title, blocks, tags: o.tags || [], source: { type: 'media', id: o.id } }, { label: '存成筆記' });
  store.link(note.id, o.id);
  store.update(o.id, { noteId: note.id }, { undo: false });
  return note;
}
export async function toCards(o, { count = 12, signal } = {}) {
  const lines = need(o),
    { makeSpecs, createCards } = await import('../cards/index.mjs'),
    text = o.digest?.points?.length ? [o.digest.summary, ...o.digest.points.map((p) => p.text), flow(lines).text].join('\n') : flow(lines).text;
  const r = await makeSpecs(text, { count, signal });
  if (!r.specs.length) throw oops('這段內容做不出卡片，可能太短或沒有明確的說法。', 'empty');
  return {
    ...r,
    save: () =>
      createCards(r.specs, { deck: '影音 › ' + o.title.replace(/›/g, '>').slice(0, 40), skipSame: true, source: o.id, label: '做成知識卡片' })
  };
}
export async function savePlans(o, { tasks = [], events = [] }) {
  const { fromDraft } = await import('../../core/agenda.mjs');
  return store.tx(`加入 ${tasks.length + events.length} 件事`, () => {
    const ids = [];
    for (const x of tasks) {
      const t = store.create('task', { title: x.title, ...(x.due && { due: x.due }), note: `影音「${o.title}」${clock(x.t)}` });
      store.link(t.id, o.id);
      ids.push(t.id);
    }
    for (const x of events) {
      const { kind, data } = fromDraft(x),
        e = store.create(kind, data);
      store.link(e.id, o.id);
      ids.push(e.id);
    }
    return ids;
  });
}
export const stamp = (r) => ({ ...r, at: nowISO() });
