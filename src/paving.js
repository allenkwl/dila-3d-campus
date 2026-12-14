// 步道鋪面貼圖（程式產生，依官網／實拍照片的樣子）：
//   crazy  冰裂紋板岩（法印、法悅、禪修、臨溪朝山等）：深灰不規則石板，縫裡長草和青苔
//   cobble 小塊石（生命園區步道）：較淺、較小的灰石
//   slab   長方形石板交錯鋪（法喜步道）：灰色長板、兩側路緣石、中間一道草縫
//   wood   木棧（木棧步道）：紅褐色木板橫鋪
//   needle 淺灰大石板、縫裡積落羽松針（海印步道）
//   asphalt 柏油車道（深灰、白色邊線）；concrete 人行道水泥（淺灰、伸縮縫）——散步時才顯示
// 貼圖寬度＝步道全寬，長度方向每張貼圖＝一個步道寬，可無縫重複。
import * as THREE from 'three';

function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
const clamp = (v) => Math.max(0, Math.min(255, v | 0));

function voronoiStones(S, cells, { stone, vary, joint, jointW, seed }) {
  const r = rng(seed), pts = [];
  const n = cells, step = S / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    pts.push([(i + 0.15 + r() * 0.7) * step, (j + 0.15 + r() * 0.7) * step, r()]);
  }
  // 長度方向（y）要無縫：上下各複製一份
  const all = [];
  for (const [x, y, c] of pts) for (const dy of [-S, 0, S]) all.push([x, y + dy, c]);
  const img = new ImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let f1 = Infinity, f2 = Infinity, c1 = 0;
    for (const [px, py, c] of all) {
      const dd = (px - x) ** 2 + (py - y) ** 2;
      if (dd < f1) { f2 = f1; f1 = dd; c1 = c; } else if (dd < f2) f2 = dd;
    }
    const edge = Math.sqrt(f2) - Math.sqrt(f1);
    const grain = (Math.sin(x * 1.7 + y * 2.3) * 43758.5453) % 1;
    const o = (y * S + x) * 4;
    if (edge < jointW) {
      const t = edge / jointW, g = 0.75 + 0.25 * Math.abs(grain);
      d[o] = clamp(joint[0] * g + (stone[0] - joint[0]) * t * 0.3); d[o + 1] = clamp(joint[1] * g); d[o + 2] = clamp(joint[2] * g);
    } else {
      const k = 1 + (c1 - 0.5) * vary + grain * 0.06 - Math.min(0.12, 3 / (edge + 6)) * 0.4;
      d[o] = clamp(stone[0] * k); d[o + 1] = clamp(stone[1] * k); d[o + 2] = clamp(stone[2] * k);
    }
    d[o + 3] = 255;
  }
  return img;
}

function slabs(S) {
  const img = new ImageData(S, S), d = img.data, r = rng(5);
  const curb = S * 0.07, seam = S * 0.015, rows = 6;
  const tone = [];
  for (let i = 0; i < rows * 4; i++) tone.push(0.9 + r() * 0.2);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, grain = ((Math.sin(x * 2.1 + y * 1.3) * 43758.5453) % 1) * 0.05;
    let c;
    if (x < curb || x > S - curb) c = [184, 183, 174].map((v) => v * (0.96 + grain));                 // 路緣石
    else if (Math.abs(x - S / 2) < seam) c = [92, 112, 64].map((v) => v * (0.9 + grain * 2));        // 中間草縫
    else {
      const half = x < S / 2 ? 0 : 1, rowH = S / rows, row = Math.floor(y / rowH), yy = y % rowH;
      const off = (row % 2) * 0.5, u = ((x - (half ? S / 2 : curb)) / (S / 2 - curb) + off) % 1;
      const joint = yy < 2 || u < 0.012 || u > 0.988;
      const k = tone[(row * 2 + half + (u > 0.5 ? 1 : 0)) % tone.length] + grain;
      c = joint ? [88, 92, 92] : [133, 139, 142].map((v) => v * k);
    }
    d[o] = clamp(c[0]); d[o + 1] = clamp(c[1]); d[o + 2] = clamp(c[2]); d[o + 3] = 255;
  }
  return img;
}

function asphalt(S, lines) {
  const img = new ImageData(S, S), d = img.data, r = rng(41);
  const patch = Array.from({ length: 64 }, () => 0.94 + r() * 0.1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, u = x / S;
    const n = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;   // 細碎石粒
    const k = patch[((x >> 5) + (y >> 5) * 8) % 64] * (0.9 + n * 0.2);
    let c = lines ? [74, 76, 79] : [168, 166, 160];   // 柏油深灰／人行道水泥淺灰
    if (lines && (Math.abs(u - 0.05) < 0.012 || Math.abs(u - 0.95) < 0.012)) c = [214, 212, 204];   // 白色邊線
    if (!lines && y % (S / 2) < 2) c = c.map((v) => v * 0.75);   // 水泥伸縮縫
    d[o] = clamp(c[0] * k); d[o + 1] = clamp(c[1] * k); d[o + 2] = clamp(c[2] * k); d[o + 3] = 255;
  }
  return img;
}

function wood(S) {
  const img = new ImageData(S, S), d = img.data, r = rng(9);
  const planks = 8, tone = Array.from({ length: planks }, () => 0.88 + r() * 0.24);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, p = Math.floor((y / S) * planks), yy = (y / S) * planks - p;
    const grain = Math.sin(x * 0.35 + Math.sin(y * 0.9 + p) * 2) * 0.05 + ((Math.sin(x * 7.1 + y * 3.3) * 43758.5) % 1) * 0.04;
    const gap = yy < 0.07;
    const k = gap ? 0.35 : tone[p] + grain;
    d[o] = clamp(164 * k); d[o + 1] = clamp(84 * k); d[o + 2] = clamp(58 * k); d[o + 3] = 255;
  }
  return img;
}

export function pavingTexture(kind, renderer) {
  const S = 256, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const img = kind === 'slab' ? slabs(S) : kind === 'wood' ? wood(S) : kind === 'asphalt' ? asphalt(S, true) : kind === 'concrete' ? asphalt(S, false)
    : kind === 'needle' ? voronoiStones(S, 3, { stone: [178, 176, 168], vary: 0.16, joint: [128, 84, 52], jointW: 5, seed: 31 })
    : kind === 'cobble' ? voronoiStones(S, 7, { stone: [150, 150, 146], vary: 0.3, joint: [104, 112, 86], jointW: 3.2, seed: 21 })
    : voronoiStones(S, 4, { stone: [108, 112, 113], vary: 0.28, joint: [84, 100, 62], jointW: 4.5, seed: 13 });
  cv.getContext('2d').putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
