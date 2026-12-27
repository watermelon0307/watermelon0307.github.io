// m.rowid breaks ties in idx_messages_conv. Search a tied timestamp and
// older rows separately. Reapplying (created_at,rowid)<(?,?) can rescan
// the same imported timestamp from its beginning for every single page.
const PAGE = 384;
class Cursor {
  bounds() {
    if (this.time == null) return ['', []];
    return this.pos == null
      ? [' AND m.created_at<?', [this.time]]
      : [' AND m.created_at=? AND m.rowid<?', [this.time,this.pos]];
  }
  advance(last) {
    if (last) {
      if (!Number.isSafeInteger(last.pos) || !Number.isSafeInteger(last.ts)) throw Error("unsafe cursor");
      this.time = last.ts;
      this.pos = last.pos;
      return true;
    }
    if (this.pos == null) return false;
    this.pos = null;
    return true;
  }
}

async function untilAborted(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return null;
  let cancel;
  const aborted = new Promise(done => {
    cancel = () => done(null);
    signal.addEventListener('abort',cancel,{once:true});
  });
  try { return await Promise.race([promise,aborted]); }
  finally { signal.removeEventListener('abort',cancel); }
}

function yieldForInput() {
  if (globalThis.scheduler?.yield) return scheduler.yield();
  return new Promise(done => setTimeout(done,0));
}

// Kept on the SQLite owner, never on a global user or an IndexedDB key.
// The worker is only a hint. SQL still revalidates conversation, variant,
// visibility, dates and exact text, even if the worker returned a position.
class ThreadIndex {
  constructor(db, conversation) {
    this.owner = db.raw;
    this.conversation = conversation;
    this.next = 0;
    this.pending = new Map();
    this.worker = new Worker(new URL('./chat-search-worker.js', import.meta.url));
    this.worker.onmessage = ({data}) => {
      const task = this.pending.get(data.id);
      if (task) task(data.value);
    };
    this.worker.onerror = event => { event.preventDefault(); this.close(); };
    this.worker.onmessageerror = () => this.close();
    this.touch();
    // Let the initial query return from SQLite while the index is warming.
    this.ready = new Promise(done => setTimeout(done,0)).then(() => this.build(db))
      .catch(() => { this.close(); return false; });
  }
  // Keep at most one short tail of *IDs* next to an immutable index. New
  // text, including streaming checkpoints, stays in SQLite. Unknown writes,
  // edits to indexed history and undo always discard the worker.
  added = new Set();
  turns = new Set();
  noteWrite(sql,values) {
    if (this.closed || this.count==null || !values || !sql || sql.length>512) return false;
    const insert=/^INSERT\s+INTO\s+(messages|turns)\s*\(\s*id\s*,\s*conversation_id(?:\s*,\s*\w+)*\s*\)\s*VALUES\s*\(\s*\?\s*,\s*\?(?:\s*,\s*(?:\?|'system'))*\s*\)\s*;?\s*$/i.exec(sql.trim());
    if (insert) {
      const [id,conversation] = values;
      if (typeof id!=='string' || id.length>256 || typeof conversation!=='string') return false;
      if (insert[1].toLowerCase()==='turns') this.turns.add(id);
      else if (conversation===this.conversation) this.added.add(id);
      return this.added.size+this.turns.size<=96;
    }
    if (!this.added.has(values[values.length-1])) return false;
    return /^UPDATE\s+messages\s+SET\s+(?:content|meta|kind)\s*=\s*\?(?:\s*,\s*(?:content|meta|kind)\s*=\s*\?)*\s+WHERE\s+id\s*=\s*\?\s*;?\s*$/i.test(sql.trim());
  }
  withTail(db,ids) {
    if (!ids || (!this.added.size && !this.turns.size)) return ids;
    const result = new Set(ids);
    const append = (column,names) => {
      if (!names.size) return true;
      // Use the primary-key/turn indices. Conversation, visibility, kind,
      // dates and folded text are all subsequently verified in one query.
      const rows=db.all(`SELECT rowid AS pos FROM messages WHERE ${column}
        IN (SELECT value FROM json_each(?)) LIMIT 385`,JSON.stringify([...names]));
      if (rows.length>384) return false;
      for (const {pos} of rows) {
        if (!Number.isSafeInteger(pos)) return false;
        result.add(pos);
      }
      return true;
    };
    return append('id',this.added) && append('turn_id',this.turns) ? [...result] : null;
  }
  touch() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.close(), 120000);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    this.worker.terminate();
    for (const finish of this.pending.values()) finish(null);
    if (this.owner.chatIndex === this) this.owner.chatIndex = null;
  }
  send(data) {
    if (this.closed) return Promise.resolve(null);
    return new Promise(resolve => {
      const id = ++this.next;
      const timeout = setTimeout(() => this.close(), 5000);
      this.pending.set(id, value => {
        this.pending.delete(id);
        clearTimeout(timeout); resolve(value);
      });
      try { this.worker.postMessage({...data,id}); } catch { this.close(); }
    });
  }
  async build(db) {
    const cursor = new Cursor();
    const started = performance.now();
    let count = 0, since = started;
    while (!this.closed) {
      if (this.owner.inTx) { this.close(); return false; }
      const [range,args] = cursor.bounds();
      // A page includes invisible rows as cheap cursor markers so a long
      // run of recalled or superseded messages cannot turn into one huge read.
      const batch = db.all(`SELECT m.rowid AS pos,m.created_at AS ts,
        CASE WHEN m.deleted_at IS NULL AND (m.turn_id IS NULL OR m.variant=t.active_variant)
          AND NOT COALESCE(json_extract(m.meta,'$.recalled'),0) THEN m.content END AS content,
        CAST(COALESCE(json_extract(m.meta,'$.sub'),'') AS TEXT) AS sub,
        CAST(COALESCE(json_extract(m.meta,'$.caption'),'') AS TEXT) AS caption
        FROM messages m LEFT JOIN turns t ON t.id=m.turn_id
        WHERE m.conversation_id=?${range}
        ORDER BY m.created_at DESC,m.rowid DESC LIMIT ${PAGE}`,this.conversation,...args);
      const visible = batch.filter(row => row.content != null);
      if (visible.length && !await this.send({batch:visible})) {
        if (!this.closed) this.owner.chatIndexTooLarge = this.conversation;
        this.close();
        return false;
      }
      if (this.closed) return false;
      count += visible.length;
      if (!cursor.advance(batch.length===PAGE && batch[PAGE-1])) {
        this.count = count;
        this.buildMs = performance.now()-started;
        globalThis.WarmthFluid?.note?.('search-index',this.buildMs);
        return true;
      }
      // A round trip naturally yields. Also yield when a page was invisible.
      if (visible.length) since = performance.now();
      else if (performance.now()-since > 5) { await yieldForInput(); since=performance.now(); }
    }
    return false;
  }
}
export async function candidates(db, conversation, needle, includeCaption, signal) {
  const owner = db.raw;
  if (!owner || owner.searchClosed || !needle || !globalThis.Worker || signal?.aborted ||
      typeof globalThis.WarmthSearch?.fold!=='function' ||
      owner.chatIndexTooLarge === conversation || owner.inTx) return null;
  let index = owner.chatIndex;
  if (!index || index.conversation !== conversation) {
    index?.close();
    owner.chatIndex = index = new ThreadIndex(db, conversation);
  }
  index.touch();
  if (index.count == null) return null;
  const ids = await untilAborted(index.send({needle,includeCaption}),signal);
  return owner.chatIndex === index ? index.withTail(db,ids) : null;
}

