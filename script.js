/* ================================================================
   Spinning Wheel — Pure JS (Canvas + Web Audio)
   Look and behaviour follow the LahLah Spin mobile app.
   ================================================================ */

const MIN_ENTRIES = 2;
const MAX_ENTRIES = 20;
const DEFAULT_ENTRIES = ['Pizza Night', 'Movie Marathon', 'Board Games', 'Karaoke', 'Road Trip'];
const COLORS = [
  '#f54269', '#ff9433', '#f7bd2b', '#4fc278',
  '#40b8d9', '#6673f2', '#b066ed', '#ff73b8'
];
const TAU = Math.PI * 2;
const SPIN_SECONDS = 5;
const SPIN_TURNS = 6;
const STORAGE_KEY = 'spinning-wheel';

// ── DOM References ──
const $ = id => document.getElementById(id);
const canvas       = $('wheel');
const ctx          = canvas.getContext('2d');
const pointerEl    = $('pointer');
const hubBtn       = $('hubBtn');
const textarea     = $('entries');
const counterEl    = $('counter');
const validationEl = $('validation');
const spinBtn      = $('spinBtn');
const shuffleBtn   = $('shuffleBtn');
const resetBtn     = $('resetBtn');
const restoreBtn   = $('restoreBtn');
const removeBtn    = $('removeBtn');
const resultEl     = $('result');
const soundToggle  = $('soundToggle');
const musicToggle  = $('musicToggle');
const partyToggle  = $('partyToggle');
const partyCvs     = $('confetti-canvas');
const partyCtx     = partyCvs.getContext('2d');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// ── State ──
let rotation = 0;        // radians, clockwise
let spinning = false;
let winner = null;       // { name, index } once the wheel has stopped
let removed = [];        // winners taken off the wheel

// ── Saved settings ──
function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch (e) {}
  textarea.value = typeof saved.entries === 'string' ? saved.entries : DEFAULT_ENTRIES.join('\n');
  removed = Array.isArray(saved.removed) ? saved.removed.filter(s => typeof s === 'string') : [];
  soundToggle.checked = saved.sound !== false;
  musicToggle.checked = saved.music !== false;
  partyToggle.checked = saved.party !== false;
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      entries: textarea.value,
      removed,
      sound: soundToggle.checked,
      music: musicToggle.checked,
      party: partyToggle.checked
    }));
  } catch (e) {}
}

// ── Helpers ──
function getEntries() {
  return textarea.value.split('\n').map(s => s.trim()).filter(Boolean);
}

function setEntries(entries) {
  textarea.value = entries.join('\n');
}

function canSpin(count) {
  return count >= MIN_ENTRIES && count <= MAX_ENTRIES;
}

/** Sync every control with the current state, then redraw and save. */
function refresh() {
  const entries = getEntries();
  const count = entries.length;
  const valid = canSpin(count);

  counterEl.textContent = `${count} / ${MAX_ENTRIES}`;
  counterEl.classList.toggle('invalid', !valid);
  validationEl.textContent =
    count < MIN_ENTRIES ? `Add at least ${MIN_ENTRIES} entries to spin.` :
    count > MAX_ENTRIES ? `Maximum ${MAX_ENTRIES} entries allowed.` : '';

  spinBtn.disabled = hubBtn.disabled = !valid || spinning;
  spinBtn.textContent = spinning ? 'Spinning…' : 'Spin the Wheel';
  hubBtn.classList.toggle('spinning', spinning);
  shuffleBtn.disabled = resetBtn.disabled = spinning;
  textarea.readOnly = spinning;

  restoreBtn.hidden = removed.length === 0;
  restoreBtn.disabled = spinning || count >= MAX_ENTRIES;
  restoreBtn.textContent = `Restore removed winners (${removed.length})`;
  restoreBtn.title = removed.join(', ');

  removeBtn.hidden = spinning || !winner;

  drawWheel(entries);
  save();
}

function showMessage(text) {
  resultEl.classList.remove('winner');
  resultEl.textContent = text;
}

function clearWinner(message = 'Press SPIN to pick a winner') {
  winner = null;
  showMessage(message);
}

// ── Draw Wheel ──
// Drawn once per change; spinning only rotates the canvas element, so text stays
// sharp and the animation stays smooth. Slices start at 12 o'clock, clockwise.
function pegsPerSlice(n) {
  return Math.max(1, Math.round(18 / n));
}

function sliceColor(i, n) {
  // Avoid the last slice matching the first one beside it.
  const clash = i === n - 1 && i > 0 && i % COLORS.length === 0;
  return COLORS[(clash ? i + 3 : i) % COLORS.length];
}

