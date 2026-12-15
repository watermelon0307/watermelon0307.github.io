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
    let time = Number.MAX_SAFE_INTEGER, pos = time, count = 0;
    const started = performance.now();
    while (!this.closed) {
      const batch = db.all(`SELECT m.rowid AS pos,m.created_at AS ts,m.content,
        COALESCE(json_extract(m.meta,'$.sub'),'') AS sub,
        COALESCE(json_extract(m.meta,'$.caption'),'') AS caption
        FROM messages m LEFT JOIN turns t ON t.id=m.turn_id
        WHERE m.conversation_id=? AND m.deleted_at IS NULL
        AND (m.turn_id IS NULL OR m.variant=t.active_variant)
        AND NOT COALESCE(json_extract(m.meta,'$.recalled'),0)
        AND (m.created_at,m.rowid)<(?,?)
        ORDER BY m.created_at DESC,m.rowid DESC LIMIT 160`, this.conversation,time,pos);
      if (batch.length && !await this.send({batch})) {
        // Avoid repeatedly attempting a large index in the same revision.
        if (!this.closed) this.owner.chatIndexTooLarge = this.conversation;
        this.close();
        return false;
      }
      count += batch.length;
      if (batch.length < 160) {
        this.count = count;
        globalThis.WarmthFluid?.note('search-index',performance.now()-started);
        return true;
      }
      const last = batch[batch.length-1];
      time = last.ts; pos = last.pos;
      // The worker round trip naturally yields between database reads.
    }
    return false;
  }
}
export async function candidates(db, conversation, needle, includeCaption, signal) {
  const owner = db.raw;
  if (!owner || !needle || !globalThis.Worker || signal?.aborted ||
      owner.chatIndexTooLarge === conversation || owner.inTx) return null;
  let index = owner.chatIndex;
  if (!index || index.conversation !== conversation) {
    index?.close();
    owner.chatIndex = index = new ThreadIndex(db, conversation);
  }
  index.touch();
  if (index.count == null) return null;
  let cancel;
  const aborted = new Promise(done => {
    cancel = () => done(null);
    signal?.addEventListener('abort',cancel,{once:true});
  });
  try {
    if (signal?.aborted) return null;
    const ids = await Promise.race([index.send({needle,includeCaption}),aborted]);
    return owner.chatIndex === index ? ids : null;
  } finally {
    signal?.removeEventListener('abort',cancel);
  }
}
