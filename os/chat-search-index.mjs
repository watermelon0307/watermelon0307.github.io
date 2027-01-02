// m.rowid breaks ties in idx_messages_conv. Seek one range for ordinary
// pages. Once a full page shares the previous timestamp, drain that tie
// by rowid. Repeated tuple bounds alone can rescan an entire import.
const PAGE = 384;
class Cursor {
  constructor(forward=false) { this.op=forward?'>':'<'; }
  bounds() {
    if (this.time == null) return ['', []];
    if (this.pos!=null && !this.tied)
      return [` AND (m.created_at,m.rowid)${this.op}(?,?)`,[this.time,this.pos]];
    return this.pos == null
      ? [` AND m.created_at${this.op}?`, [this.time]]
      : [` AND m.created_at=? AND m.rowid${this.op}?`, [this.time,this.pos]];
  }
  advance(last) {
    if (last) {
      if (!Number.isSafeInteger(last.pos) || !Number.isSafeInteger(last.ts)) throw Error("unsafe cursor");
      this.tied = this.time===last.ts;
      this.time = last.ts;
      this.pos = last.pos;
      return true;
    }
    if (!this.tied) return false;
    this.tied = false;
    this.pos = null;
    return true;
  }
}

// One failed worker belongs to this local database only. Silence during
// interactive search should not make every keystroke wait on the same
// broken module. Never penalize an ordinary cancellation or a slow scan
// that continues to acknowledge batches.
const retryAt=new WeakMap();
function deferWorker(owner,timeout=false) {
  if (owner.searchClosed || paused(owner)) return;
  retryAt.set(owner,performance.now()+15000);
  globalThis.WarmthFluid?.searchFailure?.(timeout);
}
const paused=owner=>(retryAt.get(owner)||0)>performance.now();
const FIRST_DELAY=Symbol('worker starting');
async function waitForWorker(index,promise,signal,allowCatchUp=false) {
  if (signal?.aborted) return null;
  let cancel,timer;
  const interrupted = new Promise(done => {
    cancel = () => done(null);
    signal?.addEventListener('abort',cancel,{once:true});
    function check() {
      if (signal?.aborted || index.closed) return cancel();
      // SQLite and a busy UI can spend most of an interval preparing
      // the first batch. Only time silence while the worker has work.
      const elapsed=index.pending.size ? performance.now()-index.lastProgress : 0;
      if (elapsed>=1200) {
        if (allowCatchUp && !index.received && signal===index.signal && !index.retiring &&
            index===index.owner.chatIndex && !globalThis.document?.hidden)
          return done(FIRST_DELAY);
        index.failWorker(true);
        return cancel();
      }
      timer=setTimeout(check,Math.ceil(1200-elapsed));
    }
    check();
  });
  try { return await Promise.race([promise,interrupted]); }
  finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
  }
}

function yieldForInput(waitingForWorker=false) {
  if (globalThis.WarmthSearch?.nextTask) return globalThis.WarmthSearch.nextTask(waitingForWorker);
  if (!waitingForWorker && globalThis.scheduler?.yield) return scheduler.yield();
  return new Promise(done => setTimeout(done,0));
}

