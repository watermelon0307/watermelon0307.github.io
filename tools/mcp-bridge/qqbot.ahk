; AutoHotkey v1.1 Unicode。由 qqbot.mjs 在 telppa/QQBot 根目錄啟動。
#NoEnv
#NoTrayIcon
#SingleInstance Off
SetBatchLines, -1
EnvGet, token, WARMTH_NAPCAT_TOKEN
EnvGet, port, WARMTH_NAPCAT_PORT
stdin := DllCall("GetStdHandle", "Int", -10, "Ptr")
try {
    ; 只連使用者已經啟動的 NapCat，不啟動批次檔或動到上游日誌。
    bot := new NapCat("", "ws://127.0.0.1:" port, token, {"bot_on_message": "PrivateEvent"})
    if (!bot.bot_online)
        ExitApp, 1
    Emit("ready")
    ; 等待 stdin 時仍要處理 WinHTTP 的訊息回呼。Node 將非 ASCII 碼轉成 JSON 跳脫序列，
    ; 所以管線分段時不會把一個中文字拆開解碼。
    buffer := ""
    Loop {
        if (bot.ws.readyState != 1 || !bot.bot_online)
            ExitApp, 1
        if (!DllCall("PeekNamedPipe", "Ptr", stdin, "Ptr", 0, "UInt", 0, "Ptr", 0, "UInt*", size, "Ptr", 0))
            ExitApp
        if (!size) {
            Sleep, 30
            continue
        }
        VarSetCapacity(bytes, size)
        if (!DllCall("ReadFile", "Ptr", stdin, "Ptr", &bytes, "UInt", size, "UInt*", n, "Ptr", 0) || !n)
            ExitApp
        buffer .= StrGet(&bytes, n, "UTF-8")
        while (pos := InStr(buffer, "`n")) {
            line := SubStr(buffer, 1, pos - 1)
            buffer := SubStr(buffer, pos + 1)
            req := JSON.Load(line)
            if (req.action = "get_login_info") {
                reply := bot.发送命令("get_login_info")
            } else if (req.action = "send_private_msg") {
                pieces := []
                for _, part in req.params.message
                    pieces.Push(part.type = "image" ? {img: part.data.file} : part.data.text)
                reply := bot.发送好友消息(req.params.user_id, pieces*)
            } else {
                ExitApp, 1
            }
            if (!IsObject(reply))
                ExitApp, 1
            reply.echo := req.echo
            Emit(JSON.Dump(reply))
        }
    }
} catch e {
    ExitApp, 1
}

PrivateEvent(data, ws) {
    if (data.message_type = "private" && data.sub_type = "friend")
        Emit(JSON.Dump(data))
}

Emit(line) {
    FileAppend, % line "`n", *, UTF-8-RAW
}

#Include Lib\NapCat.ahk
