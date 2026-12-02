/* HAPPY HANUCA — cinematic interactive jam-sea hero */
(() => {
'use strict';

// ---------- world (background space 1672 x 945) ----------
const W = 1672, H = 946;
const HORIZON = 482;                 // far edge of the jam lake
const DEPTH0 = 470;                  // where perspective scale starts
const START = { x: 330, y: 770 };
const ISLAND = { x: 1250, y: 506, rx: 285, ry: 30 };
const WICKS = [                      // left → right, index 4 = shamash (measured on the plate)
  { x: 1051, y: 116 }, { x: 1094, y: 109 }, { x: 1137, y: 102 }, { x: 1181, y: 95 },
  { x: 1241, y: 38 },
  { x: 1302, y: 82 }, { x: 1350, y: 75 }, { x: 1398, y: 68 }, { x: 1448, y: 60 },
];
const LIGHT_ORDER = [8, 7, 6, 5, 3, 2, 1, 0];   // first night = far right
const SPOTS = [
  { x: 1480, y: 512 }, { x: 1435, y: 520 }, { x: 1395, y: 526 }, { x: 1100, y: 526 },
  { x: 1058, y: 520 }, { x: 1018, y: 512 }, { x: 1345, y: 530 }, { x: 1150, y: 530 },
];
const KID_H = 470;                   // kid height at depth 1 (world px)
const DEBUG = /debug/.test(location.search);
const depth = y => 0.12 + Math.max(0, y - DEPTH0) / (H - DEPTH0) * 0.88;
// powdered-sugar shore on the left: below this line is snow, above is jam
const SHORE = [[0, 540], [40, 560], [230, 700], [450, 800], [700, 880], [1000, 946], [1001, 99999]];
function shoreY(x) {
  for (let i = 1; i < SHORE.length; i++) if (x <= SHORE[i][0]) {
    const [x0, y0] = SHORE[i - 1], [x1, y1] = SHORE[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return 99999;
}

// ---------- canvas ----------
const cvs = document.getElementById('game');
const ctx = cvs.getContext('2d');
const sea = document.getElementById('sea');
const cine = document.getElementById('cine');
const hero = document.getElementById('hero');
let cw = 0, ch = 0, dpr = 1, k = 1, ox = 0, oy = 0, PORTRAIT = false;
const cam = { z: 1, x: 0, y: 0, tz: 1, tx: 0, ty: 0 };

function resize() {
  dpr = Math.min(1.5, window.devicePixelRatio || 1);
  cw = cvs.clientWidth; ch = cvs.clientHeight;
  cvs.width = Math.round(cw * dpr); cvs.height = Math.round(ch * dpr);
  PORTRAIT = ch > cw * 1.05;
  if (PORTRAIT) {          // phone held upright: the world is as tall as the screen, wider than it, and the camera pans
    k = ch / H; ox = 0; oy = 0;
  } else {
    const cover = Math.max(cw / W, ch / H);
    k = Math.min(cover, cw / 1300);
    ox = (cw - W * k) * 0.62;
    oy = (ch - H * k) * 0.5;
  }
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
const X = x => ox + x * k, Y = y => oy + y * k;

// ---------- assets ----------
const loadImg = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const canAlphaWebm = (() => { const v = document.createElement('video'); return !!v.canPlayType && v.canPlayType('video/webm; codecs="vp9"') !== '' && !/^((?!chrome|android).)*safari/i.test(navigator.userAgent); })();

function trim(img, sx = 0, sy = 0, sw = img.width, sh = img.height) {
  const c = document.createElement('canvas'); c.width = sw; c.height = sh;
  const g = c.getContext('2d'); g.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  const d = g.getImageData(0, 0, sw, sh).data;
  let x0 = sw, y0 = sh, x1 = 0, y1 = 0;
  for (let y = 0; y < sh; y += 2) for (let x = 0; x < sw; x += 2)
    if (d[(y * sw + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const o = document.createElement('canvas'); o.width = x1 - x0 + 2; o.height = y1 - y0 + 2;
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}
function soften(c) { // donut dissolves into the jam
  const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-out';
  const gr = g.createLinearGradient(0, c.height * 0.58, 0, c.height * 0.8);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-atop';
  const t = g.createLinearGradient(0, c.height * 0.5, 0, c.height * 0.76);
  t.addColorStop(0, 'rgba(170,10,25,0)'); t.addColorStop(1, 'rgba(170,10,25,.75)');
  g.fillStyle = t; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(255,150,180,.08)'; g.fillRect(0, 0, c.width, c.height);
  return c;
}

let BG = null, MENORAH = null, DONUTS = [], STILLS = [], KV = [], DREIDEL = null;

// a kid = looping transparent video (real motion) + still fallback / portrait
function makeKidVideo(i) {
  const v = document.createElement('video');
  v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
  const kid = { v, ready: false, box: null, src: `assets/v/surf${i + 1}.webm`, on: false };
  v.addEventListener('loadeddata', () => measure(kid));
  return kid;
}
function ensureKid(i) {   // start downloading kid i's clip only when it is needed
  const kv = KV[i]; if (!kv || kv.on) return; kv.on = true; kv.v.src = kv.src; kv.v.load();
}
function measure(kid) { // content box of the clip (alpha bbox of a frame)
  const v = kid.v, s = 150, c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d'); g.drawImage(v, 0, 0, s, s);
  const d = g.getImageData(0, 0, s, s).data; let x0 = s, y0 = s, x1 = 0, y1 = 0;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (d[(y * s + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) return;
  const f = v.videoWidth / s;
  kid.box = { x: Math.max(0, (x0 - 10) * f), y: Math.max(0, (y0 - 10) * f), w: Math.min(v.videoWidth, (x1 - x0 + 20) * f), h: Math.min(v.videoHeight, (y1 - y0 + 16) * f), cx: (x0 + x1) / 2 * f, by: y1 * f };
  kid.ready = true;
}

async function loadAll() {
  const [bg, men, da, db, dr, ...ks] = await Promise.all([
    "assets/bg.webp", "assets/front.webp", "assets/donut-a.webp", "assets/donut-b.webp", "assets/dreidel.webp",
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => "assets/k" + n + ".webp")].map(loadImg));
  BG = bg; MENORAH = men;
  DONUTS = [trim(da), trim(db)].map(soften); DREIDEL = trim(dr);
  STILLS = ks.map(im => trim(im));
  if (canAlphaWebm) KV = STILLS.map((_, i) => makeKidVideo(i));
  try { await document.fonts.load('400 100px Anton'); } catch (e) {}
}

// ---------- state ----------
const S = {
  phase: 'intro', kid: 0, lit: [false, false, false, false, true, false, false, false, false],
  player: null, donuts: [], dreidels: [], pops: [], score: 0, parts: [], trail: [], fireworks: [], bokeh: [], arrived: [],
  falls: 0, shake: 0, time: 0, glow: 0, startTime: 0, dance: false, danceT: 0, titleA: 1,
};
const input = { tx: null, ty: null, keys: {}, active: false };
const newPlayer = () => ({ x: START.x, y: START.y, vx: 0, vy: 0, tilt: 0, flip: false, state: 'enter', t: 0, alpha: 0, sink: 0, hop: 0 });

const DONUTS_PER_RUN = 10;
function inJam(x, y) {   // inside the lake, off the start beach and the island
  if (y < 520 || y > shoreY(x) - 50 || x < 90 || x > W - 90) return false;
  if (Math.hypot((x - START.x) / 330, (y - START.y) / 170) < 1) return false;
  const ix = (x - ISLAND.x) / (ISLAND.rx + 90), iy = (y - ISLAND.y) / (ISLAND.ry + 50);
  return ix * ix + iy * iy > 1;
}
function scatter(n, gap, taken) {   // n points spread over the whole lake, at least `gap` apart
  const pts = [];
  for (let i = 0; i < n; i++) {
    let best = null, bestD = -1;
    for (let t = 0; t < 60; t++) {
      const x = 90 + Math.random() * (W - 180), y = 525 + Math.random() * 400;
      if (!inJam(x, y)) continue;
      let dmin = 1e9; for (const p of [...pts, ...taken]) dmin = Math.min(dmin, Math.hypot(p.x - x, (p.y - y) * 2.2));
      if (dmin > gap) { best = { x, y }; break; }
      if (dmin > bestD) { bestD = dmin; best = { x, y }; }
    }
    if (best) pts.push(best);
  }
  return pts;
}
function spawnDonuts() {   // 10 sufganiyot scattered over the lake (points) + a swarm of spinning dreidels (sink you)
  const mul = 1 + S.kid * 0.1; S.donuts = []; S.dreidels = [];
  scatter(DONUTS_PER_RUN, 230, []).forEach((p, i) => S.donuts.push({ x: p.x, y: p.y, vx: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 10),
    img: DONUTS[i % 2], size: 128 + Math.random() * 36, ph: Math.random() * 6.28, rot: (Math.random() - 0.5) * 0.25 }));
  const nd = 7 + Math.floor(S.kid / 2);   // 7 dreidels on night 1, up to 10 on night 8
  scatter(nd, 170, S.donuts).forEach(p => S.dreidels.push({ x: p.x, y: p.y, vx: (Math.random() < 0.5 ? -1 : 1) * (26 + Math.random() * 40) * mul,
    size: 100 + Math.random() * 26, ph: Math.random() * 6.28, spin: 7 + Math.random() * 4 }));
}
function initBokeh() {
  S.bokeh = [];
  for (let i = 0; i < 18; i++) S.bokeh.push({ x: Math.random() * W, y: Math.random() * H * 0.9, r: 2 + Math.random() * 7,
    v: 6 + Math.random() * 14, ph: Math.random() * 6.28, c: '255,255,255', a: .2 + Math.random() * .4 });
}

// ---------- roster ----------
const roster = document.getElementById('roster');
function buildRoster() {
  roster.innerHTML = '';
  STILLS.forEach(img => {
    const li = document.createElement('li'), c = document.createElement('canvas'); c.width = c.height = 120;
    const g = c.getContext('2d'), hx = headCenter(img), fw = img.width * 0.42;
    g.drawImage(img, hx - fw / 2, 0, fw, fw, 0, 0, 120, 120);
    li.appendChild(c); roster.appendChild(li);
  });
  updateRoster();
}
function headCenter(img) {
  const g = img.getContext('2d'), h = Math.max(4, Math.round(img.height * 0.12));
  const d = g.getImageData(0, 0, img.width, h).data; let s = 0, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < img.width; x++) if (d[(y * img.width + x) * 4 + 3] > 60) { s += x; n++; }
  return n ? s / n : img.width / 2;
}
function updateRoster() {
  [...roster.children].forEach((li, i) => {
    li.classList.toggle('active', i === S.kid && S.phase !== 'finale');
    li.classList.toggle('done', i < S.kid || S.phase === 'finale');
  });
  document.getElementById('litNum').textContent = S.lit.filter(Boolean).length - 1;
}

// ---------- UI ----------
const toastEl = document.getElementById('toast'); let toastT;
function toast(msg, gold) {
  toastEl.textContent = msg; toastEl.className = 'toast show' + (gold ? ' gold' : '');
  clearTimeout(toastT); toastT = setTimeout(() => toastEl.className = 'toast' + (gold ? ' gold' : ''), 1300);
}
const HIT_MSGS = ['סביבון! טבעת בריבה!', 'בום! סביבון!', 'טבעת! חוזרים לחוף', 'הסביבון ניצח הפעם'];
const SCORE_MSGS = { 5: 'חצי דרך! 5 סופגניות', 10: 'כל ה-10! אלוף הסופגניות', 25: '25 סופגניות!', 50: '50! מלך הריבה', 80: 'מושלם! כל 80 הסופגניות' };
const LIT_MSGS = ['נר ראשון!', 'נר שני!', 'נר שלישי!', 'נר רביעי!', 'נר חמישי!', 'נר שישי!', 'נר שביעי!', 'נר שמיני!'];

function startGame() {
  document.getElementById('intro').classList.add('hidden');
  document.getElementById('finale').classList.add('hidden');
  hero.classList.add('playing');
  Object.assign(S, { phase: 'play', kid: 0, falls: 0, score: 0, pops: [], arrived: [], dance: false, danceT: 0, glow: 0, fireworks: [],
    lit: [false, false, false, false, true, false, false, false, false] });
  S.player = newPlayer(); S.startTime = performance.now();
  spawnDonuts(); updateRoster(); playKid(0); sndWater(); document.getElementById('scoreNum').textContent = '0';
  sea.play().catch(() => {});
}

// ---------- sound: water ambience + fire on lighting, with a mute toggle ----------
const SND = { water: new Audio('assets/sfx/water.mp3'), fire: 'assets/sfx/fire.mp3', on: localStorage.getItem('hh-sound') !== 'off' };
SND.water.loop = true; SND.water.volume = 0.45; SND.water.preload = 'auto';
const sndBtn = document.getElementById('soundBtn');
function sndPaint() { sndBtn.classList.toggle('off', !SND.on); sndBtn.setAttribute('aria-pressed', SND.on); sndBtn.setAttribute('aria-label', SND.on ? 'השתקת צלילים' : 'הפעלת צלילים'); }
let heroInView = true, waterFade = 0;
function sndWater() {   // the water only plays while a run is on screen: not at the finale, not in a hidden tab, not scrolled away
  const want = SND.on && hero.classList.contains('playing') && S.phase !== 'finale' && !document.hidden && heroInView;
  if (want) { clearInterval(waterFade); SND.water.volume = 0.45; SND.water.play().catch(() => {}); } else SND.water.pause();
}
function sndWaterFadeOut(ms = 2500) {
  clearInterval(waterFade); const v0 = SND.water.volume, t0 = performance.now();
  waterFade = setInterval(() => { const p = Math.min(1, (performance.now() - t0) / ms); SND.water.volume = v0 * (1 - p);
    if (p >= 1) { clearInterval(waterFade); SND.water.pause(); SND.water.volume = 0.45; } }, 50);
}
document.addEventListener('visibilitychange', sndWater);
const heroIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => { heroInView = es[0].isIntersecting; sndWater(); }, { threshold: 0.25 }) : null;
if (heroIO) heroIO.observe(hero);
function sndFire(vol = 0.9) { if (!SND.on) return; const a = new Audio(SND.fire); a.volume = vol; a.play().catch(() => {}); }
let actx = null;
function sndBoing() {   // bright retro "coin" chime: two quick rising notes
  if (!SND.on) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
    const t = actx.currentTime, out = actx.createGain(); out.gain.value = 0.16; out.connect(actx.destination);
    const note = (freq, start, len) => {
      const o = actx.createOscillator(), gn = actx.createGain(); o.type = 'square'; o.frequency.setValueAtTime(freq, t + start);
      gn.gain.setValueAtTime(0.0001, t + start); gn.gain.exponentialRampToValueAtTime(1, t + start + 0.005);
      gn.gain.setValueAtTime(1, t + start + len * 0.25); gn.gain.exponentialRampToValueAtTime(0.0001, t + start + len);
      o.connect(gn).connect(out); o.start(t + start); o.stop(t + start + len + 0.02);
    };
    note(988, 0, 0.08);      // B5
    note(1319, 0.075, 0.42); // E6, rings out
  } catch (e) {}
}
function sndDuck(d) { if (S.phase !== 'finale') SND.water.volume = d ? 0.2 : 0.45; }
sndBtn.onclick = () => { SND.on = !SND.on; localStorage.setItem('hh-sound', SND.on ? 'on' : 'off'); sndPaint(); sndWater(); };
sndPaint();
document.getElementById('startBtn').onclick = startGame;
document.getElementById('againBtn').onclick = startGame;
function playKid(i) { ensureKid(i); ensureKid(i + 1); KV.forEach((kv, n) => { if (n === i) kv.v.play().catch(() => {}); else if (kv.on) kv.v.pause(); }); }

// ---------- input (screen → world, through the camera) ----------
function toWorld(cx, cy) {
  const r = cvs.getBoundingClientRect();
  let sx = cx - r.left, sy = cy - r.top;
  sx = (sx - cw / 2) / cam.z + cw / 2 + cam.x; sy = (sy - ch / 2) / cam.z + ch / 2 + cam.y;
  return { x: (sx - ox) / k, y: (sy - oy) / k };
}
cvs.addEventListener('pointermove', e => { const p = toWorld(e.clientX, e.clientY); input.tx = p.x; input.ty = p.y; input.active = true; });
cvs.addEventListener('pointerdown', e => { const p = toWorld(e.clientX, e.clientY); input.tx = p.x; input.ty = p.y; input.active = true; });
cvs.addEventListener('pointerleave', () => { input.active = false; });
window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(e.key)) { input.keys[e.key] = true; input.active = false; e.preventDefault(); }
  if (e.key === 'Enter' && S.phase === 'intro') startGame();
});
window.addEventListener('keyup', e => { input.keys[e.key] = false; });

// ---------- particles ----------
function splash(x, y, s, n = 40, power = 1) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.1 + Math.random() * 0.8), v = (120 + Math.random() * 260) * power;
    S.parts.push({ x, y, z: 0, vx: Math.cos(a) * v * (Math.random() < .5 ? -1 : 1), vz: -Math.sin(a) * v * 1.4, vy: (Math.random() - .5) * 60,
      life: 0, max: 0.8 + Math.random() * 0.7, r: (3 + Math.random() * 7) * s, jam: Math.random() < 0.7 });
  }
}
function burst(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, v = 40 + Math.random() * 160;
    S.fireworks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0, max: 0.6 + Math.random() * 0.6, c: Math.random() < .5 ? '#fff3c0' : '#ffb23a', g: 120 });
  }
}
function launchFirework() {
  const x = 150 + Math.random() * 700, y = 60 + Math.random() * 200;
  const c = ['#ffd36b', '#ffb3d1', '#ffffff', '#c7b8ff', '#ffe7a8'][Math.floor(Math.random() * 5)];
  for (let i = 0; i < 70; i++) { const a = (i / 70) * 6.28, v = 120 + Math.random() * 120;
    S.fireworks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1.2 + Math.random() * 0.6, c, g: 60 }); }
}

