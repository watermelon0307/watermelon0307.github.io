// 拍攝：開相機拍一張或錄一段，直接送到現在的聊天室。用系統相機（input capture），不自己開鏡頭權限。
export function shoot(X) {
  const C = X.S.chat; if (!C) return;
  const pick = X.el('input', { type: 'file', accept: 'image/*,video/*', capture: 'environment' });
  pick.onchange = async () => {
    const f = pick.files[0]; if (!f || X.S.chat !== C) return; X.setPanel('');
    try { if (f.type.startsWith('image/')) await X.sendImage(f); else await X.media.send(C, f); } catch (e) { X.fail(e); }
  };
  pick.click();
}
