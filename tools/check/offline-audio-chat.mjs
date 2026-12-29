// Launch the actual mini chat before an update, then reopen from a
// completely new document with no network and no autoplay.
import assert from 'node:assert/strict'
const draft="離線草稿，尚未傳送"
export async function seed(page) {
  await page.addScriptTag({url:"/yw-music-account.js"})
  await page.evaluate(async()=>{
    YWMusicAccount.activate("u_offline")
    await YWMusicAccount.library.put({id:"test_track",name:"本機",source:"local"})
    YWMusicAccount.write("yw_audio_v1",{currentId:"test_track",lastChatId:"offline_room"})
  })
}
export async function check(page,message,afterUpgrade) {
  if (!afterUpgrade) assert.equal(await page.evaluate(()=>performance.getEntriesByType("resource")
    .some(row=>row.name.includes("os/audio-chat.mjs"))),false)
  await page.evaluate(async()=>{
    await __ywAudio.refreshTracks()
    __ywAudio.openPanel("now")
  })
  await page.locator("#ywAudioRoot .ywm-actions [data-chat]").click()
  const input=page.locator("#ywaChatInput")
  await input.waitFor()
  await page.locator("#ywaChatBody .ywa-line").filter({hasText:message}).first().waitFor()
  if (afterUpgrade) assert.equal(await input.inputValue(),draft)
  else await input.fill(draft)
  await page.locator("[data-chat-close]").click()
  await page.evaluate(()=>__ywAudio.back())
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages WHERE conversation_id='offline_room' AND sender='user'").n),0)
}
