/* Gabarits Céramique — tutoriel 3D « vase à facettes », dans l'outil, après achat.
   Même interface que les tutoriels du bol-tasse, de la théière et de la maison (rail, cartes, barre mobile, FR / EN) ;
   les pièces du vase sont des facettes PLATES (trapèzes biseautés sur leurs deux côtés) et un fond polygonal : géométrie et rendu
   écrits pour elles. Toutes les cotes viennent de LA configuration achetée, par URL :
   ?n=8&d0=70&d1=132&h1=96&d2=78&h2=74&e=5&sh=12&cuir=40  (nombre de pans, Ø du fond, de la panse, du col — mesurés aux angles du polygone —,
   hauteurs de la panse et de l'épaule et plaque FINIS en mm, retrait total %, part du retrait faite au cuir %).
   Chaque cote est donnée à l'état où on la mesure : crue, cuir, cuite.
   Fichier assemblé par _dev/build.sh à partir de _dev/*.js : ne pas éditer ici. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const arc = t => Math.sin(Math.PI * t);
/* Langue : ?lang=, sinon la préférence de l'atelier (même origine), sinon le navigateur.
   Le bouton FR / EN de la barre l'écrit dans l'atelier puis recharge : tout est recalculé dans la langue. */
const LANG = (() => {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'fr') return q;
    const p = JSON.parse(localStorage.getItem('atelier-prefs') || '{}').lang;
    if (p === 'en' || p === 'fr') return p;
  } catch (e) {}
  return /^fr/i.test(navigator.language || 'fr') ? 'fr' : 'en';
})();
const tr = (fr, en) => LANG === 'en' ? en : fr;
const fmt = (x, d = 1) => x.toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const lerpV = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const hop = (a, b, t, h) => { const p = lerpV(a, b, t); p[1] += h * arc(t); return p; };

const DEG = Math.PI / 180;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FONT_MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
const FONT_TITRE = '"Bricolage Grotesque", "Helvetica Neue", Arial, sans-serif';
const FONT_TEXTE = 'Karla, "Helvetica Neue", Arial, sans-serif';

/* ─────────────── matrices et quaternions (colonne par colonne) ─────────────── */
const m4 = () => new Float32Array(16);
function mul(o, a, b) {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
const mulN = (a, b) => mul(m4(), a, b);
const xf = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];
function qAxis(x, y, z, a) {
  const l = Math.hypot(x, y, z), s = Math.sin(a / 2) / l;
  return [x * s, y * s, z * s, Math.cos(a / 2)];
}
function qMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
function slerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (d < 0) { d = -d; s = -1; }
  let wa = 1 - t, wb = t * s;
  if (d < 0.9995) { const th = Math.acos(d), sn = Math.sin(th); wa = Math.sin((1 - t) * th) / sn; wb = Math.sin(t * th) / sn * s; }
  const q = [0, 1, 2, 3].map(i => a[i] * wa + b[i] * wb), l = Math.hypot(...q);
  return q.map(v => v / l);
}
function rigid(o, q, tx, ty, tz) {
  const [x, y, z, w] = q;
  o[0] = 1 - 2 * (y * y + z * z); o[1] = 2 * (x * y + w * z); o[2] = 2 * (x * z - w * y); o[3] = 0;
  o[4] = 2 * (x * y - w * z); o[5] = 1 - 2 * (x * x + z * z); o[6] = 2 * (y * z + w * x); o[7] = 0;
  o[8] = 2 * (x * z + w * y); o[9] = 2 * (y * z - w * x); o[10] = 1 - 2 * (x * x + y * y); o[11] = 0;
  o[12] = tx; o[13] = ty; o[14] = tz; o[15] = 1;
  return o;
}
// Pose qui amène le point local lc en c, orientation q
function place(o, q, cx, cy, cz, lc) {
  rigid(o, q, 0, 0, 0);
  o[12] = cx - (o[0] * lc[0] + o[4] * lc[1] + o[8] * lc[2]);
  o[13] = cy - (o[1] * lc[0] + o[5] * lc[1] + o[9] * lc[2]);
  o[14] = cz - (o[2] * lc[0] + o[6] * lc[1] + o[10] * lc[2]);
  return o;
}
// Même chose à partir d'une base (colonnes X, Y, Z)
function basis(o, X, Y, Z, c, lc) {
  o.set([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, 0, 0, 0, 1]);
  o[12] = c[0] - (X[0] * lc[0] + Y[0] * lc[1] + Z[0] * lc[2]);
  o[13] = c[1] - (X[1] * lc[0] + Y[1] * lc[1] + Z[1] * lc[2]);
  o[14] = c[2] - (X[2] * lc[0] + Y[2] * lc[1] + Z[2] * lc[2]);
  return o;
}
function scaleCols(o, sx, sy, sz) {
  for (let i = 0; i < 3; i++) { o[i] *= sx; o[4 + i] *= sy; o[8 + i] *= sz; }
  return o;
}
function quatOf(m) {                              // orientation d'une matrice sans échelle
  const t = m[0] + m[5] + m[10];
  let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[6] - m[9]) / s, (m[8] - m[2]) / s, (m[1] - m[4]) / s, s / 4]; }
  else if (m[0] > m[5] && m[0] > m[10]) { const s = Math.sqrt(1 + m[0] - m[5] - m[10]) * 2; q = [s / 4, (m[4] + m[1]) / s, (m[8] + m[2]) / s, (m[6] - m[9]) / s]; }
  else if (m[5] > m[10]) { const s = Math.sqrt(1 + m[5] - m[0] - m[10]) * 2; q = [(m[4] + m[1]) / s, s / 4, (m[9] + m[6]) / s, (m[8] - m[2]) / s]; }
  else { const s = Math.sqrt(1 + m[10] - m[0] - m[5]) * 2; q = [(m[8] + m[2]) / s, (m[9] + m[6]) / s, s / 4, (m[1] - m[4]) / s]; }
  return q;
}
function perspective(o, fovy, asp, near, far, ox, oy) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  o.fill(0);
  o[0] = f / asp; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
  o[8] = -ox; o[9] = -oy;               // décale le centre de l'image (NDC) sans déformer
  return o;
}
function lookAt(o, e, t) {               // haut = +y
  let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = zz, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l;
  const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
  o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
  o[4] = 0;  o[5] = yy; o[6] = zy; o[7] = 0;
  o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
  o[12] = -(xx * e[0] + xz * e[2]); o[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); o[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); o[15] = 1;
  return o;
}
/* géométrie des pièces plates : triangulation avec trous (oreilles + ponts), extrusion */
const polyArea = P => P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;   // signée : > 0 = antihoraire (y vers le haut)

function inTri(a, b, c, p) {
  const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a);
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}
const segX = (p1, p2, p3, p4) => {   // intersection stricte de deux segments
  const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
  if (Math.abs(d) < 1e-12) return false;
  const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
  const u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9;
};

/* Fusionne les trous dans le contour par des ponts (le plus court sommet visible), puis découpe les oreilles.
   Renvoie { pts: [[x, y]…], tri: [i, j, k…] } ; pts contient les points (certains répétés par les ponts). */
function triangulate(outer, holes = []) {
  let O = polyArea(outer) < 0 ? outer.slice().reverse() : outer.slice();
  const H = holes.map(h => (polyArea(h) > 0 ? h.slice().reverse() : h.slice()));
  H.sort((a, b) => Math.max(...b.map(p => p[0])) - Math.max(...a.map(p => p[0])));
  for (const h of H) {
    let best = null;
    // on essaie les sommets du trou du plus à droite au plus à gauche ; le pont le plus court qui ne coupe rien
    const hs = h.map((p, i) => i).sort((i, j) => h[j][0] - h[i][0]);
    for (const hi of hs) {
      const cand = O.map((p, i) => ({ i, d: Math.hypot(p[0] - h[hi][0], p[1] - h[hi][1]) })).sort((a, b) => a.d - b.d);
      for (const c of cand) {
        const A = h[hi], B = O[c.i];
        let ok = true;
        for (let i = 0; i < O.length && ok; i++) { const p = O[i], q = O[(i + 1) % O.length]; if (i !== c.i && (i + 1) % O.length !== c.i && segX(A, B, p, q)) ok = false; }
        for (let i = 0; i < h.length && ok; i++) { const p = h[i], q = h[(i + 1) % h.length]; if (i !== hi && (i + 1) % h.length !== hi && segX(A, B, p, q)) ok = false; }
        // le pont doit partir vers l'intérieur du contour
        if (ok) { const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; let c2 = false; for (let i = 0, j = O.length - 1; i < O.length; j = i++) { const a = O[i], b = O[j]; if ((a[1] > m[1]) !== (b[1] > m[1]) && m[0] < (b[0] - a[0]) * (m[1] - a[1]) / (b[1] - a[1]) + a[0]) c2 = !c2; } if (!c2) ok = false; }
        if (ok) { best = { hi, oi: c.i }; break; }
      }
      if (best) break;
    }
    if (!best) throw new Error('pont introuvable');
    const hh = h.slice(best.hi).concat(h.slice(0, best.hi));          // le trou, parcouru à partir du sommet du pont
    O = O.slice(0, best.oi + 1).concat(hh, [hh[0]], O.slice(best.oi));
  }
  // oreilles
  const n = O.length, idx = O.map((_, i) => i), tri = [];
  let guard = 0;
  const reflexOrOk = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) > 1e-9;
  while (idx.length > 3 && guard++ < n * n) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length];
      const a = O[ia], b = O[ib], c = O[ic];
      if (!reflexOrOk(a, b, c)) continue;
      let ear = true;
      for (const j of idx) { if (j === ia || j === ib || j === ic) continue; const p = O[j]; if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) continue; if (inTri(a, b, c, p)) { ear = false; break; } }
      if (ear) { tri.push(ia, ib, ic); idx.splice(k, 1); cut = true; break; }
    }
    if (!cut) { tri.push(idx[0], idx[1], idx[2]); idx.splice(1, 1); }   // dégénéré : on avance quand même
  }
  if (idx.length === 3) tri.push(idx[0], idx[1], idx[2]);
  return { pts: O, tri };
}

/* Plaque d'épaisseur T : dessus (z = T), dessous (z = 0), chants du contour et des trous.
   Repère : x, y du gabarit ; z = épaisseur. Renvoie des tableaux plats prêts pour WebGL. */
function extrude(outer, holes, T, opts = {}) {
  const pos = [], nor = [], uv = [], idx = [];
  const V = (x, y, z, nx, ny, nz) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(x, y); return pos.length / 3 - 1; };
  const { pts, tri } = triangulate(outer, holes);
  const top = pts.map(p => V(p[0], p[1], T, 0, 0, 1)), bot = pts.map(p => V(p[0], p[1], 0, 0, 0, -1));
  for (let i = 0; i < tri.length; i += 3) { idx.push(top[tri[i]], top[tri[i + 1]], top[tri[i + 2]]); idx.push(bot[tri[i]], bot[tri[i + 2]], bot[tri[i + 1]]); }
  const ring = (R, hole) => {
    const P = hole ? (polyArea(R) > 0 ? R.slice().reverse() : R) : (polyArea(R) < 0 ? R.slice().reverse() : R);
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;   // normale extérieure d'un contour antihoraire
      if (hole) { /* trou horaire : la normale pointe déjà vers le vide */ }
      const i0 = V(a[0], a[1], 0, nx, ny, 0), i1 = V(b[0], b[1], 0, nx, ny, 0), i2 = V(b[0], b[1], T, nx, ny, 0), i3 = V(a[0], a[1], T, nx, ny, 0);
      idx.push(i0, i1, i2, i0, i2, i3);
    }
  };
  ring(outer, false); for (const h of holes) ring(h, true);
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
}

/* ─────────────── le vase et sa configuration ─────────────── */

const CFG = (() => {
  const q = new URLSearchParams(location.search);
  let clamped = false;   // une cote de l'atelier est sortie de la plage du tutoriel : on le signale à l'écran
  const num = (k, def, lo, hi) => { const v = parseFloat((q.get(k) || '').replace(',', '.')); if (!Number.isFinite(v)) return def; if (v < lo || v > hi) clamped = true; return clamp(v, lo, hi); };
  const cfg = { n: Math.round(num('n', 8, 3, 12)), d0: num('d0', 70, 30, 220), d1: num('d1', 132, 40, 260), h1: num('h1', 96, 20, 260), d2: num('d2', 78, 20, 260), h2: num('h2', 74, 20, 260),
    e: num('e', 5, 3, 12), sh: num('sh', 12, 2, 25), cuir: num('cuir', 40, 0, 100) };
  // fp : feuilles A4 du PDF des gabarits, comptées par l'outil (absent : on reste général)
  cfg.sheets = q.has('fp') ? Math.round(num('fp', 1, 1, 8)) : null;
  cfg.clamped = clamped;
  return cfg;
})();
const SH = CFG.sh / 100, K = 1 / (1 - SH);               // retrait TOTAL : séchage + cuisson
const CR = 1 - CFG.cuir / 100 * SH;                        // taille au cuir / taille crue (convention de l'outil V2)
// tout est donné FINI par l'atelier ; les gabarits (et la terre fraîche) sont agrandis du retrait
const NF = CFG.n, SINN = Math.sin(Math.PI / NF), COSN = Math.cos(Math.PI / NF);
const BEVA = Math.PI / NF;                                  // biseau de chaque côté : 180° ÷ n pans (22,5° pour 8 pans)
const E = CFG.e * K;
const RR = [CFG.d0 / 2 * K, CFG.d1 / 2 * K, CFG.d2 / 2 * K];   // rayons aux angles du polygone (crus) : fond, haut de la panse, haut de l'épaule
const HS = [CFG.h1 * K, CFG.h2 * K];                       // hauteurs des deux rangées (crues)
const BEV_W = E * Math.tan(BEVA);                           // largeur de la languette retirée à chaque côté, pour la plaque de ce vase
/* gabarits : les trapèzes de l'outil (largeur 2 r sin(π/n) à chaque niveau, hauteur = arête inclinée) */
const SPEC = [0, 1].map(s => ({ w0: 2 * RR[s] * SINN, w1: 2 * RR[s + 1] * SINN, hh: Math.hypot(HS[s], RR[s + 1] - RR[s]) }));
const AP = RR.map(r => r * COSN);                           // rayons « à plat » (apothèmes) : distance de l'axe au milieu d'une facette
const RISE = SPEC.map((q, s) => Math.sqrt(Math.max(q.hh * q.hh - (AP[s + 1] - AP[s]) ** 2, 1)));   // hauteur réelle d'une rangée une fois montée
const HTOT = E + RISE[0] + RISE[1];                         // fond compris

// états : une cote crue, au cuir, cuite
const D3 = { d: CFG.d1, H: CFG.h1 + CFG.h2, e: CFG.e };
const C = {
  crue:  { D: D3.d * K, H: D3.H * K, e: E, w: SPEC[0].w1, hh: SPEC[0].hh },
  cuir:  { D: D3.d * K * CR, H: D3.H * K * CR, e: E * CR },
  cuite: { D: D3.d, H: D3.H, e: CFG.e },
};

