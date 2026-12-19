// ---------- 綜合大樓：中庭大樓梯＋二樓柱廊（外觀）＋資訊與傳播組辦公室（散步模式走進去的獨立場景） ----------
// 依 Allen 說明（2026-12-19，附空拍照）：中庭的中央大樓梯走上去就是二樓柱廊，往右轉走過第三根柱子是資訊組，
// 再走過第四根柱子是室內樓梯。大樓正後方的廣場連接車道，與這層同高，所以算二樓。
// 正門廣場走進去是二樓穿堂（兩格柱距、三根柱子寬），穿過大樓接到中庭柱廊、正對中央大樓梯。
// 官網「校園建築樓層資訊」：綜合大樓 2F 有資訊與傳播組；資訊與傳播組網站（it.dila.edu.tw）：辦公室在綜合大樓 2 樓。
// 柱距、樓梯寬度、辦公室內部都是示意（沒有照片），之後有照片再照著改。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// 東北棟（OSM 524912895）朝中庭的那一面：P0 → P1；u 沿牆往東南、n 朝外（中庭）
const P0 = [92.92, -393.83], P1 = [137.22, -349.82];
const LEN = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
const U = [(P1[0] - P0[0]) / LEN, (P1[1] - P0[1]) / LEN], N = [-U[1], U[0]];
const ROT = Math.atan2(-U[1], U[0]);   // 物件本地 x 軸對齊 u、z 軸對齊 n
export const GEN = {
  s0: 1.2, s1: 34.4,        // 柱廊沿牆的範圍（東南端接深色百葉那棟）
  depth: 3.6,               // 柱廊深度
  stairS: 12.5, stairW: 8,  // 中央大樓梯（中心位置、寬）
  colS: [3.0, 8.0, 17.0, 22.0, 27.0, 32.0],   // 8～17 是穿堂（正門那側三根柱子、兩格），正對中央大樓梯；往右第三根（27）過去是資訊組、第四根（32）過去是室內樓梯；穿堂往左一格（3～8）是往下到大願橋的樓梯
  hall: [8.0, 17.0],        // 二樓穿堂（沿中庭那面的範圍），穿過大樓到正門廣場
  thick: 22.95,             // 東北棟厚度（中庭面到正門面）
  doorS: 29.5,              // 資訊組大門
  rise: 0.16, tread: 0.34,
};
const at = (s, d) => [P0[0] + U[0] * s + N[0] * d, P0[1] + U[1] * s + N[1] * d];
const local = (x, z) => { const dx = x - P0[0], dz = z - P0[1]; return [dx * U[0] + dz * U[1], dx * N[0] + dz * N[1]]; };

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
const signTex = (title, sub, bg = '#3c3f41') => canvasTex(1024, 220, (c, w, h) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.fillStyle = '#f2efe6'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = 'bold 92px "Noto Sans TC", "PingFang TC", sans-serif'; c.fillText(title, w / 2, h * 0.4);
  c.font = '40px Georgia, serif'; c.fillText(sub, w / 2, h * 0.8);
});

