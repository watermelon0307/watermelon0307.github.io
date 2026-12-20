// Integration target for the isolated Deno provider. OpenAI-compatible
// upstream backed by an actual local language model, with no outbound I/O.
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {withInference} from '../knowledge-test/inference.mjs';

export const withLocalEdge=fn=>withInference(async lab=>{
  assert.match(process.env.LOCAL_SUPABASE_URL||'',/^http:\/\/127\.0\.0\.1:\d+$/);
  const failures=[];
  const node=createServer(async(req,res)=>{
    try{
      assert.equal(req.method,'POST');
      assert.equal(req.url,'/v1/chat/completions');
      const bytes=[];
      let n=0;
      for await(const chunk of req){n+=chunk.length;assert(n<=1048576);bytes.push(chunk);}
      const r=await lab.infer(JSON.parse(Buffer.concat(bytes)));
      if(!r||res.destroyed){res.destroy();return;}
      res.writeHead(200,{'content-type':r.type,'cache-control':'no-store'});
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
