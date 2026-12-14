"""Render fixed-angle cutaways for the sliding map, using the existing Space meshes.
From the repo root: blender -b -t 4 -P tools/blender/space/panels.py -- [ocean ...]
Use an official Blender build with OpenImageDenoise (or PANEL_DENOISE=0).
The mesh pass exports the actual shell and furniture with the same camera-space
UVs as both light passes. PANEL_LIGHT=mesh runs just this step.
Optional environment: PANEL_WIDTH=1000, PANEL_SAMPLES=8, PANEL_FLOOR=main, PANEL_LIGHT=night.
"""
import json
import math
import os
from pathlib import Path
import re
import sys
import bpy
import numpy as np
from mathutils import Matrix, Vector, Quaternion

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import quantize as q

OS = HERE.parents[2] / 'os'
OUT = OS / 'manor' / 'houses'
ACCENTS = dict(ocean='58deff', vapor='fa9aff', christmas='ffbe64', chocolate='ff9785', rose='ff836d')
FILL = dict(ocean='75aaff', vapor='be96ff', christmas='a2bdfb', chocolate='f6ac8b', rose='bf6bb4')
TINTS = dict(teal='27a9af', coral='f76d78', blue='4586d9', white='fff7ed', blush='efa7ac',
    ph0='ef8489', ph1='5fc4c0', ph2='ffbf68', ph3='8aaee8', ph4='e26d90', leaf='43895e',
    sun='ffc342', star='ffaf28', sea='2d6ca5', snow='effaff', pine='21684d', green='28774a', red='be1634',
    pearl='d4eaff', pale='ffecac', paper='fff1d4', mint='6edace', pink='fe6898', warm='ffb55c', lit='ffbd59',
    cream='ffe0a9', cocoa='60221d', rose='d4244e', ruby='c51039', wine='821435', sky='72ccff',
    lilac='ba8aff', jelly='fa83d7', violet='7b49ca', grape='7451ab', berry='db405d', moss='436344',
    neon='ec67ff', rock='607684', hedge='154b44', trunk='905038', gold='ffb645', cap='e4f3ff')
WIDTH = int(os.getenv('PANEL_WIDTH', '1000'))

def rgb(s):
    return tuple((n / 255)**2.2 for n in bytes.fromhex(s))

def palette(theme):
    colors = {}
    for file in ['space-mats.js', 'space-levels.js', f'space-room-{theme}.js', f'space-lv-{theme}.js']:
        for k,v in re.findall(r"(\w+):\s*\{[^{}\n]{0,66}?(?:color|tint):\s*'#([0-9a-fA-F]{6})'", (OS/file).read_text()):
            colors[k] = v
    return colors

def make_material(source):
    name = source['name']
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    kind, _, tint = name.partition('_')
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF').inputs
    raw = source.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1]*4)
    color = colors.get(name) or TINTS.get(tint)
    if kind in ('gold','brass','copper') and not color:
        color = 'efb664'
    if name.startswith('art_rug_'):
        color = dict(ocean='60afc3',vapor='ed87cf',rose='882338',chocolate='f49399',christmas='a83332')[theme]
    if tint == 'win' or name == 'panorama':
        color = ('283771' if night else FILL[theme])
    base = (*rgb(color),1) if color else (*raw[:3],1)
    bs['Base Color'].default_value = base
    if kind in ('gold','brass','chrome','metal','brushedMetal','silver','copper'):
        bs['Metallic'].default_value = .6
        bs['Roughness'].default_value = .26
    if kind in ('pearl','ceramic','lacquer'):
        bs['Coat Weight'].default_value = .34
    if 'glass' in kind.lower() or kind == 'acrylic':
        bs['Alpha'].default_value = .14 if 'frost' not in kind.lower() else .37
        bs['Roughness'].default_value = .11
    if kind in ('emissive','glow','neon') or tint in ('neon','lit','jelly','warm','star'):
        bs['Emission Color'].default_value = base
        bs['Emission Strength'].default_value = 1.8
    return m