// ---------- 大樓後方（東北側）：正門廣場與半圓迴車道 ----------
// 位置依空拍底圖（ortho.jpg）量：法心東路靠山那側有一個草地島，車道繞島半圈再接回法心東路；
// 大樓東北面與法心東路之間是正門廣場（和二樓柱廊同一層，Allen 說明）。正門位置、雨庇大小是示意。
const NE_A = [84.51, -434.8], NE_B = [154.03, -364.99];            // 東北棟朝馬路那一面（OSM 524912895）
const NE_L = Math.hypot(NE_B[0] - NE_A[0], NE_B[1] - NE_A[1]);
const NE_U = [(NE_B[0] - NE_A[0]) / NE_L, (NE_B[1] - NE_A[1]) / NE_L], NE_N = [NE_U[1], -NE_U[0]];   // 沿牆、朝外（東北）
const neAt = (s, t) => [NE_A[0] + NE_U[0] * s + NE_N[0] * t, NE_A[1] + NE_U[1] * s + NE_N[1] * t];
const FAXIN_E = [[107.9, -438.3], [138.0, -408.1], [156.4, -389.7], [160.1, -381.6]];   // 法心東路中心線（OSM）
const LOOP = { q: [130.5, -415.5], d: [0.706, 0.708], m: [0.708, -0.706], off: 5, R: 10.5, w: 5 };
/** 迴車道：加一條繞草地島半圈的車道到 data.roads（散步模式會鋪柏油、白邊線）。 */
export function addLoopRoad(data) {
  const { q, d, m, off, R, w } = LOOP;
  const P = (a, b) => [+(q[0] + d[0] * a + m[0] * b).toFixed(2), +(q[1] + d[1] * a + m[1] * b).toFixed(2)];
  const pts = [P(-15, 0), P(-R - 1.5, off * 0.5)];
  for (let k = 0; k <= 16; k++) { const th = Math.PI - (k / 16) * Math.PI; pts.push(P(Math.cos(th) * R, off + Math.sin(th) * R)); }
  pts.push(P(R + 1.5, off * 0.5), P(15, 0));
  (data.roads ||= []).push({ w, pts, loop: true });
  // 清樹：迴車道路面（含路肩）與正門廣場上不長樹；草地島中間留著
  const nearLoop = (x, z) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < w / 2 + 3) return true;
    }
    return false;
  };
  const onPlaza = (x, z) => {
    const dx = x - NE_A[0], dz = z - NE_A[1], s = dx * NE_U[0] + dz * NE_U[1], t = dx * NE_N[0] + dz * NE_N[1];
    return s > 10 && s < 86 && t > -1 && distToRoad(x, z) > 2 && t < 30 && distToRoad(x, z) < t + 30 && sideOfRoad(x, z) < 0;
  };
  if (data.trees) data.trees = data.trees.filter(([x, , z]) => !nearLoop(x, z) && !onPlaza(x, z));
}
// 在法心東路的哪一側：負＝大樓那側
function sideOfRoad(x, z) {
  const [ax, az] = FAXIN_E[0], [bx, bz] = FAXIN_E[2];
  return (bx - ax) * (z - az) - (bz - az) * (x - ax) > 0 ? -1 : 1;
}
function distToRoad(x, z) {
  let best = Infinity;
  for (let i = 0; i < FAXIN_E.length - 1; i++) {
    const [ax, az] = FAXIN_E[i], [bx, bz] = FAXIN_E[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
function makeFrontPlaza(groundY, g) {
  // 廣場：貼地的淺色石板面（沿牆 s＝12～84 公尺，往外鋪到馬路邊）
  const tile = canvasTex(256, 256, (c, w, h) => {
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 128) {
      c.fillStyle = `hsl(40, 6%, ${70 + Math.random() * 6}%)`; c.fillRect(x, y, 128, 64);
      c.strokeStyle = 'rgba(80,75,65,.35)'; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, 126, 62);
    }
  });
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  const S0 = 12, S1 = 84, NS = 72, NT = 16, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NS; i++) {
    const s = S0 + ((S1 - S0) * i) / NS;
    let tEnd = 0.3;
    while (tEnd < 30 && distToRoad(...neAt(s, tEnd)) > 4.2) tEnd += 0.25;
    for (let j = 0; j <= NT; j++) {
      const t = 0.3 + ((tEnd - 0.3) * j) / NT, [x, z] = neAt(s, t);
      pos.push(x, groundY(x, z) + 0.06, z); uv.push(s / 4, t / 4);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) { const a = i * (NT + 1) + j, b = a + NT + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const plaza = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tile, polygonOffset: true, polygonOffsetFactor: -2 }));
  plaza.receiveShadow = true;
  g.add(plaza);
  // 正門＝二樓穿堂口（穿堂在正門面 NE s≈42.8～51.8），樓名招牌掛在三樓樓板邊上
  const { F } = levels(groundY), s = 47.34;
  const rot = Math.atan2(-NE_U[1], NE_U[0]) + Math.PI;   // 本地 z 朝外（東北）
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.7), new THREE.MeshBasicMaterial({ map: signTex('綜合大樓', 'General Building') }));
  const [x, z] = neAt(s, 0.08); sign.position.set(x, F + 4.35, z); sign.rotation.y = rot; g.add(sign);
  return [];
}

