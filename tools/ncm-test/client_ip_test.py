"""ncm_web/cloud.py 的 _client_ip：帶假的 X-Forwarded-For 不能換 IP 繞過每個 IP 的上限（審計 M12）。
用法：python3 tools/ncm-test/client_ip_test.py（只用標準函式庫，不連網路）"""
import importlib.util
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "ncm_web"))
spec = importlib.util.spec_from_file_location("cloud", os.path.join(ROOT, "ncm_web", "cloud.py"))
C = importlib.util.module_from_spec(spec)
spec.loader.exec_module(C)

CASES = [
    # (連線來源, X-Forwarded-For, 應該算成的位址, 說明)
    ("127.0.0.1", "203.0.113.9", "203.0.113.9", "Tailscale Funnel：本機代理帶來真正的來源"),
    ("127.0.0.1", "6.6.6.6, 203.0.113.9", "203.0.113.9", "使用者自己帶假的 6.6.6.6：只信代理加上的最後一個"),
    ("127.0.0.1", "1.1.1.1, 2.2.2.2, 203.0.113.9", "203.0.113.9", "帶好幾個假的也一樣"),
    ("127.0.0.1", "", "", "本機代理沒帶來源：不分 IP（只看整台上限）"),
    ("::1", "", "", "IPv6 本機也一樣"),
    ("::ffff:127.0.0.1", "", "", "IPv4 對應的本機位址"),
    ("10.1.2.3", "6.6.6.6, 198.51.100.7", "198.51.100.7", "Render 這類平台：內網負載平衡加上的最後一個"),
    ("8.8.8.8", "6.6.6.6", "8.8.8.8", "直接從網路連進來：標頭完全不看"),
    ("8.8.8.8", "", "8.8.8.8", "直接連、沒帶標頭"),
    ("127.0.0.1", "127.0.0.1", "", "代理說來源是本機：不分 IP"),
]

bad = 0
for peer, fwd, want, why in CASES:
    got = C._client_ip(peer, fwd)
    if got != want:
        bad += 1
        print("BAD %s：%r（應該是 %r）" % (why, got, want))
C.TRUST_HOPS = 2
if C._client_ip("10.0.0.5", "6.6.6.6, 203.0.113.9, 172.70.1.1") != "203.0.113.9":
    bad += 1
    print("BAD NCM_TRUST_HOPS=2（例如 Cloudflare＋平台）")
C.TRUST_HOPS = 0
if C._client_ip("127.0.0.1", "203.0.113.9") != "":
    bad += 1
    print("BAD NCM_TRUST_HOPS=0：完全不看標頭")
if bad:
    sys.exit(1)
print("ncm client ip ok")
