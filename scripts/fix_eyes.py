# 重畫智慧小沙彌的半閉眼與眉毛（用在 fix_head.py 處理過的 GLB 上）
#   TRELLIS 把原版「眼皮垂下、眼皮下露一點黑眼珠」的半閉眼做成一條露整排眼白的細縫，眉毛也不見了，看起來像翻白眼。
#   做法：把臉部三角形的每個貼圖像素換算回 3D 位置，投影到正面（x 左右、y 上下），
#   以原本眼白與眼皮深色線的位置定出兩隻眼睛，在正面座標裡畫：眼睛範圍先塗回膚色→眼皮下半顆黑眼珠→眼皮線→灰色眉毛。
#   眉毛要畫在眼窩上緣凸起之上，太貼眼睛會被擋住；眼白不留（遊戲距離下像翻白眼）。
#   因為是在 3D 位置上畫，跨過貼圖碎片的接縫也是連續的。
# 用法：python3 scripts/fix_eyes.py 輸入.glb 輸出.glb [--debug 正面圖.png] [--q 88]
import argparse, io, json, struct
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--chin', type=float, default=0.42)
ap.add_argument('--q', type=int, default=88)
ap.add_argument('--debug')
A = ap.parse_args()

b = open(A.src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
def view(i):
    v = J['bufferViews'][i]; o = v.get('byteOffset', 0); return BIN[o:o + v['byteLength']]
def acc(i):
    a = J['accessors'][i]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    arr = np.frombuffer(view(a['bufferView'])[a.get('byteOffset', 0):], dt, a['count'] * n)
    return arr.reshape(a['count'], n) if n > 1 else arr

prim = J['meshes'][0]['primitives'][0]
pos = acc(prim['attributes']['POSITION']).astype(np.float64)
uv = acc(prim['attributes']['TEXCOORD_0']).astype(np.float64)
tri = acc(prim['indices']).astype(np.int64).reshape(-1, 3)
img_i = J['textures'][J['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
im = Image.open(io.BytesIO(view(J['images'][img_i]['bufferView']))).convert('RGB')
W, H = im.size
rgb = np.asarray(im, np.float32).copy() / 255

y0, y1 = pos[:, 1].min(), pos[:, 1].max(); Ht = y1 - y0; chinY = y1 - A.chin * Ht
mid = (pos[:, 1] > y0 + 0.35 * Ht) & (pos[:, 1] < chinY)
headC = pos[pos[:, 1] > chinY].mean(0)
fz = 1.0 if pos[mid, 2].mean() > headC[2] else -1.0
c = pos[tri].mean(1); d = c - headC; d /= np.linalg.norm(d, axis=1, keepdims=True)
faceTri = np.where((c[:, 1] > chinY) & (d[:, 2] * fz > 0.35))[0]

# 臉部三角形逐像素：貼圖座標 → 3D 位置（重心座標內插）
px_x, px_y, P = [], [], []
for t in faceTri:
    q = uv[tri[t]] * [W, H]; X = pos[tri[t]]
    xa, xb = int(np.floor(q[:, 0].min())), int(np.ceil(q[:, 0].max())); ya, yb = int(np.floor(q[:, 1].min())), int(np.ceil(q[:, 1].max()))
    gx, gy = np.meshgrid(np.arange(xa, xb + 1), np.arange(ya, yb + 1)); gx = gx.ravel(); gy = gy.ravel()
    v0, v1 = q[1] - q[0], q[2] - q[0]; den = v0[0] * v1[1] - v1[0] * v0[1]
    if abs(den) < 1e-9: continue
    px_ = gx + 0.5 - q[0, 0]; py_ = gy + 0.5 - q[0, 1]
    l1 = (px_ * v1[1] - v1[0] * py_) / den; l2 = (v0[0] * py_ - px_ * v0[1]) / den; l0 = 1 - l1 - l2
    ok = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02) & (gx >= 0) & (gx < W) & (gy >= 0) & (gy < H)
    if not ok.any(): continue
    px_x.append(gx[ok]); px_y.append(gy[ok]); P.append(l0[ok, None] * X[0] + l1[ok, None] * X[1] + l2[ok, None] * X[2])
px_x = np.concatenate(px_x); px_y = np.concatenate(px_y); P = np.concatenate(P)
fx = P[:, 0]; fy = P[:, 1]   # 正面投影（左右對稱，不必管 x 正負）
col = rgb[px_y, px_x]
mx, mn = col.max(1), col.min(1); s = (mx - mn) / np.maximum(mx, 1e-6)

# 臉上的膚色
skin = np.median(col[(s > 0.15) & (mx > 0.55)], 0)
# 眼白：臉上半部、又白又不飽和
upper = fy > headC[1] - 0.02
white = upper & (((mx > 0.72) & (s < 0.16)) | (mx < 0.42))   # 眼白或眼皮的深色線
print('face texels', len(P), 'white texels', white.sum(), 'skin', np.round(skin * 255).astype(int))
eyes = []
for side in (-1, 1):
    sel = white & (np.sign(fx - headC[0]) == side)
    if sel.sum() < 20: continue
    xs, ys = fx[sel], fy[sel]
    xa, xb = np.percentile(xs, [1, 99]); cy = np.median(ys)
    eyes.append((0.5 * (xa + xb), cy, 0.5 * (xb - xa)))
print('eyes (cx, cy, half-width):', [tuple(round(v, 4) for v in e) for e in eyes])

out = col.copy()
lid_c = np.array([0.24, 0.17, 0.15]); pupil_c = np.array([0.12, 0.10, 0.10]); brow_c = np.array([0.50, 0.46, 0.45])
for cx, cy, a in eyes:
    dx = (fx - cx) / a; dy = (fy - cy) / a
    # 1. 眼睛一帶先塗回膚色（蓋掉原本的眼白縫）
    # （遊戲裡從幾公尺外看，線要夠粗：眼睛半寬 a 約 2 公分，下面的粗細都以 a 為單位）
    #  眼白不留：遊戲距離下一條白縫就像翻白眼
    area = (dx / 1.4) ** 2 + (dy / 0.75) ** 2 < 1
    out[area] = skin
    # 2. 眼皮線：微微往上拱的弧，兩端稍往下；眼皮下露半顆黑眼珠（往下看、在誦經）
    lid = 0.05 + 0.12 * (1 - dx ** 2)
    hump = np.sqrt(np.clip(1 - dx ** 2, 0, 1))
    inside = np.abs(dx) < 1.05
    pup = inside & (dy < lid) & (((dx - 0.08) / 0.42) ** 2 + ((dy - lid + 0.02) / 0.34) ** 2 < 1)
    out[pup] = pupil_c
    line = inside & (np.abs(dy - lid) < 0.17 * (0.45 + 0.55 * hump))
    out[line] = lid_c
    # 3. 眉毛：要放在眼窩上緣凸起之上（太貼眼睛會被擋住），灰色短弧、兩端變細
    bw = 1.2; by = 3.6 + 0.18 * (1 - (dx / bw) ** 2)
    brow = (np.abs(dx) < bw) & (np.abs(dy - by) < 0.3 * np.sqrt(np.clip(1 - (dx / bw) ** 2, 0, 1)) + 0.02)
    out[brow] = brow_c

res = rgb.copy(); res[px_y, px_x] = out
R = Image.fromarray((np.clip(res, 0, 1) * 255 + 0.5).astype(np.uint8))
if A.debug:   # 正面投影的臉，檢查用
    S = 260
    span = max(np.ptp(fx), np.ptp(fy)); u = ((fx - fx.min()) / span * (S - 1)).astype(int); v = ((fy.max() - fy) / span * (S - 1)).astype(int)
    big = np.ones((S, 2 * S, 3), np.float32); big[v, u] = col; big[v, u + S] = out
    Image.fromarray((big * 255).astype(np.uint8)).save(A.debug)
jb = io.BytesIO(); R.save(jb, 'JPEG', quality=A.q); jpg = jb.getvalue()

newbin = bytearray(); views = []
for i, vw in enumerate(J['bufferViews']):
    data = jpg if i == J['images'][img_i]['bufferView'] else view(i)
    while len(newbin) % 4: newbin.append(0)
    nv = {k: x for k, x in vw.items() if k != 'byteOffset'}; nv['byteOffset'] = len(newbin); nv['byteLength'] = len(data)
    newbin.extend(data); views.append(nv)
while len(newbin) % 4: newbin.append(0)
J['bufferViews'] = views; J['buffers'] = [{'byteLength': len(newbin)}]; J['images'][img_i]['mimeType'] = 'image/jpeg'
js = json.dumps(J, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
with open(A.dst, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(newbin)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(newbin), 0x004E4942)); f.write(newbin)
print(A.dst, 12 + 8 + len(js) + 8 + len(newbin), 'bytes')
