// ---------- 圖書資訊館：大門（外觀）＋館內（散步模式走進去的獨立場景） ----------
// 外觀依 2026-12 現場照片：東側弧形量體前有半圓形雨庇（白色磁磚圓柱）、半圓形石階、鋁框玻璃門；
// 弧面上方是玻璃帷幕；右側（北）有平頂雨庇＋深灰招牌「法鼓文理學院 Dharma Drum」。
// 館內：入口大廳「心經影壁」、左手服務台（館員賴伯瑞，可以問問題）、右手書架、後方閱覽桌。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const DEG = Math.PI / 180;
// 弧形外牆：OSM 輪廓第 11～17 點擬合的圓（圓心、半徑），角度＝atan2(dx, dz)，0°＝南、90°＝東
export const LIB = {
  cx: -72.69, cz: 61.8, R: 13.1,
  doorA: 53,                   // 大門方位（面向館前雀榕）
  span: [4, 104],              // 雨庇、平台涵蓋的角度
  canopyR: 19, colR: 18.2, stepW: 0.4, steps: 4, stepH: 0.15,   // 石階四階，每階 15 公分（小沙彌約 1.1 公尺）
  colA: [9, 23, 37, 69, 83, 97],
  landing: 3, landingA: 14,   // 石階下的小平台（往外 3 公尺、門軸兩側各 14°）
};
const polar = (a, r) => [LIB.cx + Math.sin(a * DEG) * r, LIB.cz + Math.cos(a * DEG) * r];

/** 七棵雀榕：原本依空拍樹冠推定的位置會長到圖資館石階上，整排往馬路（東南）移 6 公尺（12-19 依 Allen）。 */
export function moveBanyans(data, groundY) {
  const dx = 0.94 * 6, dz = 0.33 * 6;
  for (const x of data.extras || []) if (x.type === 'banyans') {
    x.pts = x.pts.map(([px, , pz, s]) => [px + dx, groundY(px + dx, pz + dz), pz + dz, s]);
  }
  const p = (data.places || []).find((q) => q.id === 'seven-banyans');
  if (p) { p.x += dx; p.z += dz; }
}

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const sh = (m) => { m.castShadow = m.receiveShadow = true; return m; };
// 圓柱扇形（three 的 theta 與上面的角度同一套：x＝sin、z＝cos）
const sector = (r, h, a0, a1, seg = 48) => new THREE.CylinderGeometry(r, r, h, seg, 1, false, a0 * DEG, (a1 - a0) * DEG);
const shell = (r, h, a0, a1, seg = 48) => new THREE.CylinderGeometry(r, r, h, seg, 1, true, a0 * DEG, (a1 - a0) * DEG);