// ---------- update ----------
function update(dt) {
  S.time += dt;
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 2.2);

  for (const d of [...S.donuts, ...S.dreidels]) {
    d.x += d.vx * dt * depth(d.y);
    if (d.x < 40) { d.x = 40; d.vx *= -1; }
    if (d.x > W - 40) { d.x = W - 40; d.vx *= -1; }
    const ix = (d.x - ISLAND.x) / (ISLAND.rx + 80), iy = (d.y - ISLAND.y) / (ISLAND.ry + 40);
    if (ix * ix + iy * iy < 1) { d.vx *= -1; d.x += d.vx * dt * 2; }
    const sx = (d.x - START.x) / 330, sy = (d.y - START.y) / 170;
    if (sx * sx + sy * sy < 1) { d.vx = Math.abs(d.vx); d.x += 60 * dt; }
    if (d.y > shoreY(d.x) - 50) { d.vx = Math.abs(d.vx); d.x += 80 * dt; }   // stay in the jam
  }

  const p = S.player;
  if (p && S.phase === 'play') {
    p.t += dt;
    if (p.state === 'enter') { p.alpha = Math.min(1, p.t / 0.5); if (p.t > 0.5) p.state = 'ride'; }
    if (p.state === 'ride') {
      const s = depth(p.y); let ax = 0, ay = 0;
      const kx = (input.keys.ArrowRight || input.keys.d ? 1 : 0) - (input.keys.ArrowLeft || input.keys.a ? 1 : 0);
      const ky = (input.keys.ArrowDown || input.keys.s ? 1 : 0) - (input.keys.ArrowUp || input.keys.w ? 1 : 0);
      const maxV = 500 * (0.35 + s * 0.65);
      if (kx || ky) { const l = Math.hypot(kx, ky); ax = kx / l * maxV * 5.5; ay = ky / l * maxV * 4.2; }
      else if (input.active && input.tx != null) {
        const dx = input.tx - p.x, dy = input.ty - p.y, l = Math.hypot(dx, dy);
        if (l > 8) { const f = Math.min(1, l / 160); ax = dx / l * maxV * 5.5 * f; ay = dy / l * maxV * 4.2 * f; }
      }
      p.vx += ax * dt; p.vy += ay * dt;
      const drag = Math.pow(0.05, dt); p.vx *= drag; p.vy *= drag;
      const sp = Math.hypot(p.vx, p.vy); if (sp > maxV) { p.vx *= maxV / sp; p.vy *= maxV / sp; }
      p.x = Math.max(60, Math.min(W - 60, p.x + p.vx * dt));
      p.y = Math.max(HORIZON + 22, Math.min(Math.min(H - 30, shoreY(p.x) + 40), p.y + p.vy * dt));
      p.tilt += ((p.vx / maxV) * 0.18 - p.tilt) * Math.min(1, dt * 6);
      if (Math.abs(p.vx) > 25) p.flip = p.vx < 0;
      if (sp > 40 && Math.random() < dt * 60) {
        S.trail.push({ x: p.x - p.vx * 0.05, y: p.y + 4, life: 0, s, w: 0.6 + Math.random() * 0.4 });
        if (Math.random() < 0.5) S.parts.push({ x: p.x + (Math.random() - .5) * 60 * s, y: p.y, z: 0, vx: -p.vx * 0.3 + (Math.random() - .5) * 80, vy: 0,
          vz: 60 + Math.random() * 120, life: 0, max: 0.5 + Math.random() * 0.4, r: (2 + Math.random() * 4) * s, jam: Math.random() < 0.55 });
      }
      for (const d of S.donuts) {
        const ds = depth(d.y), rx = (d.size * 0.42 + 50) * ds, ry = (d.size * 0.13 + 22) * ds;
        const dx = (p.x - d.x) / rx, dy = (p.y - d.y) / ry;
        if (dx * dx + dy * dy < 1) { collect(d); break; }
      }
      if (p.hop <= 0) for (const d of S.dreidels) {      // mid-jump you sail over a dreidel
        const ds = depth(d.y), rx = (d.size * 0.3 + 38) * ds, ry = (d.size * 0.1 + 18) * ds;
        const dx = (p.x - d.x) / rx, dy = (p.y - d.y) / ry;
        if (dx * dx + dy * dy < 1) { hit(d); break; }
      }
      const ix = (p.x - ISLAND.x) / ISLAND.rx, iy = (p.y - ISLAND.y) / (ISLAND.ry + 26);
      if (ix * ix + iy * iy < 1) land();
    }
    if (p.hop > 0) p.hop = Math.max(0, p.hop - dt);
    for (const q of S.pops) q.t += dt; S.pops = S.pops.filter(q => q.t < 1.1);
    if (p.state === 'sink') { p.sink = Math.min(1, p.sink + dt * 1.6); p.alpha = 1 - p.sink; if (p.t > 1.1) Object.assign(p, newPlayer()); }
  }
  if (S.phase === 'landing') updateLanding(dt);

  for (const q of S.parts) { q.life += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vz -= 900 * dt; q.z += q.vz * dt; if (q.z < 0) q.life = q.max; }
  S.parts = S.parts.filter(q => q.life < q.max);
  for (const t of S.trail) t.life += dt; S.trail = S.trail.filter(t => t.life < 1.6); if (S.trail.length > 60) S.trail.splice(0, S.trail.length - 60);
  for (const f of S.fireworks) { f.life += dt; f.vy += f.g * dt; f.vx *= 0.985; f.vy *= 0.985; f.x += f.vx * dt; f.y += f.vy * dt; }
  S.fireworks = S.fireworks.filter(f => f.life < f.max);
  for (const b of S.bokeh) { b.y -= b.v * dt; b.x += Math.sin(S.time * 0.4 + b.ph) * 6 * dt; if (b.y < -20) { b.y = H * 0.9; b.x = Math.random() * W; } }
  if (S.phase === 'finale') { S.glow = Math.min(1, S.glow + dt * 0.5); if (S.dance) S.danceT += dt; }

  // ---- cinematic camera ----
  const fitZ = worldW => Math.min(1, cw / (worldW * k));   // zoom that fits worldW world-pixels across the screen
  if (PORTRAIT) {
    if (S.phase === 'play' && p) {           // follow the kid, looking a little ahead toward the island
      cam.tz = 1; cam.tx = X(p.x + 70 + p.vx * 0.25) - cw / 2; cam.ty = 0;
    } else if (S.phase === 'landing' || S.phase === 'finale') {   // pull back so the whole menorah (and the dance) fits
      cam.tz = fitZ(S.phase === 'finale' ? 820 : 700); cam.tx = X(ISLAND.x - 60) - cw / 2; cam.ty = Y(330) - ch / 2;
    } else {                                 // intro: slow pan across the park toward the menorah
      cam.tz = 1; cam.tx = X(W * 0.62 + Math.sin(S.time * 0.12) * 380) - cw / 2; cam.ty = 0;
    }
  } else if (S.phase === 'play' && p) {
    cam.tz = 1.14;
    cam.tx = (X(p.x * 0.55 + ISLAND.x * 0.45) - cw / 2) * 0.9;
    cam.ty = (Y(p.y * 0.6 + 450 * 0.4) - ch / 2) * 0.9;
  } else if (S.phase === 'landing') {
    cam.tz = 1.42; cam.tx = X(ISLAND.x - 40) - cw / 2; cam.ty = Y(282) - ch / 2;
  } else if (S.phase === 'finale') {
    cam.tz = 1.42 + Math.sin(S.time * 0.25) * 0.02; cam.tx = X(ISLAND.x - 40) - cw / 2; cam.ty = Y(282) - ch / 2;
  } else { // intro: slow dreamy drift
    cam.tz = 1.04 + Math.sin(S.time * 0.18) * 0.02; cam.tx = Math.sin(S.time * 0.12) * 30; cam.ty = 0;
  }
  const e = Math.min(1, dt * 3.6);
  cam.z += (cam.tz - cam.z) * e; cam.x += (cam.tx - cam.x) * e; cam.y += (cam.ty - cam.y) * e;
  if (PORTRAIT) {   // keep the view inside the world (centred when the view is bigger than the world)
    const hw = cw / (2 * cam.z), hh = ch / (2 * cam.z), clampC = (c, lo, hi) => lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, c));
    cam.x = clampC(cam.x + cw / 2, X(0) + hw, X(W) - hw) - cw / 2; cam.y = clampC(cam.y + ch / 2, Y(0) + hh, Y(H) - hh) - ch / 2;
  } else {
    const lx = cw / 2 * (1 - 1 / cam.z), ly = ch / 2 * (1 - 1 / cam.z);       // never show past the frame
    cam.x = Math.max(-lx, Math.min(lx, cam.x)); cam.y = Math.max(-ly, Math.min(ly, cam.y));
  }
  S.titleA += ((S.phase === 'play' || S.phase === 'landing' ? 0.55 : 1) - S.titleA) * e;
}

