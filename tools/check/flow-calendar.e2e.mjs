import { withAngel } from './angel-fixture.mjs'
import { flowCalendar } from './flow-calendar.mjs'
const width = Number(process.env.FLOW_CAL_WIDTH) || 390
await withAngel(
  async (page) => {
    page.setDefaultTimeout(12500)
    await flowCalendar(page)
  },
  { width, height: Number(process.env.FLOW_CAL_HEIGHT) || 844 },
  undefined,
  { mobileTouch: width <= 450, timezoneId: process.env.FLOW_CAL_ZONE || 'Asia/Taipei' },
)