/** 外觀：回傳 group、走路用的高度函式、擋路的柱子、大門位置。 */
export function makeLibraryEntrance(groundY, data = {}) {
  const g = new THREE.Group();
  const [a0, a1] = LIB.span;
  // 平台高度：雨庇下地面最高處再高一點（坡地上，靠館的一側較高）
  let hi = -Infinity, lo = Infinity;
  for (let a = a0; a <= a1; a += 4) for (let r = LIB.R; r <= LIB.canopyR + LIB.steps * LIB.stepW + 1; r += 1) {
    const [x, z] = polar(a, r), y = groundY(x, z);
    if (r <= LIB.canopyR) hi = Math.max(hi, y);
    lo = Math.min(lo, y);
  }
  const F = hi + 0.15;
  const base = lo - 1.5;
  const at = (obj, y) => { obj.position.set(LIB.cx, y, LIB.cz); return obj; };

  // 平台＋半圓石階（每階往外、往下）
  const stone = lam('#d4cfc4'), stone2 = lam('#c6c0b4');
  for (let k = LIB.steps; k >= 0; k--) {
    const top = F - k * LIB.stepH, r = LIB.canopyR + 0.25 + k * LIB.stepW;
    if (top < lo - 0.3) continue;
    g.add(sh(at(new THREE.Mesh(sector(r, top - base, a0 - 2 - k, a1 + 2 + k), k % 2 ? stone2 : stone), (top + base) / 2)));
  }
  // 石階下的小平台（同最下一階高度），四周草坡接地面
  const stepsR = LIB.canopyR + 0.25 + LIB.steps * LIB.stepW, LR = stepsR + LIB.landing, LY = F - LIB.steps * LIB.stepH;
  const LA0 = LIB.doorA - LIB.landingA, LA1 = LIB.doorA + LIB.landingA;
  let lbase = LY;
  for (let a = LA0; a <= LA1; a += 4) for (let r = stepsR - 1; r <= LR; r += 1) { const [x, z] = polar(a, r); lbase = Math.min(lbase, groundY(x, z)); }
  lbase -= 1;
  g.add(sh(at(new THREE.Mesh(sector(LR, LY - lbase, LA0, LA1, 16), lam('#cdc8bd')), (LY + lbase) / 2)));
  // 草坡：石階與小平台外緣往下鋪到地面，蓋住石砌高台的邊，草坡可以直接走上去（不另做水泥路）。
  const SL = 0.45, RUN = 16;                                    // 草坡斜率（約 24°）、最長往外鋪幾公尺
  const bA0 = a0 - 2 - LIB.steps, bA1 = a1 + 2 + LIB.steps, TAPER = 8;
  const bermE = (a) => stepsR + LIB.landing * Math.min(1, Math.max(0, (LIB.landingA + 8 - Math.abs(a - LIB.doorA)) / 8));
  const bermTop = (a, ground) => {                              // 兩端 8° 內慢慢降到地面，不會突然斷掉
    const k = Math.min(1, Math.max(0, Math.min(a - (bA0 - TAPER), (bA1 + TAPER) - a) / TAPER));
    return ground + (LY - ground) * k;
  };
  function bermAt(x, z, a, r) {
    if (a < bA0 - TAPER || a > bA1 + TAPER) return null;
    const E = bermE(a), s = r - E;
    if (s < 0 || s > RUN) return null;
    const [ex, ez] = polar(a, E), y = bermTop(a, groundY(ex, ez)) - s * SL;
    return y > groundY(x, z) + 0.02 ? y : null;
  }
  {
    const NA = Math.ceil((bA1 - bA0 + 2 * TAPER) / 2), NS = RUN * 2, pos = [], col = [], idx = [];
    const c1 = new THREE.Color('#6d8c4a'), c2 = new THREE.Color('#5d7b3f'), tmp = new THREE.Color();
    for (let i = 0; i <= NA; i++) {
      const a = bA0 - TAPER + (i / NA) * (bA1 - bA0 + 2 * TAPER), E = bermE(a);
      for (let j = 0; j <= NS; j++) {
        const s = (j / NS) * RUN, [x, z] = polar(a, E + s), gy = groundY(x, z);
        const y = bermAt(x, z, a, E + s);
        pos.push(x, y ?? gy - 0.08, z);
        tmp.copy(c1).lerp(c2, (j / NS) * 0.6 + ((i * 7 + j * 3) % 5) * 0.05);
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let i = 0; i < NA; i++) for (let j = 0; j < NS; j++) {
      const p = i * (NS + 1) + j, q = p + NS + 1;
      idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const berm = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
    berm.receiveShadow = true;
    g.add(berm);
  }
  // 雨庇：半圓形平板，白色，簷口一圈淺灰
  const CY = F + 4.6;
  const white = lam('#f3f2ee');
  g.add(sh(at(new THREE.Mesh(sector(LIB.canopyR, 0.55, a0, a1), white), CY + 0.27)));
  g.add(sh(at(new THREE.Mesh(shell(LIB.canopyR + 0.02, 0.32, a0, a1), lam('#c9cbcb', { side: THREE.DoubleSide })), CY + 0.38)));
  // 圓柱：白色小方磚（貼圖畫格線）
  const tileTex = canvasTex(64, 256, (c, w, h) => {
    c.fillStyle = '#f1f0ec'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#c9c7c0'; c.lineWidth = 2;
    for (let y = 0; y <= h; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    for (let x = 0; x <= w; x += 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  });
  tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  tileTex.repeat.set(2, 3);
  const colMat = new THREE.MeshLambertMaterial({ map: tileTex });
  const obstacles = [];
  for (const a of LIB.colA) {
    const [x, z] = polar(a, LIB.colR);
    const c = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, CY - F + 0.05, 20), colMat));
    c.position.set(x, (CY + F) / 2, z);
    g.add(c);
    obstacles.push([x, z, 0.45]);
  }
  // 一樓：弧形鋁框玻璃牆＋大門（兩扇自動門）
  const RW = LIB.R + 0.12, glassA = [16, 90];
  const glass = new THREE.MeshLambertMaterial({ color: '#7d939b', transparent: true, opacity: 0.78 });
  const dark = lam('#2f3436');
  const DW = 3.4 / RW / DEG;   // 門洞寬 3.4 公尺（角度）
  const dA0 = LIB.doorA - DW / 2, dA1 = LIB.doorA + DW / 2;
  g.add(at(new THREE.Mesh(shell(LIB.R - 0.6, 3.2, dA0 - 1, dA1 + 1, 8), lam('#5b5f5c', { side: THREE.BackSide })), F + 1.6));   // 門內的暗處
  g.add(at(new THREE.Mesh(shell(LIB.R + 0.05, 4.2, glassA[0], glassA[1]), dark), F + 2.1));
  for (const [s0, s1] of [[glassA[0], dA0], [dA1, glassA[1]]]) g.add(at(new THREE.Mesh(shell(RW, 4.1, s0, s1, 24), glass), F + 2.05));
  g.add(at(new THREE.Mesh(shell(RW, 0.9, dA0, dA1, 8), glass), F + 3.75));   // 門上方的氣窗
  const alu = lam('#b9bcbc');
  const mullion = (a, y0, y1, w = 0.09) => {
    const [x, z] = polar(a, RW + 0.03);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, y1 - y0, w), alu);
    m.position.set(x, (y0 + y1) / 2, z); m.rotation.y = a * DEG;
    g.add(m);
  };
  for (let a = glassA[0]; a <= glassA[1] + 0.01; a += (glassA[1] - glassA[0]) / 12) if (a < dA0 - 0.5 || a > dA1 + 0.5) mullion(a, F, F + 4.2);
  mullion(dA0, F, F + 4.2, 0.14); mullion(dA1, F, F + 4.2, 0.14);
  for (const y of [F + 0.08, F + 3.3, F + 4.15]) g.add(at(new THREE.Mesh(shell(RW + 0.04, 0.1, glassA[0], glassA[1]), alu), y));
  // 自動門兩扇（靠近會往兩側滑開）
  const doorMat = new THREE.MeshLambertMaterial({ color: '#90a7ae', transparent: true, opacity: 0.55 });
  const leaves = [-1, 1].map((s) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.2, 0.06), doorMat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.74, 3.24, 0.04), alu);
    frame.scale.set(1, 1, 0.5);
    const piv = new THREE.Group();
    piv.add(m);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.2, 0.08), alu);
    edge.position.x = s * -0.83;
    piv.add(edge);
    g.add(piv);
    return { piv, s };
  });
  const [dx, dz] = polar(LIB.doorA, RW + 0.02);
  const tx = Math.cos(LIB.doorA * DEG), tz = -Math.sin(LIB.doorA * DEG);   // 弧的切線方向
  let open = 0;
  const placeDoors = () => {
    for (const { piv, s } of leaves) {
      const off = s * (0.85 + open * 1.55);
      piv.position.set(dx + tx * off, F + 1.62, dz + tz * off);
      piv.rotation.y = LIB.doorA * DEG;
    }
  };
  placeDoors();
  // 二樓以上：弧形玻璃帷幕（白色橫框、細直框）
  const topY = F + 22.5;
  const curtain = lam('#6e8791');
  const cA = [12, 94];
  g.add(at(new THREE.Mesh(shell(LIB.R + 0.1, topY - (CY + 1.2), cA[0], cA[1]), curtain), (topY + CY + 1.2) / 2));
  for (let a = cA[0]; a <= cA[1] + 0.01; a += (cA[1] - cA[0]) / 16) {
    const [x, z] = polar(a, LIB.R + 0.18);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, topY - CY - 1.2, 0.12), lam('#dfe2e2'));
    m.position.set(x, (topY + CY + 1.2) / 2, z); m.rotation.y = a * DEG;
    g.add(m);
  }
  for (let y = CY + 1.2; y <= topY + 0.01; y += 3.6) g.add(at(new THREE.Mesh(shell(LIB.R + 0.2, 0.35, cA[0], cA[1]), lam('#eeeeea', { side: THREE.DoubleSide })), y));

  // 北側平頂雨庇＋招牌
  {
    const x0 = -65.3, x1 = -60.4, z0 = 51.2, z1 = 58.2, y = F + 3.7;
    const slab = sh(new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.45, z1 - z0), white));
    slab.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    g.add(slab);
    for (const cz of [z0 + 0.5, z1 - 0.5]) {
      const c = sh(new THREE.Mesh(new THREE.BoxGeometry(0.6, y - groundY(x1 - 0.6, cz) + 0.5, 0.6), colMat));
      const gy = groundY(x1 - 0.6, cz) - 0.5;
      c.position.set(x1 - 0.6, (y + gy) / 2, cz);
      g.add(c);
      obstacles.push([x1 - 0.6, cz, 0.5]);
    }
    const sign = canvasTex(1024, 160, (c, w, h) => {
      c.fillStyle = '#3c3f41'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f2efe6';
      c.font = 'bold 84px "Noto Serif TC", "PMingLiU", serif'; c.textBaseline = 'middle';
      c.fillText('法鼓文理學院', 40, h / 2 + 4);
      c.font = '600 46px Georgia, serif';
      c.fillText('Dharma Drum', 600, h / 2 - 18);
      c.font = '28px Georgia, serif';
      c.fillText('Institute of Liberal Arts', 604, h / 2 + 30);
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, z1 - z0 - 0.4),
      [lam('#3c3f41'), lam('#3c3f41'), lam('#3c3f41'), lam('#3c3f41'), lam('#3c3f41'), lam('#3c3f41')]);
    board.material[0] = new THREE.MeshLambertMaterial({ map: sign });   // +x 面朝外
    sign.center.set(0.5, 0.5);
    board.position.set(x1 + 0.12, y + 0.78, (z0 + z1) / 2);
    g.add(board);
  }

  const door = { x: dx, z: dz, nx: Math.sin(LIB.doorA * DEG), nz: Math.cos(LIB.doorA * DEG), y: F };
  // 平台、石階上的站立高度（區域外回傳 null）
  function heightAt(x, z) {
    const r = Math.hypot(x - LIB.cx, z - LIB.cz);
    const a = Math.atan2(x - LIB.cx, z - LIB.cz) / DEG;
    if (r <= stepsR && a >= a0 - 2 && a <= a1 + 2) {
      if (r <= LIB.canopyR + 0.25) return F;
      return F - Math.ceil((r - LIB.canopyR - 0.25) / LIB.stepW) * LIB.stepH;
    }
    if (r <= LR && a >= LA0 && a <= LA1) return LY;
    return bermAt(x, z, a, r);   // 草坡
  }
  function setDoorOpen(target, dt) {
    const v = open + (target - open) * (1 - Math.exp(-dt * 6));
    if (Math.abs(v - open) > 1e-4) { open = v; placeDoors(); }
  }
  return { group: g, heightAt, obstacles, door, setDoorOpen, floorY: F };
}

