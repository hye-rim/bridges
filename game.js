'use strict';
// 오락실 튜토리얼이 '진짜로 일어난 일'을 알아채는 신호 (arcade/public/tutorial.js 가 듣는다. 튜토리얼이 아니면 아무도 안 듣는다)
const tutorialSignal = (type) => window.dispatchEvent(new CustomEvent('arcade:tutorial', { detail: { type } }));

// 다리 잇기: 화면·입력·소리. 규칙은 logic.js (LOGIC_BR), 레벨은 levels.js (LEVELS_BR)
(() => {
const L = LOGIC_BR, LEVELS = LEVELS_BR;
const $ = (id) => document.getElementById(id);
const TUT = /[?&]tutorial=1/.test(location.search);
const DONE_KEY = 'bridgesDone', CLEARED_KEY = 'bridgesCleared', LAST_KEY = 'bridgesLast', MUTE_KEY = 'bridgesMuted';
const store = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
let done = (() => { try { const o = JSON.parse(store.get(DONE_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (_) { return {}; } })();
let last = Math.min(LEVELS.length - 1, Math.max(0, Number(store.get(LAST_KEY)) || 0));
let muted = store.get(MUTE_KEY) === '1';
const clearedCount = () => Object.keys(done).filter((k) => LEVELS[k]).length;

// ---------- 소리 ----------
let audio = null;
function tone(freq, dur, type = 'sine', vol = 0.08, slide = 0) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch (_) {}
}
const seq = (notes, step, type = 'triangle', vol = 0.09) => notes.forEach((f, i) => setTimeout(() => tone(f, step * 0.0009, type, vol), i * step));
const sfx = { pick: () => tone(640, 0.04, 'triangle', 0.05), one: () => tone(420, 0.08, 'triangle', 0.09), two: () => tone(560, 0.09, 'triangle', 0.09), off: () => tone(300, 0.07, 'triangle', 0.06), bad: () => tone(160, 0.14, 'square', 0.06), hint: () => seq([700, 880], 90, 'sine', 0.07), undo: () => tone(380, 0.07, 'sine', 0.05, -120), win: () => seq([523, 659, 784, 1046, 1318], 110) };

// ---------- 상태 ----------
let level = last, st = L.newGame(LEVELS[level]), sel = null, hintE = null, hints = 0, playing = false, solvedShown = false, msgTimer = 0;
const setMsg = (t) => { $('msg').innerHTML = t; };
const flash = (t) => { setMsg(t); clearTimeout(msgTimer); msgTimer = setTimeout(() => setMsg(''), 2200); };
const showOverlay = (html) => { $('overlay').innerHTML = html; $('overlay').classList.remove('hidden'); };
const hideOverlay = () => $('overlay').classList.add('hidden');
const overlayOpen = () => !$('overlay').classList.contains('hidden');

function loadLevel(i) {
  level = i; last = i; store.set(LAST_KEY, String(i));
  st = L.newGame(LEVELS[i]); sel = null; hintE = null; hints = 0; playing = true; solvedShown = false;
  hideOverlay(); setMsg(''); render();
}

// ---------- 그리기 ----------
const CELL = 100, P = (v) => v * CELL + CELL / 2;
function render() {
  const lv = st.level, n = lv.n, I = lv.isl, deg = L.degrees(st), W = n * CELL;
  let s = `<svg viewBox="0 0 ${W} ${W}" xmlns="http://www.w3.org/2000/svg">`;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) s += `<circle cx="${P(c)}" cy="${P(r)}" r="3.5" fill="rgba(255,255,255,.13)"/>`;
  // 다리
  st.edges.forEach((e, k) => {
    const a = I[e.a], b = I[e.b], x1 = P(a[1]), y1 = P(a[0]), x2 = P(b[1]), y2 = P(b[0]), cnt = st.cnt[k];
    if (hintE && hintE.e === k) s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ff5fa2" stroke-width="16" stroke-dasharray="14 12" stroke-linecap="round" opacity=".9"/>`;
    const col = '#ffe9a8';
    if (cnt === 1) s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="9" stroke-linecap="round"/>`;
    else if (cnt === 2) {
      const dx = e.h ? 0 : 9, dy = e.h ? 9 : 0;
      s += `<line x1="${x1 - dx}" y1="${y1 - dy}" x2="${x2 - dx}" y2="${y2 - dy}" stroke="${col}" stroke-width="7" stroke-linecap="round"/><line x1="${x1 + dx}" y1="${y1 + dy}" x2="${x2 + dx}" y2="${y2 + dy}" stroke="${col}" stroke-width="7" stroke-linecap="round"/>`;
    }
    // 누르기 쉽게 투명한 굵은 선 (섬 근처는 섬이 우선)
    s += `<line class="hit" data-e="${k}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="44"/>`;
  });
  // 고른 섬과 이어질 수 있는 섬에 점선 고리
  const cand = new Set();
  if (sel !== null) st.edges.forEach((e) => { if (e.a === sel) cand.add(e.b); else if (e.b === sel) cand.add(e.a); });
  I.forEach((x, i) => {
    const stt = L.status(st, i, deg), fill = stt === 'ok' ? '#b8f2c4' : stt === 'over' ? '#ffb3b3' : '#fff';
    const isSel = sel === i;
    if (cand.has(i)) s += `<circle class="cand" cx="${P(x[1])}" cy="${P(x[0])}" r="46" fill="none" stroke="#ffd23f" stroke-width="5" stroke-dasharray="9 8"/>`;
    if (hintE && (st.edges[hintE.e].a === i || st.edges[hintE.e].b === i)) s += `<circle cx="${P(x[1])}" cy="${P(x[0])}" r="47" fill="none" stroke="#ff5fa2" stroke-width="6"/>`;
    s += `<g class="isl" data-i="${i}"><circle cx="${P(x[1])}" cy="${P(x[0])}" r="38" fill="${fill}" stroke="${isSel ? '#ffd23f' : '#12303f'}" stroke-width="${isSel ? 9 : 6}"/><text class="num" x="${P(x[1])}" y="${P(x[0]) + 3}">${x[2]}</text></g>`;
  });
  s += '</svg>';
  $('board').innerHTML = s;
  $('lvNo').textContent = level + 1;
  $('okCnt').textContent = I.filter((_, i) => L.status(st, i, deg) === 'ok').length;
  $('allCnt').textContent = I.length;
}

// ---------- 입력 ----------
function edgeBetween(a, b) { return st.edges.findIndex((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a)); }
function doCycle(e) {
  const r = L.cycle(st, e);
  if (!r.ok) { sfx.bad(); flash('다른 다리와 <b>겹쳐요</b>. 겹치지 않게 이어야 해요.'); return; }
  hintE = null; setMsg('');
  if (r.to === 1) { sfx.one(); tutorialSignal('bridge'); } else if (r.to === 2) { sfx.two(); tutorialSignal('double'); } else { sfx.off(); tutorialSignal('remove'); }
  render();
  if (L.isWon(st)) { solvedShown = true; setTimeout(onClear, 450); }   // 이기는 순간 바로 잠가서, 클리어 창이 뜨기 전에 더 눌러 판이 바뀌지 않게
}
function onIsland(i) {
  if (!playing || solvedShown) return;
  if (sel === null) { sel = i; sfx.pick(); tutorialSignal('select'); render(); return; }
  if (sel === i) { sel = null; render(); return; }
  const e = edgeBetween(sel, i);
  if (e < 0) { sel = i; sfx.pick(); tutorialSignal('select'); render(); return; }   // 이을 수 없는 섬이면 그 섬을 새로 고른다
  doCycle(e);
}
function onBridge(e) { if (playing && !solvedShown) doCycle(e); }
$('board').addEventListener('click', (ev) => {
  const isl = ev.target.closest('[data-i]'), hit = ev.target.closest('[data-e]');
  if (isl) onIsland(Number(isl.dataset.i));
  else if (hit) onBridge(Number(hit.dataset.e));
  else if (sel !== null) { sel = null; render(); }
});
function undo() {
  if (!playing || solvedShown || !L.undo(st)) return;
  hintE = null; sfx.undo(); tutorialSignal('undo'); render();
}
function restart() {
  if (!playing || solvedShown) return;
  loadLevel(level); tutorialSignal('restart');
}
function hint() {
  if (!playing || solvedShown) return;
  const h = L.hint(st); if (!h) return;
  hintE = h; hints++; sfx.hint(); tutorialSignal('hint'); render();
  const word = h.want === 0 ? '이 다리는 <b>없애야</b> 해요' : h.want === 1 ? (h.cnt === 2 ? '이 사이는 <b>한 줄</b>이면 돼요' : '이 사이에 <b>한 줄</b>을 이어요') : '이 사이에 <b>두 줄</b>을 이어요';
  setMsg('💡 ' + word + ' (분홍 점선)');
}
const starsFor = () => (hints === 0 ? 3 : hints <= 2 ? 2 : 1);

// ---------- 창 ----------
function onClear() {
  if (!L.isWon(st)) return;
  solvedShown = true; sfx.win(); tutorialSignal('clear');
  const stars = starsFor(), prev = done[level];
  const best = !prev || stars > prev.stars;
  if (best) { done[level] = { stars }; store.set(DONE_KEY, JSON.stringify(done)); }
  store.set(CLEARED_KEY, String(clearedCount()));
  const lastLevel = level === LEVELS.length - 1;
  showOverlay(`
    <h2>다리를 다 이었어요! 🌉</h2>
    <div class="stars">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
    <p>${hints ? `힌트 ${hints}번 사용` : '힌트 없이 풀었어요!'}${best && prev ? '<br>🏆 내 최고 기록!' : ''}</p>
    <p style="font-size:12.5px">${stars === 3 ? '대단해요!' : '힌트 없이 풀면 ⭐ 세 개예요'}</p>
    <div class="col">${lastLevel ? '<p>모든 단계를 깼어요! 🏆</p>' : '<button id="nextBtn">다음 단계 ▶</button>'}<button id="againBtn" class="sub">다시 하기</button><button id="listBtn" class="sub">단계 선택</button></div>`);
  $('nextBtn') && ($('nextBtn').onclick = () => loadLevel(level + 1));
  $('againBtn').onclick = () => loadLevel(level);
  $('listBtn').onclick = showLevels;
}
function showLevels() {
  playing = false; solvedShown = false;
  showOverlay(`
    <h2>단계 선택</h2>
    <p>깬 단계 <b>${clearedCount()}</b> / ${LEVELS.length}</p>
    <div class="levels">${LEVELS.map((lv, i) => `<button data-i="${i}" class="${done[i] ? 'done' : ''}${i === last ? ' cur' : ''}">${i + 1}<small>${done[i] ? '⭐'.repeat(done[i].stars) : `${lv.n}×${lv.n}`}</small></button>`).join('')}</div>
    <button id="backBtn" class="sub">닫기</button>`);
  document.querySelectorAll('#overlay .levels button').forEach((b) => { b.onclick = () => loadLevel(Number(b.dataset.i)); });
  $('backBtn').onclick = () => { playing = true; hideOverlay(); };
}
const RULES = `<div class="card2" style="font-size:13px">🏝️ 섬을 눌러 고른 뒤, 이웃한 섬을 눌러 <b>다리</b>를 이어요<br>🔁 같은 곳을 또 누르면 <b>한 줄 → 두 줄 → 없음</b><br>🔢 섬의 숫자 = 그 섬에 닿은 다리 수<br>🚫 다리는 서로 <b>겹치면</b> 안 돼요<br>🌐 모든 섬이 <b>하나로 이어져야</b> 해요</div>`;
function showTitle() {
  playing = false;
  const next = Math.min(LEVELS.length - 1, last);
  showOverlay(`
    <h1>다리 잇기</h1>
    <p>섬 사이에 <b>다리</b>를 놓아 모두 이어요!</p>
    ${RULES}
    <p style="font-size:12.5px">⭐ 힌트 없이 풀면 별 세 개!</p>
    <div class="col"><button id="startBtn">${clearedCount() ? '이어서 하기' : '시작하기'}<small>${next + 1}단계 · 깬 단계 ${clearedCount()}/${LEVELS.length}</small></button><button id="listBtn" class="sub">단계 선택</button></div>`);
  $('startBtn').onclick = () => loadLevel(TUT ? 0 : next);
  $('listBtn').onclick = showLevels;
}
function showHelp() {
  const was = playing; playing = false;
  showOverlay(`<h2>규칙</h2>${RULES}<button id="backBtn">닫기</button>`);
  $('backBtn').onclick = () => { playing = was; hideOverlay(); };
}
function toggleMute() { muted = !muted; store.set(MUTE_KEY, muted ? '1' : '0'); $('muteBtn').textContent = muted ? '🔇' : '🔊'; }

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'z' || e.key === 'Z') undo();
  else if (e.key === 'r' || e.key === 'R') restart();
  else if (e.key === 'h' || e.key === 'H') hint();
  else if (e.key === 'm' || e.key === 'M') toggleMute();
});
$('undoBtn').onclick = (e) => { e.currentTarget.blur(); undo(); };
$('restartBtn').onclick = (e) => { e.currentTarget.blur(); restart(); };
$('hintBtn').onclick = (e) => { e.currentTarget.blur(); hint(); };
$('menuBtn').onclick = (e) => { e.currentTarget.blur(); if (!overlayOpen()) showLevels(); };
$('helpBtn').onclick = (e) => { e.currentTarget.blur(); if (!overlayOpen()) showHelp(); };
$('muteBtn').onclick = (e) => { e.currentTarget.blur(); toggleMute(); };
$('muteBtn').textContent = muted ? '🔇' : '🔊';

/* @test-hooks:start */
window.__br = { get st() { return st; }, get level() { return level; }, get sel() { return sel; }, onIsland, onBridge, loadLevel, undo, hint, render, get done() { return done; } };
/* @test-hooks:end */

render(); showTitle();
})();
