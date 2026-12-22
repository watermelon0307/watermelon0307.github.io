"""Optional isolated, read-only MCP endpoint for the mobile status sheet."""
import hmac
import json
import re
from datetime import datetime
from pathlib import Path

from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

PATH = "/readonly/mcp"
APP_ORIGINS = {"capacitor://localhost", "https://localhost"}


def _read(path: Path) -> dict:
    try:
        with path.open("rb") as source:
            blocks = source.read(128 * 1024 + 1)
        if len(blocks) <= 128 * 1024:
            record = json.loads(blocks)
            if isinstance(record, dict):
                return record
    except (OSError, ValueError, RecursionError):
        pass
    return {}


def _time(value):
    if isinstance(value, str) and len(value) <= 48:
        try:
            stamp = datetime.fromisoformat(value)
            if stamp.tzinfo is not None:
                return stamp.isoformat(timespec="seconds")
        except ValueError:
            pass
    return None


def _minutes(value):
    # Only a numeric duration with a specified unit is portable. Never return
    # free text, a screenshot, application names, or a list of phone events.
    for _ in range(3):
        if not isinstance(value, dict):
            break
        for field in ("minutes", "total_minutes", "seconds", "total_seconds"):
            number = value.get(field)
            scale = 60 if field.endswith("seconds") else 1
            if type(number) in (int, float) and 0 <= number <= 1440 * scale:
                return int(number / scale)
        value = value.get("screen_time")
    return None


def summary(data: Path) -> dict:
    state = _read(data / "state.json")
    report = _read(data / "screen-time.json")
    at = _time(report.get("updated_at"))
    return {
        "activity_at": _time(state.get("updated_at")),
        "report_at": at,
        "minutes": _minutes(report.get("screen_time")) if at else None,
    }


def with_summary(main: ASGIApp, data: Path, token: str, hosts: list[str], origins: list[str]):
    if not re.fullmatch(r"[A-Za-z0-9._~-]{24,256}", token):
        raise ValueError("PHONE_MCP_READ_TOKEN must be a separate 24–256 character URL-safe token")
    origins = sorted(APP_ORIGINS.union(x for x in origins if x.startswith("https://") and "*" not in x))
    server = FastMCP(
        "Warmth Phone Summary", stateless_http=True, json_response=True, streamable_http_path=PATH,
        transport_security=TransportSecuritySettings(
            enable_dns_rebinding_protection=True, allowed_hosts=hosts, allowed_origins=origins
        ),
    )

    @server.tool(annotations=ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False))
    def get_phone_summary() -> dict:
        """Show the last activity and screen time report timestamps and total minutes only."""
        return summary(data)

    api = server.streamable_http_app()

    async def authorized(scope: Scope, receive: Receive, send: Send):
        request = Request(scope)
        if request.headers.get("origin") and request.headers["origin"] not in origins:
            return await JSONResponse({"error":"origin"}, status_code=403)(scope, receive, send)
        supplied = request.headers.getlist("authorization")
        headers = {"Cache-Control":"no-store"}
        if len(supplied) != 1 or not hmac.compare_digest(supplied[0].encode(), ("Bearer "+token).encode()):
            return await JSONResponse({"error":"unauthorized"}, status_code=401, headers=headers)(scope, receive, send)

        async def no_cache(message):
            if message["type"] == "http.response.start":
                message.setdefault("headers", []).append((b"cache-control", b"no-store"))
            await send(message)

        return await api(scope, receive, no_cache)

    reader = CORSMiddleware(authorized, allow_origins=origins, allow_methods=["GET","POST"],
                            allow_headers=["authorization","content-type","accept","mcp-protocol-version"])

    async def dispatch(scope: Scope, receive: Receive, send: Send):
        if scope["type"] == "lifespan":
            async with api.router.lifespan_context(api):
                return await main(scope, receive, send)
        if scope["type"] == "http" and scope.get("path") == PATH:
            return await reader(scope, receive, send)
        return await main(scope, receive, send)

    return dispatch