// Kept on the SQLite owner, never on a global user or an IndexedDB key.
// The worker is only a hint. SQL still revalidates conversation, variant,
// visibility, dates and exact text, even if the worker returned a position.
// Only reuse a prepared statement during a single synchronous slice.
// sql.js can invalidate every statement on export, including an idle save.
class HistoryPages {
  constructor(db,conversation,known) {
    this.db=db;
    this.conversation=conversation;
    // Read the complete thread in forward index order. Imported histories
    // generally have contiguous increasing rowids. Only the worker consumes
    // these pages. The final SQL and the direct recent-page scan keep their
    // original newest-first ordering.
    this.cursor=new Cursor(true);
    this.more=true;
    // A dense single-room import can be read in bounded rowid ranges,
    // with no sort or lookup per row. Never walk a large sparse archive.
    if (known) {
      this.span={lo:known.lo,hi:known.hi};
      return;
    }
    const span=db.get('SELECT (SELECT min(rowid) FROM messages) AS lo,(SELECT max(rowid) FROM messages) AS hi');
    if (span && Number.isSafeInteger(span.lo) && Number.isSafeInteger(span.hi)) {
      const size=span.hi-span.lo+1;
      if (size>=4096 && size<=153600 && db.get(
        'SELECT 1 AS dense FROM messages WHERE conversation_id=? LIMIT 1 OFFSET ?',
        conversation,Math.floor(size*.8)
      )) this.span={lo:span.lo,hi:span.hi};
    }
  }
  release() {
    const stmt=this.stmt;
    this.stmt=this.sql=null;
    stmt?.free();
  }
  read(sql,values) {
    const raw=this.db.raw.db;
    if (!raw?.prepare || globalThis.ywMeasureSQL) return this.db.get(sql,...values);
    if (this.sql!==sql) {
      this.release();
      this.stmt=raw.prepare(sql);
      this.sql=sql;
    }
    try {
      this.stmt.bind(values);
      if (!this.stmt.step()) throw Error('missing search page');
      return this.stmt.getAsObject();
    } finally { this.stmt.reset(); }
  }
  next() {
    const {cursor}=this, size=512;

    // Keep ordered IDs separate. Plain rows need no JSON stringification.
    // 0xff cannot be a byte in valid UTF-8, even inside a control sequence.
    // D = skip, L = recheck in SQL. Neither carries any message text.
    const record=`CASE
          WHEN m.deleted_at IS NOT NULL OR
            (m.turn_id IS NOT NULL AND m.variant IS NOT (
              SELECT active_variant FROM turns WHERE id=m.turn_id
            )) THEN 'D'
          WHEN m.meta='{}' AND length(CAST(m.content AS BLOB))<=16384 THEN 'T'||m.content
          WHEN length(CAST(m.content AS BLOB))>16384 OR length(CAST(m.meta AS BLOB))>32768 THEN 'L'
          -- Only these exact import payloads have no search fields.
          WHEN m.meta IN ('{"imported":true}','{"imported":true,"source":"paste"}',
            '{"imported":true,"source":"import"}','{"imported":true,"source":"deepseek"}') THEN 'T'||m.content
          WHEN m.meta IS NOT NULL AND NOT json_valid(m.meta) THEN 'D'
          WHEN COALESCE(json_extract(m.meta,'$.recalled'),0) NOT IN (0,'') THEN 'D'
          -- Delivery receipts, model usage, quotes etc. don't change the
          -- searchable text. Avoid JSON-encoding the entire reply again.
          WHEN json_extract(m.meta,'$.sub') IS NULL AND json_extract(m.meta,'$.caption') IS NULL THEN 'T'||m.content
          ELSE json_array(m.content,
            CAST(COALESCE(json_extract(m.meta,'$.sub'),'') AS TEXT),
            CAST(COALESCE(json_extract(m.meta,'$.caption'),'') AS TEXT))
          END`;
    if (this.span) {
      const width=this.sliced ? 128 : size;
      if (this.skip) {
        while (this.span.lo<=this.span.hi && this.skip[(this.span.lo-this.start)/width]===1)
          this.span.lo+=width;
        if (this.span.lo>this.span.hi) {
          this.more=false;
          return {n:0};
        }
      }
      const {lo,hi}=this.span;
      let end=Math.min(lo+width-1,hi);
      if (this.sliced) {
        // A query that needs the worker can still omit 128-row runs.
        // Combine adjacent matches without crossing a 512-row boundary.
        while (end<hi && (end+1-this.start)%size && !this.skip[(end+1-this.start)/width])
          end=Math.min(end+width,hi);
      }
      const page=this.read(`SELECT count(*) AS n,json_group_array(m.rowid) AS ids,
        CAST(group_concat(${record},x'ff') AS BLOB) AS packed
        FROM messages m NOT INDEXED
        WHERE m.conversation_id=? AND m.rowid BETWEEN ? AND ?`,[this.conversation,lo,end]);
      this.span.lo=end+1;
      this.more=end<hi;
      return page;
    }
    const [range,args]=cursor.bounds();
    const page=this.read(`SELECT count(*) AS n, max(ts) AS ts, json_group_array(pos) AS ids,
      CAST(group_concat(entry,x'ff') AS BLOB) AS packed FROM (
        SELECT m.rowid AS pos,m.created_at AS ts,${record} AS entry
        FROM messages m
        WHERE m.conversation_id=?${range}
        ORDER BY m.created_at ASC,m.rowid ASC LIMIT ${size}
      )`,[this.conversation,...args]);
    const {n,ts,ids}=page;
    if (n===size) {
      // JSON array of integer rowids. Decode just the final one on the UI.
      const pos=Number(ids.slice(ids.lastIndexOf(',')+1,-1));
      cursor.advance({pos,ts});
    } else this.more=cursor.advance(null);
    return page;
  }
}

// Only the owner and current revision may reuse the capacity hint. Never
// put search terms, message text or results into persistent storage.
const largeThreads=new WeakMap();
function large(owner,conversation) {
  const saved=largeThreads.get(owner);
  return !!saved && saved.conversation===conversation && saved.revision===owner.messageRevision &&
    saved.epoch===owner.chatSearchEpoch;
}

// A bound edit of one row does not reorder the archive. Erase all
// information for its original slice and make it a candidate
// for every term until the directory expires. Actual text, including
// captions and visibility flags, is always evaluated by the final SQL.
// Text indexes and in-flight builds still retire on any historical edit.
function invalidateBlock(owner,conversation,directory,sql,values,scans) {
  if (!Array.isArray(values) || !sql || sql.length>512 || owner.inTx ||
      !owner.db?.prepare || owner.searchClosed || owner.db.getRowsModified?.()!==1) return false;
  const match=/^UPDATE\s+messages\s+SET\s+(?:content\s*=\s*\?(\s*,\s*meta\s*=\s*\?)?|meta\s*=\s*\?)\s+WHERE\s+id\s*=\s*\?\s*;?$/i.exec(sql.trim());
  if (!match || values.length!==(match[1]?3:2)) return false;
  const id=values.at(-1);
  if (typeof id!=='string' || !id || id.length>256 || id.includes('\0')) return false;
  const blocks=globalThis.WarmthSearch?.blocks;
  if (blocks?.format!==1 || blocks.BLOCK!==512 || blocks.WORDS!==1024) return false;
  // The write has already finished. Limit this to a single primary-key
  // lookup, without loading the message itself or re-entering write hooks.
  const stmt=owner.db.prepare('SELECT rowid FROM messages WHERE id=? AND conversation_id=?');
  try {
    stmt.bind([id,conversation]);
    if (!stmt.step()) return true;
    const [pos]=stmt.get();
    if (!Number.isSafeInteger(pos) || pos<directory.lo || pos>directory.hi) return false;
    if (directory.format!==1 && directory.format!==2) return false;
    const parts=directory.format===2 ? 4 : 1, width=blocks.WORDS/parts;
    const at=Math.floor((pos-directory.lo)/(blocks.BLOCK/parts))*width;
    if (at+width>directory.bits.length) return false;
    directory.bits.fill(0xffffffff,at,at+width);
    (directory.dirty??=new Set()).add(at);
    // During a bounded lookup only, remember which rows can have
    // changed in a slice that was already checked or excluded.
    for (const changed of scans) if (changed.size<=96) changed.add(pos);
    return true;
  } finally {
    stmt.free();
  }
}