/* contours (repère du gabarit : x centré, y vers le haut) */
const trapOut = q => [[-q.w0 / 2, 0], [q.w0 / 2, 0], [q.w1 / 2, q.hh], [-q.w1 / 2, q.hh]];
const OCT = Array.from({ length: NF }, (_, i) => { const t = 2 * Math.PI * i / NF + Math.PI / NF; return [RR[0] * Math.cos(t), RR[0] * Math.sin(t)]; });
const rectPts = (cx, cy, w, h) => [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
const bboxOf = P => { const xs = P.map(p => p[0]), ys = P.map(p => p[1]); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; };

// les trois gabarits imprimés : A (panse, ×n), B (épaule, ×n), F (fond, ×1)
const PIECES = [
  { id: 'A', k: 'A', name: tr('Panse', 'Belly'), out: trapOut(SPEC[0]), count: NF, spec: SPEC[0] },
  { id: 'B', k: 'B', name: tr('Épaule', 'Shoulder'), out: trapOut(SPEC[1]), count: NF, spec: SPEC[1] },
  { id: 'F', k: 'F', name: tr('Fond', 'Base'), out: OCT, count: 1 },
].map((p, i) => ({ ...p, i, bb: bboxOf(p.out) }));
for (const p of PIECES) { p.w = p.bb.x1 - p.bb.x0; p.h = p.bb.y1 - p.bb.y0; }

/* rangement par étagères : sur les feuilles A4 du PDF (un exemplaire de chaque gabarit) */
function pack(items, maxW, maxH, gap, margin) {
  const order = items.map((p, i) => i).sort((a, b) => items[b].h - items[a].h);
  const out = new Array(items.length), sheets = [];
  let sheet = 0, x = margin, y = margin, rowH = 0;
  for (const i of order) {
    const it = items[i];
    if (x + it.w > maxW - margin + 1e-6 && x > margin) { x = margin; y += rowH + gap; rowH = 0; }
    if (maxH && y + it.h > maxH - margin + 1e-6 && y > margin) { sheet++; x = margin; y = margin; rowH = 0; }
    out[i] = { x, y, sheet };
    x += it.w + gap; rowH = Math.max(rowH, it.h);
    sheets[sheet] = Math.max(sheets[sheet] || 0, y + rowH + margin);
  }
  return { at: out, n: sheet + 1, h: sheets };
}
const SHEET_W = 210, SHEET_H = 297;
const PAPER = pack(PIECES, SHEET_W, SHEET_H, 7, 12);                  // sur les feuilles A4
const nSheets = PAPER.n;

/* la plaque : toutes les pièces d'un coup. Les facettes se rangent tête-bêche (le bout étroit de l'une contre le bout large
   de la suivante : leurs côtés inclinés sont parallèles), une rangée pour la panse, une pour l'épaule, puis le fond.
   Chaque exemplaire : { kind, n° dans le jeu, centre (lx, lz) depuis le coin arrière gauche de la plaque, demi-tour } */
const INST = [];
const SLAB = (() => {
  const GX = 4, GY = 9, M = 12;
  let y = M, W = 0;
  [0, 1].forEach(s => {
    const q = SPEC[s], step = (q.w0 + q.w1) / 2 + GX, wmax = Math.max(q.w0, q.w1);
    for (let k = 0; k < NF; k++) INST.push({ kind: s, k, lx: M + wmax / 2 + k * step, lz: y + q.hh / 2, flip: k % 2 === 1 });
    W = Math.max(W, 2 * M + wmax + (NF - 1) * step);
    y += q.hh + GY;
  });
  const fb = PIECES[2];
  INST.push({ kind: 2, k: 0, lx: M + fb.w / 2, lz: y + fb.h / 2, flip: false });
  y += fb.h + M;
  return { W: Math.max(W, 2 * M + fb.w, 300), D: y };
})();
const SLAB_W = SLAB.W, SLAB_D = SLAB.D;
for (const it of INST) it.i = INST.indexOf(it);
const NI = INST.length;

// aire de terre et poids de pâte (pièces × densité × chute, arrondi à 50 g)
const AREA = INST.reduce((a, it) => { const p = PIECES[it.kind]; return a + (it.kind === 2 ? polyArea(OCT) : (p.spec.w0 + p.spec.w1) / 2 * p.spec.hh); }, 0);
const CLAY_G = Math.max(300, Math.round(AREA * E / 1000 * 1.8 * 1.15 / 50) * 50);

/* ─────────────── maillages ─────────────── */

// Un maillage : positions, normales, uv (mm, pour le grain), étiquette de face (0 dessus, 1 dessous, 2 chant), indices.
function mk(pos, nor, uv, tag, idx) { return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), tag: new Float32Array(tag), idx: new Uint16Array(idx), dirty: false }; }

// triangulation + extrusion d'une plaque (x, y du gabarit ; z = épaisseur de 0 à T)
function plateMesh(outer, holes, T) {
  const pos = [], nor = [], uv = [], tag = [], idx = [];
  const V = (x, y, z, nx, ny, nz, t) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(x, y); tag.push(t); return pos.length / 3 - 1; };
  const { pts, tri } = triangulate(outer, holes);
  const top = pts.map(p => V(p[0], p[1], T, 0, 0, 1, 0)), bot = pts.map(p => V(p[0], p[1], 0, 0, 0, -1, 1));
  for (let i = 0; i < tri.length; i += 3) { idx.push(top[tri[i]], top[tri[i + 1]], top[tri[i + 2]], bot[tri[i]], bot[tri[i + 2]], bot[tri[i + 1]]); }
  const ring = (R, hole) => {
    const P = hole ? (polyArea(R) > 0 ? R.slice().reverse() : R) : (polyArea(R) < 0 ? R.slice().reverse() : R);
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      let nx = b[1] - a[1], ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const i0 = V(a[0], a[1], 0, nx, ny, 0, 2), i1 = V(b[0], b[1], 0, nx, ny, 0, 2), i2 = V(b[0], b[1], T, nx, ny, 0, 2), i3 = V(a[0], a[1], T, nx, ny, 0, 2);
      idx.push(i0, i1, i2, i0, i2, i3);
    }
  };
  ring(outer, false); for (const h of holes) ring(h, true);
  return mk(pos, nor, uv, tag, idx);
}

// facette : trapèzes de l'outil (x centré, y vers le haut), face visible en z = E (dessus), face intérieure en z = 0 ;
// les deux côtés sont biseautés à b ∈ [0, 1] de l'angle complet : la face intérieure rentre de b · E · tan(biseau) de chaque côté
function facetMesh(q, b) {
  const pos = [], nor = [], uv = [], tag = [], idx = [];
  const V = (x, y, z, nx, ny, nz, t) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(x, y); tag.push(t); return pos.length / 3 - 1; };
  const d = b * BEV_W, hw = y => lerp(q.w0, q.w1, y / q.hh) / 2;
  const O = [[-hw(0), 0], [hw(0), 0], [hw(q.hh), q.hh], [-hw(q.hh), q.hh]];
  const I = [[-hw(0) + d, 0], [hw(0) - d, 0], [hw(q.hh) - d, q.hh], [-hw(q.hh) + d, q.hh]];
  const o = O.map(p => V(p[0], p[1], E, 0, 0, 1, 0)), i = I.map(p => V(p[0], p[1], 0, 0, 0, -1, 1));
  idx.push(o[0], o[1], o[2], o[0], o[2], o[3], i[0], i[2], i[1], i[0], i[3], i[2]);
  for (let s = 0; s < 4; s++) {   // quatre chants : bas, droite, haut, gauche
    const a = O[s], c = O[(s + 1) % 4], a2 = I[s], c2 = I[(s + 1) % 4];
    const e1 = [c[0] - a[0], c[1] - a[1], 0], e2 = [a2[0] - a[0], a2[1] - a[1], -E];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k0 = V(a[0], a[1], E, nx, ny, nz, 2), k1 = V(c[0], c[1], E, nx, ny, nz, 2), k2 = V(c2[0], c2[1], 0, nx, ny, nz, 2), k3 = V(a2[0], a2[1], 0, nx, ny, nz, 2);
    idx.push(k0, k1, k2, k0, k2, k3);
  }
  return mk(pos, nor, uv, tag, idx);
}
// même facette, mais « à plat sur la table » (repère de flatFrame) et mise en cache par palier de biseau
const FCACHE = new Map();
function facetBev(kind, b) {
  const qb = Math.round(clamp(b) * 8) / 8, key = kind + ':' + qb;
  if (!FCACHE.has(key)) FCACHE.set(key, flatFrame(facetMesh(PIECES[kind].spec, qb)));
  return FCACHE.get(key);
}

function boxMesh(w, h, d) {
  const pos = [], nor = [], uv = [], tag = [], idx = [];
  const F = (o, u, v, n, t) => {   // une face : origine o, axes u et v (vecteurs complets), normale n
    const b = pos.length / 3;
    for (const [s, r] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(o[0] + u[0] * s + v[0] * r, o[1] + u[1] * s + v[1] * r, o[2] + u[2] * s + v[2] * r); nor.push(...n); uv.push(Math.hypot(...u) * s, Math.hypot(...v) * r); tag.push(t); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  F([0, h, 0], [w, 0, 0], [0, 0, d], [0, 1, 0], 0);
  F([0, 0, d], [w, 0, 0], [0, 0, -d], [0, -1, 0], 1);
  F([0, 0, d], [w, 0, 0], [0, h, 0], [0, 0, 1], 2);
  F([w, 0, 0], [-w, 0, 0], [0, h, 0], [0, 0, -1], 2);
  F([0, 0, 0], [0, 0, d], [0, h, 0], [-1, 0, 0], 2);
  F([w, 0, d], [0, 0, -d], [0, h, 0], [1, 0, 0], 2);
  return mk(pos, nor, uv, tag, idx);
}
// cylindre d'axe y, de 0 à h (r1 en bas, r2 en haut)
function cylMesh(r1, r2, h, n = 28) {
  const pos = [], nor = [], uv = [], tag = [], idx = [];
  const V = (x, y, z, nx, ny, nz, t, u, v) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, v); tag.push(t); return pos.length / 3 - 1; };
  const sl = (r1 - r2) / h, nl = Math.hypot(1, sl);
  for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); V(r1 * c, 0, r1 * s, c / nl, sl / nl, s / nl, 2, t * r1, 0); V(r2 * c, h, r2 * s, c / nl, sl / nl, s / nl, 2, t * r1, h); }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  for (const [y, r, ny, t] of [[h, r2, 1, 0], [0, r1, -1, 1]]) {
    const c = V(0, y, 0, 0, ny, 0, t, 0, 0), b = pos.length / 3;
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; V(r * Math.cos(a), y, r * Math.sin(a), 0, ny, 0, t, r * Math.cos(a), r * Math.sin(a)); }
    for (let i = 0; i < n; i++) idx.push(...(ny > 0 ? [c, b + i + 1, b + i] : [c, b + i, b + i + 1]));
  }
  return mk(pos, nor, uv, tag, idx);
}
// trait posé à plat (dans le plan x, z) : un ruban de largeur w qui suit une ligne ; 6 indices par segment, pour le tracer petit à petit
function ribbonMesh(pts, closed, w) {
  const pos = [], nor = [], uv = [], tag = [], idx = [], N = closed ? pts.length : pts.length - 1;
  let L = 0;
  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const nx = -dz * w / 2, nz = dx * w / 2, k = pos.length / 3;
    for (const [p, s] of [[a, 1], [a, -1], [b, -1], [b, 1]]) { pos.push(p[0] + nx * s, 0, p[1] + nz * s); nor.push(0, 1, 0); uv.push(L, 0); tag.push(0); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    L += l;
  }
  const m = mk(pos, nor, uv, tag, idx); m.segs = N; m.len = L; m.pts = pts; return m;
}

/* ─────────────── WebGL ─────────────── */

