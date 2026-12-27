// Draws every profile card (light + dark) into profile/cards/ and writes README.md.
// Each card is a self-contained SVG: CSS keyframes only, font embedded as base64, no scripts.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as si from 'simple-icons';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...a) => path.join(root, ...a);
const cfg = JSON.parse(await fs.readFile(P('profile/config.json'), 'utf8'));
const FONT = {
  400: await fs.readFile(P('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2')),
  700: await fs.readFile(P('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2')),
};

// ---------- data (real if fetched, otherwise labelled sample) ----------
let data = null;
try {
  data = JSON.parse(await fs.readFile(P('profile/data/github.json'), 'utf8'));
} catch {}
const SAMPLE = !data;
function rngFrom(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
if (SAMPLE) {
  const rnd = rngFrom(7);
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (52 * 7 + end.getUTCDay()));
  const weeks = [];
  const d = new Date(start);
  let cur = [];
  while (d <= end) {
    const quiet = rnd() < 0.35;
    const burst = Math.floor(d.getTime() / 864e5 / 21) % 3 === 0;
    const n = quiet ? 0 : Math.floor(rnd() * (burst ? 14 : 6));
    cur.push({ date: d.toISOString().slice(0, 10), count: n });
    if (cur.length === 7) (weeks.push(cur), (cur = []));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  if (cur.length) weeks.push(cur);
  data = {
    login: cfg.username,
    totals: { commits: 1180, prs: 64, issues: 21, stars: 9, repos: 42, followers: 15 },
    languages: [
      { name: 'TypeScript', size: 420 },
      { name: 'Python', size: 250 },
      { name: 'JavaScript', size: 150 },
      { name: 'PHP', size: 100 },
      { name: 'Java', size: 80 },
    ],
    calendar: { total: weeks.flat().reduce((a, x) => a + x.count, 0), weeks },
  };
}

// ---------- theme ----------
const THEMES = {
  light: { bg: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A', ramp: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'], glow: '#FFFFFF' },
  dark: { bg: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B', ramp: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'], glow: '#FF5A5E' },
};
const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + hex2(a).map((v, i) => Math.round(v + (hex2(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const ramp7 = (r) => Array.from({ length: 7 }, (_, i) => { const p = (i / 6) * 4, k = Math.min(3, Math.floor(p)); return mix(r[k], r[k + 1], p - k); });
for (const t of Object.values(THEMES)) t.r7 = ramp7(t.ramp);
const lum = (h) => { const [r, g, b] = hex2(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

// ---------- helpers ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f1 = (n) => (Math.round(n * 100) / 100).toString();
const dl = (s) => `animation-delay:${f1(s)}s`;
const compact = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n));
const fmtDate = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const hash7 = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(16).padStart(8, '0').slice(0, 7); };
function wrap(text, max) {
  const out = []; let line = '';
  for (const w of text.split(/\s+/)) {
    if ((line + ' ' + w).trim().length > max) { out.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out;
}

const baseCss = (D) => `
text{font-family:JB,monospace}.b{font-weight:700}
.pop,.drop,.flip,.fade,.slide,.grow,.sweep{animation-duration:${D}s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:cubic-bezier(.3,.7,.3,1);transform-box:fill-box;transform-origin:center}
.pop{animation-name:pop}.drop{animation-name:drop}.flip{animation-name:flip}.fade{animation-name:fade}.slide{animation-name:slide}.grow{animation-name:grow;transform-origin:50% 0}
@keyframes pop{0%{opacity:0;transform:scale(.2)}3%{opacity:1;transform:scale(1.18)}5%,86%{opacity:1;transform:scale(1)}90%,100%{opacity:0;transform:scale(.2)}}
@keyframes drop{0%{opacity:0;transform:translateY(-70px)}4%{opacity:1;transform:translateY(3px)}6%,86%{opacity:1;transform:translateY(0)}90%,100%{opacity:0;transform:translateY(0)}}
@keyframes flip{0%{opacity:0;transform:scaleY(0)}5%{opacity:1;transform:scaleY(1.06)}7%,86%{opacity:1;transform:scaleY(1)}90%,100%{opacity:0;transform:scaleY(0)}}
@keyframes fade{0%{opacity:0}4%,86%{opacity:1}90%,100%{opacity:0}}
@keyframes slide{0%{opacity:0;transform:translateX(-18px)}4%,86%{opacity:1;transform:none}90%,100%{opacity:0;transform:none}}
@keyframes grow{0%{opacity:1;transform:scaleY(0)}10%,86%{opacity:1;transform:scaleY(1)}90%,100%{opacity:0;transform:scaleY(1)}}
.tw,.pulse,.scan,.ring{opacity:0}
.tw{animation-name:tw;animation-iteration-count:infinite;animation-timing-function:ease-in-out}
@keyframes tw{0%,100%{opacity:0}50%{opacity:.95}}
.pulse{animation:pulse 2.4s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:.1}50%{opacity:.55}}
.blink{animation:blink 1.1s steps(1) infinite}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}
.bob{animation:bob 3.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
.ring{animation:ring 2.2s ease-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes ring{0%{opacity:.85;transform:scale(1)}100%{opacity:0;transform:scale(2.8)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.tw,.pulse,.ring,.scan{opacity:0!important}}`;

// A card is built as: { w, h, D, inner, defs, css, chars, label }
async function toSvg(c, th) {
  const text = [...c.chars].join('');
  const faces = [];
  for (const wgt of [400, 700]) {
    const b = await subsetFont(FONT[wgt], text, { targetFormat: 'woff2' });
    faces.push(`@font-face{font-family:JB;font-weight:${wgt};src:url(data:font/woff2;base64,${Buffer.from(b).toString('base64')}) format('woff2')}`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${c.w}" height="${c.h}" viewBox="0 0 ${c.w} ${c.h}" role="img" aria-label="${esc(c.label)}"><title>${esc(c.label)}</title><defs>${c.defs ?? ''}<style>${faces.join('')}${baseCss(c.D)}${c.css ?? ''}</style></defs><rect x=".5" y=".5" width="${c.w - 1}" height="${c.h - 1}" rx="14" fill="${th.bg}" stroke="${th.border}"/>${c.inner}</svg>`;
}
function newCard(w, h, D, label) {
  const chars = new Set(' ');
  const T = (s) => { for (const ch of String(s)) chars.add(ch); return esc(s); };
  return { w, h, D, label, chars, T };
}
function heading(c, th, label, cmd, extraRight = '') {
  const T = c.T;
  const lx = 64, cx = lx + label.length * 10.8 + 16;
  return `<rect x="40" y="36" width="14" height="14" rx="3" fill="${th.ramp[3]}"/><text class="b" x="${lx}" y="48" font-size="18" fill="${th.text}">${T(label)}</text><text x="${f1(cx)}" y="48" font-size="14" fill="${th.sub}">${T(cmd)}</text>${extraRight ? `<text x="${c.w - 40}" y="48" font-size="13" text-anchor="end" fill="${th.sub}">${T(extraRight)}</text>` : ''}`;
}
const sampleTag = (c) => (SAMPLE ? 'Sample data' : '');

// ---------- photo ----------
const N = 64; // photo grid size (N x N squares)
async function preparePhoto() {
  const { data: px, info } = await sharp(P('profile/avatar.jpg'))
    .extract({ left: 220, top: 175, width: 600, height: 600 })
    .toColourspace('b-w')
    .resize(256, 256, { kernel: 'lanczos3' })
    .clahe({ width: 16, height: 16, maxSlope: 2 })
    .sharpen({ sigma: 2, m1: 2.5, m2: 3 })
    .resize(N, N, { kernel: 'lanczos3' })
    .normalise({ lower: 2, upper: 98 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const L = [], M = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    L.push(px[(y * N + x) * info.channels] / 255);
    const cx = ((x + 0.5) * 40) / N, cy = ((y + 0.5) * 40) / N;
    const head = ((cx - 21.2) / 14.2) ** 2 + ((cy - 19.6) / 19.4) ** 2 <= 1;
    const body = cy >= 31 && cx <= 28.2 + (cy - 31) * 1.1 && cx >= 7 - 1.5 * (cy - 32.3);
    M.push(head || body ? 1 : 0);
  }
  return { L, M };
}
function photoShades(photo, mode) {
  const vals = photo.L.filter((_, i) => photo.M[i]).map((v) => (mode === 'light' ? 1 - v : v)).sort((a, b) => a - b);
  const lo = vals[Math.floor(vals.length * 0.04)], hi = vals[Math.floor(vals.length * 0.96)];
  return photo.L.map((v, i) => {
    if (!photo.M[i]) return 0;
    const t = Math.min(1, Math.max(0, ((mode === 'light' ? 1 - v : v) - lo) / (hi - lo)));
    return Math.max(1, Math.round(Math.pow(t, mode === 'dark' ? 1.15 : 0.85) * 6));
  });
}

// ---------- 5x7 pixel font ----------
const GLYPH = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110',
  D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001', I: '01110 00100 00100 00100 00100 00100 01110',
  J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000', Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 11011 10001', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
};

// ---------- cards ----------
function headerCard(th, photo, mode) {
  const c = newCard(1280, 420, 13, `${cfg.name}: ${cfg.role}`);
  const T = c.T;
  const shades = photoShades(photo, mode);
  const rnd = rngFrom(11);
  let g = '';
  const step = 340 / N, csz = step - 0.4;
  const diag = new Map();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const s = shades[y * N + x];
    const rect = `<rect x="${f1(40 + x * step)}" y="${f1(40 + y * step)}" width="${f1(csz)}" height="${f1(csz)}" rx="1.2" fill="${th.r7[s]}"/>`;
    if (s === 0) g += rect;
    else diag.set(x + y, (diag.get(x + y) ?? '') + rect);
  }
  for (const [d, cells] of [...diag].sort((a, b) => a[0] - b[0])) g += `<g class="pop" style="${dl(0.1 + d * 0.0125)}">${cells}</g>`;
  // idle effects: a light band scanning down the photo
  const scanH = 70;
  g += `<g clip-path="url(#pc)"><rect class="scan" x="40" y="${40 - scanH}" width="340" height="${scanH}" fill="url(#sv)" style="animation:scany 5.5s ease-in-out infinite"/></g>`;
  const name = cfg.name.toUpperCase().split('').map((ch) => GLYPH[ch]?.split(' ') ?? null);
  const cols = name.length * 6 - 1 + 2, rows = 9;
  const gx = 450, gy = 52, gw = 790, st = gw / cols, cs = st - 3.2;
  const lit = new Set();
  name.forEach((glyph, li) => glyph && glyph.forEach((row, r) => [...row].forEach((v, k) => v === '1' && lit.add(`${1 + li * 6 + k},${1 + r}`))));
  let bgc = '', fg = '';
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const x = f1(gx + k * st), y = f1(gy + r * st);
    const v = rnd();
    bgc += `<rect x="${x}" y="${y}" width="${f1(cs)}" height="${f1(cs)}" rx="3.2" fill="${th.r7[v < 0.62 ? 0 : v < 0.93 ? 1 : 2]}"/>`;
    if (lit.has(`${k},${r}`)) fg += `<rect class="pop" x="${x}" y="${y}" width="${f1(cs)}" height="${f1(cs)}" rx="3.2" fill="${th.ramp[3]}" style="${dl(0.5 + k * 0.055)}"/>`;
  }
  const gridH = rows * st;
  const sweepW = 120;
  // twinkling squares in the name grid (idle, never clears)
  let tw = '';
  for (let i = 0; i < 34; i++) {
    const k = Math.floor(rnd() * cols), r = Math.floor(rnd() * rows);
    if (lit.has(`${k},${r}`)) continue;
    tw += `<rect class="tw" x="${f1(gx + k * st)}" y="${f1(gy + r * st)}" width="${f1(cs)}" height="${f1(cs)}" rx="3.2" fill="${th.ramp[i % 3 === 0 ? 3 : 2]}" style="animation-duration:${f1(2.2 + rnd() * 3)}s;animation-delay:${f1(rnd() * 5)}s"/>`;
  }
  const scanDef = `<linearGradient id="sv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${th.glow}" stop-opacity="0"/><stop offset=".5" stop-color="${th.glow}" stop-opacity="${mode === 'dark' ? 0.35 : 0.6}"/><stop offset="1" stop-color="${th.glow}" stop-opacity="0"/></linearGradient><clipPath id="pc"><rect x="40" y="40" width="340" height="340" rx="4"/></clipPath>`;
  c.defs = scanDef + `<linearGradient id="sw"><stop offset="0" stop-color="${th.glow}" stop-opacity="0"/><stop offset=".5" stop-color="${th.glow}" stop-opacity="${mode === 'dark' ? 0.32 : 0.55}"/><stop offset="1" stop-color="${th.glow}" stop-opacity="0"/></linearGradient><clipPath id="gc"><rect x="${gx - 2}" y="${gy - 2}" width="${gw + 4}" height="${f1(gridH + 4)}"/></clipPath>`;
  c.css = `@keyframes scany{0%{opacity:0;transform:translateY(0)}10%{opacity:1}65%{opacity:1;transform:translateY(${340 + scanH}px)}75%,100%{opacity:0;transform:translateY(${340 + scanH}px)}}.sweep{animation-name:sweep;animation-timing-function:ease-in-out}@keyframes sweep{0%,19%{opacity:0;transform:translateX(0)}20%{opacity:1}34%{opacity:1;transform:translateX(${gw + sweepW}px)}35%,100%{opacity:0;transform:translateX(${gw + sweepW}px)}}`;
  const lines = ['Backend and DevOps engineer'];
  const ry = gy + gridH + 52;
  const locW = cfg.location.length * 11.4;
  c.inner = g + bgc + fg + tw +
    `<g clip-path="url(#gc)"><rect class="sweep" x="${gx - sweepW}" y="${gy}" width="${sweepW}" height="${f1(gridH)}" fill="url(#sw)"/></g>` +
    lines.map((l, i) => `<text class="b fade" x="${gx}" y="${ry + i * 34}" font-size="25" fill="${th.text}" style="${dl(2.4 + i * 0.2)}">${T(l)}</text>`).join('') +
    `<rect class="pop" x="${gx}" y="${ry + lines.length * 34 + 30}" width="14" height="14" rx="3" fill="${th.ramp[3]}" style="${dl(2.9)}"/><text class="fade" x="${gx + 26}" y="${ry + lines.length * 34 + 42}" font-size="19" fill="${th.sub}" style="${dl(3)}">${T(cfg.location)}</text><rect class="blink" x="${f1(gx + 34 + locW)}" y="${ry + lines.length * 34 + 27}" width="10" height="19" fill="${th.ramp[3]}"/>`;
  // phrases take turns: a background-coloured cover slides off each one, letter by letter
  const slot = 3.5, total = cfg.typing.length * slot, cw = 13.2;
  cfg.typing.forEach((phrase, i) => {
    const n = phrase.length, w = n * cw, a = (i / cfg.typing.length) * 100, share = 100 / cfg.typing.length;
    const typed = a + share * 0.55, end = a + share - 0.5;
    c.css += `.ph${i}{animation:ph${i} ${total}s steps(1) infinite}@keyframes ph${i}{0%{opacity:${i ? 0 : 1}}${i ? `${f1(a)}%{opacity:1}` : ''}${f1(end)}%,100%{opacity:0}}.cv${i}{animation:cv${i} ${total}s infinite}@keyframes cv${i}{0%{transform:translateX(0);animation-timing-function:step-end}${f1(a + 0.01)}%{transform:translateX(0);animation-timing-function:steps(${n})}${f1(typed)}%,100%{transform:translateX(${f1(w)}px)}}`;
    const y = ry + 36;
    c.inner += `<g class="ph${i}" opacity="${i ? 0 : 1}"><text x="${gx}" y="${y}" font-size="22" fill="${th.ramp[3]}">${T(phrase)}</text><g class="cv${i}" style="transform:translateX(${f1(w)}px)"><rect x="${gx}" y="${y - 22}" width="${f1(790 - w > 0 ? w + 2 : w)}" height="30" fill="${th.bg}"/><rect class="blink" x="${gx + 2}" y="${y - 19}" width="11" height="23" fill="${th.ramp[3]}"/></g></g>`;
  });
  return c;
}

function aboutCard(th) {
  const items = cfg.about;
  const rowH = 54, top = 108;
  const c = newCard(1280, top + items.length * rowH + 14, 14, 'About, as a git log');
  const T = c.T;
  const x0 = 66;
  const lastY = top + (items.length - 1) * rowH;
  let inner = heading(c, th, 'about', 'git log --graph');
  inner += `<rect class="grow" x="${x0 - 1}" y="${top}" width="2" height="${lastY - top}" fill="${th.ramp[3]}" style="${dl(0.3)}"/>`;
  items.forEach((it, i) => {
    const y = top + i * rowH, d = 0.4 + i * 0.5;
    const hash = hash7(it.msg);
    const head = i === 0;
    inner += head
      ? `<circle class="pop" cx="${x0}" cy="${y}" r="8" fill="${th.bg}" stroke="${th.ramp[3]}" stroke-width="3" style="${dl(d)}"/>`
      : `<circle class="pop" cx="${x0}" cy="${y}" r="7" fill="${th.ramp[3]}" style="${dl(d)}"/>`;
    if (head) inner += `<circle class="ring" cx="${x0}" cy="${y}" r="8" fill="none" stroke="${th.ramp[3]}" stroke-width="2"/>`;
    inner += `<g class="slide" style="${dl(d)}"><text x="${x0 + 34}" y="${y + 6}" font-size="20" fill="${th.ramp[3]}">${T(hash)}</text>`;
    let mx = x0 + 34 + 8 * 12;
    if (head) { inner += `<text class="b" x="${mx}" y="${y + 6}" font-size="20" fill="${th.ramp[3]}">${T('(HEAD -> main)')}</text>`; mx += 15 * 12; }
    inner += `<text x="${mx}" y="${y + 6}" font-size="20" fill="${th.text}">${T(it.msg)}</text><text x="${c.w - 40}" y="${y + 6}" font-size="16" text-anchor="end" fill="${th.sub}">${T(it.date)}</text></g>`;
    if (head) inner += `<rect class="blink" x="${f1(mx + it.msg.length * 12 + 8)}" y="${y - 12}" width="11" height="22" fill="${th.ramp[3]}"/>`;
  });
  c.inner = inner;
  return c;
}

const lineIcons = {
  cloud: 'M7 18a4.5 4.5 0 0 1-.6-8.96A6.2 6.2 0 0 1 18 8.6 4.7 4.7 0 0 1 17.5 18z',
  mail: 'M3 6h18v12H3zM3 7l9 6.5L21 7',
  code: 'M9 7l-5 5 5 5M15 7l5 5-5 5M13.5 5l-3 14',
};
const findIcon = (slug) => Object.values(si).find((i) => i && i.slug === slug);
const missingIcons = [];
function iconSvg(slug, x, y, size, color, th, fallback = 'code') {
  const ic = findIcon(slug);
  const k = size / 24;
  if (ic) return `<path transform="translate(${f1(x)} ${f1(y)}) scale(${f1(k)})" d="${ic.path}" fill="${color}"/>`;
  missingIcons.push(slug);
  return `<path transform="translate(${f1(x)} ${f1(y)}) scale(${f1(k)})" d="${lineIcons[fallback]}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
}
function iconColor(slug, th, mode) {
  const ic = findIcon(slug);
  if (!ic) return th.text;
  const hx = '#' + ic.hex, l = lum(hx);
  if (mode === 'dark' && l < 0.2) return th.text;
  if (mode === 'light' && l > 0.82) return th.text;
  return hx;
}

function stackCard(th, mode) {
  const tools = cfg.stack, perRow = 8, tw = 150, tH = 108, step = tw + 16;
  const rows = Math.ceil(tools.length / perRow);
  const c = newCard(1280, 84 + rows * (tH + 16) + 12, 13, 'Tech stack');
  const T = c.T;
  let inner = heading(c, th, 'stack', `ls ~/stack | wc -l   ${tools.length}`);
  let body = '';
  for (let row = 0; row < rows; row++) {
    const set = tools.slice(row * perRow, (row + 1) * perRow), span = set.length * step, y = 84 + row * (tH + 16);
    let tiles = '';
    [...set, ...set, ...set].slice(0, set.length + 9).forEach((t, i) => {
      const x = 40 + i * step;
      tiles += `<rect x="${x}" y="${y}" width="${tw}" height="${tH}" rx="12" fill="${mode === 'dark' ? '#1C0F10' : '#FFFFFF'}" stroke="${th.border}"/>${iconSvg(t.icon, x + tw / 2 - 20, y + 18, 40, iconColor(t.icon, th, mode), th, ['azure', 'microsoftazure', 'amazonaws'].includes(t.icon) ? 'cloud' : 'code')}<text x="${x + tw / 2}" y="${y + 88}" font-size="14" text-anchor="middle" fill="${th.text}">${T(t.name)}</text>`;
    });
    const [from, to] = row % 2 ? [-span, 0] : [0, -span];
    c.css = (c.css ?? '') + `.belt${row}{animation:belt${row} ${24 + row * 4}s linear infinite}@keyframes belt${row}{from{transform:translateX(${from}px)}to{transform:translateX(${to}px)}}`;
    body += `<g class="belt${row}">${tiles}</g>`;
  }
  c.defs = `<clipPath id="belts"><rect x="16" y="70" width="${c.w - 32}" height="${c.h - 80}"/></clipPath>`;
  c.inner = inner + `<g clip-path="url(#belts)">${body}</g>`;
  return c;
}

function statsCard(th) {
  const t = data.totals;
  const items = [['commits', t.commits], ['PRs', t.prs], ['issues', t.issues], ['stars', t.stars], ['repos', t.repos]];
  const c = newCard(630, 372, 12, 'GitHub stats as towers of blocks');
  const T = c.T;
  const base = 322, bh = 17, gap = 3;
  let inner = heading(c, th, 'stats', 'git shortlog -sn', sampleTag(c));
  const maxBlocks = 10, top = Math.max(...items.map((i) => i[1]), 10);
  items.forEach(([label, v], k) => {
    const cx = 40 + 55 + k * 110;
    const n = v <= 0 ? 0 : Math.max(1, Math.round((Math.log10(v + 1) / Math.log10(top + 1)) * maxBlocks));
    for (let i = 0; i < maxBlocks; i++) {
      const y = base - (i + 1) * (bh + gap) + gap;
      if (i >= n) { inner += `<rect x="${cx - 28}" y="${y}" width="56" height="${bh}" rx="3" fill="${th.ramp[0]}"/>`; continue; }
      const shade = th.r7[Math.min(6, 1 + Math.round((i / Math.max(1, n - 1)) * 5))];
      inner += `<rect class="drop" x="${cx - 28}" y="${y}" width="56" height="${bh}" rx="3" fill="${shade}" style="${dl(0.3 + k * 0.28 + i * 0.07)}"/>`;
    }
    if (n > 0) inner += `<rect class="pulse" x="${cx - 28}" y="${base - n * (bh + gap) + gap}" width="56" height="${bh}" rx="3" fill="${th.glow}" style="animation-delay:${f1(3 + k * 0.5)}s;animation-duration:${f1(2.2 + k * 0.3)}s"/>`;
    const ty = base - n * (bh + gap) - 6;
    inner += `<text class="b fade" x="${cx}" y="${ty}" font-size="20" text-anchor="middle" fill="${th.text}" style="${dl(0.3 + k * 0.28 + n * 0.07 + 0.1)}">${T(compact(v))}</text><text x="${cx}" y="${base + 26}" font-size="14" text-anchor="middle" fill="${th.sub}">${T(label)}</text>`;
  });
  c.inner = inner;
  return c;
}

function languagesCard(th) {
  const total = data.languages.reduce((a, l) => a + l.size, 0) || 1;
  const top = data.languages.slice(0, 4);
  const other = total - top.reduce((a, l) => a + l.size, 0);
  const parts = [...top.map((l) => ({ name: l.name, v: l.size }))];
  if (other > 0) parts.push({ name: 'Other', v: other });
  // largest remainder -> exactly 100 squares
  let alloc = parts.map((p) => ({ ...p, n: Math.floor((p.v / total) * 100), r: ((p.v / total) * 100) % 1 }));
  let left = 100 - alloc.reduce((a, p) => a + p.n, 0);
  [...alloc].sort((a, b) => b.r - a.r).slice(0, left).forEach((p) => p.n++);
  const shadeIdx = [3, 4, 2, 1, 0];
  const c = newCard(630, 372, 12, 'Languages as a 10 by 10 grid');
  const T = c.T;
  let inner = heading(c, th, 'languages', 'git ls-files | by ext', sampleTag(c));
  const cell = 22, st = 26, gx = 40, gy = 84;
  const seq = [];
  alloc.forEach((p, pi) => { for (let i = 0; i < p.n; i++) seq.push(pi); });
  seq.forEach((pi, i) => {
    const x = gx + (i % 10) * st, y = gy + Math.floor(i / 10) * st;
    const isOther = parts[pi].name === 'Other';
    inner += `<rect class="pop" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4" fill="${th.ramp[shadeIdx[pi]]}"${isOther ? ` stroke="${th.border}"` : ''} style="${dl(0.2 + i * 0.045)}"/>`;
  });
  const lr = rngFrom(5);
  for (let i = 0; i < 12; i++) {
    const s = Math.floor(lr() * seq.length);
    inner += `<rect class="tw" x="${gx + (s % 10) * st}" y="${gy + Math.floor(s / 10) * st}" width="${cell}" height="${cell}" rx="4" fill="${th.glow}" style="animation-duration:${f1(2 + lr() * 2.5)}s;animation-delay:${f1(3 + lr() * 4)}s"/>`;
  }
  alloc.forEach((p, pi) => {
    const y = 108 + pi * 40, lx = 340;
    inner += `<g class="fade" style="${dl(0.8 + pi * 0.5)}"><rect x="${lx}" y="${y - 14}" width="18" height="18" rx="4" fill="${th.ramp[shadeIdx[pi]]}"${p.name === 'Other' ? ` stroke="${th.border}"` : ''}/><text x="${lx + 30}" y="${y}" font-size="16" fill="${th.text}">${T(p.name)}</text><text class="b" x="${c.w - 40}" y="${y}" font-size="16" text-anchor="end" fill="${th.text}">${T(p.n + '%')}</text></g>`;
  });
  c.inner = inner;
  return c;
}

function streakStats(weeks) {
  const days = weeks.flat();
  let best = { len: 0, start: 0 }, run = 0;
  days.forEach((d, i) => { if (d.count > 0) { run++; if (run > best.len) best = { len: run, start: i - run + 1 }; } else run = 0; });
  let end = days.length - 1;
  if (end >= 0 && days[end].count === 0) end--;
  let cur = 0;
  while (end - cur >= 0 && days[end - cur].count > 0) cur++;
  return { best, cur, curEnd: end, days };
}
function streakCard(th) {
  const weeks = data.calendar.weeks;
  const { best, cur, curEnd, days } = streakStats(weeks);
  const c = newCard(1280, 352, 14, 'Contribution streak');
  const T = c.T;
  let inner = heading(c, th, 'streak', 'git log --since="1 year ago"', sampleTag(c));
  const max = Math.max(...days.map((d) => d.count), 1);
  const lvl = (n) => (n === 0 ? 0 : n <= max * 0.25 ? 1 : n <= max * 0.5 ? 2 : n <= max * 0.75 ? 3 : 4);
  const cell = 14, st = 17, gx = 40, gy = 92;
  const pos = (di) => { const w = Math.floor((di + (7 - weeks[0].length)) / 7), d = (di + (7 - weeks[0].length)) % 7; return [gx + w * st, gy + d * st]; };
  // The first week can be partial; the API lists days from the first day present.
  days.forEach((d, i) => {
    const [x, y] = pos(i);
    inner += `<rect class="pop" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${th.ramp[lvl(d.count)]}" style="${dl(0.1 + ((x - gx) / st) * 0.035)}"/>`;
  });
  const spread = Math.min(0.09, 4.2 / Math.max(best.len, 1));
  for (let k = 0; k < best.len; k++) {
    const [x, y] = pos(best.start + k);
    inner += `<rect class="pop" x="${x - 1.5}" y="${y - 1.5}" width="${cell + 3}" height="${cell + 3}" rx="4" fill="${th.ramp[4]}" stroke="${th.text}" stroke-width="1.5" style="${dl(2.6 + k * spread)}"/>`;
  }
  // idle: twinkles and a scanning light band across the year
  const sr = rngFrom(9);
  for (let i = 0; i < 30; i++) {
    const [x, y] = pos(Math.floor(sr() * days.length));
    inner += `<rect class="tw" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${th.glow}" style="animation-duration:${f1(2 + sr() * 3)}s;animation-delay:${f1(3 + sr() * 5)}s"/>`;
  }
  const gwid = 53 * st;
  c.defs = `<linearGradient id="sh"><stop offset="0" stop-color="${th.glow}" stop-opacity="0"/><stop offset=".5" stop-color="${th.glow}" stop-opacity=".45"/><stop offset="1" stop-color="${th.glow}" stop-opacity="0"/></linearGradient><clipPath id="cg"><rect x="${gx}" y="${gy}" width="${gwid}" height="${7 * st}"/></clipPath>`;
  c.css = `@keyframes scanx{0%{opacity:0;transform:translateX(0)}8%{opacity:1}55%{opacity:1;transform:translateX(${gwid + 90}px)}62%,100%{opacity:0;transform:translateX(${gwid + 90}px)}}`;
  inner += `<g clip-path="url(#cg)"><rect class="scan" x="${gx - 90}" y="${gy}" width="90" height="${7 * st}" fill="url(#sh)" style="animation:scanx 7s ease-in-out infinite 3s"/></g>`;
  // legend
  const ly = gy + 7 * st + 28;
  inner += `<text x="${gx}" y="${ly + 11}" font-size="13" fill="${th.sub}">${T('less')}</text>` + [0, 1, 2, 3, 4].map((i) => `<rect x="${gx + 42 + i * 19}" y="${ly}" width="14" height="14" rx="3" fill="${th.ramp[i]}"/>`).join('') + `<text x="${gx + 42 + 5 * 19 + 6}" y="${ly + 11}" font-size="13" fill="${th.sub}">${T('more')}</text>`;
  inner += `<rect x="${gx + 330}" y="${ly - 1.5}" width="17" height="17" rx="4" fill="${th.ramp[4]}" stroke="${th.text}" stroke-width="1.5"/><text x="${gx + 356}" y="${ly + 11}" font-size="13" fill="${th.sub}">${T(`longest streak, ${best.len} days`)}</text>`;
  const sx = 985;
  const fs = days.length ? fmtDate(days[0].date) : '', fe = days.length ? fmtDate(days[days.length - 1].date) : '';
  const blocks = [
    [String(data.calendar.total), 'Total contributions', `${fs} - ${fe}`],
    [`${cur}`, 'Current streak', cur ? `${fmtDate(days[curEnd - cur + 1].date)} - ${fmtDate(days[curEnd].date)}` : 'no active streak'],
    [`${best.len}`, 'Longest streak', best.len ? `${fmtDate(days[best.start].date)} - ${fmtDate(days[best.start + best.len - 1].date)}` : '-'],
  ];
  blocks.forEach(([n, l, d], i) => {
    const y = 112 + i * 82;
    inner += `<g class="slide" style="${dl(0.6 + i * 0.4)}"><text class="b" x="${sx}" y="${y}" font-size="34" fill="${i === 2 ? th.ramp[3] : th.text}">${T(n)}</text><text class="b" x="${sx}" y="${y + 22}" font-size="14" fill="${th.text}">${T(l)}</text><text x="${sx}" y="${y + 42}" font-size="12" fill="${th.sub}">${T(d)}</text></g>`;
  });
  c.inner = inner;
  return c;
}

function impactCard(th) {
  const m = cfg.impact;
  const c = newCard(1280, 442, 16, `Impact: ${m.before} to ${m.after}. ` + m.numbers.map((n) => n.join(' ')).join(', '));
  const T = c.T;
  let inner = heading(c, th, 'impact', 'git diff --stat production');
  const n = 48, st = 20, gx = 150;
  [['before', m.before, 82], ['after', m.after, 130]].forEach(([label, value, y], row) => {
    inner += `<text class="b" x="40" y="${y + 22}" font-size="18" fill="${th.text}">${T(label)}</text>`;
    for (let i = 0; i < n; i++) {
      const x = gx + i * st;
      inner += `<rect x="${x}" y="${y}" width="16" height="30" rx="4" fill="${th.ramp[0]}"/>`;
      // the slow row really takes 12 seconds to fill, the fast one is instant
      if (row === 0 || i < 2) inner += `<rect class="pop" x="${x}" y="${y}" width="16" height="30" rx="4" fill="${row ? th.ramp[3] : th.ramp[2]}" style="${dl(0.5 + (row ? i * 0.07 : i * 0.25))}"/>`;
    }
    inner += `<text class="b" x="${c.w - 40}" y="${y + 24}" font-size="26" text-anchor="end" fill="${row ? th.ramp[3] : th.text}">${T(value)}</text>`;
  });
  inner += `<text x="${gx}" y="190" font-size="14" fill="${th.sub}">${T(m.caption)}</text>`;
  const w = (1200 - 3 * 16) / 4;
  m.numbers.forEach(([num, label], i) => {
    const x = 40 + i * (w + 16);
    inner += `<g class="flip" style="${dl(0.4 + i * 0.3)}"><rect x="${f1(x)}" y="214" width="${f1(w)}" height="190" rx="14" fill="${th.ramp[0]}"/><text class="b" x="${f1(x + w / 2)}" y="304" font-size="64" text-anchor="middle" fill="${th.ramp[3]}">${T(num)}</text>`;
    wrap(label, 22).forEach((l, j) => (inner += `<text x="${f1(x + w / 2)}" y="${346 + j * 22}" font-size="16" text-anchor="middle" fill="${th.text}">${T(l)}</text>`));
    inner += `</g><rect class="pulse" x="${f1(x)}" y="214" width="${f1(w)}" height="190" rx="14" fill="none" stroke="${th.ramp[3]}" stroke-width="2.5" style="animation-delay:${f1(i * 0.6)}s"/>`;
  });
  c.inner = inner;
  return c;
}

// Two runs: the first is blocked by the security scan, the second ships.
function pipelineCard(th) {
  const c = newCard(1280, 300, 12, 'My pipeline: commit, build, test, security scan, deploy, monitor. A vulnerable build is blocked, the fixed one ships.');
  const T = c.T;
  const stages = [['commit', 'git push'], ['build', 'docker'], ['test', 'unit + e2e'], ['scan', 'ZAP + Trivy'], ['deploy', 'blue/green'], ['monitor', 'Grafana']];
  const step = 206, bw = 170;
  const run1 = [0, 8, 16, 24], run2 = [46, 53, 60, 67, 75, 83];
  let css = '';
  const show = (name, a, b) => {
    css += `.${name}{animation:${name} 12s linear infinite}@keyframes ${name}{0%{opacity:${a === 0 ? 1 : 0}}${a ? `${a - 0.1}%{opacity:0}` : ''}${a}%,${b}%{opacity:1}${b + 2}%,100%{opacity:0}}`;
    return name;
  };
  let inner = heading(c, th, 'pipeline', 'gitlab-ci run');
  inner += `<rect x="${40 + bw / 2}" y="197" width="${step * 5}" height="4" rx="2" fill="${th.ramp[1]}"/>`;
  stages.forEach(([name, tool], i) => {
    const x = 40 + i * step, mid = x + bw / 2;
    const box = (fill, stroke, ink, sub) => `<rect x="${x}" y="76" width="${bw}" height="90" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/><text class="b" x="${mid}" y="117" font-size="21" text-anchor="middle" fill="${ink}">${T(name)}</text><text x="${mid}" y="145" font-size="14" text-anchor="middle" fill="${sub}">${T(tool)}</text>`;
    inner += box(th.ramp[0], th.border, th.text, th.sub);
    inner += `<circle cx="${mid}" cy="199" r="8" fill="${th.bg}" stroke="${th.ramp[3]}" stroke-width="3"/>`;
    const lit = box('#E1141A', '#E1141A', '#FFFFFF', '#FFE1DE');
    if (i < 3) inner += `<g opacity="0" class="${show(`a${i}`, run1[i], 42)}">${lit}</g>`;
    if (i === 3) inner += `<g opacity="0" class="${show('fail', run1[3], 42)}">${box(th.bg, th.ramp[3], th.ramp[3], th.ramp[3])}<path d="M${mid - 9} 190l18 18M${mid + 9} 190l-18 18" stroke="${th.text}" stroke-width="5" stroke-linecap="round"/></g>`;
    inner += `<g opacity="0" class="${show(`b${i}`, run2[i], 95)}">${lit}<circle cx="${mid}" cy="199" r="8" fill="${th.ramp[3]}"/></g>`;
  });
  const move = (keys) => keys.map(([p, i, o]) => `${p}%{transform:translateX(${i * step}px);opacity:${o}}`).join('');
  css += `.pk{animation:pk 12s ease-in-out infinite}@keyframes pk{${move([[0, 0, 1], [8, 1, 1], [16, 2, 1], [24, 3, 1], [30, 3, 0], [45, 0, 0], [46, 0, 1], [53, 1, 1], [60, 2, 1], [67, 3, 1], [75, 4, 1], [83, 5, 1], [95, 5, 1], [97, 5, 0], [100, 0, 0]])}}`;
  inner += `<rect class="pk" x="${40 + bw / 2 - 13}" y="186" width="26" height="26" rx="7" fill="${th.ramp[4]}" stroke="${th.text}" stroke-width="2"/>`;
  [['$ scan: vulnerable dependency found, pipeline blocked', 24, 42], ['$ dependency updated, pushed again', 46, 72], ['$ deployed blue/green with zero downtime', 75, 95]].forEach(([msg, a, b], i) => {
    inner += `<text opacity="0" class="b ${show(`m${i}`, a, b)}" x="40" y="260" font-size="19" fill="${i === 0 ? th.ramp[3] : th.text}">${T(msg)}</text>`;
  });
  // still picture for visitors who turn animations off: the successful run
  css += '@media (prefers-reduced-motion:reduce){.b0,.b1,.b2,.b3,.b4,.b5,.m2{opacity:1}.pk{transform:translateX(1030px)}}';
  c.css = css;
  c.inner = inner;
  return c;
}

function liveCard(th) {
  const c = newCard(1280, 400, 12, 'Live traffic: requests flow from users through a gateway to the API, which switches between blue and green versions without downtime');
  const T = c.T;
  let inner = heading(c, th, 'live', 'kubectl get traffic --watch');
  const node = (x, y, w, title, sub) => `<rect x="${x}" y="${y - 36}" width="${w}" height="72" rx="12" fill="${th.ramp[0]}" stroke="${th.border}" stroke-width="2"/><text class="b" x="${x + w / 2}" y="${y - 4}" font-size="18" text-anchor="middle" fill="${th.text}">${T(title)}</text><text x="${x + w / 2}" y="${y + 20}" font-size="13" text-anchor="middle" fill="${th.sub}">${T(sub)}</text>`;
  const flow = (d, n, dur, extra = '') => {
    let s = `<path d="${d}" fill="none" stroke="${th.ramp[1]}" stroke-width="3"/><g class="traffic ${extra}">`;
    for (let i = 0; i < n; i++) s += `<circle r="6" fill="${th.ramp[3]}"><animateMotion dur="${dur}s" begin="-${f1((i * dur) / n)}s" repeatCount="indefinite" path="${d}"/></circle>`;
    return s + '</g>';
  };
  inner += flow('M190 220H290', 3, 1.2) + flow('M450 220C500 220 500 140 560 140', 6, 1.5, 'blue') + flow('M450 220C500 220 500 300 560 300', 6, 1.5, 'green');
  inner += flow('M760 140C850 140 850 130 940 130', 4, 1.8, 'blue') + flow('M760 300C850 300 850 130 940 130', 4, 1.8, 'green');
  inner += flow('M760 140C850 140 850 220 940 220', 3, 2.1, 'blue') + flow('M760 300C850 300 850 220 940 220', 3, 2.1, 'green');
  inner += flow('M760 140C850 140 850 310 940 310', 2, 2.4, 'blue') + flow('M760 300C850 300 850 310 940 310', 2, 2.4, 'green');
  inner += node(40, 220, 150, 'users', 'requests') + node(290, 220, 160, 'gateway', 'routes traffic');
  [['blue', 140, 'API v1 (blue)'], ['green', 300, 'API v2 (green)']].forEach(([k, y, title]) => {
    inner += node(560, y, 200, title, 'NestJS') + `<g class="${k}"><rect x="560" y="${y - 36}" width="200" height="72" rx="12" fill="#E1141A"/><text class="b" x="660" y="${y - 4}" font-size="18" text-anchor="middle" fill="#FFFFFF">${T(title)}</text><text x="660" y="${y + 20}" font-size="13" text-anchor="middle" fill="#FFE1DE">${T('serving traffic')}</text></g>`;
  });
  inner += node(940, 130, 300, 'MongoDB', 'data') + node(940, 220, 300, 'Redis', 'cache') + node(940, 310, 300, 'n8n', 'carriers, invoices, email');
  inner += `<text x="40" y="376" font-size="15" fill="${th.sub}">${T('a new version takes over while requests keep flowing: zero downtime')}</text>`;
  c.css = `.blue{animation:blue 10s linear infinite}@keyframes blue{0%,45%{opacity:1}50%,95%{opacity:0}100%{opacity:1}}.green{opacity:0;animation:green 10s linear infinite}@keyframes green{0%,45%{opacity:0}50%,95%{opacity:1}100%{opacity:0}}@media (prefers-reduced-motion:reduce){.traffic circle{display:none}}`;
  c.inner = inner;
  return c;
}

function projectsHead(th) {
  const c = newCard(1280, 92, 12, 'Projects');
  c.inner = heading(c, th, 'projects', 'ls ~/code | head -4') +
    `<text class="fade" x="40" y="76" font-size="14" fill="${th.sub}" style="${dl(0.4)}">${c.T('Click a card to open the repo.')}</text>`;
  return c;
}
function projectCard(th, p, idx) {
  const c = newCard(630, 210, 12, `${p.name}: ${p.desc}`);
  const T = c.T;
  const lines = wrap(p.desc, 56).slice(0, 3);
  let inner = `<rect x="40" y="36" width="14" height="14" rx="3" fill="${th.ramp[3]}"/><text class="b" x="64" y="49" font-size="20" fill="${th.text}">${T(p.name.length > 38 ? p.name.slice(0, 37) + '~' : p.name)}</text>`;
  lines.forEach((l, i) => (inner += `<text class="fade" x="40" y="${88 + i * 24}" font-size="15" fill="${th.sub}" style="${dl(0.3 + i * 0.25)}">${T(l)}</text>`));
  inner += `<circle class="ring" cx="48" cy="170" r="6" fill="none" stroke="${th.ramp[3]}" stroke-width="1.5" style="animation-delay:${f1(idx * 0.5)}s"/><circle cx="48" cy="170" r="6" fill="${th.ramp[3]}"/><text x="62" y="175" font-size="14" fill="${th.text}">${T(p.lang)}</text>`;
  let tx = 62 + p.lang.length * 8.6 + 28;
  p.tags.forEach((tg, i) => {
    const w = tg.length * 8.4 + 22;
    inner += `<g class="pop" style="${dl(0.5 + i * 0.15 + idx * 0.1)}"><rect x="${f1(tx)}" y="155" width="${f1(w)}" height="26" rx="6" fill="${th.ramp[0]}"/><text x="${f1(tx + w / 2)}" y="173" font-size="13" text-anchor="middle" fill="${th.text}">${T(tg)}</text></g>`;
    tx += w + 8;
  });
  c.inner = inner;
  return c;
}

function linkCard(th, l, i) {
  const c = newCard(300, 84, 12, `${l.label}`);
  const T = c.T;
  const slug = { github: 'github', linkedin: 'linkedin', instagram: 'instagram', facebook: 'facebook', email: null }[l.type];
  const col = th.text;
  let ic;
  const letter = { linkedin: 'in', facebook: 'f' }[l.type];
  if (l.type === 'email') ic = `<path transform="translate(40 30) scale(1.0)" d="${lineIcons.mail}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  else if (findIcon(slug)) ic = iconSvg(slug, 40, 30, 24, col, th);
  else if (letter) ic = `<rect x="40" y="30" width="24" height="24" rx="5" fill="${col}"/><text class="b" x="52" y="48" font-size="15" text-anchor="middle" fill="${th.bg}">${T(letter)}</text>`;
  else ic = iconSvg(slug, 40, 30, 24, col, th);
  c.inner = `<g class="pop" style="${dl(0.2 + i * 0.15)}"><g class="bob" style="animation-delay:${f1(i * 0.4)}s">${ic}</g><text class="b" x="80" y="49" font-size="19" fill="${th.text}">${T(l.label)}</text></g><rect class="ring" x="${c.w - 54}" y="35" width="14" height="14" rx="3" fill="none" stroke="${th.ramp[3]}" stroke-width="1.5" style="animation-delay:${f1(i * 0.45)}s"/><rect x="${c.w - 54}" y="35" width="14" height="14" rx="3" fill="${th.ramp[3]}"/>`;
  return c;
}

function footerCard(th) {
  const c = newCard(1280, 170, 14, 'git push origin main, everything up-to-date');
  const T = c.T;
  let inner = `<text class="b" x="62" y="52" font-size="22" fill="${th.text}">${T('git push origin main')}</text><text class="b" x="40" y="52" font-size="22" fill="${th.ramp[3]}">${T('$')}</text>`;
  const n = 50, st = 23.6;
  for (let i = 0; i < n; i++) {
    inner += `<rect x="${f1(40 + i * st)}" y="78" width="19" height="19" rx="4" fill="${th.ramp[0]}"/><rect class="pop" x="${f1(40 + i * st)}" y="78" width="19" height="19" rx="4" fill="${th.r7[Math.min(6, 2 + Math.floor((i / n) * 5))]}" style="${dl(0.9 + i * 0.05)}"/>`;
  }
  c.defs = `<linearGradient id="fs"><stop offset="0" stop-color="${th.glow}" stop-opacity="0"/><stop offset=".5" stop-color="${th.glow}" stop-opacity=".5"/><stop offset="1" stop-color="${th.glow}" stop-opacity="0"/></linearGradient><clipPath id="fb"><rect x="40" y="78" width="${f1(n * st)}" height="19"/></clipPath>`;
  c.css = `@keyframes shim{0%{opacity:0;transform:translateX(0)}10%{opacity:1}60%{opacity:1;transform:translateX(${f1(n * st + 100)}px)}70%,100%{opacity:0;transform:translateX(${f1(n * st + 100)}px)}}`;
  inner += `<g clip-path="url(#fb)"><rect class="scan" x="-60" y="78" width="100" height="19" fill="url(#fs)" style="animation:shim 4.5s ease-in-out infinite 4s"/></g>`;
  const eu = 'Everything up-to-date';
  inner += `<text class="fade" x="40" y="138" font-size="18" fill="${th.sub}" style="${dl(3.6)}">${T(eu)}</text><rect class="blink" x="${f1(40 + eu.length * 10.8 + 8)}" y="122" width="10" height="19" fill="${th.ramp[3]}"/>`;
  const q = '"Talk is cheap. Show me the code." - Linus Torvalds';
  inner += `<text class="fade" x="${c.w - 40}" y="138" font-size="15" text-anchor="end" fill="${th.sub}" style="${dl(4)}">${T(q)}</text>`;
  c.inner = inner;
  return c;
}

// ---------- build ----------
const OUT = P('profile/cards');
await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(OUT, { recursive: true });
const photo = await preparePhoto();
const names = [];
async function emit(name, fn) {
  names.push(name);
  for (const mode of ['light', 'dark']) {
    const th = THEMES[mode];
    const card = fn(th, mode);
    await fs.writeFile(path.join(OUT, `${name}-${mode}.svg`), await toSvg(card, th));
  }
}
await emit('header', (th, m) => headerCard(th, photo, m));
await emit('impact', impactCard);
await emit('pipeline', pipelineCard);
await emit('live', liveCard);
await emit('about', aboutCard);
await emit('stack', stackCard);
await emit('stats', statsCard);
await emit('languages', languagesCard);
await emit('streak', streakCard);
await emit('games', (th) => {
  const c = newCard(1280, 92, 12, 'Contribution games');
  c.inner = heading(c, th, 'games', 'git log --graph --pretty=game') + `<text class="fade" x="40" y="76" font-size="14" fill="${th.sub}" style="${dl(0.4)}">${c.T('My commit history, but make it a game.')}</text>`;
  return c;
});
await emit('projects', projectsHead);
for (let i = 0; i < cfg.projects.length; i++) await emit(`project-${i + 1}`, (th) => projectCard(th, cfg.projects[i], i));
const links = cfg.links.filter((l) => l.url && l.url.trim());
for (let i = 0; i < links.length; i++) await emit(`link-${links[i].type}`, (th) => linkCard(th, links[i], i));
await emit('footer', footerCard);

const pic = (name, alt, width, href) => {
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" alt="${esc(alt)}" width="${width}"></picture>`;
  return href ? `<a href="${esc(href)}">${img}</a>` : img;
};
const L = [];
L.push(`<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->`);
L.push(pic('header', `${cfg.name}: ${cfg.role}. ${cfg.location}.`, '100%'));
L.push(pic('impact', `${cfg.impact.before} to ${cfg.impact.after}. ` + cfg.impact.numbers.map((n) => n.join(' ')).join(', '), '100%'));
L.push(pic('pipeline', 'A vulnerable build is blocked by the security scan, the fixed one is deployed blue/green', '100%'));
L.push(pic('live', 'Requests flowing through a gateway to blue and green versions of an API, with zero downtime', '100%'));
L.push(pic('about', 'About me, written as a git log', '100%'));
L.push(pic('stack', `Tech stack: ${cfg.stack.map((s) => s.name).join(', ')}`, '100%'));
L.push(`${pic('stats', 'GitHub stats: commits, pull requests, issues, stars and repos', '49%')}\n${pic('languages', 'Languages used, as a grid of 100 squares', '49%')}`);
L.push(pic('streak', 'Contribution streak over the last year', '100%'));
const OUTB = `https://raw.githubusercontent.com/${cfg.username}/${cfg.username}/output`;
L.push(pic('games', 'Contribution games', '100%'));
L.push(`<picture><source media="(prefers-color-scheme: dark)" srcset="${OUTB}/github-snake-dark.svg"><img src="${OUTB}/github-snake.svg" alt="A snake eating my contribution graph" width="100%"></picture>`);
L.push(`<img src="${OUTB}/space-shooter.gif" alt="A space shooter blasting through my contribution graph" width="100%">`);
L.push(pic('projects', 'Projects', '100%'));
for (let i = 0; i < cfg.projects.length; i += 2) {
  L.push(cfg.projects.slice(i, i + 2).map((p, j) => pic(`project-${i + j + 1}`, `${p.name}: ${p.desc}`, '49%', p.url)).join('\n'));
}
L.push(links.map((l) => pic(`link-${l.type}`, l.label, links.length === 4 ? '23%' : `${Math.floor(94 / links.length)}%`, l.url)).join('\n'));
L.push(pic('footer', 'git push origin main. Everything up-to-date.', '100%'));
await fs.writeFile(P('README.md'), L.join('\n\n') + '\n');

const missing = [...new Set(missingIcons)];
console.log(`Rendered ${names.length} card sets (${SAMPLE ? 'SAMPLE data' : 'real data'}) -> profile/cards, README.md written.`);
if (missing.length) console.log('No logo in simple-icons for:', missing.join(', '), '(line icon used)');
if (links.length < cfg.links.length) console.log(`Skipped ${cfg.links.length - links.length} link(s) with an empty url.`);
