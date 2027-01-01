// 這個模組只提供處理函式。每個已開啟的存檔各自綁定服務，
// 載入模組本身不會讀取個資、寫入資料庫或呼叫模型。
export const inputs = "$s CfA DS Go Hm I$ InA KD Kl LC Of P$ Rt U7 Um Ye ZD ZE Ze _D _m _o amA bMA ec g$ hc jm l$ ms o$ of pc r$ readFileEpoch restoring saveBlocked st ywAvailableSummaries ywBurstCurrent ywCallNoteAccess ywCallNotes ywChDeps ywCorePost ywDirectRooms ywHiddenSourceMeta ywLabProviders ywMP ywMainRow ywMainSql ywMemImage ywMemLocal ywMemPut ywMemScopes ywMemStale ywMemTags ywMemWriter ywMemoryChanged ywMemoryPrefs ywMemoryReader ywMemoryReady ywMindBondSkip ywMindOn ywMindThread ywPM ywPMEpisodeList ywPMProfile ywPMSecret ywPackScope ywPriorMem ywQText ywRecallRows ywRecallVersions ywResident ywRoleIdentity ywRoleRequest ywRoleReviewRows ywScopeRole ywSessionOwner ywTakeTool ywTidyCands ywTidyKinds ywTidyPlans zA";
export function create(A, {$s, CfA, DS, Go, Hm, I$, InA, KD, Kl, LC, Of, P$, Rt, U7, Um, Ye, ZD, ZE, Ze, _D, _m, _o, amA, bMA, ec, g$, hc, jm, l$, ms, o$, of, pc, r$, readFileEpoch, restoring, saveBlocked, st, ywAvailableSummaries, ywBurstCurrent, ywCallNoteAccess, ywCallNotes, ywChDeps, ywCorePost, ywDirectRooms, ywHiddenSourceMeta, ywLabProviders, ywMP, ywMainRow, ywMainSql, ywMemImage, ywMemLocal, ywMemPut, ywMemScopes, ywMemStale, ywMemTags, ywMemWriter, ywMemoryChanged, ywMemoryPrefs, ywMemoryReader, ywMemoryReady, ywMindBondSkip, ywMindOn, ywMindThread, ywPM, ywPMEpisodeList, ywPMProfile, ywPMSecret, ywPackScope, ywPriorMem, ywQText, ywRecallRows, ywRecallVersions, ywResident, ywRoleIdentity, ywRoleRequest, ywRoleReviewRows, ywScopeRole, ywSessionOwner, ywTakeTool, ywTidyCands, ywTidyKinds, ywTidyPlans, zA}) {

const ywTidyDict = [["寶可夢", ["抓寶", "寶可夢GO"]], ["貓", ["貓咪", "主子"]], ["狗", ["狗狗", "毛孩"]], ["期末考", ["考試", "期末"]], ["考試", ["考試週"]], ["吉他", ["練琴", "彈吉他"]], ["咖啡", ["拿鐵", "咖啡廳"]], ["綠茶", ["手搖", "飲料"]], ["聖誕節", ["耶誕", "過節"]], ["生日", ["慶生"]], ["媽媽", ["家人", "老媽"]], ["搬家", ["搬去", "新家"]], ["面試", ["找工作"]], ["健身", ["運動", "重訓"]]];
const ywTidyDone = /已經|考完|結束|出院|搞定|過了|解決|完成|拿到|順利|放榜|有結果|做完|去過了/;

// 接 AI：讓模型只給建議，代號一定要是這次給它看的那幾條
const ywTidySys = `你是記憶整理師，幫角色整理它記得的、關於對方的記憶。你只提出建議，不會真的改；玩家會一條一條決定要不要接受。
只輸出 JSON，格式：
{"retag":[{"ref":"m3","kind":"event|fact|preference|promise","why":"…"}],"keywords":[{"ref":"m5","keys":["…"],"why":"…"}],"files":[{"refs":["m1","m4","m6"],"title":"…","content":"…","why":"…"}],"merges":[{"refs":["m2","m7"],"content":"…","state":"…","why":"…"}],"resolve":[{"ref":"u2 或 m8","why":"…"}]}
原則：
- retag：標籤明顯放錯才建議（喜好被標成事件、約好的事被標成事實…）。kind 只能是 event（事件）、fact（事實）、preference（喜好）、promise（約定）。
- keywords：補上對方平常會怎麼稱呼這件事（暱稱、簡稱、口語說法），每條最多 4 個、每個 8 字內，不要重複記憶裡已經有的字。
- files：同一個主題、零散的三條以上小事（例如都跟對方的貓有關），整理成一份檔案。content 用一段話把每條都寫進去，不要漏、不要編。
- merges：講的是同一件事的前後經過（例如「要面試」「面試完了」「拿到工作」），合成一條完整的敘述，state 寫現在的狀態。
- resolve：舊的「還沒解決」其實已經有結果、或很久沒再提已經過去了，才建議改回已解決。ref 用 u 開頭（未結事項）或 m 開頭（記憶）。
- why 用一句白話說明理由（30 字內）。沒有把握就不要建議，每一類最多 6 條，沒有就給空陣列。`;

function imA(e, A) {
  const t = [...e], i = [...A];
  let n = 0, s = new Array(i.length + 1).fill(0);
  for (let a = 1; a <= t.length; a++) {
    const r = new Array(i.length + 1).fill(0);
    for (let g = 1; g <= i.length; g++) t[a - 1] === i[g - 1] && t[a - 1].trim() && (r[g] = s[g - 1] + 1, r[g] > n && (n = r[g]));
    s = r;
  }
  return n;
}

function nmA(e, A, t, i, n) {
  if (!t) return false;
  const s = LC(e), a = LC(t), r = LC(i);
  if (!s || !a || a === r || r && s.includes(r)) return false;
  const g = (n.stateWords[A] ?? []).filter(Boolean).map((B) => B.toLowerCase()), I = n.otherPeople.filter(Boolean).map((B) => B.toLowerCase()).filter((B) => !g.includes(B)), C = Math.max(2, Math.min(3, [...a].length));
  for (const B of s.split(/[，,。．！!？?；;：:\n]+/u)) if (!(!B || !g.some((c) => B.includes(c))) && !I.some((c) => B.includes(c)) && (B.includes(a) || imA(B, a) >= C)) return true;
  return false;
}

function omA(e, A, t) {
  const i = e.data.tuning.facts, n = amA(e, A), s = n?.value ? n.value : null, a = U7(t, i);
  if (!_D(A) || !a) return { changed: false, previous: s };
  const r = e.now().getTime(), g = i.ttlDays[A];
  if (!n) return e.db.run("INSERT INTO user_facts(slot, value, updated_at, ttl_days, history) VALUES(?,?,?,?,'[]')", A, a, r, g), { changed: true, previous: null };
  if (LC(n.value) === LC(a)) return e.db.run("UPDATE user_facts SET updated_at = ?, ttl_days = ? WHERE slot = ?", r, g, A), { changed: false, previous: s };
  const I = [{ value: n.value, at: n.updated_at }, ...st(n.history, [])].slice(0, Math.max(0, i.historyKeep));
  return e.db.run("UPDATE user_facts SET value = ?, updated_at = ?, ttl_days = ?, history = ? WHERE slot = ?", a, r, g, JSON.stringify(I), A), { changed: true, previous: s };
}

function rmA(e, A) {
  e.db.run("DELETE FROM user_facts WHERE slot = ?", A);
}

function gmA(e, A, t, i) {
  if (!t) return 0;
  const n = e.data.tuning.facts, s = e.now().getTime(), a = e.db.all(
    `SELECT id, content, state FROM memories AS m
     WHERE retracted_at IS NULL AND resolved_at IS NULL AND pinned = 0 AND card IS NULL
       AND superseded_by IS NULL AND kind <> 'dream' AND state <> '待你同意'
       AND NOT EXISTS (SELECT 1 FROM character_facts AS f WHERE f.character_id = m.character_id AND f.slot = ?)`, A);
  let r = 0;
  for (const g of a) nmA(`${g.content}。${g.state ?? ""}`, A, t, i, n) && (e.db.run("UPDATE memories SET resolved_at = ? WHERE id = ?", s, g.id), r++);
  return r;
}

function J7(e, A, t) {
  const i = omA(e, A, t), n = i.changed && i.previous ? gmA(e, A, i.previous, t) : 0;
  return { ...i, resolved: n };
}

function ywFactEditorRows(e, characterId) {
  const rows = of(e, characterId);
  if (characterId) {
    for (const entry of e.db.all("SELECT slot, history FROM character_fact_archive WHERE character_id = ?", characterId)) {
      if (!_D(entry.slot)) continue;
      let row = rows.find(item => item.slot === entry.slot);
      if (!row) {
        row = { slot: entry.slot, label: e.data.tuning.facts.labels[entry.slot], value: "", history: [] };
        rows.push(row);
      }
      row.privateHistory = st(entry.history, []);
    }
  }
  const pending = characterId
    ? e.db.all("SELECT * FROM character_fact_suggestions WHERE character_id = ?", characterId)
    : e.db.all("SELECT * FROM user_fact_suggestions");
  for (const item of pending) {
    if (!_D(item.slot)) continue;
    let row = rows.find(entry => entry.slot === item.slot);
    if (!row) {
      row = { slot: item.slot, label: e.data.tuning.facts.labels[item.slot], value: "", history: [] };
      rows.push(row);
    }
    row.suggestion = item.value;
    row.suggestedAt = item.suggested_at;
  }
  return rows;
}

function ywEditFact(e, slot, value, characterId, scope) {
  e.db.tx(() => {
    if (value !== undefined && characterId && scope === "character") {
      const previous = e.db.get("SELECT * FROM character_facts WHERE character_id = ? AND slot = ?", characterId, slot);
      if (value === null) {
        e.db.run("DELETE FROM character_facts WHERE character_id = ? AND slot = ?", characterId, slot);
      } else {
        const config = e.data.tuning.facts;
        const archive = e.db.get("SELECT history FROM character_fact_archive WHERE character_id = ? AND slot = ?", characterId, slot);
        const history = st(previous?.history ?? archive?.history, []);
        if (archive && history.length && LC(history[0].value) === LC(value)) history.shift();
        if (archive) e.db.run("DELETE FROM character_fact_archive WHERE character_id = ? AND slot = ?", characterId, slot);
        if (previous && LC(previous.value) !== LC(value)) history.unshift({ value: previous.value, at: previous.updated_at });
        e.db.run("INSERT OR REPLACE INTO character_facts(character_id,slot,value,updated_at,ttl_days,history) VALUES(?,?,?,?,?,?)",
          characterId, slot, value, e.now().getTime(), config.ttlDays[slot], JSON.stringify(history.slice(0, config.historyKeep)));
      }
    } else if (value === null) rmA(e, slot);
    else if (value !== undefined) {
      J7(e, slot, value);
      if (characterId && scope === "shared") {
        const prior = e.db.get("SELECT * FROM character_facts WHERE character_id = ? AND slot = ?", characterId, slot);
        if (prior) {
          const history = [{ value: prior.value, at: prior.updated_at }, ...st(prior.history, [])];
          e.db.run("INSERT OR REPLACE INTO character_fact_archive(character_id,slot,history) VALUES(?,?,?)",
            characterId, slot, JSON.stringify(history.slice(0, e.data.tuning.facts.historyKeep)));
          e.db.run("DELETE FROM character_facts WHERE character_id = ? AND slot = ?", characterId, slot);
        }
      }
    }
    if (characterId) e.db.run("DELETE FROM character_fact_suggestions WHERE character_id = ? AND slot = ?", characterId, slot);
    else e.db.run("DELETE FROM user_fact_suggestions WHERE slot = ?", slot);
  });
  return ywFactEditorRows(e, characterId);
}

// The memory window only needs the selected actor's settings. Neither
// its picker nor its timeline needs inbox rows, provider keys or images
// from the rest of the character library. Never call Rt or ZD here.
function ywMemoryHall(e, actor, direct) {
  const { memoryPrefs, persona, personality, occupation, background, relation, speech } = actor.data;
  const rel = _o(e, actor.id, false);
  let mock = false;
  try { mock = e.llm.providerStatus("group")?.active?.provider === "mock"; } catch {}
  return {
    characterId: actor.id, roleStamp: ywRoleIdentity(e).get(actor.id), conversationId: direct?.id ?? null, mock,
    data: { memoryPrefs, persona, personality, occupation, background, relation,
      speech: { callUser: speech?.callUser, notes: speech?.notes, catchphrases: speech?.catchphrases, length: speech?.length } },
    facts: ywFactEditorRows(e, actor.id),
    relationship: { days: bMA(e, actor.id), log: rel?.enabled ? CfA(rel, e.data.tuning.relationship.logView) : [] }
  };
}

function ywTidyCut(t, n) {
  const a = [...String(t ?? "").replace(/\s+/g, " ").trim()];
  return a.length > n ? a.slice(0, n - 1).join("") + "…" : a.join("");
}

// 示範模式：固定規則
function ywTidyDemo(C) {
  const out = [], M = ywMindOn(), near = (a, b) => {
    try {
      return M && M.pm ? M.pm.near(a, b, 0.5) : false;
    } catch {
      return false;
    }
  };
  for (const m of C.mems) {
    const t = m.content;
    if (m.kind !== "preference" && /喜歡|討厭|愛吃|愛喝|不吃|最愛|受不了/.test(t) && !/約好|答應/.test(t)) out.push({ type: "tag", mem: m.id, to: "preference", why: "講的是喜歡或不喜歡的東西" });
    else if (m.kind !== "promise" && /約好|答應|說好要|說定/.test(t)) out.push({ type: "tag", mem: m.id, to: "promise", why: "這是你們約好的事" });
  }
  for (const m of C.mems) {
    const hit = ywTidyDict.find(([w, ks]) => m.content.includes(w) && ks.some((k) => !m.content.includes(k) && !(m.keys || []).includes(k)));
    hit && out.push({ type: "keys", mem: m.id, keys: hit[1].filter((k) => !m.content.includes(k) && !(m.keys || []).includes(k)), why: `平常可能會說「${hit[1][0]}」，加上之後聊到時想得起來` });
  }
  const used = new Set();
  for (const [w] of ywTidyDict) {
    const g = C.mems.filter((m) => !used.has(m.id) && (m.kind === "fact" || m.kind === "preference") && m.content.includes(w));
    if (g.length < 3) continue;
    g.forEach((m) => used.add(m.id));
    out.push({ type: "file", mems: g.map((m) => m.id), title: `關於${w}`, content: `關於${w}：` + g.map((m) => m.content.replace(/^對方(的)?/, "").replace(/[。！!]+$/, "")).join("；"), why: `${g.length} 條零散的小事都跟${w}有關，整理成一份比較好找` });
  }
  const ev = C.mems.filter((m) => !used.has(m.id) && (m.kind === "event" || m.kind === "promise"));
  for (let a = 0; a < ev.length; a++) {
    if (used.has(ev[a].id)) continue;
    const g = [ev[a], ...ev.slice(a + 1).filter((b) => !used.has(b.id) && near(ev[a].content, b.content))];
    if (g.length < 2) continue;
    g.forEach((m) => used.add(m.id));
    const s = [...g].sort((x, y) => x.createdAt - y.createdAt), last = s[s.length - 1];
    out.push({ type: "merge", mems: s.map((m) => m.id), content: s.map((m) => m.content.replace(/[。！!]+$/, "")).join("，後來") .slice(0, 480), state: last.state || "", why: "講的是同一件事的前後，合成一條比較清楚" });
  }
  for (const u of C.loops) {
    const later = C.mems.find((m) => ywTidyDone.test(m.content + m.state) && (near(u.content, m.content) || ywMindOn()?.terms?.(u.content).some((w) => w.length >= 2 && m.content.includes(w) && !/對方|已經|還在|現在/.test(w))));
    const old = Date.now() - (u.createdAt || 0) > 30 * 864e5;
    later ? out.push({ type: "resolve", loop: u.id, why: `後來記下「${ywTidyCut(later.content, 24)}」，看起來已經有結果了` }) : old && out.push({ type: "resolve", loop: u.id, why: "記下超過一個月了，之後都沒再提，可能已經過去了" });
  }
  for (const m of C.mems) {
    if (m.resolved || !/還沒|在等|準備中|還在考慮/.test(m.state)) continue;
    const later = C.mems.find((x) => x.id !== m.id && x.createdAt > m.createdAt && ywTidyDone.test(x.content + x.state) && near(m.content, x.content));
    later && out.push({ type: "resolve", mem: m.id, why: `後來記下「${ywTidyCut(later.content, 24)}」，這件事已經是過去式了` });
  }
  return out;
}

function ywTidyFromAi(C, p) {
  const out = [], mm = (r) => C.mref.get(String(r ?? "").replace(/[\[\]\s]/g, "")) || null, arr = (x) => Array.isArray(x) ? x.slice(0, 6) : [], why = (x) => ywTidyCut(x && x.why, 40);
  for (const x of arr(p.retag)) {
    const m = mm(x && x.ref);
    m && typeof x.kind==="string" && Object.hasOwn(ywTidyKinds,x.kind) && x.kind !== m.kind && out.push({ type: "tag", mem: m.id, to: x.kind, why: why(x) });
  }
  for (const x of arr(p.keywords)) {
    const m = mm(x && x.ref), ks = [...new Set((Array.isArray(x && x.keys) ? x.keys : []).map((k) => ywTidyCut(k, 8)).filter((k) => k && !(m?.keys || []).includes(k)))].slice(0, 4);
    m && ks.length && out.push({ type: "keys", mem: m.id, keys: ks, why: why(x) });
  }
  for (const [k, t] of [["files", "file"], ["merges", "merge"]]) for (const x of arr(p[k])) {
    const ms = [...new Set((Array.isArray(x && x.refs) ? x.refs : []).map(mm).filter(Boolean))], c = ywTidyCut(x && x.content, 480);
    ms.length >= 2 && c && out.push({ type: t, mems: ms.map((m) => m.id), title: t === "file" ? ywTidyCut(x.title, 16) || "整理好的檔案" : "", content: c, state: t === "merge" ? ywTidyCut(x.state, 60) : "", why: why(x) });
  }
  for (const x of arr(p.resolve)) {
    const r = String(x && x.ref || "").replace(/[\[\]\s]/g, ""), u = C.uref.get(r), m = !u && mm(r);
    u ? out.push({ type: "resolve", loop: u.id, why: why(x) }) : m && !m.resolved && out.push({ type: "resolve", mem: m.id, why: why(x) });
  }
  return out;
}

// 給畫面看的：每條建議附上它動到的原文
function ywTidyView(C, items) {
  const byId = new Map(C.mems.map((m) => [m.id, m])), loopBy = new Map(C.loops.map((u) => [u.id, u])), seen = new Set(), out = [];
  for (const it of items) {
    const key = JSON.stringify([it.type, it.mem || it.loop || (it.mems || []).join(","), it.to || ""]);
    if (seen.has(key)) continue;
    seen.add(key);
    const refs = (it.mems || (it.mem ? [it.mem] : [])).map((id) => byId.get(id)).filter(Boolean).map((m) => ({ id: m.id, text: ywTidyCut(m.content, 80), kind: ywTidyKinds[m.kind] || "記憶" }));
    it.loop && loopBy.get(it.loop) && refs.push({ id: it.loop, text: ywTidyCut(loopBy.get(it.loop).content, 80), kind: "還沒解決" });
    if (!refs.length) continue;
    const m0 = it.mem ? byId.get(it.mem) : null;
    out.push({ ...it, id: `t${out.length + 1}`, refs, from: it.type === "tag" && m0 ? ywTidyKinds[m0.kind] || m0.kind : void 0, toName: it.type === "tag" ? ywTidyKinds[it.to] : void 0 });
    if (out.length >= 30) break;
  }
  return out;
}

// The preview owns its proposal until dismissal or confirmation. Hold
// only referenced records, never the candidate set or the model request.
function holdProposal(id, proposal, signal) {
  if (signal?.aborted) throw new ZE("已停止整理");
  const lifetime=30*60*1000;
  for (const old of ywTidyPlans.values())
    if (proposal.at-old.at>lifetime || proposal.owner!==old.owner || proposal.db!==old.db) old.discard();
  while (ywTidyPlans.size>=24) ywTidyPlans.values().next().value.discard();
  function discard() {
    clearTimeout(timer);
    signal?.removeEventListener("abort",discard);
    if (ywTidyPlans.get(id)===proposal) ywTidyPlans.delete(id);
  }
  const timer=setTimeout(discard,lifetime);
  proposal.discard=discard;
  ywTidyPlans.set(id,proposal);
  signal?.addEventListener("abort",discard,{once:true});
}
function proposalIds(it) {
  return it.mems || (it.mem ? [it.mem] : []);
}
async function ywTidyPlan(e, cid, signal) {
  const ch = zA(e.db,cid,"data");
  if (!ch) throw new ZE("找不到這位角色");
  const owner=ywSessionOwner(), db=e.db, lease=ywRoleIdentity(e).lease(cid);
  if (!lease || !ywMemoryReady(e,cid)) throw new ZE("存檔已變動，請重新整理");
  const C = ywTidyCands(e, cid), B = e.llm.get({ characterId: cid }), mock = !B || B.name === "mock";
  let raw = [];
  if (C.mems.length || C.loops.length) {
    if (mock) raw = ywTidyDemo(C);
    else {
      // One task owns one reader. Both dismissal and source revocation
      // stop the provider. A late result cannot publish an abandoned plan.
      const controller=new AbortController(), read=ywMemoryReader(e,cid,controller);
      const cancel=()=>controller.abort();
      let stop;
      const stopped=new Promise(resolve=>{stop=()=>resolve(null)});
      read.signal.addEventListener("abort",stop,{once:true});
      signal?.addEventListener("abort",cancel,{once:true});
      try {
        if (signal?.aborted) { cancel(); throw new ZE("已停止整理"); }
        const task=B.stream({ signal:read.signal, purpose: "task", maxTokens: 2e3, system: ywTidySys, messages: [{ role: "user", content: `角色：${ch.name}
今天：${Ye(e.now())}

記憶：
${[...C.mref].map(([r, m]) => `- [${r}]（${ywTidyKinds[m.kind] || m.kind}）${ywTidyCut(m.content, 140)}${m.state ? `（現在：${ywTidyCut(m.state, 40)}）` : ""}${m.keys?.length ? `〔關鍵詞：${m.keys.join("、")}〕` : ""}${m.resolved ? "〔過去式〕" : ""}（${Ye(new Date(m.createdAt))}記下）`).join("\n") || "（無）"}

還沒解決的事：
${[...C.uref].map(([r, u]) => `- [${r}] ${ywTidyCut(u.content, 100)}（${Ye(new Date(u.createdAt))}記下）`).join("\n") || "（無）"}` }], mock: { kind: "extract" } });
        const txt=await Promise.race([task,stopped]);
        if (read.signal.aborted) throw new ZE("已停止整理");
        const p=ms(txt||"");
        if (!p || typeof p != "object") throw new ZE("AI 給的整理建議看不懂，再試一次");
        raw = ywTidyFromAi(C, p);
      } finally {
        signal?.removeEventListener("abort",cancel);
        read.signal.removeEventListener("abort",stop);
        read.close();
        if (!read.current()) throw new ZE("記憶已變動，請重新整理");
      }
    }
  }
  if(owner!==ywSessionOwner() || !lease.current())throw new ZE("帳號或角色已變更，請重新整理");
  const items = ywTidyView(C, raw), planId = Ze("tp_");
  const refs=new Set(items.flatMap(proposalIds));
  const loops=new Set(items.filter(it=>it.loop).map(it=>it.loop));
  holdProposal(planId,{cid,db,owner,lease,items,at:e.now().getTime(),
    originals:new Map(C.mems.filter(m=>refs.has(m.id)).map(m=>[m.id,m])),
    loops:new Map(C.loops.filter(u=>loops.has(u.id)).map(u=>[u.id,u.content]))
  },signal);
  return {mock,planId,items};
}

// 幾條合成一條：圖留第一張；範圍全部一樣才沿用，不一樣就收回成只有 TA，不會因為整理多給人看
function ywMergeKeep(list) {
  const pic = list.find((m) => m.image), key = (m) => JSON.stringify([m.scope, m.scopeTo, m.scopeRoles]), same = list.every((m) => key(m) === key(list[0]));
  return { image: pic?.image, imageName: pic?.imageName, scope: same ? list[0].scope : "", scopeTo: same ? list[0].scopeTo : [], scopeRoles:same ? list[0].scopeRoles : undefined };
}

function ywTidyApply(e, cid, planId, accept) {
  const P = ywTidyPlans.get(String(planId || ""));
  if (!P || P.cid!==cid || P.owner!==ywSessionOwner() || P.db!==e.db)
    throw new ZE("這份建議過期了，重新整理一次");
  if (!P.lease.current() || !ywMemoryReady(e,cid) || e.now().getTime()-P.at>18e5) {
    P.discard();
    throw new ZE("這份建議過期了，重新整理一次");
  }
  const locks=ywMemLocal(cid).locks || {}, retired=[], replacements=[];
  const enabled=ywMP(e,cid).longTerm;
  const want = new Set(Array.isArray(accept) ? accept.map(String) : []), now = e.now().getTime(), done = [], skipped = [];
  // Check live visibility inside each transaction. A merge needs a single
  // authorised read, preserving the proposed order (including its first image).
  function fresh(m,id) {
    const before=P.originals.get(id);
    return m && before && !locks[id] && !ywMemStale(m,before) &&
      JSON.stringify(m.keys)===JSON.stringify(before.keys) ? m : null;
  }
  const live=id=>fresh(enabled && ywRecallRows(e,cid,[id])[0],id);
  const remaining=new Map();
  const selected=P.items.filter(it=>want.has(it.id));
  for (const it of selected) for (const id of proposalIds(it))
    remaining.set(id,(remaining.get(id)||0)+1);
  for (const it of selected) {
    for (const id of proposalIds(it)) remaining.set(id,remaining.get(id)-1);
    try {
      const update=e.db.tx(()=>{
        if (it.type === "tag") {
          const m = live(it.mem);
          if (!m) throw 0;
          e.db.run("UPDATE memories SET kind = ? WHERE id = ?", it.to, m.id);
        } else if (it.type === "keys") {
          const m = live(it.mem);
          if (!m) throw 0;
          e.db.run("UPDATE memories SET kwords = ? WHERE id = ?", JSON.stringify([...new Set([...m.keys || [], ...it.keys])].slice(0, 8)), m.id);
        } else if (it.type === "file" || it.type === "merge") {
          if (!enabled) throw 0;
          const current=new Map(ywRecallRows(e,cid,it.mems).map(m=>[m.id,m]));
          const ms2=it.mems.map(id=>fresh(current.get(id),id));
          if (ms2.some((m) => !m)) throw 0;
          const last = [...ms2].sort((a, b) => b.createdAt - a.createdAt)[0], kind = it.type === "file" ? (ms2.every((m) => m.kind === "preference") ? "preference" : "fact") : last.kind;
          const nw = $s(e, cid, { content: it.content, state: it.state || (it.type === "merge" ? last.state : ""), kind, importance: Math.max(...ms2.map((m) => m.importance)), pinned: ms2.some((m) => m.pinned), source: "user", at: last.createdAt, title: it.type === "file" ? it.title : "", ...ywMergeKeep(ms2) });
          if (!nw || !nw.id || nw.id === "mem_off") throw 0;
          e.db.run("UPDATE memories SET kwords = ? WHERE id = ?", JSON.stringify([...new Set(ms2.flatMap((m) => m.keys || []))].slice(0, 8)), nw.id);
          for (const m of ms2) e.db.run("UPDATE memories SET retracted_at = ?, superseded_by = ?, fix_kind = 'tidy', fixed_at = ? WHERE id = ?", now, nw.id, now, m.id);
          return {from:ms2.map(m=>m.id), to:nw.id};
        } else if (it.type === "resolve") {
          if (it.loop) {
            if (!enabled || !P.loops.has(it.loop) || pc(e,cid,false,[it.loop])[0]?.content!==P.loops.get(it.loop)) throw 0;
            jm(e, it.loop);
          } else {
            const m = live(it.mem);
            if (!m) throw 0;
            o$(e, m.id, true);
          }
        } else throw 0;
        return null;
      });
      // Only subsequent accepted edits can need the new snapshot.
      if (it.mem && remaining.get(it.mem)>0) {
        const row=e.db.get("SELECT * FROM memories WHERE id=? AND character_id=?",it.mem,cid);
        if(row)P.originals.set(it.mem,ec(row));
      }
      if (update) {
        retired.push(...update.from);
        replacements.push(update);
      }
      done.push(it.id);
    } catch (x) {
      x && console.warn("[tidy]", x && x.message), skipped.push(it.id);
    }
  }
  P.discard();
  if(done.length)ywMemoryChanged(e,cid,retired);
  return {done:done.length,skipped,replacements};
}

function ywClearDirectEpisodes(db, id) {
  for (const row of ywDirectRooms(db,id)) {
    db.run("DELETE FROM settings WHERE key = ?", `mind:ep:${row.id}`);
    db.run("DELETE FROM settings WHERE key = ?", `mind:stale:${row.id}`);
    db.run("DELETE FROM settings WHERE key = ?", `mind:sources:${row.id}`);
    db.run("DELETE FROM threads WHERE conversation_id = ?", row.id);
  }
}

function ywMemHard(e, id, owner) {
  // Keep the entire SQLite mutation synchronous. No vector work or event
  // publication can escape a failed source edit, trigger or final COMMIT.
  return e.db.tx(() => {
    const rows = e.db.all(`WITH RECURSIVE versions(id) AS (
      SELECT id FROM memories WHERE id=? AND character_id=?
      UNION
      SELECT m.id FROM memories m JOIN versions v ON m.superseded_by=v.id
      WHERE m.character_id=?
    ) SELECT m.id,m.content,m.source_message_id,
      (SELECT json_group_array(message_id) FROM memory_inputs WHERE memory_id=m.id) AS inputs
      FROM versions v JOIN memories m ON m.id=v.id`, id, owner, owner);
    const ids=rows.map(row=>row.id);
    if (!ids.length) throw new Error("找不到記憶版本");
    e.db.run("DELETE FROM memories WHERE character_id=? AND id IN (SELECT value FROM json_each(?))",
      owner,JSON.stringify(ids));
    if (e.db.get("SELECT changes() AS n").n!==ids.length) throw new Error("版本清理未完成");
    if(e.db.get("SELECT 1 FROM memory_inputs WHERE memory_id IN (SELECT value FROM json_each(?)) LIMIT 1",JSON.stringify(ids)))
      throw new Error("來源連結未完整移除");
    const cleanup=ywMemForgetSrc(e,rows.flatMap(row=>[row.source_message_id,...JSON.parse(row.inputs)]),owner);
    ywPMForget(e,owner,[...new Set(rows.map(row=>row.content).filter(Boolean))],cleanup.visible,new Set(ids));
    return {ids,cleanup};
  });
}

// Keep the chat itself. Only mark a source if this character belongs to
// the room. A broken/foreign link can have a stale vector for this owner,
// but must never grant access to somebody else's message or index.
function ywMemForgetSrc(e, srcIds, owner) {
  const ids=[...new Set(srcIds.filter(Boolean).map(String))];
  const cleanup={visible:new Set(),refresh:new Set(),byOwner:new Map()};
  const forOwner=cid=>{
    if(!cleanup.byOwner.has(cid))cleanup.byOwner.set(cid,{messages:new Set(),memories:new Set()});
    return cleanup.byOwner.get(cid);
  };
  if (!ids.length) return cleanup;
  for (const id of ids) forOwner(owner).messages.add(id);
  const rows=e.db.all(`SELECT m.id,m.conversation_id,m.meta,c.members
    FROM json_each(?) wanted CROSS JOIN messages m ON m.id=wanted.value
    JOIN conversations c ON c.id=m.conversation_id
    WHERE c.type IN ('direct','group') AND CASE WHEN json_valid(c.members) THEN
      json_type(c.members)='array' AND (c.type='group' OR json_array_length(c.members)=1)
      AND EXISTS(SELECT 1 FROM json_each(c.members) WHERE value=?) END`,JSON.stringify(ids),owner);
  const mark=[];
  for(const row of rows) {
    cleanup.visible.add(row.id);
    for(const cid of JSON.parse(row.members)) {
      if(typeof cid==="string" && cid && cid!=="user")forOwner(cid).messages.add(row.id);
    }
    const meta=row.meta==null ? {} : JSON.parse(row.meta);
    if(!meta||typeof meta!=="object"||Array.isArray(meta))throw new Error("訊息附加資料無效");
    if(meta.noMem)continue;
    mark.push(row.id);
    cleanup.refresh.add(row.conversation_id);
  }
  if (mark.length) {
    e.db.run(`UPDATE messages SET meta=json_set(COALESCE(meta,'{}'),'$.noMem',?,'$.forgot',json('true'))
      WHERE id IN (SELECT value FROM json_each(?))`, Math.max(1,e.now().getTime()),JSON.stringify(mark));
    if(e.db.get("SELECT changes() AS n").n!==mark.length)throw new Error("來源標記未完成");
  }
  if (rows.length) {
    // A shared message can have more than one derived memory. Preserve other
    // records for management, but retire all their now-ineligible vectors.
    for (const row of e.db.all(`SELECT character_id,id FROM memories
      WHERE source_message_id IN (SELECT value FROM json_each(?))
      UNION SELECT m.character_id,m.id FROM json_each(?) src CROSS JOIN memory_inputs mi ON mi.message_id=src.value
        CROSS JOIN memories m ON m.id=mi.memory_id`,JSON.stringify([...cleanup.visible]),JSON.stringify([...cleanup.visible]))) {
      forOwner(row.character_id).memories.add(row.id);
    }
  }
  return cleanup;
}

// 你在記憶館改的標題、概述、標籤、可見範圍、圖片：先檢查，不合格就照實說，不會悄悄改短或丟掉
function ywMemPatch(e, cid, E, current) {
  const extra = {}, bad = (error, status = 400) => ({ error, status });
  for (const [k, name, max] of [["title", "標題", 24], ["brief", "概述", 80], ["imageName", "圖片名字", 24]]) {
    if (E[k] === undefined) continue;
    if (typeof E[k] !== "string" || [...E[k].trim()].length > max) return bad(`${name}請填寫 ${max} 字以內`);
    if (ywPMSecret(E[k]) === null) return bad(`${name}看起來有密碼、卡號、金鑰或證件號碼，為了安全不會寫進記憶`);
    extra[k] = E[k].trim();
  }
  if (E.keys !== undefined) {
    if (!Array.isArray(E.keys) || E.keys.length > 8 || E.keys.some((k) => typeof k !== "string" || !k.trim() || [...k.trim()].length > 12)) return bad("標籤最多 8 個，每個 12 字以內");
    if (E.keys.some((k) => ywPMSecret(k) === null)) return bad("標籤看起來有密碼、卡號、金鑰或證件號碼，為了安全不會寫進記憶");
    extra.keys = ywMemTags(E.keys);
  }
  if (E.image !== undefined) {
    if (E.image && !ywMemImage(E.image)) return bad("圖片要先上傳，記憶只記圖片的位置");
    extra.image = ywMemImage(E.image);
    if (E.imageName === undefined && !extra.image) extra.imageName = "";
  }
  if (E.scope !== undefined) {
    if (!ywMemScopes.includes(E.scope)) return bad("請重新選擇可見範圍");
    const to = E.scope === "some" ? [...new Set(Array.isArray(E.scopeTo) ? E.scopeTo.filter((x) => typeof x === "string") : [])] : [];
    const roles=[];
    if (E.scope==="some") {
      if (!to.length || to.length>60) return bad("請重新選擇看得到這條記憶的角色");
      const rows=ywRoleReviewRows(e.db,to,false);
      for(const id of to){
        const ch=id!==cid && zA(e.db,id);
        if(!ch || ch.kind==="npc")return bad("請重新選擇看得到這條記憶的角色");
        const stamp=rows.get(id)?.scope;
        if(!ywScopeRole(e,id,stamp,E.scopeRoles))return bad("接收角色已變更，請重新開啟記憶館再選擇",409);
        if(stamp.revision)roles.push({id,roleStamp:stamp});
      }
    }
    const changed = !current || current.scope !== E.scope ||
      JSON.stringify([...current.scopeTo].sort()) !== JSON.stringify([...to].sort()) ||
      JSON.stringify(current.scopeRoles||[])!==JSON.stringify(roles);
    if (changed && (E.scope === "some" || E.scope === "all")) {
      if (!ywMP(e, cid).share) return bad("要先在「記憶管理」打開「跨角色記憶共享」", 403);
    }
    if (changed) extra.scope = E.scope, extra.scopeTo = to, extra.scopeRoles=roles;
  }
  return { extra };
}

function ywMemPatchRow(e, id, x) {
  const set = [], args = [], put = (c, v) => { set.push(`${c}=?`), args.push(v); };
  "title" in x && put("title", x.title || null), "brief" in x && put("brief", x.brief || null), "keys" in x && put("kwords", JSON.stringify(x.keys));
  "scope" in x && (put("scope", x.scope || null), put("scope_to", x.scope === "some" ? ywPackScope(x.scopeTo,x.scopeRoles) : null));
  "image" in x && put("image", x.image || null), "imageName" in x && put("image_name", x.imageName || null);
  set.length && e.db.run(`UPDATE memories SET ${set.join(", ")} WHERE id=?`, ...args, id);
}

function ywMindLoopView(e, A) {
  const M = ywMindOn(), t = pc(e, A, true);
  try {
    return M ? M.loops(t, e.now().getTime()) : t;
  } catch {
    return t;
  }
}

function ywMindBondView(e, A, actor) {
  const M = ywMindOn(), t = actor || zA(e.db, A, "data");
  if (!M || !t || !hc(t) || ywMindBondSkip(t)) return null;
  try {
    const i = e.db.getSetting(`mind:bond:${A}`, null);
    return M.bondValid(i) ? M.bondView(i, e.now().getTime()) : null;
  } catch {
    return null;
  }
}

// Remove stored derivatives in the same transaction. Never revoke diary
// access or reset a user's attempt count when clearing old questions.
function ywForgetReaderCaches(e,cid,ids=null,sources=null) {
  const key=InA(cid), saved=e.db.getSetting(key,null);
  if (saved?.quiz && typeof saved.quiz==="object") {
    const entries=Object.entries(saved.quiz);
    const keep=entries.filter(([,q])=>ids && !ids.has(q?.sourceId));
    if (keep.length!==entries.length) {
      e.db.setSetting(key,{...saved,quiz:Object.fromEntries(keep)});
      if (e.db.get("SELECT changes() AS n").n!==1) throw new Error("日記題目清理未完成");
    }
  }
  const doc=_m(Hm(e,cid)), pool=doc?.thoughts;
  if (!pool || typeof pool!=="object") return;
  const hooks=sources?.size ? new Set(e.db.all(`SELECT id FROM unresolved WHERE character_id=?
    AND source_message_id IN (SELECT value FROM json_each(?))`,cid,JSON.stringify([...sources])).map(x=>x.id)) : null;
  let changed=false;
  for (const field of ["fleeting","lingering"]) {
    if (!Array.isArray(pool[field])) continue;
    const keep=pool[field].filter(item=>{
      if (item?.source==="memory") return ids && !ids.has(item.sourceId);
      return item?.source!=="hook" || !hooks?.has(item.sourceId);
    });
    if (keep.length!==pool[field].length) {
      pool[field]=keep;
      changed=true;
    }
  }
  if (changed) {
    P$(e,cid,JSON.stringify(doc),e.now().getTime());
    if (e.db.get("SELECT changes() AS n").n!==1) throw new Error("記憶話題清理未完成");
  }
}

function ywPMForget(e, A, list, sources=new Set(), ids=new Set()) {
  ywForgetReaderCaches(e,A,ids,sources);
  const db=e.db,P=ywPM(),M=ywMindOn();
  // Avoid replacing every footprint once per version, including rows that
  // have not changed. Process bounded pages in a stable order. Longest
  // first prevents a short older phrase leaving a suffix of the new one.
  list.sort((a,b)=>b.length-a.length);
  let cursor;
  while (list.length) {
    const rows=db.all(`SELECT rowid AS pos,detail FROM footprints WHERE character_id=?
      AND kind='memory' AND detail IS NOT NULL`+(cursor===undefined?"":" AND rowid>?")+
      " ORDER BY rowid LIMIT 128",A,...(cursor===undefined?[]:[cursor]));
    const edits=[];
    for (const row of rows) {
      let detail=row.detail;
      for (const text of list) if(detail.includes(text))detail=detail.replaceAll(text,"（已忘記的事）");
      if(detail!==row.detail)edits.push([row.pos,detail]);
    }
    if (edits.length) {
      db.run(`UPDATE footprints SET detail=json_extract(edit.value,'$[1]')
        FROM json_each(?) AS edit WHERE footprints.rowid=json_extract(edit.value,'$[0]')
        AND character_id=? AND kind='memory'`,JSON.stringify(edits),A);
      if(db.get("SELECT changes() AS n").n!==edits.length)throw new Error("足跡清理未完成");
    }
    if (rows.length<128)break;
    cursor=rows.at(-1).pos;
  }
  const uses=ids=>Array.isArray(ids)&&ids.some(id=>sources.has(id));
  const about=text=>list.some(old=>M?M.dependsOn(text,old,""):text.includes(old));
  for(const {id} of ywDirectRooms(db,A)) {
    globalThis.YWChapters?.forget(e,ywChDeps,id,about,sources);   // 你封好的章節裡提到這件事：先收著、不帶給 TA，等你看過
    // New summaries record actual source IDs. A paraphrase can share no
    // words with the original. Keep the legacy text check for older rows.
    const key=`mind:ep:${id}`, days=db.getSetting(key,[]);
    if(Array.isArray(days) && days.length) {
      let keep=days.filter(day=>!uses(day?.sources));
      if(P)for (const text of list) {
        if(!keep.length)break;
        keep=P.epForget(keep,text);
      }
      if(keep.length!==days.length)db.setSetting(key,keep);
    }
    const linked=`mind:sources:${id}`;
    const thread=db.get("SELECT summary FROM threads WHERE conversation_id=?",id);
    if(uses(db.getSetting(linked,null)) || (thread&&M&&list.some(text=>M.dependsOn(thread.summary,text,"")))) {
      db.run("DELETE FROM threads WHERE conversation_id=?",id);
      db.run("DELETE FROM settings WHERE key IN (?,?)",linked,`mind:stale:${id}`);
    }
  }
}

// 回看想起了什麼：最近的思路卡片裡「想起了」哪幾條、為什麼。只讀當時真的記下來的，舊卡片沒寫原因就留空。
function ywRecallLog(e, cid, limit=40) {
  const db=e.db;
  // Select only the owner's main-thread switch, using idx_direct_members.
  // Keep portraits and full settings out of this read. A missing character
  // and a character without a main thread are different results.
  const main=db.get(`SELECT (SELECT CASE WHEN json_valid(settings)
    THEN json_type(settings,'$.think') END FROM conversations
    WHERE type='direct' AND members=? AND ${ywMainSql}) AS thinking
    FROM characters WHERE id=?`,JSON.stringify([cid]),cid);
  if (!main) return null;
  const rooms=ywDirectRooms(db,cid,true).map(r=>r.id);
  if (!rooms.length) return {list:[],on:true};
  // Find the immediate user row before applying privacy. A private
  // message leaves an empty preview, never a quote from an older turn.
  // Read at most one page of row ids per room, then merge those pages.
  // A global ORDER BY over all branches visits every old card before it
  // can apply the limit. Keep their JSON and media out of the sort.
  const rows=db.all(`WITH recent AS MATERIALIZED (
    SELECT pos.value AS pos, m.conversation_id, m.created_at
    FROM json_each(?) room
    CROSS JOIN json_each((
      SELECT json_group_array(rid) FROM (
        SELECT t.rowid rid FROM messages t
        LEFT JOIN turns v ON v.id=t.turn_id AND v.conversation_id=t.conversation_id
        WHERE t.conversation_id=room.value AND t.kind='thinking' AND t.deleted_at IS NULL
          AND t.sender=? AND (t.turn_id IS NULL OR t.variant=v.active_variant)
          AND CASE WHEN json_valid(t.meta) THEN json_array_length(t.meta,'$.mems')>0 END
          AND NOT (${ywHiddenSourceMeta("t.meta")})
        ORDER BY t.created_at DESC,t.rowid DESC LIMIT ?
      )
    )) pos
    CROSS JOIN messages m ON m.rowid=pos.value
    ORDER BY m.created_at DESC, pos.value DESC LIMIT ?
  )
  SELECT card.id,r.created_at,
    json_extract(card.meta,'$.mems','$.memIds','$.memWhy','$.memMark') AS evidence,u.kind,
    CASE WHEN u.kind='image' THEN NULL
      WHEN u.kind='voice' AND (lower(substr(u.content,1,5))='data:' OR length(json_extract(u.meta,'$.transcript'))>0) THEN NULL
      ELSE substr(u.content,1,1024) END AS content,
    CASE WHEN u.kind IS NOT NULL THEN json_array(
      CASE WHEN u.kind='image' THEN json_extract(u.meta,'$.video') NOT IN (0,'') END,
      CASE WHEN u.kind='image' THEN substr(json_extract(u.meta,'$.caption'),1,1024) END,
      CASE WHEN u.kind='image' THEN substr(json_extract(u.meta,'$.ocr'),1,1024) END,
      CASE WHEN u.kind='voice' THEN substr(json_extract(u.meta,'$.transcript'),1,1024) END
    ) END AS preview
  FROM recent r CROSS JOIN messages card ON card.rowid=r.pos
  LEFT JOIN messages u ON u.rowid=(
    SELECT q.rowid FROM messages q
    WHERE q.conversation_id=r.conversation_id AND q.sender='user' AND q.deleted_at IS NULL
      AND q.kind IN ('text','voice','image') AND q.created_at<=r.created_at
      AND (q.created_at<r.created_at OR q.rowid<r.pos)
      AND (q.turn_id IS NULL OR q.variant=(SELECT active_variant FROM turns
        WHERE id=q.turn_id AND conversation_id=q.conversation_id))
    ORDER BY q.created_at DESC,q.rowid DESC LIMIT 1
  ) AND NOT (${ywHiddenSourceMeta("u.meta")})
  ORDER BY r.created_at DESC,r.pos DESC`,JSON.stringify(rooms),cid,limit,limit);
  const wanted=new Set();
  const list=rows.map(row=>{
    const [video,caption,ocr,transcript]=st(row.preview,null) || [];
    const said=!row.kind || !row.preview ? "" :
      ywQText({kind:row.kind,content:row.content,meta:{video,caption,ocr,transcript}}).replace(/\s+/g," ").trim().slice(0,60);
    const [texts,ids,why,mark]=st(row.evidence,[]);
    const items=(Array.isArray(texts)?texts:[]).slice(0,5).map(String).map(text=>{
      const id=ids?.[text], memoryId=typeof id==="string"?id:"";
      if (memoryId) wanted.add(memoryId);
      return {text,why:typeof why?.[text]==="string"?why[text]:"",memoryId,title:"",
        mark:["miss","stale"].includes(mark?.[text])?mark[text]:""};
    });
    return {id:String(row.id),at:Number(row.created_at),said,items};
  });
  // A deleted or shared memory stays in the historical text. Only a
  // memory still owned by this character can carry a title or edit action.
  if (wanted.size) {
    const titles=new Map(db.all(`SELECT id,title FROM memories
      WHERE id IN (SELECT value FROM json_each(?)) AND character_id=? AND kind<>'dream'`,
      JSON.stringify([...wanted]),cid).map(m=>[m.id,m.title??""]));
    for (const {items} of list) for (const item of items) {
      if (titles.has(item.memoryId)) item.title=titles.get(item.memoryId);
      else item.memoryId="";
    }
  }
  return {list,on:main.thinking!=="false"};
}

  // Parsing JSON can yield long enough for a profile switch or restore.
  // Revalidate just before the write, even after the module is cached.
  function stale(c) {
    return c.req.raw.signal?.aborted
      ? c.json({error:"已取消記憶操作"},499)
      : c.json({code:"MEMORY_STALE",error:"存檔已變動，請重新核對記憶。"},409);
  }

  return {
    put_role_memory_preferences: async (c) => {
    // 一次只動使用者選中的開關。另一個視窗可能剛收回分享或自動記憶的許可。
    c.header("Cache-Control","no-store");
    const cid=c.req.param("id"), owner=ywSessionOwner(), epoch=Go(A), file=readFileEpoch();
    const request=await c.req.json().catch(()=>null);
    if(!owner || owner!==ywSessionOwner() || request?.owner!==JSON.parse(owner)[0] ||
        epoch!==Go(A) || file!==readFileEpoch() || c.req.raw.signal?.aborted ||
        saveBlocked() || restoring() || !ywBurstCurrent(A))
      return c.json({error:"請重新確認帳號或儲存狀態"},409);
    const {key,previous,value}=request;
    const valid=v=>key==="recallMax" ? [0,1,2,3].includes(v) :
      ["longTerm","prefs","share","sensitive","trace"].includes(key) && typeof v==="boolean";
    if(!valid(previous) || !valid(value) ||
        Object.keys(request).some(k=>!["owner","roleStamp","key","previous","value"].includes(k)))
      return c.json({error:"請核對記憶設定"},400);
    const actor=zA(A.db,cid);
    if(!actor || actor.kind==="npc") return c.json({error:"not found"},404);
    if(!request.roleStamp || !ywRoleIdentity(A).owns(cid,request))
      return c.json({error:"角色資料已變更，請重新讀取",code:"role_changed"},409);
    const prefs=actor.data.memoryPrefs ?? ywMemoryPrefs({});
    if(prefs[key]!==value){
      if(prefs[key]!==previous) return c.json({error:"這項設定已變更，請重新確認"},409);
      // 保留未選取的設定、匯入角色的擴充資料和較新版本的欄位。
      const row=A.db.get(`SELECT CASE WHEN json_valid(data) AND json_type(data)='object'
          THEN COALESCE(json_type(data,'$.memoryPrefs'),'null') END AS kind
        FROM characters WHERE id=?`,cid);
      if(!["null","object"].includes(row?.kind)) return c.json({error:"無法確認原有設定"},409);
      A.db.run(`UPDATE characters SET data=json_set(
        CASE WHEN ?='null' THEN json_set(data,'$.memoryPrefs',json('{}')) ELSE data END,
        ?,json(?)), updated_at=? WHERE id=?`,row.kind,"$.memoryPrefs."+key,JSON.stringify(value),A.now().getTime(),cid);
      ywMemoryChanged(A,cid);
    }
    return c.json({characterId:cid,memoryPrefs:{...prefs,[key]:value}});
  },
    get_role_memories: (c) => {
    const E = c.req.param("id");
    if (c.req.query("view") === "recall") {
      if (globalThis.YWIdn?.isCurrent?.() === false) return c.json({error:"已切換帳號"},409);
      if (!A.db.get("SELECT 1 FROM characters WHERE id = ?", E)) return c.json({error:"not found"},404);
      // Tools need eligible items only, not the management view, notes or source quotations.
      const memories=ywRecallRows(A,E,null,true).map(({id,content,state,kind,importance,createdAt,keys})=>
        ({id,content,state,kind,importance,createdAt,keys}));
      return c.json({memories});
    }
    if (c.req.query("view") === "activity") {
      if (globalThis.YWIdn?.isCurrent?.() === false) return c.json({error:"已切換帳號"},409);
      if (!A.db.get("SELECT 1 FROM characters WHERE id = ?", E)) return c.json({error:"not found"},404);
      // 與未要求 all 的記憶頁同樣排除撤回項目。只讀數量，不讀內容或建立對話。
      const activity = A.db.get(`SELECT count(*) AS total,
        count(CASE WHEN created_at > ? THEN 1 END) AS fresh
        FROM memories WHERE character_id = ? AND retracted_at IS NULL`, Date.now()-864e5, E);
      return c.json({activity});
    }
    const hall = c.req.query("view") === "hall";
    let actor;
    if (hall) {
      c.header("Cache-Control", "no-store");
      if (globalThis.YWIdn?.isCurrent?.() === false) return c.json({error:"已切換帳號"},409);
      actor = zA(A.db, E, "data");
      if (!actor || actor.kind === "npc") return c.json({error:"not found"},404);
    }
    // Older callers still expect the main chat to exist after this read.
    // The hall is a viewer. It may legitimately have no main thread.
    const d = hall ? ywMainRow(A.db,E) : Rt(A,E);
    // The gallery used to load /album. Preserve its one-time backfill
    // before computing the list and recall results, without the extra read.
    if (hall && d) ZD(A,E);
    const thread = d ? DS(A,d.id) : null;
    const rows = [], memories = Kl(A,E,c.req.query("all") === "1",rows);
    const resident = [...ywResident(rows).ids];
    return c.json({
      thread, threadStale: thread != null && ywMindThread(A,d.id) == null,
      memories, rules: KD(A,E),
      unresolved: ywMindLoopView(A,E), bond: ywMindBondView(A,E,actor),
      profile: ywPMProfile(A,E,{all:true,rows}) || [],
      episodes: d ? ywAvailableSummaries(A,d.id,ywPMEpisodeList(A,d.id)).slice(-14) : [],
      resident, ...(hall ? { hall: ywMemoryHall(A,actor,d) } : {})
    });
  },
    get_role_recalls: (c) => {
    c.header("Cache-Control","private, no-store");
    if (globalThis.YWIdn?.isCurrent?.() === false) return c.json({error:"已切換帳號"},409);
    const log=ywRecallLog(A,c.req.param("id"));
    return log ? c.json(log) : c.json({error:"找不到角色"},404);
  },
    post_role_memories_review: async (c) => {
    const valid=ywRoleRequest(A,c.req.raw);
    // 待審核的看過了：只改「看過」的時間，內容、範圍、想不想得起來都不變
    const cid = c.req.param("id"), { ids } = await c.req.json().catch(() => null) ?? {};
    if (!valid()) return stale(c);
    if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every((id) => typeof id === "string"))
      return c.json({ error: "請選擇 1 到 500 條記憶" }, 400);
    const reviewed = A.db.tx(() => {
      const rows = A.db.all(`SELECT id FROM memories WHERE character_id=? AND reviewed_at=0 AND retracted_at IS NULL
        AND id IN (SELECT value FROM json_each(?))`, cid, JSON.stringify(ids)).map((r) => r.id);
      rows.length && A.db.run("UPDATE memories SET reviewed_at=? WHERE character_id=? AND id IN (SELECT value FROM json_each(?))", A.now().getTime(), cid, JSON.stringify(rows));
      return rows;
    });
    reviewed.length && A.bus.publish({ type: "memory_change", characterId: cid });
    return c.json({ reviewed });
  },
    delete_role_episodes: (c) => {
    if (!ywRoleRequest(A,c.req.raw)()) return stale(c);
    const E = c.req.param("id");
    A.db.tx(() => ywClearDirectEpisodes(A.db, E));
    ywMemoryChanged(A,E);
    return c.json({ ok: true });
  },
    post_role_memories_wipe: async (c) => {
    const valid=ywRoleRequest(A,c.req.raw);
    const id = c.req.param("id"), body = await c.req.json().catch(() => null);
    if (!valid()) return stale(c);
    if (!body?.name?.trim?.() || zA(A.db, id)?.name !== body.name) return c.json({ error: "角色名字不符" }, 400);
    const writer=ywMemWriter(A,c);
    if(writer.error)return writer.error;
    let ids;
    try {
      A.db.tx(() => {
        ids = A.db.all("SELECT id FROM memories WHERE character_id = ? AND kind <> 'dream'", id).map(r => r.id);
        A.db.run("DELETE FROM memories WHERE character_id = ? AND kind <> 'dream'", id);
        if(A.db.get("SELECT changes() AS n").n!==ids.length)throw new Error("記憶未全部移除");
        A.db.run("UPDATE footprints SET detail = '（已忘記的事）' WHERE character_id = ? AND kind = 'memory'", id);
        ywForgetReaderCaches(A,id);
        ywClearDirectEpisodes(A.db, id);
        globalThis.YWChapters?.holdAll(A, ywChDeps, ywDirectRooms(A.db, id).map(r => r.id));   // 你封好的章節是你寫的：先收著、不帶給 TA，要不要刪由你決定
      });
    } catch {
      return c.json({ error: "清空失敗" }, 500);
    }
    ywRecallVersions.get(A.db)?.clear();
    return writer.finish(id,ids,null,{deleted:ids.length});
  },
    post_role_memories_tidy: async (c) => {
    if (!ywRoleRequest(A,c.req.raw)()) return stale(c);
    // 記憶整理：先給建議（不改任何東西）
    try {
      return c.json(await ywTidyPlan(A, c.req.param("id"), c.req.raw.signal));
    } catch (d) {
      if (c.req.raw.signal?.aborted) return stale(c);
      return c.json({ error: d instanceof ZE ? d.message : `沒辦法整理：${String(d && d.message || d).slice(0, 80)}` }, d instanceof ZE ? 400 : 502);
    }
  },
    post_role_memories_tidy_apply: async (c) => {
    const valid=ywRoleRequest(A,c.req.raw);
    const E = await c.req.json().catch(() => null) ?? {};
    if (!valid()) return stale(c);
    try {
      return c.json(ywTidyApply(A, c.req.param("id"), E.planId, E.accept));
    } catch (d) {
      if (d instanceof ZE) return c.json({ error: d.message }, 400);
      throw d;
    }
  },
    post_role_memories: async (c) => {
    const valid=ywRoleRequest(A,c.req.raw);
    const E = await c.req.json();
    if (!valid()) return stale(c);
    try {
      const cid=c.req.param("id");
      if(!zA(A.db,cid))return c.json({error:"找不到角色"},404);
      if(typeof E.content!=="string"||!E.content.trim())return c.json({error:"請填寫記憶內容"},400);
      if(typeof E.importance==="string"&&/^[1-5]$/.test(E.importance)) E.importance=Number(E.importance);
      if(E.importance!==undefined&&(!Number.isInteger(E.importance)||E.importance<1||E.importance>5))
        return c.json({error:"重要程度應為 1 到 5"},400);
      if(E.source==="chat"){
        if (E.toolSource!==undefined && !ywTakeTool(A,c.req.raw.signal,E.toolSource,'remember',cid))
          return c.json({error:'tool_changed'},409);
        // TA 用工具記的：和自動整理同一道關卡，敏感的先等你同意
        const ref={}, how=ywMemPut(A,cid,{content:E.content.trim(),state:typeof E.state==="string"?E.state:"",importance:E.importance,
          kind:["event","fact","preference","promise"].includes(E.kind)?E.kind:"event",title:E.title,brief:E.brief,keys:E.keys},{source:"chat",ref});
        if(how==="secret")return c.json({error:"這段內容看起來有密碼、卡號、金鑰或證件號碼，為了安全不會寫進記憶"},400);
        if(how==="off"||how==="refused")return c.json({id:how==="off"?"mem_off":"mem_refused",content:E.content,retracted:true,result:how});
        ywMemoryChanged(A,cid);
        const row=ref.id&&A.db.get("SELECT * FROM memories WHERE id=?",ref.id);
        return row?c.json({...ec(row),result:how}):c.json({error:"沒有記下來，請再試一次"},500);
      }
      const patch=ywMemPatch(A,cid,E,null);
      if(patch.error)return c.json({error:patch.error},patch.status||400);
      const {id:_id,reviewed:_r,...rest}=E;
      const added=$s(A,cid,{...rest,...patch.extra,source:"user"});
      if(added.id!=="mem_off")ywMemoryChanged(A,cid);
      return c.json(added);   // source:"chat"：TA 在聊天裡用「餘溫記憶」memory.add 記的（os/mcp.js），照「從對話記下」算、也照長期記憶開關
    } catch (d) {
      if (d instanceof ZE) return c.json({ error: d.message }, 400);
      throw d;
    }
  },
    post_role_memories_archive: async c=>{
    const valid=ywRoleRequest(A,c.req.raw);
    // Only expire a deadline that still exists on this device. A newer lock
    // or expiry in another window wins over the earlier scan.
    const cid=c.req.param("id"), {ids}=await c.req.json();
    if (!valid()) return stale(c);
    if(!Array.isArray(ids)||!ids.length||ids.length>200||!ids.every(id=>typeof id==="string"))
      return c.json({error:"請選擇 1 到 200 段到期記憶"},400);
    const mt=ywMemLocal(cid), now=Date.now();
    const due=ids.filter(id=>!mt.locks?.[id]&&mt.exp?.[id]>0&&mt.exp[id]<=now);
    const archived=A.db.tx(()=>{
      const rows=A.db.all(`SELECT id FROM memories WHERE character_id=? AND retracted_at IS NULL
        AND id IN (SELECT value FROM json_each(?))`,cid,JSON.stringify(due)).map(r=>r.id);
      if(rows.length)A.db.run(`UPDATE memories SET retracted_at=? WHERE character_id=? AND retracted_at IS NULL
        AND id IN (SELECT value FROM json_each(?))`,now,cid,JSON.stringify(rows));
      return rows;
    });
    if(archived.length)ywMemoryChanged(A,cid,archived);
    return c.json({archived});
  },
    put_memories_id: async (c) => {
    const valid=ywRoleRequest(A,c.req.raw);
    const E = await c.req.json();
    if (!valid()) return stale(c);
    const id = c.req.param("id");
    try {
      const result=A.db.tx(()=>{
        const row=A.db.get("SELECT * FROM memories WHERE id=?",id);
        if(!row||E.characterId!==undefined&&E.characterId!==row.character_id)
          return {status:404,error:"找不到記憶"};
        const current=ec(row), original=E.original;
        if(current.retracted||current.supersededBy||!Of(current.kind)||ywMemStale(current,original))
          return {status:409,error:"記憶已變動，請保留修改並重新核對最新版本"};
        if(E.importance!==undefined&&(!Number.isInteger(E.importance)||E.importance<1||E.importance>5))
          return {status:400,error:"重要程度應為 1 到 5"};
        if(E.content!==undefined&&(typeof E.content!=="string"||!E.content.trim()||E.content.length>500))
          return {status:400,error:"記憶內容請填寫 1 到 500 字"};
        if(E.state!==undefined&&(typeof E.state!=="string"||E.state.length>200))
          return {status:400,error:"記憶狀態請填寫 200 字以內"};
        const locks=ywMemLocal(current.characterId).locks||{};
        if(locks[id])return {status:409,error:"請先解除本機鎖定"};
        let other=null;
        if(E.mergeId!==undefined) {
          const row=typeof E.mergeId==="string"&&A.db.get("SELECT * FROM memories WHERE id=? AND character_id=? AND retracted_at IS NULL",E.mergeId,current.characterId);
          other=row&&ec(row);
          if(!other || E.fromVersion!==undefined || other.id===id || !E.content || !E.mergeOriginal ||
              [current,other].some(m=>!Of(m.kind)||m.card||m.kind==="milestone"||m.state==="待你同意"||m.supersededBy||locks[m.id]) ||
              ywMemStale(other,E.mergeOriginal))
            return {status:409,error:"合併來源已更動或鎖定，請重新選擇"};
        }
        const patch=ywMemPatch(A,current.characterId,E,current);
        if(patch.error)return patch;
        const prior=typeof E.fromVersion==="string"&&ywPriorMem(A,current,E.fromVersion);
        if(E.fromVersion!==undefined&&(!prior||!Of(prior.kind)||prior.state==="待你同意"))
          return {status:409,error:"這個歷史版本已失效，請重新核對"};
        if(E.pinned!==undefined)I$(A,id,E.pinned);
        if(E.resolved!==undefined)o$(A,id,!!E.resolved);
        const text=E.content?.trim()??prior?.content??current.content;
        const state=E.state??prior?.state??current.state;
        if (E.callId!==undefined) {
          // An ordinary correction is sourced to the user. Retain the call
          // origin only for an edit inside the same active role's drawer.
          if(!ywCallNoteAccess(A,E.callId,current.characterId)?.enabled||prior||other||
             !ywCallNotes(A,current.characterId,id).length||c.req.raw.signal.aborted)
            return {status:409,error:"這則通話記憶已變更，請重新核對。"};
          if(text!==current.content||state!==current.state) {
            patch.extra.source="call";
            patch.extra.reviewed=null;
          }
        }
        if(prior||other||text!==current.content||state!==current.state)
          return {...g$(A,id,text,state,E.importance,prior,other,patch.extra),wasShared:!!current.scope};
        if(E.importance!==undefined)A.db.run("UPDATE memories SET importance=? WHERE id=?",E.importance,id);
        ywMemPatchRow(A,id,patch.extra);
        // 你自己動過這一條，就不用再審核
        if(E.reviewed===true||E.importance!==undefined||Object.keys(patch.extra).length)
          A.db.run("UPDATE memories SET reviewed_at=? WHERE id=? AND reviewed_at=0",A.now().getTime(),id);
        return {...ec(A.db.get("SELECT * FROM memories WHERE id=?",id)),ok:true,wasShared:!!current.scope};
      });
      if(result.status)return c.json({error:result.error},result.status);
      const {wasShared}=result; delete result.wasShared;
      ywMemoryChanged(A,result.characterId,id!==result.id?(E.mergeId?[id,E.mergeId]:[id]):result.scope==="me"?[id]:[],wasShared);
      if (id!==result.id && result.id) ywCorePost(A,'memory.change',result.id,result.characterId);
      return c.json(result);
    } catch (d) {
      if (d instanceof ZE) return c.json({ error: d.message }, 400);
      throw d;
    }
  },
    get_memories_id_detail: (c) => {
    const E = r$(A,c.req.param("id"),c.req.query("characterId"),c.req.query("before"));
    return E ? c.json(E) : c.json({ error: "not found" }, 404);
  },
    delete_memories_id: async (c) => {
    if (!ywRoleRequest(A,c.req.raw)()) return stale(c);
    const id = c.req.param("id"), owner = A.db.get("SELECT character_id FROM memories WHERE id = ?", id)?.character_id;
    const expected = c.req.query("characterId");
    if (!owner || (expected !== undefined && expected !== owner)) return c.json({ error: "找不到記憶" }, 404);
    if(ywMemLocal(owner).locks?.[id])return c.json({error:"請先解除本機鎖定"},409);
    const hard=c.req.query("hard")==="1";
    const writer=hard&&ywMemWriter(A,c);
    if(writer?.error)return writer.error;
    let removal;
    hard&&ywRecallVersions.get(A.db)?.clear();
    try {
      if(hard)removal=ywMemHard(A,id,owner);
      else l$(A, id);
    } catch {
      return c.json({ error: "記憶未更新" }, 500);
    }
    if(removal)return writer.finish(owner,removal.ids,removal.cleanup,{affected:removal.ids.length});
    ywMemoryChanged(A,owner);
    let indexed=false;
    try { indexed = await globalThis.YWVecMem.forgetMemories(owner,[id]); } catch {}
    return c.json({ ok: true, affected: 1, indexed });
  },
    post_memories_id_share: async c=>{
    const valid=ywRoleRequest(A,c.req.raw);
    const id=c.req.param("id"), {characterId:cid,recipient,original,confirmed,recipientStamp}=await c.req.json();
    if (!valid()) return stale(c);
    if(typeof cid!=="string")return c.json({error:"請指定來源角色"},400);
    const src=A.db.get("SELECT * FROM memories WHERE id=? AND character_id=? AND retracted_at IS NULL",id,cid);
    if(!src || src.superseded_by || src.state==="待你同意" || !Of(src.kind))
      return c.json({error:"找不到可分享的記憶"},404);
    if(confirmed!==true || zA(A.db,cid)?.data?.memoryPrefs?.share!==true || ywMemLocal(cid).locks?.[id])
      return c.json({error:"記憶分享未獲授權，請檢查角色和本機鎖定設定"},403);
    const dst=typeof recipient==="string"&&zA(A.db,recipient);
    if(!dst || recipient===cid || dst.kind==="npc")return c.json({error:"請重新選擇接收角色"},400);
    if(!ywScopeRole(A,recipient,ywRoleIdentity(A).get(recipient),recipientStamp?[{id:recipient,roleStamp:recipientStamp}]:[]))
      return c.json({error:"接收角色已變更，請重新開啟記憶館再選擇"},409);
    const m=ec(src);
    if(!original || original.content!==m.content || ywMemStale(m,original))return c.json({error:"記憶已變更，請先核對要分享的內容"},409);
    const kind=m.kind==="milestone"?"event":m.kind;
    // A second confirmation after a dropped response must not duplicate a copy.
    const duplicate=A.db.get(`SELECT id FROM memories WHERE character_id=? AND retracted_at IS NULL AND kind=? AND content=? AND coalesce(state,'')=? AND source='user' LIMIT 1`,
      recipient,kind,m.content,m.state);
    if(duplicate)return c.json({ok:true,duplicate:true});
    try {
      A.db.tx(()=>{
        const added=$s(A,recipient,{source:"user",kind,content:m.content,state:m.state,importance:m.importance,title:m.title,brief:m.brief,keys:m.keys,image:m.image,imageName:m.imageName});
        if(m.resolved)o$(A,added.id,true);
      });
    } catch(e) {
      if(e instanceof ZE)return c.json({error:e.message},400);
      throw e;
    }
    ywMemoryChanged(A,recipient);
    return c.json({ok:true,duplicate:false});
  },
    post_memories_id_restore: async (c) => {
    const valid=ywRoleRequest(A,c.req.raw);
    const E=c.req.param("id"), body=await c.req.json().catch(()=>null);
    if (!valid()) return stale(c);
    const d=A.db.get("SELECT * FROM memories WHERE id=?",E);
    if(!d||body?.characterId!==undefined&&body.characterId!==d.character_id)return c.json({error:"找不到記憶"},404);
    if(d.superseded_by||!Of(d.kind))return c.json({error:"請選擇可取回的最新版本"},409);
    if(d.retracted_at!=null){
      A.db.run("UPDATE memories SET retracted_at=NULL,state=CASE WHEN state='待你同意' THEN '' ELSE state END WHERE id=? AND character_id=? AND superseded_by IS NULL",E,d.character_id);
      ywMemoryChanged(A,d.character_id);
    }
    const live=A.db.get("SELECT * FROM memories WHERE id=? AND character_id=? AND retracted_at IS NULL AND superseded_by IS NULL",E,d.character_id);
    return live?c.json(ec(live)):c.json({error:"版本已變動，請重新核對"},409);
  },
    post_role_unresolved: async (c) => {
    const valid=ywRoleRequest(A,c.req.raw);
    const E = await c.req.json();
    if (!valid()) return stale(c);
    return Um(A, c.req.param("id"), E.content), c.json({ ok: true });
  },
    post_unresolved_id_close: (c) => {
    if (!ywRoleRequest(A,c.req.raw)()) return stale(c);
    const id=c.req.param("id");
    const row=A.db.get("SELECT character_id FROM unresolved WHERE id=? AND closed_at IS NULL",id);
    if (row) {
      jm(A,id);
      ywMemoryChanged(A,row.character_id);
    }
    return c.json({ok:true});
  },
    get_ooc_lab_templates: c => c.json({ items: A.db.getSetting("lab.templates.v1", []) }),
    post_ooc_lab_templates: async c => {
    const valid=ywRoleRequest(A,c.req.raw);
    const t = await c.req.json().catch(() => null);
    if (!valid()) return stale(c);
    const keys = ["background", "relation", "speech"];
    if (t?.format !== "warmth-lab-1" || typeof t.name !== "string" || !t.name.trim() || t.name.length > 60 ||
        !Array.isArray(t.order) || t.order.length !== keys.length || !keys.every(k => t.order.includes(k)) ||
        !Array.isArray(t.omitted) || t.omitted.some(k => !keys.includes(k)) ||
        !keys.every(k => ["low", "normal", "high"].includes(t.weights?.[k])))
      return c.json({ error: "範本格式不符" }, 400);
    const items = A.db.getSetting("lab.templates.v1", []);
    const entry = { format: t.format, name: t.name.trim(), order: t.order, omitted: [...new Set(t.omitted)],
      weights: Object.fromEntries(keys.map(k => [k, t.weights[k]])) };
    if (items.some(row => row.name === entry.name)) return c.json({ error: "範本名稱重複" }, 409);
    items.push(entry);
    A.db.setSetting("lab.templates.v1", items);
    return c.json({ items });
  },
    delete_ooc_lab_templates: c => {
    if (!ywRoleRequest(A,c.req.raw)()) return stale(c);
    const items = A.db.getSetting("lab.templates.v1", []).filter(row => row.name !== c.req.query("name"));
    A.db.setSetting("lab.templates.v1", items);
    return c.json({ items });
  },
    get_ooc_lab_providers: c => c.json({ providers: ywLabProviders(A.llm) }),
    get_facts: (c) => c.json(ywFactEditorRows(A, c.req.query("characterId"))),
    put_facts_slot: async (c) => {
    const valid=ywRoleRequest(A,c.req.raw);
    const slot = c.req.param("slot"), input = await c.req.json().catch(() => null);
    if (!valid()) return stale(c);
    if (!_D(slot)) return c.json({ error: "沒有這個欄位" }, 400);
    const value = U7(input?.value, A.data.tuning.facts);
    if (!value) return c.json({ error: "請填寫有效的近況" }, 400);
    const characterId = c.req.query("characterId");
    if (input.scope != null && !["character", "shared"].includes(input.scope)) return c.json({ error: "未知分享範圍" }, 400);
    if (input.scope === "character" && !characterId) return c.json({ error: "請指定角色" }, 400);
    return c.json(ywEditFact(A, slot, value, characterId, input.scope));
  },
    delete_facts_slot: (c) => {
    if (!ywRoleRequest(A,c.req.raw)()) return stale(c);
    const slot = c.req.param("slot");
    if (!_D(slot)) return c.json({ error: "沒有這個欄位" }, 400);
    const scope = c.req.query("scope"), characterId = c.req.query("characterId");
    if (scope && !["character", "shared"].includes(scope) || scope === "character" && !characterId) return c.json({ error: "請確認角色及分享範圍" }, 400);
    return c.json(ywEditFact(A, slot, c.req.query("suggestion") === "1" ? undefined : null, characterId, scope));
  },
  };
}
