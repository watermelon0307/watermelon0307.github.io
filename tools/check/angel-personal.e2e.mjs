import {withAngel} from './angel-fixture.mjs'
import {verifyAvailability} from './angel-personal.mjs'

const width=Number(process.env.SLOT_WIDTH||390),height=Number(process.env.SLOT_HEIGHT||844)
const dir=process.env.SLOT_SHOTS,mode=process.env.SLOT_PERSONAL||'ordinary'
await withAngel((page,base)=>verifyAvailability(page,
  ()=>page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'}),
  {width,dir,mode}),{width,height},undefined,{mobileTouch:width<=440})