// Retain at most one directory. Neither text, query strings nor result IDs
// survive a large scan. Directory bytes are private to this owner and released
// on unknown writes, replacement, logout, backgrounding or expiry.
function rememberBlocks(owner,conversation,directory,range,signal) {
  if (signal?.aborted || !range || directory?.lo!==range.lo || directory.hi!==range.hi ||
      globalThis.navigator?.deviceMemory<=2 || globalThis.WarmthFluid?.policy?.preload===false ||
      !large(owner,conversation) || !Number.isSafeInteger(owner.messageRevision) || owner.searchClosed || owner.inTx ||
      globalThis.document?.hidden || globalThis.YWIdn?.isCurrent?.()===false) return;
  const hint=largeThreads.get(owner);
  owner.searchBlocks?.release();
  hint.directory=directory;
  hint.tail=new SearchTail(conversation);
  const scans=hint.scans=new Set();
  // Until the first real query, closing the sheet releases the directory
  // just like cancelling a speculative text index. Allow a later picker to
  // try again. Never keep its AbortSignal with a claimed or expired hint.
  const claim=()=>{
    signal?.removeEventListener('abort',release);
    signal=null;
  };
  const release=()=>{
    clearTimeout(timer);
    if (signal && largeThreads.get(owner)===hint) largeThreads.delete(owner);
    claim();
    delete hint.directory;
    delete hint.tail;
    scans.clear();
    delete hint.scans;
    if (owner.searchBlocks?.release===release) delete owner.searchBlocks;
  };
  const timer=setTimeout(release,90000);
  signal?.addEventListener('abort',release,{once:true});
  owner.searchBlocks={
    release,claim,
    current:id=>id===conversation && large(owner,id),
    write(sql,values) {
      if (hint.revision+1!==owner.messageRevision || !hint.tail ||
          (!hint.tail.noteWrite(sql,values) && !invalidateBlock(owner,conversation,directory,sql,values,scans))) {
        release();
        return;
      }
      hint.revision=owner.messageRevision;
    }
  };
}

// Only a final, successful reply can repair a mask. An edit, cancellation,
// expired directory or a worker from an older shell leaves all dirty slices
// searchable. A sparse result must never replace the complete directory.
function refreshMasks(owner,conversation,{prior,skip},updated) {
  if (owner.inTx || !large(owner,conversation) || largeThreads.get(owner).directory!==prior ||
      globalThis.document?.hidden || globalThis.WarmthFluid?.policy?.preload===false ||
      updated.format!==2 || updated.lo!==prior.lo || updated.hi!==prior.hi ||
      !(updated.bits instanceof Uint32Array) || updated.bits.length!==prior.bits.length ||
      skip.length*256!==prior.bits.length) return;
  for (const at of prior.dirty) {
    if (skip[at/256]!==0) continue;
    prior.bits.set(updated.bits.subarray(at,at+256),at);
    prior.dirty.delete(at);
  }
}

function excludedPages(directory,needle,slices=false) {
  const blocks=globalThis.WarmthSearch?.blocks;
  if (blocks?.format!==1 || blocks.BLOCK!==512 ||
      (slices && !blocks.missesSlices)) return null;
  return blocks.exclusions(directory,needle,slices);
}

// A few disjoint ranges can cost more to hand to a new worker
// than to verify in short SQLite slices. Never hold a prepared statement
// across a yield: exporting an idle snapshot can reopen the database.
async function checkNearby(db,conversation,plan,hint,ranges,expired) {
  const owner=db.raw, revision=owner.messageRevision;
  // Only the route that will perform the final visibility and text SQL
  // may accept additional candidates. An unknown write releases the hint.
  const changes=plan.acceptRevision && !plan.preview && hint.scans?.size<4 ? new Set() : null;
  const current=()=>!owner.inTx && hint.tail && (revision===owner.messageRevision ||
    (changes && changes.size<=96 && hint.scans?.has(changes) &&
      largeThreads.get(owner)===hint && large(owner,conversation)));
  if (changes) hint.scans.add(changes);
  try {
    return await verifyRanges(db,conversation,plan,hint,ranges,expired,current,changes);
  } finally {
    hint.scans?.delete(changes);
  }
}
async function verifyRanges(db,conversation,plan,hint,ranges,expired,current,changes) {
  const {signal,where,bindings}=plan;
  const sql=`SELECT m.rowid AS pos FROM messages m NOT INDEXED LEFT JOIN turns t ON t.id=m.turn_id
    WHERE m.rowid BETWEEN ? AND ? AND m.conversation_id=? AND ${where.join(" AND ")}`;
  const ids=[];
  const started=performance.now();
  let since=started;
  for (const {lo,hi} of ranges) {
    for (let from=lo;from<=hi;from+=128) {
      if (signal.aborted || expired()) return [];
      if (!current()) return null;
      const rows=db.all(sql,from,Math.min(hi,from+127),conversation,...bindings);
      for (const row of rows) ids.push(row.pos);
      if (performance.now()-since>5) { await yieldForInput(); since=performance.now(); }
    }
  }
  if (signal.aborted || expired()) return [];
  if (!current()) return null;
  const finalRevision=db.raw.messageRevision;
  if (changes) for (const pos of changes) ids.push(pos);
  const result=hint.tail.withTail(db,ids);
  if (finalRevision!==db.raw.messageRevision || !current()) return null;
  if (changes && result) plan.acceptRevision(finalRevision);
  if (result) globalThis.WarmthFluid?.note?.('search-scan',performance.now()-started);
  return result;
}

