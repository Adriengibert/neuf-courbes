/* Le crayon et les courbes des vidéos (Playa Wo, Playa Czar, Playa Loze), dessinés en direct.
   Repère de chaque courbe : x ±480, y ±300, y vers le bas. Noir, traits ivoire, un seul ambre.
   E = l'instant : b (temps), T (s), beat (durée d'un temps), tau (s depuis la dernière note), P (réglages), q (finesse). */
const TAU = 2 * Math.PI, BL = [0.97, 0.975, 0.985], GR = [0.3, 0.315, 0.34], GF = [0.155, 0.165, 0.18], AC = [1, 0.7, 0.38];
const pince = (v, a, b) => (v < a ? a : v > b ? b : v), exp = Math.exp, sin = Math.sin, cos = Math.cos, PI2 = Math.PI / 2;
const doux = (u) => { u = pince(u, 0, 1); return u * u * u * (u * (6 * u - 15) + 10); };

class Crayon {
  constructor(max) { this.max = max; this.d = new Float32Array(max * 9); this.n = 0; this.dpr = 1; this.tr(0, 0, 1); }
  vider() { this.n = 0; }
  tr(ox, oy, e, al = 1) { this.ox = ox; this.oy = oy; this.e = e; this.al = al; this.we = Math.max(0.34 * this.dpr, Math.pow(e / this.dpr, 0.55) * this.dpr); }
  seg(x0, y0, x1, y1, w, c, a = 1) {
    a *= this.al; if (a < 0.006 || this.n >= this.max) return; const d = this.d, i = this.n++ * 9, e = this.e;
    d[i] = this.ox + x0 * e; d[i + 1] = this.oy + y0 * e; d[i + 2] = this.ox + x1 * e; d[i + 3] = this.oy + y1 * e; d[i + 4] = w * this.we; d[i + 5] = c[0]; d[i + 6] = c[1]; d[i + 7] = c[2]; d[i + 8] = a;
  }
  // n points ; A : lumière par point
  ligne(X, Y, n, w, c, a = 1, A = null) { for (let i = 1; i < n; i++) this.seg(X[i - 1], Y[i - 1], X[i], Y[i], w, c, A ? a * A[i] : a); }
  point(x, y, r, c, a = 1) { this.seg(x, y, x + 0.01, y, 2 * r, c, a); }
  cercle(R, w, c, a = 1, x = 0, y = 0, n = 96) { let px = x + R, py = y; for (let i = 1; i <= n; i++) { const u = (i / n) * TAU, nx = x + R * cos(u), ny = y + R * sin(u); this.seg(px, py, nx, ny, w, c, a); px = nx; py = ny; } }
}

// ---------------------------------------------------------------- des tableaux de travail, pour ne rien créer à chaque image
const TX = new Float32Array(9000), TY = new Float32Array(9000), TA = new Float32Array(9000);
const HASARD = (() => { let z = 20261222; const o = new Float32Array(1 << 16); for (let i = 0; i < o.length; i++) { z ^= z << 13; z ^= z >>> 17; z ^= z << 5; o[i] = z / 2147483648; } return o; })();
const hasard = (g, i) => HASARD[(g * 7919 + i) & 65535];

// la vraie onde, réduite à son minimum et son maximum par colonne ; remplit TX (0..1) et TY
function ondes(H, quoi, b0, nb, n) {
  const cle = quoi + '|' + b0.toFixed(4) + '|' + nb + '|' + n, garde = H.cache.get(cle); if (garde) { TX.set(garde[0]); TY.set(garde[1]); return 2 * n; }
  const a = H[quoi], m = H.masque, f0 = H.image(b0), L = nb * H.parTemps, k = L / n;
  for (let i = 0; i < n; i++) {
    let lo = 9, hi = -9, il = 0, ih = 0; const s0 = Math.floor(f0 + i * k), s1 = Math.max(s0 + 1, Math.floor(f0 + (i + 1) * k));
    for (let s = s0; s < s1; s++) { const v = s < H.debut || s >= H.fin ? 0 : a[s & m]; if (v < lo) { lo = v; il = s; } if (v > hi) { hi = v; ih = s; } }
    TX[2 * i] = (2 * i) / (2 * n - 1); TX[2 * i + 1] = (2 * i + 1) / (2 * n - 1); TY[2 * i] = il < ih ? lo : hi; TY[2 * i + 1] = il < ih ? hi : lo;
  }
  if (f0 + L <= H.fin) { if (H.cache.size > 60) H.cache.clear(); H.cache.set(cle, [TX.slice(0, 2 * n), TY.slice(0, 2 * n)]); }
  return 2 * n;
}
const pointe = (H, quoi, b) => { const s = Math.floor(H.image(b)); let t = 0; for (let i = -16; i < 16; i++) t += s + i < H.debut || s + i >= H.fin ? 0 : H[quoi][(s + i) & H.masque]; return t / 32; };
// la courbe de l'écrêtage, mesurée sur les masters
const ecrete = (u) => { const a = Math.abs(u); return Math.sign(u) * (a < 0.6 ? a : 0.6 + 0.4 * Math.tanh((a - 0.6) / 0.4)); };
// la porte : la même que dans le son
function porte(P, b) { const p4 = b * 4, a = p4 - Math.floor(p4), h = Math.min(1, a / 0.05) * Math.min(1, Math.max(0, (P.ouvert - a) / 0.08)), q = (((p4 + 1.5) % 4) + 4) % 4, c = pince((0.54 - Math.abs(q - 2)) / 0.06, 0, 1); return (1 - P.hache * (1 - h)) * (1 - P.silence * c); }
const loiKick = (P, x) => P.grave + P.claque * (exp(-x / 0.00705) + 0.276 * exp(-x / 0.0381));
const phaseKick = (P, x) => TAU * (P.grave * x + P.claque * (0.00705 * (1 - exp(-x / 0.00705)) + 0.276 * 0.0381 * (1 - exp(-x / 0.0381))));
const loiFiltre = (P, code, b, T, tau) => { const n = ((Math.floor(b * 4) % 16) + 16) % 16, p = pince((0.19 - tau) / 0.15, 0, 1); return P.coupure * Math.pow(2, Math.max(P.saut * code[n], 12 * p) / 12 + (P.vague / 12) * sin((TAU * T) / 10.87)); };

// la place de chaque dessin : les ronds tiennent dans un carré, les autres sont larges
const boite = (id) => ({ corde: [984, 620], saturation: [984, 600], battement: [984, 560], esquive: [984, 610], relief: [984, 640], salves: [984, 620] })[id] || [636, 636];

