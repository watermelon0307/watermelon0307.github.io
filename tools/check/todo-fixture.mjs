import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import TaskList from '../../yw-todo.js';
const day=864e5;
function fixture(t){
  const raw=new DatabaseSync(':memory:');
  raw.exec("CREATE TABLE todos(id TEXT PRIMARY KEY,title TEXT NOT NULL,note TEXT,due_at INTEGER,done_at INTEGER,created_by TEXT NOT NULL DEFAULT 'user',created_at INTEGER NOT NULL)");
  const data={now:Date.UTC(2026,11,20),ok:true,changes:[]};
  const db={get:(s,...args)=>raw.prepare(s).get(...args),all:(s,...args)=>raw.prepare(s).all(...args),
    run:(s,...args)=>raw.prepare(s).run(...args),
    tx(fn){raw.exec('BEGIN');try{const r=fn();raw.exec('COMMIT');return r;}catch(err){raw.exec('ROLLBACK');throw err;}}};
  let n=0;
  const service=()=>TaskList.open({db,current:()=>data.ok,now:()=>data.now,createId:()=>'td_manual_'+(++n),
    hash:s=>createHash('sha256').update(s).digest('hex'),
    item:r=>({id:r.id,title:r.title,note:r.note??'',createdAt:r.created_at,createdBy:r.created_by,dueAt:r.due_at,doneAt:r.done_at}),
    changed:(r,dated)=>data.changes.push([r.id,dated])});
  t.after(()=>raw.close());
  return {raw,data,db,service,list:service()};
}

export {fixture,day}