// Neither the directory nor the ranges can grant visibility: these hints
// go through the exact SQL below, even for appended rows.
function nearby(db,conversation,plan,expired,maxBlocks=plan.recheck ? 32 : 24) {
  const {needle}=plan;
  const owner=db.raw;
  if (!large(owner,conversation)) return null;
  const directory=largeThreads.get(owner).directory;
  if (!directory) return null;
  owner.searchBlocks?.claim?.();
  const sliced=directory.format===2, width=sliced?128:512;
  const skip=excludedPages(directory,needle,sliced);
  if (!skip) return null;
  const ranges=[];
  let blocks=0,previous=-1;
  for (let i=0;i<skip.length;i++) {
    if (skip[i]) continue;
    const page=sliced?i>>>2:i;
    if (page!==previous && ++blocks>maxBlocks) return null;
    previous=page;
    const lo=directory.lo+i*width;
    ranges.push({lo,hi:Math.min(lo+width-1,directory.hi)});
  }
  // An edit clears its mask, making the slice a possible hit for every
  // query. Avoid spinning up a new worker just to read a handful of
  // scattered slices. Cap the added work by row span, even on legacy
  // 512-row pages. The final query rechecks all filters and permissions.
  if (blocks>12 && ranges.length*width>maxBlocks*128) return null;
  const hint=largeThreads.get(owner);
  if (blocks>2) return checkNearby(db,conversation,plan,hint,ranges,expired);
  const positions=[];
  for (const {lo,hi} of ranges) for (let pos=lo;pos<=hi;pos++) positions.push(pos);
  return hint.tail.withTail(db,positions);
}

