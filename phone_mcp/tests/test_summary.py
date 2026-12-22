import json
from pathlib import Path
import sys
import pytest
from starlette.applications import Starlette
from starlette.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from phone_summary import APP_ORIGINS, PATH, summary, with_summary

TOKEN = "fixture-phone-report-0000000001"
WEB = "https://phone.example"
STAMP = "2026-10-15T10:05:12+08:00"


def test_minimal(tmp_path):
    empty = {"activity_at": None,"minutes": None,"report_at": None}
    assert summary(tmp_path) == empty
    for invalid in (b"{", b"[]", b"\xff", b"0" * 131073):
        (tmp_path / "state.json").write_bytes(invalid)
        assert summary(tmp_path) == empty
    for amount in (True, -1, 1441, "private", {"name":"private"}):
        (tmp_path / "screen-time.json").write_text(json.dumps({
            "updated_at":STAMP, "screen_time":{"minutes":amount}}))
        assert summary(tmp_path)["minutes"] is None
    with pytest.raises(ValueError):
        with_summary(Starlette(),tmp_path,"short",["testserver"],[WEB])


@pytest.mark.parametrize("origin", [WEB,*APP_ORIGINS])
def test_readonly_mcp(tmp_path,origin):
    (tmp_path/"state.json").write_text(json.dumps({"current_app":"private","updated_at":STAMP}))
    (tmp_path/"screen-time.json").write_text(json.dumps({"updated_at":STAMP,"screen_time":{
        "screen_time":{"total_seconds":3900,"other":"private"}}}))
    app = with_summary(Starlette(),tmp_path,TOKEN,["testserver"],[WEB])
    headers = {"origin":origin,"authorization":"Bearer "+TOKEN,"accept":"application/json, text/event-stream",
               "mcp-protocol-version":"2025-06-18"}
    with TestClient(app) as client:
        assert client.get(PATH).status_code == 401
        assert client.get(PATH,headers={"origin":"https://other.example"}).status_code == 403
        assert client.get(PATH,headers={"authorization":"Bearer wrong"}).status_code == 401
        r = client.options(PATH,headers={"origin":origin,"Access-Control-Request-Method":"POST",
                                         "Access-Control-Request-Headers":"authorization,mcp-protocol-version"})
        assert r.status_code==200 and r.headers["access-control-allow-origin"]==origin
        assert client.get("/other",headers=headers).status_code == 404

        def request(method,params):
            r = client.post(PATH,headers=headers,json={"jsonrpc":"2.0","id":3,"method":method,"params":params})
            assert r.status_code == 200, r.text
            assert r.headers["cache-control"]=="no-store"
            assert "private" not in r.text
            return r.json()["result"]

        assert request("initialize",{"clientInfo":{"name":"WARMTH","version":"1"},
            "protocolVersion":"2025-06-18","capabilities":{}})["serverInfo"]["name"]=="Warmth Phone Summary"
        tools=request("tools/list",{})["tools"]
        assert [tool["name"] for tool in tools]==["get_phone_summary"]
        assert tools[0]["annotations"]["readOnlyHint"] is True
        reply=request("tools/call",{"name":"get_phone_summary","arguments":{}})
        assert json.loads(reply["content"][0]["text"])=={"activity_at":STAMP,"report_at":STAMP,"minutes":65}
