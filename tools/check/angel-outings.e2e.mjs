import {withAngel} from './angel-fixture.mjs';
import {verifyOutings} from './angel-outings.mjs';
const width=Number(process.env.OUTING_WIDTH||390);
await withAngel(verifyOutings,{width,height:Number(process.env.OUTING_HEIGHT||844)},undefined,
  {mobileTouch:width<=440,timezoneId:process.env.OUTING_ZONE});