const VS = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUV; attribute float aTag;
uniform mat4 uM, uVP; uniform mat3 uN;
varying vec3 vW, vN; varying vec2 vUV; varying float vT;
void main(){
  vec4 w = uM * vec4(aPos, 1.0);
  vW = w.xyz; vN = uN * aNor; vUV = aUV; vT = aTag;
  gl_Position = uVP * w;
}`;

// Papier, terre, outils : tout est calculé ici, à partir des coordonnées du gabarit (mm).
const FS = `
precision mediump float;
varying vec3 vW, vN; varying vec2 vUV; varying float vT;
uniform sampler2D uTex;
uniform float uMode, uCook, uSlip, uScore, uGloss, uGlow, uAlpha, uLine;
uniform vec3 uCol, uEye, uL;
float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  vec3 n = normalize(vN), v = normalize(uEye - vW);
  vec3 col = uCol; float gloss = uGloss, emis = 0.0;
  bool top = vT < 0.5, side = vT > 1.5;
  if (uMode < 0.5) {                                    // terre : humide, puis cuir
    float c1 = clamp(uCook, 0.0, 1.0), c2 = clamp(uCook - 1.0, 0.0, 1.0);
    col = mix(vec3(0.665, 0.63, 0.575), vec3(0.79, 0.76, 0.70), c1) * (0.93 + 0.12 * vn(vUV / 11.0) + 0.05 * vn(vUV / 3.0));
    col = mix(col, vec3(0.88, 0.85, 0.79) * (0.96 + 0.06 * vn(vUV / 8.0)), c2);   // sec à cœur : plus clair
    col = mix(col, vec3(0.3, 0.25, 0.21), step(0.972, hs(floor(vUV * 1.7))) * 0.5);
    gloss = 0.3 * (1.0 - c1) * (1.0 - c2);
    if (side) col *= 0.93;
    if (!top && !side) col *= 0.88;
    if (uScore > 0.0 && side) {                         // chants striés : hachures
      float h1 = smoothstep(0.38, 0.46, abs(fract((vW.x + vW.y + vW.z) / 1.8) - 0.5));
      col *= 1.0 - 0.4 * uScore * h1;
    }
    if (uSlip > 0.0) { col = mix(col, vec3(0.8, 0.77, 0.7), 0.6 * uSlip * (side ? 1.0 : 0.0)); gloss = max(gloss, 0.65 * uSlip * (side ? 1.0 : 0.0)); }
  } else if (uMode < 1.5) {                             // papier imprimé
    col = vec3(1.0, 0.996, 0.98) * (0.97 + 0.035 * hs(floor(vUV * 3.0)));
    if (top) col = texture2D(uTex, vUV).rgb * (0.97 + 0.03 * hs(floor(vUV * 600.0)));
    else col *= 0.93;
  } else if (uMode < 2.5) {                             // objets de l'atelier
    col = uCol * (0.96 + 0.05 * vn(vUV / 6.0));
  } else if (uMode < 3.5) {                             // lumière de la bougie : émissive
    col = uCol; emis = 1.0;
  } else if (uMode < 4.5) {                             // toile de jute
    col = vec3(0.885, 0.875, 0.815) * (0.97 + 0.035 * sin(vUV.x * 2.2) * sin(vUV.y * 2.2) + 0.04 * vn(vUV / 25.0));
  } else {                                              // tapis de coupe quadrillé
    gloss = 0.12;
    vec2 g = vUV; vec2 m10 = abs(mod(g + 5.0, 10.0) - 5.0), m50 = abs(mod(g + 25.0, 50.0) - 25.0);
    float l = max(0.55 * max(smoothstep(0.35, 0.1, m10.x), smoothstep(0.35, 0.1, m10.y)), max(smoothstep(0.6, 0.2, m50.x), smoothstep(0.6, 0.2, m50.y)));
    col = mix(uCol, vec3(0.6, 0.76, 0.68), 0.75 * l);
  }
  if (uLine > 0.5) { gl_FragColor = vec4(uCol, uAlpha); return; }
  float ndl = max(dot(n, uL), 0.0);
  vec3 lit = col * (0.5 + 0.13 * (0.5 + 0.5 * n.y) + 0.55 * ndl);
  vec3 h = normalize(uL + v);
  float spec = pow(max(dot(n, h), 0.0), mix(12.0, 150.0, gloss)) * mix(0.03, 0.85, gloss);
  vec3 outc = mix(lit + spec, col, emis);
  outc += uGlow * vec3(1.0, 0.72, 0.32) * (0.25 + 0.75 * max(dot(n, vec3(0.0, 0.3, 0.9)), 0.0)) * 0.0;
  gl_FragColor = vec4(outc, uAlpha);
}`;

// Ombre portée « papier découpé » : chaque objet aplati sur la table, bord net
const VS_SH = `
attribute vec3 aPos; uniform mat4 uM, uS, uVP;
void main(){ gl_Position = uVP * (uS * (uM * vec4(aPos, 1.0))); }`;
const FS_SH = `precision mediump float; uniform vec4 uC; void main(){ gl_FragColor = uC; }`;

const LIGHT = (() => { const l = Math.hypot(-0.45, 1, 0.55); return new Float32Array([-0.45 / l, 1 / l, 0.55 / l]); })();
const SHADOW = m4();
for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++)   // projection sur le plan y = 0
  SHADOW[col * 4 + row] = (row === col ? LIGHT[1] : 0) - (row < 3 ? LIGHT[row] : 0) * (col === 1 ? 1 : 0);

// [uniforme, clé, défaut] : seuls les changements sont envoyés au GPU
const U1 = [['uMode', 'mode', 0], ['uCook', 'cook', 0], ['uSlip', 'slip', 0], ['uScore', 'score', 0], ['uGloss', 'gloss', 0], ['uGlow', 'glow', 0], ['uAlpha', 'alpha', 1], ['uLine', 'line', 0]];

/* les feuilles imprimées : un canevas par feuille A4, dessiné plus bas (drawSheet) */
const PRINT = Array.from({ length: Math.min(nSheets, 4) }, () => { const c = document.createElement('canvas'); c.width = 1024; c.height = 1448; return c; });

function createGL(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, stencil: true, depth: true, antialias: devicePixelRatio < 1.8, powerPreference: 'default' }); } catch (e) { /* pas de WebGL */ }
  if (!gl) return null;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aNor'); gl.bindAttribLocation(p, 2, 'aUV'); gl.bindAttribLocation(p, 3, 'aTag');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const main = program(VS, FS), shadow = program(VS_SH, FS_SH);
  const buf = (target, data, usage) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b; };
  const gpu = m => {
    if (!m.gl) { m.gl = { pos: buf(gl.ARRAY_BUFFER, m.pos, gl.DYNAMIC_DRAW), nor: buf(gl.ARRAY_BUFFER, m.nor, gl.DYNAMIC_DRAW), uv: buf(gl.ARRAY_BUFFER, m.uv, gl.STATIC_DRAW),
      tag: buf(gl.ARRAY_BUFFER, m.tag, gl.STATIC_DRAW), idx: buf(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW), n: m.idx.length }; m.dirty = false; }
    else if (m.dirty) {   // maillage reconstruit (biseau du toit) : tout est renvoyé
      for (const [k, t] of [['pos', gl.ARRAY_BUFFER], ['nor', gl.ARRAY_BUFFER], ['uv', gl.ARRAY_BUFFER], ['tag', gl.ARRAY_BUFFER], ['idx', gl.ELEMENT_ARRAY_BUFFER]]) { gl.bindBuffer(t, m.gl[k]); gl.bufferData(t, m[k], gl.DYNAMIC_DRAW); }
      m.gl.n = m.idx.length; m.dirty = false;
    }
    return m.gl;
  };
  const bind = (b, full) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    if (full) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b.nor); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.uv); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.tag); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
    } else { gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx);
  };
  const texture = src => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  const tex = PRINT.map(c => texture(c));
  const N3 = new Float32Array(9), last = {}, u = main.u;
  const set1 = (name, v) => { if (last[name] !== v) { last[name] = v; gl.uniform1f(u[name], v); } };
  const set3 = (name, v) => { const l = last[name] || (last[name] = [NaN, NaN, NaN]); if (l[0] !== v[0] || l[1] !== v[1] || l[2] !== v[2]) { l[0] = v[0]; l[1] = v[1]; l[2] = v[2]; gl.uniform3f(u[name], v[0], v[1], v[2]); } };
  let boundTex = null;
  return {
    refresh(i) { gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, PRINT[i]); boundTex = null; },
    draw(F) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0); gl.clearStencil(0); gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.useProgram(main.p);
      gl.uniformMatrix4fv(u.uVP, false, F.VP); gl.uniform3fv(u.uEye, F.eye); gl.uniform3fv(u.uL, LIGHT); gl.uniform1i(u.uTex, 0); gl.activeTexture(gl.TEXTURE0); boundTex = null;
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const d of F.draws) {
        const o = d.o, M = d.M;
        N3[0] = M[0]; N3[1] = M[1]; N3[2] = M[2]; N3[3] = M[4]; N3[4] = M[5]; N3[5] = M[6]; N3[6] = M[8]; N3[7] = M[9]; N3[8] = M[10];
        gl.uniformMatrix4fv(u.uM, false, M); gl.uniformMatrix3fv(u.uN, false, N3);
        for (const [name, key, def] of U1) set1(name, o[key] ?? def);
        set3('uCol', o.col || [1, 1, 1]);
        const t = tex[o.tex || 0]; if (boundTex !== t) { boundTex = t; gl.bindTexture(gl.TEXTURE_2D, t); }
        const b = gpu(d.mesh); bind(b, true);
        gl.drawElements(gl.TRIANGLES, o.n != null ? Math.max(0, Math.min(b.n, o.n)) : b.n, gl.UNSIGNED_SHORT, 0);
      }
      // ombres : une seule couche par pixel (stencil), posées sur la table
      gl.useProgram(shadow.p);
      gl.uniformMatrix4fv(shadow.u.uS, false, SHADOW); gl.uniformMatrix4fv(shadow.u.uVP, false, F.VP);
      gl.uniform4f(shadow.u.uC, 0.137, 0.153, 0.122, 0.15);
      gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2);
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      for (const d of F.draws) {
        if (d.o.noShadow || d.o.alpha < 1 || d.o.line) continue;
        gl.uniformMatrix4fv(shadow.u.uM, false, d.M);
        const b = gpu(d.mesh); bind(b, false);
        gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
      }
    },
  };
}

/* ─────────────── les feuilles imprimées : les gabarits à plat ─────────────── */

const SZ = 1024 / 210;   // px par mm (le canevas fait 1024 × 1448 pour 210 × 297 mm)
const f1 = x => fmt(x, 1), f0 = x => fmt(x, 0);
function drawSheet(si) {
  const cv = PRINT[si], x = cv.getContext('2d');
  x.setTransform(cv.width / 210, 0, 0, cv.height / 297, 0, 0);
  x.fillStyle = '#FFFEFA'; x.fillRect(0, 0, 210, 297);
  const mono = (s, X, Y, size, color = '#565A4D', align = 'center', w = 400) => { x.font = `${w} ${size}px ${FONT_MONO}`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'middle'; x.fillText(s, X, Y); };
  const titre = (s, X, Y, size, align = 'center') => { x.font = `800 ${size}px ${FONT_TITRE}`; x.fillStyle = '#23271F'; x.textAlign = align; x.textBaseline = 'middle'; x.fillText(s, X, Y); };
  mono('gabarits-ceramique.com', 12, 7, 2.6, '#4A7263', 'left', 500);
  mono(tr(`vase à facettes · feuille ${si + 1}/${nSheets} · imprimer à 100 %`, `faceted vase · sheet ${si + 1}/${nSheets} · print at 100%`), 198, 7, 2.6, '#8A8D80', 'right');
  const ink = '#B08874', green = '#4A7263';
  for (const p of PIECES) {
    const at = PAPER.at[p.i]; if (at.sheet !== si) continue;
    const pt = q => [at.x + q[0] - p.bb.x0, at.y + p.bb.y1 - q[1]];                 // repère du gabarit (y vers le haut) → feuille
    const path = P => { x.beginPath(); P.forEach((q, j) => { const [X, Y] = pt(q); j ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.closePath(); };
    x.fillStyle = '#E7EFE9'; path(p.out); x.fill();
    if (p.k !== 'F') {                                                              // biseau des deux côtés : languette hachurée le long de chaque côté incliné
      const q = p.spec, w = Math.max(2.2, BEV_W);
      for (const sg of [-1, 1]) {
        const edge = y => sg * (lerp(q.w0, q.w1, y / q.hh) / 2);
        const strip = [[edge(0), 0], [edge(q.hh), q.hh], [edge(q.hh) - sg * w, q.hh], [edge(0) - sg * w, 0]];
        x.save(); path(p.out); x.clip(); x.fillStyle = 'rgba(176,136,116,.2)'; path(strip); x.fill();
        x.strokeStyle = ink; x.lineWidth = 0.3; x.setLineDash([1.2, 1]); x.beginPath(); const [Xa, Ya] = pt(strip[3]), [Xb, Yb] = pt(strip[2]); x.moveTo(Xa, Ya); x.lineTo(Xb, Yb); x.stroke(); x.setLineDash([]); x.restore();
      }
    }
    x.strokeStyle = green; x.lineWidth = 0.55; x.setLineDash([4, 3]); path(p.out); x.stroke(); x.setLineDash([]);
    // étiquette
    const bx = at.x + p.w / 2, by = at.y + p.h * (p.k === 'F' ? 0.5 : 0.62);
    titre(p.name, bx, by + (p.k === 'F' ? -3 : 0), p.k === 'F' ? 6.2 : 5.6);
    const dim = p.k === 'F' ? `${f1(2 * RR[0] * COSN)} mm` : `${f1(p.spec.w0)} → ${f1(p.spec.w1)} × ${f1(p.spec.hh)} mm`;
    mono(dim, bx, by + (p.k === 'F' ? 5 : 8), 2.2, '#565A4D');
    if (p.k !== 'F') mono(tr(`biseau ${f1(BEVA / DEG)}°`, `bevel ${f1(BEVA / DEG)}°`), bx, by + 12.5, 1.9, ink, 'center', 500);
    mono(p.k + (p.count > 1 ? ` · ×${p.count}` : ''), at.x + 7, at.y + 6, 4.8, green, 'left', 500);
  }
  if (si === 0) {                                                                   // barre témoin de 50 mm
    x.strokeStyle = '#23271F'; x.lineWidth = 0.4; x.beginPath(); x.moveTo(12, 289); x.lineTo(62, 289); x.moveTo(12, 286.6); x.lineTo(12, 291.4); x.moveTo(62, 286.6); x.lineTo(62, 291.4); x.stroke();
    mono(tr('50 mm · vérifiez à la règle', '50 mm · check with a ruler'), 37, 283.6, 2.3, '#23271F', 'center', 500);
  }
}
function drawSheets() { PRINT.forEach((_, i) => drawSheet(i)); }


/* ─────────────── l'atelier ─────────────── */

const MAT_W = nSheets * 222 + 30, MAT_X = -MAT_W / 2 - (SLAB_W / 2 + 170), MAT_Z0 = -175;
const SH_AT = i => [MAT_X - MAT_W / 2 + 18 + i * 222, 2.05, MAT_Z0 + 18];   // coin haut-gauche de la feuille i, posée sur le tapis (mm, x, y, z)
const BRD = [0, 0, 0];                                                       // la plaque
const S0 = [BRD[0] - SLAB_W / 2, E, BRD[2] - SLAB_D / 2];                    // coin arrière gauche de la plaque
const BOARD_W = 300, BOARD_D = 290, BOARD_H = 12;
const VC = [SLAB_W / 2 + 330 + BOARD_W / 2, BOARD_H, 0];                     // centre du fond une fois monté, sur la planche
const STACK = [MAT_X + MAT_W / 2 + 70, 0, SLAB_D / 2 + 70];                  // la pile des gabarits qui ont servi
const RL_LEN = SLAB_W + 70;                                                  // le rouleau dépasse la plaque

// maillages
const flatFrame = m => {   // (x, y, z) du gabarit → repère « posé sur la table » : x, épaisseur vers le haut, z vers l'observateur (haut du gabarit = −z)
  for (let i = 0; i < m.pos.length; i += 3) { const x = m.pos[i], y = m.pos[i + 1], z = m.pos[i + 2]; m.pos[i] = x; m.pos[i + 1] = z; m.pos[i + 2] = -y; }
  for (let i = 0; i < m.nor.length; i += 3) { const x = m.nor[i], y = m.nor[i + 1], z = m.nor[i + 2]; m.nor[i] = x; m.nor[i + 1] = z; m.nor[i + 2] = -y; }
  return m;
};
const PT = 0.3;                                                   // épaisseur du papier
const sheetUV = (m, p) => {                                       // le papier lit la feuille imprimée
  const at = PAPER.at[p.i];
  for (let i = 0; i < m.uv.length / 2; i++) { const x = m.pos[i * 3], z = m.pos[i * 3 + 2]; m.uv[i * 2] = (at.x + x - p.bb.x0) / 210; m.uv[i * 2 + 1] = 1 - (at.y + p.bb.y1 + z) / 297; }
  return m;
};
const slabOutline = () => {   // plaque abaissée : rectangle mou, bord irrégulier (coordonnées de la plaque, y vers le haut pour le gabarit)
  const pts = [], n = 160;
  for (let i = 0; i < n; i++) {
    const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), j = 1 + 0.008 * Math.sin(7 * t + 1.3) + 0.006 * Math.sin(13 * t + 0.4) + 0.004 * Math.sin(23 * t + 2.1);
    pts.push([SLAB_W / 2 + SLAB_W / 2 * Math.sign(c) * Math.abs(c) ** 0.2 * j, -(SLAB_D / 2 + SLAB_D / 2 * Math.sign(s) * Math.abs(s) ** 0.2 * j)]);
  }
  return pts;
};
const Q_ID = [0, 0, 0, 1];
const qPi = qAxis(0, 1, 0, Math.PI);
// pose à plat sur la plaque de chaque exemplaire (le centre de la pièce vient au centre de son rangement ; les tête-bêche font un demi-tour)
const LCEN = i => { const p = PIECES[INST[i].kind], b = p.bb; return [(b.x0 + b.x1) / 2, E / 2, -(b.y0 + b.y1) / 2]; };   // centre de la pièce, dans son repère
const flatM = i => { const it = INST[i]; return place(m4(), it.flip ? qPi : Q_ID, S0[0] + it.lx, E / 2, S0[2] + it.lz, LCEN(i)); };
const MFLAT0 = INST.map((it, i) => flatM(i));
const slabHoles = INST.map((it, i) => {
  const P = PIECES[it.kind].out.map(q => { const w = xf(MFLAT0[i], [q[0], 0, -q[1]]); return [w[0] - S0[0], -(w[2] - S0[2])]; });
  const cx = P.reduce((a, q) => a + q[0], 0) / P.length, cy = P.reduce((a, q) => a + q[1], 0) / P.length, r = Math.max(...P.map(q => Math.hypot(q[0] - cx, q[1] - cy)));
  return P.map(q => [cx + (q[0] - cx) * (1 + 1.3 / r), cy + (q[1] - cy) * (1 + 1.3 / r)]);   // un petit jeu autour de la pièce : le trait de l'aiguille
});
function resample(P, step) {   // un contour fermé rééchantillonné tous les `step` mm
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / step));
    for (let k = 0; k < n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
  }
  return out;
}

const MS = {
  cloth: boxMesh(2600, 1, 1800), mat: boxMesh(MAT_W, 2, 340), board: boxMesh(BOARD_W, BOARD_H, BOARD_D),
  sheet: (() => { const m = boxMesh(210, 0.3, 297); for (let i = 0; i < m.uv.length / 2; i++) { m.uv[i * 2] = m.pos[i * 3] / 210; m.uv[i * 2 + 1] = 1 - m.pos[i * 3 + 2] / 297; } return m; })(),
  strip: boxMesh(18, E, SLAB_D + 90), roller: cylMesh(24, 24, RL_LEN, 36),
  slabSolid: flatFrame(plateMesh(slabOutline(), [], E)),
  slabHoley: flatFrame(plateMesh(slabOutline(), slabHoles, E)),
  paper: PIECES.map(p => sheetUV(flatFrame(plateMesh(p.out, [], PT)), p)),
  fond: flatFrame(plateMesh(OCT, [], E)),
  traceOut: PIECES.map(p => ribbonMesh(resample(p.out.map(q => [q[0], -q[1]]), 2.2), true, 1.1)),
  needleShaft: cylMesh(0.7, 0.35, 62, 10), needleGrip: cylMesh(4.2, 4.2, 74, 16),
  blade: boxMesh(52, 1.1, 5.2), handle: boxMesh(26, 2.4, 7), grip: boxMesh(80, 11, 11),
  kblade: boxMesh(1.0, 15, 64), kgrip: boxMesh(11, 11, 78), jar: cylMesh(28, 28, 40, 32), slip: cylMesh(26.5, 26.5, 1, 32), brushH: cylMesh(1.1, 2.4, 78, 12), brushT: cylMesh(2.6, 0.6, 16, 12),
  sponge: boxMesh(48, 24, 34), coil: cylMesh(1, 1, 1, 14),
  ruler: boxMesh(150, 1.4, 25), box: boxMesh(1, 1, 1), brd: boxMesh(130, 9, 150),
};
// le maillage d'argile d'un exemplaire à un état de biseau donné (le fond n'est jamais biseauté)
const clayMesh = (i, b) => INST[i].kind === 2 ? MS.fond : facetBev(INST[i].kind, b);

// poses montées : le fond sur la planche, puis chaque facette appuyée sur le bord de la rangée du dessous
const BASE_AT = [VC[0], VC[1], VC[2]];
const ASM = [];            // matrices
const ASM_INFO = [];       // pour les colombins, l'éponge : milieu bas de la facette, pente, normale
(() => {
  const P0 = [[0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < NI; i++) {
    const it = INST[i], M = m4();
    if (it.kind === 2) { place(M, Q_ID, BASE_AT[0], BASE_AT[1] + E / 2, BASE_AT[2], [0, E / 2, 0]); ASM.push(M); ASM_INFO.push(null); continue; }
    const s = it.kind, phi = 2 * Math.PI * it.k / NF, d = [Math.cos(phi), 0, Math.sin(phi)];
    const da = AP[s + 1] - AP[s], rise = RISE[s];
    const l = Math.hypot(da, rise), S = [d[0] * da / l, rise / l, d[2] * da / l];
    const dn = d[0] * S[0] + d[2] * S[2];
    let Nn = [d[0] - S[0] * dn, -S[1] * dn, d[2] - S[2] * dn]; const ln = Math.hypot(...Nn); Nn = Nn.map(v => v / ln);
    const T = [S[1] * Nn[2] - S[2] * Nn[1], S[2] * Nn[0] - S[0] * Nn[2], S[0] * Nn[1] - S[1] * Nn[0]];
    // milieu du bord bas (face visible) : sur le bord haut de la rangée du dessous
    let c;
    if (s === 0) c = [VC[0] + AP[0] * d[0], VC[1] + E, VC[2] + AP[0] * d[2]];
    else { const a = ASM_INFO[INST.findIndex(x => x.kind === 0 && x.k === it.k)]; c = [a.c[0] + a.S[0] * SPEC[0].hh, a.c[1] + a.S[1] * SPEC[0].hh, a.c[2] + a.S[2] * SPEC[0].hh]; }
    basis(M, T, Nn, [-S[0], -S[1], -S[2]], c, [0, E, 0]);
    ASM.push(M); ASM_INFO.push({ c, S, N: Nn, T, d, s });
  }
})();
const asmM = i => ASM[i];

// couleurs
const COL = {
  steel: [0.6, 0.62, 0.61], wood: [0.69, 0.53, 0.45], iron: [0.33, 0.34, 0.32], scis: [0.29, 0.447, 0.388], mat: [0.2, 0.34, 0.29], ruler: [0.74, 0.76, 0.75],
  jar: [0.95, 0.95, 0.93], slip: [0.74, 0.71, 0.66], sponge: [0.93, 0.79, 0.46], cham: [0.86, 0.75, 0.57],
  board: [0.82, 0.68, 0.54], brush: [0.5, 0.36, 0.28], line: [0.2, 0.18, 0.16], wax: [0.9, 0.88, 0.8],
};
/* ─────────────── récit ─────────────── */

// Chaque étape i anime la fenêtre s ∈ [i, i + 1] ; tout l'état de la scène est une fonction de s (on peut sauter d'une étape à l'autre).
function story(s) {
  const r = {
    sheetIn: sm(1.03, 1.42, s), ruler: sm(1.46, 1.62, s), rulerOff: sm(1.9, 1.98, s),                  // 01 imprimer
    cut: sm(2.05, 2.8, s), scrap: sm(2.83, 2.97, s),                                                      // 02 découper
    rIn: sm(3.02, 3.12, s), roll: sm(3.12, 3.82, s), rOut: sm(3.82, 3.95, s),                             // 03 abaisser
    fly: sm(4.02, 4.26, s), trace: sm(4.3, 4.9, s),                                                       // 04 tracer
    peel: sm(5.04, 5.34, s), clear: sm(5.38, 5.9, s),                                                     // 05 dégager
    cook: sm(6.08, 6.92, s) + sm(13.08, 13.9, s),                                                         // 06 raffermir (0 → 1), 13 sécher (1 → 2)
    bev: sm(7.1, 7.9, s),                                                                                 // 07 biseauter
    score: sm(8.06, 8.4, s), slip: sm(8.44, 8.86, s),                                                     // 08 strier, barbotiner
    baseIn: sm(9.05, 9.2, s), standA: sm(9.22, 9.94, s),                                                  // 09 monter la panse
    coil: sm(10.08, 10.62, s),                                                                            // 10 colombins
    standB: sm(11.05, 11.86, s), ring: sm(11.88, 11.98, s),                                               // 11 l'épaule
    sponge: sm(12.08, 12.84, s),                                                                          // 12 lisser
  };
  return r;
}

/* ─────────────── poses ─────────────── */

const POOL = Array.from({ length: 600 }, m4); let pidx = 0;
const nm = () => POOL[pidx++];
const T3 = (x, y, z) => rigid(nm(), Q_ID, x, y, z);
const QF = INST.map((p, i) => quatOf(MFLAT0[i])), QA = INST.map((p, i) => quatOf(ASM[i]));
const MFLAT = MFLAT0;
const sampleAt = (P, f) => { const n = P.length, k = f * n, i = Math.min(n - 1, Math.floor(k)), t = k - i, a = P[i], b = P[(i + 1) % n]; return { p: [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], d: [b[0] - a[0], b[1] - a[1]] }; };
const OUTL = PIECES.map(p => resample(p.out, 1.6));
const scaleAbout = (o, c, lc, sx, sy, sz) => { o.fill(0); o[0] = sx; o[5] = sy; o[10] = sz; o[15] = 1; o[12] = c[0] - sx * lc[0]; o[13] = c[1] - sy * lc[1]; o[14] = c[2] - sz * lc[2]; return o; };
const rollG = r => 1 - (1 - r) ** 1.6;
const slabScale = r => { const g = rollG(r), sx = lerp(0.62, 1, g), sz = lerp(0.36, 1, g); return [sx, 1 / (sx * sz), sz]; };

// repos des outils : derrière la plaque, sauf l'aiguille (à droite) et les ciseaux (sur le tapis)
const BACK = -SLAB_D / 2 - 85;
const NDL_REST = [SLAB_W / 2 + 70, 0, SLAB_D / 2 - 40], SCIS_REST = { p: [MAT_X + MAT_W / 2 - 50, 3, MAT_Z0 + 300], a: 1.9 };
const KNF_REST = [-170, 0, BACK], BRS_REST = [-40, 0, BACK], JAR_AT = [90, 0, BACK], SPG_REST = [200, 0, BACK + 10];
const RL_REST = [BRD[0], 25, -SLAB_D / 2 - 175];

const TOOL_DIR = (() => { const l = Math.hypot(0.3, 0.86, 0.42); return [0.3 / l, 0.86 / l, 0.42 / l]; })();
function toolBasis(o, Y, tip) {
  const up = Math.abs(Y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let X = [up[1] * Y[2] - up[2] * Y[1], up[2] * Y[0] - up[0] * Y[2], up[0] * Y[1] - up[1] * Y[0]]; const l = Math.hypot(...X); X = X.map(v => v / l);
  const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  return basis(o, X, Y, Z, tip, [0, 0, 0]);
}
function needleAt(add, tip) {
  const M = toolBasis(nm(), TOOL_DIR, tip); add(MS.needleShaft, M, { mode: 2, col: COL.steel, gloss: 0.8 });
  add(MS.needleGrip, mul(nm(), M, T3(0, 62, 0)), { mode: 2, col: COL.wood });
}
function brushAt(add, tip) {
  const M = toolBasis(nm(), TOOL_DIR, tip); add(MS.brushT, M, { mode: 2, col: COL.slip, gloss: 0.5 });
  add(MS.brushH, mul(nm(), M, T3(0, 16, 0)), { mode: 2, col: COL.brush });
}
function scissorsAt(add, P, dir, open, y) {
  const th = Math.atan2(-dir[1], dir[0]), piv = [P[0] - dir[0] * 30, y, P[1] - dir[1] * 30];
  [1, -1].forEach(sg => {
    const a = th + sg * open, b = th + Math.PI - sg * (open * 1.4 + 0.22);
    add(MS.blade, place(nm(), qAxis(0, 1, 0, a), piv[0], piv[1] + (sg > 0 ? 1.2 : 0), piv[2], [0, 0, 2.6]), { mode: 2, col: COL.steel, gloss: 0.8 });
    add(MS.handle, place(nm(), qAxis(0, 1, 0, b), piv[0], piv[1] + (sg > 0 ? 1.2 : 0), piv[2], [0, 0, 3.5]), { mode: 2, col: COL.scis });
  });
}
const worldOnPiece = (i, x, y, ytop) => xf(MFLAT0[i], [x, ytop, -y]);   // un point du gabarit (x, y vers le haut) posé sur la pièce à plat

/* ─────────────── la scène ─────────────── */

const F = { draws: [], VP: m4(), eye: new Float32Array(3) };
const Pm = m4(), Vm = m4(), FOV = 30 * DEG;
const NB = 2 * NF;                                              // facettes à biseauter (panse + épaule)
const slabMid = (kind, f) => sampleAt(MS.traceOut[kind].pts, f).p;
// colombin le long d'un segment de p0 à p1 (rayon r, avancement f)
function coilAlong(add, p0, p1, r, f, looks) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2], L = Math.hypot(dx, dy, dz) || 1, Y = [dx / L, dy / L, dz / L];
  const up = Math.abs(Y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let X = [up[1] * Y[2] - up[2] * Y[1], up[2] * Y[0] - up[0] * Y[2], up[0] * Y[1] - up[1] * Y[0]]; const l = Math.hypot(...X); X = X.map(v => v / l);
  const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  const M = basis(nm(), X, Y, Z, p0, [0, 0, 0]); scaleCols(M, r, L * f, r);
  add(MS.coil, M, looks);
}
const cornerLine = (s, k) => {                                  // le coin intérieur k de la rangée s : du bas au haut
  const t = 2 * Math.PI * k / NF + Math.PI / NF, inset = E / COSN + 2.3;
  const at = (r, y) => [VC[0] + (r - inset) * Math.cos(t), y, VC[2] + (r - inset) * Math.sin(t)];
  const y0 = VC[1] + E + (s ? RISE[0] : 0);
  return [at(RR[s], y0), at(RR[s + 1], y0 + RISE[s])];
};
function compose(st) {
  const D = F.draws; D.length = 0; pidx = 0;
  const add = (mesh, M, o) => D.push({ mesh, M, o });
  const NP = PIECES.length;

  // décor : la toile, le tapis de coupe, la planche de montage
  add(MS.cloth, T3(-1300, -1, -900), { mode: 4, noShadow: true });
  add(MS.mat, T3(MAT_X - MAT_W / 2, 0, MAT_Z0), { mode: 5, col: COL.mat, noShadow: true });
  add(MS.board, T3(VC[0] - BOARD_W / 2, 0, VC[2] - BOARD_D / 2), { mode: 2, col: COL.board });

  // 01-02 : les feuilles, les gabarits, les ciseaux
  const sc = st.scrap, K = st.cut * NP;
  const sheetPos = si => { const a = SH_AT(si), ex = 1 - st.sheetIn; return [a[0] - ex * 380 - sc * 700, a[1] + 55 * arc(Math.min(1, ex)) * (ex > 0 ? 1 : 0), a[2] + ex * 40 + sc * 120]; };
  if (st.sheetIn > 0 && sc < 1) for (let si = 0; si < nSheets; si++) add(MS.sheet, T3(...sheetPos(si)), { mode: 1, tex: si });
  if (st.sheetIn > 0 && st.fly <= 0) {
    PIECES.forEach((p, i) => {
      const at = PAPER.at[i], a = SH_AT(at.sheet), fr = clamp(K - i - 0.04), ex = 1 - st.sheetIn;
      const base = [a[0] + at.x - p.bb.x0 - ex * 380, a[1] + 0.32 + 0.7 * fr + 55 * arc(Math.min(1, ex)) * (ex > 0 ? 1 : 0), a[2] + at.y + p.bb.y1 + ex * 40];
      add(MS.paper[i], T3(...base), { mode: 1, tex: at.sheet });
    });
  }
  if (st.cut > 0 && st.cut < 1) {
    const j = Math.min(NP - 1, Math.floor(K)), f = clamp(K - j), at = PAPER.at[j], p = PIECES[j], a = SH_AT(at.sheet);
    const sp = sampleAt(OUTL[j], f), q = sp.p, l = Math.hypot(...sp.d) || 1;
    scissorsAt(add, [a[0] + at.x + q[0] - p.bb.x0, a[2] + at.y + p.bb.y1 - q[1]], [sp.d[0] / l, -sp.d[1] / l], 0.05 + 0.13 * (0.5 + 0.5 * Math.cos(K * 160)), a[1] + 2.4);
  } else scissorsAt(add, [SCIS_REST.p[0], SCIS_REST.p[2]], [Math.cos(SCIS_REST.a), Math.sin(SCIS_REST.a)], 0.05, SCIS_REST.p[1]);

  // la règle, posée sur la barre témoin de la feuille 1
  if (st.ruler > 0 && st.rulerOff < 1) {
    const a = SH_AT(0), e = st.ruler * (1 - st.rulerOff), target = [a[0] + 12 + 25 - 75, a[1] + 0.9, a[2] + 289 - 12 + 11];
    add(MS.ruler, T3(...lerpV([target[0] + 160, target[1] + 70, target[2] + 80], target, e)), { mode: 2, col: COL.ruler, gloss: 0.7 });
  }

  // 03 : les réglettes, le rouleau, la plaque
  const [sx, sy, sz] = slabScale(st.roll);
  if (st.rIn > 0 && st.peel < 1) {
    add(MS.strip, T3(BRD[0] - SLAB_W / 2 - 24, 0, BRD[2] - SLAB_D / 2 - 45), { mode: 2, col: COL.wood });
    add(MS.strip, T3(BRD[0] + SLAB_W / 2 + 6, 0, BRD[2] - SLAB_D / 2 - 45), { mode: 2, col: COL.wood });
  }
  {
    let C = RL_REST, ang = 0;
    const hz = SLAB_D / 2 * sz + 18, top = E * sy + 25;
    const start = [BRD[0], E * slabScale(0)[1] + 25, BRD[2] - (SLAB_D / 2 * 0.36 + 18)], end = [BRD[0], E + 25, BRD[2] - (SLAB_D / 2 + 18)];
    if (st.roll <= 0) C = st.rIn > 0 ? hop(RL_REST, start, st.rIn, 50) : RL_REST;
    else if (st.roll >= 1) C = hop(end, RL_REST, st.rOut, 50);
    else { const P = 4, seg = st.roll * P, j = Math.min(P - 1, Math.floor(seg)), t = seg - j, dir = j % 2 ? 1 : -1, z = BRD[2] - dir * lerp(-hz, hz, sm(0, 1, t)); C = [BRD[0], top, z]; ang = (z - BRD[2]) / 24; }
    add(MS.roller, place(nm(), qMul(qAxis(1, 0, 0, ang), qAxis(0, 0, 1, -Math.PI / 2)), C[0], C[1], C[2], [0, RL_LEN / 2, 0]), { mode: 2, col: COL.wood, gloss: 0.1 });
  }
  const showPieces = st.trace >= 0.999;
  if (st.rIn > 0 && st.clear < 1) {
    const cx = S0[0] + SLAB_W / 2, cz = S0[2] + SLAB_D / 2, eC = st.clear;
    if (eC > 0) {
      const M = place(nm(), qAxis(0, 1, 0, -0.3 * eC), cx - 700 * sm(0.15, 1, eC), 50 * sm(0, 0.35, eC), cz - 60 * eC, [SLAB_W / 2, 0, SLAB_D / 2]);
      add(MS.slabHoley, M, { mode: 0 });
    } else add(showPieces ? MS.slabHoley : MS.slabSolid, scaleAbout(nm(), [cx, 0, cz], [SLAB_W / 2, 0, SLAB_D / 2], sx, sy, sz), { mode: 0 });
  }

  // 04-05 : les gabarits de papier volent sur la plaque, l'aiguille trace, puis ils se décollent et font un tas
  const pf = st.fly, pe = st.peel;
  if (pf > 0) {
    INST.forEach((it, i) => {
      const p = PIECES[it.kind], at = PAPER.at[it.kind], a = SH_AT(at.sheet), M1 = mul(nm(), T3(0, E + 0.04, 0), MFLAT0[i]);
      const from = [a[0] + at.x - p.bb.x0, a[1] + 0.32, a[2] + at.y + p.bb.y1], to = [M1[12], M1[13], M1[14]];
      const q1 = it.flip ? qPi : Q_ID;
      const pos = lerpV(from, to, pf); pos[1] += 130 * arc(pf);
      const cen = [STACK[0] - (p.bb.x0 + p.bb.x1) / 2 + (i % 3) * 2, 0.4 + i * 0.36, STACK[2] + (p.bb.y0 + p.bb.y1) / 2 + (i % 5) * 1.5];
      let fp = pos, q = slerp(Q_ID, q1, pf);
      if (pe > 0) { const up = [pos[0], pos[1] + 24 * sm(0, 0.45, pe), pos[2]], e = sm(0.4, 1, pe); fp = lerpV(up, cen, e); fp[1] += 90 * arc(e); q = slerp(q1, Q_ID, e); }
      add(MS.paper[it.kind], rigid(nm(), q, fp[0], fp[1], fp[2]), { mode: 1, tex: at.sheet });
    });
  }
  const Kt = st.trace * NI;
  if (pf >= 1 && !showPieces) {
    INST.forEach((it, i) => {
      const f = clamp(Kt - i); if (f <= 0) return;
      const mesh = MS.traceOut[it.kind];
      add(mesh, mul(nm(), MFLAT0[i], T3(0, E + 0.06, 0)), { mode: 2, col: COL.line, n: Math.floor(f * mesh.segs) * 6 });
    });
  }
  let needleTip = null, brushTip = null;
  if (pf >= 1 && st.trace > 0 && !showPieces) {
    const j = Math.min(NI - 1, Math.floor(Kt)), q = slabMid(INST[j].kind, clamp(Kt - j));
    needleTip = xf(MFLAT0[j], [q[0], E + 0.2, q[1]]);
  }

  // 05+ : les pièces de terre
  if (showPieces) {
    const looks = { mode: 0, cook: st.cook, score: st.score, slip: st.slip };
    INST.forEach((it, i) => {
      const a = it.kind === 2 ? st.baseIn : it.kind === 0 ? clamp(st.standA * NF - it.k) : clamp(st.standB * NF - it.k);
      const lc = LCEN(i), b = it.kind === 2 ? 1 : clamp(st.bev * NB - (it.kind * NF + it.k));
      let M = MFLAT0[i];
      if (a > 0 && a < 1) {
        const c0 = xf(MFLAT0[i], lc), c1 = xf(ASM[i], lc);
        M = place(nm(), slerp(QF[i], QA[i], sm(0.1, 0.9, a)), lerp(c0[0], c1[0], a), lerp(c0[1], c1[1], a) + 150 * arc(a), lerp(c0[2], c1[2], a), lc);
      } else if (a >= 1) M = ASM[i];
      add(clayMesh(i, b), M, looks);
    });
    const ord = [0, 1, NF, 2 * NF];                                                   // exemplaires montrés pour le geste de strier / barbotiner
    if (st.score > 0 && st.score < 1) { const j = Math.min(3, Math.floor(st.score * 4)), i = ord[j], sp = sampleAt(OUTL[INST[i].kind], clamp(st.score * 4 - j)); needleTip = worldOnPiece(i, sp.p[0], sp.p[1], E * 0.5); }
    if (st.slip > 0 && st.slip < 1) { const j = Math.min(3, Math.floor(st.slip * 4)), i = ord[j], sp = sampleAt(OUTL[INST[i].kind], clamp(st.slip * 4 - j)); brushTip = worldOnPiece(i, sp.p[0], sp.p[1], E * 0.5); }
    // le couteau du biseau : une lame inclinée de l'angle du biseau, qui descend le long de chaque côté de la facette en cours
    const knifeRest = () => add(MS.kblade, place(nm(), qAxis(0, 0, 1, Math.PI / 2), KNF_REST[0], 1, KNF_REST[2], [0.5, 7.5, 32]), { mode: 2, col: COL.steel, gloss: 0.8 });
    if (st.bev > 0 && st.bev < 1) {
      const kb = st.bev * NB, j = Math.min(NB - 1, Math.floor(kb)), f = clamp(kb - j), right = f < 0.5, g = right ? f * 2 : (f - 0.5) * 2, q = INST[j].kind === 0 ? SPEC[0] : SPEC[1];
      const y = lerp(q.hh - 8, 8, g), sgn = right ? 1 : -1;
      const w = xf(MFLAT0[j], [sgn * (lerp(q.w0, q.w1, y / q.hh) / 2), E * 0.5, -y]);
      const Mb = place(nm(), qAxis(0, 0, 1, -sgn * BEVA), w[0], w[1] + 3, w[2], [0.5, 7.5, 32]);
      add(MS.kblade, Mb, { mode: 2, col: COL.steel, gloss: 0.8 });
      add(MS.kgrip, mul(nm(), Mb, T3(-5, 15, -7)), { mode: 2, col: COL.wood });
    } else knifeRest();
    // l'éponge : sur la face avant, puis un tour de vase
    if (st.sponge > 0 && st.sponge < 1) {
      const u = st.sponge, ys = VC[1] + E + RISE[0] * 0.55, a0 = lerp(AP[0], AP[1], 0.55) + 0.4;
      const t = u * Math.PI * 6, k = Math.floor(NF / 4), phi = 2 * Math.PI * k / NF;
      add(MS.sponge, T3(VC[0] + Math.sin(t) * SPEC[0].w1 * 0.3 - 24, ys + Math.cos(t) * 6 - 12, VC[2] + a0 + (phi ? 0 : 0)), { mode: 2, col: COL.sponge });
    } else add(MS.sponge, T3(SPG_REST[0], 0, SPG_REST[2]), { mode: 2, col: COL.sponge });
  } else {
    add(MS.kblade, place(nm(), qAxis(0, 0, 1, Math.PI / 2), KNF_REST[0], 1, KNF_REST[2], [0.5, 7.5, 32]), { mode: 2, col: COL.steel, gloss: 0.8 });
    add(MS.sponge, T3(SPG_REST[0], 0, SPG_REST[2]), { mode: 2, col: COL.sponge });
  }
  if (needleTip) needleAt(add, needleTip); else needleAt(add, NDL_REST);
  // la barbotine : le pot et son pinceau
  add(MS.jar, T3(JAR_AT[0], 0, JAR_AT[2]), { mode: 2, col: COL.jar, gloss: 0.4 });
  add(MS.slip, T3(JAR_AT[0], 36, JAR_AT[2]), { mode: 2, col: COL.slip, gloss: 0.7 });
  if (brushTip) brushAt(add, brushTip); else brushAt(add, [BRS_REST[0], 1, BRS_REST[2]]);

  // 10 : les colombins dans les coins intérieurs de la panse ; 11 : ceux de l'épaule et le tour de raccord
  const cr = 1.9, lk = { mode: 0, cook: st.cook, noShadow: true };
  if (st.coil > 0) for (let k = 0; k < NF; k++) { const [p0, p1] = cornerLine(0, k); coilAlong(add, p0, p1, cr, clamp(st.coil * (1 + 0.5) - 0.5 * k / NF, 0, 1), lk); }
  if (st.ring > 0) {
    for (let k = 0; k < NF; k++) { const [p0, p1] = cornerLine(1, k); coilAlong(add, p0, p1, cr, st.ring, lk); }
    for (let k = 0; k < NF; k++) {
      const t0 = 2 * Math.PI * k / NF + Math.PI / NF, t1 = t0 + 2 * Math.PI / NF, ins = E / COSN + 2.3, y = VC[1] + E + RISE[0] + 0.4;
      const a = [VC[0] + (RR[1] - ins) * Math.cos(t0), y, VC[2] + (RR[1] - ins) * Math.sin(t0)], b = [VC[0] + (RR[1] - ins) * Math.cos(t1), y, VC[2] + (RR[1] - ins) * Math.sin(t1)];
      coilAlong(add, a, b, cr, clamp(st.ring * 1.4 - 0.2 * k / NF), lk);
    }
  }
}

/* ─────────────── la configuration et ses cotes ─────────────── */

const BEVD = f1(BEVA / DEG);
const tag = s => `<span class="st st--${s}">${{ crue: tr('crue', 'raw'), cuir: tr('au cuir', 'leather-hard'), cuite: tr('finie', 'finished'), papier: tr('papier', 'paper') }[s]}</span>`;
const row = (k, v, s) => `<div class="kv"><span>${k}</span><b>${v}${s ? ' ' + tag(s) : ''}</b></div>`;
const mm = x => `${f1(x)} mm`;
const dims2 = d => `${f1(d.H)} × Ø ${f1(d.D)} mm`;
const trapTxt = q => `${f1(q.w0)} → ${f1(q.w1)} × ${f1(q.hh)} mm`;
const SHEETS_TXT = CFG.sheets || nSheets;
const nF = n => tr(`${n} feuille${n > 1 ? 's' : ''} A4`, `${n} A4 sheet${n > 1 ? 's' : ''}`);
const WJ = f1(2 * RR[1] * SINN * CR);   // largeur d'une facette de la panse, au haut, au cuir

/* ─────────────── les étapes ─────────────── */

// s : fenêtre de l'animation ; cam : caméra [cible, rayon à cadrer, élévation °, azimut rad] ; dur : secondes
const HC = [VC[0], VC[1] + HTOT * 0.42, VC[2]];
const SR = 0.78 * Math.max(SLAB_W, SLAB_D * 1.25);
const SC = [BRD[0], 6, BRD[2]], MC = [MAT_X, 4, MAT_Z0 + 150];
const KC = (() => { const c = xf(MFLAT0[0], [0, E, 0]); return [c[0], 3, c[2]]; })();   // la première facette de la panse, à plat
const STEPS = [
  {
    id: 'mon-vase', n: 'Mon vase', time: '', s: [14, 14], dur: 0.1, spin: true,
    cam: [HC, 90 + HTOT * 0.62, 16, 0.5],
    html: `<p class="lead">Le tutoriel suit <b>votre</b> vase : toutes les cotes ci-dessous sont recalculées pour votre terre, et données à l'état où vous les mesurez.</p>
      <div class="cfg">${row('Vase', dims2(C.cuite), 'cuite')}${row('Pans', `${NF}`)}${row('Panse · épaule', `${f1(CFG.h1)} · ${f1(CFG.h2)} mm`)}
      ${row('Retrait total de votre terre', `${f0(CFG.sh)} %`)}${row('Retrait déjà fait au cuir', `${f0(CFG.cuir)} %`)}${row('Plaque', mm(E), 'crue')}</div>
      <div class="states">
        <div><i>crue</i><b>${f1(C.crue.H)}</b><small>on découpe, on monte</small></div>
        <div><i>au cuir</i><b>${f1(C.cuir.H)}</b><small>on assemble</small></div>
        <div><i>finie</i><b>${f0(C.cuite.H)}</b><small>on pose les fleurs</small></div>
      </div>
      <p class="note">Les trois nombres sont la hauteur du vase. Le retrait total, c'est le séchage (plus la cuisson, si votre terre se cuit) : de la terre humide à la pièce finie. Les gabarits sont déjà agrandis du retrait : ne corrigez rien à l'œil.</p>
      <h3>Il vous faut</h3>
      <ul class="kit">
        <li><em>papier</em> le PDF des gabarits (feuilles A4 ordinaires), ciseaux</li>
        <li><em>terre</em> ≈ ${CLAY_G} g d'argile (autodurcissante ou grès fin), rouleau, 2 réglettes de ${f1(E)} mm, toile</li>
        <li><em>découpe</em> aiguille, couteau fin ou cutter</li>
        <li><em>montage</em> strieur, barbotine, pinceau, éponge, une règle ou une petite boîte pour caler les facettes</li>
        <li><em>séchage</em> une planchette et un film plastique léger</li>
      </ul>
      <p class="note">Comptez 2 h de travail, puis 2 à 4 h de raffermissement avant le montage. C'est un projet de niveau avancé : ${NF * 2 + 1} pièces à découper et à biseauter.</p>`,
  },
  {
    id: 'imprimer', n: 'Imprimer', time: '5 min', s: [1.02, 1.98], dur: 5, cam: [[MAT_X, 4, MAT_Z0 + 150], MAT_W * 0.58, 56, 0.1],
    html: `<ol>
        <li>Téléchargez le PDF de vos gabarits depuis l'outil et imprimez toutes ses feuilles, sur <b>papier ordinaire</b> : les trois gabarits y sont, <b>un exemplaire de chaque</b>.</li>
        <li>Dans la fenêtre d'impression : <b>taille réelle</b>, « ajuster à la page » décoché.</li>
        <li>Posez la règle sur la <b>barre témoin</b> imprimée sur la feuille : <b>50 mm</b> pile. À 48 mm, tout le vase sortirait 4 % trop petit et les facettes ne se fermeraient plus : réimprimez.</li>
      </ol>
      <div class="cfg">${row('Barre témoin', '50,0 mm', 'papier')}</div>
      <p class="tip"><b>Astuce</b> Les facettes se tracent ${NF} fois chacune : si vous craignez de froisser le papier, imprimez la feuille deux fois, ou reportez les gabarits sur du carton fin.</p>`,
  },
  {
    id: 'decouper', n: 'Découper aux ciseaux', time: '5 min', s: [2.02, 2.98], dur: 7, cam: [[MAT_X, 4, MAT_Z0 + 150], MAT_W * 0.58, 62, 0.06],
    html: `<ol>
        <li>Coupez <b>au milieu du trait plein</b> : il est le bord exact de la pièce.</li>
        <li>Un seul exemplaire de chaque gabarit : il servira de modèle ${NF} fois.</li>
        <li>Ne coupez pas les <b>languettes hachurées</b> de chaque côté : c'est la partie que l'on retirera plus tard, au biseau.</li>
      </ol>
      <div class="cfg">${row(`A · panse ×${NF}`, trapTxt(SPEC[0]), 'papier')}${row(`B · épaule ×${NF}`, trapTxt(SPEC[1]), 'papier')}${row('F · fond ×1', `${NF} pans · Ø ${f1(2 * RR[0])} mm`, 'papier')}</div>
      <p class="tip"><b>Bonne pratique</b> Des ciseaux plutôt qu'un cutter : pas de lame qui dérape sur la table, et le bord reste net, sans bavure de papier qui fausserait le tracé.</p>`,
  },
  {
    id: 'abaisser', n: 'Abaisser la plaque', time: '10 min', s: [3.02, 3.98], dur: 7, cam: [SC, SR, 54, 0.24],
    html: `<ol>
        <li>Tapez ≈ ${CLAY_G} g d'argile en galette, à la paume. Si votre plan de travail est trop petit, faites <b>deux plaques</b> : la panse sur l'une, l'épaule et le fond sur l'autre.</li>
        <li>Roulez du centre vers les bords, entre les deux réglettes de <b>${f1(E)} mm</b>. Décollez et retournez la plaque entre deux passes, jusqu'à ce que le rouleau porte sur les réglettes.</li>
        <li>Lissez les deux faces à l'éponge ou à l'estèque : la terre fendra moins aux bords.</li>
        <li>Laissez raffermir dix minutes : la plaque se tient sans s'affaisser quand on la découpe.</li>
      </ol>
      <div class="cfg">${row('Plaque', mm(E), 'crue')}${row('Une fois finie', mm(CFG.e), 'cuite')}${row('Surface utile', `${f0(SLAB_W)} × ${f0(SLAB_D)} mm`)}</div>`,
  },
  {
    id: 'tracer', n: 'Tracer', time: '15 min', s: [4.02, 4.98], dur: 8, cam: [SC, SR, 58, 0.1],
    html: `<ol>
        <li>Posez le gabarit <b>A</b> sur la plaque et lissez-le du plat de la main : l'humidité le plaque. Suivez le bord à l'aiguille <b>tenue verticale</b>, d'un seul geste. Inclinée, elle taille un chant en biais.</li>
        <li>Déplacez le gabarit et recommencez : <b>${NF} facettes A</b>, puis <b>${NF} facettes B</b>, puis le fond <b>F</b>, soit ${NF * 2 + 1} contours.</li>
        <li>Rangez les facettes <b>tête-bêche</b> : le bout étroit de l'une contre le bout large de la suivante. Leurs côtés inclinés sont parallèles, on perd presque rien de terre.</li>
      </ol>
      <p class="tip"><b>Astuce</b> Les cotes des gabarits sont crues : le retrait de ${f0(CFG.sh)} % est déjà compris. Laissez 4 à 5 mm entre les pièces : la chute servira au colombin.</p>`,
  },
  {
    id: 'degager', n: 'Dégager', time: '5 min', s: [5.02, 5.98], dur: 6, cam: [SC, SR, 56, 0.14],
    html: `<ol>
        <li>Décollez les gabarits par un coin et gardez-les : ils serviront à contrôler les cotes au montage.</li>
        <li>Retirez la terre autour des pièces <b>sans les soulever</b> ; la chute retourne au pain, dans un sac fermé.</li>
        <li>Laissez les ${NF * 2 + 1} pièces à plat, chacune à sa place.</li>
      </ol>`,
  },
  {
    id: 'raffermir', n: 'Raffermir à plat', time: '2 à 4 h', s: [6.02, 6.98], dur: 6, cam: [SC, SR, 50, 0.2],
    html: `<p class="lead">Les pièces plates gauchissent : on les laisse prendre du corps <b>à plat</b> avant de les biseauter et de les assembler.</p>
      <ol>
        <li>Posez-les sur une toile, sous un plastique léger, ou entre deux planchettes sous un petit poids.</li>
        <li>Retournez-les une fois, à mi-parcours.</li>
        <li>Elles sont prêtes quand la terre se tient et que l'ongle marque encore : c'est la consistance <b>cuir</b>.</li>
      </ol>
      <div class="cfg">${row('Hauteur du vase', mm(C.cuir.H), 'cuir')}${row('Facette A, hauteur', mm(SPEC[0].hh * CR), 'cuir')}${row('Plaque', mm(C.cuir.e), 'cuir')}</div>
      <p class="note">À ce stade, ${f0(CFG.cuir)} % du retrait est déjà fait : les pièces mesurent un peu moins que leurs gabarits. C'est normal, elles s'assemblent toujours entre elles.</p>`,
  },
  {
    id: 'biseauter', n: 'Biseauter les côtés', time: '25 min', s: [7.02, 7.98], dur: 8, cam: [KC, 150, 44, 0.12],
    html: `<p class="lead">Huit pans se referment sans jour <b>seulement si chaque côté est coupé en biais</b> : deux biseaux face à face forment l'angle.</p>
      <ol>
        <li>L'angle est <b>${BEVD}°</b> (360° ÷ ${NF} pans ÷ 2).</li>
        <li>Au couteau, retirez la languette hachurée sur le <b>dessous</b> de chaque côté incliné : ${f1(BEV_W)} mm de large pour la plaque de ${f1(E)} mm. La face visible garde la largeur du gabarit ; la face cachée rentre.</li>
        <li>Faites-le sur les <b>${NF * 2} facettes</b>, A et B. Le fond reste droit. Contrôlez en posant deux facettes côte à côte : leurs biseaux doivent s'appuyer à plat l'un contre l'autre.</li>
      </ol>
      <div class="cfg">${row('Angle du biseau', `${BEVD}°`)}${row('Languette retirée', mm(BEV_W), 'cuir')}${row('Facettes à biseauter', `${NF * 2}`)}</div>
      <p class="tip"><b>Astuce</b> Taillez par petites passes en tirant le couteau vers vous. Un biseau trop gros ne se rattrape pas ; trop petit, il se reprend en deux secondes. Faites le premier sur une chute et gardez-la comme calibre.</p>`,
  },
  {
    id: 'strier', n: 'Griffer, barbotiner', time: '10 min', s: [8.02, 8.98], dur: 6, cam: [SC, SR, 52, 0.18],
    html: `<p class="lead">Une jointure tient parce que <b>deux surfaces rugueuses et mouillées</b> s'accrochent. Une seule face griffée, et la soudure se décolle au séchage.</p>
      <ol>
        <li>Les pièces doivent avoir <b>la même consistance</b> (cuir) : une facette plus sèche que sa voisine ne se soude pas.</li>
        <li><b>Griffez les deux surfaces qui vont se toucher</b> : les deux biseaux de chaque facette, son bord bas, et le pourtour du fond. À l'aiguille ou au strieur, en croisillons serrés, assez profonds pour accrocher.</li>
        <li><b>Barbotine épaisse</b> (consistance de crème), de la même terre, au pinceau sur <b>les deux surfaces griffées</b>, juste avant d'assembler.</li>
      </ol>
      <div class="cfg">${row('Biseau à griffer', mm(BEV_W * CR), 'cuir')}${row('Bord bas d’une facette A', mm(SPEC[0].w0 * CR), 'cuir')}</div>
      <p class="tip"><b>Tout ce qui se touche se griffe des deux côtés</b> : biseaux entre facettes, bord bas de la panse sur le fond, bord haut de la panse sous l'épaule.</p>
      <p class="warn"><b>Attention</b> Pas de barbotine sur la face extérieure : elle laisserait un halo clair après séchage. Si elle déborde, essuyez à l'éponge humide.</p>`,
  },
  {
    id: 'monter', n: 'Monter la panse', time: '20 min', s: [9.02, 9.98], dur: 9, cam: [HC, 100 + HTOT * 0.7, 28, 0.55],
    html: `<ol>
        <li>Posez le <b>fond F</b> sur la planchette où le vase restera : on ne le déplace plus avant le séchage complet.</li>
        <li>Dressez les <b>${NF} facettes A</b> une à une sur le fond, bord bas contre bord du fond, <b>biseau contre biseau</b>. Calez-les au besoin avec une règle ou une petite boîte : elles penchent vers l'extérieur et s'écartent vers le haut.</li>
        <li>Pressez chaque joint d'un <b>petit va-et-vient</b> : la barbotine doit remonter en bourrelet le long du biseau. Essuyez le surplus dehors, laissez-le dedans.</li>
        <li>La <b>dernière facette ferme le tour</b> : essayez-la à sec avant de la souder, et ajustez le biseau si besoin.</li>
      </ol>
      <div class="cfg">${row('Fond', `${NF} pans · Ø ${f1(2 * RR[0] * CR)} mm`, 'cuir')}${row('Haut de la panse', `Ø ${f1(2 * RR[1] * CR)} mm`, 'cuir')}${row('Hauteur de la panse', mm(RISE[0] * CR), 'cuir')}</div>
      <p class="tip"><b>Astuce</b> Montez en trois temps : une facette sur deux, puis les facettes qui restent entre elles. Le tour se referme plus facilement.</p>`,
  },
  {
    id: 'colombin', n: 'Sceller au colombin', time: '15 min', s: [10.02, 10.98], dur: 6, cam: [HC, 85 + HTOT * 0.6, 58, 0.5],
    html: `<p class="lead">La barbotine colle ; <b>le colombin scelle</b>. Il comble la jointure et la fond dans les deux parois.</p>
      <ol>
        <li>Roulez des colombins de 3 mm de diamètre, de la hauteur de la panse : un par angle intérieur, soit <b>${NF}</b>.</li>
        <li>Posez-le dans l'angle, sur la barbotine fraîche, et écrasez-le au pouce <b>vers les deux parois</b> : il doit s'accrocher aux deux.</li>
        <li>Lissez à l'ébauchoir en tirant <b>de la jointure vers la pièce</b>, jusqu'à ce que la limite disparaisse. Sceller, c'est fondre.</li>
        <li>Faites aussi un colombin <b>tout autour du bord haut</b>, dedans : l'épaule va s'y poser.</li>
      </ol>
      <p class="tip"><b>Astuce</b> Un colombin trop sec craque : roulez-le juste avant, sur une toile humide, avec la même terre que les pièces.</p>`,
  },
  {
    id: 'epaule', n: 'Monter l’épaule', time: '20 min', s: [11.02, 11.98], dur: 9, cam: [HC, 100 + HTOT * 0.7, 24, 0.6],
    html: `<ol>
        <li>Striez et barbotinez le bord haut de la panse et le bord bas des <b>${NF} facettes B</b>.</li>
        <li>Dressez les facettes B <b>au-dessus de chaque facette A</b> : leurs largeurs sont les mêmes à la jonction (${f1(SPEC[0].w1 * CR)} mm au cuir). Biseau contre biseau, comme en bas.</li>
        <li>Les facettes B <b>se referment vers l'intérieur</b> : calez-les, puis refermez le tour par la dernière.</li>
        <li>Scellez au colombin dans les coins intérieurs de l'épaule, puis sur tout le raccord entre la panse et l'épaule.</li>
      </ol>
      <div class="cfg">${row('Largeur à la jonction', mm(SPEC[0].w1 * CR), 'cuir')}${row('Col, ouverture', `Ø ${f1(2 * RR[2] * CR)} mm`, 'cuir')}${row('Hauteur totale', mm(C.cuir.H), 'cuir')}</div>
      <p class="tip"><b>Astuce</b> Si le col penche, c'est qu'une facette est plus haute que sa voisine : contrôlez-les au gabarit de papier avant de souder.</p>`,
  },
  {
    id: 'lisser', n: 'Lisser', time: '10 min', s: [12.02, 12.98], dur: 6, cam: [HC, 100 + HTOT * 0.7, 20, 0.35],
    html: `<ol>
        <li>Éponge bien essorée sur tout le vase : les traces de doigts et le surplus de barbotine disparaissent.</li>
        <li>Les <b>arêtes</b> entre facettes sont le charme du vase : lissez-les sans les arrondir. Un doigt humide, dans le sens de la hauteur.</li>
        <li>Passez un doigt humide sur le bord du col : l'arête vive casserait au premier choc.</li>
        <li>Vérifiez que le vase tient d'aplomb sur sa planchette.</li>
      </ol>`,
  },
  {
    id: 'secher', n: 'Sécher', time: '24 à 72 h', s: [13.02, 13.98], dur: 8, cam: [HC, 90 + HTOT * 0.62, 14, 0.4],
    html: `<ol>
        <li>Séchez lentement, <b>sous un plastique ouvert</b> le premier jour, puis à l'air. Un séchage trop vif fait fendre les angles, surtout à la jonction panse-épaule.</li>
        <li>Terre à cuire : biscuit, puis émail éventuel, selon votre terre ; autodurcissante : ponçage léger, puis vernis ou peinture, si vous le souhaitez.</li>
        <li>Un vase en terre autodurcissante n'est pas étanche : gardez le pot en plastique dedans, ou ne mettez que des fleurs séchées.</li>
      </ol>
      <div class="cfg">${row('Montée', dims2(C.crue), 'crue')}${row('À l’assemblage', dims2(C.cuir), 'cuir')}${row('Finie', dims2(C.cuite), 'cuite')}</div>
      <p class="note">Si votre vase fini mesure autre chose que ${f0(C.cuite.H)} mm de haut, mesurez le retrait réel de cette terre et reportez-le dans l'outil : le prochain tombera juste.</p>`,
  },
];