def model(name,x=0,z=0,angle=0,h=0):
    """Reconstruct the project's per-primitive quantization before placing a GLB."""
    doc, data = q.read_glb(str(folder / (name+'.glb')))
    def array(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        n, dt = q.NC[a['type']], np.dtype(q.CT[a['componentType']])
        return np.ndarray((a['count'],n), dt, data, v.get('byteOffset',0)+a.get('byteOffset',0),
                          strides=(v.get('byteStride', n*dt.itemsize), dt.itemsize))
    def visit(index, parent):
        node = doc['nodes'][index]
        if node.get('name','').startswith(('W_front','W_rooff','G_beams')):
            return
        a,b,c,d = node.get('rotation',[0,0,0,1])
        pose = parent @ Matrix.LocRotScale(Vector(node.get('translation',[0]*3)), Quaternion((d,a,b,c)), Vector(node.get('scale',[1]*3)))
        if node.get('name','').startswith('SOCKET_ornament'):
            # Space hangs the baubles at these sockets at runtime.
            i = int(node['name'].removeprefix('SOCKET_ornament'))
            bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=.092,location=pose.translation)
            bpy.context.object.data.materials.append(make_material({'name':('gold_warm','ceramic_red','pearl_white')[i%3]}))
        if 'mesh' in node:
            params = node.get('extras',{}).get('wq',{}).get('p')
            for j,part in enumerate(doc['meshes'][node['mesh']]['primitives']):
                vertices = array(part['attributes']['POSITION']).astype(float)
                if params and params[j]:
                    w = params[j]
                    vertices = vertices/32767*w[3:]+w[:3]
                vertices = vertices @ np.array(pose.to_3x3()).T + np.array(pose.translation)
                material = doc['materials'][part['material']]
                if (name.startswith('shell_') or name=='lv_attic') and 'glass' in material['name'].lower():
                    material = dict(material,name='panorama')
                batch.setdefault(material['name'],[]).append((vertices, array(part['indices']).reshape(-1,3), material))
        for child in node.get('children',[]):
            visit(child,pose)
    transform = Matrix.Rotation(math.pi/2,4,'X') @ Matrix.Translation((x,h,z)) @ Matrix.Rotation(angle,4,'Y')
    for node in doc['scenes'][0]['nodes']:
        visit(node,transform)

def arrange(theme,level):
    if level!='main':
        model('lv_'+level)
        layout = json.loads((folder/'levels.json').read_text())[level]
        for key,v in layout.items():
            if key=='house' or key.startswith('_') or not isinstance(v,dict) or 'at' not in v:
                continue
            model(f'lv_{level}_{key}',*v['at'],v.get('ry',0),v.get('y',0))
        return
    model('floor')
    model('shell_back',0,-3.12)
    model('shell_left',-3.82,0,math.pi/2)
    model('shell_right',3.82,0,-math.pi/2)
    model('deco')
    model('rug',0,-.27)
    model('wardrobe',-2.85,-2.62)
    model('desk',-3.29,-.94,math.pi/2)
    model('chair',-2.35,-1.05,-math.pi/2)
    model('easel',-2.65,1.4,.6)
    model('toybox',-1.52,2.24,.13)
    model('petbed',.08,2.14,-.3)
    model('sofa',-.92 if theme!='vapor' else 0,-2.38)
    model('coffee_table',-.85,-.75)
    model('diary',-.76,-.7,-.32,.48)
    model('radio',-.99,-.87,.38,.48)
    model('cabinet',3.14,-2.6)
    model('tv_console',1.41,-2.55)
    if theme=='christmas':
        model('tree',2.25,.87)
        model('gifts',1.09,1.44)
    elif theme=='rose':
        model('rosedome',1.26,.15)
        model('candelabra',-1.44,.64)
    elif theme=='vapor':
        model('fluid',2.57,.13)
        model('sculpt',1.24,1.66)
    elif theme=='chocolate':
        model('choco',2.3,.24)
        model('mailbox',2.75,2.31,-.42)
    else:
        model('aquarium',2.82,.1,-math.pi/2)
        model('kitchen',2.03,2,.42)

def geometry():
    for name, parts in batch.items():
        points,faces,n = [],[],0
        for v,f,m in parts:
            points.append(v)
            faces.append(f.astype('int32')+n)
            n+=len(v)
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(np.vstack(points).tolist(),[],np.vstack(faces).tolist())
        mesh.materials.append(make_material(m))
        obj=bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(obj)

def lamp(pos, color, energy, radius, target=None):
    data = bpy.data.lights.new('softbox','AREA' if target else 'POINT')
    data.color = rgb(color)
    data.energy = energy
    obj = bpy.data.objects.new('light',data)
    scene.collection.objects.link(obj)
    obj.location = pos
    if target:
        data.shape='DISK'
        data.size=radius
        obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
    else:
        data.shadow_soft_size=radius

