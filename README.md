# 法鼓 3D 校園（雛形）

法鼓文理學院與法鼓山世界佛教教育園區的互動 3D 導覽，可旋轉、縮放、點選地標，網址帶 `?place=<地標 id>` 可直接開到該地標。

線上版：https://allenkwl.github.io/dila-3d-campus/

## 執行

需要用本機伺服器開（直接開 index.html 讀不到資料檔）：

```bash
cd ~/Documents/DILA/campus-3d && python3 -m http.server 8731
```

再開 http://localhost:8731/ 。整個資料夾是靜態網站，可以直接放到 GitHub Pages 或學校的主機。Three.js 從 jsDelivr CDN 載入。

## 結構

| 檔案 | 內容 |
| --- | --- |
| `index.html`、`src/app.js`、`src/style.css` | 網頁本體（Three.js） |
| `data/overrides.json` | **手動維護**：建物高度、顏色、屋頂型式、立面貼圖（facade）、分棟樓層（floors）、特殊造型（圓塔、鐘亭、大願橋）、地標清單與簡短說明 |
| `data/details.json` | **手動維護**：地標視窗的詳細說明、重點條列、資料來源 |
| `data/photo_sources.json` | **手動維護**：各地標照片來源（法鼓山官網、文理學院官網、Wikimedia Commons） |
| `data/photos/`、`data/photos.json` | 由 `scripts/fetch_photos.py` 產生的照片與出處；換成自拍照片時直接替換檔案、改 `photos.json` |
| `data/campus.json`、`data/outer.json`、`data/ortho.jpg`、`data/ortho_outer.jpg` | 由腳本產生，不要手改 |
| `scripts/config.json` | 場景範圍與原點 |
| `scripts/fetch_tiles.py` | 下載地形與正射影像圖磚 |
| `scripts/build_data.py` | 產生 `data/campus.json`、`data/ortho.jpg` |

## 操作

| 裝置 | 平移 | 縮放 | 旋轉 | 俯仰 |
| --- | --- | --- | --- | --- |
| 手機／平板 | 單指拖曳 | 雙指捏合 | 雙指旋轉 | 雙指上下拖曳 |
| Mac 觸控板 | 按住拖曳 | 雙指捏合 | 雙指左右滑 | 雙指上下滑 |
| 滑鼠 | 左鍵拖曳 | 滾輪 | 右鍵拖曳，或 Shift／Ctrl／⌘＋拖曳 | 同左（上下拖） |
| 鍵盤 | — | — | Q／E | R／F |

右上角指北針顯示目前朝向，點一下轉回正北。

## 載入順序

先載入 `data/campus.json`（校區地形、建物、標籤）就開始顯示；校區空拍圖、`data/outer.json`（外圍地形）、外圍空拍圖、照片與說明都在背景載入，到了再補上。

## 外觀依據

各棟顏色與立面依照片判讀（大元建築工場專案照片、法鼓山與文理學院官網照片）：

| 建物 | 外牆 | 屋頂 |
| --- | --- | --- |
| 綜合大樓 | 清水混凝土、水平帶狀窗、直向格柵 | 植栽綠屋頂 |
| 禪悅書苑 | 淺灰抿石子、粗框分格、紅褐木欄板，七棟錯落 | 平台屋頂 |
| 揚生館 | 清水混凝土實牆、零星直向格柵窗、入口層玻璃帶；一長一方兩量體 | 平屋頂（方量體天窗） |
| 大殿 | 青灰花崗石塊基座、白色列柱 | 深灰多層 |
| 第二／第三大樓、禪堂 | 磚紅磁磚＋青灰石基座、成對直窗 | 深灰 |
| 法印書苑、男寮 | 磚紅磁磚＋米白兩層基座、方窗 | 深灰 |
| 圖資館 | 下段磚、上段米白 | 深灰 |
| 法華書苑 | 白牆 | 淺灰綠鐵皮 |

## 畫風

左上角可切換四種畫風（網址參數 `?style=` 也可指定，並記住上次選擇）：

| 畫風 | 參數 | 說明 |
| --- | --- | --- |
| 寫實 | `real` | 空拍影像鋪在地形上 |
| 清雅 | `pastel` | 柔和插畫：依空拍判定林地／空地著色，OSM 道路與水體另行繪製 |
| 水墨 | `ink` | 宣紙色調、紙紋與四周雲霧，紙卷樣式標籤 |
| 童話 | `fairy` | 鮮亮色彩、卡通光影（toon shading） |

## 地標視窗

點地圖上的地標標籤（或資料卡的「照片與詳細介紹」）會打開視窗：上方是照片輪播（左右鍵、滑動、縮圖切換，標示照片出處），下方是重點條列、詳細說明與資料來源。

更新照片：

```bash
python3 scripts/fetch_photos.py
```

## 更新資料

改完 `data/overrides.json` 後重建：

```bash
python3 scripts/build_data.py
```

重新抓原始資料（OSM 存在 `.cache/osm.json`）：