class SearchTail {
  constructor(conversation) { this.conversation=conversation; }
  // Keep at most one short tail of *IDs* next to an immutable index. New
  // text, including streaming checkpoints, stays in SQLite. Unknown writes,
  // edits to indexed history and undo always discard the index.
  added = new Set();
  turns = new Set();
  noteWrite(sql,values) {
    if (!values || !sql || sql.length>512) return false;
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
}

class ThreadIndex extends SearchTail {
  constructor(db, conversation) {
    super(conversation);
    this.owner = db.raw;
    this.next = 0;
    this.pending = new Map();
    // A blocked constructor never fires an error event. Record it before
    // returning to the caller's ordered SQL fallback.
    try { this.worker = new Worker(new URL('./chat-search-worker.js', import.meta.url)); }
    catch (error) { deferWorker(this.owner); throw error; }
    this.worker.onmessage = ({data}) => {
      const task = this.pending.get(data?.id);
      if (task) {
        this.lastProgress=performance.now();
        this.received=(this.received||0)+1;
        task(data.value);
        if (this.retiring) this.retireAfterAnswer();
      }
    };
    this.worker.onerror = event => { event.preventDefault(); this.failWorker(); };
    this.worker.onmessageerror = () => this.failWorker();
    this.touch();
    // Leave the caller a turn before starting the first SQLite batch.
    this.ready = new Promise(done => setTimeout(done,0)).then(() => this.build(db))
      .catch(() => { this.close(); return false; });
  }
  watchQuery(needle,includeCaption,signal) {
    if (this.closed || this.count!=null || this.probe) return;
    this.probe={needle,includeCaption,scanOnly:large(this.owner,this.conversation)};
    this.signal=signal;
    if (this.probe.scanOnly || this.blocksOnly) this.watchScan();
  }
  watchScan() {
    const signal=this.signal;
    if (!signal || this.stopScan) return;
    if (signal.aborted) { this.close(); return; }
    const cancel=()=>this.close();
    signal.addEventListener('abort',cancel,{once:true});
    this.stopScan=()=>signal.removeEventListener('abort',cancel);
  }
  releaseQuery() {
    this.stopScan?.();
    this.signal=this.stopScan=this.probe=null;
  }
  noteWrite(sql,values) {
    return !this.closed && this.count!=null && super.noteWrite(sql,values);
  }
  // On memory pressure stop speculative work and drop idle indexes now.
  // A requested search can still use its answer. Let the promise chain
  // finish before terminating so it doesn't start another scan in SQL.
  trim() {
    if (this.closed) return;
    if (this.unwatch || (this.count!=null && !this.pending.size)) return this.close();
    this.retiring=true;
  }
  retireAfterAnswer() {
    if (this.closed || this.count==null || this.pending.size) return;
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>{
      if (!this.pending.size) this.close();
    },0);
  }
  touch() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.close(), 120000);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.releaseQuery();
    this.unwatch?.();
    clearTimeout(this.timer);
    this.worker.terminate();
    this.repair=null;
    this.added.clear();
    this.turns.clear();
    for (const finish of this.pending.values()) finish(null);
    if (this.owner.chatIndex === this) this.owner.chatIndex = null;
  }
  failWorker(timeout=false) {
    if (this.closed) return;
    if (this.owner.chatIndex===this) deferWorker(this.owner,timeout);
    this.close();
  }
  send(data) {
    if (this.closed) return Promise.resolve(null);
    return new Promise(resolve => {
      const id = ++this.next;
      const timeout = setTimeout(() => this.failWorker(true), 5000);
      if (!this.pending.size) this.lastProgress=performance.now();
      this.pending.set(id, value => {
        this.pending.delete(id);
        clearTimeout(timeout); resolve(value);
      });
      try { this.worker.postMessage({...data,id},data.buffers?.map(part=>part.buffer)||[]); } catch { this.failWorker(); }
    });
  }
  async build(db) {
    if (this.closed || this.owner.searchClosed || globalThis.YWIdn?.isCurrent?.()===false) {
      this.close(); return false;
    }
    const started=performance.now(), inflight=[];
    const {messageRevision,chatSearchEpoch}=this.owner;
    const small=globalThis.navigator?.deviceMemory<=2 || globalThis.WarmthFluid?.policy?.preload===false;
    const enabled=!small && !globalThis.document?.hidden;
    const hint=enabled && large(this.owner,this.conversation) && largeThreads.get(this.owner);
    const prior=hint?.directory;
    const sliced=prior?.format===2;
    const skip=prior && this.probe?.scanOnly && excludedPages(prior,this.probe.needle,sliced);
    const pages=new HistoryPages(db,this.conversation,skip && prior);
    let range;
    if (skip) {
      // Retained only across known writes. Scan the old span, including
      // dirtied blocks. Appends (also inserts into gaps) and newly active
      // turns are independently unioned into the final SQL verification.
      this.added=new Set(hint.tail.added);
      this.turns=new Set(hint.tail.turns);
      pages.start=prior.lo;
      pages.skip=skip;
      pages.sliced=sliced;
      // Refresh invalidated masks during a necessary scan, never in a
      // second pass or with another request. Keep the old tail, owner,
      // expiry and every unscanned slice. This is not a complete index.
      if (sliced && prior.dirty?.size && !small && !this.retiring) {
        this.repair={prior,skip};
        range={lo:prior.lo,hi:prior.hi};
      }
      this.limited=true;
    } else if (!prior && enabled && pages.span) this.range=range={...pages.span};
    const speculative=!!(this.prepareSignal && range);
    let readBytes=0;
    const target=(small?128:256)*1024;
    const slots=small?2:3;
    let queued=0;
    let buffers=[], keys=[], bytes=0;
    let count=0,since=started;
    const consume=async()=>{
      const batch=inflight.shift();
      const result=await batch.response;
      queued-=batch.bytes;
      if (result?.layout===2 && result.blocksOnly && !this.closed) {
        this.blocksOnly=true;
        this.watchScan();
      }
      if (result?.layout===2 && result.limited && !this.closed) {
        if (!large(this.owner,this.conversation)) {
          this.owner.searchBlocks?.release();
          largeThreads.set(this.owner,{conversation:this.conversation,
            revision:this.owner.messageRevision,epoch:this.owner.chatSearchEpoch});
        }
        this.limited=true;
        this.watchScan();
      }
      if (result?.layout!==2 || !Number.isInteger(result.visible)) {
        if (!this.closed && !this.limited) this.owner.chatIndexTooLarge=this.conversation;
        this.close();
        return;
      }
      count+=result.visible;
    };
    try {
      while (pages.more && !this.closed) {
        if (this.owner.inTx || this.owner.searchClosed || globalThis.YWIdn?.isCurrent?.()===false) {
          this.close(); return false;
        }
        const {packed,ids,n}=pages.next();
        if (n) {
          // Only transfer buffers we own in full, never a view onto the heap.
          const owned=packed.byteOffset===0 && packed.byteLength===packed.buffer.byteLength
            ? packed : packed.slice();
          // A large picker is not a request to scan an unlimited archive.
          // Stop speculation at 64 MiB of input, or sooner on a slow device.
          readBytes+=owned.byteLength;
          if (speculative && this.prepareSignal && (readBytes>64*1024*1024 || performance.now()-started>5000)) {
            this.close(); return false;
          }
          keys.push(ids);
          buffers.push(owned);
          bytes+=owned.byteLength;
        }
        // Transfer up to four small pages in one call. Never concatenate
        // buffers or hold extra large pages while the worker is behind.
        if (buffers.length && (!pages.more || buffers.length===4 || bytes>=target)) {
          queued+=bytes;
          inflight.push({bytes,response:this.send({buffers,keys,bounded:true,probe:this.probe,range,
            prepareBlocks:speculative,
            lowMemory:globalThis.WarmthFluid?.policy?.lowMemory===true})});
          range=undefined;
          buffers=[];
          keys=[];
          bytes=0;
        }
        // Pipeline short messages without queuing extra large batches.
        // Saturation by bytes also applies to a single very long page.
        while (inflight.length>=slots || queued>=target*2) {
          // A worker response already yields to browser input. Avoid adding
          // a second clamped timer while still bounding CPU-only stretches.
          const turns=this.received;
          pages.release();
          await consume();
          if (this.received!==turns) since=performance.now();
        }
        if (pages.more && !this.closed && performance.now()-since>5) {
          pages.release();
          await yieldForInput();
          since=performance.now();
        }
      }
    } finally { pages.release(); }
    while (inflight.length && !this.closed) await consume();
    if (this.closed) return false;
    if (this.blocksOnly) {
      const directory=await this.send({finishBlocks:true});
      const owner=this.owner;
      if (!this.closed && owner===db.raw && owner.chatIndex===this && !this.retiring && directory &&
          owner.messageRevision===messageRevision && owner.chatSearchEpoch===chatSearchEpoch &&
          !owner.inTx && !owner.searchClosed && !this.signal?.aborted && this.range && speculative) {
        owner.searchBlocks?.release();
        largeThreads.set(owner,{conversation:this.conversation,revision:owner.messageRevision,epoch:owner.chatSearchEpoch});
        rememberBlocks(owner,this.conversation,directory,this.range,this.prepareSignal);
        this.prepared=!!owner.searchBlocks;
        // Count a usable compact directory, even though its worker now
        // exits without returning the usual resident text index.
        if (this.prepared) this.recordBuild(started);
      }
      this.close();
      return false;
    }
    if (!this.limited) this.releaseQuery();
    this.count=count;
    if (this.retiring) this.retireAfterAnswer();
    // A bounded, single-query scan does not create a resident text index.
    this.recordBuild(started,this.limited?'search-scan':'search-index');
    return true;
  }
  recordBuild(started,metric='search-index') {
    this.buildMs=performance.now()-started;
    globalThis.WarmthFluid?.note?.(metric,this.buildMs);
  }
}
// Called by the top-level search helper only while one room's picker is
// visible. No rows or user strings are returned across the frame boundary.
export function prepare(db,conversation,signal) {
  const owner=db?.raw;
  if (!owner || owner.inTx || owner.searchClosed || owner.chatIndex ||
      paused(owner) || owner.chatIndexTooLarge===conversation || large(owner,conversation) || !conversation || !signal || signal.aborted ||
      !globalThis.Worker || !globalThis.WarmthSearch?.fold || document.hidden ||
      globalThis.WarmthFluid?.policy?.preload===false || globalThis.YWIdn?.isCurrent?.()===false) return;
  // An index-only probe keeps short rooms on the inexpensive direct path.
  const exists=db.get(`SELECT 1 AS enough FROM messages
    WHERE conversation_id=? LIMIT 1 OFFSET 1535`,conversation);
  if (!exists || !db.get('SELECT 1 AS present FROM conversations WHERE id=?',conversation)) return;
  const index=owner.chatIndex=new ThreadIndex(db,conversation);
  const close=()=>index.close();
  index.prepareSignal=signal;
  signal.addEventListener('abort',close,{once:true});
  index.unwatch=()=>{
    signal.removeEventListener('abort',close);
    index.unwatch=index.prepareSignal=null;
  };
}
export async function candidates(db, conversation, needle, includeCaption, signal) {
  const owner = db.raw;
  if (!owner || owner.searchClosed || !needle || !globalThis.Worker || signal?.aborted ||
      typeof globalThis.WarmthSearch?.fold!=='function' ||
      paused(owner) || owner.chatIndexTooLarge === conversation || owner.inTx) return null;
  let index = owner.chatIndex;
  if (!index || index.conversation !== conversation) {
    index?.close();
    owner.chatIndex = index = new ThreadIndex(db, conversation);
  }
  // A real search now owns the regular two-minute cache, even when the
  // initiating sheet is dismissed later.
  index.unwatch?.();
  index.touch();
  if (index.count == null) {
    index.watchQuery(needle,includeCaption,signal);
    return null;
  }
  const ids = await waitForWorker(index,index.send({needle,includeCaption}),signal);
  return owner.chatIndex === index ? index.withTail(db,ids) : null;
}

