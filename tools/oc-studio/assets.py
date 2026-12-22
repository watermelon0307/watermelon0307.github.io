import hashlib
import io
import json
import struct
from urllib.parse import urlsplit

from PIL import Image, ImageOps

from providers import ProviderError

MB = 1024**2
MAX_MODEL = 150 * MB


def store_image(root, i, raw):
    """Retain input bytes privately. Strip metadata from the copy sent to the provider."""
    with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG", "WEBP"]) as source:
        if (
            source.width * source.height > 24_000_000
            or min(source.size) < 32
            or getattr(source, "is_animated", False)
        ):
            raise ValueError
        original = f"source-{i}." + source.format.lower()
        image = ImageOps.exif_transpose(source).convert("RGBA")
        image.info.clear()
        image.thumbnail((2048, 2048))
        image.save(root / f"input-{i}.png")
        (root / original).write_bytes(raw)
        image.thumbnail((100, 100))
        colors = image.convert("RGB").quantize(6).convert("RGB").getcolors()
        return {
            "original": original,
            "size": source.size,
            "sha256": hashlib.sha256(raw).hexdigest(),
            "colors": [
                "#{:02x}{:02x}{:02x}".format(*col)
                for _, col in sorted(colors, reverse=True)
            ],
        }


def validate_glb(path, cfg):
    """Check binary structure and required capabilities, not aesthetic quality."""
    size = path.stat().st_size
    with path.open("rb") as f:
        magic, version, declared, length, kind = struct.unpack("<4sIII4s", f.read(20))
        if (magic, version, declared, kind) != (
            b"glTF",
            2,
            size,
            b"JSON",
        ) or length > min(size - 20, 20 * MB):
            raise ProviderError("輸出並非有效的 GLB 2.0")
        doc = json.loads(f.read(length))
        binary_size, kind = struct.unpack("<I4s", f.read(8))
        if kind != b"BIN\0" or binary_size + 28 + length != size or binary_size < 1:
            raise ProviderError("模型二進位資料不完整")
    if (
        doc["asset"]["version"] != "2.0"
        or len(doc["buffers"]) != 1
        or doc["buffers"][0]["byteLength"] > binary_size
    ):
        raise ProviderError("模型資料長度不符")
    for res in doc["buffers"] + doc.get("images", []):
        if "uri" in res and not res["uri"].startswith("data:"):
            raise ProviderError("模型包含外部資源，必須為自包含的 GLB")
    for view in doc["bufferViews"]:
        if view.get("byteOffset", 0) + view["byteLength"] > binary_size:
            raise ProviderError("模型資料超出檔案範圍")
    primitives = [p for m in doc["meshes"] for p in m["primitives"]]
    if (
        not doc["scenes"]
        or not any("mesh" in n for n in doc["nodes"])
        or not primitives
    ):
        raise ProviderError("檔案中沒有可顯示的網格")
    vertices = sum(
        doc["accessors"][p["attributes"]["POSITION"]]["count"] for p in primitives
    )
    if not 3 <= vertices <= 10_000_000:
        raise ProviderError("模型頂點數不在支援範圍")
    skinned = bool(doc.get("skins")) and any(
        "JOINTS_0" in p["attributes"] and "WEIGHTS_0" in p["attributes"]
        for p in primitives
    )
    if "rig" in cfg["options"] and not skinned:
        raise ProviderError("供應商未回傳可用的骨骼權重")
    if "parts" in cfg["options"] and len(primitives) < 2:
        raise ProviderError("回傳模型沒有可獨立管理的部件")
    return {
        "vertices": vertices,
        "primitives": len(primitives),
        "skinned": skinned,
        "textures": len(doc.get("textures", [])),
    }


async def download(client, source, path, cfg):
    temp = path.with_suffix(".partial")
    if not source:
        raise ProviderError(
            "生成服務沒有提供要求的 " + path.suffix[1:].upper() + " 檔案"
        )
    try:
        if isinstance(source, bytes):
            if len(source) > MAX_MODEL:
                raise ProviderError("模型超過 150 MB")
            temp.write_bytes(source)
        else:
            if urlsplit(source).scheme != "https":
                raise ProviderError("拒絕非 HTTPS 下載")
            with temp.open("wb") as out:
                async with client.stream("GET", source) as response:
                    response.raise_for_status()
                    async for chunk in response.aiter_bytes(128 * 1024):
                        if out.tell() + len(chunk) > MAX_MODEL:
                            raise ProviderError("模型超過 150 MB")
                        out.write(chunk)
        info = {}
        if path.suffix == ".glb":
            info = validate_glb(temp, cfg)
        elif path.suffix == ".fbx":
            with temp.open("rb") as f:
                if not f.read(32).startswith((b"Kaydara FBX Binary", b"; FBX")):
                    raise ProviderError("無法辨識 FBX 格式")
        temp.replace(path)
        return info
    finally:
        temp.unlink(missing_ok=True)