function fitLabel(text, maxWidth, size) {
  const setFont = s => { ctx.font = `700 ${s}px ui-rounded, 'SF Pro Rounded', 'Segoe UI', system-ui, sans-serif`; };
  setFont(size);
  const minSize = Math.min(size, 26);
  while (size > minSize && ctx.measureText(text).width > maxWidth) setFont(--size);
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && ctx.measureText(chars.join('') + '…').width > maxWidth) chars.pop();
  return chars.join('').trimEnd() + '…';
}

function drawWheel(entries) {
  const size = canvas.width;
  const rim = 18;
  const radius = size / 2 - rim;
  const n = entries.length;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(-Math.PI / 2);

  if (n === 0) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
  }

  const slice = TAU / Math.max(n, 1);
  const fontSize = n <= 6 ? 46 : n <= 10 ? 40 : n <= 15 ? 34 : 29;

  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, i * slice, (i + 1) * slice);
    ctx.closePath();
    ctx.fillStyle = sliceColor(i, n);
    ctx.fill();

    ctx.save();
    ctx.rotate((i + 0.5) * slice);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 7;
    ctx.fillText(fitLabel(entries[i], radius * 0.62, fontSize), radius - 46, 0);
    ctx.restore();
  }

  // White rim with pegs that click past the pointer
  ctx.beginPath();
  ctx.arc(0, 0, radius + rim / 2 - 2, 0, TAU);
  ctx.strokeStyle = '#f4f0ff';
  ctx.lineWidth = rim;
  ctx.stroke();
  if (n > 0) {
    const pegs = n * pegsPerSlice(n);
    ctx.fillStyle = '#734df2';
    for (let p = 0; p < pegs; p++) {
      const a = (p / pegs) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (radius + 7), Math.sin(a) * (radius + 7), 5, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function applyRotation() {
  canvas.style.transform = `rotate(${rotation}rad)`;
}

// ── Spin ──
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeOutInverse = p => 1 - Math.cbrt(1 - p);

function spin() {
  const entries = getEntries();
  const n = entries.length;
  if (spinning || !canSpin(n)) return;

  stopParty();
  spinning = true;
  clearWinner('Spinning…');
  hubBtn.classList.remove('invite');
  refresh();

  // Pick the winner fairly first, then work out where the wheel must stop so that
  // slice sits under the pointer (never right on a dividing line).
  const index = Math.floor(Math.random() * n);
  const slice = TAU / n;
  const stopAt = (index + 0.5 + (Math.random() - 0.5) * 0.8) * slice;
  const calm = reducedMotion.matches;
  const duration = calm ? 1.5 : SPIN_SECONDS;
  const start = rotation % TAU;
  const extra = (((-stopAt - start) % TAU) + TAU) % TAU;
  const total = (calm ? 1 : SPIN_TURNS) * TAU + extra;

  const pegStep = slice / pegsPerSlice(n);
  const startTime = performance.now();
  const sound = startSpinSound(start, total, pegStep, duration, startTime);

  let lastPeg = Math.floor(start / pegStep);
  let flick = 0;

  function frame(now) {
    const t = Math.min(Math.max((now - startTime) / 1000 / duration, 0), 1);
    rotation = start + total * easeOut(t);
    applyRotation();

    // Pegs push the pointer aside, then it springs back.
    const peg = Math.floor(rotation / pegStep);
    flick = peg !== lastPeg ? 1 : flick * 0.8;
    lastPeg = peg;
    if (!calm) pointerEl.style.transform = `translateX(-50%) rotate(${-14 * flick}deg)`;

    if (t < 1) {
      requestAnimationFrame(frame);
      return;
    }
    pointerEl.style.transform = '';
    sound.stop();
    spinning = false;
    showWinner(entries[index], index);
  }
  requestAnimationFrame(frame);
}

function showWinner(name, index) {
  winner = { name, index };
  resultEl.textContent = `🎉 ${name} 🎉`;
  void resultEl.offsetWidth; // restart the pop-in animation
  resultEl.classList.add('winner');
  refresh();
  playWinMusic();
  if (partyToggle.checked && !reducedMotion.matches) startParty();
}

// ── Remove / restore winners ──
function removeWinner() {
  if (!winner || spinning) return;
  const entries = getEntries();
  // The list may have been edited since the wheel stopped.
  const at = entries[winner.index] === winner.name ? winner.index : entries.indexOf(winner.name);
  if (at === -1) return;
  const { name } = winner;
  entries.splice(at, 1);
  removed.push(name);
  setEntries(entries);
  stopParty();
  clearWinner(`${name} removed · ${entries.length} left`);
  refresh();
  if (!hubBtn.disabled) hubBtn.focus({ preventScroll: true });
}

function restoreRemoved() {
  if (spinning) return;
  const entries = getEntries();
  const back = removed.splice(0, Math.max(0, MAX_ENTRIES - entries.length));
  setEntries(entries.concat(back));
  clearWinner();
  refresh();
}

function shuffleEntries() {
  const entries = getEntries();
  for (let i = entries.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [entries[i], entries[j]] = [entries[j], entries[i]];
  }
  setEntries(entries);
  clearWinner();
  refresh();
}

function resetAll() {
  setEntries(DEFAULT_ENTRIES);
  removed = [];
  rotation = 0;
  applyRotation();
  stopParty();
  clearWinner();
  refresh();
}

// ── Sound (Web Audio, synthesised, no files) ──
let audio = null; // { ctx, spinBus, musicBus, click, noise }

function getAudio() {
  if (audio) return audio;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    const ac = new AC();
    const out = ac.createDynamicsCompressor();
    out.connect(ac.destination);
    const spinBus = ac.createGain();
    const musicBus = ac.createGain();
    spinBus.connect(out);
    musicBus.connect(out);
    audio = { ctx: ac, spinBus, musicBus, click: makeClick(ac), noise: makeNoise(ac) };
    applySoundSettings();
  } catch (e) { return null; }
  return audio;
}

function applySoundSettings() {
  if (!audio) return;
  audio.spinBus.gain.value = soundToggle.checked ? 1 : 0;
  audio.musicBus.gain.value = musicToggle.checked ? 1 : 0;
}

/** A short wooden "tock": two damped resonances plus a tiny noise snap. */
function makeClick(ac) {
  const sr = ac.sampleRate;
  const buf = ac.createBuffer(1, Math.floor(sr * 0.07), sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    d[i] = Math.min(1, t / 0.0004) * (
      0.55 * Math.sin(TAU * 1150 * t) * Math.exp(-t / 0.009) +
      0.35 * Math.sin(TAU * 2480 * t) * Math.exp(-t / 0.004) +
      0.25 * (Math.random() * 2 - 1) * Math.exp(-t / 0.0015));
  }
  return buf;
}

function makeNoise(ac) {
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Times (seconds) at which pegs pass the pointer, thinned out where they would blur together. */
function pegTimes(start, total, pegStep, duration) {
  const times = [];
  let last = -1;
  for (let m = Math.floor(start / pegStep) + 1; m * pegStep < start + total; m++) {
    const t = duration * easeOutInverse((m * pegStep - start) / total);
    if (t - last >= 0.042) { times.push(t); last = t; }
  }
  return times;
}

/**
 * Clicks are scheduled on the audio clock at the exact moment each peg passes, so they
 * slow down with the wheel. A soft whoosh underneath fades and drops with its speed.
 */
function startSpinSound(start, total, pegStep, duration, startTime) {
  const a = getAudio();
  if (!a) return { stop() {} };
  const nodes = [];
  let stopped = false;

  function schedule() {
    if (stopped) return;
    const elapsed = (performance.now() - startTime) / 1000;
    const t0 = a.ctx.currentTime - elapsed;

    for (const t of pegTimes(start, total, pegStep, duration)) {
      if (t < elapsed) continue;
      const speed = Math.pow(1 - t / duration, 2);
      const src = a.ctx.createBufferSource();
      const gain = a.ctx.createGain();
      src.buffer = a.click;
      src.playbackRate.value = 0.92 + 0.3 * speed + (Math.random() - 0.5) * 0.04;
      gain.gain.value = 0.6 - 0.3 * speed;
      src.connect(gain).connect(a.spinBus);
      src.start(t0 + t);
      nodes.push(src);
    }

    const left = duration - elapsed;
    if (left < 0.1) return;
    const steps = 48;
    const freq = new Float32Array(steps);
    const level = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      const speed = Math.pow(1 - (elapsed + left * i / (steps - 1)) / duration, 2);
      freq[i] = 220 + 900 * speed;
      level[i] = 0.16 * speed * Math.min(1, i / 2);
    }
    const src = a.ctx.createBufferSource();
    const filter = a.ctx.createBiquadFilter();
    const gain = a.ctx.createGain();
    src.buffer = a.noise;
    src.loop = true;
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    gain.gain.value = 0;
    filter.frequency.setValueCurveAtTime(freq, a.ctx.currentTime, left);
    gain.gain.setValueCurveAtTime(level, a.ctx.currentTime, left);
    src.connect(filter).connect(gain).connect(a.spinBus);
    src.start();
    src.stop(a.ctx.currentTime + left);
    nodes.push(src);
  }

  // Browsers start audio suspended until a click; wait for it so the timing is right.
  if (a.ctx.state === 'running') schedule();
  else a.ctx.resume().then(schedule, () => {});

  return {
    stop() {
      stopped = true;
      for (const node of nodes) { try { node.stop(); } catch (e) {} }
    }
  };
}

/** The app's jingle: C5 E5 G5 C6, then a bright chord. */
function playWinMusic() {
  if (!musicToggle.checked) return;
  const a = getAudio();
  if (!a || a.ctx.state !== 'running') return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  const now = a.ctx.currentTime + 0.05;
  const bell = (freq, at, vol, length) => {
    [[1, vol], [2, vol * 0.3]].forEach(([mult, v]) => {
      const osc = a.ctx.createOscillator();
      const gain = a.ctx.createGain();
      osc.frequency.value = freq * mult;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(v, at + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0005, at + length);
      osc.connect(gain).connect(a.musicBus);
      osc.start(at);
      osc.stop(at + length);
    });
  };
  notes.forEach((f, i) => bell(f, now + i * 0.12, 0.26, 0.7));
  notes.forEach(f => bell(f, now + notes.length * 0.12, 0.15, 1.9));
}

// ── Balloons & confetti ──
let partyFrame = 0;

function stopParty() {
  cancelAnimationFrame(partyFrame);
  partyCtx.clearRect(0, 0, partyCvs.width, partyCvs.height);
}

function startParty() {
  stopParty();
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  partyCvs.width = W * dpr;
  partyCvs.height = H * dpr;

  const pick = i => COLORS[i % COLORS.length];
  const confetti = Array.from({ length: 90 }, (_, i) => ({
    x: Math.random() * W, color: pick(i), delay: Math.random() * 1.3,
    time: 2 + Math.random() * 1.2, sway: 15 + Math.random() * 30,
    phase: Math.random() * TAU, turn: (Math.random() - 0.5) * 14
  }));
  const balloons = Array.from({ length: 14 }, (_, i) => ({
    x: ((i + Math.random()) / 14) * W, color: pick(i * 3), delay: Math.random() * 1.1,
    time: 2.8 + Math.random() * 0.8, sway: 12 + Math.random() * 18,
    phase: Math.random() * TAU, scale: 0.8 + Math.random() * 0.6
  }));
  const end = 4.8;
  const t0 = performance.now();
  const c = partyCtx;

  function render(now) {
    const t = (now - t0) / 1000;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);

    for (const p of confetti) {
      const k = (t - p.delay) / p.time;
      if (k < 0 || k > 1) continue;
      c.save();
      c.translate(p.x + Math.sin(t * 3 + p.phase) * p.sway, -20 + (H + 40) * (0.4 * k + 0.6 * k * k));
      c.rotate(p.phase + t * p.turn);
      c.fillStyle = p.color;
      c.fillRect(-4.5, -7, 9, 14);
      c.restore();
    }

    for (const b of balloons) {
      const k = (t - b.delay) / b.time;
      if (k < 0 || k > 1) continue;
      c.save();
      c.translate(b.x + Math.sin(t * 1.6 + b.phase) * b.sway, H + 100 - (H + 200) * k);
      c.scale(b.scale, b.scale);
      c.strokeStyle = 'rgba(255,255,255,0.5)';
      c.beginPath();
      c.moveTo(0, 36);
      c.quadraticCurveTo(8, 56, 0, 78);
      c.stroke();
      c.fillStyle = b.color;
      c.beginPath();
      c.ellipse(0, 0, 23, 29, 0, 0, TAU);
      c.moveTo(0, 27);
      c.lineTo(-6, 37);
      c.lineTo(6, 37);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.beginPath();
      c.ellipse(-8, -12, 5, 9, 0.4, 0, TAU);
      c.fill();
      c.restore();
    }

    if (t < end) partyFrame = requestAnimationFrame(render);
    else c.clearRect(0, 0, W, H);
  }
  partyFrame = requestAnimationFrame(render);
}

// ── Event Listeners ──
textarea.addEventListener('input', () => {
  if (winner && !getEntries().includes(winner.name)) clearWinner();
  refresh();
});
hubBtn.addEventListener('click', spin);
spinBtn.addEventListener('click', spin);
shuffleBtn.addEventListener('click', shuffleEntries);
resetBtn.addEventListener('click', resetAll);
removeBtn.addEventListener('click', removeWinner);
restoreBtn.addEventListener('click', restoreRemoved);
soundToggle.addEventListener('change', () => { applySoundSettings(); save(); });
musicToggle.addEventListener('change', () => { applySoundSettings(); save(); });
partyToggle.addEventListener('change', () => { if (!partyToggle.checked) stopParty(); save(); });

// ── Init ──
load();
clearWinner();
hubBtn.classList.add('invite');
refresh();