const COURBES = {
  // Czar : une spirale, un tour par période. Elle tourne vite, puis ralentit quand la note tombe
  chute(c, E) {
    const P = E.P, B = E.beat, R = 288, cle = P.grave.toFixed(2) + P.claque.toFixed(1) + P.longueur.toFixed(4) + B.toFixed(4) + E.q; let S = COURBES.memK;
    if (!S || S.cle !== cle) {
      if (!COURBES.memsK) COURBES.memsK = new Map(); S = COURBES.memsK.get(cle);
      if (!S) {
        const N = Math.round(14000 * B), pas = TAU / (E.q < 0.6 ? 30 : 72), X = [], Y = [], T = []; let vise = 0;
        for (let i = 0; i <= N; i++) { const x = Math.pow(i / N, 1.5) * B, p = phaseKick(P, x); if (p < vise && i < N) continue; const r = R * exp(-x / P.longueur) * Math.sqrt(pince((B - x) / 0.03, 0, 1)); X.push(r * cos(p)); Y.push(-r * sin(p)); T.push(x); vise = p + pas; }
        S = { cle, X, Y, T }; if (COURBES.memsK.size > 12) COURBES.memsK.clear(); COURBES.memsK.set(cle, S);
      }
      COURBES.memK = S;
    }
    const ta = Math.min(E.tau, B), n = S.X.length; let k = 0; while (k < n && S.T[k] <= ta) k++;
    c.cercle(R, 1.6, GF); c.ligne(S.X, S.Y, n, 1.6, GF, 0.95);
    for (let i = 1; i < k; i++) c.seg(S.X[i - 1], S.Y[i - 1], S.X[i], S.Y[i], 2.5, BL, 0.34 + 0.66 * exp(-(ta - S.T[i]) / 0.09));
    const ra = R * exp(-ta / P.longueur) * Math.sqrt(pince((B - ta) / 0.03, 0, 1)), pa = phaseKick(P, ta);
    c.cercle(ra, 2.4, AC, 0.8); c.seg(0, 0, ra * cos(pa), -ra * sin(pa), 3.2, AC); c.point(ra * cos(pa), -ra * sin(pa), 9, BL); c.point(0, 0, 4, AC);
  },
  // Wo : l'onde entre par le bas, se plie sur la courbe ambre, ressort à droite
  saturation(c, E) {
    const g = E.P.grain, R = 190, cx = -270, cy = -70, tg = Math.tanh(g), s = (x) => Math.tanh(g * x) / tg, th = TAU * E.b, v = sin(th); let n = 160;
    c.seg(cx - R, cy, cx + R, cy, 2, GF); c.seg(cx, cy - R, cx, cy + R, 2, GF);
    for (let i = 0; i < n; i++) { const x = -1 + (2 * i) / (n - 1); TX[i] = cx + R * x; TY[i] = cy - R * s(x); } c.ligne(TX, TY, n, 5, AC);
    n = 140; for (let i = 0; i < n; i++) { const S = i / (n - 1); TX[i] = cx + R * sin(th - S * TAU * 1.2); TY[i] = cy + R + 22 + S * 165; TA[i] = pince(1.5 - S * 1.5, 0, 1); } c.ligne(TX, TY, n, 3.6, GR, 1, TA);
    n = 260; for (let i = 0; i < n; i++) { const X = i / (n - 1); TX[i] = 10 + 470 * X; TY[i] = cy - R * sin(th - X * TAU * 1.75); } c.ligne(TX, TY, n, 2, GF);
    for (let i = 0; i < n; i++) { const X = i / (n - 1); TY[i] = cy - R * s(sin(th - X * TAU * 1.75)); TA[i] = pince(1.25 - X * 0.95, 0, 1); } c.ligne(TX, TY, n, 5, BL, 1, TA);
    const x = cx + R * v, y = cy - R * s(v); c.seg(x, cy + R + 22, x, y, 1.8, GR); c.seg(x, y, 10, y, 1.8, GR); c.point(x, cy + R + 22, 7, GR); c.point(x, y, 10, BL); c.point(10, y, 8, BL);
  },
  // Loze : une corde. Chaque harmonique est une onde stationnaire ; en haut, leur somme
  corde(c, E) {
    const N = E.P.brillance, H = Math.max(12, Math.ceil(N)), n = E.q < 0.6 ? 90 : 300, w = (TAU * E.b) / 4, dy = 348 / (H - 1), A = Math.min(17, dy * 0.54), am = E.harm, S = TA; let T = 0; S.fill(0, 0, n); const pas = E.q < 0.6 ? Math.ceil(H / 6) : 1;
    for (let h = 1; h <= H; h++) {
      const on = pince(N - h + 1, 0, 1), y0 = -62 + (h - 1) * dy, a = Math.sqrt(am[h - 1]), ch = cos(w * (1 + h * 0.5) - h * 0.8); if ((h - 1) % pas === 0) c.seg(-470, y0, 470, y0, 1.4, GF, 0.9); if (on < 0.01) continue; T += on * a;
      for (let i = 0; i < n; i++) { const e = sin((Math.PI * h * i) / (n - 1)); S[i] += on * a * e * ch; TX[i] = -470 + (940 * i) / (n - 1); TY[i] = e; }
      if ((h - 1) % pas) continue; const al = on * (h % 4 === 0 || h === 1 ? 1 : 0.72);
      for (let i = 1; i < n; i++) { const e0 = TY[i - 1] * A, e1 = TY[i] * A, x0 = TX[i - 1], x1 = TX[i]; if (E.q > 0.6) { c.seg(x0, y0 - e0, x1, y0 - e1, 1.5, GR, on * 0.85); c.seg(x0, y0 + e0, x1, y0 + e1, 1.5, GR, on * 0.85); } c.seg(x0, y0 - e0 * ch, x1, y0 - e1 * ch, H > 14 ? 2.3 : 3, BL, al); }
      if (E.q > 0.6) for (let k = 0; k <= h; k++) c.point(-470 + (940 * k) / h, y0, H > 14 ? 2.2 : 3, AC, on);
    }
    c.seg(-470, -205, 470, -205, 2, GF); const m = 92 / Math.pow(Math.max(1, T), 0.75); for (let i = 0; i < n; i++) TY[i] = -205 - m * S[i]; for (let i = 0; i < n; i++) TX[i] = -470 + (940 * i) / (n - 1); c.ligne(TX, TY, n, 5, BL); c.point(-470, -205, 7, AC); c.point(470, -205, 7, AC);
  },
  // Czar : deux oscillateurs presque accordés. L'harmonique h bat h fois plus vite : un pendule par harmonique
  battement(c, E) {
    const D = Math.max(0.0005, E.P.battement), N = E.P.brillance, A = 262, s = ((E.T * D + 1) % 2) - 1, v = Math.abs(s) * 9, av = 0.62 / (1 + v * 0.22), n = E.q < 0.6 ? 200 : 700, y = (h, u) => A * cos(Math.PI * h * u), xh = (h) => -465 + (930 * (h - 0.5)) / 32; c.seg(-480, 0, 480, 0, 2, GF);
    for (let i = 0; i < n; i++) { const q = 0.5 + (32 * i) / (n - 1); TX[i] = xh(q); TY[i] = y(q, s); } c.ligne(TX, TY, n, 2.2, AC, av); for (let i = 0; i < n; i++) TY[i] = -TY[i]; c.ligne(TX, TY, n, 2.2, AC, av);
    for (let h = 1; h <= 32; h++) { const on = 0.16 + 0.84 * pince(N - h + 1, 0, 1), x = xh(h), Y = Math.abs(y(h, s)); c.seg(x, -Y, x, Y, 2, GR, 0.85 * on); for (let k = 5; k > 0; k--) { const Z = y(h, s - k * 0.0033); c.point(x, Z, 6.2 - k * 0.5, BL, (0.34 - 0.055 * k) * on); c.point(x, -Z, 6.2 - k * 0.5, BL, (0.34 - 0.055 * k) * on); } c.point(x, Y, 8.2, BL, on); c.point(x, -Y, 8.2, BL, on); }
  },
  // Czar : une mesure = un tour, seize cases ; celles du kick se taisent
  hachage(c, E) {
    const P = E.P, m = (((E.b / 4) % 1) + 1) % 1, r0 = 108, NR = E.q < 0.6 ? 14 : 46, N = 16 * NR;
    for (let i = 0; i < N; i++) { const a = (i + 0.5) / N, g = porte(P, a * 4); if (g < 0.03) continue; const o = a * 56 * TAU * 0.4991, w = 0.3 + 0.7 * Math.abs(sin((5.5 * (sin(o) + 0.5 * sin(2 * o))) / 1.299)), age = (((m - a) % 1) + 1) % 1, r1 = r0 + 178 * w * g, u = a * TAU - PI2, ca = cos(u), sa = sin(u); c.seg(r0 * ca, r0 * sa, r1 * ca, r1 * sa, 3.1, BL, 0.24 + 0.76 * exp((-age * 4 * E.beat) / 0.22)); }
    c.cercle(r0 - 14, 2, GR); const k = exp(-((E.b % 1) * E.beat) / 0.12); for (let i = 0; i < 16; i += 4) { const u = ((i + 0.37) / 16) * TAU - PI2, on = Math.floor(m * 4) * 4 === i ? 1 : 0; c.point((r0 - 44) * cos(u), (r0 - 44) * sin(u), 6 + 6 * k * on, AC, 0.45 + 0.55 * k * on); }
    const u = m * TAU - PI2; c.seg((r0 - 14) * cos(u), (r0 - 14) * sin(u), 292 * cos(u), 292 * sin(u), 3, AC); c.point(292 * cos(u), 292 * sin(u), 8, BL);
  },
  // Wo : le son s'écarte à chaque kick, puis revient
  esquive(c, E) {
    const d = E.P.creux, r = E.P.reprise, m = (((E.b / 4) % 1) + 1) % 1, n = E.q < 0.6 ? 260 : 900, K = E.kicks, bar = 4 * E.beat; let j = -1; const env = (x) => { let q = 9; for (const k of K) { let z = x - k / 16; if (z < -1e-6) z += 1; if (z < q) q = z; } return q * bar; };
    for (let i = 0; i < n; i++) { const X = i / (n - 1), ta = env(X); TX[i] = -470 + 940 * X; TA[i] = 1 - d * Math.min(1, ta / 0.003) * exp(-ta / r); TY[i] = -215 - sin(phaseKick(E.kick, ta)) * exp(-ta / 0.1) * 70 * (ta < 8 ? 1 : 0); if (X <= m) j = i; }
    for (let i = 1; i < n; i++) { const vu = i <= j; c.seg(TX[i - 1], TY[i - 1], TX[i], TY[i], vu ? 3.2 : 2.2, vu ? GR : GF); const e0 = TA[i - 1], e1 = TA[i], y0 = sin(((i - 1) / (n - 1)) * TAU * 92) * 175 * e0, y1 = sin((i / (n - 1)) * TAU * 92) * 175 * e1; c.seg(TX[i - 1], 95 - y0, TX[i], 95 - y1, vu ? 2.6 : 1.6, vu ? BL : GF); c.seg(TX[i - 1], 95 - 190 * e0, TX[i], 95 - 190 * e1, 3.6, AC); c.seg(TX[i - 1], 95 + 190 * e0, TX[i], 95 + 190 * e1, 3.6, AC); }
    j = Math.max(0, j); c.seg(TX[j], -215, TX[j], 95 - 190 * TA[j], 1.8, GR); c.point(TX[j], 95 - 190 * TA[j], 10, BL); c.point(TX[j], TY[j], 7, GR);
  },
  // Loze : deux notes, une sur chaque bord : le do du morceau, et la note jouée. 3/2 se referme presque, racine de 2 jamais
  intervalle(c, E) {
    const A = 274, r = Math.pow(2, E.ecart / 12), s1 = 1.75 * E.b, L = 15, n = E.q < 0.6 ? 520 : 1900, de = TAU * (0.25 + 0.03 * E.b), f = (s) => [A * sin(TAU * s), -A * sin(TAU * r * s + de)];
    for (let i = 0; i < n; i++) { const s = s1 - L * (1 - i / (n - 1)), p = f(s); TX[i] = p[0]; TY[i] = p[1]; TA[i] = 0.33 + 0.67 * exp(-(s1 - s) / 0.55); } c.ligne(TX, TY, n, 2.6, BL, 1, TA);
    for (const [x0, y0, x1, y1] of [[-A, -A, A, -A], [-A, A, A, A], [-A, -A, -A, A], [A, -A, A, A]]) c.seg(x0, y0, x1, y1, 1.6, GF); const [x, y] = f(s1); c.seg(x, y, x, A, 1.7, GR); c.seg(x, y, -A, y, 1.7, GR); c.point(x, A, 8, AC); c.point(-A, y, 8, AC); c.point(x, y, 11, BL);
  },
  // Czar : la note se module elle-même. Sur un cercle, l'onde devient une rosace, et la porte la fait respirer
  rosace(c, E) {
    const P = E.P, I = P.indice, J = P['éclat'], K = P.rapport, n = E.q < 0.6 ? 620 : 1800, g = 0.2 + 0.8 * porte(P, E.b), ro = E.T * 0.35, R0 = 178, A = 104 * g, th = TAU * E.b, W = (o) => sin(o + I * sin(o) + J * sin(K * o)); c.cercle(R0, 1.8, AC, 0.55);
    for (const [k, al] of E.q < 0.6 ? [[1, 0]] : [[0.72, 0.16], [0.86, 0.3], [1, 0]]) { let px = 0, py = 0; for (let i = 0; i < n; i++) { const o = (i / (n - 1)) * TAU, r = (R0 + A * W(o) * k) * k, x = r * cos(o + ro), y = -r * sin(o + ro); if (i) c.seg(px, py, x, y, al ? 1.8 : 3.4, BL, al || 0.58 + 0.42 * exp(-((((th - o) % TAU) + TAU) % TAU) / TAU * 3.2)); px = x; py = y; } }
    const r1 = R0 + A * W(th); c.seg(0, 0, r1 * cos(th + ro), -r1 * sin(th + ro), 2.4, AC, 0.8); c.point(r1 * cos(th + ro), -r1 * sin(th + ro), 9, BL); c.point(0, 0, 4, AC);
  },
  // Loze : le relief du filtre, une crête par demi-case. La crête saute quand le code vaut 1
  relief(c, E) {
    const P = E.P, n = E.q < 0.6 ? 110 : 250, NL = E.q < 0.6 ? 13 : 27, h8 = E.b * 8, k0 = Math.floor(h8 + 1e-6), fr = h8 - k0, Qd = Math.max(0.8, P['résonance'] * 0.45), hor = TA; hor.fill(1e9, 0, n); const px = [], py = [], Y = TY, V = TX;
    for (let k = -1; k < NL; k++) {
      const de = k < 0 ? 0 : k + fr, F = k < 0 ? E.F : E.memF(k0 - k), z = 1 / (1 + de * 0.03), yb = 268 - 600 * (1 - z), al = k < 0 ? 1 : 0.8 * exp(-de / 13), pas = 470 * z; let xc = 0, yc = 1e9;
      for (let i = 0; i < n; i++) { const xg = -1 + (2 * i) / (n - 1), u = xg / z; if (u < -1 || u > 1) { Y[i] = 1e9; continue; } const r = (120 * Math.pow(2, ((u + 1) / 2) * 5.2)) / F, a = 1 - r * r, h = 1 / Math.sqrt(a * a + (r / Qd) * (r / Qd)) / Math.max(1, Qd); Y[i] = yb - 235 * z * Math.pow(Math.min(1, h), 0.72); if (Y[i] < yc) { yc = Y[i]; xc = 470 * xg; } V[i] = pince((yb - Y[i]) / (235 * z), 0, 1); }
      for (let i = 1; i < n; i++) { const a = Y[i - 1], b = Y[i]; if (b > 1e8 || a > 1e8 || b >= hor[i] - 0.6 || a >= hor[i - 1] - 0.6) continue; c.seg(-470 + (940 * (i - 1)) / (n - 1), a, -470 + (940 * i) / (n - 1), b, k < 0 ? 4.2 : 1.9, BL, al * (0.34 + 0.66 * V[i])); }
      for (let i = 0; i < n; i++) if (Y[i] < hor[i]) hor[i] = Y[i]; px.push(xc); py.push(yc);
    }
    for (let i = 1; i < px.length; i++) c.seg(px[i - 1], py[i - 1], px[i], py[i], 3, AC, 0.95 * exp(-i / 11)); c.point(px[0], py[0], 11, BL);
    if (E.q < 0.6) return; const m = (((Math.floor(E.b * 4 + 1e-6) % 16) + 16) % 16); for (let i = 0; i < 16; i++) { const x = -441 + i * 58.8; c.point(x, 292, E.code[i] ? 9 : 4, E.code[i] ? AC : GR, i === m || !E.code[i] ? 1 : 0.55); if (i === m) c.cercle(13 + 6 * exp((-((E.b * 4) % 1) * E.beat) / 4 / 0.12), 2, BL, 1, x, 292, 32); }
  },
  // Czar : chaque point est une différence de deux nombres au hasard. Éclate, puis se referme
  points(c, E) {
    const a = E.P.longueur, ta = E.tau, N = E.q < 0.6 ? 420 : 1500, R = 290, e = exp(-ta / a) * Math.min(1, ta / 0.004 + 0.3), g = E.graine; for (const f of [1, exp(-0.1 / a), exp(-0.2 / a)]) c.cercle(R * f, 1.6, GF);
    for (let i = 0; i < N; i++) { const h = Math.abs(hasard(g, i + 1) - hasard(g, i)) / 2, th = i * 2.399963 + E.T * 0.25, x = R * h * cos(th), y = R * h * sin(th); c.point(x, y, 1.7, GR, 0.8); if (e > 0.01) c.point(x * e, y * e, 2.2, BL, 0.92); }
    c.cercle(Math.max(4, R * e), 3.6, AC); const u = TAU * Math.min(1, ta / E.beat) - PI2; c.point(Math.max(4, R * e) * cos(u), Math.max(4, R * e) * sin(u), 9, BL);
  },
  // Czar : des salves décalées, puis leur somme
  salves(c, E) {
    const P = E.P, J = P.salves, D = P['écart'] / 1000, a = P.queue, T = Math.max(0.115, D * (J - 1) + a * 3.2), n = E.q < 0.6 ? 200 : 620, ta = E.tau, L = 6, dy = 320 / (L - 1), Ay = dy * 0.5, lit = exp(-Math.max(0, ta - T) / 0.16), tot = TA; tot.fill(0, 0, n); const x = (i) => -470 + (940 * i) / (n - 1), al = 0.35 + 0.65 * lit;
    for (let j = 0; j < L; j++) {
      const w = pince(J - j, 0, 1), y0 = -232 + j * dy; c.seg(-470, y0, 470, y0, 2, GF, w ? 1 : 0.6); if (w < 0.01) continue; const X0 = -470 + (940 * j * D) / T; c.seg(X0, y0 - Ay, X0, 215, 1.6, GF, w); let p0 = 0, p1 = 0;
      for (let i = 0; i < n; i++) { const s = (i / (n - 1)) * T - j * D, e = s >= 0 ? exp(-s / a) : 0, v = hasard(E.graine * 5 + j, i) * e; tot[i] += w * e; if (i && s >= 0) { if (s + j * D <= ta) c.seg(x(i - 1), y0 - Ay * p0, x(i), y0 - Ay * v, 2.4, BL, w * al); else c.seg(x(i - 1), y0 - Ay * p0, x(i), y0 - Ay * v, 1.6, GF, w); c.seg(x(i - 1), y0 - Ay * p1, x(i), y0 - Ay * e, 2.6, AC, w * 0.9); } p0 = v; p1 = e; }
    }
    const y0 = 215, m = 84 / 1.9; c.seg(-470, y0, 470, y0, 2, GF); let p0 = 0, q0 = 0; for (let i = 0; i < n; i++) { const e = Math.min(1.9, tot[i]), v = hasard(E.graine * 5 + 9, i) * e; if (i) { const vu = (i / (n - 1)) * T <= ta; c.seg(x(i - 1), y0 - m * p0, x(i), y0 - m * v, vu ? 3 : 1.6, vu ? BL : GF, vu ? al : 1); c.seg(x(i - 1), y0 - m * q0, x(i), y0 - m * e, 4, AC); c.seg(x(i - 1), y0 + m * q0, x(i), y0 + m * e, 4, AC); } p0 = v; q0 = e; }
    if (ta <= T) c.seg(-470 + (940 * ta) / T, -270, -470 + (940 * ta) / T, 299, 2.2, BL, 0.7);
  },
  // Loze : des marches au hasard partent du centre à chaque note
  marches(c, E) {
    const NM = 40, NP = 150, M = COURBES.marcheurs || (COURBES.marcheurs = Array.from({ length: 12 }, (_, g) => Array.from({ length: NM }, (_, w) => { const X = new Float32Array(NP + 1), Y = new Float32Array(NP + 1); let mx = 0; for (let i = 1; i <= NP; i++) { const a = hasard(g * 41 + w, i) * Math.PI; X[i] = X[i - 1] + cos(a); Y[i] = Y[i - 1] + sin(a); mx = Math.max(mx, Math.hypot(X[i], Y[i])); } const k = Math.min(1, 20.5 / mx) * 13.8; for (let i = 0; i <= NP; i++) { X[i] *= k; Y[i] *= k; } return [X, Y]; }))), mo = Math.max(0.0005, E.P['montée']), a = E.P.longueur, ta = E.tau, v = Math.min(1, ta / mo) * exp(-ta / a), pe = 1 / (1 + mo / a), pk = v / Math.max(0.02, Math.min(1, exp(-1) * (a / mo) + pe * exp(-mo / a))), al = 0.16 + 0.84 * Math.min(1, pk), n = Math.floor(pince(3 + (NP - 3) * (1 - exp(-ta / Math.max(0.055, mo * 0.6))), 2, NP)), q = E.q < 0.6 ? 3 : 1;
    for (const k of [0.5, 0.75, 1]) c.cercle(285 * k, 1.5, GF); for (let w = 0; w < NM; w += q) { const [X, Y] = M[E.graine % 12][w]; for (let i = q; i <= n; i += q) c.seg(X[i - q], Y[i - q], X[i], Y[i], 2.3, BL, al * (w % 3 ? 0.62 : 1)); } c.cercle(Math.min(290, 13.8 * Math.sqrt(n) * 1.45), 3.4, AC, Math.min(1, al * 1.2)); c.point(0, 0, 6, AC);
  },
  // Loze : l'onde rayonne ; ce qui sort du cercle est coupé
  soleil(c, E) {
    const N = E.q < 0.6 ? 150 : 540, k0 = Math.floor(E.b + 1e-6), f = E.b - k0, g = Math.pow(10, E.P.gain / 20), r0 = 58, R1 = 150;
    for (const [k, vieux] of [[k0 - 1, 1], [k0, 0]]) { ondes(E.H, 'avant', k, 1, N); for (let i = 0; i < N; i++) { const X = (i + 0.5) / N; if (vieux ? X <= f : X > f) continue; const v = Math.max(Math.abs(TY[2 * i]), Math.abs(TY[2 * i + 1])) * g, cc = ecrete(v), re = r0 + R1 * cc, ro = r0 + R1 * Math.min(1.55, v), u = X * TAU - PI2, ca = cos(u), sa = sin(u), A = vieux ? 0.2 : 0.3 + 0.7 * exp(-(f - X) * 2.4); c.seg(r0 * ca, r0 * sa, re * ca, re * sa, 2.3, BL, A); if (v > 0.66) c.seg(re * ca, re * sa, ro * ca, ro * sa, 2.6, AC, A * 0.95); } }
    c.cercle(r0 + R1, 4.2, AC); c.cercle(r0 - 6, 1.6, GR); const u = f * TAU - PI2; c.seg((r0 - 6) * cos(u), (r0 - 6) * sin(u), 292 * cos(u), 292 * sin(u), 2.6, BL, 0.85); c.point(292 * cos(u), 292 * sin(u), 8, BL);
  },
  // Loze : un tour = un temps. Les huit derniers temps s'enroulent, attaque toujours en haut
  anneaux(c, E, quoi = 'sortie', D = 1) {
    const b = E.b / D, k0 = Math.floor(b + 1e-6), f = b - k0, n = E.q < 0.6 ? 100 : 380; for (let j = 0; j < 8; j++) {
      const R = 262 - 30 * j; c.cercle(R, 1.4, GF, 0.8); const m = ondes(E.H, quoi, (k0 - j) * D, D, n); let px, py; for (let i = 0; i < m; i++) { const X = TX[i]; if (!j && X > f) break; const r = R + 25 * pince(TY[i], -1.1, 1.1), u = X * TAU - PI2, x = r * cos(u), y = r * sin(u); if (i) c.seg(px, py, x, y, j ? 1.7 : 2.7, BL, j ? Math.max(0.24, 0.74 - 0.07 * j) : 0.3 + 0.7 * exp(-(f - X) * 2.2)); px = x; py = y; } }
    const u = f * TAU - PI2; c.seg(0, 0, 292 * cos(u), 292 * sin(u), 3, AC); c.point(292 * cos(u), 292 * sin(u), 9, BL); c.point(0, 0, 5, AC); c.seg(0, -292, 0, -306, 4, AC, 0.5 + 0.5 * exp((-f * E.beat * D) / 0.1));
  },
  // les mêmes anneaux, un tour = l'écart de l'écho : chaque répétition retombe au même endroit, un anneau plus loin
  echo(c, E) { COURBES.anneaux(c, E, 'ecoute', E.P.pas / 4); },
};

