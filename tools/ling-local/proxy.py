#!/usr/bin/env python3
"""餘溫 × 本地模型的小轉接器（只用 Python 標準函式庫，不用安裝任何套件）。

為什麼需要它：
  餘溫是網頁（https），瀏覽器直接呼叫你電腦上的 http://localhost:8000 會遇到
  CORS、Chrome 的「私人網路存取」預檢（Access-Control-Allow-Private-Network）。
  vLLM／SGLang 本身不一定會回這些標頭，所以中間放這個轉接器：
    1. 補上 CORS 與私人網路存取標頭，處理 OPTIONS 預檢；
    2. 沒指定時自動帶入 Ling-3.0-tiny 官方建議的採樣參數（temperature 1.0、top_p 0.95、top_k 20）；
    3. 可用 LING_THINKING=0 預設關閉思考模式（chat_template_kwargs.enable_thinking=false），
       讓聊天回覆更快；請求本身有帶 chat_template_kwargs 時以請求為準；
    4. 串流（SSE）原樣轉送，不會等整段生成完才回。
  只轉送 /v1/ 開頭的路徑；可設 LING_PROXY_KEY 要求 Bearer 金鑰（對外開放時務必設定）。

用法：
  python3 proxy.py                       # 預設 0.0.0.0:8787 → http://127.0.0.1:8000
  LING_UPSTREAM=http://127.0.0.1:30000 python3 proxy.py   # 接 SGLang 預設埠
  餘溫「設定 → AI 與語音 → 新增 → 開源與聚合 → Ling 本機」的網址填 http://localhost:8787/v1
"""
import http.server
import json
import os
import socketserver
import sys
import urllib.error
import urllib.request

UPSTREAM = os.environ.get("LING_UPSTREAM", "http://127.0.0.1:8000").rstrip("/")
HOST = os.environ.get("LING_HOST", "0.0.0.0")
PORT = int(os.environ.get("LING_PORT", "8787"))
KEY = os.environ.get("LING_PROXY_KEY", "")
THINKING = os.environ.get("LING_THINKING", "1") not in ("0", "false", "off", "no")
ORIGINS = [o.strip() for o in os.environ.get("LING_ORIGINS", "*").split(",") if o.strip()]

DEFAULTS = {"temperature": 1.0, "top_p": 0.95, "top_k": 20}


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "WarmthLingProxy/1.0"

    def log_message(self, fmt, *args):
        sys.stderr.write("[ling-proxy] " + (fmt % args) + "\n")

    # ---- CORS -------------------------------------------------------------
    def _origin(self):
        origin = self.headers.get("Origin", "")
        if "*" in ORIGINS:
            return origin or "*"
        return origin if origin in ORIGINS else ""

    def _cors(self):
        origin = self._origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Requested-With")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    # ---- 轉送 ---------------------------------------------------------------
    def _allowed(self):
        if not self.path.startswith("/v1/") and self.path not in ("/health", "/v1"):
            self._json(404, {"error": {"message": "只轉送 /v1/ 開頭的路徑"}})
            return False
        if KEY and self.path != "/health":
            if self.headers.get("Authorization", "") != "Bearer " + KEY:
                self._json(401, {"error": {"message": "金鑰不對（LING_PROXY_KEY）"}})
                return False
        return True

    def do_GET(self):
        if self.path == "/health":
            return self._json(200, {"ok": True, "upstream": UPSTREAM, "thinking_default": THINKING})
        if self._allowed():
            self._forward(None)

    def do_POST(self):
        if not self._allowed():
            return
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b""
        if self.path.rstrip("/").endswith("/chat/completions") and raw:
            try:
                body = json.loads(raw.decode("utf-8"))
                for k, v in DEFAULTS.items():
                    body.setdefault(k, v)
                if not THINKING:
                    ctk = body.setdefault("chat_template_kwargs", {})
                    if isinstance(ctk, dict):
                        ctk.setdefault("enable_thinking", False)
                raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
            except (ValueError, UnicodeDecodeError):
                pass
        self._forward(raw)

    def _forward(self, raw):
        req = urllib.request.Request(UPSTREAM + self.path, data=raw, method=self.command)
        req.add_header("Content-Type", self.headers.get("Content-Type", "application/json"))
        req.add_header("Accept", self.headers.get("Accept", "*/*"))
        try:
            resp = urllib.request.urlopen(req, timeout=600)
        except urllib.error.HTTPError as e:
            data = e.read()
            self.send_response(e.code)
            self._cors()
            self.send_header("Content-Type", e.headers.get("Content-Type", "application/json"))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        except (urllib.error.URLError, OSError) as e:
            return self._json(502, {"error": {"message": "連不到本地模型（" + UPSTREAM + "）：" + str(e) + "。請先啟動 vLLM 或 SGLang。"}})

        ctype = resp.headers.get("Content-Type", "application/json")
        self.send_response(resp.status)
        self._cors()
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-cache")
        if "text/event-stream" in ctype:
            # 串流：chunked 逐段轉送
            self.send_header("Transfer-Encoding", "chunked")
            self.end_headers()
            try:
                while True:
                    chunk = resp.read1(4096) if hasattr(resp, "read1") else resp.read(4096)
                    if not chunk:
                        break
                    self.wfile.write(("%x\r\n" % len(chunk)).encode("ascii") + chunk + b"\r\n")
                    self.wfile.flush()
                self.wfile.write(b"0\r\n\r\n")
            except (BrokenPipeError, ConnectionResetError):
                pass  # 使用者在餘溫按了停止
            finally:
                resp.close()
        else:
            data = resp.read()
            resp.close()
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    print("餘溫 Ling 轉接器：http://%s:%d/v1  →  %s/v1  （思考模式預設：%s）" % (HOST, PORT, UPSTREAM, "開" if THINKING else "關"))
    Server((HOST, PORT), Handler).serve_forever()
