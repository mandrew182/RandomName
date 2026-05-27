'use strict';

/* ── State ────────────────────────────────────────────────────────── */

const state = {
  all: [],      // full player list (persisted)
  active: [],   // players still in current game
  round: 1,
  busy: false
};

/* ── Persistence ──────────────────────────────────────────────────── */

function load() {
  try { state.all = JSON.parse(localStorage.getItem('fg_players') || '[]'); }
  catch { state.all = []; }
}

function save() {
  localStorage.setItem('fg_players', JSON.stringify(state.all));
}

/* ── DOM helpers ──────────────────────────────────────────────────── */

const $ = id => document.getElementById(id);

function esc(s) {
  return String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $(id).classList.add('active');
}

function showPhase(id) {
  document.querySelectorAll('#game-screen .phase').forEach(p => p.classList.add('hidden'));
  $(`${id}-phase`).classList.remove('hidden');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ── Speech ───────────────────────────────────────────────────────── */

function speakNow(text) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'uk-UA';
  u.rate = 0.82;
  // iOS requires a tiny delay after cancel()
  setTimeout(() => speechSynthesis.speak(u), 60);
}

function speakWait(text) {
  return new Promise(resolve => {
    if (!window.speechSynthesis) { resolve(); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'uk-UA';
    u.rate = 0.82;
    u.onend = u.onerror = resolve;
    setTimeout(() => speechSynthesis.speak(u), 60);
  });
}

/* ── Setup screen ─────────────────────────────────────────────────── */

function renderSetup() {
  const list = $('players-list');
  list.innerHTML = state.all.map((name, i) => `
    <div class="p-item">
      <span class="p-item-name">${esc(name)}</span>
      <button class="p-item-del" data-i="${i}" aria-label="Видалити ${esc(name)}">✕</button>
    </div>
  `).join('');

  list.querySelectorAll('.p-item-del').forEach(btn =>
    btn.addEventListener('click', () => delPlayer(+btn.dataset.i))
  );

  $('start-btn').disabled = state.all.length < 2;
}

function addPlayer() {
  const input = $('player-input');
  const name = input.value.trim();
  if (!name) return;

  if (state.all.some(n => n.toLowerCase() === name.toLowerCase())) {
    input.classList.remove('shake');
    void input.offsetWidth;
    input.classList.add('shake');
    return;
  }

  state.all.push(name);
  save();
  input.value = '';
  input.focus();
  renderSetup();
}

function delPlayer(i) {
  state.all.splice(i, 1);
  save();
  renderSetup();
}

/* ── Game ─────────────────────────────────────────────────────────── */

function startGame() {
  state.active = [...state.all];
  state.round = 1;
  showScreen('game-screen');
  renderWaiting();
}

function renderWaiting() {
  state.busy = false;
  $('round-title').textContent = `Раунд ${state.round}`;
  $('chip-list').innerHTML = state.active
    .map(n => `<div class="chip">${esc(n)}</div>`)
    .join('');
  $('round-btn').disabled = false;
  showPhase('waiting');
}

async function startRound() {
  if (state.busy) return;
  state.busy = true;
  $('round-btn').disabled = true;

  await runCountdown();
  await revealPlayer();
}

const NUMS  = [5, 4, 3, 2, 1];
const WORDS = ["п'ять", 'чотири', 'три', 'два', 'один'];

async function runCountdown() {
  showPhase('countdown');
  const el = $('count-num');

  for (let i = 0; i < NUMS.length; i++) {
    el.textContent = NUMS[i];
    el.classList.remove('pop');
    void el.offsetWidth; // force reflow to restart animation
    el.classList.add('pop');

    speakNow(WORDS[i]); // fire-and-forget — overlaps with visual
    await sleep(920);
  }
}

async function revealPlayer() {
  const name = state.active[Math.floor(Math.random() * state.active.length)];

  showPhase('reveal');
  const nameEl = $('reveal-name');
  nameEl.textContent = name;
  nameEl.style.animation = 'none';
  void nameEl.offsetWidth; // restart animation each round
  nameEl.style.animation = '';

  await sleep(250);
  await speakWait(name);

  // Show eliminate buttons after voice finishes
  const list = $('elim-list');
  list.innerHTML = state.active
    .map(n => `<button class="elim-btn" data-name="${esc(n)}">${esc(n)}</button>`)
    .join('');

  list.querySelectorAll('.elim-btn').forEach(btn =>
    btn.addEventListener('click', () => eliminate(btn.dataset.name), { once: true })
  );
}

function eliminate(name) {
  state.active = state.active.filter(n => n !== name);
  state.round++;

  if (state.active.length === 1) {
    showWinner();
  } else {
    renderWaiting();
  }
}

async function showWinner() {
  const name = state.active[0];
  $('winner-name').textContent = name;
  // Restart animation
  $('winner-name').style.animation = 'none';
  void $('winner-name').offsetWidth;
  $('winner-name').style.animation = '';

  showPhase('winner');

  await sleep(500);
  await speakWait(`Переможець — ${name}!`);
}

function playAgain() {
  state.active = [...state.all];
  state.round = 1;
  renderWaiting();
}

function goToSetup() {
  showScreen('setup-screen');
  renderSetup();
}

/* ── Event wiring ─────────────────────────────────────────────────── */

$('player-input').addEventListener('keydown', e => e.key === 'Enter' && addPlayer());
$('add-btn').addEventListener('click', addPlayer);
$('start-btn').addEventListener('click', startGame);
$('round-btn').addEventListener('click', startRound);
$('back-btn').addEventListener('click', goToSetup);
$('again-btn').addEventListener('click', playAgain);
$('edit-btn').addEventListener('click', goToSetup);

/* ── iOS install hint ─────────────────────────────────────────────── */

if (
  /iPhone|iPad|iPod/.test(navigator.userAgent) &&
  window.navigator.standalone !== true
) {
  $('install-hint').classList.remove('hidden');
}

/* ── Service Worker ───────────────────────────────────────────────── */

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
}

/* ── Boot ─────────────────────────────────────────────────────────── */

load();
renderSetup();