// Only internal parameterized SQL reaches this boundary. Return a short list
// of hints. The caller rechecks every predicate and the SQLite revision before
// reading the actual rows. null = let the original, complete SQL query run.
export async function findPositions(db, conversation, plan) {
  const owner = db.raw;
  const {signal,needle,includeCaption,where,bindings,limit,day,indexed} = plan;
  if (!owner || owner.inTx) return null;
  if (owner.searchClosed) return [];
  const revision = owner.messageRevision;
  let index = null;
  if (indexed && needle && !day) {
    try {
      const ids = await candidates(db,conversation,needle,includeCaption,signal);
      if (signal.aborted) return [];
      if (owner.searchClosed) return [];
      if (revision !== owner.messageRevision || owner.inTx) return null;
      if (ids) return ids;
      if (owner.chatIndex?.conversation===conversation && owner.chatIndex.count==null)
        index = owner.chatIndex;
    } catch { /* Worker disabled by policy. Use bounded SQL pages. */ }
  }
  const ids = [], cursor = new Cursor();
  let since = performance.now();
  // Apply even an expensive filter to one ordered page at a time. Only the
  // hits and a single cursor row cross the SQL.js/JS boundary.
  while (!signal.aborted) {
    if (owner.searchClosed) return [];
    if (revision !== owner.messageRevision || owner.inTx) return null;
    const [range,args] = cursor.bounds();
    const rows = db.all(`WITH page AS MATERIALIZED (
      SELECT m.rowid AS pos, m.created_at AS ts, CASE WHEN ${where.join(" AND ")} THEN 1 ELSE 0 END AS hit
      FROM messages m LEFT JOIN turns t ON t.id=m.turn_id
      WHERE m.conversation_id=?${day ? ' AND m.created_at>=? AND m.created_at<?' : ''}${range}
      ORDER BY m.created_at DESC,m.rowid DESC LIMIT ${PAGE}
    ), boundary AS (SELECT pos FROM page ORDER BY ts DESC,pos DESC LIMIT 1 OFFSET ${PAGE-1})
    SELECT pos,ts,hit,pos=(SELECT pos FROM boundary) AS last FROM page
      WHERE hit OR pos=(SELECT pos FROM boundary)
      ORDER BY ts DESC,pos DESC`,...bindings,conversation,...(day||[]),...args);
    for (const row of rows) if (row.hit) {
      if (!Number.isSafeInteger(row.pos)) return null;
      ids.push(row.pos);
      if (ids.length===limit) return ids;
    }
    const last = rows[rows.length-1];
    if (!cursor.advance(last?.last && last)) return ids;
    // Recent/common terms can finish immediately. For rare queries share
    // the build already in progress instead of scanning the thread twice.
    if (index) {
      const ready = await untilAborted(index.ready,signal);
      if (signal.aborted) return [];
      if (ready && index===owner.chatIndex) {
        const hits = await untilAborted(index.send({needle,includeCaption}),signal);
        if (hits && index===owner.chatIndex) return index.withTail(db,hits);
      }
      index = null;
    }
    if (performance.now()-since > 5) { await yieldForInput(); since=performance.now(); }
  }
  return [];
}
