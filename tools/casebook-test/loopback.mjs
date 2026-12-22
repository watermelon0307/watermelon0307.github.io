// Integration target for the isolated Deno provider. OpenAI-compatible
// upstream backed by an actual local language model, with no outbound I/O.
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {withInference} from '../knowledge-test/inference.mjs';

export const withLocalEdge=(fn,{cancellable=false,streamChunks=false}={})=>withInference(async lab=>{
  assert.match(process.env.LOCAL_SUPABASE_URL||'',/^http:\/\/127\.0\.0\.1:\d+$/);
  const failures=[];
  const node=createServer(async(req,res)=>{
    try{
      assert.equal(req.method,'POST');
      assert.equal(req.url,'/v1/chat/completions');
      const bytes=[];
      let n=0;
      for await(const chunk of req){n+=chunk.length;assert(n<=1048576);bytes.push(chunk);}
      const ctrl=cancellable?new AbortController():null;
      if(ctrl){
        res.once('close',()=>{if(!res.writableEnded)ctrl.abort()})
        if(res.destroyed)ctrl.abort()
      }
      const onChunk=streamChunks?data=>{
        if(res.destroyed||ctrl?.signal.aborted)return;
        if(!res.headersSent)res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'});
        res.write(data);
      }:undefined;
      const r=await lab.infer(JSON.parse(Buffer.concat(bytes)),ctrl?.signal,onChunk);
      if(!r||res.destroyed){res.destroy();return;}
      if(!res.headersSent)res.writeHead(200,{'content-type':r.type,'cache-control':'no-store'});
      res.end(r.body);
    }catch(err){
      failures.push(err.message);
      if(!res.headersSent)res.writeHead(500);
      res.end();
    }
  });
  node.listen(27582,'127.0.0.1');await once(node,'listening');
  try{
    await fn(lab);
    assert.deepEqual(failures,[]);
  }finally{
    node.close();node.closeAllConnections();
  }
});
