import {withAngel} from './angel-fixture.mjs';
import {verifyCalendarFile} from './calendar-file.mjs';
const width=Number(process.env.ICS_WIDTH)||390,height=Number(process.env.ICS_HEIGHT)||844;
await withAngel(async page=>{
  page.setDefaultTimeout(11500);
  await verifyCalendarFile(page);
},{width,height},undefined,{mobileTouch:width<=430,timezoneId:process.env.CALENDAR_ZONE||'Asia/Taipei'});