// Loze : la fréquence double à chaque tour, douze demi-tons = douze rayons. n = demi-tons au-dessus du do du centre
const rSpi = (n) => 72 * Math.pow(2, n / 12), pSpi = (n) => [rSpi(n) * cos((n / 12) * TAU - PI2), rSpi(n) * sin((n / 12) * TAU - PI2)];
function spirale(c, E) {
  for (let k = 0; k < 12; k++) { const u = (k / 12) * TAU - PI2; c.seg(40 * cos(u), 40 * sin(u), 292 * cos(u), 292 * sin(u), 1.4, GF); }
  const n = 420; for (let i = 0; i < n; i++) { const p = pSpi((24 * i) / (n - 1)); TX[i] = p[0]; TY[i] = p[1]; TA[i] = 0.3 + (0.5 * i) / n; } c.ligne(TX, TY, n, 3.2, BL, 1, TA);
  for (let q = 0; q <= 24; q++) { const [x, y] = pSpi(q); c.point(x, y, 5, GR); } const L = E.suite; for (let i = 0; i < L.length; i++) { const a = pSpi(L[i]), b = pSpi(L[(i + 1) % L.length]); if (L.length > 1) c.seg(a[0], a[1], b[0], b[1], 2.4, AC, 0.55); c.point(a[0], a[1], 6.5, AC); }
  if (E.survol >= 0) { const [x, y] = pSpi(E.survol); c.cercle(15, 2, BL, 0.9, x, y, 32); }
  if (E.choisie !== null && E.choisie >= 0 && E.choisie <= 24) { const [x, y] = pSpi(E.choisie); c.cercle(17, 3, AC, 1, x, y, 40); }
  if (E.joue !== null && E.joue >= -0.01 && E.joue <= 24.01) { const [x, y] = pSpi(E.joue), ta = E.tau; c.seg(0, 0, x, y, 3.2, AC); c.cercle(12 + 40 * (1 - exp(-ta / 0.12)), 2.4, BL, 0.8 * exp(-ta / 0.16), x, y, 40); c.point(x, y, 11, BL); } c.point(0, 0, 5, AC);
}