/* ─────────────── les étapes en anglais ───────────────
   Même id, mêmes variables : seuls le titre, la durée et le texte changent. Le français reste la source. */
var EN_STEPS = {
  'mon-vase': {
    n: 'My vase',
    html: `<p class="lead">The tutorial follows <b>your</b> vase: every dimension below is recalculated for your clay, and given at the stage where you measure it.</p>
      <div class="cfg">${row('Vase', dims2(C.cuite), 'cuite')}${row('Sides', `${NF}`)}${row('Belly · shoulder', `${f1(CFG.h1)} · ${f1(CFG.h2)} mm`)}
      ${row('Total shrinkage of your clay', `${f0(CFG.sh)} %`)}${row('Shrinkage already done at leather-hard', `${f0(CFG.cuir)} %`)}${row('Slab', mm(E), 'crue')}</div>
      <div class="states">
        <div><i>raw</i><b>${f1(C.crue.H)}</b><small>we cut, we build</small></div>
        <div><i>leather-hard</i><b>${f1(C.cuir.H)}</b><small>we assemble</small></div>
        <div><i>finished</i><b>${f0(C.cuite.H)}</b><small>we add the flowers</small></div>
      </div>
      <p class="note">The three numbers are the height of the vase. Total shrinkage is drying (plus firing, if your clay is fired): from wet clay to the finished piece. The templates are already enlarged by the shrinkage: don't correct anything by eye.</p>
      <h3>You will need</h3>
      <ul class="kit">
        <li><em>paper</em> the PDF of your templates (ordinary A4 sheets), scissors</li>
        <li><em>clay</em> ≈ ${CLAY_G} g of clay (air-dry or fine stoneware), rolling pin, 2 guide strips of ${f1(E)} mm, canvas</li>
        <li><em>cutting</em> needle tool, a thin knife or craft knife</li>
        <li><em>assembly</em> scoring tool, slip, brush, sponge, a ruler or a small box to prop the faces</li>
        <li><em>drying</em> a small board and a light plastic film</li>
      </ul>
      <p class="note">Allow 2 h of work, then 2 to 4 h of firming up before assembly. This is an advanced project: ${NF * 2 + 1} pieces to cut and bevel.</p>`,
  },
  'imprimer': {
    n: 'Print',
    html: `<ol>
        <li>Download the PDF of your templates from the tool and print all its sheets on <b>ordinary paper</b>: the three templates are in it, <b>one copy of each</b>.</li>
        <li>In the print dialog: <b>actual size</b>, “fit to page” unchecked.</li>
        <li>Lay the ruler on the <b>check bar</b> printed on the sheet: exactly <b>50 mm</b>. At 48 mm, the whole vase would come out 4% too small and the faces would no longer close: print again.</li>
      </ol>
      <div class="cfg">${row('Check bar', '50.0 mm', 'papier')}</div>
      <p class="tip"><b>Tip</b> You trace each face ${NF} times: if you worry about creasing the paper, print the sheet twice, or transfer the templates to thin card.</p>`,
  },
  'decouper': {
    n: 'Cut with scissors',
    html: `<ol>
        <li>Cut <b>along the middle of the solid line</b>: it is the exact edge of the piece.</li>
        <li>One copy of each template: it will serve as a pattern ${NF} times.</li>
        <li>Do not cut off the <b>hatched strips</b> along each side: they are the part you will remove later, with the bevel.</li>
      </ol>
      <div class="cfg">${row(`A · belly ×${NF}`, trapTxt(SPEC[0]), 'papier')}${row(`B · shoulder ×${NF}`, trapTxt(SPEC[1]), 'papier')}${row('F · base ×1', `${NF} sides · Ø ${f1(2 * RR[0])} mm`, 'papier')}</div>
      <p class="tip"><b>Good practice</b> Scissors rather than a craft knife: no blade slipping on the table, and the edge stays clean, without paper fuzz that would skew the tracing.</p>`,
  },
  'abaisser': {
    n: 'Roll the slab',
    html: `<ol>
        <li>Pat ≈ ${CLAY_G} g of clay into a flat cake with your palm. If your worktop is too small, make <b>two slabs</b>: the belly on one, the shoulder and base on the other.</li>
        <li>Roll from the centre outwards, between the two guide strips of <b>${f1(E)} mm</b>. Lift and turn the slab between passes, until the pin rides on the strips.</li>
        <li>Smooth both faces with a sponge or a rib: the clay will crack less at the edges.</li>
        <li>Let it stiffen for ten minutes: the slab holds its shape when you cut it.</li>
      </ol>
      <div class="cfg">${row('Slab', mm(E), 'crue')}${row('Once finished', mm(CFG.e), 'cuite')}${row('Usable area', `${f0(SLAB_W)} × ${f0(SLAB_D)} mm`)}</div>`,
  },
  'tracer': {
    n: 'Trace',
    html: `<ol>
        <li>Lay template <b>A</b> on the slab and smooth it with your palm: the moisture holds it. Follow the edge with the needle tool <b>held vertically</b>, in one single movement. Tilted, it cuts a slanted edge.</li>
        <li>Move the template and repeat: <b>${NF} faces A</b>, then <b>${NF} faces B</b>, then the base <b>F</b>, ${NF * 2 + 1} outlines in all.</li>
        <li>Lay the faces <b>head to tail</b>: the narrow end of one against the wide end of the next. Their slanted sides are parallel, so you waste almost no clay.</li>
      </ol>
      <p class="tip"><b>Tip</b> The template dimensions are raw: the ${f0(CFG.sh)} % shrinkage is already included. Leave 4 to 5 mm between pieces: the offcuts will make the coils.</p>`,
  },
  'degager': {
    n: 'Lift out',
    html: `<ol>
        <li>Peel the templates off by a corner and keep them: you will use them to check dimensions while assembling.</li>
        <li>Remove the clay around the pieces <b>without lifting them</b>; the offcuts go back into the lump, in a closed bag.</li>
        <li>Leave the ${NF * 2 + 1} pieces flat, each in its place.</li>
      </ol>`,
  },
  'raffermir': {
    n: 'Firm up flat',
    html: `<p class="lead">Flat pieces warp: let them gain body <b>flat</b> before bevelling and assembling.</p>
      <ol>
        <li>Lay them on a canvas, under a light plastic sheet, or between two small boards under a light weight.</li>
        <li>Turn them over once, halfway.</li>
        <li>They are ready when the clay holds its shape and a fingernail still leaves a mark: this is the <b>leather-hard</b> stage.</li>
      </ol>
      <div class="cfg">${row('Vase height', mm(C.cuir.H), 'cuir')}${row('Face A, height', mm(SPEC[0].hh * CR), 'cuir')}${row('Slab', mm(C.cuir.e), 'cuir')}</div>
      <p class="note">By now, ${f0(CFG.cuir)} % of the shrinkage has already happened: the pieces are a little smaller than their templates. That is normal, they still fit one another.</p>`,
  },
  'biseauter': {
    n: 'Bevel the sides',
    html: `<p class="lead">Eight sides close without a gap <b>only if every side is cut at an angle</b>: two bevels facing each other form the corner.</p>
      <ol>
        <li>The angle is <b>${BEVD}°</b> (360° ÷ ${NF} sides ÷ 2).</li>
        <li>With a knife, remove the hatched strip on the <b>underside</b> of every slanted side: ${f1(BEV_W)} mm wide for the ${f1(E)} mm slab. The visible face keeps the width of the template; the hidden face steps in.</li>
        <li>Do it on all <b>${NF * 2} faces</b>, A and B. The base stays straight. Check by laying two faces side by side: their bevels should rest flat against each other.</li>
      </ol>
      <div class="cfg">${row('Bevel angle', `${BEVD}°`)}${row('Strip removed', mm(BEV_W), 'cuir')}${row('Faces to bevel', `${NF * 2}`)}</div>
      <p class="tip"><b>Tip</b> Cut in small passes, pulling the knife towards you. An oversized bevel cannot be undone; one that is too small is fixed in two seconds. Do the first one on an offcut and keep it as a gauge.</p>`,
  },
  'strier': {
    n: 'Score, add slip',
    html: `<p class="lead">A joint holds because <b>two rough, wet surfaces</b> grip each other. Score only one face, and the weld lets go while drying.</p>
      <ol>
        <li>The pieces must be at <b>the same consistency</b> (leather-hard): a face drier than its neighbour will not weld.</li>
        <li><b>Score both surfaces that will touch</b>: the two bevels of every face, its bottom edge, and the rim of the base. With a needle tool or scoring tool, in tight crosshatching, deep enough to grip.</li>
        <li><b>Thick slip</b> (cream consistency), from the same clay, brushed onto <b>both scored surfaces</b>, just before assembling.</li>
      </ol>
      <div class="cfg">${row('Bevel to score', mm(BEV_W * CR), 'cuir')}${row('Bottom edge of a face A', mm(SPEC[0].w0 * CR), 'cuir')}</div>
      <p class="tip"><b>Everything that touches gets scored on both sides</b>: bevels between faces, the bottom edge of the belly on the base, the top edge of the belly under the shoulder.</p>
      <p class="warn"><b>Careful</b> No slip on the outside face: it would leave a pale halo after drying. If it spills over, wipe with a damp sponge.</p>`,
  },
  'monter': {
    n: 'Build the belly',
    html: `<ol>
        <li>Lay the <b>base F</b> on the board where the vase will stay: it is not moved again before it is completely dry.</li>
        <li>Stand the <b>${NF} faces A</b> up one by one on the base, bottom edge against the edge of the base, <b>bevel against bevel</b>. Prop them with a ruler or a small box if needed: they lean outwards and open up towards the top.</li>
        <li>Press every joint with a <b>small back-and-forth</b>: the slip should rise in a bead along the bevel. Wipe the excess outside, leave it inside.</li>
        <li>The <b>last face closes the ring</b>: test-fit it dry before welding, and adjust the bevel if needed.</li>
      </ol>
      <div class="cfg">${row('Base', `${NF} sides · Ø ${f1(2 * RR[0] * CR)} mm`, 'cuir')}${row('Top of the belly', `Ø ${f1(2 * RR[1] * CR)} mm`, 'cuir')}${row('Belly height', mm(RISE[0] * CR), 'cuir')}</div>
      <p class="tip"><b>Tip</b> Build in three passes: every other face first, then the faces that remain between them. The ring closes more easily.</p>`,
  },
  'colombin': {
    n: 'Seal with a coil',
    html: `<p class="lead">Slip glues; <b>a coil seals</b>. It fills the joint and blends it into both walls.</p>
      <ol>
        <li>Roll coils 3 mm in diameter, as tall as the belly: one per inside corner, so <b>${NF}</b>.</li>
        <li>Lay it in the corner, on fresh slip, and press it with your thumb <b>towards both walls</b>: it must grip both.</li>
        <li>Smooth with a modelling tool, pulling <b>from the joint towards the piece</b>, until the boundary vanishes. Sealing means blending.</li>
        <li>Also run a coil <b>all around the top edge</b>, inside: the shoulder will rest on it.</li>
      </ol>
      <p class="tip"><b>Tip</b> A coil that is too dry cracks: roll it just before, on a damp canvas, with the same clay as the pieces.</p>`,
  },
  'epaule': {
    n: 'Build the shoulder',
    html: `<ol>
        <li>Score and slip the top edge of the belly and the bottom edge of the <b>${NF} faces B</b>.</li>
        <li>Stand the faces B <b>above each face A</b>: their widths are the same at the junction (${f1(SPEC[0].w1 * CR)} mm at leather-hard). Bevel against bevel, as at the bottom.</li>
        <li>The faces B <b>close inwards</b>: prop them, then close the ring with the last one.</li>
        <li>Seal with a coil in the inside corners of the shoulder, then all along the joint between belly and shoulder.</li>
      </ol>
      <div class="cfg">${row('Width at the junction', mm(SPEC[0].w1 * CR), 'cuir')}${row('Neck, opening', `Ø ${f1(2 * RR[2] * CR)} mm`, 'cuir')}${row('Total height', mm(C.cuir.H), 'cuir')}</div>
      <p class="tip"><b>Tip</b> If the neck leans, one face is taller than its neighbour: check them against the paper template before welding.</p>`,
  },
  'lisser': {
    n: 'Smooth',
    html: `<ol>
        <li>A well-wrung sponge over the whole vase: finger marks and excess slip disappear.</li>
        <li>The <b>edges</b> between faces are the charm of this vase: smooth them without rounding them. A damp finger, along the height.</li>
        <li>Run a damp finger along the rim of the neck: a sharp edge would chip at the first knock.</li>
        <li>Check that the vase stands upright on its board.</li>
      </ol>`,
  },
  'secher': {
    n: 'Dry',
    html: `<ol>
        <li>Dry slowly, <b>under an open plastic sheet</b> on the first day, then in the open air. Drying too fast cracks the corners, especially at the belly–shoulder junction.</li>
        <li>Clay to be fired: bisque, then glaze if you like, depending on your clay; air-dry: light sanding, then varnish or paint if you wish.</li>
        <li>A vase in air-dry clay is not watertight: keep the plastic pot inside, or use dried flowers only.</li>
      </ol>
      <div class="cfg">${row('Built', dims2(C.crue), 'crue')}${row('At assembly', dims2(C.cuir), 'cuir')}${row('Finished', dims2(C.cuite), 'cuite')}</div>
      <p class="note">If your finished vase is not ${f0(C.cuite.H)} mm tall, measure the real shrinkage of this clay and enter it in the tool: the next one will be spot on.</p>`,
  },
};

