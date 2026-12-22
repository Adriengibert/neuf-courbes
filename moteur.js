/* Moteur du DAW : texte d'équation -> arbre -> son.
   La fabrique ne dépend de rien : la page, l'AudioWorklet (via toString) et les tests Node
   partagent exactement le même code. Aucune équation ne passe par eval. */
function creerMoteur() {
  'use strict';
  const BLOC = 128, TAU = 2 * Math.PI;

  // ---------------------------------------------------------------- vocabulaire
  // nom -> [arité min, arité max, nom affiché]
  const FONCTIONS = {
    sin: [1, 1], cos: [1, 1], tan: [1, 1], tanh: [1, 1], exp: [1, 1], ln: [1, 1], sqrt: [1, 1], abs: [1, 1],
    signe: [1, 1], floor: [1, 1], min: [2, 2], max: [2, 2], borne: [3, 3], mod: [2, 2],
    scie: [1, 1], carre: [1, 2], tri: [1, 1], bruit: [0, 0],
    lp: [3, 3], hp: [3, 3], bp: [3, 3], acid: [3, 3],
    delta: [1, 1], env: [2, 2], suite: [2, 33], echo: [3, 3], reverb: [2, 2],
  };
  const ALIAS = {
    racine: 'sqrt', saw: 'scie', square: 'carre', 'carré': 'carre', triangle: 'tri', noise: 'bruit', sign: 'signe', log: 'ln',
    clip: 'borne', 'écho': 'echo', 'réverb': 'reverb', sum: 'somme', integrale: 'integrale', 'intégrale': 'integrale', int: 'integrale', seq: 'suite',
  };
  const VARS_NOTE = ['t', 'f', 'phi', 'v', 'T', 'B', 'temps'];
  const VARS_EFFET = ['x', 't', 'f', 'phi', 'v', 'T', 'B', 'temps'];
  const GREC = { 'π': 'pi', 'φ': 'phi', 'ϕ': 'phi', 'τ': 'tau', 'Σ': 'somme', '∑': 'somme', '∫': 'integrale', '√': 'sqrt' };
  const OPS = { '×': '*', '·': '*', '⋅': '*', '*': '*', '÷': '/', '/': '/', '−': '-', '–': '-', '-': '-', '+': '+', '^': '^', '%': 'mod' };
  const PUISS = { '²': 2, '³': 3 };
  const SOUS = '₀₁₂₃₄₅₆₇₈₉';

  class ErreurEq extends Error { constructor(m, a, b) { super(m); this.a = a; this.b = b === undefined ? a + 1 : b; } }

  // ---------------------------------------------------------------- lecture du texte
  function decouper(src) {
    const J = []; let i = 0, prof = 0;
    const lettre = (c) => /[A-Za-zÀ-ÖØ-öø-ÿ_]/.test(c), suite = (c) => /[A-Za-zÀ-ÖØ-öø-ÿ_0-9₀-₉]/.test(c);
    while (i < src.length) {
      const c = src[i];
      if (c === '\n') { if (!prof) J.push({ k: 'nl', a: i, b: i + 1 }); i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (c === '#' || (c === '/' && src[i + 1] === '/')) { while (i < src.length && src[i] !== '\n') i++; continue; }
      const n = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i, i + 40));
      if (n) { J.push({ k: 'n', s: n[0], v: +n[0], a: i, b: i + n[0].length }); i += n[0].length; continue; }
      if (GREC[c]) {
        let j = i + 1, num = '';
        if (c === 'τ') while (j < src.length && /[0-9₀-₉]/.test(src[j])) { num += SOUS.includes(src[j]) ? SOUS.indexOf(src[j]) : src[j]; j++; }
        J.push({ k: 'i', v: GREC[c], piste: num ? +num : 0, a: i, b: j }); i = j; continue;
      }
      if (lettre(c)) {
        let j = i, s = '';
        while (j < src.length && suite(src[j])) { s += SOUS.includes(src[j]) ? SOUS.indexOf(src[j]) : src[j]; j++; }
        const m = /^tau(\d+)$/.exec(s);
        if (m) J.push({ k: 'i', v: 'tau', piste: +m[1], a: i, b: j });
        else J.push({ k: 'i', v: ALIAS[s] || ALIAS[s.toLowerCase()] || s, a: i, b: j });
        i = j; continue;
      }
      if (PUISS[c]) { J.push({ k: 'o', v: '^', a: i, b: i }, { k: 'n', s: '' + PUISS[c], v: PUISS[c], fixe: true, a: i, b: i + 1 }); i++; continue; }
      const d = src.slice(i, i + 2);
      if (d === '<=' || d === '>=') { J.push({ k: 'o', v: d[0], a: i, b: i + 2 }); i += 2; continue; }
      if (c === '≤' || c === '≥') { J.push({ k: 'o', v: c === '≤' ? '<' : '>', a: i, b: i + 1 }); i++; continue; }
      if (OPS[c]) { J.push({ k: 'o', v: OPS[c], a: i, b: i + 1 }); i++; continue; }
      if ('()[]⌊⌋,;=<>'.includes(c)) {
        if ('([⌊'.includes(c)) prof++; else if (')]⌋'.includes(c)) prof = Math.max(0, prof - 1);
        J.push({ k: 'o', v: c === '[' ? '(' : c === ']' ? ')' : c, a: i, b: i + 1 }); i++; continue;
      }
      throw new ErreurEq(`Le signe « ${c} » n'est pas reconnu`, i);
    }
    J.push({ k: 'fin', a: src.length, b: src.length });
    return J;
  }

  function proche(nom, liste) {
    let mieux = null, dm = 3;
    for (const l of liste) {
      const D = Array.from({ length: nom.length + 1 }, (_, i) => [i]);
      for (let j = 0; j <= l.length; j++) D[0][j] = j;
      for (let i = 1; i <= nom.length; i++) for (let j = 1; j <= l.length; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (nom[i - 1] === l[j - 1] ? 0 : 1));
      if (D[nom.length][l.length] < dm) { dm = D[nom.length][l.length]; mieux = l; }
    }
    return mieux;
  }

  /* analyser(texte, {effet}) -> { lignes:[{nom, ast}], params:[…], nums:[{v,a,b,s}], refs:[…], taus:[…], sig, stereo }
     Tout nom inconnu devient un réglage (une glissière), comme dans un traceur de courbes. */
  function analyser(src, opt) {
    const effet = !!(opt && opt.effet), J = decouper(src);
    const vars = new Set(effet ? VARS_EFFET : VARS_NOTE), defs = new Set(), locales = [];
    const nums = [], params = [], refs = new Set(), taus = new Set();
    let p = 0, stereo = false;
    const virgules = [true]; // la virgule est-elle décimale à cet endroit ?
    const est = (v) => J[p].k === 'o' && J[p].v === v;
    const attendre = (v, quoi) => { if (!est(v)) throw new ErreurEq(J[p].k === 'fin' || J[p].k === 'nl' ? `Il manque « ${v} »${quoi ? ' ' + quoi : ''}` : `« ${v} » attendu ici`, J[p].a, Math.max(J[p].b, J[p].a + 1)); return J[p++]; };

    function nombre() {
      const t = J[p++]; let v = t.v, b = t.b, s = t.s;
      if (virgules[virgules.length - 1] && J[p].k === 'o' && J[p].v === ',' && J[p].a === t.b && J[p + 1].k === 'n' && J[p + 1].a === J[p].b && /^\d+$/.test(J[p + 1].s) && /^\d+$/.test(t.s)) {
        s = t.s + '.' + J[p + 1].s; v = +s; b = J[p + 1].b; p += 2;
      }
      const n = { k: 'num', i: nums.length, a: t.a, b }; nums.push({ v, a: t.a, b, s, fixe: !!t.fixe }); return n;
    }
    function groupe(ferme) { virgules.push(true); const x = compar(); virgules.pop(); attendre(ferme, 'pour fermer'); return x; }

    function args(nom, min, max, ouv) {
      // un « ; » au même niveau, ou une seule entrée permise : la virgule reste décimale
      let prof = 0, pv = false;
      for (let q = p; J[q].k !== 'fin' && J[q].k !== 'nl'; q++) { if (J[q].k !== 'o') continue; if ('(⌊'.includes(J[q].v)) prof++; else if (')⌋'.includes(J[q].v)) { if (!prof--) break; } else if (J[q].v === ';' && !prof) pv = true; }
      virgules.push(pv || max === 1);
      const A = [];
      if (!est(')')) { A.push(compar()); while (est(',') || est(';')) { p++; A.push(compar()); } }
      virgules.pop();
      const f = attendre(')', `pour fermer ${nom}(`);
      if (A.length < min || A.length > max) throw new ErreurEq(min === max ? `${nom} attend ${min} valeur${min > 1 ? 's' : ''}, il y en a ${A.length}` : `${nom} attend entre ${min} et ${max} valeurs, il y en a ${A.length}`, ouv, f.b);
      return A;
    }

    function primaire() {
      const t = J[p];
      if (t.k === 'n') return nombre();
      if (est('(')) { p++; return { k: 'par_', x: groupe(')') }; }
      if (est('⌊')) { p++; return { k: 'app', n: 'floor', args: [groupe('⌋')] }; }
      if (t.k !== 'i') throw new ErreurEq(t.k === 'fin' || t.k === 'nl' ? 'La formule s’arrête trop tôt' : `Il manque une valeur avant « ${t.v} »`, t.a, Math.max(t.b, t.a + 1));
      p++;
      const nom = t.v, appel = est('(');
      if (nom === 'tau') {
        let n = t.piste || 1;
        if (!t.piste && appel && J[p + 1].k === 'n' && J[p + 2].k === 'o' && J[p + 2].v === ')') { n = J[p + 1].v; p += 3; }
        taus.add(n); return { k: 'tau', n, a: t.a, b: J[p - 1].b };
      }
      if (nom === 'piste') {
        if (!(appel && J[p + 1].k === 'n' && J[p + 2].k === 'o' && J[p + 2].v === ')')) throw new ErreurEq('Écris piste(2) pour le son de la piste 2', t.a, t.b);
        const n = J[p + 1].v; p += 3; refs.add(n); return { k: 'piste', n, a: t.a, b: J[p - 1].b };
      }
      if (nom === 'somme') {
        if (!appel) throw new ErreurEq('Écris Σ(k=1, N, …)', t.a, t.b);
        p++;
        if (J[p].k !== 'i') throw new ErreurEq('Σ commence par son compteur : Σ(k=1, N, …)', J[p].a, J[p].b);
        const ind = J[p++].v; if (vars.has(ind) || FONCTIONS[ind]) throw new ErreurEq(`« ${ind} » est déjà pris, choisis k, n ou j`, J[p - 1].a, J[p - 1].b);
        if (est('=') || est(',') || est(';')) p++; else throw new ErreurEq('Écris Σ(k=1, N, …)', J[p].a, J[p].b);
        virgules.push(false);
        const de = compar(); if (!(est(',') || est(';'))) throw new ErreurEq('Il manque la borne haute : Σ(k=1, N, …)', J[p].a, J[p].b || J[p].a + 1); p++;
        const a = compar(); if (!(est(',') || est(';'))) throw new ErreurEq('Il manque ce qu’on additionne : Σ(k=1, N, …)', J[p].a, J[p].b || J[p].a + 1); p++;
        virgules.pop(); virgules.push(true); locales.push(ind);
        const x = compar(); locales.pop(); virgules.pop();
        attendre(')', 'pour fermer Σ('); return { k: 'somme', ind, de, a, x };
      }
      if (nom === 'integrale') {
        if (!appel) throw new ErreurEq('Écris ∫(…) avec des parenthèses', t.a, t.b);
        p++; return { k: 'int', x: groupe(')') };
      }
      if (locales.includes(nom)) return { k: 'loc', n: nom };
      if (defs.has(nom)) { if (appel && J[p + 1].k === 'i' && J[p + 1].v === 't' && J[p + 2].v === ')') p += 3; return { k: 'def', n: nom }; }
      if (FONCTIONS[nom]) {
        const [mn, mx] = FONCTIONS[nom];
        if (nom === 'reverb') stereo = true;
        if (!appel) { if (mx === 0) return { k: 'app', n: nom, args: [] }; throw new ErreurEq(`${nom} attend des parenthèses : ${nom}(…)`, t.a, t.b); }
        p++; return { k: 'app', n: nom, args: args(nom, mn, mx, t.a) };
      }
      if (nom === 'pi') return { k: 'cst', n: 'pi' };
      if (nom === 'e') return { k: 'cst', n: 'e' };
      if (vars.has(nom)) return { k: 'var', n: nom };
      if (nom === 'x' && !effet) throw new ErreurEq('x n’existe pas encore ici. La première ligne part de φ, f ou t, comme x = scie(φ)', t.a, t.b);
      if (appel && nom.length > 2) { const s = proche(nom, Object.keys(FONCTIONS).concat(['somme', 'integrale', 'piste'])); throw new ErreurEq(`La fonction « ${nom} » n'existe pas${s ? `, tu voulais dire ${s} ?` : ''}`, t.a, t.b); }
      // « kt », « ft » : des lettres connues collées se multiplient
      if (nom.length > 1 && [...nom].every((c) => vars.has(c) || locales.includes(c) || c === 'e')) {
        const L = [...nom].map((c) => (locales.includes(c) ? { k: 'loc', n: c } : c === 'e' ? { k: 'cst', n: 'e' } : { k: 'var', n: c }));
        return L.reduce((g, d) => ({ k: 'bin', o: '*', g, d }));
      }
      if (!params.includes(nom)) params.push(nom);
      return { k: 'par', n: nom };
    }
    function puissance() { const g = primaire(); if (est('^')) { p++; return { k: 'bin', o: '^', g, d: unaire() }; } return g; }
    function unaire() { if (est('-')) { p++; return { k: 'neg', x: unaire() }; } if (est('+')) { p++; return unaire(); } return puissance(); }
    function produit() {
      let g = unaire();
      for (;;) {
        const t = J[p];
        if (est('*') || est('/') || est('mod')) { p++; g = { k: 'bin', o: t.v, g, d: unaire() }; }
        else if (t.k === 'i' && t.v === 'mod' && !(J[p + 1].k === 'o' && J[p + 1].v === '(')) { p++; g = { k: 'bin', o: 'mod', g, d: unaire() }; }
        else if (t.k === 'n' || t.k === 'i' || est('(') || est('⌊')) g = { k: 'bin', o: '*', g, d: puissance() };
        else return g;
      }
    }
    function addition() { let g = produit(); while (est('+') || est('-')) { const o = J[p++].v; g = { k: 'bin', o, g, d: produit() }; } return g; }
    function compar() { let g = addition(); while (est('<') || est('>')) { const o = J[p++].v; g = { k: 'bin', o, g, d: addition() }; } return g; }

    const lignes = [];
    while (J[p].k !== 'fin') {
      if (J[p].k === 'nl') { p++; continue; }
      let nom = null;
      if (J[p].k === 'i') {
        let q = p + 1;
        if (J[q].v === '(' && J[q + 1].k === 'i' && J[q + 2].v === ')') q += 3;
        if (J[q].k === 'o' && J[q].v === '=') {
          nom = J[p].v;
          if ((vars.has(nom) && nom !== 'x') || FONCTIONS[nom] || nom === 'pi' || nom === 'e' || nom === 'tau' || nom === 'piste') throw new ErreurEq(`« ${nom} » est réservé, prends un autre nom`, J[p].a, J[p].b);
          p = q + 1;
        }
      }
      const ast = compar();
      if (J[p].k !== 'nl' && J[p].k !== 'fin') throw new ErreurEq(est(')') ? 'Une parenthèse se ferme sans s’être ouverte' : est(',') ? 'Virgule inattendue : écris 0,06 sans espace, ou un point' : `« ${J[p].v} » n'a pas sa place ici`, J[p].a, J[p].b);
      lignes.push({ nom, ast }); if (nom) { defs.add(nom); const i = params.indexOf(nom); if (i >= 0) throw new ErreurEq(`« ${nom} » est utilisé avant d'être défini`, 0, 1); }
    }
    if (!lignes.length) throw new ErreurEq('Écris une formule', 0, 0);
    return { lignes, params, nums, refs: [...refs], taus: [...taus], stereo, sig: JSON.stringify(lignes, (k, v) => (k === 'a' && typeof v === 'number') || k === 'b' ? undefined : v) };
  }

  // ---------------------------------------------------------------- réglages lissés
  class Case {
    constructor(v) { this.cible = v; this.val = v; this.b = new Float64Array(BLOC).fill(v); this.stable = true; }
    viser(v) { if (v !== this.cible) { this.cible = v; this.stable = false; } }
    avancer(n, c) {
      if (this.stable) return;
      const b = this.b; let x = this.val; const k = this.cible;
      for (let i = 0; i < n; i++) { x += (k - x) * c; b[i] = x; }
      this.val = x;
      if (Math.abs(k - x) <= 1e-5 * Math.max(1e-3, Math.abs(k))) { this.val = k; b.fill(k); this.stable = true; }
    }
  }

  // ---------------------------------------------------------------- arbre -> son, par blocs
  /* ctx : { sr, vars:{nom:Float64Array}, nums:[Case], par:Map(nom->Case), piste:(n)=>buf, tau:(n)=>buf, graine, canal } */
  function compiler(prog, ctx) {
    const sr = ctx.sr, raz = [], defs = {}, env = { it: 0, budget: 0 }, pile = [];
    let graine = (ctx.graine || 1) * 7919 + 17;
    // un état par tour de boucle : un filtre dans un Σ a autant de mémoires que de termes
    function etat(init, vider) {
      const s0 = init(), M = new Map();
      raz.push(() => { if (vider) vider(s0); else Object.assign(s0, init()); M.clear(); });
      return () => { if (!env.it) return s0; let s = M.get(env.it); if (!s) { s = init(); M.set(env.it, s); } return s; };
    }
    const un = (X, f) => { const o = new Float64Array(BLOC); return { b: o, r(n) { X.r(n); const a = X.b; for (let i = 0; i < n; i++) o[i] = f(a[i]); } }; };
    const deux = (X, Y, f) => { const o = new Float64Array(BLOC); return { b: o, r(n) { X.r(n); Y.r(n); const a = X.b, c = Y.b; for (let i = 0; i < n; i++) o[i] = f(a[i], c[i]); } }; };
    const rien = () => {};
    const frac = (x) => x - Math.floor(x);
    const blep = (q, d) => { if (q < d) { const u = q / d; return u + u - u * u - 1; } if (q > 1 - d) { const u = (q - 1) / d; return u * u + u + u + 1; } return 0; };

    function svf(X, F, Q, mode) {
      const o = new Float64Array(BLOC), st = etat(() => ({ a: 0, b: 0 }));
      return { b: o, r(n) {
        X.r(n); F.r(n); Q.r(n); const x = X.b, fc = F.b, q = Q.b, s = st(); let { a, b } = s, fp = -1, g = 0;
        for (let i = 0; i < n; i++) {
          const fi = fc[i] < 10 ? 10 : fc[i] > sr * 0.45 ? sr * 0.45 : fc[i] || 10;
          if (fi !== fp) { g = Math.tan(Math.PI * fi / sr); fp = fi; }
          const k = 1 / (q[i] < 0.3 ? 0.3 : q[i] > 60 ? 60 : q[i] || 0.7), a1 = 1 / (1 + g * (g + k)), v3 = (x[i] || 0) - b, v1 = a1 * a + g * a1 * v3, v2 = b + g * v1;
          a = 2 * v1 - a; b = 2 * v2 - b;
          o[i] = mode === 'lp' ? v2 : mode === 'bp' ? v1 * k : x[i] - k * v1 - v2;
        }
        s.a = Math.abs(a) < 1e-18 || !isFinite(a) ? 0 : a; s.b = Math.abs(b) < 1e-18 || !isFinite(b) ? 0 : b;
      } };
    }
    // échelle à 4 pôles rebouclée avec saturation : la résonance d'une basse acid
    function echelle(X, F, R) {
      const o = new Float64Array(BLOC), st = etat(() => ({ a: 0, b: 0, c: 0, d: 0 }));
      return { b: o, r(n) {
        X.r(n); F.r(n); R.r(n); const x = X.b, fc = F.b, rr = R.b, s = st(); let { a, b, c, d } = s, fp = -1, g = 0, G = 0;
        for (let i = 0; i < n; i++) {
          const fi = fc[i] < 15 ? 15 : fc[i] > sr * 0.42 ? sr * 0.42 : fc[i] || 15;
          if (fi !== fp) { g = Math.tan(Math.PI * fi / sr); G = g / (1 + g); fp = fi; }
          const k = 4.1 * (rr[i] < 0 ? 0 : rr[i] > 1 ? 1 : rr[i] || 0), m = 1 / (1 + g);
          const S = m * (G * G * G * a + G * G * b + G * c + d);
          const u = Math.tanh(((x[i] || 0) * 0.3 * (1 + 0.3 * k) - k * S) / (1 + k * G * G * G * G));
          let v = (u - a) * G, y = v + a; a = y + v; v = (y - b) * G; y = v + b; b = y + v; v = (y - c) * G; y = v + c; c = y + v; v = (y - d) * G; y = v + d; d = y + v;
          o[i] = y * 3.3;
        }
        if (!isFinite(a + b + c + d)) a = b = c = d = 0;
        s.a = a; s.b = b; s.c = c; s.d = d;
      } };
    }

    const APP = {
      sin: (A) => un(A[0], Math.sin), cos: (A) => un(A[0], Math.cos), tan: (A) => un(A[0], Math.tan), tanh: (A) => un(A[0], Math.tanh), exp: (A) => un(A[0], Math.exp),
      ln: (A) => un(A[0], (x) => Math.log(Math.abs(x) + 1e-30)), sqrt: (A) => un(A[0], (x) => (x > 0 ? Math.sqrt(x) : 0)), abs: (A) => un(A[0], Math.abs),
      signe: (A) => un(A[0], Math.sign), floor: (A) => un(A[0], Math.floor), min: (A) => deux(A[0], A[1], Math.min), max: (A) => deux(A[0], A[1], Math.max),
      borne: (A) => deux(deux(A[0], A[1], Math.max), A[2], Math.min), mod: (A) => deux(A[0], A[1], (x, y) => (y ? x - y * Math.floor(x / y) : 0)),
      tri: (A) => un(A[0], (x) => 1 - 4 * Math.abs(frac(x / TAU + 0.25) - 0.5)),
      scie(A) {
        const X = A[0], o = new Float64Array(BLOC), st = etat(() => ({ p: NaN }));
        return { b: o, r(n) { X.r(n); const x = X.b, s = st(); let p = s.p; for (let i = 0; i < n; i++) { const c = x[i] / TAU; let d = Math.abs(c - p); if (!(d < 0.4)) d = 0; p = c; const q = frac(c); o[i] = 2 * q - 1 - (d ? blep(q, d) : 0); } s.p = p; } };
      },
      carre(A) {
        const X = A[0], L = A[1], o = new Float64Array(BLOC), st = etat(() => ({ p: NaN }));
        return { b: o, r(n) { X.r(n); if (L) L.r(n); const x = X.b, s = st(); let p = s.p; for (let i = 0; i < n; i++) { const c = x[i] / TAU, l = L ? Math.min(0.98, Math.max(0.02, L.b[i])) : 0.5; let d = Math.abs(c - p); if (!(d < 0.4)) d = 0; p = c; const q = frac(c); o[i] = (q < l ? 1 : -1) + (d ? blep(q, d) - blep(frac(q - l), d) : 0); } s.p = p; } };
      },
      bruit() {
        const o = new Float64Array(BLOC), g = (graine = (graine * 48271) % 2147483647), st = etat(() => ({ z: (g ^ (env.it * 2654435761)) | 1 }));
        return { b: o, r(n) { const s = st(); let z = s.z; for (let i = 0; i < n; i++) { z ^= z << 13; z ^= z >>> 17; z ^= z << 5; o[i] = z / 2147483648; } s.z = z; } };
      },
      lp: (A) => svf(A[0], A[1], A[2], 'lp'), hp: (A) => svf(A[0], A[1], A[2], 'hp'), bp: (A) => svf(A[0], A[1], A[2], 'bp'), acid: (A) => echelle(A[0], A[1], A[2]),
      delta(A) { const X = A[0], o = new Float64Array(BLOC), st = etat(() => ({ p: 0 })); return { b: o, r(n) { X.r(n); const x = X.b, s = st(); let p = s.p; for (let i = 0; i < n; i++) { const v = x[i]; o[i] = v - p; p = v; } s.p = p; } }; }, // x(i) - x(i-1)
      env(A) {
        const o = new Float64Array(BLOC), [M, D] = A, t = ctx.vars.t;
        return { b: o, r(n) { M.r(n); D.r(n); for (let i = 0; i < n; i++) { const m = Math.max(1e-5, M.b[i]), d = Math.max(1e-5, D.b[i]); o[i] = t[i] < m ? t[i] / m : Math.exp(-(t[i] - m) / d); } } };
      },
      suite(A) {
        const o = new Float64Array(BLOC), X = A[0], V = A.slice(1);
        return { b: o, r(n) { X.r(n); for (const v of V) v.r(n); const L = V.length; for (let i = 0; i < n; i++) { const j = Math.floor(X.b[i]) || 0; o[i] = V[((j % L) + L) % L].b[i]; } } };
      },
      echo(A) {
        const [X, D, R] = A, N = Math.ceil(sr * 2.5), o = new Float64Array(BLOC), st = etat(() => ({ m: new Float32Array(N), w: 0 }), (s) => { s.m.fill(0); s.w = 0; });
        return { b: o, r(n) { X.r(n); D.r(n); R.r(n); const s = st(), m = s.m; let w = s.w; for (let i = 0; i < n; i++) { let d = D.b[i] * sr; d = d < 1 ? 1 : d > N - 2 ? N - 2 : d || 1; let q = w - d; if (q < 0) q += N; const j = Math.floor(q), u = q - j, y = m[j] * (1 - u) + m[(j + 1) % N] * u; const r = Math.min(0.96, Math.max(-0.96, R.b[i] || 0)); m[w] = (X.b[i] || 0) + y * r; o[i] = y; if (++w === N) w = 0; } s.w = w; } };
      },
      reverb(A) {
        const [X, D] = A, dec = ctx.canal ? 23 : 0, k = sr / 44100, o = new Float64Array(BLOC);
        const P = [1557, 1617, 1491, 1422, 1277, 1356], PT = [225, 556, 441];
        const init = () => ({ c: P.map((l) => ({ m: new Float32Array(Math.round((l + dec) * k)), i: 0, f: 0 })), a: PT.map((l) => ({ m: new Float32Array(Math.round((l + dec) * k)), i: 0 })) });
        const st = etat(init, (s) => { for (const c of s.c) { c.m.fill(0); c.i = 0; c.f = 0; } for (const c of s.a) { c.m.fill(0); c.i = 0; } });
        return { b: o, r(n) {
          X.r(n); D.r(n); const s = st(), rt = Math.max(0.05, Math.min(30, D.b[0] || 1)); o.fill(0, 0, n);
          for (const c of s.c) { const m = c.m, L = m.length, g = Math.pow(10, (-3 * L) / sr / rt); let { i: j, f } = c; for (let i = 0; i < n; i++) { const y = m[j]; f = y * 0.72 + f * 0.28; m[j] = (X.b[i] || 0) * 0.25 + f * g; if (++j === L) j = 0; o[i] += y; } c.i = j; c.f = f; }
          for (const c of s.a) { const m = c.m, L = m.length; let j = c.i; for (let i = 0; i < n; i++) { const y = m[j], x = o[i]; m[j] = x + y * 0.5; o[i] = y - x * 0.5; if (++j === L) j = 0; } c.i = j; }
        } };
      },
    };

    function noeud(a) {
      switch (a.k) {
        case 'num': return { b: ctx.nums[a.i].b, r: rien };
        case 'cst': return { b: new Float64Array(BLOC).fill(a.n === 'pi' ? Math.PI : Math.E), r: rien };
        case 'var': return { b: ctx.vars[a.n], r: rien };
        case 'par': return { b: ctx.par(a.n).b, r: rien };
        case 'def': return { b: defs[a.n].b, r: rien };
        case 'loc': for (let i = pile.length - 1; i >= 0; i--) if (pile[i].n === a.n) return { b: pile[i].b, r: rien }; throw new Error('indice');
        case 'tau': return { b: ctx.tau(a.n), r: rien };
        case 'piste': return { b: ctx.piste(a.n), r: rien };
        case 'par_': return noeud(a.x);
        case 'neg': return un(noeud(a.x), (x) => -x);
        case 'app': return APP[a.n](a.args.map(noeud));
        case 'int': {
          const X = noeud(a.x), o = new Float64Array(BLOC), st = etat(() => ({ v: 0, p: NaN })), dt = 1 / sr;
          return { b: o, r(n) { X.r(n); const x = X.b, s = st(); let { v, p } = s; for (let i = 0; i < n; i++) { const y = x[i] || 0; if (p === p) v += (p + y) * 0.5 * dt; p = y; o[i] = v; } s.v = isFinite(v) ? v : 0; s.p = isFinite(p) ? p : 0; } };
        }
        case 'somme': {
          const D = noeud(a.de), H = noeud(a.a), ib = new Float64Array(BLOC), o = new Float64Array(BLOC);
          pile.push({ n: a.ind, b: ib }); const X = noeud(a.x); pile.pop();
          return { b: o, r(n) {
            D.r(n); H.r(n); o.fill(0, 0, n); const h = H.b; let hm = -Infinity; for (let i = 0; i < n; i++) if (h[i] > hm) hm = h[i];
            const bas = Math.round(D.b[0]) || 0, haut = Math.min(Math.ceil(hm - 1e-9), bas + 127), it = env.it;
            for (let k = bas; k <= haut && env.budget > 0; k++) {
              env.budget--; env.it = it * 131 + (k - bas) + 1; ib.fill(k, 0, n); X.r(n); const x = X.b;
              // une borne non entière fait entrer le dernier terme en fondu : pas de saut quand on tire dessus
              for (let i = 0; i < n; i++) { const w = h[i] - k + 1; if (w > 0) o[i] += w >= 1 ? x[i] : x[i] * w; }
            }
            env.it = it;
          } };
        }
        case 'bin': {
          const G = noeud(a.g), D = noeud(a.d), o = new Float64Array(BLOC);
          const r = {
            '+': (n) => { const g = G.b, d = D.b; for (let i = 0; i < n; i++) o[i] = g[i] + d[i]; }, '-': (n) => { const g = G.b, d = D.b; for (let i = 0; i < n; i++) o[i] = g[i] - d[i]; },
            '*': (n) => { const g = G.b, d = D.b; for (let i = 0; i < n; i++) o[i] = g[i] * d[i]; }, '/': (n) => { const g = G.b, d = D.b; for (let i = 0; i < n; i++) o[i] = d[i] ? g[i] / d[i] : 0; },
            '^': (n) => { const g = G.b, d = D.b; for (let i = 0; i < n; i++) o[i] = Math.pow(g[i], d[i]); },
            mod: (n) => { const g = G.b, d = D.b; for (let i = 0; i < n; i++) o[i] = d[i] ? g[i] - d[i] * Math.floor(g[i] / d[i]) : 0; },
            '<': (n) => { const g = G.b, d = D.b; for (let i = 0; i < n; i++) o[i] = g[i] < d[i] ? 1 : 0; }, '>': (n) => { const g = G.b, d = D.b; for (let i = 0; i < n; i++) o[i] = g[i] > d[i] ? 1 : 0; },
          }[a.o];
          return { b: o, r(n) { G.r(n); D.r(n); r(n); } };
        }
      }
      throw new Error('noeud ' + a.k);
    }
    const L = prog.lignes.map((l) => { const N = noeud(l.ast); if (l.nom) defs[l.nom] = N; return N; });
    const S = L[L.length - 1];
    return { b: S.b, r(n) { env.budget = 700; env.it = 0; for (const N of L) N.r(n); }, raz() { for (const f of raz) f(); } };
  }

  // ---------------------------------------------------------------- une piste
  const ZERO = new Float64Array(BLOC), LOIN = new Float64Array(BLOC).fill(60);
  class Piste {
    constructor(M, i) {
      this.M = M; this.i = i; this.voix = []; this.libres = []; this.ver = 0; this.par = new Map(); this.nN = []; this.nE = []; this.depuis = 60;
      this.tau = new Float64Array(BLOC).fill(60); this.mono = new Float64Array(BLOC); this.d = null; this.fx = null; this.pic = 0;
      this.G = new Float64Array(BLOC); this.R = new Float64Array(BLOC); this.gain = new Case(0); this.pan = new Case(0);
      const z = () => new Float64Array(BLOC); this.vx = { x: z(), t: M.vT, f: z(), phi: z(), v: z(), T: M.vT, B: M.vB, temps: M.vTemps }; this.lf = Math.log2(110); this.lfC = this.lf; this.vel = 0.8; this.phase = 0;
    }
    reglage(n) { let c = this.par.get(n); if (!c) { c = new Case(this.d && n in this.d.params ? +this.d.params[n] : 0.5); this.par.set(n, c); } return c; }
    ctx(vars, nums, g, canal) { return { sr: this.M.sr, vars, nums, par: (n) => this.reglage(n), tau: (n) => this.M.tauDe(n), piste: (n) => this.M.sonDe(n, this.i), graine: g, canal }; }
    definir(d) {
      const av = this.d; this.d = d;
      for (const k in d.params) { const c = this.par.get(k); if (c) c.viser(+d.params[k]); else this.par.set(k, new Case(+d.params[k])); }
      if (d.note && (!av || !av.note || av.note.sig !== d.note.sig)) {
        this.nN = d.note.nums.map((x) => new Case(x.v)); this.ver++; this.libres = [];
        for (const v of this.voix) if (!v.mort) { v.vieux = v.inst; v.xf = 0; v.ver = this.ver; v.inst = compiler(d.note, this.ctx(v.vars, this.nN, v.id)); }
      } else if (d.note) d.note.nums.forEach((x, i) => this.nN[i].viser(x.v));
      if (d.effet && (!av || !av.effet || av.effet.sig !== d.effet.sig)) {
        this.nE = d.effet.nums.map((x) => new Case(x.v)); const a = this.fx;
        this.fx = { G: compiler(d.effet, this.ctx(this.vx, this.nE, 3, 0)), R: d.effet.stereo ? compiler(d.effet, this.ctx(this.vx, this.nE, 5, 1)) : null, vieux: a, xf: 0 }; if (a) a.vieux = null;
      } else if (d.effet) d.effet.nums.forEach((x, i) => this.nE[i].viser(x.v));
      this.gain.viser(d.muet || (this.M.solo && !d.solo) ? 0 : d.vol); this.pan.viser(d.pan || 0);
    }
    attaque(n, vel, duree, glisse) {
      const d = this.d; if (!d || !d.note) return;
      const actives = this.voix.filter((v) => !v.mort && !v.coupe), l = Math.log2(440) + (n - 69) / 12;
      this.lfC = l; this.vel = vel;
      const der = actives[actives.length - 1];
      if (glisse && d.mono && der) { der.lfC = l; der.midi = n; der.vel = vel; der.off = duree; der.lache = false; der.g = 1; return; }
      this.depuis = 0;
      if (d.mono) for (const v of actives) v.coupe = true;
      else if (actives.length >= 8) actives[0].coupe = true;
      let v = this.libres.pop();
      if (!v) {
        const z = () => new Float64Array(BLOC); v = { vars: { t: z(), f: z(), phi: z(), v: z(), T: this.M.vT, B: this.M.vB, temps: this.M.vTemps }, id: ++this.M.compteur };
        v.inst = compiler(d.note, this.ctx(v.vars, this.nN, v.id)); v.ver = this.ver;
      } else v.inst.raz();
      Object.assign(v, { age: 0, lf: l, lfC: l, vel, velL: vel, phase: 0, midi: n, off: duree, lache: false, g: 1, coupe: false, mort: false, fin: 1, calme: 0, vieux: null, xf: 1 });
      if (!actives.length) this.lf = l;
      this.voix.push(v);
    }
    relache(n) { for (const v of this.voix) if (!v.mort && !v.lache && (n === undefined || v.midi === n) && !this.d.percu) v.off = 0; }
    couper() { for (const v of this.voix) v.coupe = true; }
    rendre(n) {
      const M = this.M, sr = M.sr, dt = 1 / sr, d = this.d, x = this.vx.x, c = M.lisse;
      for (let i = 0; i < n; i++) this.tau[i] = this.depuis + i * dt; this.depuis += n * dt;
      for (const p of this.par.values()) p.avancer(n, c); for (const p of this.nN) p.avancer(n, c); for (const p of this.nE) p.avancer(n, c);
      this.gain.avancer(n, c); this.pan.avancer(n, c);
      x.fill(0, 0, n);
      const cg = d.glisse > 0.0005 ? 1 - Math.exp(-dt / d.glisse) : 1, pente = dt / Math.max(0.002, d.fin || 0.02), coupe = dt / 0.003;
      for (const v of this.voix) {
        const { t, f, phi, v: vb } = v.vars; let { lf, phase, velL } = v, ph = TAU * dt;
        if (Math.abs(lf - v.lfC) < 1e-6) { lf = v.lfC; const h = Math.pow(2, lf); f.fill(h, 0, n); for (let i = 0; i < n; i++) { phi[i] = phase; phase += ph * h; } }
        else for (let i = 0; i < n; i++) { lf += (v.lfC - lf) * cg; const h = Math.pow(2, lf); f[i] = h; phi[i] = phase; phase += ph * h; }
        for (let i = 0; i < n; i++) { t[i] = (v.age + i) * dt; velL += (v.vel - velL) * 0.01; vb[i] = velL; }
        v.lf = lf; v.phase = phase; v.velL = velL;
        v.inst.r(n); const y = v.inst.b; let w = null; if (v.vieux) { v.vieux.r(n); w = v.vieux.b; }
        let { g, off, fin, xf } = v, pic = 0;
        for (let i = 0; i < n; i++) {
          let s = y[i]; if (w) { xf = Math.min(1, xf + dt / 0.012); s = s * xf + w[i] * (1 - xf); }
          if (!(s > -8 && s < 8)) s = s > 0 ? 8 : s < 0 ? -8 : 0;
          if (!d.percu) { if (off > 0) off--; else { v.lache = true; g = Math.max(0, g - pente); } }
          if (v.coupe) fin = Math.max(0, fin - coupe);
          const m = v.age + i < 16 ? (v.age + i) / 16 : 1; s *= g * g * fin * m; x[i] += s; const q = s < 0 ? -s : s; if (q > pic) pic = q;
        }
        v.g = g; v.off = off; v.fin = fin; v.xf = xf; if (xf >= 1) v.vieux = null; v.age += n;
        v.calme = pic < 2e-5 ? v.calme + n : 0;
        if (!g || !fin || (v.age > 0.08 * sr && v.calme > 0.12 * sr && (d.percu || v.lache)) || (d.percu && v.age > 12 * sr)) v.mort = true;
      }
      if (this.voix.some((v) => v.mort)) { for (const v of this.voix) if (v.mort && v.ver === this.ver && this.libres.length < 10) this.libres.push(v); this.voix = this.voix.filter((v) => !v.mort); }
      // l'effet : une formule sur toute la piste, x = la somme des notes
      let g = x, r = x; const F = this.fx;
      if (F) {
        const { f, phi, v: vb } = this.vx; for (let i = 0; i < n; i++) { this.lf += (this.lfC - this.lf) * cg; const h = Math.pow(2, this.lf); f[i] = h; phi[i] = this.phase; this.phase += TAU * dt * h; vb[i] = this.vel; }
        F.G.r(n); g = F.G.b; if (F.R) { F.R.r(n); r = F.R.b; } else r = g;
        if (F.vieux) { const V = F.vieux; V.G.r(n); let vg = V.G.b, vr = vg; if (V.R) { V.R.r(n); vr = V.R.b; } let xf = F.xf; const mg = this.G, mr = this.R; for (let i = 0; i < n; i++) { xf = Math.min(1, xf + dt / 0.012); mg[i] = g[i] * xf + vg[i] * (1 - xf); mr[i] = r[i] * xf + vr[i] * (1 - xf); } F.xf = xf; g = mg; r = mr; if (xf >= 1) F.vieux = null; }
      }
      const G = this.G, R = this.R, m = this.mono, gn = this.gain.b, pn = this.pan.b; let pic = this.pic;
      for (let i = 0; i < n; i++) {
        let a = g[i], b = r[i]; if (!(a > -8 && a < 8)) a = a > 0 ? 8 : a < 0 ? -8 : 0; if (!(b > -8 && b < 8)) b = b > 0 ? 8 : b < 0 ? -8 : 0;
        m[i] = (a + b) * 0.5; const p = pn[i]; G[i] = a * gn[i] * (p > 0 ? 1 - p : 1); R[i] = b * gn[i] * (p < 0 ? 1 + p : 1);
        const q = Math.abs(G[i]) > Math.abs(R[i]) ? Math.abs(G[i]) : Math.abs(R[i]); if (q > pic) pic = q;
      }
      this.pic = pic;
    }
  }

  // ---------------------------------------------------------------- le studio : pistes, séquenceur, sortie
  class Moteur {
    constructor(sr) {
      this.sr = sr; this.compteur = 0; this.lisse = 1 - Math.exp(-1 / (0.008 * sr)); this.solo = false;
      this.vT = new Float64Array(BLOC); this.vB = new Float64Array(BLOC); this.vTemps = new Float64Array(BLOC); this.T = 0; this.B = 0;
      this.P = []; this.ordre = []; this.motifs = []; this.morceau = []; this.mode = 'motif'; this.courant = 0; this.suivant = -1;
      this.bpm = 140; this.swing = 0; this.joue = false; this.pos = 0; this.reste = 0; this.boucleDe = 0; this.vol = new Case(0.8);
      this.maitre = new Piste(this, -1); this.dc = [0, 0, 0, 0]; this.picM = 0; this.ecoute = -1; this.avant = new Float32Array(16384); this.apres = new Float32Array(16384); this.anneau = new Float32Array(16384); this.ia = 0; this.suivi = { pas: -1, mesure: 0 };
    }
    tauDe(n) { const p = this.P[n - 1]; return p ? p.tau : LOIN; }
    sonDe(n, qui) { const p = this.P[n - 1]; return p && n - 1 !== qui && !(p.deps && p.deps.has(qui)) ? p.mono : ZERO; }
    regler(o) { for (const k of ['bpm', 'swing', 'mode', 'boucleDe']) if (k in o) this[k] = o[k]; if ('vol' in o) this.vol.viser(o.vol); if ('ecoute' in o) this.ecoute = o.ecoute; if ('courant' in o) { if (this.joue && this.mode === 'motif' && o.enMesure) this.suivant = o.courant; else { this.courant = o.courant; this.suivant = -1; } } }
    pistes(L) {
      while (this.P.length > L.length) this.P.pop();
      while (this.P.length < L.length) this.P.push(new Piste(this, this.P.length));
      const refs = L.map((d) => new Set([...(d.note ? d.note.refs : []), ...(d.effet ? d.effet.refs : [])].map((n) => n - 1).filter((n) => n >= 0 && n < L.length)));
      const deps = refs.map((_, i) => { const s = new Set(), f = [...refs[i]]; while (f.length) { const j = f.pop(); if (!s.has(j)) { s.add(j); f.push(...refs[j]); } } return s; });
      this.P.forEach((p, i) => (p.deps = deps[i]));
      this.solo = L.some((d) => d.solo); L.forEach((d, i) => this.P[i].definir(d));
      this.ordre = L.map((_, i) => i).sort((a, b) => (deps[a].has(b) ? 1 : 0) - (deps[b].has(a) ? 1 : 0) || deps[a].size - deps[b].size || a - b);
    }
    piste(i, d) { const L = this.P.map((p) => p.d); L[i] = d; this.pistes(L); }
    sortie(d) { this.maitre.definir({ note: null, effet: d.effet, params: d.params, vol: 1, pan: 0, fin: 0.02 }); }
    sequence(motifs, morceau) {
      this.motifs = motifs.map((m) => { const pas = Array.from({ length: m.mes * 16 }, () => []); m.notes.forEach((L, i) => L.forEach((x) => { if (pas[x.s]) pas[x.s].push([i, x]); })); for (const p of pas) p.sort((a, b) => (a[1].g ? 1 : 0) - (b[1].g ? 1 : 0)); return { mes: m.mes, pas }; });
      this.morceau = morceau || []; this.longueur = Math.max(0, ...this.morceau.map((l) => l.lastIndexOf(1) + 1));
      if (this.courant >= this.motifs.length) this.courant = 0;
    }
    jouer(mesure) { this.joue = true; this.pos = (mesure || 0) * 16; this.reste = 0; this.T = 0; this.B = (mesure || 0) * 4; this.boucles = 0; for (const p of this.P) p.relache(); }
    arreter() { this.joue = false; for (const p of this.P) p.couper(); this.suivi = { pas: -1, mesure: 0 }; }
    noteOn(i, n, v) { const p = this.P[i]; if (p) p.attaque(n, v === undefined ? 0.8 : v, Infinity, false); }
    noteOff(i, n) { const p = this.P[i]; if (p) p.relache(n); }
    dureePas() { return (60 / this.bpm / 4) * this.sr; }
    evenement() {
      let s = this.pos; const D = this.dureePas();
      const lancer = (m, pas) => { const L = m.pas[pas]; if (L) for (const [i, x] of L) if (this.P[i]) this.P[i].attaque(x.n, x.v === undefined ? 0.8 : x.v, Math.max(0.1, x.l - (x.l > 1 ? 0.12 : 0.18)) * D, !!x.g); };
      // une note suivie d'une glissée tient jusqu'à elle
      if (this.mode === 'morceau' && this.longueur) {
        if (s >= this.longueur * 16) { s = this.pos = Math.min(this.boucleDe, this.longueur - 1) * 16; this.boucles++; }
        const b = Math.floor(s / 16); this.morceau.forEach((l, i) => { const m = this.motifs[i]; if (!l[b] || !m) return; let d = b; while (d > 0 && l[d - 1]) d--; lancer(m, ((b - d) % m.mes) * 16 + (s % 16)); });
        this.suivi = { pas: s % 16, mesure: b, motif: -1, abs: s };
      } else {
        if (s % 16 === 0 && this.suivant >= 0) { this.courant = this.suivant; this.suivant = -1; s = this.pos = 0; }
        const m = this.motifs[this.courant]; if (m) { const L = m.mes * 16; if (s >= L) { s = this.pos = s % L; this.boucles++; } lancer(m, s); this.suivi = { pas: s, mesure: Math.floor(s / 16), motif: this.courant, abs: s }; }
      }
      this.pos = s + 1; const sw = this.swing * 0.33 * D; this.reste += D + (s % 2 ? -sw : sw);
    }
    segment(L, R, o, n) {
      const sr = this.sr, dt = 1 / sr, db = this.bpm / 60 / sr;
      for (let i = 0; i < n; i++) { this.vT[i] = this.T + i * dt; this.vB[i] = this.B + i * db; } this.T += n * dt; this.B += n * db; this.vTemps.fill(60 / this.bpm, 0, n);
      const M = this.maitre, x = M.vx.x, r = this.sr_ || (this.sr_ = new Float64Array(BLOC)); x.fill(0, 0, n); r.fill(0, 0, n);
      for (const i of this.ordre) { const p = this.P[i]; if (!p.d) continue; p.rendre(n); const a = p.G, b = p.R; for (let j = 0; j < n; j++) { x[j] += a[j]; r[j] += b[j]; } }
      const AV = this.avant; for (let j = 0; j < n; j++) AV[(this.ia + j) & 16383] = (x[j] + r[j]) * 0.5;
      let g = x, d = r;
      if (M.fx) {
        for (const p of M.par.values()) p.avancer(n, this.lisse); for (const p of M.nE) p.avancer(n, this.lisse);
        const F = M.fx; if (!F.droite || F.sig !== M.d.effet.sig) { const v2 = Object.assign({}, M.vx, { x: r }); F.droite = compiler(M.d.effet, M.ctx(v2, M.nE, 5, 1)); F.sig = M.d.effet.sig; }
        M.vx.f.fill(0, 0, n); F.G.r(n); F.droite.r(n); g = F.G.b; d = F.droite.b;
      }
      this.vol.avancer(n, this.lisse); const vo = this.vol.b, D = this.dc, k = 1 - (TAU * 4) / sr; let pic = this.picM;
      const E = this.ecoute >= 0 && this.P[this.ecoute] ? this.P[this.ecoute].mono : null, A = this.anneau; let ia = this.ia;
      for (let i = 0; i < n; i++) {
        let a = g[i], b = d[i]; if (!(a > -20 && a < 20)) a = 0; if (!(b > -20 && b < 20)) b = 0;
        const ya = a - D[0] + k * D[1]; D[0] = a; D[1] = ya; const yb = b - D[2] + k * D[3]; D[2] = b; D[3] = yb;
        a = ya * vo[i]; b = yb * vo[i]; a = a > 0.985 ? 0.985 : a < -0.985 ? -0.985 : a; b = b > 0.985 ? 0.985 : b < -0.985 ? -0.985 : b; // protège les oreilles
        L[o + i] = a; R[o + i] = b; const q = Math.max(Math.abs(a), Math.abs(b)); if (q > pic) pic = q; this.apres[ia] = (a + b) * 0.5; A[ia] = E ? E[i] : (a + b) * 0.5; ia = (ia + 1) & 16383;
      }
      this.picM = pic; this.ia = ia; if (this.capture) this.capture(o, n);
    }
    rendre(L, R, n) {
      let o = 0;
      while (o < n) {
        if (this.joue) { if (this.reste < 1) { this.evenement(); continue; } }
        const s = Math.min(BLOC, n - o, this.joue ? Math.max(1, Math.floor(this.reste)) : Infinity);
        this.segment(L, R, o, s); o += s; if (this.joue) this.reste -= s;
      }
    }
    etat(N) {
      const lire = (A) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = A[(this.ia - N + i) & 16383]; return o; };
      const e = { joue: this.joue, B: this.B, T: this.T, pas: this.suivi.pas, mesure: this.suivi.mesure, motif: this.suivi.motif, frac: this.joue ? 1 - this.reste / this.dureePas() : 0,
        depuis: this.P.map((p) => p.depuis), notes: this.P.map((p) => 69 + 12 * (p.lfC - Math.log2(440))), pics: this.P.map((p) => p.pic), pic: this.picM, avant: lire(this.avant), sortie: lire(this.apres), ecoute: lire(this.anneau) };
      for (const p of this.P) p.pic = 0; this.picM = 0; return e;
    }
  }
  // une note seule, hors du séquenceur : sert aux dessins
  Moteur.apercu = function (d, midi, sr, duree, vel, B) {
    const m = new Moteur(sr), n = Math.floor(sr * duree), L = new Float32Array(n), R = new Float32Array(n);
    m.vol = new Case(1); m.pistes([Object.assign({}, d, { muet: false, solo: false, vol: 1, pan: 0, note: d.note && Object.assign({}, d.note, { refs: [] }), effet: d.effet && Object.assign({}, d.effet, { refs: [] }) })]);
    m.B = B || 0; const p = m.P[0], y = new Float32Array(n); m.noteOn(0, midi, vel); p.depuis = 60;
    for (let o = 0; o < n; o += BLOC) { const s = Math.min(BLOC, n - o); m.segment(L, R, o, s); for (let i = 0; i < s; i++) y[o + i] = p.mono[i]; }
    return y;
  };
  return { analyser, Moteur, ErreurEq, FONCTIONS, BLOC };
}

if (typeof module !== 'undefined') module.exports = creerMoteur;
