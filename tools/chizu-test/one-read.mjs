// 導向本機正式回呼頁。只攔截測試網域，不依賴測試人員的帳戶或瀏覽器連線。
export async function oauthFixtures(p,mode){
  const calls=[];
  const handler=async route=>{
    const u=new URL(route.request().url()),q=u.searchParams;
    if(!q.has('redirect_uri'))return route.abort();
    const answer=new URL(q.get('redirect_uri')),a=new URLSearchParams({state:q.get('state')});
    calls.push(u);
    if(mode.value==='wait')return route.fulfill({contentType:'text/html',body:'等待測試'});
    if(mode.value==='decline')a.set('error','access_denied');
    else if(q.get('response_type')==='code')a.set('code','only-a-test-code');
    else{
      a.set('access_token','one-read-only-for-fixture');
      a.set('scope',mode.value==='partial'?'openid':q.get('scope'));a.set('expires_in','900');
    }
    if(q.get('response_type')==='code')answer.search=a;
    else answer.hash=a;
    if(answer.origin!==new URL(p.url()).origin)return route.abort();
    // WebKit 無法攔截合成的 302。讓同一個授權視窗導回正式回呼頁，包含片段和參數。
    const dest=JSON.stringify(answer.href).replace(/</g,'\\u003c');
    return route.fulfill({contentType:'text/html',body:'<!doctype html><script>location.replace('+dest+')</script>'});
  };
  for(const domain of ['login.microsoftonline.com','accounts.google.com','www.dropbox.com'])
    await p.context().route('https://'+domain+'/**',handler);
  return calls;
}