/* ─────────────── accès : acheté, ou aperçu ───────────────
   Le tutoriel vit à côté de l'outil (même origine) : il lit les achats que l'outil enregistre.
   Sans achat, les trois premières étapes restent ouvertes, la suite renvoie à la fiche produit. */
const PRODUCT = `../?lang=${LANG}#produit/facettes`;   // l'atelier s'ouvre dans la langue du tutoriel
const UNLOCK = tr('Débloquer · 9,99 €', 'Unlock · €9.99');
// le bouton FR / EN : la langue est celle de l'atelier (même origine), donc on l'y écrit puis on recharge
function setLang(l) {
  if (l === LANG) return;
  const u = new URL(location.href); u.searchParams.delete('lang');
  try { const p = JSON.parse(localStorage.getItem('atelier-prefs') || '{}'); p.lang = l; localStorage.setItem('atelier-prefs', JSON.stringify(p)); }
  catch (e) { u.searchParams.set('lang', l); }
  location.replace(u.href);
}
const OWNED = (() => { try { return !!(JSON.parse(localStorage.getItem('atelier-owned') || '{}')['facettes']) || new URLSearchParams(location.search).has('owned'); } catch (e) { return false; } })();
if (typeof EN_STEPS !== 'undefined' && LANG === 'en') for (const st of STEPS) { const e = EN_STEPS[st.id]; if (e) Object.assign(st, e); }
const ALL = STEPS.slice();
const FREE = 3;
if (!OWNED) {
  STEPS.length = FREE;
  STEPS.push({
    id: 'suite', n: tr('La suite du tutoriel', 'The rest of the tutorial'), time: '', s: [15, 15], dur: 0.1, spin: true, lock: true, cam: ALL[0].cam,
    html: tr(`<p class="lead">Vous venez de voir le début. Les <b>${ALL.length - FREE} étapes suivantes</b> sont incluses avec le gabarit :</p>
      <ul class="kit">${ALL.slice(FREE).map(x => `<li>${x.n}</li>`).join('')}</ul>
      <p class="note">Gabarits A, B et F recalculés à vos cotes, plus ce tutoriel en entier. Achat unique, sur Gumroad.</p>`,
      `<p class="lead">That was the beginning. The <b>${ALL.length - FREE} steps that follow</b> are included with the template:</p>
      <ul class="kit">${ALL.slice(FREE).map(x => `<li>${x.n}</li>`).join('')}</ul>
      <p class="note">Templates A, B and F, recalculated to your dimensions, plus this whole tutorial. One-time purchase, on Gumroad.</p>`),
  });
}

