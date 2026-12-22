import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import '../../yw-files.js'

// A real in-memory SQLite save with an isolated Files collection.
export const at=1810017000000
export function excerptDatabase(t){
  const c=new DatabaseSync(':memory:')
  t.after(()=>c.close())
  c.exec(`CREATE TABLE characters(id TEXT PRIMARY KEY,kind TEXT,name TEXT,data TEXT,pinned INTEGER,created_at INTEGER);
    CREATE TABLE conversations(id TEXT PRIMARY KEY,type TEXT,members TEXT,settings TEXT,title TEXT,created_at INTEGER,pinned INTEGER,last_message_at INTEGER);
    CREATE TABLE messages(id TEXT PRIMARY KEY,conversation_id TEXT,sender TEXT,kind TEXT,content TEXT,meta TEXT,created_at INTEGER,turn_id TEXT,variant INTEGER,deleted_at INTEGER);
    INSERT INTO characters VALUES('sail','custom','阿澄','{"persona":"PRIVATE_CARD"}',0,15000);
    INSERT INTO conversations VALUES('main','direct','["sail"]','{}','PRIVATE_ROOM',16000,0,20000);`)
  let seq=0
  const db={
    all:(q,...p)=>c.prepare(q).all(...p),get:(q,...p)=>c.prepare(q).get(...p),
    run:(q,...p)=>c.prepare(q).run(...p),
    tx(f){
      const name='t'+(++seq)
      c.exec('SAVEPOINT '+name)
      try{const result=f();c.exec('RELEASE '+name);return result}
      catch(e){c.exec('ROLLBACK TO '+name+'; RELEASE '+name);throw e}
    }
  }
  const events=[]
  const host={db,now:()=>at,current:()=>true,hash:s=>createHash('sha256').update(s).digest('hex'),
    changed:r=>events.push(r),allow:value=>!value.includes('SECRET')}
  const lib=YWFiles.open({db,now:host.now,current:()=>host.current()})
  host.file=data=>lib.write(data)
  return {db,host,c,events}
}