```bash
curl -s -A campus3d https://overpass-api.de/api/interpreter --data-urlencode 'data=[out:json][timeout:120];(way(25.2290,121.6060,25.2510,121.6320);relation(25.2290,121.6060,25.2510,121.6320)[type=multipolygon];node(25.2290,121.6060,25.2510,121.6320)[~"."~"."];);out geom;' -o .cache/osm.json
```

```bash
python3 scripts/fetch_tiles.py terrain && python3 scripts/fetch_tiles.py ortho 18
```

## 資料來源與限制

- 建物輪廓：© OpenStreetMap contributors（ODbL）。範圍內 37 棟，部分沒有名稱。
- 地面影像：國土測繪中心 NLSC 正射影像（PHOTO2，2024），政府資料開放授權。
- 地形：AWS Terrain Tiles（Terrarium，zoom 15）。校區內 4 公尺格點；外圍再延伸約 2.5 公里（20 公尺格點、zoom 16 影像），鏡頭中心限制在校區內，地圖邊緣不會入鏡。外圍資料用 `python3 scripts/fetch_tiles.py outer` 下載。
- 校門位置依文理學院「校園大樓地圖」與「校園安全地圖」（https://www.dila.edu.tw/campus1 、/building1）確認，並新增北校門。
- 樹木：依正射影像的深綠色像素自動撒點，不是實際樹木位置；只種在 OSM 的法鼓文理學院校地與法鼓山園區範圍內，範圍外只看空拍圖。
- **建物高度依官方樓層數推估**（每層約 3.5 公尺，大殿另加高），沒有樓層資料的依面積估計，需要總務處核對。
- 地標說明取自法鼓山官網「園區介紹」與文理學院「校舍介紹」，資料卡附來源連結；曹源書苑、東校門尚待確認；校本部沒有正門，不標示。
- 外觀依官方文字與照片：園區為青灰石材基座＋淺咖啡磁磚牆、銅瓦低坡斜屋頂（官網〈建設理念〉：褐、灰、白三色）；文理學院行政教學大樓與揚生館為清水混凝土、禪悅書苑為抿石子，皆為平屋頂（大元建築工場專案說明）。
- 法華鐘樓的鐘亭與教育行政大樓前的白色圓塔是手工建模（`overrides.json` 的 `extras`），位置從正射影像量出。

## 下一步

1. 跟總務處要校園配置圖與各棟樓層數，校正輪廓與高度，補上 OSM 沒有名稱的建物。
2. 地標清單與說明文字（含英文版）。
3. 重點建築（大殿、法華鐘樓、圖資館等）手工建模，取代目前的方塊。
4. 地形可改用內政部 DEM 提高精度。

## 散步模式（src/walk.js）