// Loze : la mesure rangée en 4 x 4. Dans chaque case, l'onde de la piste
function petiteOnde(id, u, long, demi) { // u : cases depuis l'attaque ; long : longueur en cases
  const f = 4 * Math.pow(2, demi / 12);
  if (id === 'kick') return sin(TAU * (2.4 * u + 2.2 * (1 - exp(-u / 0.16)))) * exp(-u / 0.75);
  if (id === 'charley') return hasard(3, Math.floor(u * 70)) * exp(-u / 0.32);
  if (id === 'clap') return hasard(5, Math.floor(u * 60)) * (exp(-((u * 6) % 1) * 2.4) * (u < 0.5 ? 1 : 0) + (u >= 0.5 ? exp(-(u - 0.5) / 0.22) : 0));
  if (id === 'bruit') return hasard(8, Math.floor(u * 60)) * exp(-u / 0.9);
  const ph = TAU * f * u, bord = Math.min(1, u / 0.05, Math.max(0, long - u) / 0.08);
  if (id === 'fm') return sin(ph + 1.6 * sin(ph) + 0.8 * sin(5 * ph)) * bord * 0.9; if (id === 'acid') return (1 - 2 * ((f * u) % 1)) * 0.55 * bord + 0.45 * sin(4 * ph) * exp(-((f * u) % 1) * 2) * bord;
  return ((sin(ph) + 0.4 * sin(2 * ph) + 0.2 * sin(4 * ph)) / 1.35) * bord;
}
const vite = (u) => { u = 1 - pince(u, 0, 1); return 1 - u * u * u; };
// E.cases : par case { s, l, v, d, a (naissance 0..1), age (s), pris } ; E.morts : pareil, pour les notes qui s'éteignent
function grille(c, E) {
  const L = 236, H = E.H || 112, n = 74, onde = (s, N, al, xa, xb, u0, g, yc, x0) => { const m = n * (E.q < 0.6 ? 0.5 : 1), A = 0.366 * H * (0.35 + 0.65 * N.v) * N.a; let px, py; for (let i = 0; i <= m; i++) { const u = i / m, x = x0 + xa + (xb - xa) * u, y = yc - A * petiteOnde(E.id, u0 + (xa + (xb - xa) * u) / L - (g ? 0 : 0.05), N.l, N.d); if (i) c.seg(px, py, x, y, 2.6, BL, al); px = x; py = y; } };
  for (let s = 0; s < 16; s++) {
    const x0 = -472 + (s % 4) * L, y0 = -2 * H + Math.floor(s / 4) * H, yc = y0 + H / 2, act = E.pas === s, N = E.cases[s], pris = N && N.pris, neuve = N ? exp(-N.age / 0.16) : 0, w = act ? 3.2 : pris ? 2.2 : 1.5;
    const g = N && N.s < E.s0 + s && s % 4, d = N && N.s + N.l > E.s0 + s + 1 && s % 4 < 3, bord = (col, al, ww) => { c.seg(x0 + (g ? 0 : 5), y0 + 5, x0 + L - (d ? 0 : 5), y0 + 5, ww, col, al); c.seg(x0 + (g ? 0 : 5), y0 + H - 5, x0 + L - (d ? 0 : 5), y0 + H - 5, ww, col, al); if (!g || act) c.seg(x0 + 5, y0 + 5, x0 + 5, y0 + H - 5, ww, col, al); if (!d || act) c.seg(x0 + L - 5, y0 + 5, x0 + L - 5, y0 + H - 5, ww, col, al); };
    bord(GF, 1, 1.5); if (act || pris) bord(AC, act ? 1 : 0.8, w); if (neuve > 0.02) bord(BL, neuve, 2.4);
    c.seg(x0 + (g ? 0 : 14), yc, x0 + L - (d ? 0 : 14), yc, 1.3, GF); if (E.survol === s && !N) c.point(x0 + L / 2, yc, 7, GR);
    const mo = E.morts[s]; if (mo && !N) onde(s, mo, mo.a, 12, L - 12, 0, 0, yc, x0);
    if (!N) continue; const u0 = E.s0 + s - N.s, xa = !u0 && E.marge ? E.marge : g ? 0 : 12, xb = d ? L : L - 12, age = E.pas < 0 ? 9 : ((((E.fin - s) % 16) + 16) % 16) * E.beat / 4; onde(s, N, E.pas < 0 ? 0.92 : 0.42 + 0.58 * exp(-age / 0.2), xa, xb, u0, g, yc, x0);
    if (act) { const q = pince(E.fin - s, 0, 1); c.seg(x0 + 10 + (L - 20) * q, y0 + 10, x0 + 10 + (L - 20) * q, y0 + H - 10, 2.2, BL, 0.85); }
  }
  if (E.cadre) { const { c0, l0, c1, l1 } = E.cadre, xa = -472 + c0 * L, xb = -472 + (c1 + 1) * L, ya = -2 * H + l0 * H, yb = -2 * H + (l1 + 1) * H; c.seg(xa, ya, xb, ya, 2.4, AC); c.seg(xa, yb, xb, yb, 2.4, AC); c.seg(xa, ya, xa, yb, 2.4, AC); c.seg(xb, ya, xb, yb, 2.4, AC); }
}

