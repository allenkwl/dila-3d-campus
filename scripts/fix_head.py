# 光頭後腦統一塗成膚色（用在 slim_glb.py 精簡過的 GLB 上）
#   TRELLIS 只看正面照，看不到的後腦會照「人的後腦有頭髮」的習慣補一塊褐色。小沙彌是光頭，
#   所以把下巴以上、不朝正面的三角形（頭頂、兩側、後腦）在貼圖上塗成臉上的膚色；灰袍（低飽和）不動。
#   正面方向：胸前的手、經書往前伸，取腰部高度頂點的 z 重心偏向哪邊。
# 用法：python3 scripts/fix_head.py 輸入.glb 輸出.glb [--chin 0.40] [--q 88] [--preview 預覽.png]
#   --chin：下巴在全身高度的位置（從頭頂往下量的比例）
import argparse, io, json, struct
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--chin', type=float, default=0.40)
ap.add_argument('--q', type=int, default=88)
ap.add_argument('--preview')
ap.add_argument('--back-x', type=float, default=0.19, help='背後清理範圍的半寬（身高比例）；手不在身側的可放寬')
ap.add_argument('--back-facing', type=float, default=-0.3, help='朝後多少才清理（-1 正後方，0 側面）')
ap.add_argument('--flat-back', action='store_true', help='袍子背面整片塗成正面灰袍色')
ap.add_argument('--cheeks', action='store_true', help='臉頰外側偏暗的褐色換成膚色（智慧版用）')
ap.add_argument('--keep-head', action='store_true', help='頭和臉完全不動（TRELLIS 已經做出乾淨光頭時用），只清袍子')
A = ap.parse_args()