def save_mesh(level, xyz):
    # Vertex clustering drops the small bevels and fabric seams that are
    # already recorded in the textures. Keep the full shell and furniture.
    triangles, start = [], 0
    for parts in batch.values():
        for v, f, _ in parts:
            triangles.append(f.astype('int32')+start)
            start += len(v)
    triangles = np.vstack(triangles)
    for scale in (192, 128, 96, 72, 56, 40, 32, 24):
        cells = np.rint(xyz*scale).astype('int32')+512
        _, indices = np.unique(cells @ np.array([1, 1024, 1048576]), return_inverse=True)
        indices = indices.ravel()
        if indices.max() < 6200:
            break
    n = np.bincount(indices)
    points = np.column_stack([np.bincount(indices, v)/n for v in xyz.T])
    faces = indices[triangles]
    faces = faces[np.all(faces != np.roll(faces, 1, axis=1), axis=1)]
    # Both sides use the same projected material, so winding is immaterial.
    faces = np.unique(np.sort(faces, axis=1), axis=0)
    # Little endian, one uint16 vertex count, signed xyz in units of 1/16384
    # of a panel width, then uint16 triangle indices through end-of-file.
    with (OUT / f'{theme}-{level}.bin').open('wb') as out:
        out.write(np.array([len(points)], dtype='<u2').tobytes())
        out.write(np.rint(points*16384).astype('<i2').tobytes())
        out.write(faces.astype('<u2').tobytes())


def frame(level):
    cam = bpy.data.cameras.new('dollhouse')
    camera = bpy.data.objects.new('camera',cam)
    scene.collection.objects.link(camera)
    cam.type='ORTHO'
    pitch = 32 if level=='garden' else 22
    rot = Matrix.Rotation(math.radians(6),3,'Z') @ Matrix.Rotation(math.radians(90-pitch),3,'X')
    camera.rotation_euler=rot.to_euler()
    vertices = np.vstack([v for parts in batch.values() for v,_,_ in parts])
    coords = vertices @ np.array(rot)
    a,b = coords.min(axis=0),coords.max(axis=0)
    if theme=='rose' and level=='main':
        # Exclude the floating tips above the back-wall sconces from framing.
        b[1]=4.32
    x,y,_=(a+b)/2
    print('bounds',theme,level,a,b,flush=True)
    camera.location=rot @ Vector([x,y,26])
    scene.camera = camera
    cam.ortho_scale=(b[0]-a[0])*1.025
    scene.render.resolution_x=WIDTH
    scene.render.resolution_y=int(WIDTH*((b[1]-a[1])/(b[0]-a[0])+.015))
    scene.render.resolution_percentage=100
    if light == 'mesh':
        save_mesh(level, (coords-(a+b)/2)/cam.ortho_scale)

def render(foldername,level):
    global theme,scene,batch,folder,colors
    theme=foldername
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    batch={}
    folder=Path(q.ROOT)/theme
    colors=palette(theme)
    arrange(theme,level)
    frame(level)
    if light == 'mesh':
        return
    geometry()
    scene.world=bpy.data.worlds.new('skylight')
    if night:
        scene.world.color=(.04,.048,.097)
        lamp((-4,-5,8),'9eabff',238,6,(0,0,0))
        lamp((5,-3,4),FILL[theme],175,3,(0,0,1))
        lamp((-2,4,6),FILL[theme],489,3,(0,0,0))
        lamp((-.25,0,2.21),ACCENTS[theme],93,.48)
        lamp((2.41,1.48,1.61),'ff932f',176,.27)
        lamp((-2.55,1.53,1.62),'ffc05d',113,.27)
        lamp((1,-2,.94),ACCENTS[theme],41,.32)
    else:
        daylight()
    scene.render.engine='CYCLES'
    scene.cycles.samples=int(os.getenv('PANEL_SAMPLES','8'))
    scene.cycles.use_denoising=os.getenv('PANEL_DENOISE','1')=='1'
    scene.cycles.max_bounces=3
    scene.cycles.transparent_max_bounces=8
    scene.cycles.sample_clamp_indirect=2
    scene.render.film_transparent=True
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.image_settings.quality=86
    suffix='-night' if night else ''
    scene.render.filepath=str(OUT/f'{theme}-{level}{suffix}.webp')
    bpy.ops.render.render(write_still=True)

def daylight():
    scene.world.color=(.25,.27,.37)
    lamp((-4,-5,8),'ffecd6',630,5,(0,0,0))
    lamp((6,-2,5),FILL[theme],780,4,(0,0,1))
    lamp((-1,4,5),ACCENTS[theme],1200,3,(0,0,0))
    lamp((-.42,.1,2.45),ACCENTS[theme],136,.7)
    lamp((2.25,1.72,1.72),'ffb468',108,.5)
    lamp((-2.55,1.63,1.8),'ffe1a6',64,.5)

if __name__=='__main__':
    OUT.mkdir(exist_ok=True)
    for light in os.getenv('PANEL_LIGHT','mesh day night').split():
        night=light=='night'
        for theme in sys.argv[sys.argv.index('--')+1:] or ACCENTS:
            for level in os.getenv('PANEL_FLOOR','main attic garden cellar').split():
                render(theme,level)