const PREVIEW_WINDOW=3*PAGE;

// Fold a bounded batch once. Newlines keep normalization contexts separate.
// Grouped plain rows only search the body. The classic picker also
// includes empty caption and subtitle slots. Older engines terminate SQL
// callbacks at NUL, so test those records individually there. The current
// engine can pass the complete length without scanning each row twice.
// Never grant a hit, send message text across a frame, or skip an uncertain
// page. The normal per-message query remains authoritative.
function emptyPreview(db,plan,cursor,range,values,prepare=false) {
  const {preview,needle,bindings}=plan, format=globalThis.WarmthSearch?.blocks;
  const reuse=preview.directory && format?.format===1 && format.addText && format.missesPage && (prepare || needle.length>=2) &&
    !globalThis.document?.hidden && !(globalThis.navigator?.deviceMemory<=2) &&
    globalThis.WarmthFluid?.policy?.preload===true;
  const key=reuse && JSON.stringify([bindings[0],preview.actor,plan.stopAt,preview.grouped,
    cursor.time,cursor.pos,!!cursor.tied]);
  if (reuse) {
    const saved=preview.directory.read(key);
    if (prepare && saved) return saved;
    const skip=!!(!prepare && saved && format.missesPage(saved.bits,needle));
    if (!prepare) globalThis.WarmthFluid?.countSearchPage?.(skip);
    if (skip) return saved;
  } else if (prepare) return;
  const source=`FROM messages m LEFT JOIN turns t ON t.id=m.turn_id
    WHERE m.conversation_id=?${range} ORDER BY m.created_at DESC,m.rowid DESC`;
  const {n,possible}=db.get(`SELECT count(*) AS n,
    ${reuse?'yw_preview_test':'yw_page_match'}(COALESCE(group_concat(sample,char(10)),''),?) AS possible FROM (
      SELECT CASE WHEN ${preview.eligible} THEN
        CASE WHEN typeof(m.content)='text' AND length(CAST(m.content AS BLOB))<=1024
          ${db.raw.countedSearchText?'':'AND instr(m.content,char(0))=0'} AND (m.meta IS NULL OR m.meta='{}' OR
            (length(CAST(m.meta AS BLOB))<=1024 AND instr(m.meta,'\\u0000')=0)) THEN
            CASE WHEN m.kind='text' AND (m.meta IS NULL OR m.meta='{}') THEN ${preview.grouped?'m.content':"m.content||'  '"}
              ELSE ${preview.body} END
          WHEN ${prepare?"0":preview.match} THEN char(1) ELSE char(2) END END AS sample
        ${source} LIMIT ${PREVIEW_WINDOW})`,prepare?"":needle,...bindings,...values);
  const proof=reuse && possible instanceof Uint8Array && possible.byteLength===format.WORDS*4;
  if ((!proof && possible!==0 && !prepare) || !Number.isInteger(n)) return null;
  // Seek by timestamp and rowid. Positional offsets are bounded within the
  // current range, never relative to the beginning of a 100k-row history.
  const last=n===PREVIEW_WINDOW ? db.get(`SELECT m.rowid AS pos,m.created_at AS ts
    FROM messages m WHERE m.conversation_id=?${range}
    ORDER BY m.created_at DESC,m.rowid DESC LIMIT 1 OFFSET ${PREVIEW_WINDOW-1}`,...values) : null;
  if (n===PREVIEW_WINDOW && (!Number.isSafeInteger(last?.pos) || !Number.isSafeInteger(last.ts))) return null;
  if (proof && n>=PAGE && preview.current()) {
    preview.directory.save(key,new Uint32Array(possible.slice().buffer),last);
  }
  return {last};
}

