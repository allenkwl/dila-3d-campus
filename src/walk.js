// ---------- 散步模式 ----------
// 第三人稱：鏡頭跟在人物後面。電腦用 WASD／方向鍵走、Shift 跑、空白鍵跳；手機用左下搖桿；點地面會自己找路走過去。
// 碰撞用 1 公尺格網：建物、水體、溪流、樹幹、特殊造型（塔、鐘亭柱、大石、雀榕、隧道土丘）不能穿過；
// 大願橋橋面與圓通海印隧道內另有高度。進入時只在人物附近換上細緻的樹、收緊陰影範圍、地面加細紋。
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const CELL = 1;
const WALK = 4.5, RUN = 9;              // 公尺／秒（12-14 依 Allen：平常就用跑步速度，Shift 再更快）
const FREE = 0, WATER = 1, OBST = 2, DECK = 3, TUNNEL = 4, BLD = 10;
const NEAR_R = 80, NEAR_MAX = 380;      // 換成細緻樹的半徑與上限
const LABEL_RANGE = 260;

export function createWalk(ctx) {
  const { scene, camera, controls, canvas, G, groundY, data, buildings, places, openModal, modal, sun } = ctx;
  const LE = ctx.libraryEntrance;
  // 可以走進去的室內：圖書館、綜合大樓二樓資訊組。每個入口提供 heightAt／obstacles／door／setDoorOpen，室內場景與櫃台問答另外設定
  const ENTS = [LE, ctx.generalEntrance, ...(ctx.generalEntrance?.extra || []), ctx.gymEntrance].filter(Boolean);
  const SITES = {
    library: { make: (r) => ctx.libMod.createLibraryRoom(r), tip: '圖書館・走到左邊服務台可以問賴伯瑞・往回走出大門回到戶外',
      face: '📚', name: '賴伯瑞', role: '圖書館・服務台', btn: '服務台・賴伯瑞', placeholder: '想問什麼？例如：心經影壁是什麼？',
      greet: () => `${AVATAR_LABEL[novice].replace(/^\S+\s/, '')}你好！我是館員賴伯瑞，有什麼想問圖書館的嗎？`,
      ask: (q, h) => ctx.libMod.askLibrarian(q, h, ctx.withV), chatling: true },
    general: { make: (r) => ctx.genMod.createInfoRoom(r), tip: '綜合大樓 2F 資訊與傳播組・走到正前方櫃台可以問資訊組長・往回走出門回到柱廊',
      face: '💻', name: '資訊組長', role: '綜合大樓 2F・資訊與傳播組', btn: '資訊組長', placeholder: '想問什麼？例如：Wi-Fi 怎麼連？忘記密碼怎麼辦？',
      greet: () => `${AVATAR_LABEL[novice].replace(/^\S+\s/, '')}你好！我是資訊與傳播組組長。帳號密碼、Wi-Fi、VPN、儲存雲、印表機，有問題都可以問我。`,
      ask: (q, h) => ctx.genMod.askItLead(q, h, ctx.withV) },
    gym: { make: (r) => ctx.gymMod.createGymRoom(r), tip: '揚生館 3F 多功能球場（開放參觀）・碰一下地上的籃球會滾・往回走出大門回到戶外',
      face: '🏀', name: '揚生館', role: '3F 多功能球場', btn: '球場', placeholder: '', greet: () => '', ask: async () => '' },
    hrstairs: { make: (r) => ctx.genMod.createHrStairs(r), tip: '綜合大樓樓梯間・上樓到 4F，右手邊是人事室・走到服務台可以問人事問題・回到 2F 走出門回柱廊',
      face: '🗂️', name: '人事室', role: '綜合大樓 4F・人事室', btn: '人事室', placeholder: '想問什麼？例如：請假表單在哪？健檢怎麼預約？',
      greet: () => `${AVATAR_LABEL[novice].replace(/^\S+\s/, '')}你好！這裡是人事室。差勤、勞健保、福利、表單、心理諮商補助，都可以問我。`,
      ask: (q, h) => ctx.genMod.askHr(q, h, ctx.withV) },
  };
  const entAt = (x, z) => { for (const E of ENTS) { const y = E.heightAt(x, z); if (y != null) return y; } return null; };
  const X0 = G.x0, Z0 = G.z0, NX = Math.floor(((G.nx - 1) * G.step) / CELL), NZ = Math.floor(((G.nz - 1) * G.step) / CELL);
  const grid = new Uint8Array(NX * NZ);
  const paved = new Uint8Array(NX * NZ);   // 道路、步道（不長草）
  const lift = new Uint8Array(NX * NZ);    // 1 道路、2 步道：色帶比地面高，人要站在上面
  const tops = [];
  const cx = (x) => Math.floor((x - X0) / CELL), cz = (z) => Math.floor((z - Z0) / CELL);
  const idx = (x, z) => { const c = cx(x), r = cz(z); return c < 0 || r < 0 || c >= NX || r >= NZ ? -1 : c + r * NX; };
  const center = (k) => [X0 + (k % NX + 0.5) * CELL, Z0 + (Math.floor(k / NX) + 0.5) * CELL];

  // ---------- 格網 ----------
  function fillPoly(poly, code, onlyIf = null) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let r = Math.max(0, cz(z0)); r <= Math.min(NZ - 1, cz(z1)); r++) {
      const z = Z0 + (r + 0.5) * CELL;
      for (let c = Math.max(0, cx(x0)); c <= Math.min(NX - 1, cx(x1)); c++) {
        const x = X0 + (c + 0.5) * CELL;
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const [xi, zi] = poly[i], [xj, zj] = poly[j];
          if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
        }
        const k = c + r * NX;
        if (inside && (!onlyIf || onlyIf(grid[k]))) grid[k] = code;
      }
    }
  }
  function fillDisc(x, z, rad, code, onlyIf = null) {
    for (let r = cz(z - rad); r <= cz(z + rad); r++) for (let c = cx(x - rad); c <= cx(x + rad); c++) {
      if (c < 0 || r < 0 || c >= NX || r >= NZ) continue;
      const px = X0 + (c + 0.5) * CELL, pz = Z0 + (r + 0.5) * CELL;
      const k = c + r * NX;
      if (Math.hypot(px - x, pz - z) <= rad + 0.35 && (!onlyIf || onlyIf(grid[k]))) grid[k] = code;
    }
  }
  function fillRibbon(pts, w, code, onlyIf = null) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1], L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(L / 0.7));
      for (let s = 0; s <= n; s++) fillDisc(x1 + ((x2 - x1) * s) / n, z1 + ((z2 - z1) * s) / n, w / 2, code, onlyIf);
    }
  }
  // 四角點 u（沿 a→b）、v（橫向）在矩形內就填
  function fillRect(a, b, vHalf, code, uFrom = 0, uTo = null, onlyIf = null) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, vx = -uz, vz = ux;
    const u1 = uTo ?? L;
    const corner = (u, v) => [a[0] + ux * u + vx * v, a[1] + uz * u + vz * v];
    const poly = [corner(uFrom, -vHalf), corner(u1, -vHalf), corner(u1, vHalf), corner(uFrom, vHalf)];
    fillPoly(poly, code, onlyIf);
  }

  // 大願橋：重算橋面中心線與寬度（同 app.js makeBridge）
  const bridge = (data.extras || []).find((x) => x.type === 'bridge');
  const deck = [];
  if (bridge) {
    const P = bridge.path, y0 = P[0][1] + 0.6, y1 = P[P.length - 1][1] + 0.6;
    const curve = new THREE.CatmullRomCurve3(P.map(([px, , pz]) => new THREE.Vector3(px, 0, pz)));
    for (let i = 0; i <= 80; i++) {
      const t = i / 80, c = curve.getPointAt(t);
      deck.push({ x: c.x, z: c.z, t, y: y0 + (y1 - y0) * t + bridge.arch * Math.sin(Math.PI * t), w: (bridge.wEnd + (bridge.wMid - bridge.wEnd) * Math.sin(Math.PI * t)) / 2 });
    }
  }
  const tunnel = (data.extras || []).find((x) => x.type === 'tunnel');

  function buildGrid() {
    for (const st of data.streams || []) fillRibbon(st.pts, st.w + 0.4, WATER);
    for (const poly of data.waters || []) fillPoly(poly, WATER);
    // 道路、步道上的溪流是涵洞，清掉
    for (const r of data.roads || []) fillRibbon(r.pts, r.w, FREE);
    for (const t of (data.extras || []).filter((x) => x.type === 'trail')) fillRibbon(t.path.map(([x, , z]) => [x, z]), t.w, FREE);
    const before = grid.slice();
    grid.fill(1);
    for (const r of data.roads || []) fillRibbon(r.pts, r.w + 1, 0);
    for (const t of (data.extras || []).filter((x) => x.type === 'trail')) fillRibbon(t.path.map(([x, , z]) => [x, z]), t.w + 0.6, 0);
    for (let i = 0; i < grid.length; i++) paved[i] = grid[i] === 0 ? 1 : 0;
    grid.fill(0);
    for (const r of data.roads || []) fillRibbon(r.pts, r.w - 0.6, 1);
    for (const t of (data.extras || []).filter((x) => x.type === 'trail')) fillRibbon(t.path.map(([x, , z]) => [x, z]), t.w - 0.5, 2);
    lift.set(grid);
    grid.set(before);
    buildings.forEach((b, i) => {
      if (b.hidden) return;
      tops[i] = Math.max(b.peak ?? b.top, b.top);
      if (b.overhead) return;   // 底下是穿堂（如綜合大樓二樓），走路不擋
      fillPoly(b.poly, BLD + i);
      for (const r of b.blocks || []) {
        const ca = Math.cos(r.ang), sa = Math.sin(r.ang), hw = r.w / 2, hd = r.d / 2;
        const at = (u, v) => [r.cx + u * ca - v * sa, r.cz + u * sa + v * ca];
        fillPoly([at(-hw, -hd), at(hw, -hd), at(hw, hd), at(-hw, hd)], BLD + i);
      }
    });
    for (const x of data.extras || []) {
      if (x.type === 'tower') fillDisc(x.x, x.z, x.r, OBST);
      else if (x.type === 'boulder') fillDisc(x.x, x.z, Math.max(x.w, x.d) * 0.42, OBST);
      else if (x.type === 'banyans') for (const [px, , pz, s] of x.pts) fillDisc(px, pz, 1.2 * s, OBST);
      else if (x.type === 'pavilion') {
        const th = -(x.ang || 0), c = Math.cos(th), s = Math.sin(th);
        {   // 台基（欄杆圍起來）整塊擋住
          const PW = x.w + 7, PD = x.d + 7, at = (lx, lz) => [x.x + lx * c + lz * s, x.z - lx * s + lz * c];
          fillPoly([at(-PW / 2, -PD / 2), at(PW / 2, -PD / 2), at(PW / 2, PD / 2), at(-PW / 2, PD / 2)], OBST);
        }
        for (const sx of [-1, -1 / 3, 1 / 3, 1]) for (const sz of [-1, -1 / 3, 1 / 3, 1]) {
          if (Math.abs(sx) !== 1 && Math.abs(sz) !== 1) continue;
          const lx = sx * (x.w / 2 - 0.5), lz = sz * (x.d / 2 - 0.5);
          fillDisc(x.x + lx * c + lz * s, x.z - lx * s + lz * c, 0.4, OBST);
        }
      }
    }
    for (const E of ENTS) if (E.clear) fillPoly(E.clear, FREE);   // 門口通道（建物輪廓比外牆大時，讓出走到門口的路）
    for (const E of ENTS) for (const [x, z, r] of E.obstacles || []) fillDisc(x, z, r, OBST);   // 圖資館雨庇柱、綜合大樓柱廊柱
    if (tunnel) {
      const [a, b] = tunnel.path, A = [a[0], a[2]], B = [b[0], b[2]];
      fillRect(A, B, tunnel.W / 2, OBST);
      fillRect(A, B, tunnel.r - 0.6, TUNNEL, -3, Math.hypot(B[0] - A[0], B[1] - A[1]) + 3);
    }
    if (deck.length) {
      // 橋面；中段兩側是實牆（不能從橋上跳下去）
      for (const d of deck) {
        fillDisc(d.x, d.z, d.w - 0.2, DECK);
      }
      for (let i = 0; i < deck.length - 1; i++) {
        const d = deck[i], e = deck[i + 1];
        if (d.t < 0.12 || d.t > 0.88) continue;
        const L = Math.hypot(e.x - d.x, e.z - d.z) || 1, nx = -(e.z - d.z) / L, nz = (e.x - d.x) / L;
        for (const sgn of [-1, 1]) fillDisc(d.x + nx * sgn * (d.w + 0.6), d.z + nz * sgn * (d.w + 0.6), 0.5, OBST, (g) => g !== DECK);
      }
    }
    // 樹幹（不壓在道路、步道上）
    for (const t of data.trees || []) {
      const k = idx(t[0], t[2]);
      if (k >= 0 && grid[k] === FREE) grid[k] = OBST;
    }
  }

  const walkable = (code) => code === FREE || code === DECK || code === TUNNEL;
  function walkY(x, z) {
    const k = idx(x, z), code = k >= 0 ? grid[k] : FREE;
    if (code === DECK && deck.length) {
      let best = null, bd = Infinity;
      for (const d of deck) { const dd = (d.x - x) ** 2 + (d.z - z) ** 2; if (dd < bd) { bd = dd; best = d; } }
      return Math.max(best.y + 0.1, groundY(x, z));
    }
    if (code === TUNNEL && tunnel) {
      const [a, b] = tunnel.path, dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz;
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / L2));
      return a[1] + (b[1] - a[1]) * t + 0.3;
    }
    const ey = entAt(x, z);   // 圖資館門前平台、石階；綜合大樓柱廊、大樓梯
    if (ey != null) return Math.max(ey, groundY(x, z));
    const l = k >= 0 ? lift[k] : 0;
    return groundY(x, z) + (l === 2 ? 0.4 : l === 1 && ctx.roadsVisible() ? 0.35 : 0);
  }
  const special = (x, z) => { const k = idx(x, z); return k >= 0 && (grid[k] === DECK || grid[k] === TUNNEL); };
  function canStand(x, z) {
    const k = idx(x, z);
    return k >= 0 && walkable(grid[k]);
  }
  // 人物半徑 0.3 公尺：中心與四邊都要能站
  // feet：跳在半空中時腳底的高度；落點不比腳底高，就能跨上平台邊、陡坡、矮牆（建物、水面仍然不行）
  function canMove(x0, z0, x1, z1, feet) {
    for (const [ox, oz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) if (!canStand(x1 + ox, z1 + oz)) return false;
    if (feet != null && walkY(x1, z1) <= feet + 0.15) return true;
    // 圖資館門前平台、石階、水泥路：只能從階梯或路面上下，不能從邊緣一步跨上去
    if (entAt(x0, z0) != null || entAt(x1, z1) != null) return Math.abs(walkY(x1, z1) - walkY(x0, z0)) < 0.6;
    if (special(x0, z0) || special(x1, z1)) {
      if (x0 === x1 && z0 === z1) return true;
      return Math.abs(walkY(x1, z1) - walkY(x0, z0)) < 1.2;   // 只能從橋頭／隧道口進出，不會從橋下一步跳上橋面
    }
    const d = Math.hypot(x1 - x0, z1 - z0);
    return d < 1e-6 || Math.abs(groundY(x1, z1) - groundY(x0, z0)) / d < 1.15;   // 太陡（約 49°）的坡上不去
  }
  function lineFree(x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 0.5);
    let px = x0, pz = z0;
    for (let i = 1; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
      if (!canMove(px, pz, x, z)) return false;
      px = x; pz = z;
    }
    return true;
  }
  function nearestFree(x, z, maxR = 40) {
    if (canMove(x, z, x, z)) return [x, z];
    for (let r = 1; r <= maxR; r += 1) {
      for (let a = 0; a < 24; a++) {
        const px = x + Math.cos((a / 24) * Math.PI * 2) * r, pz = z + Math.sin((a / 24) * Math.PI * 2) * r;
        if (canMove(px, pz, px, pz)) return [px, pz];
      }
    }
    return null;
  }

  // ---------- 找路（A*，8 方向，展開上限 30 萬格） ----------
  function findPath(sx, sz, gx, gz) {
    const start = idx(sx, sz), goal = idx(gx, gz);
    if (start < 0 || goal < 0) return null;
    const gc = goal % NX, gr = Math.floor(goal / NX);
    const h = (k) => { const dx = Math.abs(k % NX - gc), dz = Math.abs(Math.floor(k / NX) - gr); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const gS = new Map([[start, 0]]), from = new Map(), closed = new Set();
    const heap = [[h(start), start]];
    const push = (it) => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
      return top;
    };
    let best = start, bestH = h(start), n = 0;
    const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (heap.length && n++ < 300000) {
      const [, k] = pop();
      if (closed.has(k)) continue;
      closed.add(k);
      if (k === goal) { best = k; break; }
      const hk = h(k);
      if (hk < bestH) { bestH = hk; best = k; }
      const c = k % NX, r = Math.floor(k / NX), [x, z] = center(k);
      for (const [dc, dr, cost] of N8) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= NX || nr >= NZ) continue;
        const nk = nc + nr * NX;
        if (closed.has(nk) || !walkable(grid[nk])) continue;
        const [nx2, nz2] = center(nk);
        if (!canMove(x, z, nx2, nz2)) continue;
        const g = gS.get(k) + cost;
        if (g < (gS.get(nk) ?? Infinity)) { gS.set(nk, g); from.set(nk, k); push([g + h(nk), nk]); }
      }
    }
    const cells = [];
    for (let k = best; k !== undefined && k !== start; k = from.get(k)) cells.push(k);
    cells.reverse();
    if (!cells.length) return null;
    const pts = cells.map(center);
    if (best === goal) pts[pts.length - 1] = [gx, gz];
    // 拉直：能直線走到的點就跳過中間點
    const out = [];
    let px = sx, pz = sz, i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 60);
      while (j > i && !lineFree(px, pz, pts[j][0], pts[j][1])) j--;
      out.push(pts[j]);
      [px, pz] = pts[j];
      i = j + 1;
    }
    return out;
  }

  // ---------- 人物 ----------
  // 人偶：大願興學小沙彌（2007 年「5475 大願興學」結緣撲滿的造型，見大願·校史館 5475 專案）
  //   智慧小沙彌：雙手捧書誦讀、嘴巴圓圓張開；慈悲小沙彌：雙手合掌、閉眼微笑。兩款可切換。
  //   Q 版小孩比例（約 1.1 公尺、頭大），光頭圓臉、灰色海青寬袖、下襬成鐘形只露出鞋尖。
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const SKIN = '#f4cdb0';
  const skin = lam(SKIN), robe = lam('#7d8483'), robeDark = lam('#676d6c'), inner = lam('#eeece6'), shoe = lam('#4b4743');
  const hero = new THREE.Group();
  const part = (geo, mat, x, y, z, parent = hero) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };

  // 臉：畫在等距圓柱展開的貼圖上（球的正前方＝貼圖 u 0.25），光頭本來就是球，正面側面都不變形
  function faceTexture(kind) {
    const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = SKIN; g.fillRect(0, 0, W, H);
    const cx = W * 0.25, ey = H * 0.55, gap = 70;   // 眼睛在赤道略下
    // 腮紅
    for (const sx of [-1, 1]) {
      const gr = g.createRadialGradient(cx + sx * 92, ey + 58, 4, cx + sx * 92, ey + 58, 46);
      gr.addColorStop(0, 'rgba(240,140,130,0.55)'); gr.addColorStop(1, 'rgba(240,140,130,0)');
      g.fillStyle = gr; g.fillRect(cx + sx * 92 - 50, ey + 8, 100, 100);
    }
    g.strokeStyle = '#4a3a33'; g.lineCap = 'round';
    // 淡淡的眉毛
    g.lineWidth = 4; g.globalAlpha = 0.55;
    for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(cx + sx * (gap - 26), ey - 40); g.quadraticCurveTo(cx + sx * gap, ey - 50, cx + sx * (gap + 26), ey - 42); g.stroke(); }
    g.globalAlpha = 1;
    if (kind === 'wisdom') {
      // 半閉的眼（下垂眼瞼＋一點眼珠），嘴巴圓圓在誦讀
      for (const sx of [-1, 1]) {
        g.fillStyle = '#3b2c26';
        g.beginPath(); g.ellipse(cx + sx * gap, ey + 4, 19, 10, 0, 0, Math.PI); g.fill();
        g.lineWidth = 7; g.beginPath(); g.moveTo(cx + sx * gap - 30, ey + 3); g.quadraticCurveTo(cx + sx * gap, ey - 7, cx + sx * gap + 30, ey + 3); g.stroke();
      }
      g.fillStyle = '#b5524d'; g.beginPath(); g.ellipse(cx, ey + 82, 22, 27, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#7d2f2d'; g.beginPath(); g.ellipse(cx, ey + 86, 13, 17, 0, 0, Math.PI * 2); g.fill();
    } else {
      // 閉眼（彎彎的線）、微笑
      g.lineWidth = 7;
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(cx + sx * gap - 28, ey); g.quadraticCurveTo(cx + sx * gap, ey + 17, cx + sx * gap + 28, ey); g.stroke(); }
      g.strokeStyle = '#a3524b'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(cx - 16, ey + 76); g.quadraticCurveTo(cx, ey + 88, cx + 16, ey + 76); g.stroke();
    }
    // 小鼻子
    g.strokeStyle = 'rgba(160,100,80,0.6)'; g.lineWidth = 3;
    g.beginPath(); g.arc(cx, ey + 40, 7, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshLambertMaterial({ map: t });
  }

  function makeNovice(kind) {
    const n = new THREE.Group();
    // 袍子：鐘形下襬（旋轉體），肩窄、下襬寬
    const prof = [[0.0, 0.05], [0.27, 0.05], [0.29, 0.1], [0.27, 0.22], [0.23, 0.38], [0.2, 0.5], [0.17, 0.58], [0.1, 0.63], [0.0, 0.64]].map(([r, y]) => new THREE.Vector2(r, y));
    const body = part(new THREE.LatheGeometry(prof, 32), robe, 0, 0, 0, n);
    body.scale.z = 0.88;
    // 交領：白色內領＋深一點的外領（左襟壓右襟）
    part(new THREE.TorusGeometry(0.1, 0.022, 6, 20, Math.PI), inner, 0, 0.6, 0.02, n).rotation.set(Math.PI / 2 - 0.25, 0, Math.PI);
    const lap = part(new THREE.BoxGeometry(0.04, 0.3, 0.02), robeDark, 0.03, 0.46, 0.175, n);
    lap.rotation.set(-0.35, 0, -0.45);
    // 鞋尖：走路時前後動
    const feet = [-1, 1].map((sx) => {
      const f = new THREE.Group(); f.position.set(sx * 0.08, 0.04, 0.12); n.add(f);
      part(new THREE.SphereGeometry(0.055, 10, 8), shoe, 0, 0, 0.05, f).scale.set(1, 0.55, 1.5);
      return f;
    });
    // 頭：大大的圓光頭、兩側小耳朵
    const head = new THREE.Group(); head.position.set(0, 0.86, 0.01); n.add(head);
    part(new THREE.SphereGeometry(0.24, 40, 28), faceTexture(kind), 0, 0, 0, head).scale.set(1.04, 0.97, 0.98);
    for (const sx of [-1, 1]) part(new THREE.SphereGeometry(0.05, 10, 8), skin, sx * 0.245, -0.02, 0.0, head).scale.set(0.5, 1, 0.8);
    part(new THREE.CylinderGeometry(0.07, 0.08, 0.06, 12), skin, 0, 0.635, 0, n);   // 脖子
    // 寬袖手臂：從肩膀往前收到胸前
    const sleeve = (sx, toX, toY, toZ) => {
      const from = new THREE.Vector3(sx * 0.17, 0.56, 0.0), to = new THREE.Vector3(toX, toY, toZ);
      const len = from.distanceTo(to), m = part(new THREE.CylinderGeometry(0.055, 0.085, len, 12), robe, 0, 0, 0, n);
      m.position.copy(from).lerp(to, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize());
      return to;
    };
    const props = new THREE.Group(); n.add(props);   // 手與手上的東西（走路時微微上下）
    if (kind === 'wisdom') {
      // 雙手捧著打開的書，舉在胸前
      sleeve(-1, -0.1, 0.47, 0.21); sleeve(1, 0.1, 0.47, 0.21);
      for (const sx of [-1, 1]) part(new THREE.SphereGeometry(0.045, 10, 8), skin, sx * 0.09, 0.46, 0.26, props).scale.set(1, 0.8, 1.2);
      const book = new THREE.Group(); book.position.set(0, 0.53, 0.29); book.rotation.x = -1.0; props.add(book);
      const cover = lam('#9b6b3f'), page = lam('#f5eedc');
      for (const sx of [-1, 1]) {
        const half = new THREE.Group(); half.rotation.y = sx * 0.32; book.add(half);
        part(new THREE.BoxGeometry(0.13, 0.008, 0.17), cover, sx * 0.065, -0.006, 0, half);
        part(new THREE.BoxGeometry(0.12, 0.016, 0.16), page, sx * 0.062, 0.006, 0, half);
      }
    } else {
      // 雙手合掌在胸前，指尖朝上
      sleeve(-1, -0.035, 0.44, 0.2); sleeve(1, 0.035, 0.44, 0.2);
      for (const sx of [-1, 1]) {   // 手掌：扁圓、指尖收攏
        const palm = part(new THREE.CapsuleGeometry(0.032, 0.06, 4, 10), skin, sx * 0.017, 0.51, 0.235, props);
        palm.scale.set(0.55, 1, 1.15); palm.rotation.set(-0.15, 0, -sx * 0.06);
      }
    }
    n.userData = { feet, body, props, head };
    hero.add(n);
    return n;
  }
  // 校長人偶的簡易版（3D 模型載好前先用；陳定銘校長，校長已同意用頭像）：西裝、白襯衫、藍色斜紋領帶；臉是官網照片轉成的卡通貼圖，正面投影在蛋形頭上
  function makePrincipal() {
    const P = new THREE.Group();
    const part = (geo, mat, x, y, z, parent = P) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    const skinP = lam('#eba67c'), hair = lam('#1f1d1c'), suit = lam('#3a3e46'), pants = lam('#33363d'), shoe = lam('#1c1a19'), white = lam('#f2f1ee');
    const tie = (() => {   // 藍底白色斜紋領帶
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const g = cv.getContext('2d');
      g.fillStyle = '#2b4a86'; g.fillRect(0, 0, 64, 64);
      g.strokeStyle = '#c9d3e6'; g.lineWidth = 4;
      for (let k = -64; k < 128; k += 16) { g.beginPath(); g.moveTo(k, 64); g.lineTo(k + 64, 0); g.stroke(); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 4);
      return new THREE.MeshLambertMaterial({ map: t });
    })();
    const limb = (x, y, len, r, mat, footMat) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      part(new THREE.CapsuleGeometry(r, len - 2 * r, 4, 8), mat, 0, -len / 2, 0, pivot);
      if (footMat) part(new THREE.BoxGeometry(0.11, 0.07, 0.26), footMat, 0, -len + 0.01, 0.05, pivot);
      P.add(pivot);
      return pivot;
    };
    const legL = limb(-0.1, 0.86, 0.84, 0.078, pants, shoe), legR = limb(0.1, 0.86, 0.84, 0.078, pants, shoe);
    part(new THREE.CapsuleGeometry(0.18, 0.36, 4, 12), suit, 0, 1.16, 0).scale.set(1, 1, 0.74);
    part(new THREE.BoxGeometry(0.1, 0.2, 0.02), white, 0, 1.36, 0.125).rotation.x = -0.12;     // 襯衫領口
    part(new THREE.BoxGeometry(0.045, 0.26, 0.02), tie, 0, 1.25, 0.14).rotation.x = -0.08;        // 領帶
    part(new THREE.BoxGeometry(0.06, 0.04, 0.025), tie, 0, 1.39, 0.137);                           // 領結
    const armL = limb(-0.26, 1.43, 0.62, 0.06, suit), armR = limb(0.26, 1.43, 0.62, 0.06, suit);
    for (const a of [armL, armR]) { part(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 8), white, 0, -0.6, 0, a); part(new THREE.SphereGeometry(0.05, 8, 6), skinP, 0, -0.65, 0, a); }
    part(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 8), skinP, 0, 1.52, 0);
    // 頭：蛋形（前後扁、下巴收）。卡通頭像用「正面投影」貼上：從正前方投過去，正面看比例和原圖一樣；
    // 圖的背景已去掉，透出底下的頭（頭頂、後腦是頭髮色，其他是膚色），側面自然接上。
    const RX = 0.125, RY = 0.157, RZ = 0.135;
    const IMG = { cx: 255, cy: 216, hw: 170, hh: 208.5, size: 512 };   // 圖上頭部中心與半寬、半高（像素，含耳朵、頭頂到下巴）
    const hairC = new THREE.Color('#2c2724'), skinC = new THREE.Color('#eba67c'), tmpHC = new THREE.Color();
    function eggGeo(k) {
      const g = new THREE.SphereGeometry(1, 48, 36), p = g.attributes.position;
      const col = new Float32Array(p.count * 4), uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const jaw = y < 0 ? 1 - 0.3 * y * y : 1;
        x *= RX * jaw * k; y *= RY * k; z *= RZ * (y < 0 ? 1 - 0.15 * (y / RY) ** 2 : 1) * k;
        p.setXYZ(i, x, y, z);
        uv.setXY(i, (IMG.cx + (x / RX) * IMG.hw) / IMG.size, 1 - (IMG.cy - (y / RY) * IMG.hh) / IMG.size);
        const line = RY * (0.28 - 0.85 * Math.max(0, -z / RZ));   // 髮線：前額高、往後腦逐漸壓低
        tmpHC.copy(skinC).lerp(hairC, THREE.MathUtils.smoothstep(y, line - 0.012, line + 0.012)).toArray(col, i * 4);
        col[i * 4 + 3] = THREE.MathUtils.clamp((z / RZ + 0.3) / 0.5, 0, 1);   // 貼圖往側面漸淡（底下的頭只用 RGB）
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 4));
      g.computeVertexNormals();
      return g;
    }
    const headG = new THREE.Group();
    headG.position.set(0, 1.68, 0.01);
    P.add(headG);
    part(eggGeo(1), new THREE.MeshLambertMaterial({ vertexColors: true }), 0, 0, 0, headG);
    const faceGeo = (() => {   // 只留前半（z > -0.3），給貼圖用
      const g = eggGeo(1.006), p = g.attributes.position, src = g.index.array, keep = [];
      const c = g.attributes.color;
      for (let i = 0; i < c.count; i++) c.setXYZ(i, 1, 1, 1);   // 貼圖保持原色，只留漸淡的 alpha
      for (let t = 0; t < src.length; t += 3) if ([0, 1, 2].every((q) => p.getZ(src[t + q]) > -0.3 * RZ)) keep.push(src[t], src[t + 1], src[t + 2]);
      g.setIndex(keep);
      return g;
    })();
    const faceMat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, alphaTest: 0.02, vertexColors: true, depthWrite: false });
    const face = part(faceGeo, faceMat, 0, 0, 0, headG);
    face.visible = false;
    new THREE.TextureLoader().load(ctx.withV('data/avatar_face.png'), (t) => { t.colorSpace = THREE.SRGBColorSpace; faceMat.map = t; faceMat.needsUpdate = true; face.visible = true; });
    P.userData = { feet: [], body: new THREE.Group(), props: new THREE.Group(), head: new THREE.Group(), limbs: { legL, legR, armL, armR } };
    hero.add(P);
    return P;
  }
  const novices = { wisdom: makeNovice('wisdom'), compassion: makeNovice('compassion'), principal: makePrincipal() };
  const AVATARS = ['compassion', 'wisdom', 'principal'];   // V 鍵／按鈕依序切換
  const AVATAR_LABEL = { wisdom: '📖 智慧小沙彌', compassion: '🙏 慈悲小沙彌', principal: '👔 校長' };
  const AVATAR_EYE = { wisdom: 0.85, compassion: 0.85, principal: 1.2 };   // 鏡頭看的高度：小沙彌約 1.1 公尺、校長公仔約 1.5 公尺
  let novice = AVATARS.includes(localStorage.getItem('campus3d.novice')) ? localStorage.getItem('campus3d.novice') : 'compassion';   // 第一次用慈悲
  const showNovice = () => { for (const [k, n] of Object.entries(novices)) n.visible = k === novice; };
  showNovice();

  // 小沙彌 3D 模型（兩尊同一套做法，Allen 選定）：H200 用 FLUX3-Klein 畫 Q 版公仔照
  // （兩尊都 seed 101），再用 TRELLIS.2 生成有貼圖的模型（約 2 萬面）。原檔約 3.5 MB，用 scripts/slim_glb.py 精簡成約 0.9 MB：
  // 只留顏色貼圖（JPEG），金屬度、法線貼圖、切線都拿掉（網頁本來就不用）。
  // （試過正面再疊 Q 版原圖投影，但 TRELLIS 形狀和原圖比例不完全一樣，手和臉會出現雙重影像，所以只用模型自己的貼圖。）
  // 走路：沒有骨架，直接改頂點（見 chibiPose）。模型 3.7～4 MB，進入散步模式才載入，載好前先用程式拼的簡易版。
  const CHIBI = {
    // 12-19 改成不照原版公仔、直接用文字描述生成的 Q 版公仔（Klein 文生圖 seed 101：慈悲雙手合十、智慧單手拿書閱讀，睜眼、全光頭、PVC 細緻塗裝；
    // TRELLIS.2 轉 3D，慈悲取第一次、智慧取第二次，後腦乾淨不用再修）。H200 原檔 /data/CPU/ComfyUI/output/3d/chibi/chibi_*101r*_trellis_tex20k*（腳本 3d-novice/chibi_t2i.py、run3d_chibi.py）
    // box 用整張 [0,1024,0,1024]：neck／foot 直接是「從頭頂往下的比例 × 1024」（下巴、鞋子開始的高度）
    compassion: { glb: 'data/novice_compassion.glb', box: [0, 1024, 0, 1024], neck: 410, hem: 935, foot: 940 },
    wisdom: { glb: 'data/novice_wisdom.glb', box: [0, 1024, 0, 1024], neck: 410, hem: 935, foot: 940 },
    // 校長：官網照片→Klein Q 版公仔照（第三輪 seed 202，再改瘦 seed 202）→ TRELLIS.2（Pixal3D 把臉印到後腦、頭髮變尖刺，不用）
    principal: { glb: 'data/principal.glb', box: [330, 692, 46, 980], neck: 440, hem: 900, foot: 905, height: 1.5 },
  };
  // TRELLIS 的膚色有時偏橘（智慧版），把貼圖裡偏橘的皮膚拉回原圖的淡膚色，保留明暗
  function calmSkin(tex) {
    const img = tex.image, cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, cv.width, cv.height), a = d.data, hsl = {}, c = new THREE.Color(), target = new THREE.Color('#f2cfb4');
    for (let i = 0; i < a.length; i += 4) {
      c.setRGB(a[i] / 255, a[i + 1] / 255, a[i + 2] / 255).getHSL(hsl);
      if (hsl.h > 0.1 || hsl.s < 0.25) continue;   // 只動橘紅色系、夠飽和的（皮膚），灰袍不動
      const w = THREE.MathUtils.smoothstep(hsl.s, 0.25, 0.4), l = THREE.MathUtils.clamp(hsl.l * 1.25, 0, 0.92);
      const t = target.clone(); const th = {}; t.getHSL(th); t.setHSL(th.h, th.s, l);
      c.lerp(t, w);
      a[i] = c.r * 255; a[i + 1] = c.g * 255; a[i + 2] = c.b * 255;
    }
    g.putImageData(d, 0, 0);
    const out = new THREE.CanvasTexture(cv); out.colorSpace = THREE.SRGBColorSpace; out.flipY = tex.flipY;
    return out;
  }
  const chibiState = {};
  // 場景是暖黃太陽＋暗橄欖地色，背光面會掉到貼圖亮度四成多、又被染成橘棕（Allen：像猴子）。用貼圖自發光補暗部，保留受光明暗
  // （改成 PVC 材質後，暗部主要由攝影棚環境光補，自發光降低）
  const NOVICE_GLOW = 0.28;
  // Pixal3D 貼圖的膚色本身比公仔照深、偏黃（約 193/156/114 vs 211/172/139），再被暖陽染橘；用偏冷偏亮的色調抵銷
  const NOVICE_TINT = new THREE.Color().setRGB(1.0, 1.04, 1.22);
  // PVC 公仔噴漆質感：半霧面底漆＋一層細緻的透明亮光漆（clearcoat），反射柔和的攝影棚環境光（只給人偶用，不影響場景）
  let figureEnv = null;
  function getFigureEnv() {
    if (!figureEnv) {
      const pm = new THREE.PMREMGenerator(ctx.renderer);
      figureEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      pm.dispose();
    }
    return figureEnv;
  }
  function pvcMaterial(map) {
    return new THREE.MeshPhysicalMaterial({
      map, color: NOVICE_TINT, emissive: NOVICE_TINT, emissiveMap: map, emissiveIntensity: NOVICE_GLOW,
      metalness: 0, roughness: 0.62,          // 底漆：噴塗的細緻霧面（實物是柔霧緞面，不是亮面）
      specularIntensity: 0.4,
      clearcoat: 0.22, clearcoatRoughness: 0.38,   // 表層：很薄的一層緞面光，邊緣淡淡的高光
      envMap: getFigureEnv(), envMapIntensity: 0.5,
      side: THREE.DoubleSide,
    });
  }
  // 頭部網格平滑（TRELLIS 有時在光頭上生出顆粒）：同位置的頂點（貼圖接縫）當成同一點，鄰點平均 n 輪
  function smoothAbove(g, y0, n) {
    const p = g.attributes.position, idx = g.index.array, key = new Map(), grp = new Int32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
      if (!key.has(k)) key.set(k, key.size);
      grp[i] = key.get(k);
    }
    const G = key.size, nb = Array.from({ length: G }, () => new Set()), pos = new Float32Array(G * 3);
    for (let i = 0; i < p.count; i++) { pos[grp[i] * 3] = p.getX(i); pos[grp[i] * 3 + 1] = p.getY(i); pos[grp[i] * 3 + 2] = p.getZ(i); }
    for (let t = 0; t < idx.length; t += 3) for (let a = 0; a < 3; a++) { const u = grp[idx[t + a]], v = grp[idx[t + (a + 1) % 3]]; nb[u].add(v); nb[v].add(u); }
    for (let it = 0; it < n; it++) {
      const nxt = pos.slice();
      for (let gi = 0; gi < G; gi++) {
        const y = pos[gi * 3 + 1];
        if (y < y0) continue;
        const w = THREE.MathUtils.smoothstep(y, y0, y0 + 0.05) * 0.6;
        let sx = 0, sy = 0, sz = 0;
        for (const q of nb[gi]) { sx += pos[q * 3]; sy += pos[q * 3 + 1]; sz += pos[q * 3 + 2]; }
        const c = nb[gi].size || 1;
        nxt[gi * 3] += (sx / c - pos[gi * 3]) * w; nxt[gi * 3 + 1] += (sy / c - pos[gi * 3 + 1]) * w; nxt[gi * 3 + 2] += (sz / c - pos[gi * 3 + 2]) * w;
      }
      pos.set(nxt);
    }
    for (let i = 0; i < p.count; i++) p.setXYZ(i, pos[grp[i] * 3], pos[grp[i] * 3 + 1], pos[grp[i] * 3 + 2]);
    g.computeVertexNormals();
  }
  function loadChibi(kind) {
    if (!CHIBI[kind] || chibiState[kind]) return;
    chibiState[kind] = { loading: true };
    const cfg = CHIBI[kind], [bx0, bx1, by0, by1] = cfg.box.map((v) => v / 1024), H = cfg.height || 1.1;
    const imgY = (py) => H * (1 - (py / 1024 - by0) / (by1 - by0));   // 原圖像素 y → 模型高度
    new GLTFLoader().load(ctx.withV(cfg.glb), (gltf) => {
      let src = null;
      gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
      if (!src) return;
      const g = src.geometry.clone(), sm = src.material;
      g.computeBoundingBox();
      const bb = g.boundingBox, k = H / (bb.max.y - bb.min.y);
      g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
      g.scale(k, k, k);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.computeBoundingBox();
      const p = g.attributes.position;
      if (cfg.smoothHead) smoothAbove(g, imgY(cfg.neck) + 0.03, cfg.smoothHead);
      p.setUsage(THREE.DynamicDrawUsage);
      // 只用模型的顏色貼圖：不用金屬度（沒有環境貼圖時會變黑），也不用法線貼圖（光頭會出現顆粒、像螺髮）
      const map = cfg.warmSkin && sm.map ? calmSkin(sm.map) : sm.map;
      if (map) map.anisotropy = ctx.renderer.capabilities.getMaxAnisotropy();
      const base = new THREE.Mesh(g, pvcMaterial(map));
      base.castShadow = true; base.frustumCulled = false;   // 頂點會動，包圍球不更新
      const n = novices[kind];
      for (const ch of [...n.children]) n.remove(ch);
      n.add(base);
      chibiState[kind] = { p, orig: Float32Array.from(p.array), neckY: imgY(cfg.neck), footY: imgY(cfg.foot), atRest: false };
      n.userData = { feet: [], body: new THREE.Group(), props: new THREE.Group(), head: new THREE.Group(), chibi: kind };
    }, undefined, (e) => { console.warn('小沙彌模型載入失敗，沿用簡易版', e); });
  }
  // Q 版搖擺走：腳交替往前抬、頭點、整隻左右搖。amp=0 時回到原形
  function chibiPose(kind, phase, amp) {
    const ch = chibiState[kind];
    if (!ch || !ch.p) return;
    if (amp < 0.01) { if (ch.atRest) return; ch.atRest = true; amp = 0; } else ch.atRest = false;   // 停下時只還原一次
    const a = ch.p.array, o = ch.orig, s = Math.sin(phase) * amp;
    const nod = Math.abs(Math.cos(phase)) * 0.07 * amp, cN = Math.cos(nod), sN = Math.sin(nod);
    for (let i = 0; i < a.length; i += 3) {
      let x = o[i], y = o[i + 1], z = o[i + 2];
      if (y < ch.footY) {   // 腳：左右兩半交替前後，往前的那隻抬一點
        const w = 1 - y / ch.footY, side = x < 0 ? 1 : -1, sw = s * side;
        z += sw * 0.09 * (0.4 + 0.6 * w);
        y += Math.max(0, sw) * 0.035 * w;
      } else if (y > ch.neckY) {   // 頭：以脖子為軸往前點
        const dy = y - ch.neckY;
        y = ch.neckY + dy * cN - z * sN; z = dy * sN + z * cN;
      }
      a[i] = x; a[i + 1] = y; a[i + 2] = z;
    }
    ch.p.needsUpdate = true;
  }
  hero.visible = false;
  scene.add(hero);

  // ---------- 細緻的樹（只放在人物附近） ----------
  function shadeGeo(g, lo, hi, trunk, jitter) {
    g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
    for (let i = 0; i < p.count; i += 3) {
      const j = jitter ? (Math.sin(i * 12.9898) * 43758.5453 % 1) * jitter : 0;
      for (let q = i; q < i + 3; q++) {
        const t = (p.getY(q) - y0) / (y1 - y0 || 1), v = lo + (hi - lo) * t + j;
        if (trunk) c.set([0.42, 0.33, 0.27], q * 3); else c.set([v, v, v], q * 3);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    return g;
  }
  function leafBlob(r, x, y, z, seed) {
    let g = new THREE.IcosahedronGeometry(r, 1);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = 1 + 0.2 * Math.sin(v.x * 9.1 + seed) * Math.cos(v.z * 7.3 - seed) + 0.1 * Math.sin(v.y * 13.7 + seed * 2);
      v.multiplyScalar(n);
      p.setXYZ(i, v.x + x, v.y * 0.92 + y, v.z + z);
    }
    return g.toNonIndexed();
  }
  function trunkGeo() {
    const parts = [new THREE.CylinderGeometry(0.06, 0.1, 1.5, 6).translate(0, -1.15, 0)];
    for (const [a, tilt] of [[0.3, 0.7], [2.4, 0.6], [4.4, 0.65]]) {
      const b = new THREE.CylinderGeometry(0.025, 0.045, 0.7, 5).translate(0, 0.35, 0);
      b.rotateZ(tilt); b.rotateY(a); b.translate(0, -0.55, 0);
      parts.push(b);
    }
    return shadeGeo(mergeGeometries(parts.map((g) => g.toNonIndexed())), 0, 0, true);
  }
  // 樹冠＝內層實心團塊（擋住透光）＋外層一片片葉叢貼圖（alphaTest 挖空），近看才像枝葉
  const leafTex = (() => {
    const S = 256, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 420; i++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * S * 0.46;
      const x = S / 2 + Math.cos(a) * rr, y = S / 2 + Math.sin(a) * rr, v = 150 + rnd() * 105;
      g.save(); g.translate(x, y); g.rotate(rnd() * Math.PI);
      g.fillStyle = `rgb(${v * 0.92 | 0},${v | 0},${v * 0.85 | 0})`;
      g.beginPath(); g.ellipse(0, 0, 9 + rnd() * 7, 4 + rnd() * 3, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(40,50,30,.35)'; g.lineWidth = 1; g.stroke();
      g.restore();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = ctx.renderer.capabilities.getMaxAnisotropy();
    return t;
  })();
  const leafMat = new THREE.MeshLambertMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
  const coreMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  function withUV(g) {
    g = g.index ? g.toNonIndexed() : g;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(0.5), 2));
    return g;
  }
  function cardsGeo(cards, lo, hi) {
    // cards: [cx, cy, cz, size, ax, ay, az(面的法線方向), nx, ny, nz(打光用法線)]
    const pos = [], nrm = [], uv = [], col = [];
    const n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    let ymin = Infinity, ymax = -Infinity;
    for (const c of cards) { ymin = Math.min(ymin, c[1]); ymax = Math.max(ymax, c[1]); }
    for (const [x, y, z, sz, ax, ay, az, lx, ly, lz] of cards) {
      n.set(ax, ay, az).normalize();
      u.crossVectors(Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up, n).normalize().multiplyScalar(sz / 2);
      v.crossVectors(n, u).normalize().multiplyScalar(sz / 2);
      const P = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
      const t = (y - ymin) / (ymax - ymin || 1), shade = lo + (hi - lo) * t;
      const L = Math.hypot(lx, ly, lz) || 1;
      for (const [a, b, s, q] of P) {
        pos.push(x + u.x * a + v.x * b, y + u.y * a + v.y * b, z + u.z * a + v.z * b);
        nrm.push(lx / L, ly / L, lz / L); uv.push(s, q); col.push(shade, shade, shade);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }
  function detailTree(kind) {
    let seed = 11 + kind * 97;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let core;
    const cards = [];
    if (kind === 1) {
      const spec = [[1.0, 1.1, -0.45], [0.86, 1.0, 0.0], [0.7, 0.95, 0.42], [0.52, 0.85, 0.85], [0.33, 0.8, 1.25]];
      core = mergeGeometries(spec.map(([r, h, y]) => new THREE.ConeGeometry(r * 0.78, h, 9, 1, true).toNonIndexed().translate(0, y, 0)));
      spec.forEach(([r, h, y]) => {
        const m = Math.round(7 + r * 8);
        for (let i = 0; i < m; i++) {
          const a = (i / m) * Math.PI * 2 + rnd() * 0.4, rr = r * (0.55 + rnd() * 0.3);
          const x = Math.cos(a) * rr, z = Math.sin(a) * rr, yy = y - h * 0.2 + rnd() * 0.15;
          cards.push([x, yy, z, r * 0.75 + 0.15, Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6, x, 0.6, z]);
        }
      });
      cards.push([0, 1.65, 0, 0.45, 1, 0.2, 0, 0, 1, 0], [0, 1.65, 0, 0.45, 0, 0.2, 1, 0, 1, 0]);
    } else {
      const blobs = [[0.72, 0, 0.05, 0], [0.56, 0.48, -0.15, 0.22], [0.56, -0.46, -0.1, -0.26], [0.5, 0.1, 0.48, -0.1],
        [0.46, -0.15, 0.2, 0.46], [0.42, 0.32, -0.3, -0.42], [0.42, -0.5, 0.25, 0.1], [0.4, 0.5, 0.28, -0.15]];
      core = mergeGeometries(blobs.map(([r, x, y, z], i) => leafBlob(r * 0.8, x, y, z, i * 1.7)));
      for (const [r, bx, by, bz] of blobs) {
        const m = Math.round(10 + r * 14);
        for (let i = 0; i < m; i++) {
          const th = rnd() * Math.PI * 2, ph = Math.acos(1 - 2 * rnd() * 0.85);   // 偏上半球
          const dx = Math.sin(ph) * Math.cos(th), dy = Math.cos(ph), dz = Math.sin(ph) * Math.sin(th);
          const x = bx + dx * r * 0.78, y = by + dy * r * 0.78, z = bz + dz * r * 0.78;
          cards.push([x, y, z, r * 0.95, dx + (rnd() - 0.5) * 1.4, dy + (rnd() - 0.5) * 1.4, dz + (rnd() - 0.5) * 1.4, x, y + 0.35, z]);
        }
      }
    }
    core = withUV(shadeGeo(core, 0.42, 0.85, false, 0.06));
    const trunk = withUV(trunkGeo());
    const leaves = cardsGeo(cards, 0.62, 1.18);
    const solid = mergeGeometries([core, trunk]);
    return mergeGeometries([solid, leaves], true);   // group 0＝實心＋樹幹，group 1＝葉叢
  }
  const DETAIL = [detailTree(0), detailTree(1)];
  const nearSets = [];
  function snapshotTrees() {
    nearSets.length = 0;
    for (const set of ctx.treeSets) {
      if (set.key.endsWith('L')) continue;
      let near = set.near;
      if (!near) {
        near = new THREE.InstancedMesh(DETAIL[set.kind], [coreMat, leafMat], NEAR_MAX);
        near.castShadow = near.receiveShadow = true;
        near.frustumCulled = false;
        set.near = near;
        scene.add(near);
      }
      near.count = 0;
      nearSets.push({ set, near, orig: set.mesh.instanceMatrix.array.slice(), zeroed: [] });
    }
  }
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), tmpM = new THREE.Matrix4(), tmpC = new THREE.Color();
  let treeAt = null;
  function updateNearTrees(force = false) {
    if (!force && treeAt && Math.hypot(pos.x - treeAt[0], pos.z - treeAt[1]) < 6) return;
    treeAt = [pos.x, pos.z];
    for (const ns of nearSets) {
      const { set, near, orig } = ns;
      for (const i of ns.zeroed) { tmpM.fromArray(orig, i * 16); set.mesh.setMatrixAt(i, tmpM); }
      const cand = [];
      set.list.forEach(([x, , z], i) => { const d = (x - pos.x) ** 2 + (z - pos.z) ** 2; if (d < NEAR_R * NEAR_R) cand.push([d, i]); });
      cand.sort((a, b) => a[0] - b[0]);
      ns.zeroed = cand.slice(0, NEAR_MAX).map(([, i]) => i);
      ns.zeroed.forEach((i, n) => {
        tmpM.fromArray(orig, i * 16);
        near.setMatrixAt(n, tmpM);
        set.mesh.getColorAt(i, tmpC);
        near.setColorAt(n, tmpC);
        set.mesh.setMatrixAt(i, ZERO);
      });
      near.count = ns.zeroed.length;
      ns.hidden = new Set();
      near.instanceMatrix.needsUpdate = true;
      if (near.instanceColor) near.instanceColor.needsUpdate = true;
      set.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // 擋在鏡頭與人物之間、或鏡頭鑽進樹冠的近處樹，暫時藏起來
  const segP = new THREE.Vector3(), cen = new THREE.Vector3();
  function seeThrough() {
    const A = camera.position, B = camTgt, AB = new THREE.Vector3().subVectors(B, A);
    for (const ns of nearSets) {
      let dirty = false;
      ns.zeroed.forEach((i, n) => {
        const e = ns.orig, sx = Math.hypot(e[i * 16], e[i * 16 + 1], e[i * 16 + 2]), sy = Math.hypot(e[i * 16 + 4], e[i * 16 + 5], e[i * 16 + 6]);
        // 樹看成直立圓柱（半徑≈樹冠、高≈樹高）：鏡頭到人物的視線只要穿過就藏起來（高瘦的落羽松也算得到）
        const bb = ns.near.geometry.boundingBox ?? (ns.near.geometry.computeBoundingBox(), ns.near.geometry.boundingBox);
        const bx = e[i * 16 + 12], by = e[i * 16 + 13], bz = e[i * 16 + 14];
        const r = Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z) * sx + 0.6, y0 = by + bb.min.y * sy - 0.3, y1 = by + bb.max.y * sy + 0.3;
        let hide = false;
        for (let k = 0; k <= 8 && !hide; k++) {
          segP.copy(A).addScaledVector(AB, k / 8);
          hide = Math.hypot(segP.x - bx, segP.z - bz) < r && segP.y > y0 && segP.y < y1;
        }
        if (hide !== !!ns.hidden?.has(n)) {
          ns.hidden ??= new Set();
          if (hide) { ns.hidden.add(n); ns.near.setMatrixAt(n, ZERO); }
          else { ns.hidden.delete(n); tmpM.fromArray(e, i * 16); ns.near.setMatrixAt(n, tmpM); }
          dirty = true;
        }
      });
      if (dirty) ns.near.instanceMatrix.needsUpdate = true;
    }
  }
  function restoreTrees() {
    for (const ns of nearSets) {
      for (const i of ns.zeroed) { tmpM.fromArray(ns.orig, i * 16); ns.set.mesh.setMatrixAt(i, tmpM); }
      ns.zeroed = [];
      ns.near.count = 0;
      ns.set.mesh.instanceMatrix.needsUpdate = true;
    }
    treeAt = null;
  }

  // ---------- 地面細紋（近處才看得到；空拍圖放大後太糊） ----------
  const detailTex = (() => {
    const S = 256, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d'), img = g.createImageData(S, S);
    const rnd = (i, j, s) => { const v = Math.sin((i % S) * 127.1 + (j % S) * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
    const vnoise = (x, y, cell, s) => {
      const n = S / cell, i = Math.floor(x / cell), j = Math.floor(y / cell), fx = x / cell - i, fy = y / cell - j;
      const a = rnd(i % n, j % n, s), b = rnd((i + 1) % n, j % n, s), c = rnd(i % n, (j + 1) % n, s), d = rnd((i + 1) % n, (j + 1) % n, s);
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const blot = 0.5 * vnoise(x, y, 64, 1) + 0.3 * vnoise(x, y, 16, 2) + 0.2 * vnoise(x, y, 4, 3);
      const fine = 0.6 * rnd(x, y, 9) + 0.4 * rnd(x, Math.floor(y / 3), 5);   // 細碎、略帶直向的草紋
      const o = (y * S + x) * 4;
      img.data[o] = blot * 255; img.data[o + 1] = fine * 255; img.data[o + 2] = 128; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = ctx.renderer.capabilities.getMaxAnisotropy();
    return t;
  })();
  const uDetail = { value: 0 }, uDetailTex = { value: detailTex };
  function addDetail(mat, strength) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDetail = uDetail; sh.uniforms.uDetailTex = uDetailTex;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform float uDetail;\nuniform sampler2D uDetailTex;')
        .replace('#include <map_fragment>', `#include <map_fragment>
  {
    float fd = (1.0 - smoothstep(25.0, 150.0, distance(vWPos, cameraPosition))) * uDetail;
    float n1 = texture2D(uDetailTex, vWPos.xz / 3.1).r, n2 = texture2D(uDetailTex, vWPos.xz / 0.8).g;
    diffuseColor.rgb *= mix(1.0, 1.0 + ${strength.toFixed(2)} * ((n1 * 0.55 + n2 * 0.45) - 0.5), fd);
  }`);
    };
    mat.customProgramCacheKey = () => 'walkDetail' + strength;
    mat.needsUpdate = true;
  }
  for (const m of ctx.terrainMats) addDetail(m, 0.75);

  // ---------- 草叢：只在人物附近、空拍圖上是綠色的空地才長 ----------
  let orthoPx = null;
  function orthoColor(x, z) {
    const img = ctx.terrainMats[0].map?.image;
    if (!img) return null;
    if (!orthoPx) {
      const W = 1024, H = Math.round((1024 * img.height) / img.width), cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, W, H);
      orthoPx = { W, H, d: g.getImageData(0, 0, W, H).data };
    }
    const O = data.ortho, u = (x - O.x0) / (O.x1 - O.x0), v = (z - O.z0) / (O.z1 - O.z0);
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
    const o = ((v * orthoPx.H | 0) * orthoPx.W + (u * orthoPx.W | 0)) * 4;
    return [orthoPx.d[o], orthoPx.d[o + 1], orthoPx.d[o + 2]];
  }
  const grassTex = (() => {
    const S = 128, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    let seed = 3;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 46; i++) {
      const x = 10 + rnd() * (S - 20), h = S * (0.45 + rnd() * 0.5), lean = (rnd() - 0.5) * 30, w = 2 + rnd() * 3, v = 150 + rnd() * 100;
      g.fillStyle = `rgb(${v * 0.9 | 0},${v | 0},${v * 0.75 | 0})`;
      g.beginPath(); g.moveTo(x - w, S); g.quadraticCurveTo(x + lean * 0.3, S - h * 0.6, x + lean, S - h); g.quadraticCurveTo(x + lean * 0.3 + w, S - h * 0.6, x + w, S); g.fill();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const GRASS_MAX = 6000, GRASS_R = 38;
  const grass = (() => {
    const q = (rot) => new THREE.PlaneGeometry(0.8, 0.38).translate(0, 0.19, 0).rotateY(rot).toNonIndexed();
    const g = mergeGeometries([q(0), q(Math.PI / 3), q((2 * Math.PI) / 3)]);
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);   // 法線朝上，打光和地面一致
    const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ map: grassTex, alphaTest: 0.5, side: THREE.DoubleSide }), GRASS_MAX);
    m.count = 0; m.frustumCulled = false; m.receiveShadow = true;
    scene.add(m);
    return m;
  })();
  let grassAt = null;
  function updateGrass(force = false) {
    if (!force && grassAt && Math.hypot(pos.x - grassAt[0], pos.z - grassAt[1]) < 5) return;
    if (!ctx.terrainMats[0].map?.image) return;
    grassAt = [pos.x, pos.z];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), sc = new THREE.Vector3();
    let n = 0;
    const c0 = cx(pos.x - GRASS_R), c1 = cx(pos.x + GRASS_R), r0 = cz(pos.z - GRASS_R), r1 = cz(pos.z + GRASS_R);
    for (let r = r0; r <= r1 && n < GRASS_MAX; r++) for (let cc = c0; cc <= c1 && n < GRASS_MAX; cc++) {
      if (cc < 0 || r < 0 || cc >= NX || r >= NZ) continue;
      const k = cc + r * NX;
      if (grid[k] !== FREE || paved[k]) continue;
      for (let j = 0; j < 1; j++) {
        const h1 = Math.sin(k * 12.9898 + j * 78.233) * 43758.5453, h2 = Math.sin(k * 39.346 + j * 11.135) * 24634.6345;
        const fx = h1 - Math.floor(h1), fz = h2 - Math.floor(h2);
        const x = X0 + (cc + fx) * CELL, z = Z0 + (r + fz) * CELL;
        if (Math.hypot(x - pos.x, z - pos.z) > GRASS_R) continue;
        const col = orthoColor(x, z);
        if (!col || col[1] < col[0] * 1.02 || col[1] < col[2] * 1.05 || col[1] > 200) continue;   // 不是綠色的地方（水泥、屋頂、裸土）不長
        e.set(0, fx * 6.28, 0); q.setFromEuler(e);
        const s = 0.7 + fz * 0.7;
        m4.compose(new THREE.Vector3(x, groundY(x, z) - 0.03, z), q, sc.set(s, s * (0.8 + fx * 0.6), s));
        grass.setMatrixAt(n, m4);
        c.setRGB(col[0] / 255, col[1] / 255, col[2] / 255, THREE.SRGBColorSpace).multiplyScalar(1.45);
        grass.setColorAt(n, c);
        n++;
      }
    }
    grass.count = n;
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  }

  // ---------- 天空（抬頭看得到漸層，地平線接霧色） ----------
  const skyGeo = new THREE.SphereGeometry(4500, 32, 16);
  skyGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(skyGeo.attributes.position.count * 3), 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1; sky.visible = false; sky.frustumCulled = false;
  scene.add(sky);
  const ZENITH = new THREE.Color('#5d93cf'), tmpSky = new THREE.Color();
  function paintSky() {
    const p = skyGeo.attributes.position, c = skyGeo.attributes.color, h = scene.fog.color;
    for (let i = 0; i < p.count; i++) {
      const t = Math.max(0, p.getY(i) / 4500);
      tmpSky.copy(h).lerp(ZENITH, Math.pow(t, 0.6) * 0.75).toArray(c.array, i * 3);
    }
    c.needsUpdate = true;
  }

  // ---------- 介面 ----------
  const mapEl = canvas.parentElement;
  const hud = document.createElement('div');
  hud.className = 'walk-hud';
  const coarse = matchMedia('(pointer: coarse)').matches;
  hud.innerHTML = `
    <div class="walk-bar">
      <span class="walk-tip">${coarse ? '左下搖桿走路・拖曳畫面環顧（往上拖抬頭看天）・點地面走過去' : 'WASD／方向鍵走・Shift 跑・空白鍵跳・V 換人偶・拖曳或雙指滑動環顧（往上拖抬頭看天）・R F 抬頭低頭・點地面走過去'}</span>
      <button class="walk-trail" hidden>沿步道走</button>
      <button class="walk-novice" title="切換人偶：慈悲小沙彌／智慧小沙彌／校長（V）"></button>
      <button class="walk-exit">結束散步${coarse ? '' : '（Esc）'}</button>
    </div>
    <button class="walk-near" hidden></button>
    <div class="walk-joy" ${coarse ? '' : 'hidden'}><div class="walk-knob"></div></div>
    <button class="walk-jump" ${coarse ? '' : 'hidden'} aria-label="跳">跳</button>`;
  hud.hidden = true;
  mapEl.append(hud);
  const noviceBtn = hud.querySelector('.walk-novice');
  const setNoviceBtn = () => { noviceBtn.textContent = AVATAR_LABEL[novice]; };
  const toggleNovice = () => {
    novice = AVATARS[(AVATARS.indexOf(novice) + 1) % AVATARS.length];
    try { localStorage.setItem('campus3d.novice', novice); } catch {}
    showNovice(); setNoviceBtn(); loadChibi(novice);
  };
  setNoviceBtn();
  noviceBtn.addEventListener('click', toggleNovice);
  const nearBtn = hud.querySelector('.walk-near'), trailBtn = hud.querySelector('.walk-trail'), tip = hud.querySelector('.walk-tip');
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 28), new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  // ---------- 圖書資訊館館內（另一個場景；走到大門就換過去） ----------
  let room = null, roomScene = null, nearAction = null, doorLock = false, curE = null, site = SITES.library;
  const rooms = {};
  const fadeEl = document.createElement('div');
  fadeEl.className = 'walk-fade';
  mapEl.append(fadeEl);
  const fade = (fn) => {
    fadeEl.classList.add('on');
    setTimeout(() => { fn(); requestAnimationFrame(() => fadeEl.classList.remove('on')); }, 380);
  };
  function enterRoom(E = LE) {
    if (roomScene || !E) return;
    curE = E; site = SITES[E.id || 'library'];
    room = rooms[E.id || 'library'] ??= site.make(ctx.renderer);
    setChatSite();
    path = null; vel.set(0, 0); keys.clear(); marker.visible = false;
    fade(() => {
      roomScene = state.roomScene = room.scene;
      room.scene.add(hero, marker);
      pos.set(room.spawn.x, 0, room.spawn.z);
      heading = Math.PI; yaw = 0; pitch = 0.2; dist = Math.min(dist, 4.5);
      hero.rotation.y = heading;
      intro = null;
      tip.dataset.out = tip.textContent;
      tip.textContent = site.tip;
      nearPlace = null; nearAction = null; nearBtn.hidden = true; trailBtn.hidden = true;
    });
  }
  function leaveRoom(instant = false) {
    if (!roomScene) return;
    const go = () => {
      closeChat();
      roomScene = state.roomScene = null;
      scene.add(hero, marker);
      const d = curE.door;
      setHero(d.x + d.nx * 2.2, d.z + d.nz * 2.2);
      heading = Math.atan2(d.nx, d.nz); yaw = heading + Math.PI; pitch = 0.25; dist = curE === LE ? 8 : 5;
      hero.rotation.y = heading;
      path = null; vel.set(0, 0); doorLock = true;
      treeAt = null; grassAt = null;
      if (tip.dataset.out) tip.textContent = tip.dataset.out;
      nearAction = null; nearBtn.hidden = true;
    };
    if (instant) go(); else fade(go);
  }
  // 問答框（遊戲對話框樣式）
  const chat = document.createElement('div');
  chat.className = 'lib-chat';
  chat.hidden = true;
  chat.innerHTML = `
    <div class="lib-chat-head"><span class="lib-chat-face">📚</span><b class="lib-chat-name">賴伯瑞</b><span class="lib-chat-role">圖書館・服務台</span><button class="lib-chat-x" title="關閉（Esc）">✕</button></div>
    <div class="lib-chat-log"></div>
    <div id="chtl-inline-bot" class="lib-chat-chtl"></div>
    <form class="lib-chat-form"><input placeholder="想問什麼？例如：心經影壁是什麼？" maxlength="300"><button>問</button></form>`;
  mapEl.append(chat);
  const chatLog = chat.querySelector('.lib-chat-log'), chatIn = chat.querySelector('input');
  let history = [];
  const chatSite = {};
  function setChatSite() {   // 換場所：標題、提示、對話紀錄各自保留
    const k = site === SITES.general ? 'general' : 'library';
    if (chatSite.k === k) return;
    if (chatSite.k) chatSite[chatSite.k] = { log: [...chatLog.childNodes], history };
    chatSite.k = k;
    const saved = chatSite[k] || { log: [], history: [] };
    chatLog.replaceChildren(...saved.log); history = saved.history;
    chat.querySelector('.lib-chat-face').textContent = site.face;
    chat.querySelector('.lib-chat-name').textContent = site.name;
    chat.querySelector('.lib-chat-role').textContent = site.role;
    chatIn.placeholder = site.placeholder;
    chat.classList.toggle('chtl', !!site.chatling && (chtl === 'ok' || chtl === 'loading'));
  }
  const say = (who, text) => {
    const p = document.createElement('div');
    p.className = `lib-msg ${who}`;
    p.textContent = text;
    chatLog.append(p);
    chatLog.scrollTop = chatLog.scrollHeight;
    return p;
  };
  // 原本圖書館網站上的賴伯瑞（Chatling.ai）：data/librarian.json 填了 chatling 就嵌在服務台；10 秒載不出來改用內建問答
  let chtl = null;   // null 還沒試、'loading'、'ok'、'fail'
  const chtlBox = chat.querySelector('#chtl-inline-bot');
  function loadChatling(id) {
    chtl = 'loading'; chat.classList.add('chtl');
    window.chtlConfig = { chatbotId: id, display: 'page_inline' };
    const sc = document.createElement('script');
    sc.async = true; sc.id = 'chatling-embed-script'; sc.dataset.id = id; sc.src = 'https://chatling.ai/js/embed.js';
    sc.onerror = () => { chtl = 'fail'; };
    document.body.append(sc);
    const t0 = performance.now();
    const check = () => {
      if (chtlBox.querySelector('iframe')) { chtl = 'ok'; return; }
      if (chtl === 'fail' || performance.now() - t0 > 10000) { chtl = 'fail'; chat.classList.remove('chtl'); if (!chat.hidden) setTimeout(() => chatIn.focus(), 50); return; }
      setTimeout(check, 300);
    };
    check();
  }
  function openChat() {
    if (!chat.hidden) return;
    chat.hidden = false; keys.clear(); vel.set(0, 0); path = null;
    if (site.chatling) {
      if (chtl === null) ctx.libMod.librarianConfig?.(ctx.withV).then((c) => { if (c?.chatling) loadChatling(String(c.chatling)); else chtl = 'fail'; });
      if (chtl === 'ok' || chtl === 'loading') return;
    }
    if (!chatLog.children.length) say('bot', site.greet());
    setTimeout(() => chatIn.focus(), 50);
  }
  function closeChat() { chat.hidden = true; chatIn.blur(); }
  chat.querySelector('.lib-chat-x').addEventListener('click', closeChat);
  chatIn.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeChat(); e.stopPropagation(); } });
  chat.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = chatIn.value.trim();
    if (!q) return;
    chatIn.value = '';
    say('me', q);
    const wait = say('bot wait', '賴伯瑞想一下…');
    const a = await site.ask(q, history);
    wait.remove();
    say('bot', a);
    history.push({ role: 'user', content: q }, { role: 'assistant', content: a });
  });

  // ---------- 狀態 ----------
  const pos = new THREE.Vector3(), vel = new THREE.Vector2();
  let heading = 0, phase = 0, yaw = 0, pitch = 0.32, dist = 8, path = null, pathLabel = '';
  const PITCH_MIN = -1.1, CAM_LOW = 0.04;   // pitch < CAM_LOW：鏡頭貼在人物後方、改成抬頭往上看
  let lastUser = 0, intro = null, nearPlace = null, last = 0;
  let air = false, vy = 0;   // 跳躍：在半空中、往上的速度（公尺／秒）
  const JUMP_V = 6.8, GRAV = 14;   // 約跳 1.65 公尺高、1 秒落地：圖書館門前平台邊（1.2～1.8 公尺）跳得上去
  const jump = () => { if (!air && chat.hidden) { air = true; vy = JUMP_V; } };
  const keys = new Set(), joy = { x: 0, y: 0, on: false };
  const saved = {};
  const state = { active: false, labelRange: LABEL_RANGE };
  let gridBuilt = false;

  function setHero(x, z) {
    pos.set(x, walkY(x, z), z);
    hero.position.copy(pos);
  }
  function enter({ x, z, yaw: y0 } = {}) {
    loadChibi(novice);
    if (state.active) return;
    if (!gridBuilt) { buildGrid(); gridBuilt = true; }
    const spot = nearestFree(x, z, 80) || nearestFree(-20, -300, 80);
    setHero(spot[0], spot[1]);
    yaw = y0 ?? 0; heading = yaw + Math.PI; pitch = 0.32; dist = 8; path = null; vel.set(0, 0);
    hero.rotation.y = heading;
    hero.visible = true;
    Object.assign(saved, {
      near: camera.near, fogNear: scene.fog.near, fogFar: scene.fog.far,
      sunPos: sun.position.clone(), sunTgt: sun.target.position.clone(),
      shadow: { ...pick(sun.shadow.camera, ['left', 'right', 'top', 'bottom', 'near', 'far']) }, bias: sun.shadow.bias, nb: sun.shadow.normalBias,
    });
    camera.near = 0.15; camera.updateProjectionMatrix();
    applyFog();
    Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 100, far: 1300 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
    controls.enabled = false;
    uDetail.value = 1;
    snapshotTrees();
    updateNearTrees(true);
    intro = { t0: performance.now(), pos: camera.position.clone(), tgt: controls.target.clone() };
    hud.hidden = false;
    mapEl.classList.add('walking');
    state.active = true;
    showMap();
    last = performance.now();
    lastUser = last;
  }
  function exit() {
    if (!state.active) return;
    leaveRoom(true);
    state.active = false;
    hero.visible = false; marker.visible = false; hud.hidden = true;
    mapEl.classList.remove('walking');
    keys.clear(); joy.x = joy.y = 0;
    restoreTrees();
    sky.visible = false;
    for (const m of ctx.walkRoads || []) m.visible = false;
    grass.count = 0; grassAt = null;
    uDetail.value = 0;
    camera.near = saved.near; camera.updateProjectionMatrix();
    scene.fog.near = saved.fogNear; scene.fog.far = saved.fogFar;
    sun.position.copy(saved.sunPos); sun.target.position.copy(saved.sunTgt);
    Object.assign(sun.shadow.camera, saved.shadow); sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = saved.bias; sun.shadow.normalBias = saved.nb;
    controls.enabled = true;
    controls.target.copy(pos);
    ctx.flyTo(pos.clone(), 170, 0.95, yaw);
  }
  function pick(o, ks) { return Object.fromEntries(ks.map((k) => [k, o[k]])); }
  function applyFog() {
    // 走路時霧拉近：遠處粗略的部分淡掉，也比較有空氣感
    scene.fog.near = 900; scene.fog.far = 5000;   // 視野固定看得遠（遠山、海）
    paintSky(); sky.visible = true;
    for (const m of ctx.walkRoads || []) m.visible = true;   // 柏油路、人行道
  }
  // 窄螢幕：選地標時清單會把頁面往下捲，散步時把地圖捲回畫面頂端（工具列才看得到）
  function showMap() { requestAnimationFrame(() => { if (mapEl.getBoundingClientRect().top < 0) mapEl.scrollIntoView({ block: 'start' }); }); }
  function teleport(p) {
    // 站在地標前方一段距離、面向地標；建物要退遠一點才看得到全貌，優先站在路上
    leaveRoom(true);
    const b = p.osm ? buildings.find((x) => x.id === p.osm) : null;
    if (p.id === 'library' && LE) {   // 圖資館：站在雀榕旁、面向大門
      const d = LE.door;
      setHero(d.x + d.nx * 11, d.z + d.nz * 11);
      yaw = Math.atan2(d.nx, d.nz); pitch = 0.2;
      heading = yaw + Math.PI; hero.rotation.y = heading;
      path = null; vel.set(0, 0); treeAt = null; grassAt = null;
      intro = { t0: performance.now(), pos: camera.position.clone(), tgt: controls.target.clone() };
      showMap();
      return;
    }
    const GE = ctx.generalEntrance;
    if (p.id === 'general' && GE) {   // 綜合大樓：站在中庭、面向中央大樓梯（上去右轉是資訊組）
      setHero(GE.view.x, GE.view.z);
      yaw = GE.view.yaw; pitch = 0.22;
      heading = yaw + Math.PI; hero.rotation.y = heading;
      path = null; vel.set(0, 0); treeAt = null; grassAt = null;
      intro = { t0: performance.now(), pos: camera.position.clone(), tgt: controls.target.clone() };
      showMap();
      return;
    }
    if (p.id === 'great-vow-bridge' && deck.length) {   // 大願橋：直接站上橋頭、面向橋
      const a = deck[6], c = deck[12];
      setHero(a.x, a.z);
      yaw = Math.atan2(a.x - c.x, a.z - c.z); pitch = 0.25;
      heading = yaw + Math.PI; hero.rotation.y = heading;
      path = null; vel.set(0, 0); treeAt = null; grassAt = null;
      intro = { t0: performance.now(), pos: camera.position.clone(), tgt: controls.target.clone() };
      showMap();
      return;
    }
    const R = b ? Math.max(...b.poly.map(([x, z]) => Math.hypot(x - p.x, z - p.z))) : 0;
    let best = null;
    for (const ring of [R + 14, R + 22, R + 8, R + 32, 4]) {
      for (let a = 0; a < 24; a++) {
        const ang = yaw + (a % 2 ? 1 : -1) * Math.ceil(a / 2) * (Math.PI / 12);   // 先試目前視線方向
        const x = p.x + Math.sin(ang) * ring, z = p.z + Math.cos(ang) * ring;
        if (!canMove(x, z, x, z)) continue;
        const k = idx(x, z), score = (paved[k] ? 2 : 0) - a * 0.02;
        if (!best || score > best.score) best = { x, z, score };
      }
      if (best) break;
    }
    if (!best) { const s = nearestFree(p.x, p.z, 60); if (!s) return; best = { x: s[0], z: s[1] }; }
    setHero(best.x, best.z);
    yaw = Math.atan2(best.x - p.x, best.z - p.z);
    pitch = b ? 0.22 : 0.32;
    heading = yaw + Math.PI; hero.rotation.y = heading;
    path = null; vel.set(0, 0); treeAt = null; grassAt = null;
    intro = { t0: performance.now(), pos: camera.position.clone(), tgt: controls.target.clone() };
    showMap();
  }
  function goTo(x, z) {
    const dest = nearestFree(x, z, 12);
    if (!dest) return;
    const p = findPath(pos.x, pos.z, dest[0], dest[1]);
    if (!p) return;
    path = p; pathLabel = '';
    marker.position.set(dest[0], walkY(dest[0], dest[1]) + 0.08, dest[1]);
    marker.visible = true;
  }
  // 沿最近的步道走到另一端（離終點近的那頭當起點）
  const trails = (data.extras || []).filter((x) => x.type === 'trail').map((t) => t.path.map(([x, , z]) => [x, z]));
  function nearestTrail() {
    let best = null;
    for (const t of trails) t.forEach(([x, z], i) => {
      const d = Math.hypot(x - pos.x, z - pos.z);
      if (d < 30 && (!best || d < best.d)) best = { t, i, d };
    });
    return best;
  }
  function walkTrail() {
    const nt = nearestTrail();
    if (!nt) return;
    const { t, i } = nt;
    const fwd = t.slice(i), back = t.slice(0, i + 1).reverse();
    const len = (a) => a.reduce((s, p, k) => (k ? s + Math.hypot(p[0] - a[k - 1][0], p[1] - a[k - 1][1]) : 0), 0);
    path = (len(fwd) >= len(back) ? fwd : back).map((p) => [...p]);
    const toStart = findPath(pos.x, pos.z, path[0][0], path[0][1]);
    if (toStart && Math.hypot(path[0][0] - pos.x, path[0][1] - pos.z) > 1.5) path = [...toStart, ...path];
    pathLabel = 'trail';
    const e = path[path.length - 1];
    marker.position.set(e[0], walkY(e[0], e[1]) + 0.08, e[1]);
    marker.visible = true;
  }
  trailBtn.addEventListener('click', walkTrail);
  hud.querySelector('.walk-exit').addEventListener('click', exit);
  nearBtn.addEventListener('click', () => (nearAction ? nearAction() : nearPlace && openModal(nearPlace.id)));

  // ---------- 輸入 ----------
  const MOVE = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  addEventListener('keydown', (e) => {
    if (!state.active || !modal.hidden || e.target.closest?.('input, textarea')) return;
    if (e.code === 'Escape' && !chat.hidden) { closeChat(); e.stopImmediatePropagation(); return; }
    if (e.code === 'Escape') { exit(); e.stopImmediatePropagation(); return; }
    if (e.code === 'Enter' && nearAction) { nearAction(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.code === 'Enter' && nearPlace) { openModal(nearPlace.id); e.preventDefault(); return; }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.add('run');
    else if (e.code === 'Space') { if (!e.repeat) jump(); e.preventDefault(); }
    else if (e.code === 'KeyV') toggleNovice();
    else if (e.code === 'KeyQ') { yaw += 0.12; lastUser = performance.now(); }
    else if (e.code === 'KeyE') { yaw -= 0.12; lastUser = performance.now(); }
    else if (e.code === 'KeyR' || e.code === 'PageUp') { pitch = Math.max(PITCH_MIN, pitch - 0.1); lastUser = performance.now(); }
    else if (e.code === 'KeyF' || e.code === 'PageDown') { pitch = Math.min(1.3, pitch + 0.1); lastUser = performance.now(); }
    else if (MOVE[e.code]) { keys.add(MOVE[e.code]); path = null; marker.visible = false; e.preventDefault(); }
    e.stopImmediatePropagation();
  }, true);
  addEventListener('keyup', (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.delete('run');
    else if (MOVE[e.code]) keys.delete(MOVE[e.code]);
  });
  addEventListener('blur', () => keys.clear());

  const pointers = new Map();
  let downAt = null, pinch = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!state.active) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    canvas.setPointerCapture?.(e.pointerId);
    if (pointers.size === 1) downAt = [e.clientX, e.clientY, performance.now()];
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), dist }; downAt = null; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!state.active || !pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      dist = THREE.MathUtils.clamp(pinch.dist * pinch.d / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), 2.5, 45);
      return;
    }
    yaw -= (e.clientX - prev[0]) * 0.006;
    pitch = THREE.MathUtils.clamp(pitch + (e.clientY - prev[1]) * 0.004, PITCH_MIN, 1.3);
    lastUser = performance.now();
  });
  const up = (e) => {
    if (!state.active || !pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6 && performance.now() - downAt[2] < 600) {
      const r = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      if (roomScene) {   // 館內：直接朝點的位置走（碰到東西就停）
        const hit = ray.intersectObjects(room.picks, false)[0];
        if (hit) { path = [[hit.point.x, hit.point.z]]; pathLabel = ''; marker.position.set(hit.point.x, hit.point.y + 0.03, hit.point.z); marker.visible = true; }
      } else {
        const hit = ray.intersectObjects(ctx.pickTargets(), false)[0];
        if (hit) goTo(hit.point.x, hit.point.z);
      }
    }
    downAt = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); pinch = null; downAt = null; });
  canvas.addEventListener('wheel', (e) => {
    if (!state.active) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.ctrlKey) dist = THREE.MathUtils.clamp(dist * Math.exp(e.deltaY * 0.01), 2.5, 45);   // 觸控板捏合
    else if (e.deltaMode === 0 && (e.deltaX !== 0 || !Number.isInteger(e.deltaY) || Math.abs(e.deltaY) < 40)) {
      // 觸控板雙指滑動：環顧四周（左右轉、上下抬頭低頭）
      yaw -= e.deltaX * 0.004;
      pitch = THREE.MathUtils.clamp(pitch + e.deltaY * 0.003, PITCH_MIN, 1.3);
      lastUser = performance.now();
    } else dist = THREE.MathUtils.clamp(dist * Math.exp(e.deltaY * 0.0012), 2.5, 45);   // 滑鼠滾輪
  }, { capture: true, passive: false });

  const joyEl = hud.querySelector('.walk-joy'), knob = joyEl.querySelector('.walk-knob');
  const joyMove = (e) => {
    const r = joyEl.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const l = Math.hypot(dx, dy), m = R * 0.75;
    if (l > m) { dx *= m / l; dy *= m / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    joy.x = dx / m; joy.y = dy / m;
  };
  joyEl.addEventListener('pointerdown', (e) => { joy.on = true; joyEl.setPointerCapture(e.pointerId); joyMove(e); path = null; marker.visible = false; e.preventDefault(); });
  joyEl.addEventListener('pointermove', (e) => { if (joy.on) joyMove(e); });
  const joyEnd = () => { joy.on = false; joy.x = joy.y = 0; knob.style.transform = ''; };
  joyEl.addEventListener('pointerup', joyEnd);
  joyEl.addEventListener('pointercancel', joyEnd);
  hud.querySelector('.walk-jump').addEventListener('pointerdown', (e) => { jump(); e.preventDefault(); e.stopPropagation(); });

  // ---------- 每格更新 ----------
  const SUN_DIR = new THREE.Vector3(-600, 900, 500).normalize();
  const camTgt = new THREE.Vector3(), camWant = new THREE.Vector3();
  function update(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // 想走的方向
    let ix = 0, iz = 0, run = keys.has('run');
    const f = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) - joy.y, s = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + joy.x;
    if (Math.abs(f) > 0.05 || Math.abs(s) > 0.05) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      ix = fx * f + rx * s; iz = fz * f + rz * s;
      const l = Math.hypot(ix, iz), mag = Math.min(1, l);
      if (joy.on && mag > 0.92) run = true;
      ix = (ix / l) * mag; iz = (iz / l) * mag;
    } else if (path) {
      const [tx, tz] = path[0], dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz);
      if (d < 0.6) { path.shift(); if (!path.length) { path = null; marker.visible = false; } }
      else {
        const slow = path.length === 1 ? Math.min(1, 0.3 + d / 2) : 1;
        ix = (dx / d) * slow; iz = (dz / d) * slow;
        run = pathLabel !== 'trail' && Math.hypot(path[path.length - 1][0] - pos.x, path[path.length - 1][1] - pos.z) > 40;
      }
    }
    const sp = run ? RUN : WALK;
    const k = 1 - Math.exp(-dt * 10);
    vel.x += (ix * sp - vel.x) * k; vel.y += (iz * sp - vel.y) * k;
    const nx = pos.x + vel.x * dt, nz = pos.z + vel.y * dt;
    let moved = 0;
    const mv = roomScene ? (a, b, c, d) => room.canMove(a, b, c, d, pos.y) : (a, b, c, d) => canMove(a, b, c, d, air ? pos.y : undefined);
    if (!chat.hidden) vel.set(0, 0);
    else if (mv(pos.x, pos.z, nx, nz)) { moved = Math.hypot(nx - pos.x, nz - pos.z); pos.x = nx; pos.z = nz; }
    else if (mv(pos.x, pos.z, nx, pos.z)) { moved = Math.abs(nx - pos.x); pos.x = nx; vel.y *= 0.5; }
    else if (mv(pos.x, pos.z, pos.x, nz)) { moved = Math.abs(nz - pos.z); pos.z = nz; vel.x *= 0.5; }
    else { vel.set(0, 0); if (path) { path = null; marker.visible = false; } }
    // 圖資館：靠近大門自動門打開，走到門口就進館；館內走回門口就出來
    if (roomScene) {
      room.update(dt, now, pos.x, pos.z);
      if (room.atExit(pos.x, pos.z, pos.y) && vel.y > 0.3) leaveRoom();
    } else {
      let far = true;
      for (const E of ENTS) {
        const d = Math.hypot(pos.x - E.door.x, pos.z - E.door.z), sameFloor = Math.abs(pos.y - E.door.y) < 1.2;
        E.setDoorOpen(d < 6 && sameFloor ? 1 : 0, dt);
        if (d <= 3) far = false;
        if (d < 1.6 && sameFloor && !doorLock && moved > 0) { doorLock = true; enterRoom(E); break; }
      }
      if (far) doorLock = false;
    }
    const gy = roomScene ? room.heightAt(pos.x, pos.z, pos.y) : walkY(pos.x, pos.z);
    if (air) {   // 跳起來：重力拉回，碰到地面就落地
      vy -= GRAV * dt; pos.y += vy * dt;
      if (pos.y <= gy && vy < 0) { pos.y = gy; air = false; vy = 0; }
    } else pos.y += (gy - pos.y) * (1 - Math.exp(-dt * 18));
    // 轉身、擺手擺腳
    const speed = moved / Math.max(dt, 1e-4);
    if (speed > 0.2) {
      const want = Math.atan2(vel.x, vel.y);
      let d = want - heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      heading += d * (1 - Math.exp(-dt * 12));
    }
    phase += dt * speed * 2.6;
    const amp = Math.min(1, speed / WALK) * (speed > RUN * 0.7 ? 0.95 : 0.6);
    {   // 小沙彌走路：鞋尖前後、袍子左右擺、手上的書或合掌跟著輕輕上下
      const u = novices[novice].userData;
      if (u.feet.length) { u.feet[0].position.z = 0.12 + Math.sin(phase) * 0.07 * amp; u.feet[1].position.z = 0.12 - Math.sin(phase) * 0.07 * amp; }
      u.body.rotation.z = Math.sin(phase) * 0.05 * amp;
      u.props.position.y = Math.abs(Math.sin(phase)) * 0.012 * amp;
      u.head.rotation.z = Math.sin(phase) * 0.04 * amp;
      if (u.limbs) {   // 校長：手腳前後擺
        const { legL, legR, armL, armR } = u.limbs;
        legL.rotation.x = Math.sin(phase) * amp; legR.rotation.x = -Math.sin(phase) * amp;
        armL.rotation.x = -Math.sin(phase) * amp * 0.8; armR.rotation.x = Math.sin(phase) * amp * 0.8;
        armL.rotation.z = 0.08; armR.rotation.z = -0.08;
      }
      if (u.chibi) { chibiPose(u.chibi, phase, amp); novices[u.chibi].rotation.z = Math.sin(phase) * 0.08 * amp; }
    }
    hero.position.set(pos.x, pos.y + Math.abs(Math.cos(phase)) * 0.035 * amp, pos.z);
    hero.rotation.y = heading;
    // 跟著走路時，鏡頭慢慢轉到人物背後（使用者剛轉過視角就先不動）
    if (speed > 0.5 && now - lastUser > 2500 && (path || joy.on || keys.size)) {
      let d = heading + Math.PI - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (path || Math.abs(d) < 2.2) yaw += d * (1 - Math.exp(-dt * (path ? 1.6 : 0.6)));
    }
    // 鏡頭：在人物後上方，被建物擋住就拉近
    camTgt.set(pos.x, pos.y + AVATAR_EYE[novice], pos.z);
    let dd = dist;
    const cp = Math.max(pitch, CAM_LOW), lookUp = Math.max(0, CAM_LOW - pitch);
    const ox = Math.sin(yaw) * Math.cos(cp), oy = Math.sin(cp), oz = Math.cos(yaw) * Math.cos(cp);
    for (let t = 0.6; t <= dist && !roomScene; t += 0.4) {
      const x = camTgt.x + ox * t, y = camTgt.y + oy * t, z = camTgt.z + oz * t, kk = idx(x, z);
      const code = kk >= 0 ? grid[kk] : 0;
      if ((code >= BLD && y < tops[code - BLD] + 0.5) || y < groundY(x, z) + 0.3) { dd = Math.max(1.2, t - 0.5); break; }
    }
    camWant.set(camTgt.x + ox * dd, camTgt.y + oy * dd, camTgt.z + oz * dd);
    if (roomScene) room.clampCam(camWant, pos.y);
    else camWant.y = Math.max(camWant.y, walkY(camWant.x, camWant.z) + 0.35);
    if (intro) {
      const t = Math.min(1, (now - intro.t0) / 1300), e = t * t * (3 - 2 * t);
      camera.position.lerpVectors(intro.pos, camWant, e);
      controls.target.lerpVectors(intro.tgt, camTgt, e);
      if (t === 1) intro = null;
    } else {
      camera.position.copy(camWant);
      controls.target.copy(camTgt);
    }
    if (lookUp > 0) {   // 抬頭：視線從人物頭部再往上轉
      const hd = Math.hypot(camTgt.x - camera.position.x, camTgt.z - camera.position.z) || 1;
      camera.lookAt(camTgt.x, camTgt.y + Math.tan(Math.min(lookUp, 1.35)) * hd, camTgt.z);
    } else camera.lookAt(controls.target);
    if (roomScene) {   // 館內：只看服務台
      if (marker.visible) marker.rotation.z += dt;
      const na = room.nearCounter(pos.x, pos.z, pos.y) ? openChat : null;
      if (na !== nearAction) {
        nearAction = na;
        nearBtn.hidden = !na;
        if (na) nearBtn.innerHTML = `<b>${site.btn}</b><span>問問題${coarse ? '' : '（Enter）'}</span>`;
      }
      trailBtn.hidden = true;
      return;
    }
    sky.position.copy(camera.position);
    // 陰影只算人物附近，比較清楚
    sun.target.position.set(pos.x, pos.y, pos.z);
    sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 700);
    sun.target.updateMatrixWorld();
    updateNearTrees();
    seeThrough();
    updateGrass();
    grass.visible = true;
    for (const ns of nearSets) ns.near.visible = ns.set.mesh.visible;
    if (marker.visible) marker.rotation.z += dt;
    // 附近的地標、步道
    let np = null, nd = Infinity;
    for (const p of places) {
      const d = Math.hypot(p.x - pos.x, p.z - pos.z), R = p.osm ? 45 : 30;
      if (d < R && d < nd) { nd = d; np = p; }
    }
    if (np !== nearPlace) {
      nearPlace = np;
      nearBtn.hidden = !np;
      if (np) nearBtn.innerHTML = `<b>${np.name}</b><span>看照片與介紹${coarse ? '' : '（Enter）'}</span>`;
    }
    trailBtn.hidden = !(pathLabel !== 'trail' || !path) || !nearestTrail();
  }

  function beforeStyle() { if (state.active) restoreTrees(); }
  function afterStyle() { if (state.active) { snapshotTrees(); updateNearTrees(true); applyFog(); } }
  function faceNorth() { yaw = 0; lastUser = performance.now(); }

  return Object.assign(state, { enter, exit, update, teleport, goTo, enterRoom, beforeStyle, afterStyle, faceNorth, walkY, canMove, ents: ENTS, get pos() { return pos; } });
}