// ---------- 館內 ----------
// 座標（公尺）：入口在南牆中央（z＝+5），往北（-z）走進去。
// 官網：「以挑高二樓的圓形大廳為起點」→ 大廳挑高兩層（8.6 公尺），後段（z < -13）是二樓迴廊，
// 東側一道直跑樓梯上二樓。（網路上找不到館內樓梯照片，位置是依挑高大廳推定的，之後有照片再調。）
const ROOM = { x0: -15, x1: 15, z0: -22, z1: 5, h: 8.6 };
const L2 = 4.2, MZ0 = -13;                                  // 二樓樓板高、迴廊前緣
const ST = { x0: 11.6, x1: 14.4, zb: -2.2, zt: MZ0, n: 28 }; // 樓梯：底端 z＝-2.2，往北爬到迴廊
ST.rise = L2 / ST.n; ST.tread = (ST.zb - ST.zt) / ST.n;
function roomHeight(x, z, y) {
  if (x > ST.x0 && x < ST.x1 && z < ST.zb && z > ST.zt) return Math.min(ST.n, Math.ceil((ST.zb - z) / ST.tread)) * ST.rise;
  if (z <= MZ0 && y > 2) return L2;
  return 0;
}

/** 館內場景：回傳 scene、碰撞、出口與服務台判斷、館員動畫。 */
export function createLibraryRoom(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d8d0c2');
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  scene.add(new THREE.HemisphereLight('#fff6e8', '#8a7a64', 0.55));
  scene.environmentIntensity = 0.45;
  const key = new THREE.DirectionalLight('#fff1dc', 1.0);
  key.position.set(-6, 14, 8);
  key.target.position.set(0, 0, -8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 40 });
  key.shadow.bias = -0.0008;
  scene.add(key, key.target);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0, ...o });
  const box = (w, h, d, mat, x, y, z, parent = scene) => { const m = sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)); m.position.set(x, y, z); parent.add(m); return m; };
  const solids = [];   // 擋路的矩形 [x0, z0, x1, z1, 樓層]（樓層 0 一樓、1 二樓、沒寫＝兩層都擋）
  const solid = (x, z, w, d, pad = 0, lv = 0) => solids.push([x - w / 2 - pad, z - d / 2 - pad, x + w / 2 + pad, z + d / 2 + pad, lv]);
  const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0, MX = (ROOM.x0 + ROOM.x1) / 2, MZ = (ROOM.z0 + ROOM.z1) / 2;

  // 地板：淺色木紋；入口一圈石材
  const wood = canvasTex(512, 512, (c, w, h) => {
    for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 ? -64 : 0; x < w; x += 128) {
      const l = 58 + Math.random() * 12;
      c.fillStyle = `hsl(32, 38%, ${l}%)`; c.fillRect(x, y, 128, 32);
      c.strokeStyle = 'rgba(90,60,30,.25)'; c.strokeRect(x + 0.5, y + 0.5, 127, 31);
      for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(120,80,40,.08)'; c.fillRect(x, y + 4 + k * 7, 128, 1.5); }
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(W / 4, D / 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std('#ffffff', { map: wood, roughness: 0.75 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(MX, 0, MZ); floor.receiveShadow = true;
  scene.add(floor);
  const picks = [floor];   // 館內點地板走過去：一樓地板、二樓迴廊
  // 大廳地坪：灰色拋光石材（照片：心經影壁前的地面）
  const stoneTex = canvasTex(512, 512, (c, w, h) => {
    for (let y = 0; y < h; y += 128) for (let x = 0; x < w; x += 128) {
      c.fillStyle = `hsl(200, 4%, ${44 + Math.random() * 8}%)`; c.fillRect(x, y, 128, 128);
      for (let k = 0; k < 30; k++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; c.fillRect(x + Math.random() * 128, y + Math.random() * 128, 6 + Math.random() * 30, 1 + Math.random() * 2); }
      c.strokeStyle = 'rgba(30,30,30,.5)'; c.strokeRect(x + 0.5, y + 0.5, 127, 127);
    }
  });
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping; stoneTex.repeat.set(W / 5, (ROOM.z1 - MZ0) / 5);
  const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(W, ROOM.z1 - MZ0), std('#ffffff', { map: stoneTex, roughness: 0.18, metalness: 0.05 }));
  hallFloor.rotation.x = -Math.PI / 2; hallFloor.position.set(MX, 0.005, (ROOM.z1 + MZ0) / 2); hallFloor.receiveShadow = true;
  scene.add(hallFloor);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), std('#8a8378', { roughness: 0.9 }));
  mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.01, 3); mat.receiveShadow = true;
  scene.add(mat);
  // 牆、天花板
  const wallM = std('#efe9de'), trim = std('#8b6a48');
  box(W, ROOM.h, 0.3, wallM, MX, ROOM.h / 2, ROOM.z0);                       // 北牆
  box(0.3, ROOM.h, D, wallM, ROOM.x0, ROOM.h / 2, MZ);                       // 西牆
  box(0.3, ROOM.h, D, wallM, ROOM.x1, ROOM.h / 2, MZ);                       // 東牆
  // 南牆：中間是玻璃大門
  box(W / 2 - 2, ROOM.h, 0.3, wallM, ROOM.x0 + (W / 2 - 2) / 2, ROOM.h / 2, ROOM.z1);
  box(W / 2 - 2, ROOM.h, 0.3, wallM, ROOM.x1 - (W / 2 - 2) / 2, ROOM.h / 2, ROOM.z1);
  box(4, ROOM.h - 3.2, 0.3, wallM, 0, 3.2 + (ROOM.h - 3.2) / 2, ROOM.z1);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.2), new THREE.MeshBasicMaterial({ color: '#cfe0d0' }));
  outside.position.set(0, 1.6, ROOM.z1 + 0.4); outside.rotation.y = Math.PI;
  scene.add(outside);
  const glassM = std('#a9c3c9', { transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.2 });
  const doors = [-1, 1].map((s) => box(1.9, 3.1, 0.06, glassM, s * 0.98, 1.6, ROOM.z1 - 0.05));
  box(4.1, 0.12, 0.2, std('#b9bcbc', { metalness: 0.6, roughness: 0.3 }), 0, 3.2, ROOM.z1 - 0.1);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std('#f6f3ec'));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(MX, ROOM.h, MZ);
  scene.add(ceil);
  // 天花板燈板
  const lightM = new THREE.MeshBasicMaterial({ color: '#fffaf0' });
  for (let x = -10; x <= 10; x += 5) for (let z = -18; z <= 2; z += 5) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), lightM);
    p.rotation.x = Math.PI / 2; p.position.set(x, (z < MZ0 ? L2 - 0.31 : ROOM.h - 0.02), z);   // 迴廊下的燈裝在二樓樓板底
    scene.add(p);
    if (z < MZ0) { const q = p.clone(); q.position.y = ROOM.h - 0.02; scene.add(q); }
  }
  for (const [x, y, z] of [[-8, 7.6, -6], [8, 7.6, -6], [0, 7.6, 0], [-8, 3.5, -17], [4, 3.5, -17], [-6, 7.8, -17.5], [6, 7.8, -17.5]]) {
    const pl = new THREE.PointLight('#ffe9c8', y > 7 ? 7 : 3.5, 14, 1.6);
    pl.position.set(x, y, z);
    scene.add(pl);
  }
  // 二樓迴廊：樓板（木地板）、前緣木飾帶、玻璃欄杆（樓梯口留空）
  {
    const slabM = std('#efe9de'), woodM = std('#a8774a', { roughness: 0.5 });
    const slab = box(W, 0.3, MZ0 - ROOM.z0, slabM, MX, L2 - 0.15, (MZ0 + ROOM.z0) / 2);
    slab.receiveShadow = true;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(W, MZ0 - ROOM.z0), std('#ffffff', { map: wood.clone(), roughness: 0.75 }));
    top.material.map.needsUpdate = true; top.material.map.repeat.set(W / 4, (MZ0 - ROOM.z0) / 4);
    top.rotation.x = -Math.PI / 2; top.position.set(MX, L2 + 0.005, (MZ0 + ROOM.z0) / 2); top.receiveShadow = true;
    scene.add(top); picks.push(top);
    box(W, 0.4, 0.12, woodM, MX, L2 - 0.2, MZ0 + 0.02);
    const railL = ST.x0 - ROOM.x0;
    box(railL, 1.0, 0.04, glassM, ROOM.x0 + railL / 2, L2 + 0.55, MZ0 - 0.1);
    box(railL, 0.08, 0.12, woodM, ROOM.x0 + railL / 2, L2 + 1.08, MZ0 - 0.1);
    solids.push([ROOM.x0, MZ0 - 0.4, ST.x0, MZ0 + 0.2, 1]);
    // 樓梯：淺木踏板、白色梯身，西側玻璃扶手
    const treadM = std('#c49a6c', { roughness: 0.5 }), bodyM = std('#ece6da');
    for (let i = 1; i <= ST.n; i++) {
      const y = i * ST.rise, zc = ST.zb - (i - 0.5) * ST.tread;
      box(ST.x1 - ST.x0, y, ST.tread, bodyM, (ST.x0 + ST.x1) / 2, y / 2, zc);
      box(ST.x1 - ST.x0, 0.04, ST.tread + 0.02, treadM, (ST.x0 + ST.x1) / 2, y + 0.02, zc);
    }
    const len = Math.hypot(ST.zb - ST.zt, L2), ang = Math.atan2(L2, ST.zb - ST.zt);
    const rail = box(0.04, 1.0, len, glassM, ST.x0 - 0.05, L2 / 2 + 0.55, (ST.zb + ST.zt) / 2);
    rail.rotation.x = ang;
    const hand = box(0.1, 0.08, len, woodM, ST.x0 - 0.05, L2 / 2 + 1.08, (ST.zb + ST.zt) / 2);
    hand.rotation.x = ang;
    // 二樓：期刊與特藏書架、閱覽桌
    const lab = canvasTex(512, 128, (c, w, h) => { c.fillStyle = '#2f5a46'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4ecd8'; c.font = 'bold 54px "Noto Sans TC", sans-serif'; c.textAlign = 'center'; c.fillText('2F 期刊・特藏', w / 2, 84); });
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.75), new THREE.MeshBasicMaterial({ map: lab }));
    lb.position.set(6, L2 + 3.3, MZ0 - 0.2); lb.rotation.y = Math.PI;
    scene.add(lb);
    const lb2 = lb.clone(); lb2.rotation.y = 0; lb2.position.z = MZ0 + 0.05; lb2.position.y = L2 + 0.6; lb2.scale.setScalar(0.8);
    scene.add(lb2);
  }
  // 踢腳板
  for (const [w, d, x, z] of [[W, 0.05, MX, ROOM.z0 + 0.16], [0.05, D, ROOM.x0 + 0.16, MZ], [0.05, D, ROOM.x1 - 0.16, MZ]]) box(w, 0.15, d, trim, x, 0.075, z);
  // 北牆：大窗（外面是綠意）
  const view = canvasTex(512, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#cfe3ee'); gr.addColorStop(0.55, '#e8f0ea'); gr.addColorStop(0.56, '#7fa36a'); gr.addColorStop(1, '#4f7a45');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(${50 + Math.random() * 40},${100 + Math.random() * 50},${50 + Math.random() * 30},.8)`; c.beginPath(); c.arc(Math.random() * w, h * 0.55 + Math.random() * 20 - 10, 14 + Math.random() * 26, 0, Math.PI * 2); c.fill(); }
  });
  for (const x of [-9, 0, 9]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 2.8), new THREE.MeshBasicMaterial({ map: view }));
    win.position.set(x, 2.6, ROOM.z0 + 0.16);
    const win2 = win.clone(); win2.position.y = 6.4; scene.add(win2);   // 二樓的窗
    scene.add(win);
    box(6.7, 0.12, 0.12, trim, x, 1.2, ROOM.z0 + 0.2);
    box(6.7, 0.12, 0.12, trim, x, 4.0, ROOM.z0 + 0.2);
  }
  solids.push([ROOM.x0 - 1, ROOM.z0 - 1, ROOM.x1 + 1, ROOM.z0 + 0.4], [ROOM.x0 - 1, ROOM.z0 - 1, ROOM.x0 + 0.4, ROOM.z1 + 1],
    [ROOM.x1 - 0.4, ROOM.z0 - 1, ROOM.x1 + 1, ROOM.z1 + 1], [ROOM.x0 - 1, ROOM.z1 - 0.3, -1.9, ROOM.z1 + 1], [1.9, ROOM.z1 - 0.3, ROOM.x1 + 1, ROOM.z1 + 1]);

  // 心經影壁（依法鼓山園區網站照片）：木框裡 5×4 共二十片深灰石板，刻著不同語文、時代的《心經》，
  // 框內有暖色燈；中間是八世紀心經塔與弘一大師寫本。影壁前地上一塊大石，圍一圈白色卵石。
  {
    const sutra = canvasTex(2048, 1260, (c, w, h) => {
      c.fillStyle = '#b07a45'; c.fillRect(0, 0, w, h);                 // 木框
      const g = c.createLinearGradient(0, 40, 0, h - 40);
      g.addColorStop(0, '#ffe2a8'); g.addColorStop(0.08, '#3c3e3f'); g.addColorStop(0.92, '#3c3e3f'); g.addColorStop(1, '#ffe2a8');
      c.fillStyle = g; c.fillRect(46, 40, w - 92, h - 80);              // 框內燈光
      const cols = 5, rows = 4, x0 = 60, y0 = 56, pw = (w - 120) / cols, ph = (h - 112) / rows;
      const SCRIPTS = ['觀自在菩薩行深般若波羅蜜多時照見五蘊皆空度一切苦厄', 'प्रज्ञापारमिताहृदयसूत्र', 'ཤེས་རབ་སྙིང་པོ', 'The Heart Sutra · Avalokiteśvara', '般若波羅蜜多心經舍利子色不異空空不異色', 'ᠪᠢᠯᠢᠭ ᠦᠨ ᠴᠢᠷᠦᠭᠡ', '반야바라밀다심경 관자재보살', '摩訶般若波羅蜜多心経', 'Bát Nhã Ba La Mật Đa Tâm Kinh', '01100110 01101111 01110010 01101101'];
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        const x = x0 + k * pw + 6, y = y0 + r * ph + 6, cw = pw - 12, chh = ph - 12;
        c.fillStyle = (k + r) % 2 ? '#454849' : '#4c4f50'; c.fillRect(x, y, cw, chh);
        c.fillStyle = 'rgba(225,222,212,.78)';
        const s = SCRIPTS[(k * 3 + r * 7) % SCRIPTS.length];
        if (k === 2 && (r === 1 || r === 2)) {   // 中央：心經塔（塔形排字）
          c.font = '20px "Noto Serif TC", serif';
          for (let i = 0; i < 9; i++) { const n = 3 + i * 2; c.fillText('般若波羅蜜多心經觀自在菩薩'.repeat(3).slice(i, i + n), x + cw / 2 - n * 10, y + 34 + i * 26); }
        } else if (/[\u4e00-\u9fff]/.test(s)) {   // 直書
          c.font = '19px "Noto Serif TC", serif';
          for (let col = 0; col < 14; col++) for (let i = 0; i < 11; i++) c.fillText(s[(i + col * 5) % s.length], x + cw - 26 - col * 24, y + 28 + i * 24);
        } else {
          c.font = '16px serif';
          for (let line = 0; line < 11; line++) c.fillText(s + ' ' + s, x + 12, y + 26 + line * 23, cw - 24);
        }
      }
    });
    const front = new THREE.MeshStandardMaterial({ map: sutra, roughness: 0.45, emissive: '#3a2a14', emissiveIntensity: 0.25 });
    const side = std('#b07a45', { roughness: 0.5 });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(9.6, 5.9, 0.5), [side, side, side, side, front, side]);
    wall.position.set(0, 3.05, -5.2); sh(wall);
    scene.add(wall);
    box(9.8, 0.1, 0.7, std('#b07a45'), 0, 0.05, -5.2);
    solid(0, -5.2, 9.8, 0.7, 0.05);
    for (const x of [-3.6, -1.2, 1.2, 3.6]) { const sp = new THREE.SpotLight('#ffe0a8', 12, 10, 0.45, 0.6); sp.position.set(x, 7.2, -3); sp.target.position.set(x, 3, -5.2); scene.add(sp, sp.target); }
    // 大石＋白卵石
    const pebM = std('#f1efe9', { roughness: 0.6 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.1, 40), pebM); ring.scale.z = 0.62; ring.position.set(0, 0.05, -3.3); scene.add(ring);
    for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, rr = 1.0 + Math.random() * 0.55; const p = new THREE.Mesh(new THREE.SphereGeometry(0.07 + Math.random() * 0.04, 6, 4), pebM); p.position.set(Math.cos(a) * rr, 0.1, -3.3 + Math.sin(a) * rr * 0.62); p.scale.y = 0.6; scene.add(p); }
    const rock = sh(new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), std('#4c5a48', { roughness: 0.35, flatShading: true })));
    rock.scale.set(1.25, 0.55, 0.75); rock.position.set(0, 0.42, -3.3); rock.rotation.y = 0.4;
    scene.add(rock);
    solid(0, -3.3, 3.2, 2, 0);
  }

  // 服務台（左前方）：L 形木櫃台＋上方吊牌
  const COUNTER = { x: -8.5, z: -9.5 };
  {
    const woodM = std('#9b6b42', { roughness: 0.5 }), topM = std('#e8e2d6', { roughness: 0.35 });
    box(7, 1.05, 1, woodM, COUNTER.x, 0.525, COUNTER.z);
    box(7.3, 0.08, 1.2, topM, COUNTER.x, 1.09, COUNTER.z);
    box(1, 1.05, 3, woodM, COUNTER.x + 3, 0.525, COUNTER.z - 2);
    box(1.2, 0.08, 3.2, topM, COUNTER.x + 3, 1.09, COUNTER.z - 2);
    solid(COUNTER.x, COUNTER.z, 7.3, 1.2, 0.05); solid(COUNTER.x + 3, COUNTER.z - 2, 1.2, 3.2, 0.05);
    solids.push([ROOM.x0, COUNTER.z - 4, COUNTER.x + 3.6, COUNTER.z - 0.6, 0]);   // 櫃台後方（館員區）
    // 電腦螢幕、書堆、服務鈴
    box(0.55, 0.36, 0.04, std('#222'), COUNTER.x - 1.5, 1.38, COUNTER.z - 0.2).rotation.y = 0.3;
    box(0.08, 0.2, 0.08, std('#444'), COUNTER.x - 1.5, 1.2, COUNTER.z - 0.25);
    for (let i = 0; i < 4; i++) box(0.32, 0.06, 0.24, std(['#7a3b2e', '#2e4f6b', '#c4a35a', '#4d6b3a'][i]), COUNTER.x + 1.6, 1.16 + i * 0.065, COUNTER.z + 0.1).rotation.y = i * 0.2;
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std('#d4b04c', { metalness: 0.9, roughness: 0.25 }));
    bell.position.set(COUNTER.x + 0.4, 1.13, COUNTER.z + 0.3); scene.add(bell);
    const plate = canvasTex(512, 160, (c, w, h) => {
      c.fillStyle = '#2f4a3a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f4ecd8'; c.font = 'bold 64px "Noto Sans TC", sans-serif'; c.textAlign = 'center';
      c.fillText('服務台', w / 2, 78);
      c.font = '30px Georgia, serif'; c.fillText('Information · 問賴伯瑞', w / 2, 128);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.8), new THREE.MeshBasicMaterial({ map: plate, side: THREE.DoubleSide }));
    sign.position.set(COUNTER.x, 3.5, COUNTER.z + 0.2);
    scene.add(sign);
    for (const s of [-1, 1]) box(0.02, ROOM.h - 3.9, 0.02, std('#555'), COUNTER.x + s * 1.1, (ROOM.h + 3.9) / 2, COUNTER.z + 0.2);
  }
  // 館員賴伯瑞：Q 版小人（深綠背心、圓眼鏡）
  const npc = new THREE.Group();
  {
    const skin = std('#f2cdb0'), vest = std('#2f5a46'), shirt = std('#f3f1ea'), hair = std('#2b2622');
    const body = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.9, 20), vest)); body.position.y = 0.75; npc.add(body);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.12, 20), shirt); collar.position.y = 1.2; npc.add(collar);
    const head = sh(new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), skin)); head.position.y = 1.55; npc.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.375, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.3), hair); cap.position.y = 1.58; cap.rotation.x = -0.25; npc.add(cap);
    const rimM = std('#3a3a3a', { metalness: 0.5, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 20), rimM); rim.position.set(s * 0.13, 1.57, 0.33); npc.add(rim);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), std('#222')); eye.position.set(s * 0.13, 1.57, 0.335); npc.add(eye);
      const arm = sh(new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.45, 4, 10), shirt)); arm.position.set(s * 0.42, 0.85, 0.05); arm.rotation.z = s * 0.25; npc.add(arm);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.015), rimM); bridge.position.set(0, 1.58, 0.34); npc.add(bridge);
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16, Math.PI), std('#9a4a3a')); smile.position.set(0, 1.44, 0.34); smile.rotation.z = Math.PI; npc.add(smile);
    // 名牌
    const tag = canvasTex(256, 64, (c, w, h) => {
      c.fillStyle = 'rgba(255,255,255,.92)'; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 18); c.fill();
      c.fillStyle = '#2f5a46'; c.font = 'bold 38px "Noto Sans TC", sans-serif'; c.textAlign = 'center'; c.fillText('賴伯瑞', w / 2, 46);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tag, depthTest: false }));
    sp.scale.set(0.9, 0.225, 1); sp.position.y = 2.2; sp.renderOrder = 2;
    npc.add(sp);
  }
  npc.position.set(COUNTER.x - 0.5, 0, COUNTER.z - 1.1);
  scene.add(npc);

  // 書架（右側四排）：書背用隨機色塊貼圖
  {
    const spines = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#6b4a2e'; c.fillRect(0, 0, w, h);
      const P = ['#7a2f2a', '#2e4a6b', '#c49a4a', '#3f5f3a', '#d8d0bc', '#5b3a5e', '#9a6a3a', '#1f3340', '#b8452e', '#e4dcc8'];
      for (let shelf = 0; shelf < 5; shelf++) {
        const y0 = shelf * (h / 5) + 8, sh2 = h / 5 - 18;
        let x = 4;
        while (x < w - 6) {
          const bw = 8 + Math.random() * 14, bh = sh2 * (0.7 + Math.random() * 0.3);
          c.fillStyle = P[Math.floor(Math.random() * P.length)]; c.fillRect(x, y0 + sh2 - bh, bw - 1.5, bh);
          c.fillStyle = 'rgba(255,240,200,.35)'; c.fillRect(x + 2, y0 + sh2 - bh + 6, bw - 5, 2);
          x += bw;
        }
        c.fillStyle = '#4a321e'; c.fillRect(0, y0 + sh2, w, 10);
      }
    });
    spines.wrapS = THREE.RepeatWrapping;
    const caseM = std('#7a5634');
    for (let i = 0; i < 4; i++) {
      const z = -11 - i * 2.7, x = 7.3, L = 7;   // 東側留給樓梯
      const t = spines.clone(); t.needsUpdate = true; t.repeat.set(L / 2.2, 1); t.offset.x = Math.random();
      const face = std('#ffffff', { map: t, roughness: 0.8 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(L, 2.3, 0.7), [caseM, caseM, caseM, caseM, face, face]);
      m.position.set(x, 1.15, z); sh(m); scene.add(m);
      solid(x, z, L, 0.7, 0.05);
    }
    // 二樓：東牆書牆＋兩排書架（期刊、特藏）、窗邊閱覽桌
    const t = spines.clone(); t.needsUpdate = true; t.repeat.set(7.5 / 2.2, 1);
    const wallCase = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.6, 7.5), [caseM, std('#ffffff', { map: t }), caseM, caseM, caseM, caseM]);
    wallCase.position.set(ROOM.x1 - 0.5, L2 + 1.3, -17.6); sh(wallCase); scene.add(wallCase);
    solid(ROOM.x1 - 0.5, -17.6, 0.6, 7.5, 0.05, 1);
    for (const z of [-16.2, -19]) {
      const t2 = spines.clone(); t2.needsUpdate = true; t2.repeat.set(11 / 2.2, 1); t2.offset.x = Math.random();
      const face = std('#ffffff', { map: t2, roughness: 0.8 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 0.7), [caseM, caseM, caseM, caseM, face, face]);
      m.position.set(-7, L2 + 1.1, z); sh(m); scene.add(m);
      solid(-7, z, 11, 0.7, 0.05, 1);
    }
    box(3.2, 0.08, 1.3, std('#b58a5c', { roughness: 0.45 }), 4.5, L2 + 0.76, -19.5);
    for (const [dx, dz] of [[-1.5, -0.55], [1.5, -0.55], [-1.5, 0.55], [1.5, 0.55]]) box(0.07, 0.76, 0.07, std('#3b3b3b'), 4.5 + dx, L2 + 0.38, -19.5 + dz);
    solid(4.5, -19.5, 3.2, 1.3, 0.05, 1);
    // 書區標示
    const label = canvasTex(512, 128, (c, w, h) => { c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, w, h); c.fillStyle = '#5a3a22'; c.font = 'bold 56px "Noto Sans TC", sans-serif'; c.textAlign = 'center'; c.fillText('大藏經・佛學圖書', w / 2, 84); });
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: label }));
    lb.position.set(7.3, 3.4, -9.6); scene.add(lb);
  }
  // 閱覽區（左後方）：長桌、檯燈、椅子
  {
    const tableM = std('#b58a5c', { roughness: 0.45 }), legM = std('#3b3b3b'), chairM = std('#5f7f6d');
    for (const z of [-15.5, -19]) {
      box(6, 0.08, 1.4, tableM, -7.5, 0.76, z);
      for (const [dx, dz] of [[-2.8, -0.6], [2.8, -0.6], [-2.8, 0.6], [2.8, 0.6]]) box(0.08, 0.76, 0.08, legM, -7.5 + dx, 0.38, z + dz);
      solid(-7.5, z, 6, 1.4, 0.05);
      for (const x of [-9.5, -7.5, -5.5]) {
        const lamp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 16, 1, true), std('#2f5a46', { side: THREE.DoubleSide }));
        lamp.position.set(x, 1.22, z); scene.add(lamp);
        box(0.03, 0.4, 0.03, legM, x, 1.0, z);
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3c4' })); glow.position.set(x, 1.15, z); scene.add(glow);
        for (const s of [-1, 1]) {
          box(0.5, 0.06, 0.5, chairM, x, 0.46, z + s * 1.05);
          box(0.5, 0.5, 0.06, chairM, x, 0.72, z + s * 1.3);
          box(0.05, 0.46, 0.05, legM, x, 0.23, z + s * 1.05);
        }
      }
      // 桌上的書
      box(0.3, 0.04, 0.22, std('#7a2f2a'), -8.6, 0.82, z + 0.2);
      box(0.3, 0.04, 0.22, std('#2e4a6b'), -6.2, 0.82, z - 0.25).rotation.y = 0.4;
    }
    solids.push([-10.8, -20.6, -4.2, -14.2, 0]);   // 椅子一起擋（簡化）
  }
  // 盆栽
  for (const [x, z] of [[-13.5, 3.5], [13.5, 3.5], [-3.5, -20.8], [3.5, -20.8]]) {
    box(0.6, 0.6, 0.6, std('#d8d0c0'), x, 0.3, z);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), std('#4f7a45', { flatShading: true }));
    leaf.position.set(x, 1.15, z); leaf.scale.y = 1.3; sh(leaf); scene.add(leaf);
    solid(x, z, 0.8, 0.8);
  }

  const spawn = { x: 0, z: 0.8, yaw: 0 };
  const R = 0.3;
  // y：主角目前高度（判斷在一樓還是二樓）。高度差超過一階就過不去：樓梯只能從底端或頂端上下，迴廊邊有欄杆
  function canMove(x0, z0, x, z, y = 0) {
    const h0 = roomHeight(x0, z0, y), h1 = roomHeight(x, z, y);
    if (Math.abs(h1 - h0) > 0.6) return false;
    const lv = h1 > 2 ? 1 : 0;
    for (const [a, b, c, d, l] of solids) if ((l === undefined || l === lv) && x > a - R && x < c + R && z > b - R && z < d + R) return false;
    for (const [ox, oz] of [[R, 0], [-R, 0], [0, R], [0, -R]]) if (Math.abs(roomHeight(x + ox, z + oz, y) - h1) > 0.6 && !(h1 > 0 && h1 < L2)) return false;   // 身體別探出迴廊邊
    return x > ROOM.x0 + R && x < ROOM.x1 - R && z > ROOM.z0 + R && z < ROOM.z1 + 0.5;
  }
  // 鏡頭不出牆、不穿天花板；一樓在迴廊下時不穿樓板，二樓時不鑽到樓板下
  function clampCam(v, hy = 0) {
    v.x = THREE.MathUtils.clamp(v.x, ROOM.x0 + 0.4, ROOM.x1 - 0.4);
    v.z = THREE.MathUtils.clamp(v.z, ROOM.z0 + 0.4, ROOM.z1 - 0.4);
    const lo = hy > 2 ? L2 + 0.5 : 0.4, hi = hy <= 2 && v.z < MZ0 ? L2 - 0.45 : ROOM.h - 0.3;
    v.y = THREE.MathUtils.clamp(v.y, lo, Math.max(lo, hi));
  }
  const atExit = (x, z) => z > ROOM.z1 - 0.45 && Math.abs(x) < 1.6;
  const nearCounter = (x, z, y = 0) => y < 2 && x > COUNTER.x - 3.6 && x < COUNTER.x + 3.4 && z > COUNTER.z && z < COUNTER.z + 2.6;
  const doorOpen = { v: 0 };
  function update(dt, now, hx, hz) {
    // 館員：輕輕上下、轉頭看主角
    npc.position.y = Math.abs(Math.sin(now / 600)) * 0.03;
    const want = Math.atan2(hx - npc.position.x, hz - npc.position.z);
    let d = want - npc.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    npc.rotation.y += THREE.MathUtils.clamp(d, -1.2, 1.2) * (1 - Math.exp(-dt * 3)) * (Math.abs(want) < 1.4 ? 1 : 0);
    // 自動門：靠近就打開
    const target = hz > ROOM.z1 - 3 && Math.abs(hx) < 3 ? 1 : 0;
    doorOpen.v += (target - doorOpen.v) * (1 - Math.exp(-dt * 6));
    doors.forEach((m, i) => { m.position.x = (i ? 1 : -1) * (0.98 + doorOpen.v * 1.6); });
  }
  return { scene, canMove, clampCam, atExit, nearCounter, spawn, update, floor, picks, ROOM, heightAt: roomHeight };
}

