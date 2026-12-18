// Same release as tools/warmth-sdk/ink.warmth-app.json. Import as data only.
export default {
  "schema": "warmth.app",
  "schemaVersion": 1,
  "name": "一行拾光",
  "icon": {
    "emoji": "✎",
    "color": "#75538F"
  },
  "author": "WARMTH",
  "description": "記下今天看到的顏色，選一行文字帶回檔案，或為明天留個提醒。",
  "sdk": {
    "api": 1,
    "id": "example.warmth.ink",
    "version": "1.0.0",
    "permissions": [
      "agenda.propose",
      "notes.propose"
    ]
  },
  "html": "<!doctype html>\n<html lang=\"zh-Hant\">\n<title>一行拾光</title>\n<style>\n *{box-sizing:border-box}\n body{margin:0;color:#493945;background:linear-gradient(160deg,#fff9e8,#f7e9ea 50%,#e1e4fa);font:16px/1.6 system-ui}\n main{max-width:34rem;padding:1.4rem min(7vw,2rem);margin:auto}\n h1{font:600 28px serif;margin:12px 0 26px;letter-spacing:.12em}\n small{letter-spacing:.18em;color:#824662}\n label{display:block;font-weight:bold}\n input,textarea,button{display:block;padding:.7rem .85rem;border-radius:14px;font:inherit;border:1px solid #decbd4;width:100%;color:inherit;background:#ffffffad;margin:5px 0 12px}\n button{cursor:pointer;background:#693e5e;color:white;border:0}\n button+button{color:#553e55;background:#ffffffbf}\n p{margin:.5rem 0;font-size:14px}\n</style>\n<main>\n <small>ONE LINE / 01</small>\n <h1>一行拾光</h1>\n <label for=\"title\">今天的顏色</label>\n <input id=\"title\" maxlength=\"80\" required placeholder=\"例如，雨後的青\">\n <label for=\"line\">在哪裡看見它？</label>\n <textarea id=\"line\" rows=\"3\" required maxlength=\"280\" placeholder=\"騎樓下，光從一片葉子背後透出來。\"></textarea>\n <p id=\"status\" role=\"status\"></p>\n <button id=\"note\">請求另存文字檔</button>\n <button id=\"later\">請求明天同一時間提醒</button>\n</main>\n<script>\n const sdk = window.WarmthSDK\n const el = id => document.getElementById(id)\n const say = text => el('status').textContent = text\n async function ask(note) {\n   const color = el('title').value.trim().normalize('NFC')\n   const text = el('line').value.trim()\n   if (!color || (note && !text)) return say('先寫下想保留的內容。')\n   const next = new Date()\n   next.setDate(next.getDate() + 1)\n   say('等你在餘溫核對…')\n   try {\n     if (note) await sdk.proposeNote({title:color, text})\n     else await sdk.proposeReminder({title:'回看今天的顏色 · '+color, due:next.getTime()})\n     say('已收到儲存確認。')\n   } catch (e) {\n     say(e.message === 'preview' ? '預覽完成，沒有寫入。' : '未收到確認 · '+e.message)\n   }\n }\n el('note').onclick = () => ask(true)\n el('later').onclick = () => ask(false)\n if (sdk?.info.preview) say('這是預覽，資料不會留存。')\n</script>\n</html>\n"
}
;