// La partition : chaque piste est une corde. Une note qui tombe la pince, l'onde part des deux côtés.
// E : w, h, x0, n (cases visibles), s0 (première case), pas (case jouée ou -1), pistes [{ notes, al, sel, lo, hi, pinces }], t (s), ...
const paquet = (z) => exp(-z * z) * cos(2.4 * z);
function partition(c, E) {
  const NL = E.pistes.length, dy = E.h / NL, dx = (E.w - E.x0) / E.n, X = (s) => E.x0 + (s - E.s0 + 0.5) * dx, xg = E.x0, xd = E.w, r0 = Math.min(5.8, dx * 0.34);
  for (let m = 0; m <= E.n; m += 16) c.seg(xg + m * dx, 2, xg + m * dx, E.h - 2, 1, GF);
  for (let i = 0; i < NL; i++) {
    const P = E.pistes[i], y = (i + 0.5) * dy, W = [], marge = Math.min(8, dy * 0.27), hy = (n) => (P.hi > P.lo ? marge * (1 - (2 * (n - P.lo)) / (P.hi - P.lo)) : 0), agede = (N) => { if (E.pas < 0) return 9; let k = E.pas - N.s; if (k < 0) k += E.tour; return (k * E.beat) / 4; };
    for (const q of P.pinces) W.push([X(q.s), q.age, q.v]); if (E.vibre && E.pas >= 0) for (const N of P.notes) { const a = agede(N); if (a < 0.6 && N.s >= E.s0 && N.s < E.s0 + E.n) W.push([X(N.s), a, N.v]); }
    if (!W.length) c.seg(xg, y, xd, y, P.sel ? 1.4 : 1, P.sel ? GR : GF, P.al); else {
      const pas = 4, k = Math.ceil((xd - xg) / pas); let px = xg, py = y; for (let j = 1; j <= k; j++) { const x = Math.min(xd, xg + j * pas), bout = Math.min(1, (x - xg) / 24, (xd - x) / 24); let o = 0; for (const [xn, a, v] of W) { const z = (Math.abs(x - xn) - 620 * a) / 13; if (z > -3.2 && z < 3.2) o += paquet(z) * exp(-a / 0.2) * v; } const yy = y - o * bout * dy * 0.42, vif = Math.min(1, Math.abs(o) * 2.4); c.seg(px, py, x, yy, 1.2 + vif, vif > 0.05 ? BL : P.sel ? GR : GF, vif > 0.05 ? (0.25 + 0.75 * vif) * P.al : P.al); px = x; py = yy; }
    }
    for (let s = 0; s < E.n; s++) c.point(xg + (s + 0.5) * dx, y, s % 4 ? 1.1 : 2, GR, P.al);
    for (const N of P.morts) if (N.s >= E.s0 && N.s < E.s0 + E.n) { c.point(X(N.s), y + hy(N.n), r0 * (0.6 + 0.5 * N.v) * N.a, BL, N.a); c.cercle(r0 + 9 * (1 - N.a), 1.4, GR, N.a, X(N.s), y + hy(N.n), 20); }
    for (const N of P.notes) {
      if (N.s + N.l <= E.s0 || N.s >= E.s0 + E.n) continue; const x = X(N.s), yn = y + hy(N.n), pris = E.pris.has(N), a = E.vie(N), age = agede(N), la = E.pas >= N.s && E.pas < N.s + N.l, col = pris || la ? AC : BL, al = P.al * (P.sel || la || pris ? 1 : 0.66), r = r0 * (0.55 + 0.55 * N.v) * (0.4 + 0.6 * vite(a / 0.16)) * (1 + 0.45 * exp(-age / 0.09));
      if (N.l > 1) { const xe = Math.min(xd, X(N.s + N.l - 1) + dx * 0.32); c.seg(Math.max(xg, x), yn, xe, yn, 2.6, col, al * 0.8); }
      if (N.s < E.s0) continue; c.point(x, yn, r, col, al); if (a < 0.4) c.cercle(r0 + 13 * vite(a / 0.36), 1.6, BL, 1 - vite(a / 0.36), x, yn, 24); if (age < 0.5) c.cercle(r0 + 11 * vite(age / 0.4), 1.6, BL, 0.8 * exp(-age / 0.12) * P.al, x, yn, 24);
    }
  }
  if (E.survol && !E.cadre) { const x = X(E.survol.s), y = (E.survol.i + 0.5) * dy; c.cercle(r0 + 3, 1.5, E.gomme ? AC : BL, 0.75, x, y, 24); }
  if (E.pas >= E.s0 && E.pas < E.s0 + E.n) { const x = xg + (E.pas - E.s0) * dx + dx * 0.5; c.seg(x, 0, x, E.h, 1.6, AC, 0.95); for (let k = 1; k < 16; k++) if (x - k * 1.6 > xg) c.seg(x - k * 1.6, 0, x - k * 1.6, E.h, 1.7, AC, 0.22 * exp(-k / 5)); }
  if (E.cadre) { const { i0, i1, s0, s1 } = E.cadre, xa = Math.max(xg, X(s0) - dx * 0.5), xb = Math.min(xd, X(s1) + dx * 0.5), ya = i0 * dy + 2, yb = (i1 + 1) * dy - 2; c.seg(xa, ya, xb, ya, 1.6, AC); c.seg(xa, yb, xb, yb, 1.6, AC); c.seg(xa, ya, xa, yb, 1.6, AC); c.seg(xb, ya, xb, yb, 1.6, AC); }
}