// 二樓地坪：正門廣場在穿堂口的地面高度（至少比中庭高 3 公尺）
let floorF = null;
function levels(groundY) {
  if (floorF) return floorF;
  const { s0, s1, depth, stairS, stairW } = GEN;
  let court = Infinity, lo = Infinity;
  for (let s = stairS - stairW / 2; s <= stairS + stairW / 2; s += 1) court = Math.min(court, groundY(...at(s, depth + 9)));
  for (let s = s0; s <= s1; s += 2) for (let d = -GEN.thick; d <= depth + 10; d += 2) lo = Math.min(lo, groundY(...at(s, d)));
  const mid = (GEN.hall[0] + GEN.hall[1]) / 2;
  const F = Math.max(groundY(...at(mid, -GEN.thick - 1.5)), court + 3.0);
  return (floorF = { F, court, lo });
}
// 多邊形用半平面切開（只留 local s 在 [a, b] 之間的部分）
function clipS(poly, a, b) {
  const cut = (pts, keep, edge) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], sp = local(...p)[0], sq = local(...q)[0];
      if (keep(sp)) out.push(p);
      if (keep(sp) !== keep(sq)) { const t = (edge - sp) / (sq - sp); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return out;
  };
  return cut(cut(poly, (v) => v >= a, a), (v) => v <= b, b);
}
/** 穿堂：把東北棟切成三段，中間那段從三樓樓板才開始畫（底下空出二樓穿堂），走路格網也不擋。 */
export function splitForHall(data, groundY) {
  const i = (data.buildings || []).findIndex((b) => b.id === 524912895);
  if (i < 0) return;
  const b = data.buildings[i], [h0, h1] = GEN.hall, { F } = levels(groundY);
  const parts = [
    { ...b, poly: clipS(b.poly, -999, h0) },
    { ...b, poly: clipS(b.poly, h0, h1), base: F + 3.8, overhead: true },
    { ...b, poly: clipS(b.poly, h1, 999) },
  ].filter((p) => p.poly.length >= 3);
  data.buildings.splice(i, 1, ...parts);
}

