# 精簡 GLB：只留顏色貼圖（轉 JPEG）、位置、法線、UV、索引；去掉金屬粗糙、法線貼圖、切線
import json, struct, sys, io
from PIL import Image
src, dst, size, q = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+jl])
binoff = 20 + jl + 8; BIN = b[binoff:]
def view(i):
    v = j['bufferViews'][i]; o = v.get('byteOffset', 0); return BIN[o:o+v['byteLength']]
prim = j['meshes'][0]['primitives'][0]
mat = j['materials'][prim['material']]
img = j['images'][j['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
im = Image.open(io.BytesIO(view(img['bufferView']))).convert('RGB')
if im.size[0] > size: im = im.resize((size, size), Image.LANCZOS)
jb = io.BytesIO(); im.save(jb, 'JPEG', quality=q); jpg = jb.getvalue()
out = bytearray(); views = []; accs = []
def add(data, target=None):
    while len(out) % 4: out.append(0)
    v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}
    if target: v['target'] = target
    out.extend(data); views.append(v); return len(views) - 1
attrs = {}
for name in ('POSITION', 'NORMAL', 'TEXCOORD_0'):
    a = dict(j['accessors'][prim['attributes'][name]])
    a['bufferView'] = add(view(a['bufferView'])[a.get('byteOffset', 0):], 34962); a.pop('byteOffset', None)
    accs.append(a); attrs[name] = len(accs) - 1
a = dict(j['accessors'][prim['indices']]); a['bufferView'] = add(view(a['bufferView'])[a.get('byteOffset', 0):], 34963); a.pop('byteOffset', None)
accs.append(a); ind = len(accs) - 1
iv = add(jpg)
J = {'asset': {'version': '2.0', 'generator': 'campus-3d slim.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
     'meshes': [{'primitives': [{'attributes': attrs, 'indices': ind, 'material': 0}]}],
     'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}, 'doubleSided': True}],
     'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}],
     'images': [{'bufferView': iv, 'mimeType': 'image/jpeg'}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
js = json.dumps(J, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
while len(out) % 4: out.append(0)
total = 12 + 8 + len(js) + 8 + len(out)
with open(dst, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, total)); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(out), 0x004E4942)); f.write(out)
print(dst, total)
