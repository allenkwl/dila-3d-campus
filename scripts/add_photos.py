"""把手動挑好的照片（網路下載或影片截圖）加進地標：縮到寬 1280 存進 data/photos/，追加到 photos.json 與 photo_sources.json。

用法：python3 scripts/add_photos.py 清單.json
清單格式：[{"id": 地標id, "file": 本機圖檔, "url": 原圖網址或影片網址, "link": 出處頁, "credit": 署名, "caption": 圖說}, ...]
同一地標已有的照片保留；內容與現有照片幾乎相同（縮圖比對）的會略過。
"""
import hashlib, json, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PH = os.path.join(ROOT, 'data/photos.json')
PS = os.path.join(ROOT, 'data/photo_sources.json')


def thumb(path):
    im = Image.open(path).convert('L').resize((24, 16), Image.BILINEAR)
    return list(im.tobytes())


def similar(a, b):
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a) < 12


def main():
    items = json.load(open(sys.argv[1]))
    ph, ps = json.load(open(PH)), json.load(open(PS))
    for it in items:
        pid = it['id']
        cur = ph.setdefault(pid, [])
        th = thumb(it['file'])
        if any(similar(th, thumb(os.path.join(ROOT, e['src']))) for e in cur):
            print('略過（與現有照片相同）', pid, it['file']); continue
        n = len(cur) + 1
        while os.path.exists(os.path.join(ROOT, f'data/photos/{pid}-{n}.jpg')):
            n += 1
        fn = f'{pid}-{n}.jpg'
        im = Image.open(it['file']).convert('RGB')
        if im.width > 1280:
            im = im.resize((1280, round(im.height * 1280 / im.width)), Image.LANCZOS)
        im.save(os.path.join(ROOT, 'data/photos', fn), quality=82, optimize=True)
        cur.append({'src': f'data/photos/{fn}', 'w': im.width, 'h': im.height,
                    'credit': it['credit'], 'link': it['link'], 'caption': it.get('caption', '')})
        ps.setdefault(pid, []).append({'local': fn, 'credit': it['credit'], 'link': it['link'],
                                       'caption': it.get('caption', ''), '_原圖': it.get('url', '')})
        print('加入', pid, fn)
    json.dump(ph, open(PH, 'w'), ensure_ascii=False, indent=1); open(PH, 'a').write('\n')
    json.dump(ps, open(PS, 'w'), ensure_ascii=False, indent=2); open(PS, 'a').write('\n')


if __name__ == '__main__':
    main()
