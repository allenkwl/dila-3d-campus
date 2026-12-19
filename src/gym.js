// ---------- 揚生館：3F 多功能球場（室內籃球場，開放參觀） ----------
// 官網「校園建築樓層資訊」：揚生館 3F 多功能球場。Allen 說明（2026-12-19）：裡面是室內籃球場，開放參觀。
// 室內樣子依 Allen 提供的球場照片（2026-12-19）與大願・校史館〈揚生館體育場內部〉：楓木地板（白、紅、黃線）、
// 二樓一圈橘色欄板看台、兩端籃架從天花板吊下、清水模牆與大梁、右側大門與落地玻璃門有陽光進來、上層高窗。尺寸是示意。
// 球場放在方量體（34×22 公尺、挑高）裡；門開在方量體朝 +v 那面（地面走得到的一側）。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const BLK = { cx: -145.4, cz: -152.8, w: 34, d: 22, ang: 0.7957 };   // 方量體（data/overrides.json 揚生館 rects[1]）
const ca = Math.cos(BLK.ang), sa = Math.sin(BLK.ang);
const at = (u, v) => [BLK.cx + u * ca - v * sa, BLK.cz + u * sa + v * ca];
const ROOM = { x0: -16.5, x1: 16.5, z0: -10.5, z1: 10.5, h: 11 };

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const sh = (m) => { m.castShadow = m.receiveShadow = true; return m; };
const signTex = (title, sub, bg = '#3c3f41') => canvasTex(1024, 220, (c, w, h) => {
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.fillStyle = '#f2efe6'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = 'bold 92px "Noto Sans TC", "PingFang TC", sans-serif'; c.fillText(title, w / 2, h * 0.4);
  c.font = '40px Georgia, serif'; c.fillText(sub, w / 2, h * 0.8);
});

/** 外面：門口（玻璃門＋招牌），走到門口就進球場。 */
export function makeGymEntrance(groundY) {
  const g = new THREE.Group();
  const [dx, dz] = at(0, BLK.d / 2 + 0.9);
  const y = groundY(dx, dz);
  const rot = -BLK.ang;   // 本地 x 沿 u
  const nx = -sa, nz = ca;                          // 朝外（+v）
  const put = (m, u, v, yy) => { const [x, z] = at(u, v); m.position.set(x, yy, z); m.rotation.y = rot; g.add(m); return m; };
  const frame = new THREE.MeshLambertMaterial({ color: '#8d9190' });
  put(new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.9, 0.12), new THREE.MeshLambertMaterial({ color: '#4c5a5f', transparent: true, opacity: 0.85 })), 0, BLK.d / 2 + 0.05, y + 1.45);
  for (const u of [-1.6, 0, 1.6]) put(new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.9, 0.16), frame), u, BLK.d / 2 + 0.08, y + 1.45);
  put(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.16), frame), 0, BLK.d / 2 + 0.08, y + 2.95);
  put(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.56), new THREE.MeshBasicMaterial({ map: signTex('多功能球場', 'Sports Court') })), 0, BLK.d / 2 + 0.17, y + 3.4);
  // 門前一小塊平地（避免坡地把門口埋住或懸空）
  const pad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 2.2), new THREE.MeshLambertMaterial({ color: '#bdb9b0' }));
  put(pad, 0, BLK.d / 2 + 1.1, y - 0.12); pad.receiveShadow = true;
  function heightAt(x, z) {
    const ux = x - BLK.cx, uz = z - BLK.cz, u = ux * ca + uz * sa, v = -ux * sa + uz * ca;
    return Math.abs(u) <= 2.2 && v >= BLK.d / 2 - 0.3 && v <= BLK.d / 2 + 2.2 ? Math.max(y, groundY(x, z)) : null;
  }
  const clear = [at(-2.2, BLK.d / 2 + 0.1), at(2.2, BLK.d / 2 + 0.1), at(2.2, BLK.d / 2 + 4), at(-2.2, BLK.d / 2 + 4)];
  return { id: 'gym', group: g, heightAt, obstacles: [], clear, door: { x: dx, z: dz, nx, nz, y }, setDoorOpen() {}, floorY: y };
}