// At most one local task per database. Start just beyond the recent
// messages, which are always read directly. The normal reader can cancel
// the rest and reuse the completed pages without joining the job.
const preparing=new WeakSet();
export async function preparePreviews(db,conversation,plan) {
  const owner=db.raw, format=globalThis.WarmthSearch?.blocks;
  if (!owner || preparing.has(owner) || owner.inTx || owner.searchClosed ||
      !plan.preview.current() || format?.format!==1 || !format.addText || !format.missesPage) return;
  preparing.add(owner);
  try {
    const cursor=new Cursor(), started=performance.now();
    const first=db.get(`SELECT m.rowid AS pos,m.created_at AS ts
      FROM messages m WHERE m.conversation_id=?
      ORDER BY m.created_at DESC,m.rowid DESC LIMIT 1 OFFSET ${PAGE-1}`,conversation);
    if (!first || first.ts<=plan.stopAt || !cursor.advance(first)) return;
    let since=started;
    // Stop after 110,592 older records at most. Yield between short slices
    // so entering text can take priority over preparing the next page.
    for (let i=0;i<96 && performance.now()-started<2400;i++) {
      if (!plan.preview.current()) break;
      const [range,args]=cursor.bounds();
      const page=emptyPreview(db,plan,cursor,range,[conversation,...args],true);
      if (!page || (page.last && page.last.ts<=plan.stopAt) || !cursor.advance(page.last)) break;
      if (performance.now()-since>=4) {
        // scheduler.yield carries the calling task's priority. These pages
        // are optional, so prefer a background slot, or the timer queue
        // instead of another immediate MessageChannel turn.
        if (globalThis.scheduler?.postTask)
          await scheduler.postTask(()=>{}, {priority:"background"});
        else await new Promise(resolve=>setTimeout(resolve,0));
        since=performance.now();
      }
    }
  } finally { preparing.delete(owner); }
}