// ---------- 問賴伯瑞 ----------
// 賴伯瑞（圖書館 AI 對話機器人，Claude API＋RAG）目前放在另一台 Mac 上。
// 後端設定（data/librarian.json；本機測試可用 localStorage「campus3d.librarian」覆蓋，內容同格式）：
//   {"type":"openai","endpoint":"…/v1/chat/completions","model":"qwen3.8-27b"} → OpenAI 相容 API（H200 上的 vLLM Qwen），
//      系統提示帶入館內資料（details.json 的圖資館介紹）
//   {"endpoint":"…"} → 賴伯瑞自己的 API：POST {question, history:[{role,content}]}，回傳 {answer} 或純文字
//   沒填 endpoint → 用下面的館內簡介回答
// 公開網站要用之前，H200 需要對外的 HTTPS 網域（之後申請），GitHub Pages 連不到只走 VPN 的位址。
let cfg = null;
async function loadCfg(withV) {
  try { const s = localStorage.getItem('campus3d.librarian'); if (s) return JSON.parse(s); } catch {}
  return fetch(withV('data/librarian.json')).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
}
/** 服務台用：讀 librarian.json（有 chatling 就嵌原本的賴伯瑞） */
export function librarianConfig(withV) { return Promise.resolve(cfg ??= loadCfg(withV)); }
let kb = '';
async function knowledge(withV) {
  if (kb) return kb;
  const d = await fetch(withV('data/details.json')).then((r) => r.json()).catch(() => ({}));
  const lib = d.library || {};
  kb = [lib.detail, ...(lib.facts || [])].filter(Boolean).join('\n');
  return kb;
}
export async function askLibrarian(question, history, withV) {
  cfg = await (cfg ?? loadCfg(withV));
  if (cfg.endpoint) {
    try {
      if (cfg.type === 'openai') {
        const sys = `你是「賴伯瑞」（Library），法鼓文理學院圖書資訊館服務台的 AI 館員，在 3D 校園裡和來訪的小沙彌對話。用繁體中文、親切簡短地回答（三、四句以內）。` +
          `只根據下面的館內資料與一般常識回答；開館時間、借閱規定等資料沒寫的，請說明要以圖書館公告為準，不要編造。\n\n館內資料：\n${await knowledge(withV)}`;
        const r = await fetch(cfg.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(cfg.key ? { Authorization: `Bearer ${cfg.key}` } : {}) },
          body: JSON.stringify({
            model: cfg.model, max_tokens: 400, temperature: 0.4,
            chat_template_kwargs: { enable_thinking: false },
            messages: [{ role: 'system', content: sys }, ...history.slice(-8), { role: 'user', content: question }],
          }),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        return (j.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim() || '（沒有回答）';
      }
      const r = await fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, history }) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = await r.text();
      try { const j = JSON.parse(t); return j.answer ?? j.reply ?? j.text ?? t; } catch { return t; }
    } catch (e) {
      return `（連不上賴伯瑞的伺服器：${e.message}。先用館內簡介回答。）\n\n${localAnswer(question)}`;
    }
  }
  return localAnswer(question);
}
const FAQ = [
  [/心經|影壁/, '入口大廳的「心經影壁」收錄二十種不同語文、不同時代的《心經》版本，以八世紀心經塔與弘一大師寫本為中心，向東、向西展開各國譯本，連用 0 與 1 寫成的版本也在其中。就在你面前那面牆喔！'],
  [/雀榕|樹|後退/, '館前的七棵百年雀榕是法鼓山的原生樹種。規劃時為了保護它們，圖資館的地基往後退了十公尺。'],
  [/館藏|藏經|期刊|資料庫|電子/, '本館是佛教學術專業圖書館，館藏包括多種語文的大藏經、期刊，以及多種電子佛典與學術資料庫（例如 CBETA）。'],
  [/幾樓|樓層|樓/, '圖資館地上六層，一到六樓有藏經、特藏、期刊與研究室；二樓是國際會議廳。'],
  [/誰可以|借|服務對象|校外/, '除了法鼓文理學院師生，本館也服務園區、僧伽大學與體系專任義工。借閱規定、開館時間請以圖書館公告為準。'],
  [/資訊|特色|第一/, '本館是國內第一所設有獨立資訊部門的佛教學術專業圖書館。'],
  [/你是誰|賴伯瑞|名字/, '我是賴伯瑞（Library），圖書館的 AI 館員。正式版的我在另一台電腦上，之後接上這裡，就能回答更多館務問題。'],
];
function localAnswer(q) {
  for (const [re, a] of FAQ) if (re.test(q)) return a;
  return '這題我現在還答不出來——正式的賴伯瑞（Claude＋圖書館資料）還沒接到 3D 校園。可以先問我：心經影壁、七棵雀榕、館藏、樓層、服務對象。';
}
