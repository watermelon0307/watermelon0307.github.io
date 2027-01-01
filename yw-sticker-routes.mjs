// 這個模組只提供處理函式。每個已開啟的存檔各自綁定服務，
// 載入模組本身不會讀取個資、寫入資料庫或呼叫模型。
export const inputs = "Cb HiA JiA OiA TiA YiA Ze gY qh ywFreq ywHasStickerCat ywNI ywRoleRequest ywStkStill";
export function create(A, {Cb, HiA, JiA, OiA, TiA, YiA, Ze, gY, qh, ywFreq, ywHasStickerCat, ywNI, ywRoleRequest, ywStkStill}) {

// An opaque validator is local to this save and contains no account or
// role IDs. Hold no copy of the stickers. Any untracked write or uncertain
// connection state forces a fresh read, even when the row count is unchanged.
function libraryRevision() {
  const db=A.db, raw=db.raw;
  if (!raw?.db || raw.opening || raw.inTx || db.txDepth ||
      !globalThis.crypto?.randomUUID) return null;
  const total=raw.recallCount?.();
  if (!Number.isSafeInteger(total)) return null;
  const old=raw.stickerRevision;
  if (old?.db===raw.db && old.total===total && old.current()) return old.tag;
  const tag=crypto.randomUUID();
  raw.stickerRevision={tag,db:raw.db,total,current:ywRoleRequest(A,{})};
  return tag;
}

function DvA(e, A, t = [], i = Number.POSITIVE_INFINITY) {
  const n = [], s = [], a = new Set(t.map((g) => g.toLowerCase())), r = e.split(/\r?\n/).map((g) => g.trim()).filter(Boolean);
  for (const [g, I] of r.entries()) {
    const C = [...I].slice(0, 60).join("");
    if (g >= A.importMaxLines) {
      s.push({ line: C, reason: `一次最多 ${A.importMaxLines} 行` });
      continue;
    }
    const B = I.match(/^(.*?)[\s|｜]+(\S+)$/);
    if (!B) {
      s.push({ line: C, reason: "格式要是「名稱|語意 網址」" });
      continue;
    }
    const c = B[2];
    if (!JiA(c)) {
      s.push({ line: C, reason: "網址要是 http(s) 開頭，或是上傳的圖片" });
      continue;
    }
    const [E, ...d] = B[1].split(/[|｜]/), f = YiA(E ?? "", A), m = TiA(d.join(" "), A);
    if (!f) {
      s.push({ line: C, reason: "沒有名稱" });
      continue;
    }
    if (a.has(f.toLowerCase())) {
      s.push({ line: C, reason: "已經有同名的表情包" });
      continue;
    }
    if (n.length >= i) {
      s.push({ line: C, reason: `表情包已經到上限（${A.perCharacter} 張）` });
      continue;
    }
    a.add(f.toLowerCase()), n.push({ name: f, meaning: m, url: c });
  }
  return { items: n, skipped: s };
}

// Save a single sticker as one unit. Only compare the fields the editor
// touched, so an unrelated concurrent change is never overwritten. A
// retry after a lost response is a no-op when the same values survived.
function ywSaveSticker(A,c,id,body) {
  const {db}=A, {changes,expected}=body;
  const bad=()=>c.json({error:"表情包的修改資料不完整，請重新開啟整理頁"},400);
  if (!changes || typeof changes!=="object" || Array.isArray(changes) ||
      !expected || typeof expected!=="object" || Array.isArray(expected)) return bad();
  const fields=Object.keys(changes);
  if (!fields.length || fields.some(k=>!["name","meaning","catId","off"].includes(k))) return bad();
  const valid=(k,v)=>k==="off" ? typeof v==="boolean" : typeof v==="string" || k==="catId" && v===null;
  if (fields.some(k=>!valid(k,changes[k]) || !valid(k,expected[k]))) return bad();
  const tuning=A.data.tuning.stickers;
  if (changes.name!==undefined) {
    changes.name=YiA(changes.name,tuning);
    if (!changes.name) return c.json({error:"請幫這張表情包取個名字"},400);
  }
  if (changes.meaning!==undefined) changes.meaning=TiA(changes.meaning,tuning);
  if (changes.catId==="") changes.catId=null;
  return db.tx(()=>{
    const row=db.get("SELECT * FROM stickers_ai WHERE id = ?",id);
    if (!row) return c.json({error:"找不到這張表情包"},404);
    const disabled=db.getSetting("stickers_off",[]);
    if (!Array.isArray(disabled)) return c.json({error:"無法讀取表情包設定，尚未儲存"},500);
    const {name,meaning,catId}=gY(row), current={name,meaning,catId,off:disabled.includes(id)};
    if (fields.some(k=>changes[k]!==current[k] && expected[k]!==current[k]))
      return c.json({code:"sticker_changed",error:"這張表情包已更新，請先核對變更",current},409);
    const next={...current,...changes};
    if (name!==next.name && db.get("SELECT id FROM stickers_ai WHERE lower(name)=lower(?) AND id!=?",next.name,id))
      return c.json({error:"已經有一張叫「"+next.name+"」的表情包"},400);
    if (catId!==next.catId && next.catId && !ywStkCat.has(A,next.catId))
      return c.json({error:"這個分類已不存在，請重新選擇"},404);
    if (name!==next.name || meaning!==next.meaning || catId!==next.catId)
      db.run("UPDATE stickers_ai SET name=?,meaning=?,cat_id=? WHERE id=?",next.name,next.meaning,next.catId,id);
    if (current.off!==next.off)
      db.setSetting("stickers_off",next.off ? [...disabled,id] : disabled.filter(k=>k!==id));
    return c.json({id,...next});
  });
}

function NvA(e, A, t, i = {}) {
  const { names: n, room: s } = HiA(e, A, !!i.shared), a = DvA(t, e.data.tuning.stickers, n, s);
  return i.dryRun ? { added: 0, items: a.items, skipped: a.skipped } : (e.db.tx(() => {
    for (const r of a.items) OiA(e, i.shared ? null : A, i.catId ? { ...r, catId: i.catId } : r);
  }), { added: a.items.length, items: a.items, skipped: a.skipped });
}

function kvA(e, A) {
  return e.db.get("SELECT id FROM stickers_ai WHERE id = ?", A) ? (e.db.run("DELETE FROM stickers_ai WHERE id = ?", A), true) : false;
}

function vvA(e, A, t, i) {
  return !e.db.get("SELECT id FROM stickers_ai WHERE id = ?", A) || !t && !e.db.get("SELECT id FROM characters WHERE id=?",i) ? null : (e.db.run("UPDATE stickers_ai SET character_id = ? WHERE id = ?", t ? null : i, A), Cb(gY(e.db.get("SELECT * FROM stickers_ai WHERE id = ?", A))));
}

// One confirmation owns the exact membership shown in the category sheet.
// Validate all requested fields first. A retry of the same values is a no-op.
function ywChangeCategory(A,c,id,body) {
  const {db}=A, {changes,expected}=body;
  const invalid=()=>c.json({error:"分類設定不完整，請重新開啟設定。"},400);
  const conflict=()=>c.json({error:"分類內容已變更，請重開分類確認。",code:"category_changed"},409);
  if (!changes || !expected || typeof changes!=="object" || typeof expected!=="object" ||
      Array.isArray(changes) || Array.isArray(expected)) return invalid();
  const keys=Object.keys(changes);
  if (!keys.length || keys.some(k=>!["name","cover","characterId","off"].includes(k))) return invalid();
  const bulk=keys.includes("characterId") || keys.includes("off");
  const validId=v=>v===null || typeof v==="string" && v.length>0;
  if (keys.includes("name") && (typeof changes.name!=="string" || typeof expected.name!=="string") ||
      keys.includes("cover") && (!validId(changes.cover) || !validId(expected.cover)) ||
      keys.includes("characterId") && !validId(changes.characterId) ||
      keys.includes("off") && typeof changes.off!=="boolean") return invalid();
  const prior=new Map();
  if (bulk) {
    if (!Array.isArray(expected.members)) return invalid();
    for (const row of expected.members) {
      if (!row || !row.id || typeof row.id!=="string" || prior.has(row.id) ||
          changes.characterId!==undefined && !validId(row.characterId) ||
          changes.off!==undefined && typeof row.off!=="boolean") return invalid();
      prior.set(row.id,row);
    }
  }
  return db.tx(()=>{
    const cat=ywStkCat.one(A,id);
    if (!cat) return c.json({error:"找不到這個分類"},404);
    const patch={};
    for (const field of ["name","cover"]) {
      if (changes[field]===undefined) continue;
      const next=field==="name" ? ywStkCat.name(changes.name) : changes.cover;
      if (next===cat[field]) continue;
      if (cat[field]!==expected[field]) return conflict();
      patch[field]=next;
    }
    const who=changes.characterId;
    if (who && !db.get("SELECT id FROM characters WHERE id=?",who))
      return c.json({error:"找不到指定的角色"},404);
    const off=changes.off===undefined ? [] : db.getSetting("stickers_off",[]);
    if (!Array.isArray(off)) return c.json({error:"無法讀取表情包設定，尚未儲存"},500);
    const disabled=new Set(off);
    let assign=false, visibility=false;
    if (bulk) {
      const members=db.all("SELECT id,character_id FROM stickers_ai WHERE cat_id=?",id);
      if (members.length!==prior.size) return conflict();
      for (const row of members) {
        const saved=prior.get(row.id);
        if (!saved) return conflict();
        if (who!==undefined && who!==row.character_id) {
          if (saved.characterId!==row.character_id) return conflict();
          assign=true;
        }
        if (changes.off!==undefined && changes.off!==disabled.has(row.id)) {
          if (saved.off!==disabled.has(row.id)) return conflict();
          if (changes.off) disabled.add(row.id);
          else disabled.delete(row.id);
          visibility=true;
        }
      }
    }
    const meta=Object.keys(patch).length>0;
    if (meta) ywStkCat.update(A,id,patch);
    if (assign) db.run("UPDATE stickers_ai SET character_id=? WHERE cat_id=?",who,id);
    if (visibility) db.setSetting("stickers_off",[...disabled]);
    return c.json({ok:true,changed:meta||assign||visibility});
  });
}

async function ywDescribeStickers(app,c,ids,individual,current) {
  try {
    const {describe} = await import("./os/sticker-names.mjs");
    if (!current()) return stopped(c);
    const result = await describe(app, ids, {
      load: url => ywStkStill.get(app,url), refused: url => ywNI.has(url),
      name: YiA, meaning: TiA
    }, {individual,signal:c.req.raw.signal});
    if (!current()) return stopped(c);
    if (!individual) return c.json(result);
    const [item] = result.items, row = app.db.get("SELECT * FROM stickers_ai WHERE id = ?",item.id);
    if (!row) return c.json({error:"找不到這張表情包"},404);
    if (item.error) return c.json({error:item.error},400);
    return c.json(Cb(gY(row)));
  } catch (err) {
    if (err?.status && err.code) return c.json({error:err.message,code:err.code},err.status);
    return c.json({error:"表情包命名未完成，請重新開啟整理畫面後再試",code:"storage"},500);
  }
}

// 表情包分類（sticker_cats）：玩家自己建、改名、排順序、刪除，一包可以整包給某個角色用；封面空的＝用這一包的第一張
const ywStkCat = {
  MAX: 40,
  NAME: 12,
  BUILTIN: "%/assets/stk/s%",
  name(v) {
    return [...String(v ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "").replace(/[<>\[\]|｜=]/g, " ").replace(/\s+/g, " ").trim()].slice(0, this.NAME).join("").trim();
  },
  has: ywHasStickerCat,
  list(e, id) {
    const one = id !== undefined;
    const rows = e.db.all(`SELECT c.id,c.name,c.sort,p.id AS cover,
      COALESCE(p.url,(SELECT s.url FROM stickers_ai s WHERE s.cat_id=c.id ORDER BY s.created_at,s.id LIMIT 1),'') AS coverUrl,
      (SELECT COUNT(*) FROM stickers_ai s WHERE s.cat_id=c.id) AS n
      FROM sticker_cats c LEFT JOIN stickers_ai p ON p.id=c.cover AND c.cover<>'' AND p.cat_id=c.id
      ${one ? 'WHERE c.id=?' : 'ORDER BY c.sort,c.created_at,c.id'}`, ...(one ? [String(id)] : []));
    return rows.map(r=>({ id:String(r.id),name:String(r.name),cover:r.cover==null?null:String(r.cover),
      coverUrl:String(r.coverUrl),count:Number(r.n),sort:Number(r.sort??0) }));
  },
  one(e, id) {
    return this.list(e, id)[0] ?? null;
  },
  dup(e, n, id = "") {
    return !!e.db.get("SELECT id FROM sticker_cats WHERE lower(name) = lower(?) AND id != ?", n, id);
  },
  create(e, v) {
    const n = this.name(v);
    if (!n) throw new qh("請幫分類取個名字");
    if ((e.db.get("SELECT COUNT(*) AS n FROM sticker_cats")?.n ?? 0) >= this.MAX) throw new qh(`分類最多 ${this.MAX} 個`);
    if (this.dup(e, n)) throw new qh(`已經有叫「${n}」的分類`);
    const id = Ze("stc_"), s = Number(e.db.get("SELECT MAX(sort) AS m FROM sticker_cats")?.m ?? -1) + 1;
    e.db.run("INSERT INTO sticker_cats (id, name, cover, sort, created_at) VALUES (?, ?, NULL, ?, ?)", id, n, s, e.now().getTime());
    return this.one(e, id);
  },
  update(e, id, b) {
    if (!this.has(e, id)) return null;
    // Validate both fields before the first (and only) write.
    const fields=[], values=[];
    if (b.name !== void 0) {
      const n = this.name(b.name);
      if (!n) throw new qh("請幫分類取個名字");
      if (this.dup(e, n, id)) throw new qh(`已經有叫「${n}」的分類`);
      fields.push("name=?"); values.push(n);
    }
    if (b.cover !== void 0) {
      const c = b.cover ? String(b.cover) : null;
      if (c && !e.db.get("SELECT id FROM stickers_ai WHERE id = ? AND cat_id = ?", c, id)) throw new qh("封面要選這個分類裡的表情包");
      fields.push("cover=?"); values.push(c);
    }
    if (fields.length) e.db.run("UPDATE sticker_cats SET "+fields.join(",")+" WHERE id=?",...values,id);
    return this.one(e, id);
  },
  order(e, ids) {
    const seen=new Set();
    for (const value of Array.isArray(ids) ? ids : []) {
      seen.add(String(value));
      if (seen.size===this.MAX) break;
    }
    if (seen.size) {
      const order=JSON.stringify([...seen]);
      e.db.run("UPDATE sticker_cats SET sort=(SELECT key FROM json_each(?1) WHERE value=sticker_cats.id) WHERE id IN (SELECT value FROM json_each(?1))",order);
    }
    return this.list(e);
  },
  // 刪分類：表情包預設移到「未分類」；also＝連裡面的表情包一起刪
  remove(e, id, also) {
    if (!this.has(e, id)) return null;
    let n = 0;
    e.db.tx(() => {
      n = Number(e.db.get("SELECT COUNT(*) AS n FROM stickers_ai WHERE cat_id = ?", id)?.n ?? 0);
      also ? e.db.run("DELETE FROM stickers_ai WHERE cat_id = ?", id) : e.db.run("UPDATE stickers_ai SET cat_id = NULL WHERE cat_id = ?", id);
      e.db.run("DELETE FROM sticker_cats WHERE id = ?", id);
    });
    return { ok: true, moved: also ? 0 : n, deleted: also ? n : 0 };
  },
  // 把幾張表情包移到某個分類（catId 空的＝未分類）
  move(e, ids, catId) {
    const k = catId ? String(catId) : null;
    if (k && !this.has(e, k)) return null;
    // json_each uses a single parameter even when "select all" spans
    // thousands of rows. Do not silently drop the tail of a selection.
    const L = (Array.isArray(ids) ? ids : []).map(String);
    if (!L.length) return { ok:true, moved:0 };
    const batch=JSON.stringify(L), where="id IN (SELECT value FROM json_each(?))";
    const n = e.db.tx(() => {
      const count=Number(e.db.get("SELECT COUNT(*) AS n FROM stickers_ai WHERE "+where,batch).n);
      if (count) e.db.run("UPDATE stickers_ai SET cat_id = ? WHERE "+where,k,batch);
      return count;
    });
    return { ok: true, moved: n };
  },
  // 整包給誰用：characterId 空的＝所有角色共用；catId「none」＝未分類（內建表情不動）
  assign(e, catId, characterId) {
    const none = catId === "none";
    if (!none && !this.has(e, catId)) return null;
    const who = characterId ? String(characterId) : null;
    if (who && !e.db.get("SELECT id FROM characters WHERE id=?",who)) return null;
    const w = none ? "cat_id IS NULL AND url NOT LIKE ?" : "cat_id = ?", arg = none ? this.BUILTIN : String(catId);
    const n = Number(e.db.get(`SELECT COUNT(*) AS n FROM stickers_ai WHERE ${w}`, arg)?.n ?? 0);
    e.db.run(`UPDATE stickers_ai SET character_id = ? WHERE ${w}`, who, arg);
    return { ok: true, changed: n, characterId: who };
  },
  // 表情包面板用：全部的表情包（每個角色的都在）＋分類
  lib(e) {
    return { atomicEdit: true, atomicCategory: true, stickers: e.db.all("SELECT * FROM stickers_ai ORDER BY created_at DESC, id DESC").map(gY).map((x) => ({ ...Cb(x), createdAt: x.createdAt })), cats: this.list(e), off: e.db.getSetting("stickers_off", []) || [], limit: e.data.tuning.stickers.perCharacter, nameMax: this.NAME };
  }
};

// A stale drawer may finish decoding its JSON after an account change.
// Keep the checks local to the caller, including when the module is warm.
function stopped(c) {
  return c.req.raw.signal?.aborted
    ? c.json({error:"已取消表情包操作"},499)
    : c.json({error:"存檔已變更，請重新開啟表情包。"},409);
}
function withBody(handle) {
  return async(c,current)=>{
    if (!current()) return stopped(c);
    const payload=await c.req.json().catch(()=>null);
    if (!current()) return stopped(c);
    if (!payload || typeof payload!=="object" || Array.isArray(payload))
      return c.json({error:"表情包設定不完整，請重試。"},400);
    return handle(c,payload,current);
  };
}

  return {
    get_sticker_lib: (c,current)=>{
      c.header('Cache-Control','private, no-store');
      if (!current() || globalThis.YWIdn?.isCurrent?.()===false) return stopped(c);
      const revision=libraryRevision();
      return c.json(revision && c.req.query('known')===revision ? {unchanged:true,revision} :
        {...ywStkCat.lib(A),revision});
    },
    post_sticker_cats: withBody((c,E) => {
        try {
          return c.json(ywStkCat.create(A, E.name));
        } catch (d) {
          if (d instanceof qh) return c.json({ error: d.message }, 400);
          throw d;
        }
      }),
    post_sticker_cats_order: withBody((c,E) => {
        return c.json({ cats: ywStkCat.order(A, E.ids) });
      }),
    put_sticker_cats_id: withBody((c,E) => {
        try {
          const d = ywStkCat.update(A, c.req.param("id"), E);
          return d ? c.json(d) : c.json({ error: "找不到這個分類" }, 404);
        } catch (d) {
          if (d instanceof qh) return c.json({ error: d.message }, 400);
          throw d;
        }
      }),
    put_sticker_cats_id_changes: withBody((c,body) => {
        try {
          return ywChangeCategory(A,c,c.req.param("id"),body);
        } catch (err) {
          if (err instanceof qh) return c.json({error:err.message},400);
          return c.json({error:"這次分類修改未存入，請重試。"},500);
        }
      }),
    delete_sticker_cats_id: (c) => {
        const d = ywStkCat.remove(A, c.req.param("id"), c.req.query("stickers") === "delete");
        return d ? c.json(d) : c.json({ error: "找不到這個分類" }, 404);
      },
    post_sticker_cats_id_assign: withBody((c,E) => {
        if(!("characterId" in E)) return c.json({error:"請指定使用者"},400);
        const d = ywStkCat.assign(A, c.req.param("id"), E.characterId ? String(E.characterId) : null);
        return d ? c.json(d) : c.json({ error: "找不到這個分類或角色" }, 404);
      }),
    post_stickers_move: withBody((c,E) => {
        const d = ywStkCat.move(A, E.ids, E.catId ? String(E.catId) : null);
        return d ? c.json(d) : c.json({ error: "找不到這個分類" }, 404);
      }),
    post_stickers_warm: withBody(async (c,E) => {
        const u = String(E.url ?? "");
        /^\/uploads\/[\w.-]+$/.test(u) && await ywStkStill.get(A, u).catch(() => null);
        return c.json({ ok: true });
      }),
    post_stickers_import: withBody((c,E) => {
        const d = String(E.characterId ?? "");
        return A.db.get("SELECT id FROM characters WHERE id=?",d) ? c.json(NvA(A, d, String(E.text ?? "").slice(0, 6e4), { shared: E.shared === true, dryRun: E.dryRun === true, catId: E.catId ? String(E.catId) : null })) : c.json({ error: "not found" }, 404);
      }),
    put_stickers_id: withBody((c,E) => {
        const d = vvA(A, c.req.param("id"), E.shared === true, String(E.characterId ?? ""));
        return d ? c.json(d) : c.json({ error: "找不到這張表情包" }, 404);
      }),
    delete_stickers_id: (c) => kvA(A, c.req.param("id")) ? c.json({ ok: true }) : c.json({ error: "找不到這張表情包" }, 404),
    get_stickers_off: (c) => c.json(A.db.getSetting("stickers_off", []) || []),
    put_stickers_id_off: withBody((c,E) => {
        if(typeof E.off!=="boolean") return c.json({error:"請指定使用方式"},400);
        const d = c.req.param("id"), f = new Set(A.db.getSetting("stickers_off", []) || []);
        E.off === true ? f.add(d) : f.delete(d);
        A.db.setSetting("stickers_off", [...f]);
        return c.json({ ok: true, off: E.off === true });
      }),
    put_stickers_id_changes: withBody((c,body) => {
        return ywSaveSticker(A,c,c.req.param("id"),body || {});
      }),
    put_stickers_id_edit: withBody((c,E) => {
        const d = c.req.param("id"), w = A.db.get("SELECT * FROM stickers_ai WHERE id = ?", d);
        if (!w) return c.json({ error: "找不到這張表情包" }, 404);
        const T = A.data.tuning.stickers, n10 = E.name !== void 0 ? YiA(String(E.name), T) : String(w.name), mn = E.meaning !== void 0 ? TiA(String(E.meaning), T) : String(w.meaning ?? "");
        if (!n10) return c.json({ error: "請幫這張表情包取個名字" }, 400);
        if (A.db.get("SELECT id FROM stickers_ai WHERE lower(name) = lower(?) AND id != ?", n10, d)) return c.json({ error: `已經有一張叫「${n10}」的表情包` }, 400);
        A.db.run("UPDATE stickers_ai SET name = ?, meaning = ? WHERE id = ?", n10, mn, d);
        return c.json(Cb(gY(A.db.get("SELECT * FROM stickers_ai WHERE id = ?", d))));
      }),
    post_stickers_describe: withBody((c,body,current) => {
        return ywDescribeStickers(A,c,body.ids,false,current);
      }),
    post_stickers_id_describe: (c,current)=>ywDescribeStickers(A,c,[c.req.param("id")],true,current),
    get_sticker_freq: (c) => c.json({ freq: ywFreq(A) }),
    put_sticker_freq: withBody((c,E) => {
        const f = String(E.freq ?? "");
        if (!["off", "rare", "normal", "often"].includes(f)) return c.json({ error: "不認得的頻率" }, 400);
        A.db.setSetting("stickers_freq", f);
        return c.json({ freq: f });
      }),
  };
}