b = open(A.src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
def view(i):
    v = J['bufferViews'][i]; o = v.get('byteOffset', 0); return BIN[o:o + v['byteLength']]
def acc(i):
    a = J['accessors'][i]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    raw = view(a['bufferView'])[a.get('byteOffset', 0):]
    arr = np.frombuffer(raw, dt, a['count'] * n)
    return arr.reshape(a['count'], n) if n > 1 else arr

prim = J['meshes'][0]['primitives'][0]
pos = acc(prim['attributes']['POSITION']).astype(np.float64)
uv = acc(prim['attributes']['TEXCOORD_0']).astype(np.float64)
tri = acc(prim['indices']).astype(np.int64).reshape(-1, 3)
img_i = J['textures'][J['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
im = Image.open(io.BytesIO(view(J['images'][img_i]['bufferView']))).convert('RGB')
W, H = im.size
rgb = np.asarray(im, np.float32) / 255

y0, y1 = pos[:, 1].min(), pos[:, 1].max(); Ht = y1 - y0
chinY = y1 - A.chin * Ht
mid = (pos[:, 1] > y0 + 0.35 * Ht) & (pos[:, 1] < chinY)
headC = pos[pos[:, 1] > chinY].mean(0)
front = np.array([0, 0, 1.0 if pos[mid, 2].mean() > headC[2] else -1.0])
print(f'height {Ht:.3f}, chin y {chinY:.3f}, front {front}')

# 三角形法線（以頭中心往外的方向修正正負）
p0, p1, p2 = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
c = (p0 + p1 + p2) / 3
nrm = np.cross(p1 - p0, p2 - p0); nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
out = c - headC; nrm *= np.sign((nrm * out).sum(1, keepdims=True) + 1e-12)
# 方向用「從頭中心往三角形」而不是法線（臉上的凹凸不會讓五官被誤判成側面）
dirv = out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
facing = dirv @ front
# 後頸：背後那一側的輪廓在下巴附近最細的高度＝後腦下緣。這以下不露皮膚（灰袍領口接到後腦）
behindV = (pos[:, 2] - headC[2]) * front[2] < 0
bins = np.linspace(chinY - 0.12 * Ht, chinY + 0.12 * Ht, 25); rad = []
for lo, hi in zip(bins[:-1], bins[1:]):
    sel = behindV & (pos[:, 1] >= lo) & (pos[:, 1] < hi)
    rad.append(np.hypot(pos[sel, 0] - headC[0], pos[sel, 2] - headC[2]).max() if sel.any() else 9)
k = int(np.argmin(rad)); neckY = 0.5 * (bins[k] + bins[k + 1]) + 0.01
print(f'neck (back of head bottom) y {neckY:.3f}')
behind = (c[:, 2] - headC[2]) * front[2] < -0.02
head = (c[:, 1] > chinY) & (~behind | (c[:, 1] > neckY))
# 耳下、臉頰兩側：只有像頭髮的深褐色才塗膚色，灰袍、藍灰袍不動；臉的正中央（五官）不在範圍內
earside = ((c[:, 1] > chinY) & behind & (c[:, 1] <= neckY) & (facing > -0.6)) | (head & (facing < 0.6))   # 加上臉頰兩側（TRELLIS 會補鬢角）

def ss(x, a, b2): t = np.clip((x - a) / (b2 - a), 0, 1); return t * t * (3 - 2 * t)
# 臉（正面 0.6 以上）保留；0.35 以下全塗；中間漸變（漸變帶窄一點，後腦才不會留下深淺不一的碎片）
wt = head * (1 - ss(facing, 0.35, 0.6))

def raster(values):
    m = Image.new('F', (W, H), 0.0); dr = ImageDraw.Draw(m)
    for t, v in zip(tri, values):
        if v <= 0: continue
        dr.polygon([(uv[k, 0] * W, uv[k, 1] * H) for k in t], fill=float(v), outline=float(v))
    return np.asarray(m, np.float32)
mask = raster(wt)
face = raster(head * (facing > 0.6).astype(float)) > 0

mx, mn = rgb.max(2), rgb.min(2); s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
r, g, bb = rgb[..., 0], rgb[..., 1], rgb[..., 2]
hue = (np.degrees(np.arctan2(np.sqrt(3) * (g - bb), 2 * r - g - bb)) + 360) % 360
skinpx = face & (s > 0.15) & (mx > 0.5) & ((hue < 50) | (hue > 345))
skin = np.median(rgb[skinpx], 0)
print('skin', np.round(skin * 255).astype(int), f'from {skinpx.sum()} face pixels')
robe = (s < 0.12) & (mx > 0.25) & (mx < 0.85)   # 灰袍領口不塗
mask = ndimage.gaussian_filter(ndimage.maximum_filter(mask, 5), 2)
mask = mask * ndimage.binary_dilation(raster(head.astype(float)) > 0, iterations=3)   # 擴散不越過貼圖上相鄰、不屬於頭的碎片
#   只在領口附近（後腦下緣上方 4 公分以內）排除灰袍；更高處的灰色是 TRELLIS 補的頭髮陰影，照樣塗成膚色
collar = raster((c[:, 1] < neckY + 0.04 * Ht).astype(float)) > 0
warmgrey = ((hue < 50) | (hue > 340)) & (s > 0.06)   # 偏褐的灰是 TRELLIS 補的鬢角，不是灰袍
mask = mask * (~(robe & collar & ~warmgrey))  # 擴散之後才排除灰袍，膚色不會溢進領口
if A.keep_head: mask[:] = 0
res = rgb * (1 - mask[..., None]) + skin * mask[..., None]
hairy = (raster(earside.astype(float)) > 0) & (s > 0.15) & (mx < 0.6) & ((hue < 60) | (hue > 330))
hairy = ndimage.binary_dilation(hairy, iterations=2) & (raster(earside.astype(float)) > 0) & ~robe
hairy &= not A.keep_head
res[hairy] = skin
# 臉頰外側（眼睛高度以下、嘴巴兩側以外）：TRELLIS 會把褐色陰影烤進貼圖，偏暗的褐色換成膚色；嘴和眼睛不在範圍內
cheekT = head & (c[:, 1] < headC[1] - 0.02 * Ht) & (np.abs(c[:, 0] - headC[0]) > 0.06 * Ht) & (facing > 0.2)
cheekR = raster(cheekT.astype(float)) > 0
darkcheek = A.cheeks & cheekR & (mx < skin.max() * 0.86) & ((hue < 50) | (hue > 340)) & ~robe
darkcheek = ndimage.binary_dilation(darkcheek, iterations=3) & ndimage.binary_dilation(cheekR, iterations=2)
wc = np.clip(ndimage.gaussian_filter(darkcheek.astype(np.float32), 1.5), 0, 1) * cheekR
res = res * (1 - wc[..., None]) + skin * wc[..., None]
print(f"dark cheeks {darkcheek.sum()} px -> skin")
# 肩膀、領口一圈（頭以外，後腦下緣上下）：袍子上的膚色斑點換成旁邊最近的袍色。手在更低處，不受影響
shT = ~head & (c[:, 1] > neckY - 0.1 * Ht) & (c[:, 1] < neckY + 0.15 * Ht) & (np.abs(c[:, 0] - headC[0]) > 0.1 * Ht)   # 只取外側肩膀，下巴在中間
shR = raster(shT.astype(float)) > 0
spot = shR & (s > 0.2) & (mx > 0.4) & ((hue < 50) | (hue > 340))
spot = ndimage.binary_dilation(spot, iterations=2) & shR
_, (sy, sx) = ndimage.distance_transform_edt(spot | ~shR, return_indices=True)
res[spot] = res[sy[spot], sx[spot]]
print(f"shoulder skin spots {spot.sum()} px -> robe")
print(f"painted {(mask > 0.5).mean():.1%} of texture, hair under ears {hairy.sum()} px")

# 後頸到背部上方（後腦下緣以下、頭後方、靠身體中線）：膚色和偏亮的點換成灰袍色。
#   只取靠中線的範圍，擺到身後的手在兩側，不受影響
back = raster(((c[:, 1] < neckY) & (c[:, 1] > chinY - 0.2 * Ht) & behind & (np.abs(c[:, 0] - headC[0]) < 0.14 * Ht)).astype(float)) > 0
robe_c = np.median(rgb[back & robe], 0)
speck = back & (((s > 0.15) & (mx > 0.45) & ((hue < 50) | (hue > 345))) | (mx > robe_c.max() + 0.12))   # 膚色或偏亮的點（含後頸鋸齒亮邊）
speck = ndimage.binary_dilation(speck, iterations=2) & back
res[speck] = robe_c
print(f'back specks {speck.sum()} px -> robe', np.round(robe_c * 255).astype(int))

# 背後（領口以下到下襬，正後方）：TRELLIS 會在背上補白塊、深色斑，明顯偏離灰袍的都換成灰袍色（邊緣漸變）。兩側白袖口不在範圍內
low = raster(((c[:, 1] < neckY - 0.015 * Ht) & (c[:, 1] > y0 + 0.075 * Ht) & (facing < A.back_facing) & (np.abs(c[:, 0] - headC[0]) < A.back_x * Ht)).astype(float)) > 0
pale = low & ((np.abs(mx - robe_c.max()) > 0.07) | (s > 0.2))   # 比灰袍亮或暗太多、或帶顏色的都算
pale = ndimage.binary_opening(pale, iterations=1)
# 身體兩側（離中線 15% 身高以外）膚色和白色的像素是手和白袖口，背後清理一律不動
skinlike = (s > 0.2) & (mx > 0.4) & ((hue < 50) | (hue > 340))
whiteish = (mx > 0.7) & (s < 0.15)
protect = (raster((np.abs(c[:, 0] - headC[0]) > 0.15 * Ht).astype(float)) > 0) & (skinlike | whiteish)
protect = ndimage.binary_dilation(protect, iterations=2)
w2 = np.clip(ndimage.gaussian_filter(ndimage.binary_dilation(pale, iterations=3).astype(np.float32), 2), 0, 1) * low * ~protect
res = res * (1 - w2[..., None]) + robe_c * w2[..., None]
print(f'pale back patch {pale.sum()} px -> robe')

# --flat-back：TRELLIS 補的背面整片不可靠（白塊、深色後頸、藍色條紋），把袍子背面整片塗成正面灰袍的顏色，
#   往兩側漸變回原貼圖。身側的手和白袖口（protect）不動
if A.flat_back:
    body = (c[:, 1] < neckY + 0.01 * Ht) & (c[:, 1] > y0 + 0.085 * Ht) & ~head   # 已塗膚色的頭部不動
    frontRobe = raster((body & (facing > 0.15) & (facing < 0.5)).astype(float)) > 0   # 取漸變交界外側（正面偏側）的袍色，接縫才不會兩種色
    fr = rgb[frontRobe & (mx < 0.6) & (mx > 0.15) & ((s < 0.1) | ((hue > 150) & (hue < 260)))]   # 正面袍子：灰或藍灰（排除手、經書、白袖口、黑縫）
    robe_f = np.median(fr, 0) * 0.8   # 背面迎著主光、受光比正面多，顏色調暗兩成看起來才和正面一樣
    w3 = raster(body * (1 - ss(facing, -0.2, 0.2)))
    own = ndimage.binary_dilation(raster(body.astype(float)) > 0, iterations=3) & ~(raster((~body).astype(float)) > 0)   # 只在袍子自己的碎片裡（貼圖上相鄰的臉不能被擴到）
    w3 = np.clip(ndimage.maximum_filter(w3, 7), 0, 1) * own * ~protect   # 往外擴，碎片邊緣才不會留下深色裂紋
    res = res * (1 - w3[..., None]) + robe_f * w3[..., None]
    print(f'flat back {(w3 > 0.5).mean():.1%} of texture -> front robe', np.round(robe_f * 255).astype(int))

# 碎片外的空隙填最近碎片的顏色（縮圖時不會從空隙滲出深色、看到裂紋般的接縫）
cover = raster(np.ones(len(tri))) > 0
core = ndimage.binary_erosion(cover, iterations=1)
_, (iy, ix) = ndimage.distance_transform_edt(~core, return_indices=True)
res = np.where(core[..., None], res, res[iy, ix])

R = Image.fromarray((np.clip(res, 0, 1) * 255 + 0.5).astype(np.uint8))
if A.preview:
    side = Image.new('RGB', (W, H // 2)); side.paste(im.resize((W // 2, H // 2)), (0, 0)); side.paste(R.resize((W // 2, H // 2)), (W // 2, 0)); side.save(A.preview)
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