/** 外觀：回傳 group、走路用的高度函式、擋路的柱子、大門位置。 */
export function makeGeneralEntrance(groundY) {
  const g = new THREE.Group();
  const frontObs = makeFrontPlaza(groundY, g);
  const { s0, s1, depth, stairS, stairW, rise, tread } = GEN;
  const obstacles0 = [];
  const { F, court, lo } = levels(groundY);
  const base = lo - 1.5;
  const nSteps = Math.max(1, Math.round((F - court) / rise)), stepH = (F - court) / nSteps, run = nSteps * tread;
  const place = (m, s, d, y) => { const [x, z] = at(s, d); m.position.set(x, y, z); m.rotation.y = ROT; g.add(m); return m; };
  const box = (w, h, dd, mat, s, d, y) => place(sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), mat)), s, d, y);

  // 柱廊地坪（清水混凝土）＋前緣
  const conc = lam('#c9c6be'), conc2 = lam('#bdb9b0'), paving = lam('#d3cfc5');
  box(s1 - s0, F - base, depth, conc, (s0 + s1) / 2, depth / 2, (F + base) / 2);
  box(s1 - s0, 0.04, depth - 0.1, paving, (s0 + s1) / 2, depth / 2 - 0.05, F + 0.02);
  // 二樓穿堂：底下實心（一樓不開放）、地坪、天花板（三樓樓板底）、兩端燈
  {
    const [h0, h1] = GEN.hall, T = GEN.thick, mid = (h0 + h1) / 2;
    box(h1 - h0, F - base, T + 0.2, conc, mid, -T / 2, (F + base) / 2);
    box(h1 - h0, 0.04, T, paving, mid, -T / 2, F + 0.02);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(h1 - h0, T + 0.4), lam('#d8d6d0', { side: THREE.DoubleSide }));
    ceil.rotation.order = 'YXZ'; place(ceil, mid, -T / 2, F + 3.78); ceil.rotation.x = Math.PI / 2;
    for (let d = -3; d > -T; d -= 5) box(1.2, 0.04, 0.4, new THREE.MeshBasicMaterial({ color: '#fbfaf5' }), mid, d, F + 3.75);
    // 正門那側的三根柱子
    for (const sc of [h0 + 0.35, mid, h1 - 0.35]) { box(0.6, 3.8, 0.6, conc2, sc, -T + 0.45, F + 1.9); obstacles0.push([...at(sc, -T + 0.45), 0.5]); }
  }
  // 中央大樓梯：每階往中庭、往下
  for (let k = 1; k <= nSteps; k++) {
    const top = F - k * stepH, d = depth + (k - 0.5) * tread;
    box(stairW, top - base, tread + 0.01, k % 2 ? conc : conc2, stairS, d, (top + base) / 2);
  }
  // 樓梯兩側矮牆
  const sideWalls = (cs, w, n, h) => {
    for (const sg of [-1, 1]) {
      const s = cs + sg * (w / 2 + 0.15);
      for (let k = 0; k < n; k += 2) {
        const top = F - k * h + 0.9;
        box(0.3, top - base, tread * 2 + 0.02, conc2, s, depth + (k + 1) * tread, (top + base) / 2);
      }
    }
  };
  sideWalls(stairS, stairW, nSteps, stepH);
  // 穿堂往左一格（3～8 兩根柱子之間）：往下的樓梯，下到坡地，順著坡往下接大願橋
  const ST2 = { s: (GEN.colS[0] + GEN.colS[1]) / 2, w: GEN.colS[1] - GEN.colS[0] - 0.8 };
  let n2 = 1;
  while (n2 < 40 && F - n2 * rise > groundY(...at(ST2.s, depth + n2 * tread)) + rise / 2) n2++;
  const run2 = n2 * tread;
  for (let k = 1; k <= n2; k++) {
    const top = F - k * rise;
    box(ST2.w, top - base, tread + 0.01, k % 2 ? conc : conc2, ST2.s, depth + (k - 0.5) * tread, (top + base) / 2);
  }
  sideWalls(ST2.s, ST2.w, n2, rise);
  // 三樓樓板（柱廊頂）＋柱子
  const CY = F + 3.8;
  box(s1 - s0, 0.45, depth + 0.3, conc, (s0 + s1) / 2, (depth + 0.3) / 2, CY + 0.22);
  const obstacles = [...frontObs, ...obstacles0];
  for (const s of GEN.colS) {
    box(0.6, CY - F, 0.6, conc2, s, depth - 0.45, (F + CY) / 2);
    obstacles.push([...at(s, depth - 0.45), 0.5]);
  }
  // 前緣欄杆（樓梯口以外）
  const rail = lam('#8d9190');
  for (const [a, b] of [[s0, ST2.s - ST2.w / 2], [ST2.s + ST2.w / 2, stairS - stairW / 2], [stairS + stairW / 2, s1]]) {
    box(b - a, 0.06, 0.06, rail, (a + b) / 2, depth - 0.05, F + 1.05);
    for (let s = a + 0.6; s < b; s += 1.6) box(0.04, 1.05, 0.04, rail, s, depth - 0.05, F + 0.52);
  }
  // 牆面：柱廊內側的玻璃窗帶（深色）
  const glass = new THREE.MeshLambertMaterial({ color: '#56656b', transparent: true, opacity: 0.9 });
  const D0 = 0.06;
  for (const [a, b] of [[s0, GEN.hall[0]], [GEN.hall[1], GEN.doorS - 1.4], [GEN.doorS + 1.4, s1 - 2.6]]) box(b - a, 2.6, 0.05, glass, (a + b) / 2, D0, F + 1.45);
  // 資訊組：鋁框玻璃門（兩扇，靠近往兩側滑開）＋門楣招牌
  const alu = lam('#b9bcbc');
  const doorMat = new THREE.MeshLambertMaterial({ color: '#90a7ae', transparent: true, opacity: 0.55 });
  box(2.9, 0.12, 0.12, alu, GEN.doorS, D0 + 0.03, F + 2.62);
  for (const sg of [-1, 1]) box(0.1, 2.6, 0.12, alu, GEN.doorS + sg * 1.42, D0 + 0.03, F + 1.3);
  box(2.8, 2.55, 0.04, lam('#3a4043'), GEN.doorS, D0 - 0.03, F + 1.28);   // 門內的暗處
  const leaves = [-1, 1].map((sg) => ({ m: box(1.36, 2.5, 0.05, doorMat, GEN.doorS + sg * 0.68, D0 + 0.08, F + 1.27), sg }));
  const signM = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.6), new THREE.MeshBasicMaterial({ map: signTex('資訊與傳播組', 'Information & Communication') }));
  place(signM, GEN.doorS, D0 + 0.12, F + 3.15);
  // 第四根柱子過去：室內樓梯間（示意：深色開口＋綠色標示）
  box(2.4, 2.7, 0.04, lam('#3a4043'), s1 - 1.3, D0 - 0.02, F + 1.35);
  const exitM = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), new THREE.MeshBasicMaterial({ map: signTex('樓梯', 'Stairs', '#2f6b45') }));
  place(exitM, s1 - 1.3, D0 + 0.05, F + 2.95);

  let open = 0;
  const placeDoors = () => { for (const { m, sg } of leaves) { const [x, z] = at(GEN.doorS + sg * (0.68 + open * 1.25), D0 + 0.08); m.position.x = x; m.position.z = z; } };
  const [dx, dz] = at(GEN.doorS, 0.9);
  const door = { x: dx, z: dz, nx: N[0], nz: N[1], y: F };
  // 柱廊、樓梯上的站立高度（區域外回傳 null）
  function heightAt(x, z) {
    const [s, d] = local(x, z);
    if (d < 0 && d >= -GEN.thick - 0.3 && s >= GEN.hall[0] && s <= GEN.hall[1]) return F;   // 穿堂
    if (d < -0.5 || s < s0 || s > s1) return null;
    if (d <= depth) return F;
    if (Math.abs(s - stairS) <= stairW / 2 && d <= depth + run) return F - Math.ceil((d - depth) / tread) * stepH;
    if (Math.abs(s - ST2.s) <= ST2.w / 2 && d <= depth + run2) return F - Math.ceil((d - depth) / tread) * rise;
    return null;
  }
  function setDoorOpen(target, dt) {
    const v = open + (target - open) * (1 - Math.exp(-dt * 6));
    if (Math.abs(v - open) > 1e-4) { open = v; placeDoors(); }
  }
  // 站在樓梯下、面向樓梯
  const [vx, vz] = at(GEN.stairS, depth + run + 5);
  const view = { x: vx, z: vz, yaw: Math.atan2(N[0], N[1]) };
  return { id: 'general', group: g, heightAt, obstacles, door, setDoorOpen, floorY: F, view };
}