/* ─────────────── page ─────────────── */

const root = document.documentElement;
const canvas = $('#scene');
paintGrain();
function paintGrain() {   // grain du fond de page (tuile PNG générée)
  const N = 160, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { const v = Math.random() < 0.5 ? 35 : 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = Math.random() * 16; }
  x.putImageData(img, 0, 0);
  document.body.style.setProperty('--grain', `url(${c.toDataURL('image/png')})`);
}
{
  const N = STEPS.length - 1;
  $('[data-kind]').textContent = tr('vase à facettes', 'faceted vase');
  root.lang = LANG;
  document.title = tr('Tutoriel · Vase à facettes · Gabarits Céramique', 'Tutorial · Faceted vase · Gabarits Céramique');
  $('.bar__back').innerHTML = `<span aria-hidden="true">←</span><span class="bar__bt"> ${tr('Mon gabarit', 'My template')}</span>`;
  $('.bar__back').setAttribute('aria-label', tr('Mon gabarit', 'My template'));
  $('.bar__title b').textContent = tr('Vase à facettes', 'Faceted vase');
  $('#rail').setAttribute('aria-label', tr('Étapes du tutoriel', 'Tutorial steps'));
  $('#rail p').textContent = tr('Tutoriel', 'Tutorial');
  $('.hint').textContent = tr('glisser sur la scène pour tourner autour · ← → pour changer d\'étape', 'drag the scene to orbit · ← → to change step');
  $('.dock').setAttribute('aria-label', 'Navigation');
  $('[data-prev]').setAttribute('aria-label', tr('Étape précédente', 'Previous step'));
  $('[data-next]').setAttribute('aria-label', tr('Étape suivante', 'Next step'));
  $('[data-replay]').setAttribute('aria-label', tr('Revoir le geste', 'Replay the gesture'));
  $$('.bar__lang [data-lang]').forEach(b => {
    b.classList.toggle('on', b.dataset.lang === LANG); b.setAttribute('aria-pressed', b.dataset.lang === LANG);
    b.addEventListener('click', () => setLang(b.dataset.lang));
  });
  $('[data-cfg]').textContent = `${f0(C.cuite.H)} × Ø ${f0(C.cuite.D)} mm · ${CFG.n} ${tr('pans', 'sides')} · ${tr('retrait', 'shrinkage')} ${f0(CFG.sh)} %${CFG.clamped ? tr(' · cotes ramenées à la plage du tutoriel', ' · dimensions brought back within the tutorial range') : ''}`;
  $('#rail ol').innerHTML = (OWNED ? STEPS : ALL).map((st, i) => {
    const lk = !OWNED && i >= FREE;
    return `<li><a href="#${lk ? 'suite' : st.id}" data-go="${lk ? FREE : i}"${lk ? ' class="lock"' : ''}><span>${i ? String(i).padStart(2, '0') : '·'}</span>${st.n}${lk ? ' <i>🔒</i>' : ''}</a></li>`;
  }).join('');
  $('.bar__back').href = PRODUCT;
  const pdf = $('.bar__pdf'); pdf.textContent = OWNED ? tr('Mes gabarits', 'My templates') : UNLOCK; pdf.href = PRODUCT; pdf.removeAttribute('download');
  $('#steps').innerHTML = STEPS.map((st, i) => `
    <section class="step" id="${st.id}" data-i="${i}">
      <article class="card">
        <p class="card__num">${st.lock ? tr('Inclus avec le gabarit', 'Included with the template') : i ? `${tr('Étape', 'Step')} ${String(i).padStart(2, '0')} / ${ALL.length - 1}` : tr('Avant de commencer', 'Before you start')}${st.time ? `<span>${st.time}</span>` : ''}</p>
        <h2>${st.n}</h2>
        ${st.html}
        <div class="card__nav">
          ${i && !st.lock ? `<button class="btn btn--ghost" type="button" data-replay>${tr('Revoir le geste', 'Replay the gesture')}</button>` : ''}
          ${st.lock ? `<a class="btn btn--primary" href="${PRODUCT}">${UNLOCK}</a>`
            : i < N ? `<button class="btn btn--primary" type="button" data-go="${i + 1}">${i ? tr('Étape suivante', 'Next step') : tr('Commencer', 'Start')} →</button>` : `<a class="btn btn--primary" href="#mon-vase" data-go="0">${tr('Revenir au début', 'Back to the start')}</a>`}
        </div>
      </article>
    </section>`).join('');
}
const sections = $$('.step');

