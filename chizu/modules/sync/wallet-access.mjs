import {settings} from '../../core/settings.mjs';
import {me as account} from '../../core/account.mjs';

export const walletKey=(to,room)=>to?.at&&room?JSON.stringify([account.peek().id,to.type,to.at,to.url||to.endpoint||to.name,to.bucket,to.path,room,...(to.connection?[to.connection]:[])]):null;
export function walletEnabled(to,last){
  const ref=walletKey(to,last?.room);
  return !!ref&&last?.mark===to?.at&&ref===settings.get('sync.wallet');
}

export function walletSyncLabel(){
  const to=settings.get('sync.to'),last=settings.get('sync.last');
  if(!walletEnabled(to,last))return '錢包同步關閉';
  return last?.wallet==='locked'?'錢包同步暫停':'錢包加密同步';
}
