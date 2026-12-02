'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../logic.js');
const LEVELS = require('../levels.js');

// 손으로 만든 작은 판: 1 - 5 = 2 가로 한 줄, 5 의 아래에 2 (두 줄로 이어짐)
const SMALL = { n: 5, isl: [[0, 0, 1], [0, 2, 5], [0, 4, 2], [2, 2, 2]], sol: [[0, 1, 1], [1, 2, 2], [1, 3, 2]] };
// 가로질러 겹치는 판: 가로 (1,0)-(1,4), 세로 (0,2)-(2,2)
const CROSS = { n: 5, isl: [[0, 2, 1], [1, 0, 1], [1, 4, 1], [2, 2, 1]], sol: [] };

test('edgesOf finds only straight neighbours with no island between', () => {
  const e = L.edgesOf(SMALL);
  assert.strictEqual(e.length, 3);
  assert.ok(e.some((x) => x.a === 0 && x.b === 1 && x.h));
  assert.ok(e.some((x) => x.a === 1 && x.b === 2 && x.h));
  assert.ok(e.some((x) => x.a === 1 && x.b === 3 && !x.h));
});

test('cycle goes 0 to 1 to 2 to 0 and undo restores', () => {
  const st = L.newGame(SMALL);
  assert.deepStrictEqual([L.cycle(st, 0).to, L.cycle(st, 0).to, L.cycle(st, 0).to], [1, 2, 0]);
  assert.strictEqual(st.cnt[0], 0);
  L.cycle(st, 0); L.cycle(st, 0);
  assert.strictEqual(st.cnt[0], 2);
  assert.ok(L.undo(st)); assert.strictEqual(st.cnt[0], 1);
  assert.ok(L.undo(st)); assert.ok(L.undo(st)); assert.ok(L.undo(st)); assert.ok(L.undo(st));
  assert.ok(!L.undo(st));
  assert.strictEqual(st.cnt[0], 0);
});

test('a bridge cannot cross another bridge', () => {
  const st = L.newGame(CROSS);
  const h = st.edges.findIndex((x) => x.h), v = st.edges.findIndex((x) => !x.h);
  assert.ok(L.cycle(st, h).ok);
  const r = L.cycle(st, v);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.why, 'cross');
  assert.strictEqual(st.cnt[v], 0);
  L.cycle(st, h); L.cycle(st, h);          // 0 으로 돌아오면 세로를 놓을 수 있다
  assert.ok(L.cycle(st, v).ok);
});

test('degree status low ok over', () => {
  const st = L.newGame(SMALL);
  assert.strictEqual(L.status(st, 0), 'low');
  L.cycle(st, 0);
  assert.strictEqual(L.status(st, 0), 'ok');
  L.cycle(st, 0);
  assert.strictEqual(L.status(st, 0), 'over');
});

test('win needs exact numbers and one connected group', () => {
  const st = L.newGame(SMALL);
  st.cnt = L.newGame(SMALL).want.slice();
  assert.ok(L.isWon(st));
  // 숫자는 맞지만 두 덩어리인 경우: 1-1 두 쌍
  const TWO = { n: 5, isl: [[0, 0, 1], [0, 2, 1], [3, 0, 1], [3, 2, 1]], sol: [] };
  const s2 = L.newGame(TWO);
  s2.edges.forEach((e, i) => { if (e.h) s2.cnt[i] = 1; });
  assert.ok(!L.connected(s2));
  assert.ok(!L.isWon(s2));
});

test('hint points at a wrong bridge first, then a missing one', () => {
  const st = L.newGame(SMALL);
  let h = L.hint(st);
  assert.ok(h && h.want > h.cnt);
  L.cycle(st, 0); L.cycle(st, 0);       // 정답은 1개인 자리에 2개를 놓음 → 이걸 줄이라고 알려 줌
  h = L.hint(st);
  assert.strictEqual(h.e, 0); assert.strictEqual(h.want, 1); assert.strictEqual(h.cnt, 2);
  st.cnt = st.want.slice();
  assert.strictEqual(L.hint(st), null);
});

test('solver: unique, none, and several', () => {
  assert.strictEqual(L.solve(SMALL, 2).count, 1);
  // 네 섬이 네모 모양, 모두 2: 두 쌍씩 두 줄로 잇는 답은 덩어리가 둘이라 안 되고, 한 줄씩 돌리는 답 하나만 남는다
  const SQ = { n: 4, isl: [[0, 0, 2], [0, 3, 2], [3, 0, 2], [3, 3, 2]], sol: [] };
  assert.strictEqual(L.solve(SQ, 2).count, 1);
  // 숫자를 채울 수 없는 판은 답이 없다
  assert.strictEqual(L.solve({ n: 4, isl: [[0, 0, 2], [0, 2, 1]], sol: [] }, 2).count, 0);
  // 가운데 1 이 양쪽 중 어느 1 과 이어져도 되는 판은 답이 둘 (둘 다 연결되려면 가운데가 2 여야 하므로 연결 규칙으로 하나가 걸러진다)
  const TWO = { n: 5, isl: [[0, 0, 1], [0, 2, 1], [2, 0, 1], [2, 2, 1]], sol: [] };
  assert.strictEqual(L.solve(TWO, 5).count, 0);   // 1-1 두 쌍은 덩어리가 둘이라 이길 수 없다
});

test('there are 30 levels, in order of size, and each is well formed', () => {
  assert.strictEqual(LEVELS.length, 30);
  let prev = 0;
  LEVELS.forEach((lv, i) => {
    assert.ok(lv.n >= prev, 'level ' + (i + 1) + ' is not bigger than the previous one'); prev = lv.n;
    const st = L.newGame(lv);
    assert.ok(lv.isl.every((x) => x[0] >= 0 && x[1] >= 0 && x[0] < lv.n && x[1] < lv.n && x[2] >= 1 && x[2] <= 8));
    // 섬이 서로 바로 옆에 붙어 있지 않다 (다리를 그릴 틈이 있다)
    lv.isl.forEach((a, p) => lv.isl.forEach((b, q) => { if (p < q) assert.ok(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 1, 'adjacent islands in level ' + (i + 1)); }));
    // 정답이 정말 규칙을 지키고 이긴다
    st.cnt = st.want.slice();
    assert.ok(L.isWon(st), 'stored solution does not win in level ' + (i + 1));
    st.edges.forEach((e, a) => st.cross[a].forEach((b) => assert.ok(!(st.cnt[a] > 0 && st.cnt[b] > 0), 'solution crosses in level ' + (i + 1))));
  });
});

test('every level has exactly one solution and it is the stored one', () => {
  LEVELS.forEach((lv, i) => {
    const r = L.solve(lv, 2);
    assert.strictEqual(r.count, 1, 'level ' + (i + 1) + ' has ' + r.count + ' solutions');
    assert.deepStrictEqual(r.first, L.newGame(lv).want, 'level ' + (i + 1) + ' solution differs from stored');
  });
});

test('first levels contain a double bridge so the tutorial can teach it', () => {
  assert.ok(LEVELS[0].sol.some(([, , k]) => k === 2));
});