// La roue : seize cases sur un cercle. Les notes sont les sommets ; plus elles sont réparties, plus la figure est régulière
function roue(c, E) {
  const R = 262, P = (s, r = R) => { const u = (s / 16) * TAU - PI2; return [r * cos(u), r * sin(u)]; }; c.cercle(R, 1.8, GF, 1, 0, 0, 120); c.cercle(R * 0.42, 1.3, GF, 0.8, 0, 0, 80);
  for (let s = 0; s < 16; s++) { const [x, y] = P(s); c.point(x, y, s % 4 ? 5 : 8, GR); }
  const V = E.sommets; if (V.length > 1) for (let k = 0; k < V.length; k++) { const a = P(V[k].x), b = P(V[(k + 1) % V.length].x); if (V.length > 2 || !k) c.seg(a[0], a[1], b[0], b[1], 4, AC, 0.9); }
  for (const q of V) { const [x, y] = P(q.x); let age = 9; if (E.pas >= 0) { age = E.pas - q.x; if (age < 0) age += 16; age = (age * E.beat) / 4; } c.seg(x * 0.42, y * 0.42, x, y, 1.6, GR, 0.9); c.point(x, y, (9 + 8 * q.v) * (1 + 0.35 * exp(-age / 0.09)), BL); if (age < 0.6) c.cercle(18 + 46 * vite(age / 0.45), 2.6, BL, 0.9 * exp(-age / 0.13), x, y, 36); if (q.pris) c.cercle(26, 3, AC, 1, x, y, 32); }
  if (E.survol >= 0) { const [x, y] = P(E.survol); c.cercle(26, 2.4, BL, 0.85, x, y, 32); }
  if (E.pas >= 0) { const [x, y] = P(E.pas, R + 26); c.seg(0, 0, x, y, 3, AC); c.point(x, y, 8, AC); } c.point(0, 0, 6, AC);
}