const HOP_T = 0.5;
function collect(d) {   // the kid bounces onto a sufganiya: +1 point
  const p = S.player; S.donuts = S.donuts.filter(o => o !== d);
  S.score++; p.hop = HOP_T;
  const s = depth(d.y);
  for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 160;
    S.parts.push({ x: d.x, y: d.y, z: 20 * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.3, vz: 120 + Math.random() * 200, life: 0, max: 0.6 + Math.random() * 0.4, r: (2 + Math.random() * 3.5) * s, jam: i % 4 === 0 }); }
  S.pops.push({ x: d.x, y: d.y - 40, t: 0 });
  document.getElementById('scoreNum').textContent = S.score;
  const c = document.getElementById('scoreNum').parentElement; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
  if (SCORE_MSGS[S.score]) toast(SCORE_MSGS[S.score], true);
  if (typeof sndBoing === 'function') sndBoing();
}
function hit(d) {
  const p = S.player; S.falls++; p.state = 'sink'; p.t = 0; p.hop = 0; S.shake = 1;
  splash(p.x, p.y, depth(p.y), 60, 1.1); d.vx *= -1;
  toast(HIT_MSGS[S.falls % HIT_MSGS.length]); if (navigator.vibrate) navigator.vibrate(60);
}

// ---------- landing → the kid lights his own candle, whole menorah in frame ----------
// Order of Hanukkah: night 1 = first candle from the right, night 2 = second from the right, ...
const NIGHT_CAPS = ['נר ראשון', 'נר שני', 'נר שלישי', 'נר רביעי', 'נר חמישי', 'נר שישי', 'נר שביעי', 'נר שמיני'];
const LIGHT_SPOT = { x: 1215, y: 522 };      // in front of the menorah base
let L = null;
function land() {
  const p = S.player; S.phase = 'landing';
  L = { t: 0, from: { x: p.x, y: p.y }, spot: SPOTS[S.kid], wick: LIGHT_ORDER[S.kid], step: 'glide' };
  splash(p.x, p.y, depth(p.y), 30, 0.6);
}
function kidHand(p) { // raised hand of the kid, world coords
  const s = depth(p.y), h = KID_H * s;
  return { x: p.x + (p.flip ? -1 : 1) * h * 0.18, y: p.y - h * 0.78 };
}
function updateLanding(dt) {
  const p = S.player; L.t += dt;
  if (L.step === 'glide') {                       // surf up onto the island, in front of the menorah
    const e = Math.min(1, L.t / 0.7), ee = 1 - Math.pow(1 - e, 3);
    p.x = L.from.x + (LIGHT_SPOT.x - L.from.x) * ee; p.y = L.from.y + (LIGHT_SPOT.y - L.from.y) * ee; p.tilt *= 0.85;
    p.flip = WICKS[L.wick].x < p.x;
    if (e >= 1) { L.step = 'closeup'; L.t = 0; openCloseup(S.kid); }
  } else if (L.step === 'reach') {                // the lighting pole rises to the right candle
    if (L.t > 1.5) {
      L.step = 'cheer'; L.t = 0;
      S.lit[L.wick] = true; S.glow = Math.min(1, S.glow + 0.2);
      burst(WICKS[L.wick].x, WICKS[L.wick].y, 34); sndFire(0.45);
      updateRoster();
      const c = document.querySelector('.counter'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
    }
  } else if (L.step === 'cheer') {                // little jump of joy, then walk to his place on the island
    if (L.t > 0.9) { L.step = 'place'; L.t = 0; L.from = { x: p.x, y: p.y }; }
  } else if (L.step === 'place') {
    const e = Math.min(1, L.t / 0.6), ee = e * e * (3 - 2 * e);
    p.x = L.from.x + (L.spot.x - L.from.x) * ee; p.y = L.from.y + (L.spot.y - L.from.y) * ee;
    p.flip = L.spot.x < L.from.x;
    if (e >= 1) {
      S.arrived.push({ kid: S.kid, x: p.x, y: p.y, flip: p.x > ISLAND.x, ph: Math.random() * 6 });
      S.kid++;
      if (S.kid >= 8) finaleFilm(); else { S.phase = 'play'; S.player = newPlayer(); spawnDonuts(); playKid(S.kid); }
      updateRoster();
    }
  }
}
function drawLightingPole() {
  if (S.phase !== 'landing' || !L || (L.step !== 'reach' && L.step !== 'cheer')) return;
  const p = S.player, hand = kidHand(p), w = WICKS[L.wick];
  const e = L.step === 'reach' ? Math.min(1, L.t / 1.4) : 1, ee = 1 - Math.pow(1 - e, 3);
  const tip = { x: hand.x + (w.x - hand.x) * ee, y: hand.y + (w.y + 6 - hand.y) * ee };
  const pull = L.step === 'cheer' ? Math.min(1, L.t / 0.4) : 0;     // pole is pulled back after lighting
  const tx = tip.x + (hand.x - tip.x) * pull * 0.5, ty = tip.y + (hand.y - tip.y) * pull * 0.5;
  ctx.save(); ctx.lineCap = 'round';
  const g = ctx.createLinearGradient(X(hand.x), Y(hand.y), X(tx), Y(ty));
  g.addColorStop(0, '#8a6a2a'); g.addColorStop(0.5, '#e8c46a'); g.addColorStop(1, '#fff1b8');
  ctx.strokeStyle = g; ctx.lineWidth = Math.max(2, 4 * k); ctx.shadowColor = 'rgba(255,200,90,.8)'; ctx.shadowBlur = 12 * k;
  ctx.beginPath(); ctx.moveTo(X(hand.x), Y(hand.y)); ctx.lineTo(X(tx), Y(ty)); ctx.stroke();
  ctx.restore();
  if (L.step === 'reach' || pull < 1) drawFlame({ x: tx, y: ty + 4 }, 20);   // flame on the tip of the pole
}
// close-up: the real kid lights a candle (film), then a hard cut back to the wide shot of the whole menorah
function openCloseup(i) {
  hero.classList.add('cinema', 'filming');
  const cap = document.getElementById('bigcap'); cap.textContent = NIGHT_CAPS[i];
  cap.classList.remove('show'); void cap.offsetWidth; cap.classList.add('show');
  cine.src = 'assets/v/light' + (i + 1) + '.mp4';
  cine.oncanplay = () => { cine.oncanplay = null; cine.playbackRate = 1.1; cine.classList.add('on'); cine.play().catch(closeCine); };
  let fired = false; sndDuck(true);
  cine.ontimeupdate = () => { if (!fired && cine.currentTime > 1.6) { fired = true; sndFire(); } if (cine.duration && cine.currentTime > cine.duration - 0.3) closeCine(); };
  cine.onended = cine.onerror = cine.onclick = closeCine;
  cine.load();
  setTimeout(() => { if (L && L.step === 'closeup' && !cine.classList.contains('on')) closeCine(); }, 6000);
}
function closeCine() {
  if (!L || L.step !== 'closeup') return;
  cine.ontimeupdate = cine.onended = cine.onerror = cine.onclick = cine.oncanplay = null;
  cine.classList.remove('on'); hero.classList.remove('cinema', 'filming'); sndDuck(false);
  setTimeout(stopCine, 500);
  // wide shot picks up with the pole already at the right candle — it catches a moment later
  L.step = 'reach'; L.t = 1.5;
}



// the baker arrives with real sufganiyot — closing film, then the round dance
function finaleFilm() {
  sndWaterFadeOut(2000);
  S.phase = 'film'; S.player = null;
  playFilm('assets/v/finale.mp4', () => finale(), 'חג שמח!');
}
// generic full-bleed film with letterbox + giant kinetic caption
const INTRO_SRC = 'assets/v/intro.mp4';
const introBlob = DEBUG ? null : fetch(INTRO_SRC).then(r => r.ok ? r.blob() : Promise.reject(r.status)).catch(() => null);
function resumeCine() { if (!document.hidden && cine.classList.contains('on') && cine.paused && !cine.ended) cine.play().catch(() => {}); }   // a film paused by a background tab continues on return
document.addEventListener('visibilitychange', resumeCine);
function stopCine() {
  cine.oncanplay = cine.onended = cine.onerror = cine.onclick = cine.ontimeupdate = cine.onwaiting = cine.onplaying = null;
  clearTimeout(cine._stall); cine.classList.remove('on'); hero.classList.remove('loading-film');
  cine.pause(); cine.removeAttribute('src'); cine.removeAttribute('poster'); cine.load();
  if (cine._blobUrl) { URL.revokeObjectURL(cine._blobUrl); cine._blobUrl = null; }
}
function playFilm(src, done, caption, must) {
  hero.classList.add('cinema', 'filming');
  const cap = document.getElementById('bigcap');
  const showCap = () => { if (caption) { cap.textContent = caption; cap.classList.remove('show'); void cap.offsetWidth; cap.classList.add('show'); } };
  if (!must) showCap();
  let finished = false;
  const end = () => { if (finished) return; finished = true; hero.classList.remove('cinema', 'filming'); cap.classList.remove('show'); cine.classList.remove('on'); setTimeout(stopCine, 450); done(); };
  hero.classList.add('loading-film');
  if (must) {   // dark screen until the whole film is here, then it plays from the first frame
    cine.onended = end; cine.onclick = end; cine.onerror = end;
    (src === INTRO_SRC && introBlob ? introBlob : Promise.resolve(null)).then(blob => {
      if (finished) return;
      if (blob) { cine._blobUrl = URL.createObjectURL(blob); cine.src = cine._blobUrl; } else cine.src = src;   // fallback: stream it
      cine.oncanplay = () => { cine.oncanplay = null; hero.classList.remove('loading-film'); cine.classList.add('on'); showCap(); cine.play().catch(() => { cine.muted = true; cine.play().catch(end); }); };
      cine.load();
    });
    return;
  }
  cine.src = src; cine.oncanplay = () => { cine.oncanplay = null; hero.classList.remove('loading-film'); cine.classList.add('on'); cine.play().catch(end); };
  cine.onended = end; cine.onerror = end; cine.ontimeupdate = null; cine.onclick = end;
  // mid-film buffering: give it 4s to recover, then skip instead of freezing
  cine.onwaiting = () => { clearTimeout(cine._stall); cine._stall = setTimeout(end, 4000); };
  cine.onplaying = () => clearTimeout(cine._stall);
  cine.load();
  setTimeout(() => { if (!finished && !cine.classList.contains('on')) end(); }, 7000);   // slow connection: wait up to 7s, then skip
}

let fwTimer;
function finale() {
  S.phase = 'finale'; S.player = null; S.dance = true; S.danceT = 0; S.donuts = []; S.dreidels = []; sndWater();
  KV.forEach(kv => { if (kv.on) kv.v.play().catch(() => {}); });
  setTimeout(() => { if (S.phase === 'finale') KV.forEach(kv => kv.v.pause()); }, 7000);
  const secs = Math.round((performance.now() - S.startTime) / 1000);
  document.getElementById('finaleStats').textContent =
    `שמונה גולשים הגיעו לאי תוך ${secs} שניות` + (S.falls ? ` · ${S.falls} נפילות לריבה בדרך` : ' · בלי אף נפילה!');
  document.getElementById('finaleScore').textContent = S.score;
  setTimeout(() => document.getElementById('finale').classList.remove('hidden'), 6500);
  for (let i = 0; i < 6; i++) setTimeout(launchFirework, i * 380);
  clearInterval(fwTimer); fwTimer = setInterval(() => { if (S.phase === 'finale') launchFirework(); else clearInterval(fwTimer); }, 900);
}

// ---------- render ----------
function drawBackground() {
  const src = (sea.readyState >= 2 && !sea.error) ? sea : BG; if (!src) return;
  ctx.drawImage(src, ox, oy, W * k, H * k);
}

// giant title, sitting behind the menorah and sinking into the jam
const SPR = {};
function sprite(name, size, paint) {   // soft shapes drawn once, reused every frame
  if (SPR[name]) return SPR[name];
  const c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size / 2); return (SPR[name] = c);
}
const bokehSpr = () => sprite('bokeh', 64, (g, r) => { const gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); });
const trailSpr = () => sprite('trail', 128, (g, r) => { const gr = g.createRadialGradient(r, r, r * 0.5, r, r, r);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,235,225,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(r, r, r, 0, 6.28); g.fill(); });
const donutShadowSpr = () => sprite('dshadow', 128, (g, r) => { const gr = g.createRadialGradient(r, r, r * 0.3 / 0.7, r, r, r * 0.68 / 0.7);
  gr.addColorStop(0, 'rgba(70,0,8,.55)'); gr.addColorStop(0.7, 'rgba(90,0,10,.25)'); gr.addColorStop(0.86, 'rgba(255,210,220,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(r, r, r, 0, 6.28); g.fill(); });
const dreidelShadowSpr = () => sprite('drshadow', 64, (g, r) => { const gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, 'rgba(50,0,8,.5)'); gr.addColorStop(1, 'rgba(50,0,8,0)'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); });

// the giant title is rendered once per screen size (its blurred shadow is costly), then just stamped
let titleCache = null, titleKey = '';
function buildTitle() {
  const txt = 'HAPPY HANUCA';
  const c = document.createElement('canvas'), m = c.getContext('2d');
  let fs = 300 * k; m.font = `400 ${fs}px Anton, Impact, sans-serif`;
  const tw = m.measureText(txt).width; fs *= (1380 * k) / tw; m.font = `400 ${fs}px Anton, Impact, sans-serif`;
  const w = m.measureText(txt).width, pad = 80 * k + 20, top = fs * 0.74;
  c.width = Math.ceil((w + pad * 2) * dpr); c.height = Math.ceil((top + fs * 0.1 + pad * 2) * dpr);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  g.font = `400 ${fs}px Anton, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const base = pad + top, gr = g.createLinearGradient(0, base - top, 0, base);
  gr.addColorStop(0, 'rgba(255,255,255,.96)'); gr.addColorStop(0.7, 'rgba(240,248,255,.86)'); gr.addColorStop(1, 'rgba(225,238,255,.55)');
  g.fillStyle = gr; g.shadowColor = 'rgba(20,50,120,.28)'; g.shadowBlur = 50 * k * dpr; g.shadowOffsetY = 10 * k * dpr;
  g.fillText(txt, (w + pad * 2) / 2, base);
  titleCache = { c, w: c.width / dpr, h: c.height / dpr, cx: (w + pad * 2) / 2, base };
}
function drawTitle() {
  const key = cw + 'x' + ch + 'x' + k + 'x' + dpr + (document.fonts && document.fonts.check('400 100px Anton') ? 'A' : '');
  if (key !== titleKey) { titleKey = key; buildTitle(); }
  ctx.save(); ctx.globalAlpha = S.titleA;
  ctx.drawImage(titleCache.c, X(800) - titleCache.cx, Y(400) - titleCache.base, titleCache.w, titleCache.h);
  ctx.restore();
}
function drawTitleLive() {
  const txt = 'HAPPY HANUCA';
  ctx.save(); ctx.globalAlpha = S.titleA;
  let fs = 300 * k; ctx.font = `400 ${fs}px Anton, Impact, sans-serif`;
  const w = ctx.measureText(txt).width; fs *= (1380 * k) / w; ctx.font = `400 ${fs}px Anton, Impact, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  // huge white letters in the sky; skyline, trees and the menorah are drawn over them
  const base = Y(400), top = base - fs * 0.74;
  const g = ctx.createLinearGradient(0, top, 0, base);
  g.addColorStop(0, 'rgba(255,255,255,.96)'); g.addColorStop(0.7, 'rgba(240,248,255,.86)'); g.addColorStop(1, 'rgba(225,238,255,.55)');
  ctx.fillStyle = g; ctx.shadowColor = 'rgba(20,50,120,.28)'; ctx.shadowBlur = 50 * k; ctx.shadowOffsetY = 10 * k;
  ctx.fillText(txt, X(800), base);
  ctx.restore();
}
function drawMenorahFront() { if (MENORAH) ctx.drawImage(MENORAH, X(0), Y(0), W * k, 482 * k); }

function drawSunGlow() {
  const x = X(270), y = Y(12), r = 420 * k * (1 + Math.sin(S.time * 0.9) * 0.05);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(255,255,240,.55)'); g.addColorStop(0.25, 'rgba(255,245,220,.18)'); g.addColorStop(1, 'rgba(255,240,220,0)');
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}
function drawBokeh() {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const b of S.bokeh) {
    const tw = 0.5 + Math.sin(S.time * 2.3 + b.ph) * 0.5, x = X(b.x), y = Y(b.y), r = b.r * k;
    ctx.globalAlpha = b.a * tw; ctx.drawImage(bokehSpr(), x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}
function drawTrail() {
  for (const t of S.trail) {
    const a = 1 - t.life / 1.6; ctx.save(); ctx.globalAlpha = a * 0.55;
    ctx.translate(X(t.x), Y(t.y)); ctx.scale(1, 0.28);
    const r = (34 + t.life * 70) * t.s * k * t.w; ctx.drawImage(trailSpr(), -r, -r, r * 2, r * 2); ctx.restore();
  }
}
function drawDreidel(d) {
  const s = depth(d.y), w = d.size * s * k, h = w * DREIDEL.height / DREIDEL.width;
  const x = X(d.x), y = Y(d.y), t = S.time * d.spin + d.ph;
  ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.28);            // swirl it stirs in the jam
  for (let r = 0; r < 3; r++) { const rr = w * (0.36 + r * 0.16 + ((S.time * 0.8 + d.ph) % 1) * 0.12);
    ctx.strokeStyle = `rgba(255,215,225,${0.32 - r * 0.09})`; ctx.lineWidth = 2 * s * k + 0.5;
    ctx.beginPath(); ctx.arc(0, 0, rr, t * 0.3 + r, t * 0.3 + r + 4.2); ctx.stroke(); }
  ctx.drawImage(dreidelShadowSpr(), -w * 0.45, -w * 0.45, w * 0.9, w * 0.9); ctx.restore();
  const face = Math.cos(t), wob = Math.sin(S.time * 2.3 + d.ph) * 0.14;
  ctx.save(); ctx.translate(x, y + 4 * s * k); ctx.rotate(wob);
  ctx.scale((face < 0 ? -1 : 1) * (0.72 + 0.28 * Math.abs(face)), 1);   // spinning on its tip
  ctx.drawImage(DREIDEL, -w / 2, -h * 0.96, w, h);
  ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = 0.25 * (1 - Math.abs(face)); ctx.fillStyle = '#001040';
  ctx.fillRect(-w / 2, -h, w, h); ctx.restore();
}
function drawPops() {
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const q of S.pops) { const a = 1 - q.t / 1.1, s = depth(q.y);
    ctx.globalAlpha = a; ctx.font = `900 ${Math.round(46 * s * k + 10)}px "Frank Ruhl Libre", serif`;
    ctx.lineWidth = 5 * s * k; ctx.strokeStyle = 'rgba(90,0,20,.75)'; ctx.fillStyle = '#ffd36b';
    const yy = Y(q.y) - q.t * 90 * s * k; ctx.strokeText('+1', X(q.x), yy); ctx.fillText('+1', X(q.x), yy); }
  ctx.restore();
}
function drawDonut(d) {
  const s = depth(d.y), bob = Math.sin(S.time * 1.6 + d.ph) * 5 * s, w = d.size * s * k, h = w * d.img.height / d.img.width;
  const x = X(d.x), y = Y(d.y) + bob * k;
  ctx.save(); ctx.translate(x, Y(d.y)); ctx.scale(1, 0.26);
  ctx.drawImage(donutShadowSpr(), -w * 0.7, -w * 0.7, w * 1.4, w * 1.4); ctx.restore();
  ctx.save(); ctx.translate(x, y - h * 0.3); ctx.rotate(d.rot + Math.sin(S.time * 1.1 + d.ph) * 0.05);
  ctx.drawImage(d.img, -w / 2, -h * 0.62, w, h); ctx.restore();
}

// draw kid i (video if ready, else still) standing on its board at world (wx, wy)
function drawKid(i, wx, wy, o = {}) {
  const s = depth(o.shadowY != null ? o.shadowY : wy), hgt = KID_H * s * k;
  const kv = KV[i], useV = kv && kv.ready && kv.v.readyState >= 2;
  const img = STILLS[i];
  let sx, sy, sw, sh, src, ax, ay; // anchor = board bottom centre, fraction of the drawn box
  if (useV) { const b = kv.box; src = kv.v; sx = b.x; sy = b.y; sw = b.w; sh = b.h; ax = (b.cx - b.x) / b.w; ay = (b.by - b.y) / b.h; }
  else { src = img; sx = 0; sy = 0; sw = img.width; sh = img.height; ax = 0.5; ay = 0.97; }
  const dh = hgt / ay, dw = dh * sw / sh;
  const bob = useV ? 0 : Math.sin(S.time * 5.2 + (o.ph || 0)) * 4;
  const x = X(wx), y = Y(wy) + bob * s * k + (o.sink || 0) * hgt * 0.5;
  ctx.save(); ctx.translate(x, Y(o.shadowY != null ? o.shadowY : wy) + 3 * s * k); ctx.scale(1, 0.24);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, hgt * 0.42);
  g.addColorStop(0, o.still ? 'rgba(120,80,110,.35)' : 'rgba(60,0,10,.55)'); g.addColorStop(1, 'rgba(60,0,10,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, hgt * 0.42, 0, 6.28); ctx.fill(); ctx.restore();
  if (!o.still && !o.sink) { // reflection in the jam
    ctx.save(); ctx.globalAlpha = 0.15 * (o.alpha == null ? 1 : o.alpha);
    ctx.translate(x, Y(wy) + 5 * s * k); ctx.scale(o.flip ? -1 : 1, -0.42);
    ctx.drawImage(src, sx, sy, sw, sh, -dw * ax, -dh * ay, dw, dh); ctx.restore();
  }
  ctx.save(); ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
  ctx.translate(x, y); ctx.rotate(o.tilt || 0); if (o.flip) ctx.scale(-1, 1);
  if (o.sink) { ctx.beginPath(); ctx.rect(-dw, -dh * 1.2, dw * 2, dh * 1.2 - o.sink * hgt * 0.5); ctx.clip(); }
  ctx.drawImage(src, sx, sy, sw, sh, -dw * ax, -dh * ay, dw, dh);
  // warm-pink grade so they sit in the dreamy light
  ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = 0.12; ctx.fillStyle = '#ff9fb8';
  ctx.restore();
}

function drawFlame(w, i) {
  const x = X(w.x), y = Y(w.y), t = S.time + i * 3.1;
  const n = Math.sin(t * 11) * 0.5 + Math.sin(t * 17.3) * 0.3 + Math.sin(t * 5.1) * 0.2;
  const h = (30 + n * 3) * k, wd = 7.5 * k, lean = Math.sin(t * 1.7) * 1.6 * k + n * 0.6 * k;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  let g = ctx.createRadialGradient(x, y - h * 0.5, 0, x, y - h * 0.5, 110 * k);
  g.addColorStop(0, 'rgba(255,170,70,.30)'); g.addColorStop(0.35, 'rgba(255,130,40,.10)'); g.addColorStop(1, 'rgba(255,110,30,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 110 * k, y - h * 0.5 - 110 * k, 220 * k, 220 * k);
  const blob = (dx, dy, sy, r, stops) => { ctx.save(); ctx.translate(x + dx, y + dy); ctx.scale(1, sy);
    const gg = ctx.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([o, c]) => gg.addColorStop(o, c));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.28); ctx.fill(); ctx.restore(); };
  blob(lean * 0.5, -h * 0.42, 2.5, wd * 1.15, [[0, 'rgba(255,200,90,.85)'], [0.55, 'rgba(255,120,20,.45)'], [1, 'rgba(255,80,0,0)']]);
  blob(lean * 0.3, -h * 0.36, 2.3, wd * 0.62, [[0, 'rgba(255,255,245,1)'], [0.6, 'rgba(255,235,170,.85)'], [1, 'rgba(255,200,100,0)']]);
  blob(lean, -h * 0.86, 2.2, wd * 0.5, [[0, 'rgba(255,180,60,.7)'], [1, 'rgba(255,110,20,0)']]);
  ctx.restore();
  ctx.save(); ctx.translate(x, y - 2 * k); ctx.scale(1, 1.4);
  g = ctx.createRadialGradient(0, 0, 0, 0, 0, wd * 0.55); g.addColorStop(0, 'rgba(90,140,255,.55)'); g.addColorStop(1, 'rgba(90,140,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, wd * 0.55, 0, 6.28); ctx.fill(); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  g = ctx.createRadialGradient(x, y + 12 * k, 0, x, y + 12 * k, 22 * k); g.addColorStop(0, 'rgba(255,220,150,.55)'); g.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 22 * k, y - 10 * k, 44 * k, 44 * k); ctx.restore();
}
function drawParticles() {
  for (const q of S.parts) {
    ctx.globalAlpha = 1 - q.life / q.max; ctx.fillStyle = q.jam ? '#b3001b' : '#fffaf3';
    ctx.beginPath(); ctx.arc(X(q.x), Y(q.y - q.z * 0.6), Math.max(0.5, q.r * k), 0, 6.28); ctx.fill();
  }
  for (const f of S.fireworks) { ctx.globalAlpha = 1 - f.life / f.max; ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(X(f.x), Y(f.y), 2.4 * k + 1, 0, 6.28); ctx.fill(); }
  ctx.globalAlpha = 1;
}
function drawGlow() {
  const strength = (S.lit.filter(Boolean).length - 1) / 8 * 0.16 + S.glow * 0.1; if (strength <= 0) return;
  const cx = X(1154), cy = Y(200), g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(cw, ch) * 0.8);
  g.addColorStop(0, `rgba(255,200,110,${strength})`); g.addColorStop(0.5, `rgba(255,150,60,${strength * 0.35})`); g.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g;
  ctx.fillRect(cw / 2 + cam.x - cw / (2 * cam.z), ch / 2 + cam.y - ch / (2 * cam.z), cw / cam.z, ch / cam.z); ctx.restore();
}
function drawTargetCursor() {
  if (!(S.phase === 'play' && input.active && input.tx != null && S.player && S.player.state === 'ride')) return;
  const s = depth(Math.max(DEPTH0 + 20, input.ty));
  ctx.save(); ctx.translate(X(input.tx), Y(input.ty)); ctx.scale(1, 0.32); ctx.strokeStyle = 'rgba(255,240,230,.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, (26 + Math.sin(S.time * 6) * 3) * s * k * 1.6, 0, 6.28); ctx.stroke(); ctx.restore();
}
function drawVignette() {
  const g = ctx.createRadialGradient(cw / 2, ch * 0.45, Math.min(cw, ch) * 0.35, cw / 2, ch * 0.5, Math.max(cw, ch) * 0.75);
  g.addColorStop(0, 'rgba(5,15,40,0)'); g.addColorStop(1, 'rgba(5,15,40,.32)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
}

function render() {
  if (!cvs.clientWidth || !cvs.clientHeight) return;          // not laid out yet
  if (cw !== cvs.clientWidth || ch !== cvs.clientHeight || !k) resize();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
  ctx.save();
  ctx.translate(cw / 2, ch / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cw / 2 - cam.x, -ch / 2 - cam.y);
  if (S.shake > 0) ctx.translate((Math.random() - .5) * 14 * S.shake, (Math.random() - .5) * 10 * S.shake);
  drawBackground();
  drawSunGlow();
  drawTitle();
  drawMenorahFront();
  drawGlow();
  S.lit.forEach((on, i) => { if (on) drawFlame(WICKS[i], i); });
  drawTrail(); drawTargetCursor();

  const items = [];
  for (const d of S.donuts) items.push({ y: d.y, f: () => drawDonut(d) });
  for (const d of S.dreidels) items.push({ y: d.y, f: () => drawDreidel(d) });
  for (const a of S.arrived) {
    if (S.dance) {
      const ramp = Math.min(1, S.danceT / 1.6), ang = a.kid / 8 * Math.PI * 2 + S.danceT * 0.9;
      const tx = ISLAND.x + Math.cos(ang) * 225, ty = 516 + Math.sin(ang) * 12;
      const x = a.x + (tx - a.x) * ramp, y = a.y + (ty - a.y) * ramp;
      const hop = Math.abs(Math.sin(S.danceT * 5 + a.kid * 0.8)) * 26 * ramp;
      items.push({ y, f: () => drawKid(a.kid, x, y - hop, { flip: -Math.sin(ang) < 0, still: true, shadowY: y, tilt: Math.sin(S.danceT * 5 + a.kid) * 0.1 * ramp }) });
    } else items.push({ y: a.y, f: () => drawKid(a.kid, a.x, a.y, { flip: a.flip, still: true, ph: a.ph }) });
  }
  const p = S.player;
  if (p && S.kid < 8) { const hop = (S.phase === 'landing' && L && L.step === 'cheer') ? Math.abs(Math.sin(L.t * 9)) * 22 : (p.hop > 0 ? Math.sin(Math.PI * (1 - p.hop / HOP_T)) * 70 * depth(p.y) : 0);
    items.push({ y: p.y, f: () => drawKid(S.kid, p.x, p.y - hop, { tilt: p.tilt, flip: p.flip, alpha: p.alpha, sink: p.sink, shadowY: p.y, still: S.phase === 'landing' }) }); }
  items.sort((a, b) => a.y - b.y).forEach(it => it.f());

  drawParticles(); drawPops();
  drawBokeh();
  if (DEBUG) {
    ctx.strokeStyle = 'cyan'; ctx.beginPath(); ctx.ellipse(X(ISLAND.x), Y(ISLAND.y), ISLAND.rx * k, (ISLAND.ry + 26) * k, 0, 0, 6.28); ctx.stroke();
    WICKS.forEach(w => { ctx.fillStyle = 'cyan'; ctx.fillRect(X(w.x) - 2, Y(w.y) - 2, 4, 4); });
  }
  ctx.restore();
  drawVignette();
}

// ---------- loop ----------
let last = performance.now();
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; update(dt); render(); requestAnimationFrame(frame); }
setTimeout(() => document.getElementById('hint').classList.add('fade'), 14000);

(async () => {
  resize(); initBokeh();
  // opening film starts right away (it was already downloading), the images load behind it
  if (!DEBUG) { S.phase = 'film'; playFilm(INTRO_SRC, () => { S.phase = 'intro'; }, 'HAPPY HANUCA', true); }
  await loadAll();
  buildRoster(); spawnDonuts();
  ensureKid(0); ensureKid(1);   // only the first kids load up front
  requestAnimationFrame(frame);
  // opening film: drone flies down into the park, giant title
  if (DEBUG) window.__dbg = { S, land, startGame, closeCine, KV, step: n => { for (let i = 0; i < n; i++) update(1 / 60); render(); } };
  if (DEBUG && /autostart/.test(location.search)) startGame();
})();
})();