// ---------- 資訊與傳播組辦公室 ----------
// 座標（公尺）：入口在南牆中央（z＝+4），往北（-z）走進去。組長櫃台在入口正前方。
const ROOM = { x0: -9, x1: 9, z0: -10, z1: 4, h: 3.4 };
const COUNTER = { x: 0, z: -2.6 };

export function createInfoRoom(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d9dcdc');
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  scene.environmentIntensity = 0.5;
  scene.add(new THREE.HemisphereLight('#f4f8ff', '#7d8080', 0.6));
  const key = new THREE.DirectionalLight('#ffffff', 0.9);
  key.position.set(-4, 10, 6); key.target.position.set(0, 0, -3);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 30 });
  key.shadow.bias = -0.0008;
  scene.add(key, key.target);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0, ...o });
  const box = (w, h, d, mat, x, y, z) => { const m = sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)); m.position.set(x, y, z); scene.add(m); return m; };
  const solids = [];
  const solid = (x, z, w, d, pad = 0.05) => solids.push([x - w / 2 - pad, z - d / 2 - pad, x + w / 2 + pad, z + d / 2 + pad]);
  const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0, MX = (ROOM.x0 + ROOM.x1) / 2, MZ = (ROOM.z0 + ROOM.z1) / 2;

  // 地板：灰色方塊地毯；牆：清水混凝土色；天花板：白色輕鋼架＋燈板
  const carpet = canvasTex(512, 512, (c, w, h) => {
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) {
      c.fillStyle = `hsl(210, 5%, ${46 + ((x / 64 + y / 64) % 2) * 1.5 + Math.random() * 1.5}%)`;
      c.strokeStyle = 'rgba(0,0,0,.06)'; c.strokeRect(x + 0.5, y + 0.5, 63, 63); c.fillRect(x, y, 64, 64);
    }
  });
  carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping; carpet.repeat.set(W / 4, D / 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std('#ffffff', { map: carpet, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(MX, 0, MZ); floor.receiveShadow = true;
  scene.add(floor);
  const wallM = std('#d6d3cc'), white = std('#f4f4f1');
  box(W, ROOM.h, 0.3, wallM, MX, ROOM.h / 2, ROOM.z0);
  box(0.3, ROOM.h, D, wallM, ROOM.x0, ROOM.h / 2, MZ);
  // 東牆：整面窗（看出去是後山的綠意）
  box(0.3, 0.9, D, wallM, ROOM.x1, 0.45, MZ);
  box(0.3, 0.4, D, wallM, ROOM.x1, ROOM.h - 0.2, MZ);
  const view = new THREE.Mesh(new THREE.PlaneGeometry(D, ROOM.h - 1.3), new THREE.MeshBasicMaterial({ map: canvasTex(512, 160, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#cfe3ee'); gr.addColorStop(0.55, '#e4eef0'); gr.addColorStop(0.56, '#7d9a6a'); gr.addColorStop(1, '#5a7a4c');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { c.fillStyle = `hsl(${95 + Math.random() * 30}, 30%, ${30 + Math.random() * 15}%)`; c.beginPath(); c.arc(Math.random() * w, h * 0.56 + Math.random() * 10, 8 + Math.random() * 18, 0, Math.PI * 2); c.fill(); }
  }) }));
  view.rotation.y = -Math.PI / 2; view.position.set(ROOM.x1 + 0.4, 0.9 + (ROOM.h - 1.3) / 2, MZ);
  scene.add(view);
  for (let z = ROOM.z0; z <= ROOM.z1 + 0.01; z += D / 6) box(0.08, ROOM.h - 1.3, 0.08, std('#a9adad', { metalness: 0.5, roughness: 0.4 }), ROOM.x1 - 0.1, 0.9 + (ROOM.h - 1.3) / 2, z);
  // 南牆：中間是玻璃門
  box(W / 2 - 1.4, ROOM.h, 0.3, wallM, ROOM.x0 + (W / 2 - 1.4) / 2, ROOM.h / 2, ROOM.z1);
  box(W / 2 - 1.4, ROOM.h, 0.3, wallM, ROOM.x1 - (W / 2 - 1.4) / 2, ROOM.h / 2, ROOM.z1);
  box(2.8, ROOM.h - 2.6, 0.3, wallM, 0, 2.6 + (ROOM.h - 2.6) / 2, ROOM.z1);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.6), new THREE.MeshBasicMaterial({ color: '#cfd3cf' }));
  outside.position.set(0, 1.3, ROOM.z1 + 0.4); outside.rotation.y = Math.PI;
  scene.add(outside);
  const glassM = std('#a9c3c9', { transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.2 });
  const doors = [-1, 1].map((s) => box(1.36, 2.5, 0.05, glassM, s * 0.68, 1.27, ROOM.z1 - 0.05));
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), white);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(MX, ROOM.h, MZ);
  scene.add(ceil);
  const lightM = new THREE.MeshBasicMaterial({ color: '#fbfdff' });
  for (let x = -6; x <= 6; x += 4) for (let z = -8; z <= 2; z += 3.4) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), lightM); p.rotation.x = Math.PI / 2; p.position.set(x, ROOM.h - 0.01, z); scene.add(p);
  }
  for (const [x, z] of [[-4, -5], [4, -5], [0, 1]]) { const pl = new THREE.PointLight('#ffffff', 6, 12, 1.5); pl.position.set(x, ROOM.h - 0.4, z); scene.add(pl); }

  // 北牆：組名牌＋服務項目看板
  const wallSign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), new THREE.MeshBasicMaterial({ map: signTex('資訊與傳播組', 'Information & Communication Section', '#2d4a5c') }));
  wallSign.position.set(-5.2, 2.45, ROOM.z0 + 0.16); scene.add(wallSign);
  const board = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#9aa3a6'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = '#23404f'; c.font = 'bold 58px "Noto Sans TC", sans-serif'; c.fillText('一般服務', 40, 80);
    c.font = '40px "Noto Sans TC", sans-serif'; c.fillStyle = '#333';
    ['帳號管理 ca.dila.edu.tw', '校園無線網路 DILA-WIFI', 'VPN 連線 sslvpn.dila.edu.tw', '儲存雲 drive2.dila.edu.tw', '雲端桌面・視訊會議・印表機・防毒'].forEach((t, i) => c.fillText('・' + t, 50, 160 + i * 70));
  });
  const wb = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.4), std('#ffffff', { map: board, roughness: 0.4 }));
  wb.rotation.y = Math.PI / 2; wb.position.set(ROOM.x0 + 0.16, 1.6, -5.2); scene.add(wb);

  // 組長櫃台：入口正前方，白色檯面＋木作櫃身
  {
    const woodM = std('#8b6a48', { roughness: 0.55 }), topM = std('#eeeeea', { roughness: 0.3 });
    box(4.4, 1.05, 0.8, woodM, COUNTER.x, 0.525, COUNTER.z);
    box(4.6, 0.06, 1.0, topM, COUNTER.x, 1.08, COUNTER.z);
    solid(COUNTER.x, COUNTER.z, 4.6, 1.0);
    solids.push([COUNTER.x - 2.4, COUNTER.z - 2.4, COUNTER.x + 2.4, COUNTER.z - 0.5]);   // 櫃台後方（組長的位子）
    // 螢幕兩台、鍵盤、筆電
    for (const sx of [-1.2, 0.9]) {
      box(0.62, 0.38, 0.04, std('#1d1f22'), COUNTER.x + sx, 1.38, COUNTER.z - 0.25).rotation.y = Math.PI;
      box(0.06, 0.2, 0.06, std('#444'), COUNTER.x + sx, 1.18, COUNTER.z - 0.22);
    }
    box(0.45, 0.02, 0.15, std('#2b2d30'), COUNTER.x - 0.1, 1.12, COUNTER.z + 0.1);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.42), new THREE.MeshBasicMaterial({ map: signTex('資訊組長', '問電腦、網路、帳號', '#2d4a5c'), side: THREE.DoubleSide }));
    plate.position.set(COUNTER.x, 2.5, COUNTER.z + 0.1); scene.add(plate);
    for (const s of [-1, 1]) box(0.015, ROOM.h - 2.71, 0.015, std('#555'), COUNTER.x + s * 0.7, (ROOM.h + 2.71) / 2, COUNTER.z + 0.1);
  }
  // 組員辦公桌：西側兩排，每桌兩台螢幕
  const deskM = std('#e9e6df', { roughness: 0.4 }), legM = std('#7d8080', { metalness: 0.4 });
  for (const z of [-8, -5.6]) for (const x of [-6.6, -3.8]) {
    box(2.2, 0.05, 1, deskM, x, 0.75, z);
    for (const sx of [-1, 1]) box(0.05, 0.73, 0.9, legM, x + sx * 1.05, 0.37, z);
    for (const sx of [-0.4, 0.4]) box(0.55, 0.34, 0.04, std('#1d1f22'), x + sx, 1.0, z - 0.3);
    const chair = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 16), std('#3a3d40')); chair.position.set(x, 0.48, z + 0.65); scene.add(chair);
    solid(x, z + 0.2, 2.3, 1.6);
  }
  // 機櫃（東北角，藍燈閃）
  const leds = [];
  for (const x of [5.2, 6.1, 7.0]) {
    box(0.8, 2.0, 1.0, std('#25282b', { roughness: 0.4, metalness: 0.3 }), x, 1.0, -8.8);
    for (let i = 0; i < 6; i++) {
      const led = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ color: i % 2 ? '#4fd07a' : '#58a8ff' }));
      led.position.set(x - 0.25 + (i % 3) * 0.12, 0.5 + Math.floor(i / 3) * 0.6 + (x % 1) * 0.2, -8.29); scene.add(led); leds.push(led);
    }
  }
  solids.push([4.6, -9.5, 7.6, -8.1]);
  // 東側：維修工作桌（拆開的筆電、零件盒）
  box(2.6, 0.05, 1.0, deskM, 6.2, 0.9, -3.5);
  for (const sx of [-1, 1]) box(0.05, 0.88, 0.9, legM, 6.2 + sx * 1.25, 0.45, -3.5);
  box(0.4, 0.02, 0.3, std('#9ea3a6', { metalness: 0.6 }), 5.8, 0.94, -3.5);
  box(0.4, 0.25, 0.02, std('#1d1f22'), 5.8, 1.06, -3.64).rotation.x = -0.3;
  for (let i = 0; i < 3; i++) box(0.3, 0.12, 0.22, std(['#3f6fa8', '#c9a13b', '#a84a3f'][i]), 6.9, 0.98 + i * 0.13, -3.4);
  solid(6.2, -3.5, 2.7, 1.1);
  // 盆栽
  for (const [x, z] of [[-8.2, 3.2], [8.2, 3.2]]) {
    box(0.5, 0.5, 0.5, std('#d8d0c0'), x, 0.25, z);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), std('#4f7a45', { flatShading: true }));
    leaf.position.set(x, 0.95, z); leaf.scale.y = 1.3; leaf.castShadow = true; scene.add(leaf);
    solid(x, z, 0.7, 0.7);
  }

  // 資訊組長：Q 版小人（深藍外套、白襯衫、細框眼鏡）
  const npc = new THREE.Group();
  {
    const skin = std('#f0cbb0'), coat = std('#2d4a5c'), shirt = std('#f3f1ea'), hair = std('#1f1c1a');
    const body = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.9, 20), coat)); body.position.y = 0.75; npc.add(body);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.12, 20), shirt); collar.position.y = 1.2; npc.add(collar);
    const head = sh(new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), skin)); head.position.y = 1.55; npc.add(head);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.375, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.4), hair); cap.position.y = 1.6; cap.rotation.x = -0.3; npc.add(cap);
    const rimM = std('#2a2a2a', { metalness: 0.5, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.01, 6, 4), rimM); rim.rotation.z = Math.PI / 4; rim.scale.y = 0.65; rim.position.set(s * 0.13, 1.57, 0.335); npc.add(rim);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), std('#222')); eye.position.set(s * 0.13, 1.57, 0.33); npc.add(eye);
      const arm = sh(new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.45, 4, 10), coat)); arm.position.set(s * 0.42, 0.85, 0.05); arm.rotation.z = s * 0.25; npc.add(arm);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 16, Math.PI), std('#9a5a4a')); smile.position.set(0, 1.44, 0.34); smile.rotation.z = Math.PI; npc.add(smile);
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), std('#f4f4f1')); badge.position.set(0.18, 1.0, 0.39); npc.add(badge);
  }
  npc.position.set(COUNTER.x, 0, COUNTER.z - 1.2);
  scene.add(npc);

  const spawn = { x: 0, z: 2.6, yaw: 0 };
  const R = 0.3;
  function canMove(x0, z0, x, z) {
    for (const [a, b, c, d] of solids) if (x > a - R && x < c + R && z > b - R && z < d + R) return false;
    return x > ROOM.x0 + R && x < ROOM.x1 - R && z > ROOM.z0 + R && z < ROOM.z1 + 0.5;
  }
  function clampCam(v) {
    v.x = THREE.MathUtils.clamp(v.x, ROOM.x0 + 0.4, ROOM.x1 - 0.4);
    v.z = THREE.MathUtils.clamp(v.z, ROOM.z0 + 0.4, ROOM.z1 - 0.4);
    v.y = THREE.MathUtils.clamp(v.y, 0.4, ROOM.h - 0.25);
  }
  const atExit = (x, z) => z > ROOM.z1 - 0.45 && Math.abs(x) < 1.3;
  const nearCounter = (x, z) => Math.abs(x - COUNTER.x) < 2.8 && z > COUNTER.z && z < COUNTER.z + 2.4;
  let doorOpen = 0;
  function update(dt, now, hx, hz) {
    npc.position.y = Math.abs(Math.sin(now / 650)) * 0.025;
    const want = Math.atan2(hx - npc.position.x, hz - npc.position.z);
    let d = want - npc.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    npc.rotation.y += THREE.MathUtils.clamp(d, -1.2, 1.2) * (1 - Math.exp(-dt * 3)) * (Math.abs(want) < 1.4 ? 1 : 0);
    const target = hz > ROOM.z1 - 2.5 && Math.abs(hx) < 2.5 ? 1 : 0;
    doorOpen += (target - doorOpen) * (1 - Math.exp(-dt * 6));
    doors.forEach((m, i) => { m.position.x = (i ? 1 : -1) * (0.68 + doorOpen * 1.25); });
    leds.forEach((l, i) => { l.visible = ((now / 300 + i * 1.7) % 3) > 0.6; });
  }
  return { scene, canMove, clampCam, atExit, nearCounter, spawn, update, floor, picks: [floor], ROOM, heightAt: () => 0 };
}