// l'onde qu'on entend, tracée à sa vraie vitesse, un balayage par temps. w x h en unités, centrée
function filOnde(c, E, W, A) {
  const n = Math.min(900, Math.round(W / 2)), k0 = Math.floor(E.b + 1e-6), f = E.b - k0; c.seg(-W / 2, 0, W / 2, 0, 1.6, GF); let m = ondes(E.H, 'sortie', k0 - 1, 1, n);
  for (let i = 1; i < m; i++) if (TX[i - 1] > f + 0.01) c.seg((TX[i - 1] - 0.5) * W, -A * TY[i - 1], (TX[i] - 0.5) * W, -A * TY[i], 1.6, GR, 0.9);
  m = ondes(E.H, 'sortie', k0, 1, n); for (let i = 1; i < m && TX[i] <= f; i++) c.seg((TX[i - 1] - 0.5) * W, -A * TY[i - 1], (TX[i] - 0.5) * W, -A * TY[i], 2.4, BL, 0.5 + 0.5 * exp(-(f - TX[i]) * 1.2)); c.point((f - 0.5) * W, -A * pointe(E.H, 'sortie', E.b), 6, BL);
}

// ---------------------------------------------------------------- l'écran : traits en lumière maximale, puis un halo doux (les mêmes calculs que les vidéos)
class Ecran {
  constructor(cv) {
    const g = (this.g = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })); this.cv = cv; if (!g) throw new Error('webgl2');
    const flot = g.getExtension('EXT_color_buffer_float'), demi = flot || g.getExtension('EXT_color_buffer_half_float'); this.format = flot ? g.R11F_G11F_B10F : demi ? g.RGBA16F : g.RGBA8;
    const prog = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const o = g.createShader(t); g.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); g.attachShader(p, o); } g.bindAttribLocation(p, 0, 'p'); g.bindAttribLocation(p, 1, 's'); g.bindAttribLocation(p, 2, 'w'); g.bindAttribLocation(p, 3, 'k'); g.linkProgram(p); return p; };
    this.pl = prog('in vec2 p; in vec4 s; in float w; in vec4 k; uniform vec2 res; out vec2 q; out vec4 c; flat out vec4 e; flat out float r; void main(){ vec2 d=s.zw-s.xy; float l=length(d); d=l>.001?d/l:vec2(1.,0.); vec2 n=vec2(-d.y,d.x); float g=w*.5+1.5; vec2 m=mix(s.xy-d*g,s.zw+d*g,p.x*.5+.5)+n*p.y*g; q=m; e=s; r=w*.5; c=k; gl_Position=vec4(m.x/res.x*2.-1.,1.-m.y/res.y*2.,0.,1.); }',
      'in vec2 q; in vec4 c; flat in vec4 e; flat in float r; out vec4 o; void main(){ vec2 a=q-e.xy,b=e.zw-e.xy; float h=clamp(dot(a,b)/max(dot(b,b),1e-6),0.,1.); float d=length(a-b*h); float k=clamp(r-d+.5,0.,1.)*min(1.,r*2.); o=vec4(c.rgb*c.a*k,1.); }');
    const plein = 'in vec2 p; out vec2 uv; void main(){ uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }'; // le halo se calcule en petit (un pixel sur seize), puis s'ajoute aux traits
    this.ph = prog(plein, 'in vec2 uv; out vec4 o; uniform sampler2D img; uniform vec2 res; vec3 fl(float l){ vec3 s=vec3(0.); vec2 e=exp2(l)/res; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=textureLod(img,uv+vec2(i,j)*e*1.15,l).rgb*exp(-float(i*i+j*j)*.55); return s/4.63; } void main(){ o=vec4(fl(2.)*.16+fl(3.6)*.16+fl(5.2)*.13,1.); }');
    this.pf = prog(plein, 'in vec2 uv; out vec4 o; uniform sampler2D img; uniform sampler2D halo; uniform vec2 res; uniform float pu; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } void main(){ vec3 c=textureLod(img,uv,0.).rgb; vec3 g=texture(halo,uv).rgb*(1.+pu); c=min(c+g*(1.-c),vec3(1.)); c+=(h(uv*res)-.5)*.006; o=vec4(c,1.); }');
    const lieu = (p, n) => g.getUniformLocation(p, n); this.ul = lieu(this.pl, 'res'); this.uh = lieu(this.ph, 'res'); this.uf = lieu(this.pf, 'res'); this.up = lieu(this.pf, 'pu'); g.useProgram(this.ph); g.uniform1i(lieu(this.ph, 'img'), 0); g.useProgram(this.pf); g.uniform1i(lieu(this.pf, 'img'), 0); g.uniform1i(lieu(this.pf, 'halo'), 1);
    const q = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, q); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW); this.bi = g.createBuffer(); this.place = 0;
    this.va = g.createVertexArray(); g.bindVertexArray(this.va); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.bindBuffer(g.ARRAY_BUFFER, this.bi); for (const [i, n, o] of [[1, 4, 0], [2, 1, 16], [3, 4, 20]]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, 36, o); g.vertexAttribDivisor(i, 1); }
    this.vq = g.createVertexArray(); g.bindVertexArray(this.vq); g.bindBuffer(g.ARRAY_BUFFER, q); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.bindVertexArray(null);
  }
  taille(W, H) {
    if (this.W === W && this.H === H) return; const g = this.g; this.W = this.cv.width = W; this.H = this.cv.height = H; this.w4 = Math.ceil(W / 4); this.h4 = Math.ceil(H / 4); for (const x of [this.tx, this.th]) if (x) { g.deleteTexture(x.t); g.deleteFramebuffer(x.f); }
    const image = (w, h, n) => { const t = g.createTexture(), f = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, n, this.format, w, h); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, n > 1 ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f }; };
    g.activeTexture(g.TEXTURE0); this.tx = image(W, H, Math.min(7, Math.floor(Math.log2(Math.max(W, H))) + 1)); this.th = image(this.w4, this.h4, 1);
  }
  montrer(c, pouls = 0) {
    const g = this.g, { W, H } = this; g.viewport(0, 0, W, H); g.bindFramebuffer(g.FRAMEBUFFER, this.tx.f); g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendEquation(g.MAX); g.blendFunc(g.ONE, g.ONE);
    g.useProgram(this.pl); g.uniform2f(this.ul, W, H); g.bindVertexArray(this.va); g.bindBuffer(g.ARRAY_BUFFER, this.bi); const v = c.d.subarray(0, c.n * 9); if (this.place < v.length) { this.place = Math.ceil(v.length * 1.4); g.bufferData(g.ARRAY_BUFFER, this.place * 4, g.DYNAMIC_DRAW); } g.bufferSubData(g.ARRAY_BUFFER, 0, v); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, c.n);
    g.disable(g.BLEND); g.bindVertexArray(this.vq); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.tx.t); g.generateMipmap(g.TEXTURE_2D);
    g.bindFramebuffer(g.FRAMEBUFFER, this.th.f); g.viewport(0, 0, this.w4, this.h4); g.useProgram(this.ph); g.uniform2f(this.uh, W, H); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, W, H); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, this.th.t); g.activeTexture(g.TEXTURE0); g.useProgram(this.pf); g.uniform2f(this.uf, W, H); g.uniform1f(this.up, pouls); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.bindVertexArray(null);
  }
}