- 右上 🚶 進入；`?walk=1` 開頁就進入（可加 `&place=<地標id>` 從地標前出發）。
- 操作：WASD／方向鍵走、Shift 跑、拖曳轉視角、滾輪縮放、點地面自動找路（A*）；手機有左下搖桿。點地標列表或標籤會直接移到地標前。
- 碰撞用 1 公尺格網：建物、水體、溪流、樹幹與特殊造型擋住；大願橋橋面、圓通海印隧道有各自高度。不能進入建物（沒有室內資料）。
- 只在人物附近換上細緻的樹（葉叢貼圖）、長草（依空拍圖綠色處）、地面細紋，並收緊陰影範圍。
- 人偶是「大願興學小沙彌」（2007 年 5475 大願興學結緣撲滿的造型，見[大願·校史館 5475 專案](https://greatvow.dila.edu.tw/?page_id=2379)）：📖 智慧小沙彌（捧書誦讀）與 🙏 慈悲小沙彌（雙手合掌）兩款，散步工具列按鈕或 V 鍵切換，選擇記在 localStorage。全部用程式產生：光頭圓臉（臉畫在球面展開貼圖上，不會變形）、灰色海青鐘形下襬。舊的校長臉貼圖 `data/avatar_face.png` 留著備用。
  - 兩尊都是 3D 模型（`data/novice_compassion.glb`、`data/novice_wisdom.glb`，各約 1.1 MB，進散步模式才載入，載好前用程式拼的簡易版）：H200 先用 FLUX3-Klein 把 Q 版插畫畫成公仔商品照（Allen 選 seed 303），再用 Pixal3D 生成 2048 貼圖、約 2 萬面的模型（慈悲版用去掉頭頂碎片的 _clean 版）。原檔約 10 MB，用 `python3 scripts/slim_glb.py 原檔.glb 輸出.glb 2048 85` 精簡：只留顏色貼圖（轉 JPEG），金屬度、法線貼圖、切線都拿掉。H200 原檔在 /data/CPU/ComfyUI/output/3d/campus/novice_*_fig303_pixal2k_*（流程 klein_figure_api.json＋pixal3d_tex2k_clean_api.json）。沒有骨架，走路用頂點變形做 Q 版搖擺走：最底下的腳左右交替前後、往前的抬一點，頭以脖子為軸點頭，整隻左右搖。
  - 第三個人偶是校長（`data/principal.glb`，約 0.9 MB，高約 1.5 公尺）：官網 2022 照片 → Klein Q 版公仔照（加中年、臉型等描述，第三輪 seed 202，再改瘦 seed 202）→ TRELLIS.2（Pixal3D 把臉印到後腦、頭髮變尖刺，不用）。模型載好前用程式拼的舊校長人偶（西裝、蛋形頭貼 `data/avatar_face.png`）。按鈕或 V 鍵依序切換智慧小沙彌／慈悲小沙彌／校長，鏡頭高度依人偶調整。
- 可以走進去的室內（地標列表標「可進入」）：
  - 圖書館（src/library.js）：服務台嵌入原本圖書館網站上的賴伯瑞（Chatling.ai，ID 寫在 `data/librarian.json` 的 `chatling`），載不起來改用內建問答。
  - 綜合大樓 2F 資訊與傳播組（src/general.js）：中庭中央大樓梯上二樓柱廊，右轉過第三根柱子是資訊組大門（再過第四根柱子是室內樓梯，示意）。二樓高度取大樓後方廣場的地面。辦公室裡有資訊組長櫃台，問答資料在 `data/itdesk.json`（整理自 https://it.dila.edu.tw/ ，不放預設密碼）；填 `endpoint` 就改由 OpenAI 相容 API（如 H200 Qwen）依同一份資料回答。柱距、樓梯寬、辦公室內部都是示意，有照片再改。正門那側：大樓東北面是正門廣場（石板），走進去是二樓穿堂（三根柱子、兩格寬），穿過大樓正對中央大樓梯；穿堂往左一格（兩根柱子之間）是往下的樓梯，順著坡接大願橋。廣場外是法心東路的半圓迴車道（依空拍量，`addLoopRoad`），車道與廣場上的樹已清掉。東北棟在 `splitForHall` 切成三段，中間段從三樓樓板起畫（`overhead`，走路格網不擋）。
  - 綜合大樓樓梯間＋4F 人事室（`createHrStairs`）：二樓柱廊第四根柱子過去是樓梯間（雙跑折返，示意），可以爬到 3F、4F；4F 樓梯間右手邊過去是人事室，服務台問答資料在 `data/hrdesk.json`（整理自人事室網站 sites.google.com/dila.edu.tw/hr-web，不放個人手機）。3F 只有樓層平台，走廊沒開放。
  - 揚生館 3F 多功能球場（src/gym.js，開放參觀）：門開在方量體地面走得到的那面（門口用入口的 `clear` 讓出建物輪廓多出來的碰撞格）。室內照 Allen 給的球場照片：楓木地板（白籃球、紅羽球、黃排球線）、二樓一圈橘色欄板看台、兩端籃架從天花板吊下、清水模牆與大梁、右側大門與落地門有陽光；地上的籃球碰一下會滾。尺寸是示意。
  - 新增室內：做一個入口物件（heightAt／obstacles／door／setDoorOpen／view）與室內場景（scene／canMove／clampCam／atExit／nearCounter／spawn／update），在 walk.js 的 `SITES` 加一筆、app.js 的 `ENTERABLE` 加 id。
- 空白鍵跳（約 1.65 公尺，手機有跳按鈕）：跳在半空中時，落點不比腳底高就能跨上去（平台邊、陡坡），建物、水面仍然擋。
- 步道鋪面（src/paving.js，依實拍照片）：法喜步道＝長方形石板＋路緣石＋中間草縫；木棧步道＝紅褐木板；生命園區步道＝淺灰小石；其他＝深灰冰裂紋板岩。步道色帶比地面高 0.4 公尺，人走在上面會跟著墊高。
- 視野固定看得遠（霧 900–5000 公尺）。視角：拖曳／觸控板雙指滑動環顧，往上拖會讓鏡頭貼低、抬頭看天（pitch 可到 -1.1）；R F／PageUp PageDown 抬頭低頭；滑鼠滾輪與捏合是遠近。
- 石刻字：overrides.extras 的 boulder 可加 `carve`（face front/back、vertical、w/h、lines），用 DecalGeometry 投影到石面；海印三昧石正面刻詩、背面「海印三昧」（字型用楷體代替篆書／草書）。
- 海印步道：沿落羽松夾道（兩排 treeRow）的步道，鋪面 needle＝淺灰大石板、縫裡積松針。
- 散步時道路：車道（寬 ≥3 m）鋪柏油（白邊線＋路緣石），人行道鋪水泥；穿隧道的路段拉回隧道軸線、貼隧道地面，隧道內路面也是柏油。
- 建置時清樹：隧道洞身（含洞口前後 6 m）與大願橋兩側 4 m 內不長樹（scripts/build_data.py）。
- 觀海區望海視線：overrides 加一個 clearTrees 扇形（法海路邊往東、東南 35°–165°、420 m），從馬路就看得到金山平原與海；海印步道落羽松保留。隧道洞身內不畫道路色帶（避免和隧道路面疊出起伏），洞身與路面帶自發光調亮。