// ---------- 問資訊組長 ----------
// 資料：data/itdesk.json（整理自資訊與傳播組網站 it.dila.edu.tw）。有填 endpoint 就用 OpenAI 相容 API（例如 H200 的 Qwen），
// 系統提示帶入 kb；沒填就用 faq 關鍵字回答。
let itCfg = null;
const loadIt = (withV) => (itCfg ??= fetch(withV('data/itdesk.json')).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
export async function askItLead(question, history, withV) {
  const c = await loadIt(withV);
  if (c.endpoint) {
    try {
      const sys = `你是法鼓文理學院資訊與傳播組的組長，在 3D 校園的綜合大樓二樓資訊組櫃台，和來訪的小沙彌對話。用繁體中文、親切簡短地回答（四句以內），` +
        `只根據下面的資料回答；資料沒寫的，請對方洽詢資訊與傳播組（分機 ${c.ext || '5221'}，${c.email || 'it@dila.edu.tw'}），不要編造。不要說出任何預設密碼。\n\n資料：\n${(c.faq || []).map((f) => f.a).join('\n')}`;
      const r = await fetch(c.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(c.key ? { Authorization: `Bearer ${c.key}` } : {}) },
        body: JSON.stringify({
          model: c.model, max_tokens: 400, temperature: 0.3, chat_template_kwargs: { enable_thinking: false },
          messages: [{ role: 'system', content: sys }, ...history.slice(-8), { role: 'user', content: question }],
        }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      return (j.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim() || '（沒有回答）';
    } catch (e) {
      return `（連不上伺服器：${e.message}，先用常見問題回答。）\n\n${localIt(c, question)}`;
    }
  }
  return localIt(c, question);
}
function localIt(c, q) {
  const s = q.toLowerCase();
  let best = null, bs = 0;
  for (const f of c.faq || []) {
    const sc = (f.k || []).reduce((n, k) => n + (s.includes(k.toLowerCase()) ? k.length : 0), 0);
    if (sc > bs) { bs = sc; best = f; }
  }
  if (best) return best.a + (best.url ? `\n\n詳細說明：${best.url}` : '');
  return c.fallback || '這題我先記下來。可以問我：帳號密碼、Wi-Fi、VPN、儲存雲、雲端桌面、新生登入、印表機、防毒軟體、視訊會議。';
}