/* ─────────────── image ─────────────── */

// Zone de l'écran réservée à la scène (fractions : gauche, haut, droite, bas)
let FRAME_OVR = null, CAM_OVR = null;
let cw = 1, chh = 1;
function frameRect() {
  if (FRAME_OVR) return FRAME_OVR;
  if (cw >= 1000) { const l = ($('#steps').getBoundingClientRect().right + 16) / cw; return [Math.min(0.62, l), 0.1, 0.98, 0.96]; }
  return [0.03, 0.075, 0.97, 0.44];
}

/* ─────────────── lecteur : une étape = une animation ─────────────── */

let cur = -1, tStep = 1, playing = false, sT = 15, sC = 15, orbit = 0, orbitV = 0, dragging = false, orbitBack = false;
const camNow = { tg: [...STEPS[0].cam[0]], rad: STEPS[0].cam[1], el: STEPS[0].cam[2] * DEG, az: STEPS[0].cam[3] };
const player = {
  go(i, how = 'scroll') {
    i = clamp(i, 0, STEPS.length - 1);
    if (how === 'scroll') { sections[i].scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' }); return; }
    if (i === cur) return;
    const prev = cur; cur = i;
    const S = STEPS[i];
    tStep = 0; playing = true;
    if (prev < 0 || Math.abs(i - prev) > 1) sC = S.s[0];     // saut lointain : on ne rejoue pas tout le film
    sT = S.s[0];
    CAM_OVR = S.cam || null;
    orbitV = 0; orbitBack = true;
    $$('#rail a').forEach((a, k) => { a.classList.toggle('on', k === i); a.classList.toggle('done', k < i); });
    $('[data-dock-n]').textContent = S.lock ? '🔒' : i ? `${String(i).padStart(2, '0')} / ${ALL.length - 1}` : '·';
    $('[data-dock-name]').textContent = S.n;
    $('.progress i').style.transform = `scaleX(${i / (STEPS.length - 1)})`;
    if (history.replaceState) history.replaceState(null, '', location.search + '#' + S.id);
    kick();
  },
  replay() { const S = STEPS[cur]; tStep = 0; playing = true; sC = sT = S.s[0]; kick(); },
};
let settle = 0, noPick = false;
function pickStep() {
  if (noPick) return;   // l'étape active est celle qui occupe le milieu de l'écran, qu'on y soit venu au clic ou au défilement
  const mid = innerHeight * (cw >= 1000 ? 0.45 : 0.62);
  let best = 0;
  sections.forEach((el, k) => { if (el.getBoundingClientRect().top <= mid) best = k; });
  player.go(best, 'set');
}
addEventListener('scroll', () => { clearTimeout(settle); settle = setTimeout(pickStep, 90); }, { passive: true });
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); player.go(+g.dataset.go, 'scroll'); return; }
  if (e.target.closest('[data-replay]')) player.replay();
  if (e.target.closest('[data-prev]')) player.go(cur - 1, 'scroll');
  if (e.target.closest('[data-next]')) player.go(cur + 1, 'scroll');
});
addEventListener('keydown', e => {
  if (e.target.closest('input, textarea')) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); player.go(cur + 1, 'scroll'); }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); player.go(cur - 1, 'scroll'); }
});