/** 館內：籃球場。 */
export function createGymRoom(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9ece9');
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight('#f6f9ff', '#8a7a62', 0.7));
  const key = new THREE.DirectionalLight('#ffffff', 0.9);
  key.position.set(-6, 18, 10); key.target.position.set(0, 0, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -20, right: 20, top: 14, bottom: -14, near: 1, far: 50 });
  key.shadow.bias = -0.0008;
  scene.add(key, key.target);
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0, ...o });
  const box = (w, h, d, mat, x, y, z) => { const m = sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)); m.position.set(x, y, z); scene.add(m); return m; };
  const plane = (w, h, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  const W = ROOM.x1 - ROOM.x0, D = ROOM.z1 - ROOM.z0, H = ROOM.h;
  const GY = 4.2, GD = 2.6;   // 二樓看台：樓板高度、深度（橘色欄板圍三面：左、遠端、右）

  // 楓木地板＋球場線（白：籃球；紅：排球／羽球；黃：另一組場地）
  const PX = 40;   // 每公尺像素
  const floorTex = canvasTex(W * PX, D * PX, (c, w, h) => {
    for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? -50 : 0; x < w; x += 100) {
      c.fillStyle = `hsl(${32 + Math.random() * 5}, ${50 + Math.random() * 10}%, ${66 + Math.random() * 8}%)`; c.fillRect(x, y, 99, 7);
    }
    const P = (m) => m * PX, cx = w / 2, cy = h / 2;
    const line = (col, lw, f) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); f(); c.stroke(); };
    // 羽球場（紅線，橫向排兩排）
    for (const ox of [-9, 0, 9]) for (const oy of [-4, 4]) line('#c8302a', 4, () => { c.rect(cx + P(ox - 3.05), cy + P(oy - 3.35), P(6.1), P(6.7)); c.moveTo(cx + P(ox - 3.05), cy + P(oy)); c.lineTo(cx + P(ox + 3.05), cy + P(oy)); });
    // 排球場（黃線，18×9）
    line('#e1b52a', 4, () => { c.rect(cx - P(9), cy - P(4.5), P(18), P(9)); c.moveTo(cx, cy - P(4.5)); c.lineTo(cx, cy + P(4.5)); });
    // 籃球場（白線，28×15）
    line('#f6f3ec', 5, () => {
      c.rect(cx - P(14), cy - P(7.5), P(28), P(15));
      c.moveTo(cx, cy - P(7.5)); c.lineTo(cx, cy + P(7.5));
      c.moveTo(cx + P(1.8), cy); c.arc(cx, cy, P(1.8), 0, Math.PI * 2);
    });
    for (const s of [-1, 1]) line('#f6f3ec', 5, () => {
      const bx = cx + s * P(14 - 1.575), a = Math.asin(6.6 / 6.75);
      c.rect(s < 0 ? cx - P(14) : cx + P(14) - P(5.8), cy - P(2.45), P(5.8), P(4.9));
      c.moveTo(cx + s * P(14 - 5.8) + P(1.8), cy); c.arc(cx + s * P(14 - 5.8), cy, P(1.8), 0, Math.PI * 2);
      c.moveTo(cx + s * P(14), cy - P(6.6)); c.lineTo(cx + s * P(14 - 2.99), cy - P(6.6));
      if (s < 0) c.arc(bx, cy, P(6.75), -a, a); else c.arc(bx, cy, P(6.75), Math.PI + a, Math.PI - a, true);
      c.lineTo(cx + s * P(14), cy + P(6.6));
    });
  });
  const floor = sh(new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.22, metalness: 0.05 })));
  floor.position.set(0, -0.1, 0); scene.add(floor);

  // 清水模牆（有模板螺栓孔）
  const concTex = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#a9a7a0'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '60,60,55'},${Math.random() * 0.06})`; c.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 30, 6 + Math.random() * 30); }
    c.strokeStyle = 'rgba(70,70,65,.25)'; c.lineWidth = 2;
    for (let y = 0; y <= h; y += 128) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    for (let x = 0; x <= w; x += 256) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    c.fillStyle = 'rgba(50,50,48,.55)';
    for (let y = 32; y < h; y += 64) for (let x = 32; x < w; x += 64) { c.beginPath(); c.arc(x, y, 3.5, 0, Math.PI * 2); c.fill(); }
  });
  concTex.wrapS = concTex.wrapT = THREE.RepeatWrapping;
  const concAt = (w, h) => { const t = concTex.clone(); t.repeat.set(w / 4, h / 4); t.needsUpdate = true; return std('#ffffff', { map: t, roughness: 0.9 }); };
  const orange = std('#ef7a1f', { roughness: 0.55 }), dark = std('#4a4642', { roughness: 0.6 }), mull = std('#2f3132', { metalness: 0.4, roughness: 0.4 });
  const sunny = canvasTex(256, 512, (c, w, h) => {   // 門外陽光：亮白偏暖＋一點綠
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fffdf3'); g.addColorStop(0.7, '#f3f7e6'); g.addColorStop(1, '#d9e5c8'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) { c.fillStyle = `hsla(${95 + Math.random() * 30}, 30%, 55%, .35)`; c.beginPath(); c.arc(Math.random() * w, h * 0.55 + Math.random() * h * 0.4, 20 + Math.random() * 40, 0, Math.PI * 2); c.fill(); }
  });
  const sunM = new THREE.MeshBasicMaterial({ map: sunny });
  const skyM = new THREE.MeshBasicMaterial({ color: '#eef4f6' });
  const doorAt = (x, z, face, w = 1.8, hgt = 2.9, bright = true) => {   // 玻璃門（外面亮）
    plane(w, hgt, bright ? sunM : dark, x, hgt / 2, z, face);
    for (const k of [-0.5, 0, 0.5]) box(0.06, hgt, 0.08, mull, x + Math.cos(face) * k * w, hgt / 2, z - Math.sin(face) * k * w);
  };

  // 一樓牆（看台底下）：四面清水模
  box(W, GY, 0.3, concAt(W, GY), 0, GY / 2, ROOM.z0 - 0.15);
  box(W, GY, 0.3, concAt(W, GY), 0, GY / 2, ROOM.z1 + 0.15);
  box(0.3, GY, D, concAt(D, GY), ROOM.x0 - 0.15, GY / 2, 0);
  box(0.3, GY, D, concAt(D, GY), ROOM.x1 + 0.15, GY / 2, 0);
  // 右側（+z）：大門＋一排落地玻璃門，陽光從這裡進來
  for (const x of [-12, -6.5, 6.5, 12]) doorAt(x, ROOM.z1 - 0.02, Math.PI);
  doorAt(0, ROOM.z1 - 0.02, Math.PI, 3.2, 3.0);   // 大門
  plane(0.6, 0.2, new THREE.MeshBasicMaterial({ map: signTex('出口', 'Exit', '#2f6b45') }), 0, 3.3, ROOM.z1 - 0.03, Math.PI);
  // 地上的陽光
  const sunPatch = new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0.35, depthWrite: false });
  for (const [x, w] of [[-12, 1.8], [-6.5, 1.8], [0, 3.2], [6.5, 1.8], [12, 1.8]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 4.5), sunPatch); m.rotation.x = -Math.PI / 2; m.rotation.z = 0.25; m.position.set(x - 0.6, 0.01, ROOM.z1 - 2.4); scene.add(m);
  }
  // 左側（-z）：幾扇門和窗
  for (const x of [-13, 4]) doorAt(x, ROOM.z0 + 0.02, 0, 1.6, 2.6);
  for (const x of [-7, 10]) plane(1.2, 2.4, dark, x, 1.2, ROOM.z0 + 0.02);
  box(0.6, 1.6, 0.2, std('#b0302a'), -10.5, 1.0, ROOM.z0 + 0.1);   // 消防栓箱
  // 遠端（±x）：雙開門＋橘色凹間（上幾階）
  for (const sx of [-1, 1]) {
    const x = sx * (ROOM.x1 - 0.02), f = -sx * Math.PI / 2;
    plane(1.8, 2.6, dark, x, 1.3, -2.5 * sx, f);
    box(0.04, 2.6, 0.04, mull, x - sx * 0.01, 1.3, -2.5 * sx);
    plane(2.6, 3.0, orange, x, 1.5, 2.8 * sx, f);
    plane(2.6, 1.6, new THREE.MeshBasicMaterial({ color: '#ffd27a' }), x - sx * 0.01, 2.3, 2.8 * sx, f);
    for (let k = 0; k < 3; k++) box(0.35, 0.16 * (3 - k), 2.6, std('#c49a6c'), x - sx * (0.2 + k * 0.35), 0.08 * (3 - k), 2.8 * sx);
    plane(1.0, 0.35, new THREE.MeshBasicMaterial({ color: '#2f6b45' }), x, 3.4, -2.5 * sx, f);
  }

  // 二樓看台：樓板＋橘色欄板（三面 ＝ 左、遠端兩邊、右；近處兩端也圍起來）
  const ring = [[ROOM.x0, ROOM.z0, ROOM.x1, ROOM.z0 + GD], [ROOM.x0, ROOM.z1 - GD, ROOM.x1, ROOM.z1], [ROOM.x0, ROOM.z0 + GD, ROOM.x0 + GD, ROOM.z1 - GD], [ROOM.x1 - GD, ROOM.z0 + GD, ROOM.x1, ROOM.z1 - GD]];
  for (const [a, b, c2, d] of ring) box(c2 - a, 0.35, d - b, std('#8f8a82'), (a + c2) / 2, GY + 0.17, (b + d) / 2);
  const PH = 2.0;   // 欄板高
  const vent = std('#2b2b2b');
  const parapet = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), m = box(L, PH, 0.25, orange, (x0 + x1) / 2, GY + 0.35 + PH / 2 - 0.6, (z0 + z1) / 2);
    m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    const rail = box(L, 0.04, 0.04, mull, (x0 + x1) / 2, GY + 0.35 + PH - 0.6 + 0.9, (z0 + z1) / 2); rail.rotation.y = m.rotation.y;
    for (let t = 0.5; t < L; t += 0.5) box(0.02, 0.9, 0.02, mull, x0 + (x1 - x0) * t / L, GY + 0.35 + PH - 0.6 + 0.45, z0 + (z1 - z0) * t / L);
    for (let t = 1.5; t < L; t += 2.2) { const v = box(0.22, 0.22, 0.27, vent, x0 + (x1 - x0) * t / L, GY - 0.35, z0 + (z1 - z0) * t / L); v.rotation.y = m.rotation.y; }
  };
  const ix0 = ROOM.x0 + GD, ix1 = ROOM.x1 - GD, iz0 = ROOM.z0 + GD, iz1 = ROOM.z1 - GD;
  parapet(ix0, iz0, ix1, iz0); parapet(ix0, iz1, ix1, iz1); parapet(ix0, iz0, ix0, iz1); parapet(ix1, iz0, ix1, iz1);
  // 看台底下天花
  for (const [a, b, c2, d] of ring) box(c2 - a, 0.05, d - b, std('#d6d3cc'), (a + c2) / 2, GY - 0.03, (b + d) / 2);

  // 上層：清水模牆＋高窗（右側一整排、左側幾扇）、清水模大梁天花
  const upH = H - GY - 0.35;
  for (const sz of [-1, 1]) box(W, upH, 0.3, concAt(W, upH), 0, GY + 0.35 + upH / 2, sz * (ROOM.z1 + 0.15));
  for (const sx of [-1, 1]) box(0.3, upH, D, concAt(D, upH), sx * (ROOM.x1 + 0.15), GY + 0.35 + upH / 2, 0);
  for (let x = ROOM.x0 + 1.5; x < ROOM.x1 - 1; x += 3.2) {
    plane(2.6, 3.6, skyM, x, GY + 3.3, ROOM.z1 - 0.01, Math.PI);
    box(0.06, 3.6, 0.08, mull, x, GY + 3.3, ROOM.z1 - 0.04); box(2.6, 0.06, 0.08, mull, x, GY + 2.6, ROOM.z1 - 0.04);
  }
  for (const x of [-13, -9.8]) { plane(2.6, 3.6, skyM, x, GY + 3.3, ROOM.z0 + 0.01); box(0.06, 3.6, 0.08, mull, x, GY + 3.3, ROOM.z0 + 0.04); }
  for (let x = ROOM.x0 + 5.5; x < ROOM.x1; x += 5.5) for (const sz of [-1, 1]) box(1.0, upH, 0.6, concAt(1, upH), x, GY + 0.35 + upH / 2, sz * (ROOM.z1 - 0.2));
  box(W, 0.3, D, concAt(W, D), 0, H + 0.15, 0);
  for (let x = ROOM.x0 + 5.5; x < ROOM.x1; x += 5.5) box(0.6, 1.1, D, concAt(D, 1.1), x, H - 0.55, 0);   // 大梁
  for (const z of [-5, 0, 5]) box(W, 0.5, 0.35, concAt(W, 0.5), 0, H - 0.25, z);                         // 次梁
  for (let x = -13.75; x <= 13.75; x += 5.5) for (const z of [-7.5, 7.5]) box(0.5, 0.25, 0.35, std('#1f1f1f'), x, H - 1.2, z);   // 投光燈
  const fill = new THREE.PointLight('#fff4e0', 25, 40, 1.5); fill.position.set(0, H - 2, 6); scene.add(fill);

  // 兩端籃架：從天花板吊下來（鋼架＋透明籃板＋紅框）
  const solids = [];
  const white = std('#f4f4f1'), red = std('#d0322a', { metalness: 0.3, roughness: 0.4 }), steel = std('#585e62', { metalness: 0.6, roughness: 0.4 });
  for (const s of [-1, 1]) {
    const bx = s * 12.8;   // 籃板面（底線往內 1.2 公尺）
    for (const dz of [-0.35, 0.35]) box(0.08, H - 4.25, 0.08, steel, bx + s * 0.3, (H + 4.25) / 2, dz);
    box(0.5, 0.12, 0.9, steel, bx + s * 0.3, 4.25, 0);
    const board = box(0.04, 1.05, 1.8, new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, roughness: 0.05 }), bx, 3.6, 0);
    board.castShadow = false;
    for (const [w, h2, y, z] of [[0.05, 0.05, 4.12, 0], [0.05, 0.05, 3.08, 0]]) box(w, h2, 1.8, red, bx - s * 0.01, y, z);
    for (const z of [-0.9, 0.9]) box(0.05, 1.05, 0.05, red, bx - s * 0.01, 3.6, z);
    for (const z of [-0.29, 0.29]) box(0.05, 0.45, 0.04, red, bx - s * 0.03, 3.3, z);
    box(0.05, 0.04, 0.59, red, bx - s * 0.03, 3.5, 0); box(0.05, 0.04, 0.59, red, bx - s * 0.03, 3.08, 0);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.02, 8, 24), red);
    hoop.rotation.x = Math.PI / 2; hoop.position.set(s * (14 - 1.575), 3.05, 0); scene.add(hoop);
    const net = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.15, 0.4, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#ffffff', wireframe: true }));
    net.position.set(s * (14 - 1.575), 2.83, 0); scene.add(net);
  }
  // 球車
  box(1.0, 0.8, 0.6, steel, -14.5, 0.4, -8.8);
  const ballM = new THREE.MeshStandardMaterial({ color: '#d6672a', roughness: 0.6 });
  for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), ballM); b.position.set(-14.85 + (i % 3) * 0.3, 0.92, -8.95 + Math.floor(i / 3) * 0.3); b.castShadow = true; scene.add(b); }
  solids.push([-15.1, -9.2, -13.9, -8.4]);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), ballM);
  ball.position.set(-3, 0.12, 2); ball.castShadow = true; scene.add(ball);
  for (const sx of [-1, 1]) solids.push([sx * (ROOM.x1 - 1.2) - 1.3, 2.8 * sx - 1.3, sx * (ROOM.x1 - 1.2) + 1.3, 2.8 * sx + 1.3]);   // 凹間台階

  const R = 0.3;
  function canMove(x0, z0, x, z) {
    for (const [a, b, c, d] of solids) if (x > a - R && x < c + R && z > b - R && z < d + R) return false;
    return x > ROOM.x0 + R && x < ROOM.x1 - R && z > ROOM.z0 + R && z < ROOM.z1 + 0.5;
  }
  function clampCam(v) {
    v.x = THREE.MathUtils.clamp(v.x, ROOM.x0 + 0.5, ROOM.x1 - 0.5);
    v.z = THREE.MathUtils.clamp(v.z, ROOM.z0 + 0.5, ROOM.z1 - 0.5);
    v.y = THREE.MathUtils.clamp(v.y, 0.4, ROOM.h - 0.4);
  }
  const atExit = (x, z) => z > ROOM.z1 - 0.3 && Math.abs(x) < 1.5;
  // 球會在地上慢慢滾一下
  let bv = 0;
  function update(dt, now, hx, hz) {
    const d = Math.hypot(hx - ball.position.x, hz - ball.position.z);
    if (d < 0.5 && bv < 0.5) { bv = 3; ball.userData.dir = Math.atan2(ball.position.x - hx, ball.position.z - hz); }
    if (bv > 0.01) {
      const nx = ball.position.x + Math.sin(ball.userData.dir) * bv * dt, nz = ball.position.z + Math.cos(ball.userData.dir) * bv * dt;
      if (nx > ROOM.x0 + 0.3 && nx < ROOM.x1 - 0.3 && nz > ROOM.z0 + 0.3 && nz < ROOM.z1 - 0.3) { ball.position.x = nx; ball.position.z = nz; ball.rotation.x += bv * dt / 0.12; } else bv = 0;
      bv *= Math.exp(-dt * 1.2);
    }
  }
  return { scene, canMove, clampCam, atExit, nearCounter: () => false, spawn: { x: 0, z: 8.8, yaw: 0 }, update, floor, picks: [floor], heightAt: () => 0 };
}
