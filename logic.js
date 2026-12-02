'use strict';
// 다리 잇기: 규칙과 풀이기 (화면 없음). 전역 LOGIC_BR + module.exports
// 레벨: { n, isl: [[행, 열, 숫자], ...] (위→아래, 왼→오 순서), sol: [[섬a, 섬b, 개수], ...] }
const LOGIC_BR = (() => {
  // 섬 사이에 놓을 수 있는 자리(다리 후보): 가로·세로로 바로 이웃한 섬끼리
  function edgesOf(level) {
    const isl = level.isl, n = level.n, edges = [], at = new Map();
    isl.forEach((x, i) => at.set(x[0] * 100 + x[1], i));
    isl.forEach((x, i) => {
      for (let c = x[1] + 1; c < n; c++) { const j = at.get(x[0] * 100 + c); if (j !== undefined) { edges.push({ a: i, b: j, h: true }); break; } }
      for (let r = x[0] + 1; r < n; r++) { const j = at.get(r * 100 + x[1]); if (j !== undefined) { edges.push({ a: i, b: j, h: false }); break; } }
    });
    return edges;
  }
  // 두 자리가 서로 가로지르는가
  function crosses(level, e, f) {
    if (e.h === f.h) return false;
    const H = e.h ? e : f, V = e.h ? f : e, I = level.isl;
    const r = I[H.a][0], c1 = I[H.a][1], c2 = I[H.b][1], c = I[V.a][1], r1 = I[V.a][0], r2 = I[V.b][0];
    return c1 < c && c < c2 && r1 < r && r < r2;
  }
  function crossLists(level, edges) {
    return edges.map((e, i) => edges.map((f, j) => (j !== i && crosses(level, e, f) ? j : -1)).filter((j) => j >= 0));
  }
  // 정답을 자리 번호 기준 개수 배열로
  function solCounts(level, edges) {
    const cnt = edges.map(() => 0);
    for (const [a, b, k] of level.sol) {
      const i = edges.findIndex((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
      if (i >= 0) cnt[i] = k;
    }
    return cnt;
  }

  function newGame(level) {
    const edges = edgesOf(level);
    return { level, edges, cross: crossLists(level, edges), cnt: edges.map(() => 0), hist: [], want: solCounts(level, edges) };
  }
  function degrees(st) {
    const d = st.level.isl.map(() => 0);
    st.edges.forEach((e, i) => { d[e.a] += st.cnt[i]; d[e.b] += st.cnt[i]; });
    return d;
  }
  // 섬 하나의 상태: low(모자람) ok(맞음) over(넘침)
  function status(st, i, deg) {
    const d = (deg || degrees(st))[i], need = st.level.isl[i][2];
    return d === need ? 'ok' : d > need ? 'over' : 'low';
  }
  function connected(st) {
    const m = st.level.isl.length; if (!m) return true;
    const p = Array.from({ length: m }, (_, i) => i);
    const f = (x) => { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
    st.edges.forEach((e, i) => { if (st.cnt[i] > 0) p[f(e.a)] = f(e.b); });
    const r = f(0); for (let i = 1; i < m; i++) if (f(i) !== r) return false;
    return true;
  }
  function isWon(st) {
    const d = degrees(st);
    return st.level.isl.every((x, i) => d[i] === x[2]) && connected(st);
  }
  // 자리 e 의 다리를 0→1→2→0 으로 돌린다. 다른 다리와 겹치면 못 놓는다
  function cycle(st, e) {
    const from = st.cnt[e], to = (from + 1) % 3;
    if (from === 0 && st.cross[e].some((j) => st.cnt[j] > 0)) return { ok: false, why: 'cross' };
    st.cnt[e] = to; st.hist.push({ e, from });
    return { ok: true, from, to };
  }
  function undo(st) {
    const h = st.hist.pop(); if (!h) return false;
    st.cnt[h.e] = h.from; return true;
  }
  function reset(st) { st.cnt.fill(0); st.hist.length = 0; }
  // 힌트: 틀리게 놓은 곳이 있으면 거기부터, 없으면 모자란 곳 하나
  function hint(st) {
    let e = st.cnt.findIndex((c, i) => c > st.want[i]);
    if (e < 0) e = st.cnt.findIndex((c, i) => c < st.want[i]);
    return e < 0 ? null : { e, want: st.want[e], cnt: st.cnt[e] };
  }

  // 풀이기: 답의 개수를 cap 까지 센다 (레벨이 답 하나뿐인지 확인하는 데 씀)
  function solve(level, cap = 2) {
    const edges = edgesOf(level), cross = crossLists(level, edges), I = level.isl, m = I.length;
    const cnt = edges.map(() => 0), deg = I.map(() => 0), rem = I.map(() => 0);
    edges.forEach((e) => { rem[e.a] += 2; rem[e.b] += 2; });
    const sols = [];
    const ok = (i) => deg[i] <= I[i][2] && deg[i] + rem[i] >= I[i][2];
    const conn = () => {
      const p = Array.from({ length: m }, (_, i) => i), f = (x) => { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
      edges.forEach((e, i) => { if (cnt[i] > 0) p[f(e.a)] = f(e.b); });
      const r = f(0); for (let i = 1; i < m; i++) if (f(i) !== r) return false;
      return true;
    };
    function go(k) {
      if (sols.length >= cap) return;
      if (k === edges.length) {
        if (I.every((x, i) => deg[i] === x[2]) && conn()) sols.push(cnt.slice());
        return;
      }
      const e = edges[k];
      rem[e.a] -= 2; rem[e.b] -= 2;
      for (let v = 0; v <= 2 && sols.length < cap; v++) {
        if (v > 0 && cross[k].some((j) => j < k && cnt[j] > 0)) break;
        cnt[k] = v; deg[e.a] += v; deg[e.b] += v;
        if (ok(e.a) && ok(e.b)) go(k + 1);
        deg[e.a] -= v; deg[e.b] -= v; cnt[k] = 0;
      }
      rem[e.a] += 2; rem[e.b] += 2;
    }
    go(0);
    return { count: sols.length, first: sols[0] || null, edges };
  }

  return { edgesOf, crosses, newGame, degrees, status, connected, isWon, cycle, undo, reset, hint, solve, solCounts };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LOGIC_BR;
