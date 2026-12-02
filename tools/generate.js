'use strict';
// 레벨 만들기: node tools/generate.js  → levels.js 를 새로 쓴다 (고정 난수라 매번 같은 결과)
// 방법: 섬을 하나씩 붙여 가며 '정답 다리'를 먼저 그린 뒤 숫자를 세고, 풀이기로 답이 딱 하나인 판만 고른다.
const fs = require('fs'), path = require('path');
const L = require('../logic.js');
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// [판 크기, 섬 수] — 쉬운 것부터
const SPECS = [
  [5, 4], [5, 5], [5, 5], [5, 6], [5, 6],
  [6, 6], [6, 7], [6, 8], [6, 8], [6, 9],
  [7, 8], [7, 9], [7, 10], [7, 11], [7, 12],
  [8, 10], [8, 12], [8, 13], [8, 14], [8, 16],
  [9, 12], [9, 14], [9, 16], [9, 18], [9, 20],
  [9, 20], [9, 22], [9, 23], [9, 24], [9, 26],
];
const DR = [[0, 1], [1, 0], [0, -1], [-1, 0]];

function attempt(n, T, rnd) {
  const kind = Array.from({ length: n }, () => Array(n).fill(0)); // 0 빈칸, 1 섬, 2 다리
  const isl = [], tree = [];
  const free = (r, c) => r >= 0 && c >= 0 && r < n && c < n && kind[r][c] === 0;
  const nearIsland = (r, c, ex) => DR.some(([dr, dc]) => { const a = r + dr, b = c + dc; return a >= 0 && b >= 0 && a < n && b < n && kind[a][b] === 1 && !(ex && ex[0] === a && ex[1] === b); });
  const r0 = Math.floor(rnd() * n), c0 = Math.floor(rnd() * n);
  kind[r0][c0] = 1; isl.push([r0, c0]);
  for (let tries = 0; isl.length < T && tries < 400; tries++) {
    const i = Math.floor(rnd() * isl.length), [dr, dc] = DR[Math.floor(rnd() * 4)];
    const len = 2 + Math.floor(rnd() * Math.min(4, n - 2));
    const [r, c] = isl[i];
    let good = true;
    for (let s = 1; s < len && good; s++) if (!free(r + dr * s, c + dc * s)) good = false;
    const tr = r + dr * len, tc = c + dc * len;
    if (!good || !free(tr, tc) || nearIsland(tr, tc, [r, c])) continue;
    for (let s = 1; s < len; s++) kind[r + dr * s][c + dc * s] = 2;
    kind[tr][tc] = 1; isl.push([tr, tc]); tree.push([i, isl.length - 1, rnd() < 0.4 ? 2 : 1]);
  }
  if (isl.length < T) return null;
  // 여분의 다리(고리)
  const order = isl.map((x, i) => [x[0], x[1], i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const idx = new Map(order.map((x, k) => [x[2], k]));
  const sorted = order.map((x) => [x[0], x[1], 0]);
  const probe = { n, isl: sorted };
  const sol = new Map();
  tree.forEach(([a, b, k]) => { const x = idx.get(a), y = idx.get(b); sol.set(Math.min(x, y) + ',' + Math.max(x, y), k); });
  for (const e of L.edgesOf(probe)) {
    const key = Math.min(e.a, e.b) + ',' + Math.max(e.a, e.b);
    if (sol.has(key) || rnd() > 0.55) continue;
    const [r1, c1] = sorted[e.a], [r2, c2] = sorted[e.b];
    let clear = true;
    if (e.h) { for (let c = c1 + 1; c < c2; c++) if (kind[r1][c] !== 0) clear = false; }
    else { for (let r = r1 + 1; r < r2; r++) if (kind[r][c1] !== 0) clear = false; }
    if (!clear) continue;
    if (e.h) for (let c = c1 + 1; c < c2; c++) kind[r1][c] = 2; else for (let r = r1 + 1; r < r2; r++) kind[r][c1] = 2;
    sol.set(key, rnd() < 0.25 ? 2 : 1);
  }
  const solArr = [...sol].map(([k, v]) => { const [a, b] = k.split(',').map(Number); return [a, b, v]; });
  const deg = sorted.map(() => 0);
  solArr.forEach(([a, b, k]) => { deg[a] += k; deg[b] += k; });
  const level = { n, isl: sorted.map((x, i) => [x[0], x[1], deg[i]]), sol: solArr };
  if (deg.some((d) => d > 8)) return null;
  return level;
}

const levels = [];
SPECS.forEach(([n, T], li) => {
  const rnd = mulberry32(1000 + li * 7919);
  let best = null, tries = 0;
  const t0 = Date.now();
  while (!best && tries < 30000 && Date.now() - t0 < 60000) {
    tries++;
    const lv = attempt(n, T, rnd); if (!lv) continue;
    if (!lv.sol.some(([, , k]) => k === 2) && li < 3) continue;   // 처음 몇 판에는 두 줄 다리가 있게
    if (L.solve(lv, 2).count === 1) best = lv;
  }
  if (!best) { console.error('level', li + 1, 'failed', n, T, tries); process.exit(1); }
  console.log(li + 1, n + 'x' + n, best.isl.length + ' islands', tries + ' tries');
  levels.push(best);
});
const text = "'use strict';\n// 자동 생성: node tools/generate.js (직접 고치지 않는다). 모든 레벨은 답이 하나뿐인 것을 풀이기로 확인했다.\nconst LEVELS_BR = " + JSON.stringify(levels).replace(/\],\{/g, '],\n{').replace(/^\[/, '[\n').replace(/\}\]$/, '}\n]') + ";\nif (typeof module !== 'undefined' && module.exports) module.exports = LEVELS_BR;\n";
fs.writeFileSync(path.join(__dirname, '..', 'levels.js'), text);