const GLR = (() => { try { return createGL(canvas); } catch (e) { console.warn(e); return null; } })();
if (!GLR) root.classList.add('no-gl');

function camera() {
  const mob = cw < 900, c = CAM_OVR || STEPS[Math.max(0, cur)].cam;
  const k = 1 - Math.exp(-0.12 * 3);                          // approche douce vers la cible de l'étape (à chaque image)
  const tg = c[0], rad = c[1] * (mob ? 1.15 : 1), el = c[2] * DEG, az = c[3];
  camNow.tg = camNow.tg.map((v, j) => v + (tg[j] - v) * camK); camNow.rad += (rad - camNow.rad) * camK; camNow.el += (el - camNow.el) * camK; camNow.az += (az - camNow.az) * camK;
  void k;
  const fr = frameRect(), asp = cw / chh, fw = fr[2] - fr[0], fh = fr[3] - fr[1];
  const Dst = camNow.rad / (Math.tan(FOV / 2) * Math.min(fh, fw * asp));
  const a = camNow.az + orbit, e = F.eye;
  e[0] = camNow.tg[0] + Dst * Math.cos(camNow.el) * Math.sin(a); e[1] = camNow.tg[1] + Dst * Math.sin(camNow.el); e[2] = camNow.tg[2] + Dst * Math.cos(camNow.el) * Math.cos(a);
  perspective(Pm, FOV, asp, Dst * 0.05, Dst * 12, fr[0] + fr[2] - 1, 1 - fr[1] - fr[3]);
  lookAt(Vm, e, camNow.tg);
  mul(F.VP, Pm, Vm);
}
let camK = 0.1, camForce = false;

/* ─────────────── boucle (à la demande) ─────────────── */

let last = 0, raf = 0, first = true;
let dpr = Math.min(devicePixelRatio || 1, 2), slow = 0, frames = 0, base = 1;
const wrapA = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
function kick() { if (!raf && GLR) raf = requestAnimationFrame(frame); }
function frame(now) {
  raf = 0;
  const iv = last ? (now - last) / 1000 : 0, dt = iv ? Math.min(0.05, iv) : 0.016; last = now;
  const ease = rate => REDUCED ? 1 : 1 - Math.exp(-dt * rate);
  let moving = false;
  const S = STEPS[Math.max(0, cur)];
  if (playing) {                                         // l'animation de l'étape avance d'elle-même
    tStep = REDUCED ? 1 : Math.min(1, tStep + dt / S.dur);
    sT = lerp(S.s[0], S.s[1], sm(0, 1, tStep));
    if (tStep >= 1) playing = false;
    moving = true;
  }
  if (Math.abs(sT - sC) > 1e-4) { sC += (sT - sC) * ease(7); moving = true; } else sC = sT;
  camK = camForce ? 1 : ease(3.2);
  if (dragging) moving = true;
  else if (Math.abs(orbitV) > 0.01) { orbit += orbitV * dt; orbitV *= Math.exp(-dt * 3); moving = true; }
  else if (S.spin && !REDUCED) { orbit += dt * 0.25; moving = true; }
  else if (orbitBack && Math.abs(orbit) > 1e-3) { orbit -= wrapA(orbit) * ease(3); if (Math.abs(wrapA(orbit)) < 1e-3) { orbit = 0; orbitBack = false; } moving = true; }
  if (Math.abs(camNow.rad - (CAM_OVR || S.cam)[1]) > 0.5) moving = true;
  camera();
  compose(story(sC));
  GLR.draw(F);
  if (first) { first = false; root.classList.add('gl-ready'); }
  if (iv && document.visibilityState === 'visible') {
    base = Math.min(base, iv); frames++; if (iv > base * 1.7) slow++;
    if (frames >= 60) { if (slow > 40 && dpr > 1) { dpr = Math.max(1, dpr * 0.85); resize(); } frames = slow = 0; }
  }
  if (moving) kick(); else last = 0;
}

/* ─────────────── interface ─────────────── */

let lastX = 0, lastT = 0;   // glisser sur la scène pour tourner autour, à toutes les étapes
canvas.addEventListener('pointerdown', e => { dragging = true; orbitV = 0; orbitBack = false; lastX = e.clientX; lastT = e.timeStamp; canvas.setPointerCapture(e.pointerId); kick(); });
canvas.addEventListener('pointermove', e => {
  if (!dragging) return;
  const dx = -(e.clientX - lastX) * 0.006, dtm = Math.max(8, e.timeStamp - lastT) / 1000;
  orbit += dx; orbitV = lerp(orbitV, dx / dtm, 0.5); lastX = e.clientX; lastT = e.timeStamp; kick();
});
const release = () => { if (!dragging) return; dragging = false; kick(); };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
function resize() {
  cw = innerWidth; chh = innerHeight;
  const W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  kick();
}
addEventListener('resize', resize);
if (document.fonts) {
  const refont = () => { drawSheets(); if (GLR) PRINT.forEach((_, i) => GLR.refresh(i)); kick(); };
  document.fonts.addEventListener('loadingdone', refont);
  document.fonts.ready.then(refont);
}
drawSheets();
resize();
{
  const k = STEPS.findIndex(x => '#' + x.id === location.hash);
  if (k > 0) sections[k].scrollIntoView();
  pickStep();
}

// ?debug : __lp.step(i) fige l'étape i à la fin de son animation
if (new URLSearchParams(location.search).has('debug')) {
  window.__lp = {
    step(i, t = 1) { sections[i].scrollIntoView(); player.go(i, 'set'); tStep = t; playing = t < 1; sC = sT = lerp(STEPS[i].s[0], STEPS[i].s[1], sm(0, 1, t)); camForce = true; frame(performance.now()); frame(performance.now() + 16); camForce = false; return { cur, sC }; },
    shot(i, s) { this.step(i, 1); playing = false; tStep = 1; sC = sT = s; camForce = true; frame(performance.now()); frame(performance.now() + 16); camForce = false; return canvas.toDataURL('image/png'); },   // capture du canevas (même tâche : le tampon n'est pas conservé)
    at(s) { playing = false; tStep = 1; sC = sT = s; camForce = true; frame(performance.now()); frame(performance.now() + 16); camForce = false; return sC; },
    full(on = true) { noPick = on; FRAME_OVR = on ? [0.02, 0.02, 0.98, 0.98] : null; for (const q of ['#steps', '#rail', '.bar', '.dock', '.hint', '.progress']) { const el = $(q); if (el) el.style.display = on ? 'none' : ''; } camForce = true; frame(performance.now()); frame(performance.now() + 16); camForce = false; return [innerWidth, innerHeight]; },
    STEPS, C, CFG, PIECES, PAPER, INST, SLAB, get cur() { return cur; }, F, camNow,
  };
}

/* L'atelier (autre onglet) change de cotes : ce tutoriel se recharge avec les nouvelles, à la même étape. */
addEventListener('storage', e => {
  if (e.key === 'atelier-prefs' && e.newValue) {
    try { const l = JSON.parse(e.newValue).lang; if ((l === 'en' || l === 'fr') && l !== LANG) { const u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u.href); } } catch (err) {}
    return;
  }
  if (e.key !== 'atelier-tuto-sync' || !e.newValue) return;
  try {
    const u = new URL(JSON.parse(e.newValue).url), cu = new URL(location.href);
    u.searchParams.delete('lang'); cu.searchParams.delete('lang');
    if (u.pathname === cu.pathname && u.search !== cu.search) { u.searchParams.set('lang', LANG); location.replace(u.pathname + u.search + location.hash); }
  } catch (err) {}
});
