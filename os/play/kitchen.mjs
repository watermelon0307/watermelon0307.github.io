// The server owns recipes, clocks, portions and wins. These helpers only
// validate and present its response, including read-only replay snapshots.
import {t} from './strings.mjs';

export const foodName=n=>t(['','玉子燒','甜椒','花椰菜','香菇'][n]);
export const recipes=[3,4,6];
export const targetBatches=[4,4,8];
export const foods=[1,2,3,4];
const count=n=>Number.isSafeInteger(n)&&n>=0;
const pair=v=>Array.isArray(v)&&v.length===2;

export function validKitchen(board,layout){
  if(!board||!count(board.frozen)||!count(board.batches)||board.batches>480||
     !pair(board.pans)||!Array.isArray(board.orders)||board.orders.length!==recipes[layout])return false;
  for(const p of board.pans){
    if(!p||!count(p.due)||!count(p.portions)||p.portions>2)return false;
    if(p.portions?(!foods.includes(p.food)||!p.due):(p.food!==0||p.due!==0))return false;
  }
  return board.orders.every(row=>row&&pair(row.want)&&row.want.every(f=>foods.includes(f))&&
    row.want[0]!==row.want[1]&&pair(row.sides)&&row.sides.every(f=>f===0||row.want.includes(f))&&
    !(row.sides[0]&&row.sides[0]===row.sides[1]));
}

// A replay is rendered as a live board with inputs disabled. Reject malformed
// snapshots before creating the view or offering a private copy of the log.
export function validKitchenFrame(row,layout,phase){
  const b=row?.board;
  if(!validKitchen(b,layout)||row.turn!==0||!count(row.moves)||!count(row.rev)||row.moves+2>row.rev)return false;
  const packed=b.orders.reduce((n,order)=>n+order.sides.filter(Boolean).length,0);
  const ready=b.pans.reduce((n,p)=>n+p.portions,0);
  if(row.moves!==b.batches+packed||ready+packed>2*b.batches)return false;
  if((phase==='paused')!==(b.frozen>0)||(phase==='won')!==(packed===b.orders.length*2))return false;
  if(!row.op)return true;
  if(!Number.isFinite(Date.parse(row.at))||![1,2].includes(row.who))return false;
  switch(row.op){
    case 'accept':return row.rev===2&&row.moves===0&&row.who===2;
    case 'pause':return phase==='paused';
    case 'resume':return phase==='active';
    case 'cook':return row.slot===row.who-1&&foods.includes(row.choice)&&
      b.pans[row.slot].food===row.choice&&b.pans[row.slot].portions===2;
    case 'pack':return count(row.slot)&&row.slot<b.orders.length&&foods.includes(row.choice)&&
      b.orders[row.slot].sides[row.who-1]===row.choice;
    default:return false;
  }
}

// Receipts arrive newest first. Check their continuity across page boundaries
// and compare the final receipt with the revision read from the room. Only
// the service judges time, recipes and eligibility. Never reconstruct a move.
const samePair=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const samePan=(a,b)=>a.food===b.food&&a.portions===b.portions&&a.due===b.due;
export function sameKitchenResult(a,b){
  return a.batches===b.batches&&a.frozen===b.frozen&&
    a.pans.every((p,i)=>samePan(p,b.pans[i]))&&
    a.orders.every((o,i)=>samePair(o.want,b.orders[i].want)&&samePair(o.sides,b.orders[i].sides));
}

export function followsKitchen(earlier,later){
  const a=earlier.board,b=later.board;
  const {op,who,choice,slot}=later;
  if((op==='resume')!==!!a.frozen||later.rev!==earlier.rev+1)return false;
  if(b.batches!==a.batches+Number(op==='cook'))return false;
  for(let i=0;i<b.orders.length;i++){
    const prev=a.orders[i],next=b.orders[i];
    if(!samePair(prev.want,next.want))return false;
    for(let j=0;j<2;j++){
      const packed=op==='pack'&&slot===i&&who===j+1;
      if(packed?prev.sides[j]!==0||next.sides[j]!==choice:prev.sides[j]!==next.sides[j])return false;
    }
  }
  return a.pans.every((p,i)=>{
    const q=b.pans[i];
    if(op==='resume')return p.food===q.food&&p.portions===q.portions;
    if(i===who-1){
      if(op==='cook')return q.food===choice&&q.portions===2;
      if(op==='pack')return p.food===choice&&q.portions===p.portions-1&&
        (!q.portions||(p.food===q.food&&p.due===q.due));
    }
    return samePan(p,q);
  });
}

export const fits=(row,seat,f)=>row.sides[seat]===0&&row.sides[1-seat]!==f&&row.want.includes(f);
export function kitchenView(g,now){
  const {pans,orders,frozen,batches}=g.board;
  const seat=g.me-1,pan=pans[seat];
  const available=f=>orders.some(row=>fits(row,seat,f));
  const usable=!!pan.portions&&available(pan.food);
  const complete=orders.filter(row=>row.sides.every(Boolean)).length;
  return {
    seat,pan,usable,batches,complete,served:complete===orders.length,
    need:foods.filter(available),orders,
    pans:pans.map((p,i)=>({...p,unused:p.portions>0&&!orders.some(d=>fits(d,i,p.food)),
      seconds:Math.max(0,Math.ceil((p.due-(frozen||now))/1000))}))
  };
}
