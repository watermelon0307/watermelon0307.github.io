import {withAngel} from './angel-fixture.mjs';
import {verifyReunion} from './angel-reunion.mjs';
const width=Number(process.env.SLOT_WIDTH||390);
await withAngel(verifyReunion,{width,height:844},undefined,{mobileTouch:width<=440,timezoneId:process.env.SLOT_ZONE});
