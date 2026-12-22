"""Generate an experimental geometry draft only. Run in the dedicated model environment."""

import sys
from pathlib import Path

import numpy as np
import torch
import trimesh
from PIL import Image

sys.path.insert(0, str(Path.cwd()))
from tsr.system import TSR
from tsr.utils import resize_foreground


def infer(image, output):
    def stage(value):
        output.with_suffix(".stage").write_text(value)

    torch.set_num_threads(4)
    stage("loading")
    model = TSR.from_pretrained(
        ".", config_name="config.yaml", weight_name="model.ckpt"
    )
    model.eval()
    model.renderer.set_chunk_size(65536)
    rgba = Image.open(image).convert("RGBA")
    if not rgba.getchannel("A").getbbox():
        raise ValueError("Empty image")
    padded = resize_foreground(rgba, 0.9)
    rgb = Image.new("RGB", padded.size, (128, 128, 128))
    rgb.paste(padded, mask=padded.getchannel("A"))
    stage("encoding")
    with torch.inference_mode():
        codes = model([rgb], device="cpu")
        stage("extracting")
        mesh = model.extract_mesh(codes, True, resolution=192)[0]
    stage("cleaning")
    if mesh.is_empty:
        raise ValueError("Empty mesh")
    mesh.apply_transform([[0, 1, 0, 0], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0, 0, 1]])
    # Remove disconnected speckles. Keep sizeable accessories.
    keep = np.zeros(len(mesh.faces), dtype=bool)
    for group in trimesh.graph.connected_components(
        mesh.face_adjacency, nodes=np.arange(len(mesh.faces)), min_len=1
    ):
        if len(group) >= max(48, len(mesh.faces) * 0.003):
            keep[group] = True
    mesh.update_faces(keep)
    mesh.remove_unreferenced_vertices()
    if mesh.is_empty:
        raise ValueError("No usable component")
    mesh.fix_normals(multibody=True)
    trimesh.smoothing.filter_taubin(mesh, iterations=8)
    mesh.export(output, file_type="glb", include_normals=True)
    stage("ready")


if __name__ == "__main__":
    infer(sys.argv[1], Path(sys.argv[2]))
