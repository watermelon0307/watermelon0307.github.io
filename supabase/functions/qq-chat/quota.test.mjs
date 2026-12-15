import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {PGlite}=createRequire(import.meta.url)('@electric-sql/pglite');
const sql=readFileSync(new URL('../../sql/qq-chat.sql',import.meta.url),'utf8');

test('QQ upgrade preserves existing usage, accepts 200, rejects 201, and counts Taipei days separately',async()=>{
  const db=new PGlite();
  const id=i=>i.toString(16).padStart(64,'0');
  const slot=async i=>(await db.query('select public.warmth_qq_ai_slot($1) as result',[id(i)])).rows[0].result;
  try{
    await db.exec('create role anon; create role authenticated; create role service_role;');
    await db.exec(sql.replace('constant integer := 200','constant integer := 100'));
    for(let i=1;i<=100;i++)assert.equal(await slot(i),'reserved');
    assert.equal(await slot(101),'limit');
    await db.exec(sql);
    assert.equal(await slot(100),'duplicate');
    for(let i=101;i<200;i++)assert.equal(await slot(i),'reserved');
    const last=await Promise.all([slot(200),slot(201)]);
    assert.deepEqual(last.sort(),['limit','reserved']);
    assert.equal(await slot(202),'limit');
    await db.exec(sql);
    assert.equal(await slot(203),'limit');
    await db.exec('update public.warmth_qq_ai_calls set used_on=used_on-1');
    assert.equal(await slot(200),'duplicate');
    assert.equal(await slot(202),'reserved');
    await db.exec('set role anon');
    await assert.rejects(slot(203),/permission denied/);
  }finally{await db.close()}
});