// Only internal parameterized SQL reaches this boundary. Return a short list
// of hints. The caller rechecks every predicate and the SQLite revision before
// reading the actual rows. null = let the original, complete SQL query run.
export async function findPositions(db, conversation, plan) {
  const owner = db.raw;
  const {signal,needle,includeCaption,where,bindings,limit,day,indexed} = plan;
  if (!owner || owner.inTx) return null;
  const epoch=owner.chatSearchEpoch;
  const expired=()=>owner.searchClosed || owner!==db.raw || owner.chatSearchEpoch!==epoch ||
    (plan.preview && !plan.preview.current()) ||
    globalThis.YWIdn?.isCurrent?.()===false;
  if (expired()) return [];
  const revision = owner.messageRevision;
  const canReuse = indexed && needle && !day && !signal.aborted &&
    typeof globalThis.WarmthSearch?.fold==='function' && owner.chatIndexTooLarge!==conversation;
  const mayIndex = canReuse && globalThis.Worker && !paused(owner);
  // A failed worker only suspends work that actually needs one. A compact
  // directory from a completed scan is still valid for this profile and
  // revision. Reuse it for narrow queries, never for an arbitrary full scan.
  const recover = () => {
    if (!canReuse || owner.chatIndex || signal.aborted || expired() ||
        revision!==owner.messageRevision || owner.inTx) return null;
    return nearby(db,conversation,plan,expired,32);
  };
  if (canReuse && !mayIndex) {
    const positions=recover();
    if (positions) return positions;
  }
  let buildAfterPage = false;
  let index = null;
  if (mayIndex) {
    const active=owner.chatIndex;
    if (active?.limited || active?.probe?.scanOnly) {
      if (active.probe?.needle!==needle || active.probe?.includeCaption!==includeCaption)
        active.close();
    }
    if (!owner.chatIndex) {
      const positions=nearby(db,conversation,plan,expired);
      if (positions) return positions;
    }
    if (owner.chatIndex?.conversation === conversation) {
      try {
        const ids = await candidates(db,conversation,needle,includeCaption,signal);
        if (signal.aborted || expired()) return [];
        if (revision !== owner.messageRevision || owner.inTx) return null;
        if (ids) return ids;
        if (owner.chatIndex?.conversation===conversation && owner.chatIndex.count==null)
          index = owner.chatIndex;
      } catch { /* Continue with bounded SQL pages. */ }
    } else {
      // A short conversation or a full page of recent hits can answer
      // immediately. Don't spin up a worker to index it again afterwards.
      owner.chatIndex?.close();
      buildAfterPage = true;
    }
  }
  const ids = [], cursor = new Cursor();
  let exactPages=1;
  let since = performance.now();
  // Apply even an expensive filter to one ordered page at a time. Only the
  // hits and a single cursor row cross the SQL.js/JS boundary.
  let catchUp=0;
  try {
    while (!signal.aborted) {
      if (expired()) return [];
      if (revision !== owner.messageRevision || owner.inTx) return null;
      const [range,args] = cursor.bounds();
      if (plan.preview && !exactPages) {
        const empty=emptyPreview(db,plan,cursor,range,[conversation,...args]);
        if (empty) {
          if (empty.last && Number.isSafeInteger(plan.stopAt) && empty.last.ts<=plan.stopAt) return ids;
          if (!cursor.advance(empty.last)) return ids;
          if (performance.now()-since > 5) { await yieldForInput(); since=performance.now(); }
          continue;
        }
        exactPages=PREVIEW_WINDOW/PAGE;
      }
      if (exactPages) --exactPages;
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
      // The drawer already enforced this exclusive boundary in SQL. Every
      // subsequent page is at least as old, even across a timestamp tie.
      if (last?.last && Number.isSafeInteger(plan.stopAt) && last.ts<=plan.stopAt) return ids;
      if (!cursor.advance(last?.last && last)) return ids;
      // Recent/common terms can finish immediately. For rare queries share
      // the build already in progress instead of scanning the thread twice.
      if (buildAfterPage) {
        buildAfterPage = false;
        if (signal.aborted || expired()) return [];
        try {
          index = owner.chatIndex = new ThreadIndex(db, conversation);
          index.watchQuery(needle,includeCaption,signal);
        } catch {
          const positions=recover();
          if (positions) return positions;
        }
      }
      while (index) {
        // The first batch may still be downloading the worker's scripts.
        // Resume this query's exact SQL cursor at the normal timeout. Do not
        // wait longer for a reply or send the worker a second copy of a page.
        if (catchUp) {
          if (signal.aborted || expired()) return [];
          if (revision!==owner.messageRevision || owner.inTx) return null;
          if (!index.closed && !index.received) {
            if (performance.now()<catchUp) break;
            index.failWorker(true);
          }
          catchUp=0;
        }
        const ready = await waitForWorker(index,index.ready,signal,!plan.preview);
        if (ready===FIRST_DELAY) {
          catchUp=performance.now()+600;
          if (signal.aborted || expired()) return [];
          if (revision!==owner.messageRevision || owner.inTx) return null;
          // A previous scan can still cover a sparse query at the wider
          // recovery budget. Use its exact SQL checks now instead of
          // walking unrelated cursor pages during the late-reply window.
          // The finally below retires the silent worker on this path too.
          if (owner.searchBlocks?.current(conversation)) {
            const positions=nearby(db,conversation,plan,expired,32);
            if (positions) return positions;
          }
          break;
        }
        if (signal.aborted || expired()) return [];
        if (revision!==owner.messageRevision || owner.inTx) return null;
        // A query may arrive after the picker has dropped its first text
        // page. Reuse the completed directory, even for a multi-range scan.
        if (index.prepared && !owner.chatIndex && !paused(owner) && large(owner,conversation)) {
          const positions=nearby(db,conversation,plan,expired);
          if (positions) return positions;
          try {
            index=owner.chatIndex=new ThreadIndex(db,conversation);
            index.watchQuery(needle,includeCaption,signal);
            continue;
          } catch { break; }
        }
        if (ready && index===owner.chatIndex) {
          const answer = await waitForWorker(index,index.send({needle,includeCaption,takeDirectory:index.limited}),signal);
          if (signal.aborted || expired()) return [];
          if (index===owner.chatIndex) {
            // A streaming search is valid for exactly one query. Terminate
            // the worker instead of keeping that query or its candidates.
            try {
              if (answer?.directory && Array.isArray(answer.ids)) {
                if (revision===owner.messageRevision && index.limited && !index.retiring) {
                  if (index.repair) refreshMasks(owner,conversation,index.repair,answer.directory);
                  else rememberBlocks(owner,conversation,answer.directory,index.range);
                }
                return index.withTail(db,answer.ids);
              }
              if (Array.isArray(answer)) return index.withTail(db,answer);
            }
            finally { if (index.limited) index.close(); }
          }
        }
        if (paused(owner)) {
          const positions=recover();
          if (positions) return positions;
        }
        index = null;
      }
      if (catchUp || performance.now()-since > 5) {
        await yieldForInput(!!catchUp);
        since=performance.now();
      }
    }
    return [];
  } finally {
    // An early result, a cancellation or a new owner must not leave a
    // stalled worker, its watchdog or a private query in the background.
    if (catchUp && index && !index.closed) {
      if (signal.aborted || expired() || owner.inTx || revision!==owner.messageRevision)
        index.close();
      else if (!index.received) index.failWorker(true);
      else if (index.count==null || index.limited) index.close();
    }
  }
}
